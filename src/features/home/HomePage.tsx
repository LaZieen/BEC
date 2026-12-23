import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Flame,
  HardDrive,
  Target,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { fetchCatalog, prefetchUnitDetail } from '@/lib/data-loader';
import { isWordDueForReview, isWordInForgottenVault } from '@/lib/leitner';
import { getModulePastelTheme } from '@/lib/moduleTheme';
import {
  computePracticeAccuracy,
  computeStreak,
  computeTodayCompletedItems,
  findNextRecommendedUnit,
} from '@/lib/metrics';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { ModuleIcon } from '@/components/ui/ModuleIcon';
import type { CatalogData, UnitProgressState, UnitSummary } from '@/types';

function getNextUnitHref(unitNumber: number, progress?: UnitProgressState): string {
  if (!progress || !progress.learnCompleted) {
    return `/unit/${unitNumber}/learn`;
  }
  if (!progress.flashcardCompleted) {
    return `/unit/${unitNumber}/flashcards`;
  }
  if (!progress.practiceCompleted) {
    return `/unit/${unitNumber}/practice`;
  }
  return `/unit/${unitNumber}/learn`;
}

function getNextUnitStepLabel(progress?: UnitProgressState): string {
  if (!progress || !progress.learnCompleted) {
    return 'Bắt đầu đọc bài';
  }
  if (!progress.flashcardCompleted) {
    return 'Tiếp tục Flashcard';
  }
  if (!progress.practiceCompleted) {
    return 'Làm bài tập Practice';
  }
  return 'Ôn lại bài học';
}

function renderLocalBadge() {
  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap"
      style={{
        backgroundColor: 'var(--bg-elevated)',
        color: 'var(--text-secondary)',
        border: '1px solid var(--border-subtle)',
      }}
    >
      <HardDrive size={13} strokeWidth={1.5} aria-hidden="true" />
      Local
    </span>
  );
}

function isUnitFullyDone(progress?: UnitProgressState): boolean {
  return Boolean(
    progress &&
      progress.learnCompleted &&
      progress.flashcardCompleted &&
      progress.practiceCompleted,
  );
}

export function HomePage() {
  const settings = useAppStore((s) => s.settings);
  const unitProgress = useAppStore((s) => s.unitProgress);
  const wordMemory = useAppStore((s) => s.wordMemory);
  const sessions = useAppStore((s) => s.sessions);

  const [catalog, setCatalog] = useState<CatalogData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadCatalog = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchCatalog();
      setCatalog(data);
    } catch {
      setError('Không thể tải dữ liệu khóa học. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCatalog();
  }, []);

  const nextUnit: UnitSummary | null = useMemo(() => {
    if (!catalog) return null;
    return findNextRecommendedUnit(catalog.units, unitProgress);
  }, [catalog, unitProgress]);

  useEffect(() => {
    if (nextUnit) {
      prefetchUnitDetail(nextUnit.unitNumber);
    }
  }, [nextUnit]);

  const metrics = useMemo(() => {
    const words = Object.values(wordMemory);
    const forgottenWords = words.filter((w) => isWordInForgottenVault(w));
    const now = new Date();
    const dueWords = forgottenWords.filter((w) => isWordDueForReview(w, now));
    const masteredCount = words.filter((w) => w.box === 4).length;
    const streak = computeStreak(sessions);
    const todayItems = computeTodayCompletedItems(sessions);
    const accuracy = computePracticeAccuracy(sessions);
    const hasGradedSession = sessions.some(
      (s) => (s.mode === 'practice' || s.mode === 'review') && s.totalCount > 0,
    );

    return {
      forgottenWords,
      dueWords,
      masteredCount,
      streak,
      todayItems,
      accuracy,
      hasGradedSession,
    };
  }, [wordMemory, sessions]);

  const previewModules = useMemo(() => {
    if (!catalog) return [];
    const ordered = [...catalog.modules].sort((a, b) => a.order - b.order);
    if (!nextUnit) return ordered.slice(0, 3);
    const activeIdx = ordered.findIndex((m) => m.id === nextUnit.moduleId);
    if (activeIdx === -1) return ordered.slice(0, 3);
    const start = Math.max(0, Math.min(activeIdx, ordered.length - 3));
    return ordered.slice(start, start + 3);
  }, [catalog, nextUnit]);

  const nextUnitProgress = nextUnit ? unitProgress[nextUnit.unitNumber] : undefined;
  const activeModule = catalog?.modules.find((m) => m.id === nextUnit?.moduleId);
  const totalVocab = catalog?.totalVocab ?? 0;
  const masteredPct = totalVocab > 0 ? Math.round((metrics.masteredCount / totalVocab) * 100) : 0;

  return (
    <div className="max-w-[920px] mx-auto px-4 pt-6 md:pt-10 pb-8 space-y-6">
      {/* Top Header */}
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-fg)',
            }}
            aria-hidden="true"
          >
            <BookOpen size={20} strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <h1 className="text-[18px] md:text-[22px] font-semibold tracking-tight leading-tight truncate">
              Business Vocabulary in Practice
            </h1>
            <p className="text-xs md:text-[13px]" style={{ color: 'var(--text-secondary)' }}>
              {catalog ? (
                <span className="tabular-nums">
                  {catalog.modules.length} chủ đề · {catalog.totalUnits} bài ·{' '}
                  {catalog.totalVocab.toLocaleString('vi-VN')} từ
                </span>
              ) : (
                'Lộ trình học từ vựng thương mại'
              )}
            </p>
          </div>
        </div>
        <Link
          to="/settings"
          className="shrink-0 focus-visible:rounded-full"
          aria-label="Mở cài đặt lưu trữ và sao lưu"
        >
          {renderLocalBadge()}
        </Link>
      </header>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="rounded-xl p-4 flex items-center justify-between gap-3"
          style={{
            backgroundColor: 'var(--error-bg)',
            border: '1px solid var(--error-border)',
            color: 'var(--error-text)',
          }}
        >
          <div className="flex items-center gap-2 text-sm font-medium">
            <AlertCircle size={18} strokeWidth={1.5} className="shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadCatalog()}
            className="px-3 min-h-[44px] rounded-lg text-sm font-medium shrink-0 cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Hero "Tiếp tục học" Card */}
      {loading ? (
        <div
          className="rounded-xl p-5 md:p-6 min-h-[192px] animate-pulse"
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
          }}
          aria-label="Đang tải bài học đề xuất"
        />
      ) : nextUnit ? (() => {
        const heroTint = getModulePastelTheme(nextUnit.moduleId);
        return (
        <section
          aria-label="Tiếp tục học"
          className="rounded-xl p-5 md:p-6 space-y-5"
          style={{
            backgroundColor: heroTint.bg,
            border: `1px solid ${heroTint.border}`,
          }}
        >
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide uppercase"
                  style={{
                    backgroundColor: heroTint.accent,
                    color: '#FFFFFF',
                  }}
                >
                  Tiếp theo
                </span>
                <span
                  className="text-xs md:text-[13px] font-medium tabular-nums"
                  style={{ color: heroTint.ink }}
                >
                  Unit {nextUnit.unitNumber} · {nextUnit.category}
                </span>
              </div>
              <h2 className="text-[22px] md:text-[26px] font-bold tracking-tight leading-snug">
                {nextUnit.title}
              </h2>
              {activeModule && (
                <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                  {activeModule.title} — {activeModule.viSubtitle}
                </p>
              )}
            </div>

            <span
              className="text-xs font-medium tabular-nums shrink-0 self-start px-2.5 py-1 rounded-full"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-secondary)',
              }}
            >
              {nextUnit.vocabCount} từ · {nextUnit.questionCount} câu
            </span>
          </div>

          {/* 3 Step Status Pills */}
          <div className="flex flex-wrap items-center gap-2" aria-label="Tiến độ 3 chặng của bài">
            {[
              { label: 'Đọc', done: Boolean(nextUnitProgress?.learnCompleted) },
              { label: 'Flashcard', done: Boolean(nextUnitProgress?.flashcardCompleted) },
              { label: 'Practice', done: Boolean(nextUnitProgress?.practiceCompleted) },
            ].map((step) => (
              <span
                key={step.label}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium"
                style={
                  step.done
                    ? {
                        backgroundColor: 'var(--success-bg)',
                        color: 'var(--success-text)',
                        border: '1px solid var(--success-border)',
                      }
                    : {
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-secondary)',
                        border: '1px solid var(--border-subtle)',
                      }
                }
              >
                {step.done ? (
                  <Check size={13} strokeWidth={2} aria-hidden="true" />
                ) : (
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: 'var(--text-muted)' }}
                    aria-hidden="true"
                  />
                )}
                <span>{step.label}</span>
              </span>
            ))}
          </div>

          {/* CTA Actions */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to={getNextUnitHref(nextUnit.unitNumber, nextUnitProgress)}
              className="inline-flex items-center justify-center gap-2 px-5 min-h-[48px] rounded-lg text-[15px] font-medium transition-opacity hover:opacity-90"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-fg)',
              }}
            >
              <span>Tiếp tục học</span>
              <ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" />
            </Link>
            <Link
              to={`/lessons/${nextUnit.moduleId}?unit=${nextUnit.unitNumber}`}
              className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[48px] rounded-lg text-sm font-medium transition-colors"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
              title={getNextUnitStepLabel(nextUnitProgress)}
            >
              <span>Xem lộ trình</span>
              <ChevronRight size={16} strokeWidth={1.5} aria-hidden="true" />
            </Link>
          </div>
        </section>
        );
      })() : catalog ? (
        <section
          aria-label="Hoàn thành lộ trình"
          className="rounded-xl p-5 md:p-6 space-y-4"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            border: '1px solid var(--border-strong)',
          }}
        >
          <div className="flex items-center gap-2 text-sm font-medium" style={{ color: 'var(--success-text)' }}>
            <CheckCircle2 size={18} strokeWidth={1.75} aria-hidden="true" />
            <span>Đã hoàn thành toàn bộ lộ trình</span>
          </div>
          <h2 className="text-[22px] font-bold tracking-tight">
            Bạn đã đi qua cả {catalog.totalUnits} bài học!
          </h2>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Hãy duy trì trí nhớ dài hạn bằng cách ôn tập kho Từ đã quên hoặc chọn bất kỳ chủ đề nào để luyện lại.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/review"
              className="inline-flex items-center gap-2 px-5 min-h-[48px] rounded-lg text-sm font-medium"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-fg)',
              }}
            >
              <span>Mở Từ đã quên</span>
              <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
            </Link>
            <Link
              to="/lessons"
              className="inline-flex items-center gap-1.5 px-4 min-h-[48px] rounded-lg text-sm font-medium"
              style={{
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <span>Xem 12 chủ đề</span>
            </Link>
          </div>
        </section>
      ) : null}

      {/* 4 Core Learning KPIs Grid */}
      <section aria-label="Chỉ số học tập">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {/* 1. Daily Goal */}
          <div
            className="rounded-xl p-4 flex flex-col justify-between gap-3"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Mục tiêu ngày
              </span>
              <Target size={16} strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
            </div>
            <div className="space-y-2">
              <div className="text-xl md:text-2xl font-bold tracking-tight tabular-nums">
                {metrics.todayItems}
                <span className="text-sm font-normal" style={{ color: 'var(--text-muted)' }}>
                  {' '}
                  / {settings.dailyGoal}
                </span>
              </div>
              <ProgressBar
                value={metrics.todayItems}
                max={settings.dailyGoal}
                height={4}
                label={`Mục tiêu ngày ${metrics.todayItems} trên ${settings.dailyGoal}`}
              />
            </div>
          </div>

          {/* 2. Streak */}
          <div
            className="rounded-xl p-4 flex flex-col justify-between gap-3"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Chuỗi ngày
              </span>
              <Flame size={16} strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
            </div>
            <div>
              <div className="text-xl md:text-2xl font-bold tracking-tight tabular-nums">
                {metrics.streak}{' '}
                <span className="text-sm font-normal" style={{ color: 'var(--text-secondary)' }}>
                  ngày
                </span>
              </div>
              <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                {metrics.streak > 0 ? 'Đang duy trì nhịp học' : 'Học 1 phiên để bắt đầu'}
              </p>
            </div>
          </div>

          {/* 3. Mastered */}
          <div
            className="rounded-xl p-4 flex flex-col justify-between gap-3"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Đã thành thạo
              </span>
              <CheckCircle2
                size={16}
                strokeWidth={1.5}
                style={{ color: 'var(--text-muted)' }}
                aria-hidden="true"
              />
            </div>
            <div>
              <div className="text-xl md:text-2xl font-bold tracking-tight tabular-nums">
                {metrics.masteredCount}
                <span className="text-sm font-normal" style={{ color: 'var(--text-muted)' }}>
                  {' '}
                  / {totalVocab > 0 ? totalVocab.toLocaleString('vi-VN') : '—'}
                </span>
              </div>
              <p className="text-xs mt-1 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {totalVocab > 0 ? `${masteredPct}% tổng từ vựng` : 'Đang tính toán…'}
              </p>
            </div>
          </div>

          {/* 4. Accuracy */}
          <div
            className="rounded-xl p-4 flex flex-col justify-between gap-3"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Độ chính xác
              </span>
              <Activity size={16} strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
            </div>
            <div>
              <div className="text-xl md:text-2xl font-bold tracking-tight tabular-nums">
                {metrics.hasGradedSession ? `${metrics.accuracy}%` : '—'}
              </div>
              <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                Qua bài Practice & Ôn tập
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Conditional "Từ đã quên cần ôn" Alert Card */}
      {(metrics.dueWords.length > 0 || metrics.forgottenWords.length > 0) && (
        <section aria-label="Nhắc ôn từ đã quên">
          {metrics.dueWords.length > 0 ? (
            <div
              className="rounded-xl p-4 md:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              style={{
                backgroundColor: 'var(--warn-bg)',
                border: '1px solid var(--warn-border)',
              }}
            >
              <div className="flex items-start gap-3 min-w-0">
                <AlertCircle
                  size={20}
                  strokeWidth={1.75}
                  className="shrink-0 mt-0.5"
                  style={{ color: 'var(--warn-text)' }}
                  aria-hidden="true"
                />
                <div className="space-y-0.5 min-w-0">
                  <div
                    className="text-sm font-semibold tabular-nums"
                    style={{ color: 'var(--warn-text)' }}
                  >
                    Cần ôn tập · {metrics.dueWords.length} từ đến hạn
                  </div>
                  <p className="text-xs md:text-sm" style={{ color: 'var(--text-secondary)' }}>
                    Bạn có{' '}
                    <span className="font-medium tabular-nums">{metrics.forgottenWords.length}</span> từ
                    trong kho Từ đã quên cần củng cố giãn cách để tốt nghiệp.
                  </p>
                </div>
              </div>
              <Link
                to="/review/session"
                className="inline-flex items-center justify-center gap-2 px-4 min-h-[48px] rounded-lg text-sm font-medium shrink-0 whitespace-nowrap transition-opacity hover:opacity-90"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-fg)',
                }}
              >
                <span className="tabular-nums">Ôn tập ngay ({metrics.dueWords.length} từ)</span>
                <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div
              className="rounded-xl p-4 md:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div className="flex items-start gap-3 min-w-0">
                <Check
                  size={20}
                  strokeWidth={1.75}
                  className="shrink-0 mt-0.5"
                  style={{ color: 'var(--success-text)' }}
                  aria-hidden="true"
                />
                <div className="space-y-0.5 min-w-0">
                  <div className="text-sm font-semibold">Đã ôn xong lượt hôm nay</div>
                  <p className="text-xs md:text-sm" style={{ color: 'var(--text-secondary)' }}>
                    Còn{' '}
                    <span className="font-medium tabular-nums">{metrics.forgottenWords.length}</span> từ
                    đang trong lộ trình Leitner chờ đến hạn ôn tiếp theo.
                  </p>
                </div>
              </div>
              <Link
                to="/review"
                className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] rounded-lg text-sm font-medium shrink-0"
                style={{
                  border: '1px solid var(--border-subtle)',
                  backgroundColor: 'var(--bg-canvas)',
                  color: 'var(--text-primary)',
                }}
              >
                <span>Xem kho từ</span>
                <ChevronRight size={16} strokeWidth={1.5} aria-hidden="true" />
              </Link>
            </div>
          )}
        </section>
      )}

      {/* Quick Module Overview */}
      {catalog && previewModules.length > 0 && (
        <section aria-label="Chủ đề đang học" className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[16px] md:text-[18px] font-semibold tracking-tight">
              Chủ đề nổi bật
            </h2>
            <Link
              to="/lessons"
              className="inline-flex items-center gap-1 text-xs md:text-sm font-medium min-h-[44px] px-2 -mr-2 rounded-lg transition-colors"
              style={{ color: 'var(--text-secondary)' }}
            >
              <span>Xem tất cả {catalog.modules.length} chủ đề</span>
              <ArrowRight size={14} strokeWidth={1.5} aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {previewModules.map((mod) => {
              const completedUnits = mod.unitNumbers.filter((num) =>
                isUnitFullyDone(unitProgress[num]),
              ).length;
              const isCurrent = nextUnit?.moduleId === mod.id;
              const tint = getModulePastelTheme(mod.id);

              return (
                <Link
                  key={mod.id}
                  to={`/lessons/${mod.id}`}
                  className="rounded-xl p-4 flex flex-col justify-between gap-4 transition-colors hover:brightness-[0.98]"
                  style={{
                    backgroundColor: tint.bg,
                    border: isCurrent
                      ? `2px solid ${tint.accent}`
                      : `1px solid ${tint.border}`,
                  }}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        border: `1px solid ${tint.border}`,
                        color: tint.ink,
                      }}
                    >
                      <ModuleIcon name={mod.iconName} size={20} strokeWidth={1.5} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold leading-snug line-clamp-1">
                        {mod.title}
                      </div>
                      <p
                        className="text-xs leading-snug mt-0.5 line-clamp-1"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {mod.viSubtitle}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div
                      className="flex items-center justify-between text-xs tabular-nums"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <span style={{ color: tint.ink, fontWeight: 500 }}>
                        {completedUnits}/{mod.unitNumbers.length} bài hoàn thành
                      </span>
                      <span>{mod.totalVocab} từ</span>
                    </div>
                    <ProgressBar
                      value={completedUnits}
                      max={mod.unitNumbers.length}
                      height={4}
                      color={tint.accent}
                      label={`Tiến độ ${mod.title}: ${completedUnits}/${mod.unitNumbers.length} bài`}
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
