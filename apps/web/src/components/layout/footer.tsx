import Link from "next/link";

export function Footer() {
  return (
    <footer className="border-t bg-card mt-auto">
      <div className="mx-auto max-w-7xl px-4 py-12">
        <div className="grid gap-8 sm:grid-cols-2 md:grid-cols-4">
          <div className="space-y-4">
            <Link href="/" className="font-bold text-lg tracking-tight flex items-center gap-2">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="3" width="20" height="18" rx="2" />
                <path d="M2 9h20" />
                <path d="M8 15l2 2 4-4" />
              </svg>
              Panelist
            </Link>
            <p className="text-sm text-muted-foreground leading-relaxed">
              The all-in-one platform for hackathons, conferences, and competitions.
            </p>
          </div>

          <div className="space-y-3">
            <h4 className="font-semibold text-sm">Platform</h4>
            <nav aria-label="Platform links" className="flex flex-col gap-2 text-sm text-muted-foreground">
              <Link href="/events" className="hover:text-foreground transition-colors">Browse Events</Link>
              <Link href="/sponsors" className="hover:text-foreground transition-colors">Sponsors</Link>
              <Link href="/signup" className="hover:text-foreground transition-colors">Sign Up</Link>
              <Link href="/login" className="hover:text-foreground transition-colors">Sign In</Link>
            </nav>
          </div>

          <div className="space-y-3">
            <h4 className="font-semibold text-sm">Company</h4>
            <nav className="flex flex-col gap-2 text-sm text-muted-foreground">
              <Link href="/about" className="hover:text-foreground transition-colors">About</Link>
              <Link href="/contact" className="hover:text-foreground transition-colors">Contact</Link>
            </nav>
          </div>

          <div className="space-y-3">
            <h4 className="font-semibold text-sm">Legal</h4>
            <nav className="flex flex-col gap-2 text-sm text-muted-foreground">
              <Link href="/privacy" className="hover:text-foreground transition-colors">Privacy Policy</Link>
              <Link href="/terms" className="hover:text-foreground transition-colors">Terms of Service</Link>
            </nav>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-muted-foreground">
          <p>&copy; 2026 Panelist. All rights reserved.</p>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="hover:text-foreground transition-colors">Privacy</Link>
            <Link href="/terms" className="hover:text-foreground transition-colors">Terms</Link>
            <Link href="/contact" className="hover:text-foreground transition-colors">Contact</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
