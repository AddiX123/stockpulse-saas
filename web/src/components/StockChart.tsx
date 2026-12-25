import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { TrendPoint } from '../api/types';

export function StockChart({ data }: { data: TrendPoint[] }) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="stockFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#5070ff" stopOpacity={0.28} />
              <stop offset="100%" stopColor="#5070ff" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
          <XAxis dataKey="date" tickFormatter={(value: string) => value.slice(5)} tick={{ fontSize: 11, fill: '#64748b' }} minTickGap={16} />
          <YAxis tick={{ fontSize: 11, fill: '#64748b' }} width={38} />
          <Tooltip
            contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 20px 40px -20px rgba(15,23,42,.35)' }}
            labelFormatter={(label) => `Day: ${String(label)}`}
          />
          <Area type="monotone" dataKey="quantity" stroke="#3d5bf5" strokeWidth={2} fill="url(#stockFill)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
