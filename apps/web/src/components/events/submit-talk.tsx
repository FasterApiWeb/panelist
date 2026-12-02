"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { submitTalk } from "@/lib/actions/talks";

export function SubmitTalkForm({ eventId }: { eventId: string }) {
  const [title, setTitle] = useState("");
  const [abstract, setAbstract] = useState("");
  const [format, setFormat] = useState("talk");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const router = useRouter();

  if (submitted) {
    return (
      <Card>
        <CardContent className="py-6 text-center">
          <p className="text-sm text-muted-foreground">
            Your talk has been submitted for review.
          </p>
          <Button
            variant="ghost"
            size="sm"
            className="mt-2"
            onClick={() => setSubmitted(false)}
          >
            Submit another
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Submit a Talk</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <Input
          placeholder="Talk title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <Textarea
          placeholder="Abstract (optional)"
          value={abstract}
          onChange={(e) => setAbstract(e.target.value)}
          rows={3}
        />
        <Select value={format} onValueChange={(v) => v && setFormat(v)}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="talk" label="Talk">Talk</SelectItem>
            <SelectItem value="workshop" label="Workshop">Workshop</SelectItem>
            <SelectItem value="panel" label="Panel">Panel</SelectItem>
          </SelectContent>
        </Select>
        <div className="flex gap-2">
          <Button
            disabled={isPending || !title.trim()}
            onClick={() => {
              setError(null);
              startTransition(async () => {
                const result = await submitTalk(eventId, {
                  title,
                  abstract: abstract || undefined,
                  format,
                });
                if (result.error) setError(result.error);
                else {
                  setTitle("");
                  setAbstract("");
                  setFormat("talk");
                  setSubmitted(true);
                  router.refresh();
                }
              });
            }}
          >
            Submit
          </Button>
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}
