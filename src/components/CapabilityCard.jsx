import MiniBarChart from "./MiniBarChart";
import { formatCompactTokens, formatNumber } from "../utils";

export default function CapabilityCard({ title, metrics, daily, color }) {
  return (
    <div className="capability-card">
      <div className="capability-header">
        <h3>{title}</h3>
        <div className="capability-metrics">
          {metrics.map((metric) => (
            <div key={metric.label} className="metric-pill">
              <span className="metric-value">{metric.value}</span>
              <span className="metric-label">{metric.label}</span>
            </div>
          ))}
        </div>
      </div>
      <MiniBarChart data={daily} color={color} height={100} />
    </div>
  );
}

export function buildCompletionMetrics(capability) {
  return [
    { value: formatNumber(capability.requests), label: "requests" },
    {
      value: formatCompactTokens(capability.inputTokens),
      label: "input tokens",
    },
  ];
}
