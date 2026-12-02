# Event Lifecycle

Events follow a state machine from creation to completion. The status field on the `Event` model controls what actions are available at each stage.

## Status Flow

```mermaid
stateDiagram-v2
    [*] --> draft
    draft --> open: Publish
    draft --> cancelled: Cancel

    open --> live: Start event
    open --> cancelled: Cancel

    live --> paused: Pause
    live --> grace_time: Timer ends

    paused --> live: Resume

    grace_time --> submissions_closed: Grace period ends

    submissions_closed --> judging: Begin judging

    judging --> results: Finalize scores

    results --> certificates: Issue certificates

    certificates --> [*]
    cancelled --> [*]
```

## Status Reference

| Status | Description | Who can trigger | What's allowed |
|--------|-------------|-----------------|---------------|
| `draft` | Event created, not visible to public | Organizer | Edit all event details, add tracks/rubrics |
| `open` | Published, accepting registrations | Organizer | Participants register, teams form |
| `live` | Event is running | Organizer / Timer | Submit projects, request mentors |
| `grace_time` | Timer ended, brief window for final submissions | Automatic | Last-chance submissions |
| `submissions_closed` | No more submissions accepted | Organizer / Automatic | Review submissions, assign judges |
| `judging` | Judges are scoring submissions | Organizer | Score, provide feedback, declare conflicts |
| `results` | Scores finalized, leaderboard visible | Organizer | View results, file appeals, audience voting |
| `certificates` | Certificates issued to all participants | Organizer | Download certificates |
| `paused` | Event temporarily halted | Organizer | Nothing (frozen state) |
| `cancelled` | Event permanently cancelled | Organizer | Nothing (terminal state) |

## Transition Guards

Each transition has preconditions that must be satisfied:

### draft → open

- Event has a name and slug
- At least one track exists
- Start and end dates are set

### open → live

- At least one participant has registered
- Registration deadline has passed (or organizer forces start)

### live → grace_time

- Main timer reaches zero
- Grace minutes > 0 configured on the timer

### grace_time → submissions_closed

- Grace period timer expires

### submissions_closed → judging

- At least one submission exists
- Judge assignments are created
- Rubrics are locked (`lockedAt` is set)

### judging → results

- All assignments have status `done`
- Scores computed and results generated

### results → certificates

- Results are published
- Appeals window has closed (if `appealsEnabled`)

## Side Effects

Transitions trigger additional actions:

| Transition | Side Effects |
|-----------|--------------|
| draft → open | Create notification for organizer |
| open → live | Lock teams, start timer, notify participants |
| live → grace_time | Notify participants of grace period |
| submissions_closed → judging | Lock rubrics, create assignments |
| judging → results | Compute scores, generate Result records |
| results → certificates | Generate Certificate records for all roles |

## Deadlines

Events can have named deadlines that map to transitions:

| Deadline Kind | Triggers |
|--------------|----------|
| `registration` | Closes registration (doesn't change event status) |
| `team_lock` | Locks team membership |
| `submission` | Equivalent to live → submissions_closed |
| `judging` | Deadline for judges to complete scoring |

## Timer System

Each event can have one or more `Timer` instances:

- **Main timer**: Controls the core event duration
- Timers support `start`, `pause`, `resume`, `grace`, and `stop` actions
- All timer actions are logged in `TimerLog` for audit
- Grace period automatically extends the deadline by `graceMinutes`
