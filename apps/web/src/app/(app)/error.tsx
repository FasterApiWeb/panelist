"use client";

import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex items-center justify-center py-16" role="alert">
      <Card className="w-full max-w-md text-center">
        <CardHeader className="justify-items-center space-y-3">
          <div className="flex size-12 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
            <AlertTriangle className="size-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <CardTitle className="text-xl">Something went wrong</CardTitle>
            <CardDescription>
              We ran into an unexpected problem while loading this page. Your
              data has not been lost.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-muted-foreground">
            Try reloading this view, or return to Events or your Dashboard.
            {error.digest ? ` (Reference: ${error.digest})` : ""}
          </p>
        </CardContent>
        <CardFooter className="flex-wrap justify-center gap-2">
          <Button type="button" onClick={reset}>
            <RotateCcw className="size-4" aria-hidden="true" />
            Try again
          </Button>
          <Button variant="outline" render={<Link href="/events" />}>
            Browse Events
          </Button>
          <Button variant="ghost" render={<Link href="/dashboard" />}>
            Dashboard
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
