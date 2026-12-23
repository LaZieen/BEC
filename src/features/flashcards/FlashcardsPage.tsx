import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeftRight,
  ArrowRight,
  Check,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { TranslateReveal } from '@/components/ui/TranslateReveal';
import { highlightTermInQuote, maskTermInQuote } from '@/features/learn/vocabMatcher';
import { fetchUnitDetail } from '@/lib/data-loader';
import { isWordInForgottenVault } from '@/lib/leitner';
import { isTtsSupported, speakText, stopSpeaking } from '@/lib/tts';
import { useAppStore } from '@/store/useAppStore';
import type { UnitDetail, VocabItem } from '@/types';

interface FlashcardQueueItem {
  key: string;
  vocab: VocabItem;
  isRetry: boolean;
}

const SWIPE_THRESHOLD = 65;

export function FlashcardsPage() {
  const { unitNumber: unitParam } = useParams<{ unitNumber: string }>();

  const settings = useAppStore((s) => s.settings);
  const wordMemory = useAppStore((s) => s.wordMemory);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const recordFlashcardResult = useAppStore((s) => s.recordFlashcardResult);
  const completeFlashcardSession = useAppStore((s) => s.completeFlashcardSession);
  const recordStudySession = useAppStore((s) => s.recordStudySession);

  const [unit, setUnit] = useState<UnitDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const [queue, setQueue] = useState<FlashcardQueueItem[]>([]);
  const [totalInitialCards, setTotalInitialCards] = useState(0);
  const [masteredInSession, setMasteredInSession] = useState(0);
  const [firstPassKnownCount, setFirstPassKnownCount] = useState(0);
  const [firstPassForgottenTerms, setFirstPassForgottenTerms] = useState<VocabItem[]>([]);
  const [isFlipped, setIsFlipped] = useState(false);
  const [reverseDirection, setReverseDirection] = useState(false);
  const [sessionDone, setSessionDone] = useState(false);

  // Swipe pointer state
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const pointerStartRef = useRef<{ x: number; y: number; id: number } | null>(null);
  const didSwipeRef = useRef(false);

  const seenFirstPassRef = useRef<Set<string>>(new Set());
  const sessionSavedRef = useRef(false);
  const answerSeqRef = useRef(0);
  const lastAutoSpokenKeyRef = useRef<string | null>(null);

  const ttsAvailable = useMemo(() => isTtsSupported(), []);

  const initDeck = useCallback((data: UnitDetail) => {
    const initialQueue = data.vocabulary.map((vocab) => ({
      key: `${vocab.id}-0`,
      vocab,
      isRetry: false,
    }));
    setQueue(initialQueue);
    setTotalInitialCards(initialQueue.length);
    setMasteredInSession(0);
    setFirstPassKnownCount(0);
    setFirstPassForgottenTerms([]);
    setIsFlipped(false);
    setSessionDone(false);
    setDragX(0);
    setIsDragging(false);
    seenFirstPassRef.current = new Set();
    sessionSavedRef.current = false;
    answerSeqRef.current = 0;
    lastAutoSpokenKeyRef.current = null;
  }, []);

  useEffect(() => {
    const parsed = Number(unitParam);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 66) {
      setUnit(null);
      setError('Không tìm thấy bài học hợp lệ.');
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchUnitDetail(parsed)
      .then((data) => {
        if (!cancelled) {
          setUnit(data);
          initDeck(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Không thể tải bộ thẻ.');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [unitParam, retryToken, initDeck]);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  const currentItem = queue[0] ?? null;
  const retryCount = useMemo(
    () => queue.filter((item) => item.isRetry).length,
    [queue]
  );

  // Auto-play audio when a new card appears (term side visible)
  useEffect(() => {
    if (!settings.autoPlayAudio || !ttsAvailable || !currentItem || sessionDone) return;
    if (reverseDirection && !isFlipped) return;
    if (lastAutoSpokenKeyRef.current === currentItem.key) return;

    lastAutoSpokenKeyRef.current = currentItem.key;
    speakText(currentItem.vocab.term, settings.ttsAccent, settings.ttsRate);
  }, [
    currentItem,
    isFlipped,
    reverseDirection,
    sessionDone,
    settings.autoPlayAudio,
    settings.ttsAccent,
    settings.ttsRate,
    ttsAvailable,
  ]);

  // Save completion stats once when deck finishes
  useEffect(() => {
    if (!sessionDone || !unit || totalInitialCards === 0 || sessionSavedRef.current) return;
    sessionSavedRef.current = true;
    void (async () => {
      await completeFlashcardSession(unit.unitNumber, firstPassKnownCount, totalInitialCards);
      await recordStudySession({
        unitNumber: unit.unitNumber,
        mode: 'flashcard',
        itemsCompleted: totalInitialCards,
        correctCount: firstPassKnownCount,
        totalCount: totalInitialCards,
      });
    })();
  }, [
    sessionDone,
    unit,
    totalInitialCards,
    firstPassKnownCount,
    completeFlashcardSession,
    recordStudySession,
  ]);

  const handleAnswer = useCallback(
    (remembered: boolean) => {
      if (!currentItem || sessionDone) return;
      stopSpeaking();
      const vocab = currentItem.vocab;
      const isFirstPass = !seenFirstPassRef.current.has(vocab.id);

      if (isFirstPass) {
        seenFirstPassRef.current.add(vocab.id);
        void recordFlashcardResult(vocab, remembered);
        if (remembered) {
          setFirstPassKnownCount((c) => c + 1);
        } else {
          setFirstPassForgottenTerms((prev) =>
            prev.some((v) => v.id === vocab.id) ? prev : [...prev, vocab]
          );
        }
      }

      answerSeqRef.current += 1;
      const nextKey = `${vocab.id}-r${answerSeqRef.current}`;

      setQueue((prev) => {
        const rest = prev.slice(1);
        if (remembered) {
          if (rest.length === 0) {
            setSessionDone(true);
          }
          return rest;
        }
        // Push forgotten card to end of active-recall queue
        return [...rest, { key: nextKey, vocab, isRetry: true }];
      });

      if (remembered) {
        setMasteredInSession((m) => m + 1);
      }

      setIsFlipped(false);
      setDragX(0);
      setIsDragging(false);
    },
    [currentItem, sessionDone, recordFlashcardResult]
  );

  const handleFlip = useCallback(() => {
    if (!currentItem || sessionDone) return;
    setIsFlipped((f) => !f);
  }, [currentItem, sessionDone]);

  const handleSpeakTerm = useCallback(
    (e?: React.MouseEvent) => {
      e?.stopPropagation();
      if (!currentItem || !ttsAvailable) return;
      speakText(currentItem.vocab.term, settings.ttsAccent, settings.ttsRate);
    },
    [currentItem, ttsAvailable, settings.ttsAccent, settings.ttsRate]
  );

  const handleSpeakContext = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!currentItem?.vocab.context || !ttsAvailable) return;
      speakText(currentItem.vocab.context, settings.ttsAccent, settings.ttsRate);
    },
    [currentItem, ttsAvailable, settings.ttsAccent, settings.ttsRate]
  );

  // Keyboard shortcuts
  useEffect(() => {
    if (!currentItem || sessionDone) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }

      if (e.key === ' ') {
        if (tag === 'button' || tag === 'a') return;
        e.preventDefault();
        handleFlip();
      } else if (e.key === 'Enter') {
        if (tag === 'button' || tag === 'a') return;
        e.preventDefault();
        handleFlip();
      } else if (e.key === 'ArrowLeft' || e.key === '1') {
        e.preventDefault();
        handleAnswer(false);
      } else if (e.key === 'ArrowRight' || e.key === '2') {
        e.preventDefault();
        handleAnswer(true);
      } else if (e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        handleSpeakTerm();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentItem, sessionDone, handleFlip, handleAnswer, handleSpeakTerm]);

  // Pointer swipe gesture handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-no-swipe="true"]')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    pointerStartRef.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    didSwipeRef.current = false;
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors on synthetic events
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.id !== e.pointerId) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    // Ignore predominantly vertical scroll gestures
    if (Math.abs(dy) > Math.abs(dx) * 1.4 && Math.abs(dx) < 20) {
      return;
    }
    setDragX(dx);
    if (Math.abs(dx) > 10) {
      didSwipeRef.current = true;
    }
  };

  const finishSwipe = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.id !== e.pointerId) return;
    const dx = e.clientX - start.x;
    pointerStartRef.current = null;
    setIsDragging(false);

    if (dx <= -SWIPE_THRESHOLD) {
      handleAnswer(false);
    } else if (dx >= SWIPE_THRESHOLD) {
      handleAnswer(true);
    } else {
      setDragX(0);
    }
  };

  const backHref = unit ? `/lessons/${unit.moduleId}` : '/lessons';
  const currentMem = currentItem ? wordMemory[currentItem.vocab.id] : undefined;
  const wasInForgottenVault = currentMem ? isWordInForgottenVault(currentMem) : false;

  const showAnswerSide = isFlipped;
  const showingTermFront = !reverseDirection && !showAnswerSide;
  const showingHintFront = reverseDirection && !showAnswerSide;
  const firstPassPct =
    totalInitialCards > 0 ? Math.round((firstPassKnownCount / totalInitialCards) * 100) : 0;

  return (
    <div
      className="min-h-dvh flex flex-col"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
      {/* Top Bar */}
      <header
        className="sticky top-0 z-20 h-14 px-2 sm:px-4 flex items-center gap-2 sm:gap-3 shrink-0"
        style={{
          backgroundColor: 'var(--dock-bg)',
          backdropFilter: 'blur(12px)',
          borderBottom: '1px solid var(--border-subtle)',
        }}
      >
        <Link
          to={backHref}
          onClick={() => stopSpeaking()}
          aria-label="Đóng Flashcard và quay lại lộ trình"
          className="w-11 h-11 min-w-[44px] min-h-[44px] shrink-0 flex items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)] transition-colors"
          style={{ color: 'var(--text-secondary)' }}
        >
          <X size={20} strokeWidth={1.5} />
        </Link>

        <div className="flex-1 min-w-0 flex items-center gap-2.5">
          <ProgressBar
            value={masteredInSession}
            max={Math.max(1, totalInitialCards)}
            height={5}
            label="Tiến độ phiên Flashcard"
          />
          <span
            className="shrink-0 text-xs font-semibold tabular-nums"
            style={{ color: 'var(--text-secondary)' }}
          >
            {masteredInSession}/{totalInitialCards}
          </span>
          {retryCount > 0 && !sessionDone && (
            <span
              className="hidden sm:inline-flex shrink-0 items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full border tabular-nums"
              style={{
                backgroundColor: 'var(--warn-bg)',
                borderColor: 'var(--warn-border)',
                color: 'var(--warn-text)',
              }}
            >
              <RotateCcw size={11} strokeWidth={1.75} />
              Ôn lại {retryCount}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              setReverseDirection((r) => !r);
              setIsFlipped(false);
            }}
            aria-label={
              reverseDirection
                ? 'Đổi chiều thẻ: Hiện tại đang xem Ngữ cảnh trước'
                : 'Đổi chiều thẻ: Hiện tại đang xem Từ tiếng Anh trước'
            }
            aria-pressed={reverseDirection}
            title={reverseDirection ? 'Ngữ cảnh → Từ vựng' : 'Từ vựng → Ngữ cảnh'}
            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-lg flex items-center justify-center border transition-colors hover:bg-[var(--bg-elevated)] cursor-pointer"
            style={{
              borderColor: reverseDirection ? 'var(--border-strong)' : 'var(--border-subtle)',
              backgroundColor: reverseDirection ? 'var(--bg-elevated)' : 'transparent',
              color: reverseDirection ? 'var(--text-primary)' : 'var(--text-secondary)',
            }}
          >
            <ArrowLeftRight size={17} strokeWidth={1.5} />
          </button>

          {ttsAvailable && (
            <button
              type="button"
              onClick={() => void updateSettings({ autoPlayAudio: !settings.autoPlayAudio })}
              aria-label={
                settings.autoPlayAudio
                  ? 'Tắt tự động phát âm'
                  : 'Bật tự động phát âm khi mở thẻ'
              }
              aria-pressed={settings.autoPlayAudio}
              title={settings.autoPlayAudio ? 'Tự động phát âm: Bật' : 'Tự động phát âm: Tắt'}
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-lg flex items-center justify-center border transition-colors hover:bg-[var(--bg-elevated)] cursor-pointer"
              style={{
                borderColor: settings.autoPlayAudio
                  ? 'var(--border-strong)'
                  : 'var(--border-subtle)',
                backgroundColor: settings.autoPlayAudio ? 'var(--bg-elevated)' : 'transparent',
                color: settings.autoPlayAudio ? 'var(--text-primary)' : 'var(--text-secondary)',
              }}
            >
              {settings.autoPlayAudio ? (
                <Volume2 size={17} strokeWidth={1.5} />
              ) : (
                <VolumeX size={17} strokeWidth={1.5} />
              )}
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col justify-center px-4 py-6">
        {loading && (
          <div className="max-w-[460px] w-full mx-auto min-h-[340px] rounded-2xl border p-8 flex flex-col items-center justify-center gap-4 animate-pulse"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
          >
            <div className="h-4 w-24 rounded" style={{ backgroundColor: 'var(--bg-elevated)' }} />
            <div className="h-8 w-48 rounded" style={{ backgroundColor: 'var(--bg-elevated)' }} />
          </div>
        )}

        {!loading && error && (
          <div className="max-w-[440px] mx-auto text-center space-y-4 py-12">
            <div
              className="w-12 h-12 mx-auto rounded-full flex items-center justify-center border"
              style={{
                backgroundColor: 'var(--error-bg)',
                borderColor: 'var(--error-border)',
                color: 'var(--error-text)',
              }}
            >
              <AlertCircle size={22} strokeWidth={1.5} />
            </div>
            <h1 className="text-lg font-semibold">Không thể tải Flashcard</h1>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              {error}
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setRetryToken((t) => t + 1)}
                className="min-h-[44px] px-4 rounded-lg border text-sm font-medium cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                Thử lại
              </button>
              <Link
                to="/lessons"
                className="min-h-[44px] px-4 rounded-lg text-sm font-medium inline-flex items-center"
                style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-fg)' }}
              >
                Về Bài học
              </Link>
            </div>
          </div>
        )}

        {!loading && unit && totalInitialCards === 0 && (
          <div className="max-w-[440px] mx-auto text-center space-y-4 py-12">
            <h1 className="text-lg font-semibold">Chưa có thẻ từ vựng trong Unit này</h1>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Bạn có thể chuyển sang làm bài tập Practice hoặc quay lại bài đọc.
            </p>
            <Link
              to={`/unit/${unit.unitNumber}/practice`}
              className="min-h-[48px] px-5 rounded-xl text-sm font-semibold inline-flex items-center gap-2"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-fg)' }}
            >
              <span>Chuyển sang Practice</span>
              <ArrowRight size={17} strokeWidth={1.75} />
            </Link>
          </div>
        )}

        {/* Active Flashcard Stage */}
        {!loading && unit && currentItem && !sessionDone && (
          <div className="max-w-[460px] w-full mx-auto space-y-4">
            {/* Mobile retry count indicator */}
            {retryCount > 0 && (
              <div className="flex sm:hidden justify-center">
                <span
                  className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full border tabular-nums"
                  style={{
                    backgroundColor: 'var(--warn-bg)',
                    borderColor: 'var(--warn-border)',
                    color: 'var(--warn-text)',
                  }}
                >
                  <RotateCcw size={12} strokeWidth={1.75} />
                  Ôn lại {retryCount} thẻ
                </span>
              </div>
            )}

            <div className="relative">
              {/* Swipe visual status indicator */}
              {Math.abs(dragX) > 24 && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-semibold shadow-sm"
                  style={
                    dragX < 0
                      ? {
                          backgroundColor: 'var(--error-bg)',
                          borderColor: 'var(--error-border)',
                          color: 'var(--error-text)',
                        }
                      : {
                          backgroundColor: 'var(--success-bg)',
                          borderColor: 'var(--success-border)',
                          color: 'var(--success-text)',
                        }
                  }
                >
                  {dragX < 0 ? (
                    <>
                      <X size={13} strokeWidth={2} />
                      <span>Quên</span>
                    </>
                  ) : (
                    <>
                      <Check size={13} strokeWidth={2} />
                      <span>Đã nhớ</span>
                    </>
                  )}
                </div>
              )}

              {/* Card Container */}
              <div
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={finishSwipe}
                onPointerCancel={finishSwipe}
                onClick={(e) => {
                  const target = e.target as HTMLElement | null;
                  if (target?.closest('[data-no-flip="true"]')) return;
                  if (didSwipeRef.current) {
                    didSwipeRef.current = false;
                    return;
                  }
                  handleFlip();
                }}
                className="relative w-full min-h-[320px] md:min-h-[360px] rounded-2xl border p-6 md:p-8 flex flex-col justify-between cursor-pointer select-none overflow-hidden"
                style={{
                  backgroundColor: showAnswerSide ? 'var(--bg-surface)' : 'var(--bg-canvas)',
                  borderColor:
                    dragX <= -SWIPE_THRESHOLD
                      ? 'var(--error-border)'
                      : dragX >= SWIPE_THRESHOLD
                        ? 'var(--success-border)'
                        : currentItem.isRetry
                          ? 'var(--warn-border)'
                          : 'var(--border-subtle)',
                  transform: `translateX(${dragX}px) rotate(${dragX * 0.025}deg)`,
                  transition: isDragging
                    ? 'none'
                    : 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1), border-color 150ms ease, background-color 150ms ease',
                  touchAction: 'pan-y',
                }}
              >
                {/* Card Top Meta Row */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span
                      className="text-xs font-medium px-2.5 py-1 rounded-full border truncate max-w-[230px]"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      Section {currentItem.vocab.section}
                      {currentItem.vocab.sectionTitle
                        ? ` · ${currentItem.vocab.sectionTitle}`
                        : ''}
                    </span>

                    {currentItem.isRetry && (
                      <span
                        className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full border"
                        style={{
                          backgroundColor: 'var(--warn-bg)',
                          borderColor: 'var(--warn-border)',
                          color: 'var(--warn-text)',
                        }}
                      >
                        <RotateCcw size={11} strokeWidth={1.75} />
                        Lặp lại
                      </span>
                    )}

                    {wasInForgottenVault && currentMem && (
                      <span
                        className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full border tabular-nums"
                        style={{
                          backgroundColor: 'var(--warn-bg)',
                          borderColor: 'var(--warn-border)',
                          color: 'var(--warn-text)',
                        }}
                      >
                        <AlertCircle size={11} strokeWidth={1.75} />
                        Box {currentMem.box}/3
                      </span>
                    )}
                  </div>

                  {ttsAvailable && !showingHintFront && (
                    <button
                      type="button"
                      data-no-swipe="true"
                      onClick={handleSpeakTerm}
                      aria-label={`Nghe phát âm ${currentItem.vocab.term}`}
                      className="shrink-0 w-12 h-12 min-w-[48px] min-h-[48px] -mt-1.5 -mr-1.5 rounded-xl border flex items-center justify-center hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                        backgroundColor: 'var(--bg-canvas)',
                      }}
                    >
                      <Volume2 size={20} strokeWidth={1.5} />
                    </button>
                  )}
                </div>

                {/* Card Center Content */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    const target = e.target as HTMLElement | null;
                    if (target?.closest('[data-no-flip="true"]')) return;
                    e.stopPropagation();
                    if (didSwipeRef.current) {
                      didSwipeRef.current = false;
                      return;
                    }
                    handleFlip();
                  }}
                  onKeyDown={(e) => {
                    const target = e.target as HTMLElement | null;
                    if (target?.closest('[data-no-flip="true"]')) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      e.stopPropagation();
                      handleFlip();
                    }
                  }}
                  aria-label={
                    showAnswerSide
                      ? 'Mặt sau thẻ. Nhấn để quay lại mặt trước'
                      : 'Mặt trước thẻ. Nhấn để lật xem đáp án và ngữ cảnh'
                  }
                  className="flex-1 my-5 flex flex-col justify-center w-full text-left cursor-pointer focus-visible:rounded-lg"
                >
                  {showingTermFront && (
                    <div className="text-center space-y-3 py-4">
                      <span
                        className="text-[28px] sm:text-[34px] font-bold leading-tight tracking-tight block break-words"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {currentItem.vocab.term}
                      </span>
                    </div>
                  )}

                  {showingHintFront && (
                    <div className="space-y-4 py-2">
                      {currentItem.vocab.definition && (
                        <div className="space-y-1">
                          <span
                            className="text-xs font-semibold uppercase tracking-wider block"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            Meaning (EN)
                          </span>
                          <span
                            className="text-lg font-medium leading-relaxed block"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {currentItem.vocab.definition}
                          </span>
                        </div>
                      )}
                      {currentItem.vocab.context && (
                        <div
                          className="rounded-xl border p-3.5 text-sm leading-relaxed"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          &ldquo;
                          {maskTermInQuote(currentItem.vocab.context, currentItem.vocab.term)}
                          &rdquo;
                        </div>
                      )}
                      {!currentItem.vocab.definition && !currentItem.vocab.context && (
                        <span
                          className="text-base text-center block"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          Chạm để xem thuật ngữ trong Section {currentItem.vocab.section}
                        </span>
                      )}
                    </div>
                  )}

                  {showAnswerSide && (
                    <div className="space-y-4">
                      <div className="pb-3" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <span
                          className="text-xl sm:text-2xl font-bold leading-tight block"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {currentItem.vocab.term}
                        </span>
                      </div>

                      {currentItem.vocab.definition && (
                        <div className="space-y-2">
                          <div className="space-y-1">
                            <span
                              className="text-xs font-semibold uppercase tracking-wider block"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              Meaning (EN)
                            </span>
                            <span
                              className="text-[15px] leading-relaxed block"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {currentItem.vocab.definition}
                            </span>
                          </div>

                          <TranslateReveal
                            viMeaning={currentItem.vocab.viMeaning}
                            resetKey={currentItem.key}
                          />
                        </div>
                      )}

                      {!currentItem.vocab.definition && currentItem.vocab.viMeaning && (
                        <TranslateReveal
                          viMeaning={currentItem.vocab.viMeaning}
                          resetKey={currentItem.key}
                        />
                      )}

                      {currentItem.vocab.context ? (
                        <div
                          className="rounded-xl border p-3.5 space-y-2"
                          style={{
                            backgroundColor: 'var(--bg-canvas)',
                            borderColor: 'var(--border-subtle)',
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className="text-xs font-semibold uppercase tracking-wider"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              Ví dụ trong sách
                            </span>
                            {ttsAvailable && (
                              <button
                                type="button"
                                data-no-swipe="true"
                                data-no-flip="true"
                                onClick={handleSpeakContext}
                                aria-label="Nghe đọc cả câu ví dụ"
                                className="min-h-[36px] px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium border hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
                                style={{
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--text-secondary)',
                                }}
                              >
                                <Volume2 size={14} strokeWidth={1.5} />
                                <span>Nghe câu</span>
                              </button>
                            )}
                          </div>
                          <span
                            className="text-sm leading-relaxed block"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            &ldquo;
                            {highlightTermInQuote(
                              currentItem.vocab.context,
                              currentItem.vocab.term
                            ).map((part, idx) =>
                              part.isMatch ? (
                                <strong key={idx} className="font-semibold underline decoration-dotted underline-offset-2">
                                  {part.text}
                                </strong>
                              ) : (
                                <React.Fragment key={idx}>{part.text}</React.Fragment>
                              )
                            )}
                            &rdquo;
                          </span>
                        </div>
                      ) : !currentItem.vocab.definition ? (
                        <p className="text-sm m-0" style={{ color: 'var(--text-secondary)' }}>
                          Thuật ngữ thuộc Section {currentItem.vocab.section}
                          {currentItem.vocab.sectionTitle
                            ? ` — ${currentItem.vocab.sectionTitle}`
                            : ''}
                          .
                        </p>
                      ) : null}
                    </div>
                  )}
                </div>

                {/* Card Bottom Hint */}
                <div
                  className="text-xs text-center flex items-center justify-center gap-2"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {showAnswerSide ? (
                    <span>Chạm lại để xem mặt trước · Vuốt trái Quên / phải Đã nhớ</span>
                  ) : (
                    <span>Chạm hoặc nhấn [Space] để lật thẻ</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Session Summary Screen */}
        {!loading && unit && sessionDone && (
          <div className="max-w-[460px] w-full mx-auto space-y-6 py-4">
            <div className="text-center space-y-3">
              <div
                className="w-14 h-14 mx-auto rounded-full flex items-center justify-center border"
                style={{
                  backgroundColor: 'var(--success-bg)',
                  borderColor: 'var(--success-border)',
                  color: 'var(--success-text)',
                }}
              >
                <Check size={28} strokeWidth={2} />
              </div>
              <h1 className="text-2xl font-semibold tracking-tight m-0">
                Hoàn thành Flashcard!
              </h1>
              <p className="text-sm m-0" style={{ color: 'var(--text-secondary)' }}>
                Unit {unit.unitNumber}: {unit.title}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div
                className="rounded-xl border p-4 space-y-1"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  Nhớ ngay lượt đầu
                </span>
                <div className="text-2xl font-bold tabular-nums">
                  {firstPassKnownCount}/{totalInitialCards}
                </div>
                <span className="text-xs font-medium tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                  {firstPassPct}%
                </span>
              </div>

              <div
                className="rounded-xl border p-4 space-y-1"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  Đã lưu vào Từ đã quên
                </span>
                <div className="text-2xl font-bold tabular-nums">
                  {firstPassForgottenTerms.length}
                </div>
                <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  từ cần ôn lại
                </span>
              </div>
            </div>

            {firstPassForgottenTerms.length > 0 && (
              <div
                className="rounded-xl border p-4 space-y-2.5"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  <AlertCircle size={13} strokeWidth={1.75} />
                  <span>Đã chuyển vào kho Từ đã quên</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {firstPassForgottenTerms.map((v) => (
                    <span
                      key={v.id}
                      className="text-xs font-medium px-2.5 py-1 rounded-full border"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      {v.term}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2.5 pt-2">
              <Link
                to={`/unit/${unit.unitNumber}/practice`}
                className="w-full min-h-[50px] px-5 rounded-xl text-[15px] font-semibold inline-flex items-center justify-center gap-2"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-fg)',
                }}
              >
                <span>Chuyển sang Practice</span>
                <ArrowRight size={18} strokeWidth={1.75} />
              </Link>

              <button
                type="button"
                onClick={() => initDeck(unit)}
                className="w-full min-h-[48px] px-5 rounded-xl border text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
                style={{
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <RotateCcw size={16} strokeWidth={1.5} />
                <span>Học lại bộ thẻ</span>
              </button>

              <Link
                to={`/lessons/${unit.moduleId}`}
                className="w-full min-h-[44px] px-4 rounded-xl text-sm font-medium inline-flex items-center justify-center hover:bg-[var(--bg-elevated)] transition-colors"
                style={{ color: 'var(--text-secondary)' }}
              >
                Về lộ trình chủ đề
              </Link>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Thumb-Zone 2-Button Assessment */}
      {!loading && unit && currentItem && !sessionDone && (
        <footer
          className="sticky bottom-0 z-20 px-4 pt-3 shrink-0"
          style={{
            backgroundColor: 'var(--dock-bg)',
            backdropFilter: 'blur(12px)',
            borderTop: '1px solid var(--border-subtle)',
            paddingBottom: 'calc(14px + env(safe-area-inset-bottom))',
          }}
        >
          <div className="grid grid-cols-2 gap-3 max-w-[460px] mx-auto w-full">
            <button
              type="button"
              onClick={() => handleAnswer(false)}
              className="min-h-[54px] px-4 rounded-xl border text-sm sm:text-[15px] font-semibold inline-flex items-center justify-center gap-2 hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <RotateCcw size={18} strokeWidth={1.75} />
              <span>Quên</span>
              <span
                className="hidden sm:inline text-[11px] font-normal font-mono-code"
                style={{ color: 'var(--text-muted)' }}
              >
                [←]
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleAnswer(true)}
              className="min-h-[54px] px-4 rounded-xl text-sm sm:text-[15px] font-semibold inline-flex items-center justify-center gap-2 transition-opacity hover:opacity-90 cursor-pointer"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-fg)',
              }}
            >
              <Check size={18} strokeWidth={2} />
              <span>Đã nhớ</span>
              <span className="hidden sm:inline text-[11px] font-normal font-mono-code opacity-70">
                [→]
              </span>
            </button>
          </div>
        </footer>
      )}
    </div>
  );
}
