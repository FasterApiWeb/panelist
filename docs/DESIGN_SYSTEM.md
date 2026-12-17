# Panelist Design System & UI Guidelines

> **Stack:** Next.js 16 (App Router, `cacheComponents: true`) · React 19 · Tailwind CSS v4 · shadcn/ui v4 (`base-nova`, `@base-ui/react`) · Lucide Icons  
> **Scope:** Design tokens, theming, Base UI component conventions, responsive layout rules, WCAG 2.1 AA accessibility, and loading/empty/error UX patterns.

---

## 1. Design Tokens & Tailwind CSS v4

All theme tokens live in [`apps/web/src/app/globals.css`](../apps/web/src/app/globals.css) using Tailwind CSS v4 `@theme inline` mapped to CSS custom properties in `:root` (light mode) and `.dark` (dark mode).

### 1.1 Color Palette (OKLCH Warm Neutral)

Panelist uses perceptually uniform OKLCH colors with a warm stone/neutral hue (`60`–`85`). Components MUST use semantic token classes (e.g., `bg-background`, `text-muted-foreground`, `border-border`) rather than hardcoded hex/RGB values.

| Token | CSS Variable | Light (`:root`) | Dark (`.dark`) | Usage |
| --- | --- | --- | --- | --- |
| Background | `--background` | `oklch(0.97 0.005 85)` | `oklch(0.17 0.008 60)` | Page canvas (`bg-background`) |
| Foreground | `--foreground` | `oklch(0.185 0.01 60)` | `oklch(0.93 0.005 85)` | Primary body copy (`text-foreground`) |
| Card | `--card` | `oklch(0.985 0.003 85)` | `oklch(0.22 0.008 60)` | Elevated surfaces (`bg-card`) |
| Popover | `--popover` | `oklch(0.985 0.003 85)` | `oklch(0.22 0.008 60)` | Dialogs, sheets, menus, toasts |
| Primary | `--primary` | `oklch(0.25 0.01 60)` | `oklch(0.93 0.005 85)` | Primary CTAs, active checkboxes/switches |
| Secondary | `--secondary` | `oklch(0.945 0.008 85)` | `oklch(0.28 0.008 60)` | Secondary buttons and badges |
| Muted | `--muted` | `oklch(0.94 0.008 85)` | `oklch(0.28 0.008 60)` | Skeletons, tab tracks, subtle containers |
| Muted Foreground | `--muted-foreground` | `oklch(0.5 0.01 60)` | `oklch(0.65 0.008 60)` | Captions, metadata, helper copy |
| Accent | `--accent` | `oklch(0.94 0.008 85)` | `oklch(0.28 0.008 60)` | Hover states on menu items and ghost links |
| Destructive | `--destructive` | `oklch(0.577 0.245 27.325)` | `oklch(0.704 0.191 22.216)` | Error alerts, delete actions, validation states |
| Border / Input | `--border` / `--input` | `oklch(0.9 0.01 85)` | `oklch(1 0.005 85 / 10–15%)` | Hairline dividers and form borders |
| Focus Ring | `--ring` | `oklch(0.65 0.01 60)` | `oklch(0.5 0.008 60)` | Keyboard `focus-visible` outlines |

### 1.2 Typography & Radius Scale

- **Fonts** (loaded in [`apps/web/src/app/layout.tsx`](../apps/web/src/app/layout.tsx) via `next/font/google`):
  - `--font-sans`: `var(--font-geist-sans), ui-sans-serif, system-ui, sans-serif` (body & UI default)
  - `--font-heading`: `var(--font-geist-sans), ui-sans-serif, system-ui, sans-serif` (`CardTitle`, `DialogTitle`, `SheetTitle`)
  - `--font-mono`: `var(--font-geist-mono), ui-monospace, SFMono-Regular, monospace` (tickets, tokens, code)
- **Radius scale** (base `--radius: 0.625rem` / `10px`):
  - `--radius-sm` (`0.6x`), `--radius-md` (`0.8x`), `--radius-lg` (`1x`), `--radius-xl` (`1.4x`), `--radius-2xl` (`1.8x`), `--radius-3xl` (`2.2x`), `--radius-4xl` (`2.6x`).

### 1.3 Light & Dark Theme Switching

- Dark mode uses `@custom-variant dark (&:is(.dark *));` driven by the `.dark` class on `<html>`.
- Pre-hydration inline script in [`apps/web/src/app/layout.tsx`](../apps/web/src/app/layout.tsx) reads `localStorage.getItem("theme") === "dark"` to prevent flash of wrong theme without blocking SSR/PPR.
- **CSP note:** `script-src` in `apps/web/src/proxy.ts` allows `'unsafe-inline'` because PPR shells can't carry nonces and Next.js streams page data through inline scripts. Don't add script hashes or nonces to it: browsers then ignore `'unsafe-inline'` and every inline script is blocked, so the app never hydrates.

---

## 2. shadcn/ui v4 & Base UI Conventions

Panelist uses shadcn/ui v4 (`base-nova` style in [`apps/web/components.json`](../apps/web/components.json)) backed by `@base-ui/react` primitives rather than Radix UI.

### 2.1 `render` Prop Instead of `asChild`

Base UI components do **not** support Radix's `asChild` prop. Use `render` to compose elements (such as Next.js `<Link>` inside `<Button>` or `<DialogPrimitive.Close>`):

```tsx
// Correct (Base UI)
<Button render={<Link href="/events" />}>Browse Events</Button>

// Incorrect (Radix-only — will fail or drop styles)
<Button asChild><Link href="/events">Browse Events</Link></Button>
```

### 2.2 `nativeButton` Rule

[`apps/web/src/components/ui/button.tsx`](../apps/web/src/components/ui/button.tsx) sets `nativeButton={!render}` automatically on `<ButtonPrimitive>` and forwards `...props`.
- When rendering a standard `<button>` (no `render` prop), `nativeButton` defaults to `true`.
- When rendering an `<a>` or `<Link>` via `render={<Link ... />}`, `nativeButton` defaults to `false` so Base UI does not attach invalid button attributes or trigger accessibility warnings.
- If wrapping a custom non-button element directly with Base UI primitives, pass `nativeButton={false}` explicitly.

### 2.3 `SelectItem` `label` Prop

In [`apps/web/src/components/ui/select.tsx`](../apps/web/src/components/ui/select.tsx), Base UI `SelectValue` reads the `label` prop from `SelectItem` (or displays the raw `value` string if `label` is omitted). **Always pass `label`** on `<SelectItem>`:

```tsx
<SelectItem value="hackathon" label="Hackathon" />
```

### 2.4 Utility & Slot Conventions

- Import `cn` from `"cn"` inside `components/ui/**` (matching existing primitives).
- Every primitive exposes `data-slot="..."` attributes for consistent parent/child CSS selectors.

---

## 3. Responsive Breakpoints & Layout Containers

Panelist is mobile-first using standard Tailwind v4 breakpoints:

| Prefix | Min Width | Target Layouts |
| --- | --- | --- |
| *(base)* | `0px` | Single-column stacks, full-width buttons/inputs, mobile nav drawer (`375px` baseline) |
| `sm:` | `640px` | Inline filter bars (`flex-col sm:flex-row`), inline action rows |
| `md:` | `768px` | Desktop top navigation (`hidden md:flex`), 2–3 column card/stat grids |
| `lg:` | `1024px` | 3-column event grids (`lg:grid-cols-3`), 2/3 + 1/3 detail + sidebar layouts (`lg:grid-cols-3`) |

### Container Widths

- **App Shell (`(app)/layout.tsx`):** `mx-auto max-w-7xl px-4 py-6`
- **Event Detail (`events/[slug]`):** `max-w-4xl mx-auto space-y-6`
- **Settings / Forms / Series / Orgs:** `max-w-2xl mx-auto space-y-6`
- **Info / Legal Pages (`(info)/layout.tsx`):** `mx-auto max-w-3xl px-4 py-12 md:py-16`

### Mobile Navigation & Multi-Tab Controls

- **Mobile Navigation (`md:hidden`):** Use `Sheet` (`components/ui/sheet.tsx`) for slide-out navigation drawers on viewports below `md`, preserving desktop `<nav className="hidden md:flex">`.
- **Dense Tabs (e.g., `/events/[slug]/manage`):** Wrap wide `TabsList` bars in horizontally scrollable containers (`overflow-x-auto max-w-full`) or `flex-wrap` with `shrink-0` on `TabsTrigger` so `375px` viewports never suffer page-wide horizontal overflow.

---

## 4. Accessibility (WCAG 2.1 AA / ARIA)

### 4.1 Icon-Only Buttons & Links (Issue #2)

Every interactive control (`<Button>`, `<button>`, `<Link>`, `DialogPrimitive.Close`, `SheetPrimitive.Close`, `ToastPrimitive.Close`) that renders **only an icon or avatar without visible text** MUST provide an accessible name via `aria-label` (and optionally `<span className="sr-only">...</span>`):

- **UI Primitives (`components/ui/**`):**
  - `DialogContent` close button: `aria-label="Close"` + `<span className="sr-only">Close</span>`
  - `SheetContent` close button: `aria-label="Close"` + `<span className="sr-only">Close</span>`
  - `ToastClose`: `aria-label="Close toast"`
- **App Controls:** Use descriptive action labels (e.g., `aria-label="Notifications"`, `aria-label="Open navigation menu"`, `aria-label="Delete draft"`, `aria-label="Toggle theme"`). Avoid generic labels like `"Click"` or `"Icon"`.
- **Decorative Icons:** Add `aria-hidden="true"` to all decorative `<svg>` / Lucide icons inside labeled buttons, inputs, checkboxes, and select items so screen readers do not announce raw SVG geometry.

### 4.2 Focus, Contrast & Motion

- **Focus Indicators:** All interactive primitives share `focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50`. Never use `outline-none` without a visible `focus-visible:` replacement.
- **Reduced Motion:** Animations such as `Skeleton` pulse include `motion-reduce:animate-none`.
- **Touch Targets:** Icon buttons use `size="icon"` (`32px`), `size="icon-sm"` (`28px`), or `size="icon-lg"` (`36px`); small inline hit targets (checkboxes, switches, toast close) expand hit areas with `after:absolute after:-inset-*`.

---

## 5. Loading, Empty & Error UX Patterns

### 5.1 Loading Skeletons (Issue #1)

- **Primitive:** [`apps/web/src/components/ui/skeleton.tsx`](../apps/web/src/components/ui/skeleton.tsx) (`<Skeleton />`) renders `data-slot="skeleton"`, `aria-hidden="true"`, `animate-pulse motion-reduce:animate-none rounded-md bg-muted`.
- **Route Boundaries & PPR `<Suspense>`:** Under Next.js 16 `cacheComponents: true`, dynamic routes stream inside `<Suspense>`. Route-level `loading.tsx` files mirror the actual page structure to prevent Cumulative Layout Shift (CLS):
  - `apps/web/src/app/(app)/loading.tsx` — Header + 3-column summary stats + 2-column list cards
  - `apps/web/src/app/(app)/events/loading.tsx` — Header + 3-control filter bar + 6-card responsive grid (`md:grid-cols-2 lg:grid-cols-3`)
  - `apps/web/src/app/(app)/events/[slug]/loading.tsx` — Hero header + 3-stat row + tab bar + 2/3 main content & 1/3 sidebar grid
- Wrap skeleton containers with `aria-busy="true"` and a concise `aria-label` (e.g., `"Loading events"`).

### 5.2 Empty States

- Render inside a bordered container or `Card`: `rounded-lg border p-12 text-center` with `text-muted-foreground`.
- Explain why nothing is shown and provide at most one primary recovery action (e.g., `"Create an event"` for organizers or `"Browse events"`).

### 5.3 Error & Not-Found Boundaries (Issue #41)

- **Boundaries:**
  - [`apps/web/src/app/not-found.tsx`](../apps/web/src/app/not-found.tsx) — Standalone root 404 (no `(app)` header/footer assumed)
  - [`apps/web/src/app/(app)/not-found.tsx`](../apps/web/src/app/(app)/not-found.tsx) — App-shell 404 for missing/private/unauthorized events or profiles
  - [`apps/web/src/app/(app)/error.tsx`](../apps/web/src/app/(app)/error.tsx) — Client error boundary (`"use client"`, `role="alert"`)
- **Security & Privacy Rule:** Error boundaries MUST **never** display `error.message`, raw stack traces, SQL/Prisma errors, or environment details to end users. Show a calm explanation, optional opaque `error.digest` reference, a `"Try again"` button invoking `reset()`, and safe navigation links (`/events`, `/dashboard`).
