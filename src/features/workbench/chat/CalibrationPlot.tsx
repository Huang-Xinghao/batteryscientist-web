import type { Calibration } from './steps';

export function CalibrationPlot({ value }: { value: unknown }) {
  const { target, fitted, initial = [] } = value as Calibration;
  const samples = [...target, ...fitted, ...initial];
  if (!samples.length) return null;
  const times = samples.map(([time]) => time);
  const volts = samples.map(([, voltage]) => voltage);
  const start = Math.min(...times);
  const end = Math.max(...times);
  const low = Math.min(...volts);
  const high = Math.max(...volts);
  const points = (series: Calibration['target']) =>
    series
      .map(([time, voltage]) => {
        const left = 56 + ((time - start) * 324) / (end - start || 1);
        const top = 124 - ((voltage - low) * 98) / (high - low || 1);
        return `${left},${top}`;
      })
      .join(' ');
  return (
    <svg
      viewBox="0 0 400 154"
      width="100%"
      role="img"
      aria-label="目标和仿真电压随时间变化"
      fontSize="11"
      fill="currentColor"
    >
      <text x="56" y="13">
        实线 · 目标
      </text>
      {initial.length > 0 && (
        <text x="155" y="13" fill="#c36929">
          点线 · 初始
        </text>
      )}
      <text x="260" y="13" fill="#0c9989">
        虚线 · 仿真
      </text>
      <path d="M56 26V124H380" stroke="currentColor" opacity="0.25" fill="none" />
      <text x="2" y="32">
        {high.toFixed(3)} V
      </text>
      <text x="2" y="124">
        {low.toFixed(3)} V
      </text>
      <text x="56" y="143">
        {start} s
      </text>
      <text x="380" y="143" textAnchor="end">
        {end} s
      </text>
      {initial.length > 0 && (
        <polyline
          points={points(initial)}
          stroke="#c36929"
          strokeDasharray="2 4"
          fill="none"
          strokeWidth="2.4"
        />
      )}
      <polyline points={points(target)} stroke="currentColor" fill="none" strokeWidth="2" />
      <polyline
        points={points(fitted)}
        stroke="#0c9989"
        strokeDasharray="5 3"
        fill="none"
        strokeWidth="2"
      />
    </svg>
  );
}
