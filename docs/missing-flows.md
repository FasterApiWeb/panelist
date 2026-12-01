# Missing Flows & Lifecycles

This document tracks features that exist in the database schema but don't have UI/actions yet.

## Critical Path (needed for a usable event)

### 1. Event Status Transitions
The schema supports `draft → open → live → grace_time → submissions_closed → judging → results → certificates` but there's no UI to change status. Need:
- Status change buttons on the manage page (e.g., "Publish Event" to go from draft → open)
- Validation rules (e.g., can't go live without at least one track)
- Confirmation dialogs for irreversible transitions

### 2. Participant Registration
The "Register as Participant" button on event detail exists but has no action. Need:
- Server action to create `EventRole` with role=participant
- Handle capacity limits
- Handle invite-only events (invitation system)
- Waitlist support

### 3. Team Formation
Schema has `Team` and `TeamMember` models. Need:
- Create team page
- Invite/join team flow
- Team lock mechanism (after deadline)
- Captain management

### 4. Submission System
Schema has `Submission` and `SubmissionTrack` models. Need:
- Create/edit submission form (title, description, repo URL, demo URL, video URL)
- Track selection
- Draft → submitted flow
- Late submission handling
- Custom answer fields

### 5. Track & Rubric CRUD
Manage page shows tracks but can't create/edit them. Need:
- Add/edit/delete tracks
- Create rubrics with criteria (name, weight, min, max, description)
- Lock rubrics before judging starts

### 6. Judge Assignment
Schema has `Assignment` model. Need:
- Auto-assign or manual assign judges to submissions per track
- Conflict of interest declaration and detection
- Assignment status tracking

### 7. Scoring
Schema has `Score` and `Feedback` models. Need:
- Scoring interface for judges (rubric-based)
- Per-criterion scoring
- Feedback text (team-visible + private notes)
- Progress tracking

### 8. Results & Leaderboard
Schema has `Result` and `Prize` models. Need:
- Results calculation (raw, normalized, rank)
- Tie-breaking
- Override with reason
- Leaderboard view (configurable visibility)
- Prize fulfillment tracking

## Important but Not Blocking

### 9. Certificate System
Schema has `Certificate` model with kinds: organizing, judging, mentoring, participation, winner, speaking, volunteering. Need:
- Auto-generate certificates when event reaches `certificates` status
- Certificate template / PDF generation
- Revocation with reason
- Public verification page

### 10. Timer System
Schema has `Timer` and `TimerLog` models. Need:
- Create/manage timers on manage page
- Real-time countdown display
- Pause/resume/grace period controls
- Audit log of timer actions

### 11. Announcements
Schema has `Announcement` model. Need:
- Create announcement from manage page
- Target by audience role
- Urgent/pinned flags
- Display in event detail page

### 12. Q&A System
Schema has `Question` and `Answer` models. Need:
- Ask question on event page
- Upvote questions
- Answer questions (organizer/mentor)
- Sort by upvotes

### 13. Mentor Requests
Schema has `MentorRequest` model. Need:
- Request mentoring from event page (participants)
- Accept/assign mentors
- Topic-based matching

### 14. Notifications
Schema has `Notification` and `NotificationPref` models. Need:
- In-app notification bell
- Email notifications (via Supabase or external service)
- Per-type, per-channel mute preferences
- Mark as read

## Nice to Have

### 15. Conference Talks (CFP)
Schema has `Talk` and `TalkSpeaker` models. Need:
- Call for papers submission form
- Review and accept/reject talks
- Schedule builder (room + time)
- Speaker management

### 16. Audience Voting
Schema has `AudienceVote` model. Need:
- Vote interface during results phase
- One vote per user per event
- Live vote counts

### 17. Sponsorship
Schema has `Sponsor`, `SponsorshipRequest`, and `Organization` models. Need:
- Sponsorship tier management
- Sponsor request form
- Sponsor display on event page

### 18. Tickets & Check-in
Schema has `Ticket` model. Need:
- QR code generation
- Check-in scanning interface
- Attendance tracking

### 19. Appeals
Schema has `Appeal` model. Need:
- Appeal submission within window
- Review and decision interface

### 20. Moderation / Reports
Schema has `Report` model. Need:
- Report content form
- Admin review queue
- Action tracking

### 21. Public User Profiles
Need a `/u/{handle}` page showing:
- Display name, headline, bio
- Event history (organized, judged, participated)
- Certificates / achievements
- Links

### 22. Event Series
Schema has `EventSeries` model. Need:
- Create series
- Link events to series
- Series landing page

### 23. Comparison Judging
Schema has `Comparison` model. Need:
- Side-by-side comparison interface
- Winner/loser tracking per track
