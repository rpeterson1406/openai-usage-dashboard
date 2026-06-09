import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { fetchAllPages } from "./openai.js";
import { isEmailConfigured, sendSpendAlert } from "./email.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STATE_PATH = process.env.VERCEL
  ? path.join("/tmp", "openai-usage-alert-state.json")
  : path.join(__dirname, ".alert-state.json");

function readState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_PATH, "utf8"));
  } catch {
    return { alertedDates: {} };
  }
}

function writeState(state) {
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2));
}

function todayUtcDate() {
  return new Date().toISOString().slice(0, 10);
}

function dayBoundsUtc(dateStr) {
  const start = new Date(`${dateStr}T00:00:00Z`);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);
  return {
    startTime: Math.floor(start.getTime() / 1000),
    endTime: Math.floor(end.getTime() / 1000),
  };
}

export function getAlertConfig() {
  return {
    enabled: process.env.ALERT_ENABLED !== "false",
    threshold: Number(process.env.ALERT_DAILY_SPEND_THRESHOLD || 1),
    checkIntervalMinutes: Number(process.env.ALERT_CHECK_INTERVAL_MINUTES || 1440),
    emailTo: process.env.ALERT_EMAIL_TO || null,
    emailConfigured: isEmailConfigured(),
  };
}

export async function fetchTodaySpend(apiKey) {
  const date = todayUtcDate();
  const { startTime, endTime } = dayBoundsUtc(date);

  const buckets = await fetchAllPages(
    "/organization/costs",
    {
      start_time: startTime,
      end_time: endTime,
      bucket_width: "1d",
      limit: 1,
    },
    apiKey
  );

  const spend = buckets.reduce((total, bucket) => {
    const bucketTotal = (bucket.results || []).reduce(
      (sum, result) => sum + (result.amount?.value ?? 0),
      0
    );
    return total + bucketTotal;
  }, 0);

  return { date, spend };
}

export async function checkSpendAlert({ force = false } = {}) {
  const config = getAlertConfig();
  const apiKey = process.env.OPENAI_ADMIN_KEY;

  if (!config.enabled) {
    return { skipped: true, reason: "Alerts disabled (ALERT_ENABLED=false)" };
  }

  if (!apiKey) {
    return { skipped: true, reason: "OPENAI_ADMIN_KEY is not set" };
  }

  if (!config.emailConfigured) {
    return {
      skipped: true,
      reason: "Email not configured. Set SMTP_* and ALERT_EMAIL_TO in .env",
    };
  }

  const { date, spend } = await fetchTodaySpend(apiKey);
  const threshold = config.threshold;
  const state = readState();
  const alreadyAlerted = state.alertedDates[date] === true;

  const result = {
    date,
    spend,
    threshold,
    exceeded: spend >= threshold,
    alreadyAlerted,
    emailSent: false,
  };

  if (spend >= threshold && (force || !alreadyAlerted)) {
    await sendSpendAlert({ date, spend, threshold });
    state.alertedDates[date] = true;
    writeState(state);
    result.emailSent = true;
    console.log(
      `[alert] Sent spend alert for ${date}: $${spend.toFixed(4)} (threshold $${threshold})`
    );
  } else if (spend >= threshold) {
    console.log(
      `[alert] Spend $${spend.toFixed(4)} exceeds threshold, alert already sent for ${date}`
    );
  }

  return result;
}

let intervalId = null;

export function startSpendAlertScheduler() {
  if (process.env.VERCEL === "1") {
    return;
  }

  const config = getAlertConfig();

  if (!config.enabled) {
    console.log("[alert] Spend alerts disabled");
    return;
  }

  if (!process.env.OPENAI_ADMIN_KEY) {
    console.warn("[alert] Skipping scheduler: OPENAI_ADMIN_KEY not set");
    return;
  }

  if (!config.emailConfigured) {
    console.warn(
      "[alert] Skipping scheduler: configure SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_FROM, and ALERT_EMAIL_TO in .env"
    );
    return;
  }

  const intervalMs = config.checkIntervalMinutes * 60 * 1000;
  const intervalLabel =
    config.checkIntervalMinutes === 1440
      ? "1 day"
      : config.checkIntervalMinutes >= 60 && config.checkIntervalMinutes % 60 === 0
        ? `${config.checkIntervalMinutes / 60} hours`
        : `${config.checkIntervalMinutes} minutes`;
  console.log(
    `[alert] Checking spend every ${intervalLabel} (threshold $${config.threshold}/day → ${config.emailTo})`
  );

  checkSpendAlert().catch((error) => {
    console.error("[alert] Initial check failed:", error.message);
  });

  intervalId = setInterval(() => {
    checkSpendAlert().catch((error) => {
      console.error("[alert] Scheduled check failed:", error.message);
    });
  }, intervalMs);
}

export function stopSpendAlertScheduler() {
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
  }
}
