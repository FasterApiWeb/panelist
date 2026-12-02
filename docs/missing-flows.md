# Feature Implementation Status

All planned features have been implemented. This document tracks what was built.

## Implemented Features

### Core Event Flow
- Event CRUD with full lifecycle (draft → certificates)
- Event status transitions with validation
- Participant registration with capacity and waitlist
- Team formation with captain management and lock
- Submission system with draft/submit stages, track selection, late handling
- Track and rubric CRUD with locking

### Judging
- Judge assignment (manual)
- Rubric-based scoring with per-criterion scores
- Judge feedback (team-visible + private notes)
- Conflict of interest declaration
- Comparison (pairwise) judging
- Audience voting (one vote per user per event)

### Results & Awards
- Results calculation with raw/normalized scores and ranking
- Tie-breaking with override reasons
- Leaderboard with configurable visibility
- Prize fulfillment tracking
- Appeals within configurable window

### Certificates
- Auto-generation by role kind (organizing, judging, mentoring, participation, winner, speaking, volunteering)
- Revocation with reason
- Display on public user profiles

### Timer System
- Create/manage countdown timers
- Pause/resume/grace period controls
- Audit log of timer actions

### Communications
- Announcements (targeted by role, urgent/pinned)
- Q&A with upvotes and answers
- Mentor request queue with assignment
- In-app notifications with mark-as-read
- Per-type, per-channel notification preferences

### Conference (CFP)
- Talk submission (talk/workshop/panel formats)
- Review and accept/reject/waitlist
- Schedule with room and time
- Multi-speaker support

### Sponsorship
- Organization management
- Sponsor tier assignment
- Inbound sponsorship request handling

### Tickets & Check-in
- QR code generation per ticket
- Check-in tracking with timestamps

### Other
- Event series (group recurring events)
- Public user profiles (`/u/{handle}`) with privacy controls
- Moderation/report system with admin review
- Full audit trail with before/after snapshots
- Soft delete with admin restore
