"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { RoleToggle } from "./role-toggle";
import { ThemeToggle } from "./theme-toggle";
import { useRole } from "./role-provider";
import { authClient } from "@/lib/better-auth/client";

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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const canCreate = role === "organizer" || adminEnabled;

  async function handleSignOut() {
    setMobileMenuOpen(false);
    await authClient.signOut().catch(() => undefined);
    router.push("/");
    router.refresh();
  }

  const navLinks = user
    ? [
        { href: "/dashboard", label: "Dashboard", show: true },
        { href: "/events/new", label: "Create Event", show: canCreate },
        { href: "/events", label: "Events", show: true },
        { href: "/sponsors", label: "Sponsors", show: true },
        { href: "/series", label: "Series", show: canCreate },
        { href: "/tickets", label: "Tickets", show: true },
        { href: "/settings", label: "Settings", show: true },
        { href: "/admin", label: "Admin", show: adminEnabled },
      ].filter((item) => item.show)
    : [
        { href: "/events", label: "Events", show: true },
        { href: "/sponsors", label: "Sponsors", show: true },
        { href: "/about", label: "About", show: true },
        { href: "/contact", label: "Contact", show: true },
      ];

  return (
    <header className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:px-4">
        <div className="flex items-center gap-2 md:gap-6 min-w-0">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="md:hidden shrink-0 h-10 w-10"
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-drawer"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </Button>

          <Link href="/" className="font-bold text-lg sm:text-xl tracking-tight flex items-center gap-1.5 sm:gap-2 shrink-0">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-primary sm:h-[26px] sm:w-[26px]"
              aria-hidden="true"
            >
              <rect x="2" y="3" width="20" height="18" rx="2" />
              <path d="M2 9h20" />
              <path d="M8 15l2 2 4-4" />
            </svg>
            Panelist
          </Link>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-5 text-sm">
            {navLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={pathname === item.href ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground transition-colors"}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          <ThemeToggle />
          {user ? (
            <>
              <Link
                href="/notifications"
                className="relative inline-flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                aria-label="Notifications"
                title="Notifications"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                  <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                </svg>
                {unreadNotifications > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-medium text-destructive-foreground">
                    {unreadNotifications > 9 ? "9+" : unreadNotifications}
                  </span>
                )}
              </Link>
              <div className="hidden sm:block">
                <RoleToggle />
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setAdminEnabled(!adminEnabled)}
                  aria-pressed={adminEnabled}
                  className={`hidden sm:inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                    adminEnabled
                      ? "border-destructive/50 bg-destructive/10 text-destructive"
                      : "border-input bg-background text-muted-foreground hover:bg-accent"
                  }`}
                  title={adminEnabled ? "Disable admin mode" : "Enable admin mode"}
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  </svg>
                  Admin
                </button>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <button
                      type="button"
                      aria-label="Account menu"
                      className="inline-flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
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
                  <DropdownMenuItem onClick={() => router.push("/tickets")}>
                    Tickets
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
            <div className="flex items-center gap-1.5 sm:gap-2">
              <Button variant="ghost" size="sm" className="h-10 sm:h-8 px-2.5 sm:px-3 text-sm" render={<Link href="/login" />}>
                Sign in
              </Button>
              <Button size="sm" className="h-10 sm:h-8 px-3 text-sm" render={<Link href="/signup" />}>
                Sign up
              </Button>
            </div>
          )}
        </div>
      </div>

      <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <SheetContent id="mobile-nav-drawer" side="left" className="w-72 p-0 flex flex-col">
          <SheetHeader className="border-b px-4 py-3 text-left">
            <SheetTitle>Panelist</SheetTitle>
          </SheetHeader>

          <nav aria-label="Mobile navigation" className="flex-1 overflow-y-auto p-4 space-y-1">
            {navLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex min-h-11 items-center justify-between rounded-md px-3 py-2.5 text-sm transition-colors ${
                  pathname === item.href
                    ? "bg-accent font-medium text-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                <span>{item.label}</span>
              </Link>
            ))}

            {user && (
              <Link
                href="/notifications"
                onClick={() => setMobileMenuOpen(false)}
                className={`flex min-h-11 items-center justify-between rounded-md px-3 py-2.5 text-sm transition-colors ${
                  pathname === "/notifications"
                    ? "bg-accent font-medium text-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                <span>Notifications</span>
                {unreadNotifications > 0 && (
                  <span className="rounded-full bg-destructive px-1.5 py-0.5 text-[10px] font-medium text-destructive-foreground">
                    {unreadNotifications > 9 ? "9+" : unreadNotifications}
                  </span>
                )}
              </Link>
            )}

            {user && (
              <div className="pt-4 mt-4 border-t space-y-3">
                <div className="space-y-1.5 px-1">
                  <span className="text-xs font-medium text-muted-foreground">
                    Active Role
                  </span>
                  <div>
                    <RoleToggle />
                  </div>
                </div>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setAdminEnabled(!adminEnabled)}
                    aria-pressed={adminEnabled}
                    className={`w-full min-h-11 inline-flex items-center justify-between rounded-md border px-3 py-2.5 text-xs font-medium transition-colors ${
                      adminEnabled
                        ? "border-destructive/50 bg-destructive/10 text-destructive"
                        : "border-input bg-background text-muted-foreground hover:bg-accent"
                    }`}
                  >
                    <span>Admin Mode</span>
                    <span>{adminEnabled ? "On" : "Off"}</span>
                  </button>
                )}
              </div>
            )}
          </nav>

          <div className="border-t p-4">
            {user ? (
              <div className="space-y-3">
                <div>
                  <p className="text-sm font-medium truncate">{user.name || "User"}</p>
                  <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-11 w-full text-sm"
                  onClick={handleSignOut}
                >
                  Sign out
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-11 w-full text-sm"
                  render={<Link href="/login" onClick={() => setMobileMenuOpen(false)} />}
                >
                  Sign in
                </Button>
                <Button
                  size="sm"
                  className="h-11 w-full text-sm"
                  render={<Link href="/signup" onClick={() => setMobileMenuOpen(false)} />}
                >
                  Sign up
                </Button>
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </header>
  );
}
