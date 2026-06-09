# OpenAI Usage Dashboard

A self-hosted dashboard that mirrors the OpenAI platform Usage page. It pulls spend, token counts, and request volume from the official [OpenAI Usage API](https://platform.openai.com/docs/api-reference/usage).

![Dashboard layout](assets/c__Users_bopet_AppData_Roaming_Cursor_User_workspaceStorage_79ae24733cd4f9309132e00c4e8cd5a3_images_image-8bd319f5-f95b-48b6-bf24-de418ceed81c.png)

## What you get

- **Total spend** chart by day
- **API capability cards** for chat completions, images, web search, and file search
- **Sidebar stats** for month spend, total tokens, and total requests
- **Attribution** breakdown by user, project, or API key

## Prerequisites

You need an **Admin API key** (not a regular project API key):

1. Go to [Organization → Admin keys](https://platform.openai.com/settings/organization/admin-keys)
2. Create a key with the **`api.usage.read`** scope
3. Copy the key — it starts with `sk-admin-...`

> Regular API keys cannot access the Usage API. Account credit balance is also not available via the public API — this dashboard tracks **spend and usage**, not remaining credits.

## Setup

```bash
# Install dependencies
npm install

# Configure your admin key
copy .env.example .env
# Edit .env and set OPENAI_ADMIN_KEY=sk-admin-...

# Run in development (API on :3001, UI on :5173)
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

## Production

```bash
npm run build
npm start
```

The Express server serves the built UI and API on port `3001` (or `PORT` from `.env`).

## API endpoints

| Endpoint | Description |
|---|---|
| `GET /api/health` | Check if the admin key is configured |
| `GET /api/dashboard?start=YYYY-MM-DD&end=YYYY-MM-DD` | Full dashboard payload |
| `GET /api/attribution?start=...&end=...&groupBy=user_id` | Usage grouped by user, project, or API key |

## Email alerts ($1/day spend)

The server can email you when **today's spend** hits a threshold (default **$1/day**).

### 1. Add alert settings to `.env`

```env
ALERT_DAILY_SPEND_THRESHOLD=1
ALERT_EMAIL_TO=you@example.com
ALERT_CHECK_INTERVAL_MINUTES=360
ALERT_ENABLED=true

SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=you@gmail.com
SMTP_PASS=your-gmail-app-password
SMTP_FROM=you@gmail.com
```

### 2. Gmail App Password (if using Gmail)

1. Turn on [2-Step Verification](https://myaccount.google.com/security) for your Google account
2. Go to [App Passwords](https://myaccount.google.com/apppasswords)
3. Create a password for "Mail" → use that as `SMTP_PASS`

### 3. Restart the server

```bash
npm run dev
```

You should see a log line like:

```
[alert] Checking spend every 6 hours (threshold $1/day → you@example.com)
```

### 4. Test the alert

Send a test email (even if spend is below $1):

```powershell
Invoke-WebRequest -Method POST http://localhost:3001/api/alerts/test
```

Check today's spend and alert status:

```
http://localhost:3001/api/alerts/status
```

**Behavior:** One email per day when spend crosses the threshold. The check runs every 6 hours while the server is running.

## Notes

- Usage data can lag by a few minutes, same as the OpenAI dashboard
- Poll sparingly — the Usage API has rate limits (~60 req/min per org)
- Keep your admin key in `.env` only; never commit it
- Alerts only run while the dashboard server is running
