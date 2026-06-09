import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatShortDate } from "../utils";

export default function MiniBarChart({ data, color = "#10a37f", height = 120 }) {
  if (!data?.length) {
    return <div className="empty-chart">No activity in this period</div>;
  }

  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 0, left: -24, bottom: 0 }}>
        <XAxis
          dataKey="date"
          tickFormatter={formatShortDate}
          axisLine={false}
          tickLine={false}
          tick={{ fontSize: 11, fill: "#8e8ea0" }}
          interval="preserveStartEnd"
        />
        <YAxis hide />
        <Tooltip
          formatter={(value) => [value, ""]}
          labelFormatter={(label) => formatShortDate(label)}
          contentStyle={{
            borderRadius: 8,
            border: "1px solid #ececf1",
            fontSize: 12,
          }}
        />
        <Bar dataKey="value" fill={color} radius={[3, 3, 0, 0]} maxBarSize={28} />
      </BarChart>
    </ResponsiveContainer>
  );
}
