import { useCallback, useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import AttributionPanel from "./components/AttributionPanel";
import CapabilityCard, {
  buildCompletionMetrics,
} from "./components/CapabilityCard";
import {
  defaultDateRange,
  formatCompactTokens,
  formatCurrency,
  formatNumber,
  formatShortDate,
} from "./utils";
import "./App.css";

export default function App() {
  const initialRange = defaultDateRange();
  const [start, setStart] = useState(initialRange.start);
  const [end, setEnd] = useState(initialRange.end);
  const [bucketWidth, setBucketWidth] = useState("1d");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({ start, end, bucketWidth });
      const response = await fetch(`/api/dashboard?${params}`);
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Failed to load dashboard");
      setData(payload);
    } catch (err) {
      setData(null);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [start, end, bucketWidth]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const spendThreshold =
    data?.spendByDay?.length > 0
      ? Math.max(...data.spendByDay.map((d) => d.value)) * 0.6
      : 0;

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <h1>Usage</h1>
          <p className="subtitle">Your OpenAI API usage, outside the platform dashboard</p>
        </div>
        <div className="controls">
          <label className="control">
            <span>From</span>
            <input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label className="control">
            <span>To</span>
            <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
          </label>
          <label className="control">
            <span>Granularity</span>
            <select
              value={bucketWidth}
              onChange={(e) => setBucketWidth(e.target.value)}
            >
              <option value="1d">1 day</option>
              <option value="1h">1 hour</option>
            </select>
          </label>
          <button type="button" className="refresh-btn" onClick={loadDashboard} disabled={loading}>
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </header>

      {error && (
        <div className="banner error">
          <strong>Could not load usage data.</strong> {error}
          <p className="banner-hint">
            You need an <strong>Admin API key</strong> with the <code>api.usage.read</code> scope.
            Create one at{" "}
            <a
              href="https://platform.openai.com/settings/organization/admin-keys"
              target="_blank"
              rel="noreferrer"
            >
              platform.openai.com/settings/organization/admin-keys
            </a>
            , then add it to your <code>.env</code> file as <code>OPENAI_ADMIN_KEY</code>.
          </p>
        </div>
      )}

      <main className="layout">
        <section className="main-column">
          <div className="panel spend-panel">
            <div className="panel-heading">
              <div>
                <span className="eyebrow">Total Spend</span>
                <div className="big-number">
                  {formatCurrency(data?.summary?.totalSpend ?? 0)}
                </div>
              </div>
              <div className="group-by">Group by · 1d</div>
            </div>
            <div className="chart-wrap">
              {loading ? (
                <div className="skeleton-chart" />
              ) : (
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={data?.spendByDay || []}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ececf1" />
                    <XAxis
                      dataKey="date"
                      tickFormatter={formatShortDate}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 12, fill: "#8e8ea0" }}
                    />
                    <YAxis
                      tickFormatter={(v) => `$${v}`}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 12, fill: "#8e8ea0" }}
                      width={48}
                    />
                    <Tooltip
                      formatter={(value) => [formatCurrency(value), "Spend"]}
                      labelFormatter={(label) => formatShortDate(label)}
                    />
                    {spendThreshold > 0 && (
                      <ReferenceLine
                        y={spendThreshold}
                        stroke="#c5c5d2"
                        strokeDasharray="4 4"
                      />
                    )}
                    <Bar dataKey="value" fill="#10a37f" radius={[4, 4, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="section-label">API capabilities</div>
          <div className="capabilities-grid">
            <CapabilityCard
              title="Responses and Chat Completions"
              metrics={buildCompletionMetrics(data?.capabilities?.completions || {})}
              daily={data?.capabilities?.completions?.daily || []}
              color="#10a37f"
            />
            <CapabilityCard
              title="Images"
              metrics={[
                {
                  value: formatNumber(data?.capabilities?.images?.requests ?? 0),
                  label: "requests",
                },
                {
                  value: formatNumber(data?.capabilities?.images?.images ?? 0),
                  label: "images",
                },
              ]}
              daily={data?.capabilities?.images?.daily || []}
              color="#7c3aed"
            />
            <CapabilityCard
              title="Web Searches"
              metrics={[
                {
                  value: formatNumber(data?.capabilities?.webSearches?.requests ?? 0),
                  label: "requests",
                },
              ]}
              daily={data?.capabilities?.webSearches?.daily || []}
              color="#2563eb"
            />
            <CapabilityCard
              title="File Searches"
              metrics={[
                {
                  value: formatNumber(data?.capabilities?.fileSearches?.requests ?? 0),
                  label: "requests",
                },
              ]}
              daily={data?.capabilities?.fileSearches?.daily || []}
              color="#ea580c"
            />
          </div>
        </section>

        <aside className="sidebar">
          <div className="sidebar-card">
            <div className="sidebar-label">Month spend</div>
            <div className="sidebar-value">{formatCurrency(data?.summary?.monthSpend ?? 0)}</div>
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{
                  width: `${Math.min(100, (data?.summary?.monthSpend || 0) * 1000)}%`,
                }}
              />
            </div>
          </div>

          <div className="sidebar-card">
            <div className="sidebar-label">Total tokens</div>
            <div className="sidebar-value">
              {formatCompactTokens(data?.summary?.totalTokens ?? 0)}
            </div>
            <div className="sidebar-sub">
              {formatNumber(data?.summary?.totalInputTokens ?? 0)} in ·{" "}
              {formatNumber(data?.summary?.totalOutputTokens ?? 0)} out
            </div>
          </div>

          <div className="sidebar-card">
            <div className="sidebar-label">Total requests</div>
            <div className="sidebar-value">
              {formatNumber(data?.summary?.totalRequests ?? 0)}
            </div>
          </div>

          <div className="sidebar-card attribution-card">
            <AttributionPanel start={start} end={end} bucketWidth={bucketWidth} />
          </div>
        </aside>
      </main>
    </div>
  );
}
