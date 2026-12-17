"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  askQuestion,
  answerQuestion,
  upvoteQuestion,
  deleteQuestion,
} from "@/lib/actions/qa";

type QuestionData = {
  id: string;
  body: string;
  upvotes: number;
  createdAt: string;
  author: { name: string | null };
  answers: {
    id: string;
    body: string;
    createdAt: string;
    author: { name: string | null };
  }[];
};

export function QASection({
  eventId,
  questions,
  canAnswer,
  canAsk,
  userId,
}: {
  eventId: string;
  questions: QuestionData[];
  canAnswer: boolean;
  canAsk: boolean;
  userId?: string;
}) {
  const [showAsk, setShowAsk] = useState(false);
  const [questionBody, setQuestionBody] = useState("");
  const [answeringId, setAnsweringId] = useState<string | null>(null);
  const [answerBody, setAnswerBody] = useState("");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  function handleAction(action: () => Promise<{ error?: string; success?: boolean }>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.error) setError(result.error);
      else router.refresh();
    });
  }

  const sorted = [...questions].sort((a, b) => b.upvotes - a.upvotes);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>Q&A ({questions.length})</CardTitle>
          {canAsk && (
            <Button size="sm" onClick={() => setShowAsk(true)}>
              Ask a Question
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {showAsk && (
          <div className="rounded border p-4 space-y-3">
            <Textarea
              placeholder="What's your question?"
              value={questionBody}
              onChange={(e) => setQuestionBody(e.target.value)}
              rows={2}
            />
            <div className="flex gap-2">
              <Button
                size="sm"
                disabled={isPending || !questionBody.trim()}
                onClick={() => {
                  handleAction(() => askQuestion(eventId, questionBody));
                  setQuestionBody("");
                  setShowAsk(false);
                }}
              >
                Submit
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setShowAsk(false)}>
                Cancel
              </Button>
            </div>
          </div>
        )}

        {sorted.length === 0 && !showAsk ? (
          <p className="text-sm text-muted-foreground py-2 text-center">
            No questions yet.
          </p>
        ) : (
          sorted.map((q) => (
            <div key={q.id} className="rounded border px-4 py-3 space-y-2">
              <div className="flex items-start gap-3">
                <div className="flex flex-col items-center gap-1 pt-0.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 w-7 p-0"
                    aria-label="Upvote question"
                    disabled={isPending}
                    onClick={() => handleAction(() => upvoteQuestion(q.id))}
                  >
                    <span aria-hidden="true">&#9650;</span>
                  </Button>
                  <span className="text-sm font-medium tabular-nums">{q.upvotes}</span>
                </div>
                <div className="flex-1 space-y-1">
                  <p className="text-sm">{q.body}</p>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>{q.author.name ?? "Anonymous"}</span>
                    <span>·</span>
                    <span>{new Date(q.createdAt).toLocaleString()}</span>
                    {userId && (q.author as { id?: string }).id === userId && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-5 px-1 text-xs text-destructive"
                        disabled={isPending}
                        onClick={() => handleAction(() => deleteQuestion(q.id))}
                      >
                        Delete
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              {q.answers.length > 0 && (
                <div className="ml-10 space-y-2">
                  {q.answers.map((a) => (
                    <div key={a.id} className="border-l-2 border-primary/20 pl-3 py-1">
                      <p className="text-sm">{a.body}</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {a.author.name} · {new Date(a.createdAt).toLocaleString()}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {canAnswer && answeringId === q.id ? (
                <div className="ml-10 space-y-2">
                  <Textarea
                    placeholder="Your answer..."
                    value={answerBody}
                    onChange={(e) => setAnswerBody(e.target.value)}
                    rows={2}
                  />
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      disabled={isPending || !answerBody.trim()}
                      onClick={() => {
                        handleAction(() => answerQuestion(q.id, answerBody));
                        setAnswerBody("");
                        setAnsweringId(null);
                      }}
                    >
                      Reply
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setAnsweringId(null);
                        setAnswerBody("");
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : canAnswer ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="ml-10 text-xs"
                  onClick={() => setAnsweringId(q.id)}
                >
                  Answer
                </Button>
              ) : null}
            </div>
          ))
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}
