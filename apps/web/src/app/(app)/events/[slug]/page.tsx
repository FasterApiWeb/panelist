import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import Link from "next/link";
import { prisma } from "@panelist/db";
import { getUser, ensureDbUser } from "@/lib/auth";
import { findRoleConflict, SELF_REGISTRATION_ROLES } from "@/lib/auth-rbac";
import {
  buildJudgeAssignmentWhere,
  canViewEvent,
  canViewEventLogistics,
  getLeaderboardAccess,
  PUBLIC_EVENT_DIRECTORY_WHERE,
  resolveUserEventRoles,
  safeHref,
  sanitizeLeaderboardEntry,
} from "@/lib/visibility";
import { getComparisonPair } from "@/lib/queries/comparisons";
import { getActorSponsorScopeForEvent } from "@/lib/queries/sponsors";
import { canSponsorRepJudgeTrack } from "@/lib/sponsors";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DeleteEventButton } from "@/components/events/delete-event-button";
import { RegisterButton, RegistrationStatus } from "@/components/events/register-button";
import { TeamSection } from "@/components/events/team-section";
import { SubmissionForm } from "@/components/events/submission-form";
import { ScoringPanel } from "@/components/events/scoring-panel";
import { QASection } from "@/components/events/qa-section";
import { MentorRequestForm, MentorQueue } from "@/components/events/mentor-section";
import { AudienceVoting } from "@/components/events/audience-vote";
import { SubmitTalkForm } from "@/components/events/submit-talk";
import { ComparisonJudging } from "@/components/events/comparison-judging";
import { Leaderboard } from "@/components/events/leaderboard";
import { AppealForm } from "@/components/events/appeal-section";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  await connection();
  const { slug } = await params;

  const event = await prisma.event.findFirst({
    where: { slug, deletedAt: null },
    select: {
      id: true,
      name: true,
      description: true,
      status: true,
      visibility: true,
      ownerId: true,
      deletedAt: true,
    },
  });

  if (!event) {
    notFound();
  }

  if (event.visibility !== "public" || event.status === "draft") {
    const user = await getUser();
    const dbUser = user ? await ensureDbUser(user) : null;
    const actor = dbUser ? { id: dbUser.id, isAdmin: dbUser.isAdmin } : null;
    const userRoles = actor
      ? await prisma.eventRole.findMany({
          where: { eventId: event.id, userId: actor.id },
        })
      : [];
    if (!canViewEvent(event, actor, userRoles)) {
      notFound();
    }
  }

  return {
    title: event.name,
    description: event.description ?? undefined,
  };
}

async function EventDetail({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  const [user, event] = await Promise.all([
    getUser(),
    prisma.event.findFirst({
      where: { slug, deletedAt: null },
      include: {
        owner: { select: { name: true, handle: true } },
        tracks: true,
        _count: {
          select: {
            eventRoles: { where: { role: "participant", status: "accepted" } },
          },
        },
      },
    }),
  ]);

  if (!event) notFound();

  const dbUser = user ? await ensureDbUser(user) : null;
  const actor = dbUser ? { id: dbUser.id, isAdmin: dbUser.isAdmin } : null;

  const userRoles = actor
    ? await prisma.eventRole.findMany({
        where: { eventId: event.id, userId: actor.id },
      })
    : [];

  if (!canViewEvent(event, actor, userRoles)) {
    notFound();
  }

  const resolvedRoles = resolveUserEventRoles(event.ownerId, actor, userRoles);
  const {
    isOwner,
    isAdmin,
    isOrganizer,
    isParticipant,
    isJudge,
    isMentor,
    isSponsorRep,
    hasAnyActiveRole,
  } = resolvedRoles;

  const logistics = canViewEventLogistics(event, resolvedRoles);
  const visibleZoomLink = logistics.canViewMeetingLink
    ? safeHref(event.zoomLink)
    : null;
  const visibleParkingInfo = logistics.canViewMeetingLink
    ? event.parkingInfo
    : null;
  const visibleLocation = logistics.canViewFullAddress ? event.location : null;

  const seriesPromise = event.seriesId
    ? prisma.eventSeries.findUnique({
        where: { id: event.seriesId },
        include: {
          events: {
            where: PUBLIC_EVENT_DIRECTORY_WHERE,
            select: { id: true, name: true, slug: true },
            orderBy: { startsAt: "desc" },
            take: 10,
          },
        },
      })
    : null;

  const teamSelect = {
    where: { eventId: event.id },
    include: {
      members: {
        include: {
          user: { select: { id: true, name: true, displayName: true, handle: true } },
        },
      },
    },
  };

  const teamsPromise =
    isParticipant || isOrganizer
      ? prisma.team.findMany(teamSelect)
      : Promise.resolve([]);

  const announcementsPromise = prisma.announcement.findMany({
    where: { eventId: event.id, pinned: true },
    include: { author: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 5,
  });

  const canViewQA = Boolean(actor && (hasAnyActiveRole || isOrganizer || isAdmin));
  const questionsPromise = canViewQA
    ? prisma.question.findMany({
        where: { eventId: event.id },
        include: {
          author: { select: { id: true, name: true } },
          answers: {
            include: { author: { select: { name: true } } },
            orderBy: { createdAt: "asc" },
          },
        },
        orderBy: { upvotes: "desc" },
        take: 20,
      })
    : Promise.resolve([]);

  const waitlistedPromise = event.capacity
    ? prisma.eventRole.count({
        where: { eventId: event.id, role: "participant", status: "waitlisted" },
      })
    : Promise.resolve(0);

  const userTeamPromise =
    isParticipant && actor
      ? prisma.team.findFirst({
          where: {
            eventId: event.id,
            members: { some: { userId: actor.id } },
          },
          include: {
            members: {
              include: {
                user: { select: { id: true, name: true, displayName: true, handle: true } },
              },
            },
          },
        })
      : Promise.resolve(null);

  const [series, teams, announcements, questions, waitlistedCount, userTeam] =
    await Promise.all([
      seriesPromise,
      teamsPromise,
      announcementsPromise,
      questionsPromise,
      waitlistedPromise,
      userTeamPromise,
    ]);

  const userSubmission = userTeam
    ? await prisma.submission.findFirst({
        where: { teamId: userTeam.id, eventId: event.id },
        select: {
          id: true,
          title: true,
          description: true,
          repoUrl: true,
          demoUrl: true,
          videoUrl: true,
          stage: true,
          isLate: true,
          submittedAt: true,
          consentFlags: true,
        },
      })
    : null;

  const sponsorScope =
    isJudge && isSponsorRep && actor
      ? await getActorSponsorScopeForEvent(event.id, actor.id)
      : { isSponsorRepForEvent: false, actorSponsorIds: [] as string[] };

  const judgeAssignments =
    isJudge && actor
      ? await prisma.assignment.findMany({
          where: buildJudgeAssignmentWhere(actor.id, event.id),
          include: {
            submission: {
              include: { team: { select: { name: true } } },
            },
            track: {
              select: {
                name: true,
                sponsorId: true,
                rubric: { include: { criteria: true } },
              },
            },
            scores: { select: { criterionId: true, value: true } },
            feedback: true,
          },
        })
      : [];

  const scopedJudgeAssignments = judgeAssignments.filter((a) =>
    canSponsorRepJudgeTrack({
      isSponsorRepForEvent: sponsorScope.isSponsorRepForEvent,
      actorSponsorIds: sponsorScope.actorSponsorIds,
      trackSponsorId: a.track.sponsorId,
    }),
  );

  const mentorRequests =
    isParticipant || isMentor || isOrganizer
      ? await prisma.mentorRequest.findMany({
          where: {
            eventId: event.id,
            ...(isParticipant && !isMentor && !isOrganizer && userTeam
              ? { teamId: userTeam.id }
              : {}),
          },
          include: {
            team: { select: { name: true } },
            mentor: { select: { name: true } },
          },
        })
      : [];

  const votingOpen = ["judging", "live"].includes(event.status);
  const canParticipateInVoting = hasAnyActiveRole || isAdmin;
  const canViewVoteCounts = isOrganizer || isJudge || isAdmin;

  const votingSubmissions =
    votingOpen && canParticipateInVoting
      ? await prisma.submission.findMany({
          where: { eventId: event.id, stage: "submitted" as const },
          include: {
            team: { select: { name: true } },
            _count: { select: { audienceVotes: true } },
          },
        })
      : [];

  const userVote =
    votingOpen && actor
      ? await prisma.audienceVote.findUnique({
          where: { eventId_userId: { eventId: event.id, userId: actor.id } },
        })
      : null;

  const comparisonData =
    isJudge && actor && ["judging", "live"].includes(event.status)
      ? await Promise.all(
          event.tracks
            .filter((t) =>
              canSponsorRepJudgeTrack({
                isSponsorRepForEvent: sponsorScope.isSponsorRepForEvent,
                actorSponsorIds: sponsorScope.actorSponsorIds,
                trackSponsorId: t.sponsorId,
              }),
            )
            .map(async (t) => {
            const [pair, completedCount] = await Promise.all([
              getComparisonPair(event.id, t.id, actor.id),
              prisma.comparison.count({
                where: {
                  judgeId: actor.id,
                  trackId: t.id,
                  track: { eventId: event.id },
                },
              }),
            ]);
            return { trackId: t.id, trackName: t.name, pair, completedCount };
          }),
        )
      : [];

  const leaderboardAccess = getLeaderboardAccess(event, resolvedRoles);

  const rawEventResults =
    ["results", "certificates"].includes(event.status) &&
    leaderboardAccess.canViewSection
      ? await prisma.result.findMany({
          where: { eventId: event.id },
          include: {
            track: { select: { name: true } },
            submission: {
              select: {
                title: true,
                team: { select: { name: true } },
              },
            },
          },
          orderBy: { rank: "asc" },
        })
      : [];

  const sanitizedEventResults = rawEventResults.map((r) =>
    sanitizeLeaderboardEntry(
      {
        id: r.id,
        rank: r.rank,
        raw: r.raw,
        normalized: r.normalized,
        overrideReason: r.overrideReason,
        track: r.track,
        submission: r.submission,
      },
      leaderboardAccess.canViewRawScores,
    ),
  );

  const sanitizedTeams = teams.map((t) => ({
    id: t.id,
    name: t.name,
    captainId: t.captainId,
    locked: t.locked,
    members: t.members.map((m) => ({
      userId: m.userId,
      user: {
        id: m.user.id,
        name: m.user.name,
        displayName: m.user.displayName,
        handle: m.user.handle,
      },
    })),
  })) as unknown as Parameters<typeof TeamSection>[0]["teams"];

  const nonOrganizerRoles = userRoles
    .filter((r) => !(isOrganizer && (r.role === "organizer" || r.role === "co_organizer")))
    .sort((a, b) => {
      const order = { invited: 0, accepted: 1, applied: 2, waitlisted: 3, rejected: 4 };
      return order[a.status] - order[b.status];
    });
  const existingRoleRecords = userRoles.map((r) => ({
    role: r.role,
    status: r.status,
  }));
  const hasActiveParticipantRole = userRoles.some(
    (r) => r.role === "participant" && r.status !== "rejected",
  );
  const availableSelfRegRoles = SELF_REGISTRATION_ROLES.filter((role) => {
    const alreadyHeld = userRoles.some(
      (r) => r.role === role && r.status !== "rejected",
    );
    if (alreadyHeld) return false;
    return findRoleConflict(role, existingRoleRecords, isOwner) === null;
  });
  const hasExistingNonRejectedRole =
    isOwner || isOrganizer || userRoles.some((r) => r.status !== "rejected");
  const canShowRegisterButton =
    Boolean(user) &&
    !hasActiveParticipantRole &&
    !resolvedRoles.hasPendingInvitation &&
    availableSelfRegRoles.length > 0 &&
    event.visibility === "public" &&
    ["open", "live"].includes(event.status);

  const teamResultWithAppeal =
    isParticipant && userTeam && event.status === "results"
      ? await prisma.result.findFirst({
          where: {
            eventId: event.id,
            submission: { teamId: userTeam.id },
          },
          include: {
            appeals: {
              where: { teamId: userTeam.id },
              include: {
                team: { select: { name: true } },
                result: {
                  include: {
                    track: { select: { name: true } },
                    submission: { select: { title: true } },
                  },
                },
              },
              take: 1,
            },
          },
        })
      : null;

  const formattedAssignments = scopedJudgeAssignments.map((a) => ({
    id: a.id,
    status: a.status,
    submission: {
      id: a.submission.id,
      title: a.submission.title,
      description: a.submission.description,
      repoUrl: safeHref(a.submission.repoUrl),
      demoUrl: safeHref(a.submission.demoUrl),
      team: a.submission.team,
    },
    track: {
      name: a.track.name,
      rubric: a.track.rubric
        ? { criteria: a.track.rubric.criteria }
        : null,
    },
    scores: a.scores,
    feedback: a.feedback ?? null,
  }));

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-bold tracking-tight">{event.name}</h1>
            <Badge variant="outline" className="capitalize">
              {event.type}
            </Badge>
            <Badge variant="secondary" className="capitalize">
              {event.status.replace("_", " ")}
            </Badge>
          </div>
          <p className="text-muted-foreground">
            by {event.owner.name || event.owner.handle || "Organizer"}
            {visibleLocation && ` · ${visibleLocation}`}
            {event.isOnline && " · Online"}
          </p>
        </div>
        {(isOwner || isOrganizer) && (
          <div className="flex items-center gap-2">
            {event.status === "draft" && isOwner && (
              <DeleteEventButton eventId={event.id} isOwner />
            )}
            <Button render={<Link href={`/events/${slug}/manage`} />}>
              Manage
            </Button>
          </div>
        )}
      </div>

      {series && (
        <Card>
          <CardHeader>
            <CardTitle>Part of: {series.name}</CardTitle>
            <CardDescription>Other events in this series</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {series.events
                .filter((e) => e.id !== event.id)
                .map((e) => (
                  <Badge key={e.id} variant="secondary" className="text-sm">
                    <Link href={`/events/${e.slug}`} className="hover:underline">
                      {e.name}
                    </Link>
                  </Badge>
                ))}
              {series.events.filter((e) => e.id !== event.id).length === 0 && (
                <p className="text-sm text-muted-foreground">
                  No other events in this series yet.
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {event.description && (
        <Card>
          <CardHeader>
            <CardTitle>About</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="whitespace-pre-wrap">{event.description}</p>
          </CardContent>
        </Card>
      )}

      {(event.startsAt || event.endsAt || visibleZoomLink || visibleParkingInfo) && (
        <Card>
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {event.startsAt && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Starts</span>
                <span>{new Date(event.startsAt).toLocaleString()} ({event.timezone})</span>
              </div>
            )}
            {event.endsAt && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Ends</span>
                <span>{new Date(event.endsAt).toLocaleString()} ({event.timezone})</span>
              </div>
            )}
            {visibleZoomLink && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Meeting Link</span>
                <a href={visibleZoomLink} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4">
                  Join Meeting
                </a>
              </div>
            )}
            {visibleParkingInfo && (
              <div>
                <span className="text-muted-foreground">Parking</span>
                <p className="mt-1 whitespace-pre-wrap">{visibleParkingInfo}</p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Participants</CardDescription>
            <CardTitle className="text-2xl">
              {event._count.eventRoles}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Tracks</CardDescription>
            <CardTitle className="text-2xl">{event.tracks.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Status</CardDescription>
            <CardTitle className="text-2xl capitalize">
              {event.status.replace("_", " ")}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {event.tracks.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Tracks</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {event.tracks.map((track) => (
                <div
                  key={track.id}
                  className="flex items-center justify-between rounded-md border p-3"
                >
                  <span className="font-medium">{track.name}</span>
                  {track.prize && (
                    <span className="text-sm text-muted-foreground">
                      {track.prize}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {canShowRegisterButton && (
        <Card>
          <CardContent className="py-6 text-center">
            <RegisterButton
              key={availableSelfRegRoles.join(",")}
              eventId={event.id}
              role={availableSelfRegRoles[0]}
              availableRoles={availableSelfRegRoles}
              allowRoleSelection
              isAdditionalRole={hasExistingNonRejectedRole}
              capacity={event.capacity}
              acceptedCount={event._count.eventRoles}
              waitlistedCount={waitlistedCount}
            />
          </CardContent>
        </Card>
      )}

      {nonOrganizerRoles.length > 0 && (
        <Card>
          <CardContent className="py-4 space-y-4">
            {nonOrganizerRoles.map((displayRole) => (
              <RegistrationStatus
                key={displayRole.id}
                roleId={displayRole.id}
                role={displayRole.role}
                status={displayRole.status}
              />
            ))}
          </CardContent>
        </Card>
      )}

      {isParticipant && (
        <>
          <TeamSection
            eventId={event.id}
            teams={sanitizedTeams}
            userId={user!.id}
            userTeamId={userTeam?.id ?? null}
            isParticipant
          />

          {userTeam && (
            <SubmissionForm
              eventId={event.id}
              tracks={event.tracks.map((t) => ({ id: t.id, name: t.name }))}
              submission={
                userSubmission
                  ? {
                      id: userSubmission.id,
                      title: userSubmission.title,
                      description: userSubmission.description,
                      repoUrl: userSubmission.repoUrl,
                      demoUrl: userSubmission.demoUrl,
                      videoUrl: userSubmission.videoUrl,
                      stage: userSubmission.stage,
                      isLate: userSubmission.isLate,
                      submittedAt: userSubmission.submittedAt,
                      consentFlags: userSubmission.consentFlags,
                    }
                  : null
              }
              editable={["live", "grace_time"].includes(event.status)}
            />
          )}
        </>
      )}

      {isParticipant && userTeam && (
        <MentorRequestForm
          eventId={event.id}
          teamId={userTeam.id}
          requests={mentorRequests.map((r) => ({
            id: r.id,
            topic: r.topic,
            status: r.status,
            team: { name: r.team.name },
            mentor: r.mentor ? { name: r.mentor.name } : null,
          }))}
        />
      )}

      {isMentor && (
        <MentorQueue
          requests={mentorRequests.map((r) => ({
            id: r.id,
            topic: r.topic,
            status: r.status,
            team: { name: r.team.name },
            mentor: r.mentor ? { name: r.mentor.name } : null,
          }))}
        />
      )}

      {isJudge && event.status === "judging" && (
        <div className="space-y-4">
          <h2 className="text-xl font-semibold">Your Assignments</h2>
          <ScoringPanel assignments={formattedAssignments} />
        </div>
      )}

      {isJudge && comparisonData.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-xl font-semibold">Comparison Judging</h2>
          {comparisonData.map((cd) => (
            <ComparisonJudging
              key={cd.trackId}
              trackId={cd.trackId}
              trackName={cd.trackName}
              pair={cd.pair}
              completedCount={cd.completedCount}
            />
          ))}
        </div>
      )}

      {sanitizedEventResults.length > 0 && (
        <Leaderboard
          results={sanitizedEventResults}
          showScores={leaderboardAccess.canViewRawScores}
        />
      )}

      {teamResultWithAppeal && (
        <AppealForm
          resultId={teamResultWithAppeal.id}
          existingAppeal={
            teamResultWithAppeal.appeals[0]
              ? {
                  id: teamResultWithAppeal.appeals[0].id,
                  reason: teamResultWithAppeal.appeals[0].reason,
                  decision: teamResultWithAppeal.appeals[0].decision,
                  at: teamResultWithAppeal.appeals[0].at.toISOString(),
                  team: teamResultWithAppeal.appeals[0].team,
                  result: {
                    id: teamResultWithAppeal.appeals[0].result.id,
                    rank: teamResultWithAppeal.appeals[0].result.rank,
                    track: teamResultWithAppeal.appeals[0].result.track,
                    submission: teamResultWithAppeal.appeals[0].result.submission,
                  },
                }
              : null
          }
        />
      )}

      {["judging", "live"].includes(event.status) &&
        votingSubmissions.length > 0 &&
        canParticipateInVoting && (
          <AudienceVoting
            eventId={event.id}
            slug={slug}
            submissions={votingSubmissions.map((s) => ({
              id: s.id,
              title: s.title,
              teamName: s.team.name,
              voteCount: canViewVoteCounts ? s._count.audienceVotes : 0,
            }))}
            userVoteSubmissionId={userVote?.submissionId ?? null}
            showResults={canViewVoteCounts}
          />
        )}

      {event.type === "conference" && hasAnyActiveRole && !isOrganizer && (
        <SubmitTalkForm eventId={event.id} />
      )}

      {announcements.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Announcements</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {announcements.map((a) => (
              <div
                key={a.id}
                className={`rounded border px-4 py-3 ${a.urgent ? "border-destructive bg-destructive/5" : ""}`}
              >
                <p className="text-sm whitespace-pre-wrap">{a.body}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {a.author.name} · {new Date(a.createdAt).toLocaleString()}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {canViewQA && (
        <QASection
          eventId={event.id}
          questions={questions.map((q) => ({
            id: q.id,
            body: q.body,
            upvotes: q.upvotes,
            createdAt: q.createdAt.toISOString(),
            author: { name: q.author.name },
            answers: q.answers.map((a) => ({
              id: a.id,
              body: a.body,
              createdAt: a.createdAt.toISOString(),
              author: { name: a.author.name },
            })),
          }))}
          canAnswer={isOrganizer || isJudge || isMentor}
          canAsk={hasAnyActiveRole || isAdmin}
          userId={user?.id}
        />
      )}
    </div>
  );
}

export default function EventPage(props: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="max-w-4xl mx-auto py-8 text-center text-muted-foreground">
          Loading event...
        </div>
      }
    >
      <EventDetail params={props.params} />
    </Suspense>
  );
}
