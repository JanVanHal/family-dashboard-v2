# Family Home Dashboard

A local-first, zero-build family dashboard that runs as a static site on GitHub Pages (`https://<user>.github.io/<repo>/`) and can be installed as a PWA on phones and tablets.

Everything is stored in your browser's `localStorage` by default—no sign-in or backend is required to start. When you want multi-device sync across phones, tablets, and desktops, connect a free **Cloudflare Worker + KV** using a shared family sync code (no OAuth or Google Cloud setup needed).

---

## Features

- **Home (Bento Grid):** Today and Tomorrow event cards with quick `+` add buttons, Chores, To-dos, Meals, Board, dual timezone clocks (local + second timezone), and Open-Meteo weather (no API key needed). Drag to reorder or hide cards, and reset layout anytime.
- **Calendar:** Week, Month, and Day detail views with family member filtering (`All family`, `Me`, or individual members), Add/Edit event modal with **Bangkok (`BKK`) / Amsterdam (`AMS`)** timezone conversion, **Sling CSV** import, **Google Calendar / Microsoft 365 (`.ics`)** import, and an **Imported** manager to remove any imported batch cleanly.
- **Unified Lists:** Shopping list, Chores, and To-dos with member assignment, starred **Favorites** for 1-tap re-adding, and Copy list.
- **Budget:** Monthly expense tracker with month switcher, monthly total & paid status, member filter, and starred **Favorites** so recurring bills (rent, utilities, internet) take one tap each month.
- **Meals, Board, Family & Info:** Weekly meal planner, family message board, member profiles (name, emoji, colour), and shared notes.
- **Settings & Themes:** Light/dark mode, 4 Figma-inspired colour palettes (*Figma / Terracotta*, *Ocean*, *Forest*, *Lavender*), custom dashboard name, location/timezone/currency, JSON export/import backup, **Family Sync (Cloudflare)**, and a 2-step **Reset factory default** button.

---

## Cloudflare Sync Setup (Zero-OAuth Multi-Device Sync)

To sync events, lists, budget, meals, notes, and settings across devices without OAuth logins, deploy the included [`cloudflare/worker.js`](cloudflare/worker.js) on Cloudflare's free tier.

### 1. Create a KV Namespace
1. Sign in to the [Cloudflare Dashboard](https://dash.cloudflare.com/) and open **Storage & Databases → KV**.
2. Click **Create a namespace** and name it `family-dashboard-sync` (or any name you prefer).

### 2. Create & Deploy the Worker
1. Go to **Workers & Pages → Create → Create Worker**.
2. Give the Worker a generic name (for example `family-sync`) and click **Deploy**.
3. Click **Edit code**, replace the default code with the contents of [`cloudflare/worker.js`](cloudflare/worker.js), and click **Deploy**.
   - The Worker exposes:
     - `GET /health` → `{ ok: true }`
     - `GET /sync` (header `X-Sync-Key`) → fetches stored family state
     - `POST /sync` (header `X-Sync-Key`) → merges arrays (`events`, `shop`, `chores`, `todos`, `messages`, `members`, `info`, `favourites`, `budget`, `imports`), `meals`, and scalar settings by timestamp/tombstone
     - `DELETE /sync` (header `X-Sync-Key`) → wipes cloud data for that sync key (used by **Reset factory default**)
4. Open the Worker's **Settings → Bindings** (or **Variables and Secrets → KV Namespace Bindings**), click **Add**, and bind:
   - **Variable name:** `SYNC_KV` (must match `env.SYNC_KV` in `cloudflare/worker.js`)
   - **KV namespace:** select the `family-dashboard-sync` namespace you created in step 1.
5. Save and deploy. Copy your Worker URL (for example `https://your-sync-worker.your-subdomain.workers.dev`).

### 3. Connect Your Devices
1. Open your dashboard and go to **Settings → Family Sync (Cloudflare)**.
2. Click **Generate code** (or type a secret code of at least 6 characters).
3. Paste your **Sync server URL** (`https://your-sync-worker.your-subdomain.workers.dev`).
4. Click **Connect & Sync**. The topbar status pill will switch to **Cloud synced**.
5. Click **Copy family sync link** and open that link on your phone or other family devices. Opening the link saves the server URL and sync code to that browser's `localStorage`, strips them from the address bar, and syncs immediately.

> **Security note:** Never commit your personal Worker URL or family sync code into a public GitHub repository. Both are stored only in each device's browser `localStorage`.

---

## Importing Calendars

All calendar import tools live inside the **Calendar** view.

### Sling CSV (`Calendar → Import CSV`)
1. Export your shifts from Sling as a `.csv` file.
2. In **Calendar**, click **Import CSV**.
3. Fill in:
   - **Calendar / Import name** (e.g. `Work Jan`)
   - **Sling CSV file**
   - **Start year**
   - **Who** (assign shifts to a family member or `Anyone`) and **Colour**
   - **Source timezone**: pick `AMS — Amsterdam (Europe/Amsterdam)` if your shifts are in Amsterdam time and your dashboard is in Bangkok (`BKK`)—times and midnight-crossing dates convert automatically, including CET/CEST daylight saving.
4. Confirm the preview count and click **Import**.

### Google Calendar & Microsoft 365 (`.ics`) (`Calendar → Import .ics`)
1. Export an `.ics` file from your calendar provider:
   - **Google Calendar:** Settings → **Import & export** → **Export** (extract the `.ics` file from the `.zip`).
   - **Microsoft 365 / Outlook:** Calendar Settings → **Shared calendars** → **Publish a calendar** → download the **ICS** link (or File → Save Calendar as `.ics`).
2. In **Calendar**, click **Import .ics**.
3. Choose the `.ics` file, optional **Calendar label** (e.g. `Google`, `Work`), **Who**, **Colour**, and **Source timezone** (`Auto / from .ics`, `AMS`, or `BKK`).
4. Review the `Found X events` preview and click **Import**.
   - Supports folded lines, `VALUE=DATE` all-day events, UTC `Z` timestamps, IANA & Windows `TZID`s, common `RRULE` recurrences (`DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY`), and `UID` deduplication so re-importing does not create duplicates.

### Managing or Removing Imported Calendars (`Calendar → Imported`)
- Click **Imported** in the Calendar toolbar to view every imported CSV/ICS batch (name, type, timezone, event count).
- Click **Remove** on any batch to soft-delete the import and all of its events across all synced devices.

---

## Data, Backup & Factory Reset

- **Local-first:** All data lives in `localStorage` (`family-dashboard-local-db` and `family-dashboard-*` keys).
- **JSON Backup:** Use **Settings → Local backup & data → Export JSON / Import JSON** to back up or restore manually.
- **Reset factory default:** In **Settings → Local backup & data**, clicking **Reset factory default** asks for **two sequential confirmations** before deleting your synced Cloudflare KV record (if connected) and resetting local browser storage to clean defaults.

## Release check

Run the one-command release check before committing changes:

```bash
node scripts/release-check.mjs
```

This bumps `CACHE_NAME` in `sw.js` (pass `--no-bump` to skip), runs `node --check` on `sw.js` and `js/*.js`, and verifies desktop (`1280x800`) and mobile (`390x844`) in headless Chrome for zero console/runtime errors and zero horizontal overflow.
