import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts';
import type { Reading } from '../types';

interface Props {
  title: string;
  data: Reading[];
  dataKey: keyof Reading;
  color: string;
  unit: string;
}

export function TimeSeriesChart({ title, data, dataKey, color, unit }: Props) {
  const chartData = data.map(d => ({
    time: new Date(d._ts * 1000).toLocaleTimeString(),
    value: d[dataKey] as number
  }));

  return (
    <div className="chart">
      <h3>{title}</h3>
      <ResponsiveContainer width="100%" height={240}>
        <LineChart data={chartData} margin={{ top: 5, right: 16, left: 0, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#2a2f38" />
          <XAxis dataKey="time" stroke="#888" tick={{ fontSize: 11 }} minTickGap={40} />
          <YAxis stroke="#888" tick={{ fontSize: 11 }} unit={unit} domain={['auto', 'auto']} />
          <Tooltip
            contentStyle={{ background: '#1e1e1e', border: '1px solid #333', borderRadius: 6 }}
            labelStyle={{ color: '#ccc' }}
            formatter={(v: number) => [`${v.toFixed(2)} ${unit}`, title]}
          />
          <Line type="monotone" dataKey="value" stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
