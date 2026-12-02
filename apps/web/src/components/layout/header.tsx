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
  unreadNotifications?: number;
}

export function Header({ user, unreadNotifications = 0 }: HeaderProps) {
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
          <Link href="/" className="font-bold text-xl tracking-tight flex items-center gap-2">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-primary">
              <rect x="2" y="3" width="20" height="18" rx="2" />
              <path d="M2 9h20" />
              <path d="M8 15l2 2 4-4" />
            </svg>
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
              {canCreate && (
                <Link
                  href="/series"
                  className={pathname === "/series" ? "font-medium" : "text-muted-foreground hover:text-foreground"}
                >
                  Series
                </Link>
              )}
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
              <Link
                href="/notifications"
                className="relative inline-flex items-center justify-center rounded-md p-2 text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                title="Notifications"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                  <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                </svg>
                {unreadNotifications > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-medium text-destructive-foreground">
                    {unreadNotifications > 9 ? "9+" : unreadNotifications}
                  </span>
                )}
              </Link>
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
