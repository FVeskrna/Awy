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

## 2. Personal vs professional — *done (first version)*

- [x] **Work / Personal switch.** All · Work · Personal in the desktop sidebar and on Today (phone), remembered per device. Settings › Spaces assigns modules, Notes folders, Task categories and Snippet tags to Work, Personal or Both; the other side is hidden from lists, Today, widgets, navigation, All apps search and Capture. Needs the `space_map` migration to sync across devices.
- [ ] **Follow working hours** on desktop (switch to Work automatically during the day).

## 3. Glue between modules

- [ ] **Search everything** — ⌘K and All apps search content (tasks, notes, snippets, gift ideas, …), not just apps and actions.
- [ ] **Link items** — task ↔ note, worklog ↔ task, generalising Whiteboard's references.

## 4. Getting things in

- [ ] **Share to AWY** from other apps: Android share target via the PWA manifest; an Apple Shortcut for iPhone.
- [ ] **Desktop quick capture** — global shortcut and a browser bookmarklet (save page as note / snippet / gift idea).

## 5. Time: reminders and calendar

- [ ] **Reminders / notifications** for due tasks (web push works for installed PWAs on iOS and Android).
- [ ] **Recurring tasks.**
- [ ] **Calendar** — read-only Google Calendar in Today and Navigator.
- [ ] **Birthdays in Gift Ideas** — a date per person with a reminder ahead of time.

## 6. Smaller gaps

- [ ] **Bookmarks / read-later.**
- [ ] **Subscriptions & renewals** (extends Smart Asset).
- [ ] **More developer tools** — HTTP request runner, regex tester, cron explainer, SQL formatter.

---

## Done recently

- Mobile redesign: Today, Capture, All apps, labelled tab bar, phone layouts for Tasks and Notes, pinned module headers (PR #1, #2).
- Gift Ideas module (PR #1).
