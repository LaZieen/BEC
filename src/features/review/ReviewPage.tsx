import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Check,
  RotateCcw,
  Search,
  Volume2,
  X,
} from 'lucide-react';
import { TranslateReveal } from '@/components/ui/TranslateReveal';
import { fetchSearchIndex } from '@/lib/data-loader';
import { useAppStore } from '@/store/useAppStore';
import { isWordDueForReview, isWordInForgottenVault } from '@/lib/leitner';
import { isTtsSupported, speakText } from '@/lib/tts';
import type { SearchIndexItem, WordMemoryState } from '@/types';

type ReviewTab = 'due' | 'forgotten' | 'mastered';

function formatNextReviewLabel(word: WordMemoryState, now: Date): string {
  if (word.box === 4) return 'Đã tốt nghiệp';
  if (!word.nextReviewAt) return 'Hôm nay';
  const nextDate = new Date(word.nextReviewAt);
  if (Number.isNaN(nextDate.getTime())) return 'Hôm nay';

  const diffMs = nextDate.getTime() - now.getTime();
  if (diffMs <= 0) return 'Hôm nay';

  const diffHours = diffMs / (1000 * 60 * 60);
  if (diffHours <= 24) {
    // Compare local calendar day
    const isSameDay =
      nextDate.getFullYear() === now.getFullYear() &&
      nextDate.getMonth() === now.getMonth() &&
      nextDate.getDate() === now.getDate();
    if (isSameDay) return 'Hôm nay';
    return 'Ngày mai';
  }

  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays === 1) return 'Ngày mai';
  return `Còn ${diffDays} ngày`;
}

function LeitnerDots({ box }: { box: WordMemoryState['box'] }) {
  const filled = Math.min(3, Math.max(0, box === 4 ? 3 : box));
  const label = box === 4 ? 'Đã tốt nghiệp (3/3 bước)' : `Tiến độ Leitner: Bước ${filled} trên 3`;

  return (
    <div className="inline-flex items-center gap-1" aria-label={label} title={label}>
      {[1, 2, 3].map((step) => {
        const active = step <= filled;
        return (
          <span
            key={step}
            className="w-2 h-2 rounded-full"
            style={{
              backgroundColor: active
                ? box === 4
                  ? 'var(--success-text)'
                  : 'var(--accent-primary)'
                : 'transparent',
              border: active
                ? box === 4
                  ? '1px solid var(--success-text)'
                  : '1px solid var(--accent-primary)'
                : '1px solid var(--border-strong)',
            }}
            aria-hidden="true"
          />
        );
      })}
    </div>
  );
}

export function ReviewPage() {
  const wordMemory = useAppStore((s) => s.wordMemory);
  const settings = useAppStore((s) => s.settings);
  const markWordMasteredManual = useAppStore((s) => s.markWordMasteredManual);
  const flagWordForgotten = useAppStore((s) => s.flagWordForgotten);

  const [tab, setTab] = useState<ReviewTab>('due');
  const [query, setQuery] = useState('');
  const [unitFilter, setUnitFilter] = useState<string>('all');
  const [vocabLookup, setVocabLookup] = useState<Record<string, SearchIndexItem>>({});

  useEffect(() => {
    let active = true;
    fetchSearchIndex()
      .then((items) => {
        if (!active) return;
        const map: Record<string, SearchIndexItem> = {};
        for (const it of items) {
          if (it.type === 'vocab') map[it.id] = it;
        }
        setVocabLookup(map);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const ttsAvailable = useMemo(() => isTtsSupported(), []);

  const { dueWords, forgottenWords, masteredWords, availableUnits } = useMemo(() => {
    const now = new Date();
    const all = Object.values(wordMemory);
    const forgotten = all
      .filter((w) => isWordInForgottenVault(w))
      .sort((a, b) => {
        const aDue = a.nextReviewAt ? new Date(a.nextReviewAt).getTime() : 0;
        const bDue = b.nextReviewAt ? new Date(b.nextReviewAt).getTime() : 0;
        return aDue - bDue;
      });
    const due = forgotten.filter((w) => isWordDueForReview(w, now));
    const mastered = all
      .filter((w) => w.box === 4)
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));

    const unitSet = new Set<number>();
    for (const w of all) {
      if (w.box >= 1) unitSet.add(w.unitNumber);
    }

    return {
      dueWords: due,
      forgottenWords: forgotten,
      masteredWords: mastered,
      availableUnits: Array.from(unitSet).sort((a, b) => a - b),
    };
  }, [wordMemory]);

  const activeList = useMemo(() => {
    const source =
      tab === 'due' ? dueWords : tab === 'forgotten' ? forgottenWords : masteredWords;
    const trimmed = query.trim().toLowerCase();

    return source.filter((w) => {
      if (unitFilter !== 'all' && w.unitNumber !== Number(unitFilter)) {
        return false;
      }
      if (!trimmed) return true;
      return (
        w.term.toLowerCase().includes(trimmed) ||
        w.definition.toLowerCase().includes(trimmed) ||
        w.context.toLowerCase().includes(trimmed)
      );
    });
  }, [tab, dueWords, forgottenWords, masteredWords, query, unitFilter]);

  const now = new Date();
  const effectiveTabLabel =
    tab === 'due'
      ? 'Không có từ nào đến hạn ôn ngay lúc này.'
      : tab === 'forgotten'
        ? 'Chưa có từ nào trong kho Từ đã quên.'
        : 'Chưa có từ nào tốt nghiệp sang Đã thuộc.';

  return (
    <div className="max-w-[760px] mx-auto px-4 pt-6 md:pt-10 pb-8 space-y-6">
      {/* Header */}
      <header className="space-y-1">
        <h1 className="text-[22px] md:text-[26px] font-semibold tracking-tight leading-tight">
          Từ đã quên
        </h1>
        <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          Ôn đúng giãn cách 3 bước (Box 1 → 2 → 3) để tốt nghiệp sang Đã thuộc.
        </p>
      </header>

      {/* Prominent CTA Card when forgotten words exist */}
      {forgottenWords.length > 0 && (
        <section
          aria-label="Bắt đầu phiên ôn tập"
          className="rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          style={{
            backgroundColor: dueWords.length > 0 ? 'var(--warn-bg)' : 'var(--bg-surface)',
            border:
              dueWords.length > 0
                ? '1px solid var(--warn-border)'
                : '1px solid var(--border-strong)',
          }}
        >
          <div className="flex items-start gap-3 min-w-0">
            {dueWords.length > 0 ? (
              <AlertCircle
                size={20}
                strokeWidth={1.75}
                className="shrink-0 mt-0.5"
                style={{ color: 'var(--warn-text)' }}
                aria-hidden="true"
              />
            ) : (
              <Check
                size={20}
                strokeWidth={1.75}
                className="shrink-0 mt-0.5"
                style={{ color: 'var(--success-text)' }}
                aria-hidden="true"
              />
            )}
            <div className="space-y-0.5 min-w-0">
              <div
                className="text-base font-semibold tabular-nums"
                style={{
                  color: dueWords.length > 0 ? 'var(--warn-text)' : 'var(--text-primary)',
                }}
              >
                {dueWords.length > 0
                  ? `${dueWords.length} từ đến hạn ôn hôm nay`
                  : 'Đã hoàn tất lượt ôn hôm nay'}
              </div>
              <p className="text-xs md:text-sm tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                {dueWords.length > 0
                  ? `Trên tổng số ${forgottenWords.length} từ đang củng cố trong kho`
                  : `${forgottenWords.length} từ đang chờ đến lịch ôn tiếp theo`}
              </p>
            </div>
          </div>

          <Link
            to="/review/session"
            className="inline-flex items-center justify-center gap-2 px-5 min-h-[48px] rounded-lg text-sm font-medium shrink-0 whitespace-nowrap transition-opacity hover:opacity-90"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-fg)',
            }}
          >
            <span className="tabular-nums">
              {dueWords.length > 0
                ? 'Ôn tập ngay'
                : `Ôn sớm toàn bộ (${forgottenWords.length} từ)`}
            </span>
            <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </section>
      )}

      {/* Filter Tabs */}
      <div className="space-y-3">
        <div
          role="tablist"
          aria-label="Lọc danh sách từ vựng"
          className="flex gap-1.5 overflow-x-auto pb-1"
        >
          {[
            { id: 'due' as const, label: 'Cần ôn ngay', count: dueWords.length },
            { id: 'forgotten' as const, label: 'Tất cả đang quên', count: forgottenWords.length },
            { id: 'mastered' as const, label: 'Đã tốt nghiệp', count: masteredWords.length },
          ].map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className="px-3.5 min-h-[44px] rounded-lg text-xs md:text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors tabular-nums"
                style={
                  active
                    ? {
                        backgroundColor: 'var(--accent-primary)',
                        color: 'var(--accent-fg)',
                      }
                    : {
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-secondary)',
                        border: '1px solid var(--border-subtle)',
                      }
                }
              >
                {item.label} ({item.count})
              </button>
            );
          })}
        </div>

        {/* Search + Unit filter */}
        {(forgottenWords.length > 0 || masteredWords.length > 0) && (
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search
                size={16}
                strokeWidth={1.5}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--text-muted)' }}
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Lọc theo từ vựng hoặc nghĩa…"
                aria-label="Lọc theo từ vựng hoặc nghĩa"
                className="w-full min-h-[44px] pl-10 pr-10 rounded-lg text-[16px] outline-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)',
                }}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Xóa bộ lọc tìm kiếm"
                  className="absolute right-0.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-lg flex items-center justify-center cursor-pointer"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <X size={16} strokeWidth={1.5} aria-hidden="true" />
                </button>
              )}
            </div>

            {availableUnits.length > 1 && (
              <select
                value={unitFilter}
                onChange={(e) => setUnitFilter(e.target.value)}
                aria-label="Lọc theo Unit"
                className="min-h-[44px] px-3 rounded-lg text-[15px] sm:w-[160px] cursor-pointer outline-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <option value="all">Tất cả Unit</option>
                {availableUnits.map((unitNum) => (
                  <option key={unitNum} value={String(unitNum)}>
                    Unit {unitNum}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>

      {/* Empty State when vault completely empty */}
      {forgottenWords.length === 0 && masteredWords.length === 0 ? (
        <section
          className="rounded-xl p-8 md:p-10 text-center space-y-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div
            className="w-12 h-12 rounded-xl mx-auto flex items-center justify-center"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
            }}
            aria-hidden="true"
          >
            <BookOpen size={22} strokeWidth={1.5} />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold">Kho từ đã quên đang trống</h2>
            <p className="text-sm max-w-[40ch] mx-auto" style={{ color: 'var(--text-secondary)' }}>
              Khi bạn bấm &ldquo;Quên&rdquo; trong Flashcard hoặc ghim từ khó trong Bài đọc, từ sẽ
              xuất hiện tại đây để ôn giãn cách.
            </p>
          </div>
          <Link
            to="/lessons"
            className="inline-flex items-center justify-center gap-2 px-5 min-h-[48px] rounded-lg text-sm font-medium"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-fg)',
            }}
          >
            <span>Khám phá bài học</span>
            <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </section>
      ) : activeList.length === 0 ? (
        <div
          className="rounded-xl p-8 text-center space-y-3"
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <p className="text-sm font-medium">{effectiveTabLabel}</p>
          {(query || unitFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setUnitFilter('all');
              }}
              className="px-4 min-h-[44px] rounded-lg text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              Xóa bộ lọc
            </button>
          )}
          {tab === 'due' && forgottenWords.length > 0 && !query && unitFilter === 'all' && (
            <button
              type="button"
              onClick={() => setTab('forgotten')}
              className="px-4 min-h-[44px] rounded-lg text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              Xem tất cả {forgottenWords.length} từ đang củng cố
            </button>
          )}
        </div>
      ) : (
        /* Word List Cards */
        <section aria-label="Danh sách từ vựng" className="space-y-3">
          {activeList.map((w) => {
            const isDue = isWordInForgottenVault(w) && isWordDueForReview(w, now);
            const scheduleLabel = formatNextReviewLabel(w, now);
            const fallbackEntry = vocabLookup[w.wordId];
            const enDefinition = w.definition || fallbackEntry?.subtitle || '';
            const viMeaning = w.viMeaning || fallbackEntry?.viMeaning || '';

            return (
              <article
                key={w.wordId}
                className="rounded-xl p-4 space-y-3"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  border: isDue
                    ? '1px solid var(--warn-border)'
                    : '1px solid var(--border-subtle)',
                }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-2 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[16px] font-semibold tracking-tight">{w.term}</h3>
                      <Link
                        to={`/unit/${w.unitNumber}/learn`}
                        className="px-2 py-0.5 rounded-full text-[11px] font-medium tabular-nums"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        Unit {w.unitNumber}
                      </Link>
                    </div>

                    {enDefinition && (
                      <p className="text-sm leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                        {enDefinition}
                      </p>
                    )}

                    <TranslateReveal viMeaning={viMeaning} resetKey={w.wordId} compact />

                    {w.context && (
                      <p
                        className="text-xs md:text-[13px] leading-relaxed italic"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        &ldquo;{w.context}&rdquo;
                      </p>
                    )}
                  </div>

                  {ttsAvailable && (
                    <button
                      type="button"
                      onClick={() => speakText(w.term, settings.ttsAccent, settings.ttsRate)}
                      aria-label={`Phát âm ${w.term}`}
                      className="w-11 h-11 rounded-lg flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <Volume2 size={18} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  )}
                </div>

                {/* Bottom Metadata & Action Row */}
                <div
                  className="flex flex-wrap items-center justify-between gap-3 pt-2.5"
                  style={{ borderTop: '1px solid var(--border-subtle)' }}
                >
                  <div className="flex flex-wrap items-center gap-3">
                    <LeitnerDots box={w.box} />
                    <span
                      className="inline-flex items-center gap-1 text-xs font-medium tabular-nums"
                      style={{
                        color:
                          w.box === 4
                            ? 'var(--success-text)'
                            : isDue
                              ? 'var(--warn-text)'
                              : 'var(--text-secondary)',
                      }}
                    >
                      {w.box === 4 && <Check size={13} strokeWidth={2} aria-hidden="true" />}
                      {isDue && <AlertCircle size={13} strokeWidth={2} aria-hidden="true" />}
                      <span>
                        {w.box === 4
                          ? 'Đã tốt nghiệp'
                          : `Bước ${w.box}/3 · ${scheduleLabel}`}
                      </span>
                    </span>
                  </div>

                  {w.box === 4 ? (
                    <button
                      type="button"
                      onClick={() =>
                        void flagWordForgotten({
                          id: w.wordId,
                          term: w.term,
                          definition: w.definition,
                          context: w.context,
                          unitNumber: w.unitNumber,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded-lg text-xs font-medium cursor-pointer"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-secondary)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <RotateCcw size={14} strokeWidth={1.5} aria-hidden="true" />
                      <span>Đưa về ôn lại</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void markWordMasteredManual(w.wordId)}
                      className="inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded-lg text-xs font-medium cursor-pointer"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <Check size={14} strokeWidth={1.75} aria-hidden="true" />
                      <span>Đánh dấu đã thuộc</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
