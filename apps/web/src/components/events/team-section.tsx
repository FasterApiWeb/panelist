"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { createTeam, joinTeam, leaveTeam } from "@/lib/actions/teams";

type TeamData = {
  id: string;
  name: string;
  captainId: string;
  members: { userId: string; user: { name: string | null; email: string } }[];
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

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {myTeam ? `Your Team: ${myTeam.name}` : "Teams"}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {myTeam ? (
          <div className="space-y-2">
            <div className="space-y-1">
              {myTeam.members.map((m) => (
                <div key={m.userId} className="flex items-center justify-between text-sm">
                  <span>
                    {m.user.name || m.user.email}
                    {m.userId === myTeam.captainId && " (Captain)"}
                  </span>
                </div>
              ))}
            </div>
            {myTeam.captainId !== userId && (
              <Button
                variant="outline"
                size="sm"
                disabled={isPending}
                onClick={() => {
                  startTransition(async () => {
                    const result = await leaveTeam(myTeam.id);
                    if (result.error) setError(result.error);
                    else router.refresh();
                  });
                }}
              >
                Leave Team
              </Button>
            )}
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
                    onClick={() => {
                      setError(null);
                      startTransition(async () => {
                        const result = await createTeam(eventId, teamName);
                        if (result.error) setError(result.error);
                        else {
                          setShowCreate(false);
                          router.refresh();
                        }
                      });
                    }}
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
                {teams.map((team) => (
                  <div
                    key={team.id}
                    className="flex items-center justify-between rounded border px-3 py-2"
                  >
                    <div>
                      <span className="font-medium text-sm">{team.name}</span>
                      <span className="text-xs text-muted-foreground ml-2">
                        {team.members.length} member(s)
                      </span>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isPending}
                      onClick={() => {
                        startTransition(async () => {
                          const result = await joinTeam(team.id);
                          if (result.error) setError(result.error);
                          else router.refresh();
                        });
                      }}
                    >
                      Join
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}
