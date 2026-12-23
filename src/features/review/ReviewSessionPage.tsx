import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  RotateCcw,
  Volume2,
  X,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { isWordDueForReview, isWordInForgottenVault } from '@/lib/leitner';
import { isTtsSupported, speakText, stopSpeaking } from '@/lib/tts';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { TranslateReveal } from '@/components/ui/TranslateReveal';
import { fetchSearchIndex } from '@/lib/data-loader';
import type { SearchIndexItem, WordMemoryState } from '@/types';

interface DeckCard {
  wordId: string;
  term: string;
  definition: string;
  viMeaning?: string;
  context: string;
  unitNumber: number;
  box: WordMemoryState['box'];
  isRetry: boolean;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function renderHighlightedContext(context: string, term: string): React.ReactNode {
  if (!context || !term) return context;
  const trimmedTerm = term.trim();
  if (!trimmedTerm) return context;
  try {
    const regex = new RegExp(`(${escapeRegExp(trimmedTerm)})`, 'gi');
    const parts = context.split(regex);
    if (parts.length <= 1) return context;
    return parts.map((part, idx) =>
      part.toLowerCase() === trimmedTerm.toLowerCase() ? (
        <mark
          key={idx}
          className="px-1 rounded font-semibold"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            color: 'var(--text-primary)',
            borderBottom: '2px solid var(--border-strong)',
          }}
        >
          {part}
        </mark>
      ) : (
        <React.Fragment key={idx}>{part}</React.Fragment>
      ),
    );
  } catch {
    return context;
  }
}

export function ReviewSessionPage() {
  const wordMemory = useAppStore((s) => s.wordMemory);
  const settings = useAppStore((s) => s.settings);
  const recordReviewAttempt = useAppStore((s) => s.recordReviewAttempt);
  const recordStudySession = useAppStore((s) => s.recordStudySession);

  const ttsAvailable = useMemo(() => isTtsSupported(), []);

  // Snapshot deck once on mount so store updates mid-session don't reshape queue unexpectedly
  const [initialDeck] = useState<DeckCard[]>(() => {
    const now = new Date();
    const all = Object.values(wordMemory);
    const forgotten = all.filter((w) => isWordInForgottenVault(w));
    const due = forgotten.filter((w) => isWordDueForReview(w, now));
    const source = due.length > 0 ? due : forgotten;

    return source.map((w) => ({
      wordId: w.wordId,
      term: w.term,
      definition: w.definition,
      viMeaning: w.viMeaning,
      context: w.context,
      unitNumber: w.unitNumber,
      box: w.box,
      isRetry: false,
    }));
  });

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

  const [queue, setQueue] = useState<DeckCard[]>(initialDeck);
  const [flipped, setFlipped] = useState(false);
  const [completedUniqueIds, setCompletedUniqueIds] = useState<Set<string>>(() => new Set());
  const [seenFirstPassIds, setSeenFirstPassIds] = useState<Set<string>>(() => new Set());
  const [firstPassCorrect, setFirstPassCorrect] = useState(0);
  const [graduatedCount, setGraduatedCount] = useState(0);
  const [forgottenInSessionCount, setForgottenInSessionCount] = useState(0);
  const [finished, setFinished] = useState(false);

  const sessionRecordedRef = useRef(false);
  const currentCard = queue[0] ?? null;
  const totalCount = initialDeck.length;
  const completedCount = completedUniqueIds.size;

  // Stop speech when unmounting
  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  // Auto-play audio once when a new card appears at the front
  const lastAutoPlayedKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!currentCard || finished || !ttsAvailable || !settings.autoPlayAudio) return;
    const cardKey = `${currentCard.wordId}-${queue.length}-${currentCard.isRetry ? 'r' : 'f'}`;
    if (lastAutoPlayedKeyRef.current === cardKey) return;
    lastAutoPlayedKeyRef.current = cardKey;
    speakText(currentCard.term, settings.ttsAccent, settings.ttsRate);
  }, [currentCard, queue.length, finished, ttsAvailable, settings.autoPlayAudio, settings.ttsAccent, settings.ttsRate]);

  // Persist completed session once
  useEffect(() => {
    if (!finished || totalCount === 0 || sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    void recordStudySession({
      unitNumber: null,
      mode: 'review',
      itemsCompleted: totalCount,
      correctCount: firstPassCorrect,
      totalCount,
    });
  }, [finished, totalCount, firstPassCorrect, recordStudySession]);

  const handleFlip = useCallback(() => {
    setFlipped((prev) => !prev);
  }, []);

  const handleAssess = useCallback(
    (remembered: boolean) => {
      if (!currentCard || finished) return;

      stopSpeaking();
      void recordReviewAttempt(currentCard.wordId, remembered);

      const isFirstAttempt = !seenFirstPassIds.has(currentCard.wordId);
      if (isFirstAttempt) {
        setSeenFirstPassIds((prev) => {
          const next = new Set(prev);
          next.add(currentCard.wordId);
          return next;
        });
        if (remembered) {
          setFirstPassCorrect((c) => c + 1);
        } else {
          setForgottenInSessionCount((c) => c + 1);
        }
      }

      if (remembered) {
        if (currentCard.box === 3) {
          setGraduatedCount((c) => c + 1);
        }
        setCompletedUniqueIds((prev) => {
          const next = new Set(prev);
          next.add(currentCard.wordId);
          return next;
        });

        setQueue((prev) => {
          const rest = prev.slice(1);
          if (rest.length === 0) {
            setFinished(true);
          }
          return rest;
        });
      } else {
        // Re-queue at end of session with box reset to 1
        setQueue((prev) => {
          const rest = prev.slice(1);
          const requeued: DeckCard = {
            ...currentCard,
            box: 1,
            isRetry: true,
          };
          return [...rest, requeued];
        });
      }

      setFlipped(false);
    },
    [currentCard, finished, recordReviewAttempt, seenFirstPassIds],
  );

  // Keyboard shortcuts: Space (flip), ArrowLeft/1 (Quên), ArrowRight/2 (Đã nhớ), A (speak)
  useEffect(() => {
    if (finished || !currentCard) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        handleFlip();
      } else if (e.key === 'ArrowLeft' || e.key === '1') {
        e.preventDefault();
        handleAssess(false);
      } else if (e.key === 'ArrowRight' || e.key === '2') {
        e.preventDefault();
        handleAssess(true);
      } else if ((e.key === 'a' || e.key === 'A') && ttsAvailable) {
        e.preventDefault();
        speakText(currentCard.term, settings.ttsAccent, settings.ttsRate);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [finished, currentCard, handleFlip, handleAssess, ttsAvailable, settings.ttsAccent, settings.ttsRate]);

  // Empty state when no forgotten words to review
  if (totalCount === 0) {
    return (
      <div
        className="min-h-dvh flex flex-col items-center justify-center px-4 text-center gap-5"
        style={{ backgroundColor: 'var(--bg-canvas)' }}
      >
        <div
          className="w-14 h-14 rounded-2xl flex items-center justify-center"
          style={{
            backgroundColor: 'var(--success-bg)',
            color: 'var(--success-text)',
            border: '1px solid var(--success-border)',
          }}
        >
          <CheckCircle2 size={26} strokeWidth={1.75} aria-hidden="true" />
        </div>
        <div className="space-y-1.5 max-w-[36ch]">
          <h1 className="text-xl font-semibold tracking-tight">Không có từ cần ôn tập</h1>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Kho Từ đã quên hiện đang trống. Hãy tiếp tục học Flashcard hoặc bài tập Practice.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          <Link
            to="/lessons"
            className="inline-flex items-center gap-2 px-5 min-h-[48px] rounded-lg text-sm font-medium"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-fg)',
            }}
          >
            <span>Về lộ trình học</span>
            <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
          </Link>
          <Link
            to="/review"
            className="inline-flex items-center px-4 min-h-[48px] rounded-lg text-sm font-medium"
            style={{
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            Quay lại
          </Link>
        </div>
      </div>
    );
  }

  // Summary screen after finishing
  if (finished) {
    return (
      <div
        className="min-h-dvh flex flex-col px-4 py-8"
        style={{ backgroundColor: 'var(--bg-canvas)' }}
      >
        <div className="max-w-[520px] w-full mx-auto flex-1 flex flex-col justify-center gap-6">
          <div className="text-center space-y-3">
            <div
              className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center"
              style={{
                backgroundColor: 'var(--success-bg)',
                color: 'var(--success-text)',
                border: '1px solid var(--success-border)',
              }}
            >
              <CheckCircle2 size={28} strokeWidth={1.75} aria-hidden="true" />
            </div>
            <h1 className="text-[24px] font-bold tracking-tight">Hoàn thành phiên ôn tập</h1>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Tất cả từ trong lượt này đã được củng cố lại qua Active Recall.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div
              className="rounded-xl p-4 text-center space-y-1"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div className="text-2xl font-bold tabular-nums">{totalCount}</div>
              <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Từ đã ôn
              </div>
            </div>

            <div
              className="rounded-xl p-4 text-center space-y-1"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div className="text-2xl font-bold tabular-nums">
                {firstPassCorrect}/{totalCount}
              </div>
              <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Nhớ ngay lượt 1
              </div>
            </div>

            <div
              className="rounded-xl p-4 text-center space-y-1"
              style={{
                backgroundColor:
                  graduatedCount > 0 ? 'var(--success-bg)' : 'var(--bg-surface)',
                border:
                  graduatedCount > 0
                    ? '1px solid var(--success-border)'
                    : '1px solid var(--border-subtle)',
              }}
            >
              <div
                className="text-2xl font-bold tabular-nums"
                style={{
                  color: graduatedCount > 0 ? 'var(--success-text)' : 'var(--text-primary)',
                }}
              >
                {graduatedCount}
              </div>
              <div
                className="text-xs"
                style={{
                  color: graduatedCount > 0 ? 'var(--success-text)' : 'var(--text-secondary)',
                }}
              >
                Tốt nghiệp
              </div>
            </div>
          </div>

          {forgottenInSessionCount > 0 && (
            <p
              className="text-xs text-center tabular-nums"
              style={{ color: 'var(--text-secondary)' }}
            >
              Có {forgottenInSessionCount} từ cần lặp lại và đã được đưa về Bước 1 để ôn tiếp ngày
              mai.
            </p>
          )}

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Link
              to="/review"
              className="flex-1 inline-flex items-center justify-center gap-2 px-5 min-h-[50px] rounded-xl text-sm font-medium"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-fg)',
              }}
            >
              <span>Về kho Từ đã quên</span>
              <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
            </Link>
            <Link
              to="/"
              className="inline-flex items-center justify-center px-5 min-h-[50px] rounded-xl text-sm font-medium"
              style={{
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              Về trang chủ
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-dvh flex flex-col"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Top Bar */}
      <header className="px-4 pt-3 pb-2 shrink-0">
        <div className="max-w-[680px] mx-auto flex items-center gap-3">
          <Link
            to="/review"
            aria-label="Đóng phiên ôn tập"
            className="w-11 h-11 -ml-2 rounded-lg flex items-center justify-center shrink-0"
            style={{ color: 'var(--text-primary)' }}
          >
            <X size={22} strokeWidth={1.5} aria-hidden="true" />
          </Link>
          <div className="flex-1">
            <ProgressBar
              value={completedCount}
              max={totalCount}
              height={6}
              label={`Tiến độ ôn tập: ${completedCount} trên ${totalCount} từ`}
            />
          </div>
          <span
            className="text-xs md:text-sm font-semibold tabular-nums shrink-0 min-w-[44px] text-right"
            style={{ color: 'var(--text-secondary)' }}
          >
            {completedCount}/{totalCount}
          </span>
        </div>
      </header>

      {/* Center Flashcard Stage */}
      <main className="flex-1 flex flex-col items-center justify-center px-4 py-4">
        {currentCard && (
          <div className="w-full max-w-[540px] flex flex-col gap-3">
            {/* Meta Badges */}
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className="px-2.5 py-1 rounded-full text-xs font-medium tabular-nums"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  Unit {currentCard.unitNumber}
                </span>
                <span
                  className="px-2.5 py-1 rounded-full text-xs font-medium tabular-nums"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  Bước {currentCard.box === 4 ? 3 : currentCard.box}/3
                </span>
                {currentCard.isRetry && (
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium"
                    style={{
                      backgroundColor: 'var(--warn-bg)',
                      color: 'var(--warn-text)',
                      border: '1px solid var(--warn-border)',
                    }}
                  >
                    <RotateCcw size={11} strokeWidth={2} aria-hidden="true" />
                    Ôn lại trong phiên
                  </span>
                )}
              </div>

              {ttsAvailable && (
                <button
                  type="button"
                  onClick={() =>
                    speakText(currentCard.term, settings.ttsAccent, settings.ttsRate)
                  }
                  aria-label={`Phát âm ${currentCard.term} (phím A)`}
                  className="w-11 h-11 rounded-lg flex items-center justify-center cursor-pointer transition-colors"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Volume2 size={20} strokeWidth={1.5} aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Interactive Card */}
            <div
              role="button"
              tabIndex={0}
              onClick={(e) => {
                const target = e.target as HTMLElement | null;
                if (target?.closest('[data-no-flip="true"]')) return;
                handleFlip();
              }}
              onKeyDown={(e) => {
                const target = e.target as HTMLElement | null;
                if (target?.closest('[data-no-flip="true"]')) return;
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleFlip();
                }
              }}
              aria-label={
                flipped
                  ? 'Mặt sau thẻ ghi nhớ. Chạm để quay lại mặt trước'
                  : `Từ ${currentCard.term}. Chạm để lật xem nghĩa và ví dụ`
              }
              className="w-full min-h-[300px] sm:min-h-[340px] rounded-2xl p-6 sm:p-8 flex flex-col justify-center text-left cursor-pointer transition-transform active:scale-[0.99]"
              style={{
                backgroundColor: flipped ? 'var(--bg-surface)' : 'var(--bg-canvas)',
                border: '1px solid var(--border-strong)',
              }}
            >
              {!flipped ? (
                <div className="flex flex-col items-center text-center gap-5">
                  <span className="text-[30px] sm:text-[36px] font-bold tracking-tight leading-tight">
                    {currentCard.term}
                  </span>
                  <span className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                    Chạm thẻ hoặc nhấn <kbd className="font-mono-code px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--bg-elevated)' }}>Space</kbd> để xem nghĩa
                  </span>
                </div>
              ) : (
                <div className="flex flex-col gap-4 w-full">
                  <div className="space-y-1">
                    <div
                      className="text-xs font-medium uppercase tracking-wider"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Từ vựng
                    </div>
                    <div className="text-xl sm:text-2xl font-bold tracking-tight">
                      {currentCard.term}
                    </div>
                  </div>

                  {(currentCard.definition || vocabLookup[currentCard.wordId]?.subtitle) && (
                    <div
                      className="space-y-2 pt-3"
                      style={{ borderTop: '1px solid var(--border-subtle)' }}
                    >
                      <div className="space-y-1">
                        <div
                          className="text-xs font-medium uppercase tracking-wider"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          Meaning (EN)
                        </div>
                        <p className="text-[15px] sm:text-base leading-relaxed m-0">
                          {currentCard.definition || vocabLookup[currentCard.wordId]?.subtitle}
                        </p>
                      </div>

                      <TranslateReveal
                        viMeaning={
                          currentCard.viMeaning || vocabLookup[currentCard.wordId]?.viMeaning
                        }
                        resetKey={`${currentCard.wordId}-${queue.length}`}
                      />
                    </div>
                  )}

                  {currentCard.context && (
                    <div
                      className="space-y-1.5 pt-3"
                      style={{ borderTop: '1px solid var(--border-subtle)' }}
                    >
                      <div
                        className="text-xs font-medium uppercase tracking-wider"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Ngữ cảnh trong sách
                      </div>
                      <p
                        className="text-sm sm:text-[15px] leading-relaxed m-0"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {renderHighlightedContext(currentCard.context, currentCard.term)}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Optional Speak Context Button when flipped */}
            {flipped && currentCard.context && ttsAvailable && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() =>
                    speakText(currentCard.context, settings.ttsAccent, settings.ttsRate)
                  }
                  className="inline-flex items-center gap-2 px-4 min-h-[44px] rounded-lg text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <Volume2 size={15} strokeWidth={1.5} aria-hidden="true" />
                  <span>Nghe câu ví dụ</span>
                </button>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Bottom Thumb-Zone Assessment Buttons */}
      <footer
        className="px-4 pt-3 shrink-0"
        style={{
          paddingBottom: 'max(16px, env(safe-area-inset-bottom))',
          borderTop: '1px solid var(--border-subtle)',
          backgroundColor: 'var(--bg-canvas)',
        }}
      >
        <div className="max-w-[540px] mx-auto grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => handleAssess(false)}
            className="min-h-[54px] px-3 rounded-xl flex items-center justify-center gap-2 text-sm font-semibold cursor-pointer transition-colors active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--error-bg)',
              color: 'var(--error-text)',
              border: '1px solid var(--error-border)',
            }}
          >
            <RotateCcw size={18} strokeWidth={1.75} className="shrink-0" aria-hidden="true" />
            <span className="truncate">Quên (Về Bước 1)</span>
          </button>

          <button
            type="button"
            onClick={() => handleAssess(true)}
            className="min-h-[54px] px-3 rounded-xl flex items-center justify-center gap-2 text-sm font-semibold cursor-pointer transition-colors active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--success-bg)',
              color: 'var(--success-text)',
              border: '1px solid var(--success-border)',
            }}
          >
            <Check size={18} strokeWidth={2} className="shrink-0" aria-hidden="true" />
            <span className="truncate">Đã nhớ (Lên bước)</span>
          </button>
        </div>

        <p
          className="hidden sm:block text-center text-[11px] mt-2"
          style={{ color: 'var(--text-muted)' }}
        >
          Phím tắt: [Space] Lật · [← / 1] Quên · [→ / 2] Đã nhớ · [A] Nghe phát âm
        </p>
      </footer>
    </div>
  );
}
