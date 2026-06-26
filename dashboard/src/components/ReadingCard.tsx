interface Props {
  label: string;
  value: number | undefined;
  unit: string;
  precision?: number;
}

export function ReadingCard({ label, value, unit, precision = 1 }: Props) {
  return (
    <div className="card">
      <div className="card-label">{label}</div>
      <div className="card-value">
        {value !== undefined && value !== null ? value.toFixed(precision) : '--'}
        <span className="card-unit">{unit}</span>
      </div>
    </div>
  );
}
