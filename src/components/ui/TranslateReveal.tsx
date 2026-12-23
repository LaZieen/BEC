import React, { useEffect, useState } from 'react';
import { Languages } from 'lucide-react';

export interface TranslateRevealProps {
  viMeaning?: string;
  resetKey?: string | number;
  compact?: boolean;
  className?: string;
}

export const TranslateReveal: React.FC<TranslateRevealProps> = ({
  viMeaning,
  resetKey,
  compact = false,
  className = '',
}) => {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [resetKey, viMeaning]);

  if (!viMeaning || !viMeaning.trim()) {
    return null;
  }

  return (
    <div
      data-no-swipe="true"
      data-no-flip="true"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className={`space-y-2 ${className}`.trim()}
    >
      <button
        type="button"
        data-no-swipe="true"
        data-no-flip="true"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className={`${
          compact ? 'min-h-[38px] px-2.5 text-xs' : 'min-h-[44px] px-3.5 text-xs sm:text-[13px]'
        } rounded-lg border font-medium inline-flex items-center gap-1.5 transition-colors hover:bg-[var(--bg-elevated)] cursor-pointer`}
        style={{
          backgroundColor: open ? 'var(--bg-elevated)' : 'var(--bg-canvas)',
          borderColor: open ? 'var(--border-strong)' : 'var(--border-subtle)',
          color: 'var(--text-primary)',
        }}
      >
        <Languages size={15} strokeWidth={1.5} aria-hidden="true" />
        <span>{open ? 'Hide translation' : 'Translate'}</span>
      </button>

      {open && (
        <div
          className="rounded-xl border p-3 space-y-1 text-left"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <span
            className="block text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            Nghĩa tiếng Việt (theo ngữ cảnh)
          </span>
          <p className="text-sm leading-relaxed m-0" style={{ color: 'var(--text-primary)' }}>
            {viMeaning}
          </p>
        </div>
      )}
    </div>
  );
};
