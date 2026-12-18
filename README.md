# Questline

A simple tracker for Android: habits, meds, self care and learning, in light and dark.

- **Lists you swipe between.** Each list ("Habits", "Meds", "Self care", or your own) is a page on the home screen. Tap an item's ring to log it; long-press to undo.
- **Four ways to track.**
  - **Times a day or week:** N times a day (every day or chosen weekdays) or N times a week.
  - **Time since last:** how long since a haircut or changing the bedsheets, with the usual gap and an optional reminder after N days. Or "stay away from it", where the run without it is the record to beat.
  - **Topics to learn:** a subject split into sections and topics you tick off, with study links, a study streak, pace, and optional reviews after N days. A study plan file (the Prep Map generator's quest file) imports as one item per subject.
  - **Screen-time limit:** kept on days your phone use, read from Android, stays under a limit.
- **Log pages (a done list).** Write what you did, one line at a time ("Cooked lunch", "Walk 3.2 km", "Paid EB bill ₹1,240"). Things you log often become one-tap chips. Optional tags (Home, Family, Health…), amounts and notes. Today reads as a story with your tracker checks, and the day's journal sits underneath. Totals per week, month and year, by day and by tag; a calendar; "when did I last…" search; an optional evening nudge; and frequent entries can become habits.
- **Reminders.** At fixed times, every X minutes between two times, or X minutes after your last check, until the day's goal is met. Each reminder has ✓ Done and Snooze buttons.
- **History.** Every check keeps its time. Each item shows its current and longest streak (with dates), a 15-week heatmap, a month of rings and a year view, kept rates for 7 days, 30 days and all time, and today's check times. You can remove a check or add one you forgot.
- **Med stock.** Track how many are left; each check uses some, and a refill reminder comes before they run out.
- **Family.** Share a list (say, Meds) with someone on the same server. They see it live and read-only, and can get an evening alert if something's not done.
- **Reminders keep going** even if you don't open the app: a background task replans them about hourly.
- **Log from anywhere.** Type into the evening nudge ("Cooked, temple") or tap a chip on the home-screen widget.
- **Export** checks, the log or the journal as CSV (for a doctor's visit, a spreadsheet, or a backup). **App lock** with fingerprint or PIN.
- **Accounts.** Sign in or create an account with an invite code; "Forgot password?" works once the server has email set up.
- **Each item has its own colour and icon.** The rest of the app stays black and white, following the phone's light or dark setting.
- **Also:** a home-screen widget, an optional journal, and an optional weekly AI summary written on your own server.

## License

Questline is **source-available** under the [PolyForm Noncommercial License 1.0.0](LICENSE.md): you may use, study, modify and share it for any noncommercial purpose (personal use, learning, research, hobby projects, charities, schools). **Selling it, or using it commercially, requires the author's written permission.**

The name "Questline" and its icon are not licensed for use in other apps, so a fork must use its own name and icon.

## Credentials and self-hosting

There are no secrets in this repo. The sync server URL and your login are entered in the app and kept in the phone's secure storage; server accounts, data and certificates live only on your server; the Android signing key is held by EAS. To fork, change the Android package ID, run `eas init --force`, and host your own server. Full details: [SECURITY.md](SECURITY.md).

## Stack

Expo SDK 57 (React Native + TypeScript), expo-router, expo-sqlite + Drizzle ORM (local-first), expo-notifications, react-native-svg + Reanimated (progress rings), Inter, react-native-android-widget. Syncs to a self-hosted PocketBase server (see [server/README.md](server/README.md) for the PC/Tailscale setup and [server/deploy/README.md](server/deploy/README.md) for a Linux VM).

## Run it on your phone

The widget, screen time and exact reminders need a development build (`npx expo run:android`, or `eas build --profile development`); most of the app also runs in Expo Go.

1. `npm install`
2. `npm start`, then open it on the phone. The phone and PC must be on the same Wi-Fi; otherwise use `npx expo start --tunnel`.

## Scripts

| Command | What it does |
|---|---|
| `npm start` | Start the dev server |
| `npm test` | Unit tests (Vitest) |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |
| `npm run db:generate` | Generate a Drizzle migration after editing `src/db/schema.ts` |
| `node scripts/generate-icons.mjs` | Re-render the logo and every app icon from `assets/brand/questline-logo.svg` |
| `powershell -File server/package.ps1` | Build `dist/questline-server.tar.gz` for a Linux server |

## Layout

```
src/
  app/            screens: index (list pages), item/[id] (history), edit (add/edit item),
                  lists, journal, summary, settings
  engine/         pure logic, no React or DB: days, streaks and kept rates (tracker),
                  the reminder plan (reminders), weekly summary numbers (weekly) + tests
  data/           TrackerProvider: live DB queries -> per-item summaries for every screen
  db/             Drizzle schema, client, actions, queries
  effects.ts      after any change: replan reminders, redraw the widget, sync
  notifications/  channels, reminder scheduling, Done/Snooze actions
  widget/         home-screen widget
  sync/           PocketBase client, table mapping, push/pull engine, status
  review/         weekly AI summary requests
  ui/, theme/     simple components and light/dark colours
drizzle/          generated SQL migrations (bundled into the app)
server/           PocketBase migrations and hooks, packaging
```

The previous game version of the app is kept on the `archive/questline-game` branch.
