# Deploy to GitHub + Vercel

## Part 1: Push to GitHub

### 1. Create a GitHub repo

1. Go to [github.com/new](https://github.com/new)
2. Name it something like `openai-usage-dashboard`
3. Keep it **Private** (recommended — this project uses API keys)
4. Do **not** add a README, .gitignore, or license (you already have them)
5. Click **Create repository**

### 2. Initialize git and push

In PowerShell, from the project folder:

```powershell
cd "c:\Users\bopet\OneDrive\Documents\Cursor AI\OpenAI usage agent"

git init
git add .
git commit -m "Initial commit: OpenAI usage dashboard with email alerts"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/openai-usage-dashboard.git
git push -u origin main
```

Replace `YOUR_USERNAME` and repo name with yours.

> **Never commit `.env`.** It is already in `.gitignore`. Only `.env.example` goes to GitHub.

---

## Part 2: Deploy to Vercel

### 1. Import the repo

1. Go to [vercel.com](https://vercel.com) and sign in (GitHub login is easiest)
2. Click **Add New → Project**
3. Import your `openai-usage-dashboard` repo
4. Vercel should auto-detect:
   - **Framework:** Vite
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`

Click **Deploy** once — it will fail or show empty data until env vars are set. That's expected.

### 2. Add environment variables

In Vercel: **Project → Settings → Environment Variables**

Add every variable from your local `.env`:

| Variable | Example |
|---|---|
| `OPENAI_ADMIN_KEY` | `sk-admin-...` |
| `ALERT_DAILY_SPEND_THRESHOLD` | `1` |
| `ALERT_EMAIL_TO` | `you@gmail.com` |
| `ALERT_CHECK_INTERVAL_MINUTES` | `360` |
| `ALERT_ENABLED` | `true` |
| `SMTP_HOST` | `smtp.gmail.com` |
| `SMTP_PORT` | `587` |
| `SMTP_USER` | `you@gmail.com` |
| `SMTP_PASS` | `your-app-password-no-spaces` |
| `SMTP_FROM` | `you@gmail.com` |
| `CRON_SECRET` | `any-long-random-string-you-make-up` |

Apply to **Production**, **Preview**, and **Development**.

### 3. Redeploy

**Deployments → ... → Redeploy** (or push a new commit).

### 4. Verify

- Dashboard: `https://your-project.vercel.app`
- Health check: `https://your-project.vercel.app/api/health`
- Alerts run via Vercel Cron every 6 hours (no server needs to stay on)

---

## How Vercel differs from local

| Local (`npm run dev`) | Vercel |
|---|---|
| Express runs continuously | API runs as serverless functions |
| Background timer checks spend | Vercel Cron hits `/api/cron/alerts` every 6 hours |
| `.env` file | Environment variables in Vercel dashboard |

---

## Troubleshooting

**Dashboard loads but no data**
→ Check `OPENAI_ADMIN_KEY` is set in Vercel env vars and redeploy.

**API returns 500**
→ Open Vercel **Functions** logs for the error details.

**No alert emails on Vercel**
→ Confirm `CRON_SECRET` is set. Cron jobs require a Vercel plan that supports crons (Pro for frequent crons; Hobby has limits).

**Gmail auth fails**
→ Use a Gmail App Password with no spaces in `SMTP_PASS`.
