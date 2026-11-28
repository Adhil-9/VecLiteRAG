import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { BenchmarkResultRecord } from "../../types/analytics";

interface BenchmarkComparisonChartProps {
  benchmark: BenchmarkResultRecord;
  mode?: "latency" | "resources";
}

export function BenchmarkComparisonChart({
  benchmark,
  mode = "latency",
}: BenchmarkComparisonChartProps) {
  const chartData =
    mode === "latency"
      ? [
          {
            metric: "Avg Latency (ms)",
            Traditional: benchmark.traditional_avg_latency_ms,
            VecLiteRAG: benchmark.veclite_avg_latency_ms,
          },
          {
            metric: "P95 Latency (ms)",
            Traditional: benchmark.traditional_p95_latency_ms,
            VecLiteRAG: benchmark.veclite_p95_latency_ms,
          },
        ]
      : [
          {
            metric: "Avg CPU %",
            Traditional: benchmark.traditional_avg_cpu_percent,
            VecLiteRAG: benchmark.veclite_avg_cpu_percent,
          },
          {
            metric: "Avg RAM %",
            Traditional: benchmark.traditional_avg_ram_percent,
            VecLiteRAG: benchmark.veclite_avg_ram_percent,
          },
          {
            metric: "Cache Hit %",
            Traditional: benchmark.traditional_cache_hit_rate,
            VecLiteRAG: benchmark.veclite_cache_hit_rate,
          },
        ];

  return (
    <div className="h-60 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={chartData}
          margin={{ top: 10, right: 16, left: -10, bottom: 0 }}
        >
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="rgba(148, 163, 184, 0.15)"
            vertical={false}
          />
          <XAxis
            dataKey="metric"
            tick={{ fill: "#94A3B8", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            unit={mode === "latency" ? "ms" : "%"}
            tick={{ fill: "#94A3B8", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#0B1120",
              borderColor: "#1F2A44",
              borderRadius: "0.75rem",
              color: "#F8FAFC",
              fontSize: "12px",
            }}
          />
          <Legend wrapperStyle={{ fontSize: "11px" }} />
          <Bar
            dataKey="Traditional"
            name="Traditional RAG"
            fill="#64748B"
            radius={[6, 6, 0, 0]}
            maxBarSize={56}
          />
          <Bar
            dataKey="VecLiteRAG"
            name="VecLiteRAG"
            fill="#3B82F6"
            radius={[6, 6, 0, 0]}
            maxBarSize={56}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
