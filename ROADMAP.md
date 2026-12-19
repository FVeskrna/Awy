# AWY Roadmap

**Goal:** AWY is the one place to go for everything — developer tools, task management, notes, gift ideas and more — across both personal and professional life. Desktop-first, genuinely usable on a phone.

What AWY is missing to get there is mostly not more modules: it's trust, glue between modules, ways to get things in, and nudges at the right moment. Ordered by priority.

_Last updated: 19 December 2026_

---

## 1. Trust foundations — *in progress*

You can only make it your single home if it never loses anything and is always there.

- [x] **Stay signed in.** The 72-hour maximum session is replaced by a 30-day inactivity limit per device.
- [x] **Safe saving everywhere.** Saves only delete rows that were loaded and then removed (`lib/dataSafety.ts`); a failed load can no longer wipe snippets, notes, folders or habits. Whiteboard only prunes after a successful load.
- [x] **Export all data.** Settings › Your data downloads everything as JSON.
- [ ] **Automatic backup** (scheduled export).
- [~] **Offline reads.** Tasks, notes, folders, snippets, habits and capacity now fall back to this device's last loaded copy (plus Gift Ideas and Whiteboard already). Still to do: assets, navigator, health, dashboard, worklog history; offline *writes*.
- [x] **Safety net for shipping.** Type errors fixed (0); GitHub Actions type-checks, tests and builds every PR and deploys to GitHub Pages on merge to `main` (needs the Supabase repository secrets).
- [~] **Tests.** Vitest set up; data-safety rules and Gift Ideas parsing covered. Next: services' mapping and Today/Capture logic.

## 2. Personal vs professional — *dropped*

- ~~**Work / Personal switch**~~ — built (PR #4) and removed again on 19 December 2026: AWY stays one shared space for everything. Revisit only if separate per-item lists become a real need.

## 3. Glue between modules

- [x] **Search everything** — ⌘K (desktop) and All apps (phone) search tasks, notes, snippets, gift ideas and people, whiteboards, receipts, habits and the last 180 days of work log, alongside apps and actions. Accent-insensitive, highlights matches, `t:` / `n:` / `s:` / `g:` / `w:` filters, and results open the exact item. Works offline from this device's copies.
- [ ] **Link items** — task ↔ note, worklog ↔ task, generalising Whiteboard's references.

## 4. Getting things in

- [ ] **Share to AWY** from other apps: Android share target via the PWA manifest; an Apple Shortcut for iPhone.
- [ ] **Desktop quick capture** — global shortcut and a browser bookmarklet (save page as note / snippet / gift idea).

## 5. Time: reminders and calendar — *done (Google Calendar pending)*

- [x] **Reminders** — daily push summary (tasks due today, overdue, birthdays 7/1/0 days ahead) at a chosen time per user, via the `send-reminders` Edge Function on a 15-minute schedule. Settings › Notifications. Needs a one-time setup (keys as Supabase secrets, function deploy, schedule).
- [x] **Recurring tasks** — daily, weekdays, weekly, every 2 weeks, monthly, yearly; completing one schedules the next (missed dates skipped). Needs the `recurrence` migration.
- [x] **Calendar module** — month grid + day list of task due dates (with repeat previews), birthdays, warranty ends and work log; add a task on any day.
- [ ] **Google Calendar** events in the calendar (read-only).
- [x] **Birthdays in Gift Ideas** — per person, shown in Calendar and on Today ("Coming up"). Needs the `birthday` migration.

## 6. Smaller gaps

- [ ] **Bookmarks / read-later.**
- [ ] **Subscriptions & renewals** (extends Smart Asset).
- [ ] **More developer tools** — HTTP request runner, regex tester, cron explainer, SQL formatter.

---

## Done recently

- Mobile redesign: Today, Capture, All apps, labelled tab bar, phone layouts for Tasks and Notes, pinned module headers (PR #1, #2).
- Gift Ideas module (PR #1).
