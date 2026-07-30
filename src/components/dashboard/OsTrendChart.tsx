import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export interface TrendPoint {
  month: string;
  total: number;
  concluidas: number;
  taxa: number;
}

interface OsTrendChartProps {
  data: TrendPoint[];
}

function CustomTooltip({ active, payload, label }: { active?: boolean; payload?: { value: number; dataKey: string; color: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-navy-800 border border-steel-600/30 rounded-lg px-3 py-2 text-xs shadow-panel">
      <p className="text-steel-400 mb-1">{label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} style={{ color: p.color }} className="font-mono">
          {p.dataKey === 'taxa' ? `${p.value}%` : p.value} {p.dataKey === 'taxa' ? 'conclusão' : p.dataKey === 'concluidas' ? 'concluídas' : 'OS'}
        </p>
      ))}
    </div>
  );
}

export default function OsTrendChart({ data }: OsTrendChartProps) {
  if (data.length === 0) {
    return (
      <div className="h-48 flex items-center justify-center text-steel-500 text-sm">
        Sem histórico de OS
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={200}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
        <defs>
          <linearGradient id="limeGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#d9ec39" stopOpacity={0.35} />
            <stop offset="100%" stopColor="#d9ec39" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="#5a6068" strokeOpacity={0.15} vertical={false} />
        <XAxis dataKey="month" tick={{ fill: '#999fa7', fontSize: 11 }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fill: '#999fa7', fontSize: 11 }} axisLine={false} tickLine={false} />
        <Tooltip content={<CustomTooltip />} />
        <Area
          type="monotone"
          dataKey="concluidas"
          stroke="#d9ec39"
          strokeWidth={2}
          fill="url(#limeGrad)"
          dot={false}
        />
        <Area
          type="monotone"
          dataKey="total"
          stroke="#9964e5"
          strokeWidth={1.5}
          fill="none"
          strokeDasharray="4 4"
          dot={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
