import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import {
  checkSpendAlert,
  fetchTodaySpend,
  getAlertConfig,
} from "./alerts.js";
import { fetchAllPages } from "./openai.js";

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function requireAdminKey(req, res, next) {
  if (!process.env.OPENAI_ADMIN_KEY) {
    return res.status(500).json({
      error:
        "OPENAI_ADMIN_KEY is not set. Copy .env.example to .env and add your admin key.",
    });
  }
  next();
}

function requireCronSecret(req, res, next) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return res.status(500).json({ error: "CRON_SECRET is not configured" });
  }

  if (req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  next();
}

function parseQueryParams(req) {
  const { start, end, bucketWidth = "1d", projectId, apiKeyId } = req.query;

  if (!start || !end) {
    throw new Error("start and end query params are required (YYYY-MM-DD)");
  }

  const startDate = new Date(`${start}T00:00:00Z`);
  const endDate = new Date(`${end}T23:59:59Z`);

  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    throw new Error("Invalid date format. Use YYYY-MM-DD.");
  }

  const startTime = Math.floor(startDate.getTime() / 1000);
  const endTime = Math.floor(endDate.getTime() / 1000) + 1;

  const filters = {};
  if (projectId) filters.project_ids = [projectId];
  if (apiKeyId) filters.api_key_ids = [apiKeyId];

  return { startTime, endTime, bucketWidth, filters };
}

function sumBucketResults(buckets, getValue) {
  return buckets.reduce((total, bucket) => {
    const bucketTotal = (bucket.results || []).reduce(
      (sum, result) => sum + getValue(result),
      0
    );
    return total + bucketTotal;
  }, 0);
}

function bucketsToDailySeries(buckets, getValue) {
  return buckets.map((bucket) => ({
    date: new Date(bucket.start_time * 1000).toISOString().slice(0, 10),
    value: (bucket.results || []).reduce(
      (sum, result) => sum + getValue(result),
      0
    ),
  }));
}

function aggregateAttribution(buckets, groupField) {
  const totals = new Map();

  for (const bucket of buckets) {
    for (const result of bucket.results || []) {
      const key = result[groupField] || "Unknown";
      const requests = result.num_model_requests ?? result.num_requests ?? 0;
      totals.set(key, (totals.get(key) || 0) + requests);
    }
  }

  return [...totals.entries()]
    .map(([id, requests]) => ({ id, requests }))
    .sort((a, b) => b.requests - a.requests);
}

export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      hasAdminKey: Boolean(process.env.OPENAI_ADMIN_KEY),
      alerts: getAlertConfig(),
    });
  });

  app.get("/api/cron/alerts", requireCronSecret, async (_req, res) => {
    try {
      const result = await checkSpendAlert();
      res.json(result);
    } catch (error) {
      res.status(500).json({
        error: error.message || "Cron alert check failed",
      });
    }
  });

  app.get("/api/alerts/status", requireAdminKey, async (_req, res) => {
    try {
      const config = getAlertConfig();
      const { date, spend } = await fetchTodaySpend(process.env.OPENAI_ADMIN_KEY);
      res.json({
        ...config,
        today: { date, spend },
        willAlert: spend >= config.threshold,
      });
    } catch (error) {
      res.status(error.status || 500).json({
        error: error.message || "Failed to check alert status",
      });
    }
  });

  app.post("/api/alerts/test", requireAdminKey, async (_req, res) => {
    try {
      const config = getAlertConfig();
      if (!config.emailConfigured) {
        return res.status(400).json({
          error: "Email not configured. Set SMTP_* and ALERT_EMAIL_TO in .env",
        });
      }

      const { date, spend } = await fetchTodaySpend(process.env.OPENAI_ADMIN_KEY);
      const { sendSpendAlert } = await import("./email.js");
      await sendSpendAlert({ date, spend, threshold: config.threshold });

      res.json({
        date,
        spend,
        threshold: config.threshold,
        exceeded: spend >= config.threshold,
        emailSent: true,
        test: true,
      });
    } catch (error) {
      res.status(500).json({
        error: error.message || "Failed to send test alert",
      });
    }
  });

  app.get("/api/dashboard", requireAdminKey, async (req, res) => {
    try {
      const { startTime, endTime, bucketWidth, filters } = parseQueryParams(req);
      const apiKey = process.env.OPENAI_ADMIN_KEY;

      const baseParams = {
        start_time: startTime,
        end_time: endTime,
        bucket_width: bucketWidth,
        limit: bucketWidth === "1d" ? 31 : bucketWidth === "1h" ? 168 : 1440,
        ...filters,
      };

      const [costs, completions, images, webSearches, fileSearches] =
        await Promise.all([
          fetchAllPages("/organization/costs", baseParams, apiKey),
          fetchAllPages("/organization/usage/completions", baseParams, apiKey),
          fetchAllPages("/organization/usage/images", baseParams, apiKey),
          fetchAllPages(
            "/organization/usage/web_search_calls",
            baseParams,
            apiKey
          ),
          fetchAllPages(
            "/organization/usage/file_search_calls",
            baseParams,
            apiKey
          ),
        ]);

      const totalSpend = sumBucketResults(costs, (r) => r.amount?.value ?? 0);
      const totalRequests = sumBucketResults(
        completions,
        (r) => r.num_model_requests ?? 0
      );
      const totalInputTokens = sumBucketResults(
        completions,
        (r) => r.input_tokens ?? 0
      );
      const totalOutputTokens = sumBucketResults(
        completions,
        (r) => r.output_tokens ?? 0
      );

      const currentMonth = new Date().toISOString().slice(0, 7);
      const monthSpend = sumBucketResults(
        costs.filter((b) =>
          new Date(b.start_time * 1000).toISOString().startsWith(currentMonth)
        ),
        (r) => r.amount?.value ?? 0
      );

      res.json({
        range: {
          start: req.query.start,
          end: req.query.end,
          bucketWidth,
        },
        summary: {
          totalSpend,
          monthSpend,
          totalRequests,
          totalTokens: totalInputTokens + totalOutputTokens,
          totalInputTokens,
          totalOutputTokens,
        },
        spendByDay: bucketsToDailySeries(costs, (r) => r.amount?.value ?? 0),
        capabilities: {
          completions: {
            requests: sumBucketResults(
              completions,
              (r) => r.num_model_requests ?? 0
            ),
            inputTokens: totalInputTokens,
            outputTokens: totalOutputTokens,
            daily: bucketsToDailySeries(
              completions,
              (r) => r.num_model_requests ?? 0
            ),
          },
          images: {
            requests: sumBucketResults(images, (r) => r.num_model_requests ?? 0),
            images: sumBucketResults(images, (r) => r.images ?? 0),
            daily: bucketsToDailySeries(
              images,
              (r) => r.num_model_requests ?? 0
            ),
          },
          webSearches: {
            requests: sumBucketResults(
              webSearches,
              (r) => r.num_requests ?? r.num_model_requests ?? 0
            ),
            daily: bucketsToDailySeries(
              webSearches,
              (r) => r.num_requests ?? r.num_model_requests ?? 0
            ),
          },
          fileSearches: {
            requests: sumBucketResults(
              fileSearches,
              (r) => r.num_requests ?? 0
            ),
            daily: bucketsToDailySeries(fileSearches, (r) => r.num_requests ?? 0),
          },
        },
      });
    } catch (error) {
      const status = error.status || 500;
      res.status(status).json({
        error: error.message || "Failed to fetch usage data",
        details: error.details,
      });
    }
  });

  app.get("/api/attribution", requireAdminKey, async (req, res) => {
    try {
      const { startTime, endTime, bucketWidth, filters } = parseQueryParams(req);
      const groupBy = req.query.groupBy || "user_id";
      const allowed = ["user_id", "api_key_id", "project_id", "model"];
      if (!allowed.includes(groupBy)) {
        return res.status(400).json({
          error: `groupBy must be one of: ${allowed.join(", ")}`,
        });
      }

      const apiKey = process.env.OPENAI_ADMIN_KEY;
      const buckets = await fetchAllPages(
        "/organization/usage/completions",
        {
          start_time: startTime,
          end_time: endTime,
          bucket_width: bucketWidth,
          group_by: [groupBy],
          limit: bucketWidth === "1d" ? 31 : 168,
          ...filters,
        },
        apiKey
      );

      res.json({
        groupBy,
        items: aggregateAttribution(buckets, groupBy),
      });
    } catch (error) {
      const status = error.status || 500;
      res.status(status).json({
        error: error.message || "Failed to fetch attribution data",
        details: error.details,
      });
    }
  });

  const isVercel = process.env.VERCEL === "1";
  const distPath = path.join(__dirname, "..", "dist");
  if (!isVercel && process.env.NODE_ENV === "production") {
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  return app;
}
