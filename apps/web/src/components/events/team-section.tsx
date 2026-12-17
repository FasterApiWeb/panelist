"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  createTeam,
  joinTeam,
  leaveTeam,
  deleteTeam,
  transferCaptaincy,
  toggleTeamLock,
  removeMember,
} from "@/lib/actions/teams";

type TeamData = {
  id: string;
  name: string;
  captainId: string;
  locked: boolean;
  members: {
    userId: string;
    user: {
      name: string | null;
      displayName?: string | null;
      handle?: string | null;
    };
  }[];
};

export function TeamSection({
  eventId,
  teams,
  userId,
  userTeamId,
  isParticipant,
}: {
  eventId: string;
  teams: TeamData[];
  userId: string;
  userTeamId: string | null;
  isParticipant: boolean;
}) {
  const [showCreate, setShowCreate] = useState(false);
  const [teamName, setTeamName] = useState("");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  if (!isParticipant) return null;

  const myTeam = teams.find((t) => t.id === userTeamId);
  const isCaptain = myTeam?.captainId === userId;

  function handleAction(action: () => Promise<{ error?: string; success?: boolean }>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.error) setError(result.error);
      else router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>
            {myTeam ? `Your Team: ${myTeam.name}` : "Teams"}
          </CardTitle>
          {myTeam && (
            <div className="flex items-center gap-2">
              {myTeam.locked && <Badge variant="secondary">Locked</Badge>}
              {isCaptain && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isPending}
                  onClick={() => handleAction(() => toggleTeamLock(myTeam.id))}
                >
                  {myTeam.locked ? "Unlock" : "Lock"}
                </Button>
              )}
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {myTeam ? (
          <div className="space-y-3">
            <div className="space-y-1">
              {myTeam.members.map((m) => (
                <div key={m.userId} className="flex items-center justify-between text-sm">
                  <span>
                    {m.user.displayName ||
                      m.user.name ||
                      (m.user.handle ? `@${m.user.handle}` : "Participant")}
                    {m.userId === myTeam.captainId && (
                      <Badge variant="outline" className="ml-2 text-xs">Captain</Badge>
                    )}
                  </span>
                  {isCaptain && m.userId !== userId && (
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        disabled={isPending}
                        onClick={() => handleAction(() => transferCaptaincy(myTeam.id, m.userId))}
                      >
                        Make Captain
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs text-destructive"
                        disabled={isPending}
                        onClick={() => handleAction(() => removeMember(myTeam.id, m.userId))}
                      >
                        Remove
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="flex gap-2 pt-2 border-t">
              {isCaptain ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive"
                  disabled={isPending}
                  onClick={() => handleAction(() => deleteTeam(myTeam.id))}
                >
                  Delete Team
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isPending}
                  onClick={() => handleAction(() => leaveTeam(myTeam.id))}
                >
                  Leave Team
                </Button>
              )}
            </div>
          </div>
        ) : (
          <>
            {showCreate ? (
              <div className="space-y-2">
                <Input
                  placeholder="Team name"
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                />
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    disabled={isPending || !teamName.trim()}
                    onClick={() => handleAction(() => createTeam(eventId, teamName))}
                  >
                    Create
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setShowCreate(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex gap-2">
                <Button size="sm" onClick={() => setShowCreate(true)}>
                  Create a Team
                </Button>
              </div>
            )}

            {teams.length > 0 && (
              <div className="space-y-2 mt-4">
                <p className="text-sm font-medium">Join an existing team:</p>
                {teams
                  .filter((t) => !t.locked)
                  .map((team) => (
                    <div
                      key={team.id}
                      className="flex items-center justify-between rounded border px-3 py-2"
                    >
                      <div>
                        <span className="font-medium text-sm">{team.name}</span>
                        <span className="text-xs text-muted-foreground ml-2">
                          {team.members.length} member{team.members.length !== 1 ? "s" : ""}
                        </span>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isPending}
                        onClick={() => handleAction(() => joinTeam(team.id))}
                      >
                        Join
                      </Button>
                    </div>
                  ))}
                {teams.some((t) => t.locked) && (
                  <p className="text-xs text-muted-foreground">
                    {teams.filter((t) => t.locked).length} team{teams.filter((t) => t.locked).length !== 1 ? "s" : ""} locked
                  </p>
                )}
              </div>
            )}
          </>
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}
