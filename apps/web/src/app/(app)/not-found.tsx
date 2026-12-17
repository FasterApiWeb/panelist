import Link from "next/link";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function AppNotFound() {
  return (
    <div className="flex items-center justify-center py-16">
      <Card className="w-full max-w-md text-center">
        <CardHeader className="justify-items-center space-y-3">
          <div className="flex size-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
            <SearchX className="size-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              404 — Not Found
            </p>
            <CardTitle className="text-xl">We couldn&apos;t find that</CardTitle>
            <CardDescription>
              This event, profile, or page may have been removed or requires an
              invitation to view.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-muted-foreground">
            If you believe this is a mistake, confirm you are signed in with the
            invited account.
          </p>
        </CardContent>
        <CardFooter className="flex-wrap justify-center gap-2">
          <Button render={<Link href="/events" />}>Browse Events</Button>
          <Button variant="outline" render={<Link href="/dashboard" />}>
            Dashboard
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
