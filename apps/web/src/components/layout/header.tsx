"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { RoleToggle } from "./role-toggle";
import { ThemeToggle } from "./theme-toggle";
import { useRole } from "./role-provider";
import { createClient } from "@/lib/supabase/client";

interface HeaderProps {
  user: {
    email: string;
    name?: string;
    avatarUrl?: string;
    isAdmin?: boolean;
  } | null;
}

export function Header({ user }: HeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { role, isAdmin, adminEnabled, setAdminEnabled } = useRole();

  const canCreate = role === "organizer" || adminEnabled;

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4">
        <div className="flex items-center gap-6">
          <Link href="/" className="font-bold text-lg tracking-tight">
            Panelist
          </Link>
          {user && (
            <nav className="hidden md:flex items-center gap-4 text-sm">
              <Link
                href="/dashboard"
                className={pathname === "/dashboard" ? "font-medium" : "text-muted-foreground hover:text-foreground"}
              >
                Dashboard
              </Link>
              {canCreate && (
                <Link
                  href="/events/new"
                  className={pathname === "/events/new" ? "font-medium" : "text-muted-foreground hover:text-foreground"}
                >
                  Create Event
                </Link>
              )}
              <Link
                href="/events"
                className={pathname === "/events" ? "font-medium" : "text-muted-foreground hover:text-foreground"}
              >
                Events
              </Link>
              <Link
                href="/settings"
                className={pathname === "/settings" ? "font-medium" : "text-muted-foreground hover:text-foreground"}
              >
                Settings
              </Link>
              {adminEnabled && (
                <Link
                  href="/admin"
                  className={pathname === "/admin" ? "font-medium" : "text-muted-foreground hover:text-foreground"}
                >
                  Admin
                </Link>
              )}
            </nav>
          )}
        </div>

        <div className="flex items-center gap-3">
          <ThemeToggle />
          {user ? (
            <>
              <RoleToggle />
              {isAdmin && (
                <button
                  onClick={() => setAdminEnabled(!adminEnabled)}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                    adminEnabled
                      ? "border-destructive/50 bg-destructive/10 text-destructive"
                      : "border-input bg-background text-muted-foreground hover:bg-accent"
                  }`}
                  title={adminEnabled ? "Disable admin mode" : "Enable admin mode"}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  </svg>
                  Admin
                </button>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <button className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <Avatar className="h-8 w-8">
                        <AvatarFallback className="text-xs">
                          {(user.name || user.email).charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                    </button>
                  }
                />
                <DropdownMenuContent align="end" className="w-48">
                  <div className="px-2 py-1.5">
                    <p className="text-sm font-medium">{user.name || "User"}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {user.email}
                    </p>
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => router.push("/dashboard")}>
                    Dashboard
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => router.push("/settings")}>
                    Settings
                  </DropdownMenuItem>
                  {adminEnabled && (
                    <DropdownMenuItem onClick={() => router.push("/admin")}>
                      Admin
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleSignOut}>
                    Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" render={<Link href="/login" />}>
                Sign in
              </Button>
              <Button size="sm" render={<Link href="/signup" />}>
                Sign up
              </Button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
