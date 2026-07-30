import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCurrency } from '../../lib/utils';

export interface CredenciadoBar {
  name: string;
  count: number;
  value: number;
}

interface CredenciadoBarChartProps {
  data: CredenciadoBar[];
  mode?: 'count' | 'value';
}

function CustomTooltip({ active, payload, label }: { active?: boolean; payload?: { value: number; dataKey: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  const count = payload.find((p) => p.dataKey === 'count')?.value ?? 0;
  const value = payload.find((p) => p.dataKey === 'value')?.value ?? 0;
  return (
    <div className="bg-navy-800 border border-steel-600/30 rounded-lg px-3 py-2 text-xs shadow-panel max-w-[200px]">
      <p className="text-fog-100 font-medium truncate mb-1">{label}</p>
      <p className="text-brass-500 font-mono">{count} OS</p>
      <p className="text-steel-400 font-mono">{formatCurrency(value)}</p>
    </div>
  );
}

export default function CredenciadoBarChart({ data, mode = 'count' }: CredenciadoBarChartProps) {
  const key = mode === 'value' ? 'value' : 'count';
  const sorted = [...data].sort((a, b) => b[key] - a[key]).slice(0, 8);

  if (sorted.length === 0) {
    return (
      <div className="h-48 flex items-center justify-center text-steel-500 text-sm">
        Sem dados de credenciados
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={sorted} layout="vertical" margin={{ top: 0, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="#5a6068" strokeOpacity={0.12} horizontal={false} />
        <XAxis type="number" tick={{ fill: '#999fa7', fontSize: 10 }} axisLine={false} tickLine={false} />
        <YAxis
          type="category"
          dataKey="name"
          width={100}
          tick={{ fill: '#999fa7', fontSize: 10 }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(217,236,57,0.06)' }} />
        <Bar dataKey={key} fill="#d9ec39" radius={[0, 4, 4, 0]} maxBarSize={18} />
      </BarChart>
    </ResponsiveContainer>
  );
}
