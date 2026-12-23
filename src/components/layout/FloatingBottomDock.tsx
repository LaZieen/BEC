import React, { useMemo } from 'react';
import { NavLink } from 'react-router-dom';
import { BookOpen, Home, RotateCcw, Settings } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { isWordDueForReview } from '@/lib/leitner';

interface DockTabItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  showBadge?: boolean;
}

const TABS: DockTabItem[] = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/lessons', label: 'Bài học', icon: BookOpen },
  { to: '/review', label: 'Từ đã quên', icon: RotateCcw, showBadge: true },
  { to: '/settings', label: 'Cài đặt', icon: Settings },
];

export function FloatingBottomDock() {
  const wordMemory = useAppStore((s) => s.wordMemory);

  const dueCount = useMemo(() => {
    return Object.values(wordMemory).filter((w) => isWordDueForReview(w)).length;
  }, [wordMemory]);

  return (
    <div
      className="fixed left-1/2 -translate-x-1/2 z-40 w-[calc(100%-24px)] max-w-[440px] md:w-auto md:max-w-none md:min-w-[440px] bottom-[calc(12px+env(safe-area-inset-bottom))] md:bottom-5 pointer-events-none"
    >
      <nav
        aria-label="Điều hướng chính"
        className="pointer-events-auto flex items-center justify-between gap-1 p-1.5 rounded-2xl md:rounded-full"
        style={{
          backgroundColor: 'var(--dock-bg)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          border: '1px solid var(--border-subtle)',
          boxShadow: '0 8px 24px rgba(0, 0, 0, 0.08)',
        }}
      >
        {TABS.map(({ to, label, icon: Icon, end, showBadge }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `relative flex-1 md:flex-initial flex flex-col md:flex-row items-center justify-center gap-0.5 md:gap-2 min-h-[48px] px-2 md:px-4 rounded-xl md:rounded-full transition-colors duration-150 select-none ${
                isActive ? 'font-semibold' : 'font-medium'
              }`
            }
            style={({ isActive }) =>
              isActive
                ? {
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--accent-fg)',
                  }
                : {
                    backgroundColor: 'transparent',
                    color: 'var(--text-secondary)',
                  }
            }
          >
            {({ isActive }) => (
              <>
                <span className="relative inline-flex items-center justify-center">
                  <Icon
                    size={20}
                    strokeWidth={isActive ? 1.75 : 1.5}
                    aria-hidden="true"
                  />
                  {showBadge && dueCount > 0 && (
                    <span
                      className="md:hidden tabular-nums absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 inline-flex items-center justify-center rounded-full text-[10px] font-semibold leading-none"
                      style={
                        isActive
                          ? {
                              backgroundColor: 'var(--accent-fg)',
                              color: 'var(--accent-primary)',
                            }
                          : {
                              backgroundColor: 'var(--accent-primary)',
                              color: 'var(--accent-fg)',
                            }
                      }
                      aria-label={`${dueCount} từ cần ôn`}
                    >
                      {dueCount > 99 ? '99+' : dueCount}
                    </span>
                  )}
                </span>

                <span className="text-[11px] md:text-[14px] leading-tight whitespace-nowrap">
                  {label}
                </span>

                {showBadge && dueCount > 0 && (
                  <span
                    className="hidden md:inline-flex tabular-nums min-w-[20px] h-5 px-1.5 items-center justify-center rounded-full text-[11px] font-semibold leading-none"
                    style={
                      isActive
                        ? {
                            backgroundColor: 'var(--accent-fg)',
                            color: 'var(--accent-primary)',
                          }
                        : {
                            backgroundColor: 'var(--accent-primary)',
                            color: 'var(--accent-fg)',
                          }
                    }
                    aria-label={`${dueCount} từ cần ôn`}
                  >
                    {dueCount > 99 ? '99+' : dueCount}
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
