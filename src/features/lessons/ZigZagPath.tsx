import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { getModulePastelTheme } from '@/lib/moduleTheme';
import type { UnitProgressState, UnitSummary } from '@/types';

const MOBILE_OFFSETS = [0, 44, 0, -44];
const DESKTOP_OFFSETS = [0, 76, 0, -76];

interface ZigZagPathProps {
  moduleId: string;
  units: UnitSummary[];
  unitProgress: Record<number, UnitProgressState>;
  recommendedUnitNumber: number | null;
  onSelectUnit: (unit: UnitSummary) => void;
}

interface Point {
  x: number;
  y: number;
}

function isUnitAllDone(progress?: UnitProgressState): boolean {
  return Boolean(
    progress &&
      progress.learnCompleted &&
      progress.flashcardCompleted &&
      progress.practiceCompleted,
  );
}

export function ZigZagPath({
  moduleId,
  units,
  unitProgress,
  recommendedUnitNumber,
  onSelectUnit,
}: ZigZagPathProps) {
  const tint = useMemo(() => getModulePastelTheme(moduleId), [moduleId]);
  const containerRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 640px)').matches : false,
  );
  const [svgSize, setSvgSize] = useState({ width: 0, height: 0 });
  const [points, setPoints] = useState<Point[]>([]);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 640px)');
    const handleChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  const offsets = isDesktop ? DESKTOP_OFFSETS : MOBILE_OFFSETS;

  const measureConnector = () => {
    const container = containerRef.current;
    if (!container) return;
    const containerRect = container.getBoundingClientRect();
    const measured: Point[] = [];
    for (const u of units) {
      const el = nodeRefs.current[u.unitNumber];
      if (!el) continue;
      const r = el.getBoundingClientRect();
      measured.push({
        x: r.left - containerRect.left + r.width / 2,
        y: r.top - containerRect.top + r.height / 2,
      });
    }
    setSvgSize({
      width: containerRect.width,
      height: containerRect.height,
    });
    setPoints(measured);
  };

  useLayoutEffect(() => {
    measureConnector();
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measureConnector());
    ro.observe(container);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [units, isDesktop, unitProgress]);

  const pathD = useMemo(() => {
    if (points.length < 2) return '';
    let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1];
      const curr = points[i];
      const midY = (prev.y + curr.y) / 2;
      d += ` C ${prev.x.toFixed(1)} ${midY.toFixed(1)}, ${curr.x.toFixed(1)} ${midY.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
    }
    return d;
  }, [points]);

  return (
    <div ref={containerRef} className="relative max-w-[560px] mx-auto py-8 px-4 overflow-x-clip">
      {/* Winding SVG Dashed Connector */}
      {pathD && svgSize.width > 0 && svgSize.height > 0 && (
        <svg
          width={svgSize.width}
          height={svgSize.height}
          viewBox={`0 0 ${svgSize.width} ${svgSize.height}`}
          className="pointer-events-none absolute inset-0"
          aria-hidden="true"
        >
          <path
            d={pathD}
            fill="none"
            stroke={tint.border}
            strokeWidth="2.5"
            strokeDasharray="5 6"
            strokeLinecap="round"
          />
        </svg>
      )}

      {/* Nodes Column */}
      <ol className="relative z-10 flex flex-col items-center gap-7 m-0 p-0 list-none">
        {units.map((u, idx) => {
          const offsetX = offsets[idx % offsets.length];
          const progress = unitProgress[u.unitNumber];
          const allDone = isUnitAllDone(progress);
          const isNext = recommendedUnitNumber === u.unitNumber;

          return (
            <li
              key={u.unitNumber}
              data-unit-number={u.unitNumber}
              className="w-full flex justify-center"
            >
              <button
                ref={(el) => {
                  nodeRefs.current[u.unitNumber] = el;
                }}
                type="button"
                onClick={() => onSelectUnit(u)}
                style={{
                  transform: `translateX(${offsetX}px)`,
                  backgroundColor: isNext || allDone ? tint.bg : 'var(--bg-canvas)',
                  border: isNext
                    ? `2px solid ${tint.accent}`
                    : allDone
                      ? `1px solid ${tint.border}`
                      : `1px solid ${tint.border}`,
                  boxShadow: isNext ? `0 0 0 4px ${tint.bg}` : undefined,
                }}
                className="relative w-[228px] sm:w-[244px] min-h-[96px] rounded-xl p-3.5 text-left flex flex-col gap-2 cursor-pointer transition-transform active:scale-[0.98]"
              >
                {isNext && (
                  <span
                    className="absolute -top-2.5 left-3.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase"
                    style={{
                      backgroundColor: tint.accent,
                      color: '#FFFFFF',
                    }}
                  >
                    TIẾP THEO
                  </span>
                )}

                {/* Top Row */}
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-[11px] font-semibold tabular-nums"
                    style={{ color: tint.ink }}
                  >
                    Bài {idx + 1} · Unit {u.unitNumber}
                  </span>
                  {allDone && (
                    <span
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold"
                      style={{
                        backgroundColor: 'var(--success-bg)',
                        color: 'var(--success-text)',
                        border: '1px solid var(--success-border)',
                      }}
                    >
                      <Check size={11} strokeWidth={2.25} aria-hidden="true" />
                      Xong
                    </span>
                  )}
                </div>

                {/* Title */}
                <div className="text-[15px] font-semibold leading-snug tracking-tight">
                  {u.title}
                </div>

                {/* Meta */}
                <div
                  className="text-xs tabular-nums"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {u.vocabCount} từ · {u.questionCount} câu
                </div>

                {/* 3 Step Pills */}
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {[
                    { label: 'Đọc', done: Boolean(progress?.learnCompleted) },
                    { label: 'Thẻ', done: Boolean(progress?.flashcardCompleted) },
                    { label: 'Bài tập', done: Boolean(progress?.practiceCompleted) },
                  ].map((step) => (
                    <span
                      key={step.label}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium"
                      style={
                        step.done
                          ? {
                              backgroundColor: tint.accent,
                              color: '#FFFFFF',
                            }
                          : {
                              backgroundColor: tint.bg,
                              color: tint.ink,
                              border: `1px solid ${tint.border}`,
                            }
                      }
                    >
                      {step.done && <Check size={10} strokeWidth={2.5} aria-hidden="true" />}
                      {step.label}
                    </span>
                  ))}
                </div>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
