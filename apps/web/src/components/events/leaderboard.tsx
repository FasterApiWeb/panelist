"use client";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type ResultData = {
  id: string;
  rank: number | null;
  raw: number | null;
  normalized: number | null;
  overrideReason: string | null;
  track: { name: string };
  submission: {
    title: string;
    team: { name: string };
  };
};

function medal(rank: number | null): string {
  if (rank === 1) return "🥇";
  if (rank === 2) return "🥈";
  if (rank === 3) return "🥉";
  return "";
}

export function Leaderboard({
  results,
  showScores,
}: {
  results: ResultData[];
  showScores: boolean;
}) {
  const byTrack = new Map<string, ResultData[]>();
  for (const r of results) {
    const existing = byTrack.get(r.track.name) ?? [];
    existing.push(r);
    byTrack.set(r.track.name, existing);
  }

  for (const [, trackResults] of byTrack) {
    trackResults.sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
  }

  if (results.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Results</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground text-center py-4">
            No results published yet.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold">Results</h2>
      {Array.from(byTrack.entries()).map(([trackName, trackResults]) => (
        <Card key={trackName}>
          <CardHeader>
            <CardTitle className="text-base">{trackName}</CardTitle>
            <CardDescription>{trackResults.length} submissions ranked</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {trackResults.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between rounded border px-3 py-2 text-sm"
                >
                  <div className="flex items-center gap-2">
                    {r.rank && (
                      <span className="font-mono font-bold w-6 text-center">
                        {medal(r.rank) || `#${r.rank}`}
                      </span>
                    )}
                    <div>
                      <span className="font-medium">{r.submission.title}</span>
                      <span className="text-muted-foreground ml-2">
                        by {r.submission.team.name}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {showScores && r.normalized != null && (
                      <Badge variant="secondary" className="text-xs font-mono">
                        {r.normalized.toFixed(2)}
                      </Badge>
                    )}
                    {r.rank && r.rank <= 3 && (
                      <Badge variant="default" className="text-xs">
                        #{r.rank}
                      </Badge>
                    )}
                    {r.overrideReason && (
                      <Badge variant="outline" className="text-xs">
                        Override
                      </Badge>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
