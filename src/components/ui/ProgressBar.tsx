import React from 'react';

export interface ProgressBarProps {
  value: number;
  max?: number;
  height?: number;
  className?: string;
  label?: string;
  color?: string;
}

export function ProgressBar({
  value,
  max = 100,
  height = 4,
  className = '',
  label,
  color,
}: ProgressBarProps) {
  const safeMax = max > 0 ? max : 100;
  const clampedValue = Math.min(safeMax, Math.max(0, value));
  const percentage = Math.round((clampedValue / safeMax) * 100);

  return (
    <div
      role="progressbar"
      aria-valuenow={clampedValue}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-label={label}
      className={`w-full overflow-hidden rounded-full ${className}`}
      style={{
        height: `${height}px`,
        backgroundColor: 'var(--bg-elevated)',
      }}
    >
      <div
        className="h-full rounded-full transition-[width] duration-200 ease-out"
        style={{
          width: `${percentage}%`,
          backgroundColor: color ?? 'var(--accent-primary)',
        }}
      />
    </div>
  );
}
