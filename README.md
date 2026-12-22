# KeepLeads — Google Keep-Style Lead Management CRM

A clean, fast, notepad-style business lead management application inspired by **Google Keep**, built with essential CRM capabilities:

- **Google Keep-style Interface**: Quick "Take a lead note..." creator, pastel color-coded masonry cards, pinned section, Grid/List toggle, and instant global search.
- **Homepage Lead Counters**: Prominent summary strip displaying total **Open**, **Closed**, and **Not Interested** leads (plus Total Leads & Due Today/Overdue Calls) — click any card to filter.
- **Multiple Users & Strict RBAC**:
  - **Admin**: Full access — create, view, edit, and delete leads; manage users & roles; view all users' reminders; configure integrations.
  - **Other Users**: Can create, view, and edit leads, add labels, use WhatsApp, and manage their own reminders — **cannot delete leads** (enforced in both UI and server returning HTTP `403 Forbidden`).
- **Permanent Unique Lead ID**: Auto-generated atomic sequence (`LD-2026-0001`, `LD-2026-0002`, ...) for every manual, webhook, or imported lead.
- **Multiple Labels / Tags**: Create, color-code, assign multiple tags per lead, and filter/search effortlessly.
- **Direct WhatsApp Integration**: Clickable phone numbers (`tel:`) and one-click **WhatsApp** buttons (`https://wa.me/...`) with smart Indian 10-digit normalization (`+91`) and customizable message templates.
- **Call Reminders & Follow-up History**:
  - Schedule follow-up dates/times with **automatic in-app toast & browser notifications**.
  - View **Overdue**, **Today's Pending Calls**, **Upcoming**, and **Completed** reminders.
  - Mark completed (with optional outcome note) or reschedule (+1h, Tomorrow 10 AM, Next Week, or custom date/time).
  - Admin can view and filter **all users' reminders**.
  - Full chronological **lead-wise follow-up history** timeline.
- **Official Justdial & IndiaMART Integrations** *(no unauthorized scraping)*:
  - **IndiaMART LMS API**: Official Pull API v2 (`GLUSR_CRM_KEY`) sync + Push API HTTPS webhook (`POST /api/webhooks/indiamart?secret=...`). Requires a **Paid Seller Account** (DIY self-integration; max 7-day Pull window, up to 365 days history, avoid >5 calls/min, unused key expires after 7 days; Push webhook requires `200 OK` and disables after 48h continuous failure).
  - **Justdial Real-Time Lead Push**: Official webhook listener supporting **HTTP GET query params & POST body** (`/api/webhooks/justdial?secret=...`) with flexible field mapping (`name`/`sendername`, `mobileno`/`phone`, `category`/`searchtext`, `leadid`/`parentid`). Because Justdial does not offer a self-service API portal, use the built-in copyable email template to request activation from your Justdial account manager/support.
  - **Automatic Deduplication**: Checks normalized 10-digit phone numbers and external query IDs to prevent duplicate entries.
  - **Authorized CSV / JSON Import**: Upload official exports from Justdial/IndiaMART dashboards anytime.

---

## Quick Start

```bash
npm install
npm run build
npm start
```

Open **http://localhost:3001** in your browser.

For development with hot reload:
```bash
npm run dev
```
- Frontend: `http://localhost:5173`
- API Server: `http://localhost:3001`

---

## Demo Accounts

| Role | Email | Password | Permissions |
|------|-------|----------|-------------|
| **Admin** | `admin@keepleads.app` | `admin123` | Full access (create, edit, **delete leads**, manage users, view all reminders, integrations) |
| **User** | `priya@keepleads.app` | `user123` | Create, view, edit leads, WhatsApp, own reminders (**cannot delete leads**) |
| **User** | `rahul@keepleads.app` | `user123` | Create, view, edit leads, WhatsApp, own reminders (**cannot delete leads**) |

> Set a strong `JWT_SECRET` environment variable before deploying to production.
> Database file is stored automatically at `server/data/keepleads.sqlite` using pure-JS SQLite (`sql.js`).
