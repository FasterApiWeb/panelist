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

export default function RootNotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-16">
      <Card className="w-full max-w-md text-center">
        <CardHeader className="justify-items-center space-y-3">
          <div className="flex size-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
            <SearchX className="size-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              404 — Not Found
            </p>
            <CardTitle className="text-xl">Page not found</CardTitle>
            <CardDescription>
              The page you&apos;re looking for doesn&apos;t exist, was moved, or
              isn&apos;t available to view.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-muted-foreground">
            Check the web address or explore public events on Panelist.
          </p>
        </CardContent>
        <CardFooter className="flex-wrap justify-center gap-2">
          <Button render={<Link href="/events" />}>Browse Events</Button>
          <Button variant="outline" render={<Link href="/" />}>
            Go Home
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
