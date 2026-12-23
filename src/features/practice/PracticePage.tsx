import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  Check,
  Keyboard,
  LayoutGrid,
  RotateCcw,
  Volume2,
  X,
} from 'lucide-react';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { TranslateReveal } from '@/components/ui/TranslateReveal';
import { fetchUnitDetail } from '@/lib/data-loader';
import { gradeTypedAnswer } from '@/lib/grading';
import { isWordInForgottenVault } from '@/lib/leitner';
import { isTtsSupported, speakText, stopSpeaking } from '@/lib/tts';
import { useAppStore } from '@/store/useAppStore';
import type { PracticeInputMode, PracticeQuestion, UnitDetail, VocabItem } from '@/types';
import {
  buildInitialPracticeQueue,
  checkChoiceAnswer,
  checkOrderingAnswer,
  checkPairMatchAnswer,
  checkTableFillAnswer,
  checkWordBankAnswer,
  collectSuggestedVocabFromWrongQuestions,
  getAcceptedAnswersForQuestion,
  splitPromptBlanks,
  type PracticeQueueItem,
} from './practiceHelpers';
import { normalizeAnswerText } from '@/lib/grading';

type FeedbackState =
  | { status: 'exact' | 'near' | 'wrong'; message: string; displayAnswer: string; skipped?: boolean }
  | null;

function renderFormattedInline(text: string): React.ReactNode {
  if (!text.includes('**')) return text;
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((chunk, i) => {
    if (chunk.startsWith('**') && chunk.endsWith('**') && chunk.length > 4) {
      return (
        <span
          key={i}
          className="underline decoration-2 underline-offset-4 font-semibold"
          style={{ textDecorationColor: 'var(--accent-primary)' }}
        >
          {chunk.slice(2, -2)}
        </span>
      );
    }
    return <React.Fragment key={i}>{chunk}</React.Fragment>;
  });
}

function renderHighlightedMarkers(text: string, numberLabel: string): React.ReactNode {
  if (!numberLabel) return renderFormattedInline(text);
  const escaped = numberLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(\\(${escaped}\\))`, 'g');
  const parts = text.split(re);
  if (parts.length <= 1) return renderFormattedInline(text);
  const target = `(${numberLabel})`;
  return parts.map((chunk, i) =>
    chunk === target ? (
      <mark
        key={i}
        data-active-marker="true"
        className="px-1.5 py-0.5 rounded font-semibold not-italic"
        style={{
          backgroundColor: 'var(--accent-primary)',
          color: 'var(--accent-fg)',
        }}
      >
        {chunk}
      </mark>
    ) : (
      <React.Fragment key={i}>{renderFormattedInline(chunk)}</React.Fragment>
    )
  );
}

function renderTextOrPipeTable(text: string): React.ReactNode {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const tableLines = lines.filter((l) => l.includes('|'));

  if (tableLines.length >= 2) {
    const parseRow = (row: string) => row.split('|').map((cell) => cell.trim());
    const firstTableIdx = lines.findIndex((l) => l.includes('|'));
    const introLines = lines.slice(0, firstTableIdx);
    const rows = tableLines.map(parseRow);
    const [header, ...body] = rows;

    return (
      <div className="space-y-3">
        {introLines.length > 0 && (
          <p className="m-0 whitespace-pre-line">{introLines.join('\n')}</p>
        )}
        <div
          tabIndex={0}
          role="region"
          aria-label="Bảng dữ liệu bài tập"
          className="overflow-x-auto max-w-full rounded-lg border"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <table
            className="w-full text-left text-xs sm:text-sm"
            style={{ borderCollapse: 'separate', borderSpacing: 0 }}
          >
            <thead className="sticky top-0 z-10">
              <tr style={{ backgroundColor: 'var(--bg-elevated)' }}>
                {header.map((col, ci) => (
                  <th
                    key={ci}
                    scope="col"
                    className="px-3 py-2 font-semibold border-b whitespace-nowrap"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {body.map((row, ri) => (
                <tr
                  key={ri}
                  style={{
                    backgroundColor: ri % 2 === 1 ? 'var(--bg-surface)' : 'var(--bg-canvas)',
                  }}
                >
                  {row.map((cell, ci) => (
                    <td
                      key={ci}
                      className="px-3 py-2 border-b align-top"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return <span className="whitespace-pre-line">{text}</span>;
}

export function PracticePage() {
  const { unitNumber: unitParam } = useParams<{ unitNumber: string }>();

  const settings = useAppStore((s) => s.settings);
  const wordMemory = useAppStore((s) => s.wordMemory);
  const flagWordForgotten = useAppStore((s) => s.flagWordForgotten);
  const markWordMasteredManual = useAppStore((s) => s.markWordMasteredManual);
  const completePracticeSession = useAppStore((s) => s.completePracticeSession);
  const recordStudySession = useAppStore((s) => s.recordStudySession);

  const [unit, setUnit] = useState<UnitDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const [queue, setQueue] = useState<PracticeQueueItem[]>([]);
  const [totalQuestions, setTotalQuestions] = useState(0);
  const [resolvedCount, setResolvedCount] = useState(0);
  const [firstPassCorrect, setFirstPassCorrect] = useState(0);
  const [wrongFirstPassQuestions, setWrongFirstPassQuestions] = useState<PracticeQuestion[]>([]);
  const [sessionDone, setSessionDone] = useState(false);

  const [inputMode, setInputMode] = useState<PracticeInputMode>(settings.defaultPracticeInput);

  // Per-question interaction state
  const [pickedIndices, setPickedIndices] = useState<number[]>([]);
  const [typedAnswer, setTypedAnswer] = useState('');
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [scratchpad, setScratchpad] = useState('');
  const [selfCheckRevealed, setSelfCheckRevealed] = useState(false);
  // Special format states
  const [tableSlotChips, setTableSlotChips] = useState<Array<number | null>>([]);
  const [tableTypedSlots, setTableTypedSlots] = useState<string[]>([]);
  const [activeTableSlot, setActiveTableSlot] = useState<number>(0);
  const [orderedPicked, setOrderedPicked] = useState<number[]>([]);
  const [activeLeftPair, setActiveLeftPair] = useState<number | null>(null);
  const [pairedMap, setPairedMap] = useState<Record<number, number>>({});
  const [feedback, setFeedback] = useState<FeedbackState>(null);

  const seenFirstPassRef = useRef<Set<string>>(new Set());
  const sessionSavedRef = useRef(false);
  const retrySeqRef = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const contextBoxRef = useRef<HTMLDivElement>(null);

  const ttsAvailable = useMemo(() => isTtsSupported(), []);

  const resetQuestionInputs = useCallback(() => {
    setPickedIndices([]);
    setTypedAnswer('');
    setSelectedChoice(null);
    setScratchpad('');
    setSelfCheckRevealed(false);
    setTableSlotChips([]);
    setTableTypedSlots([]);
    setActiveTableSlot(0);
    setOrderedPicked([]);
    setActiveLeftPair(null);
    setPairedMap({});
    setFeedback(null);
  }, []);

  const initSession = useCallback(
    (data: UnitDetail) => {
      const initial = buildInitialPracticeQueue(data);
      setQueue(initial);
      setTotalQuestions(initial.length);
      setResolvedCount(0);
      setFirstPassCorrect(0);
      setWrongFirstPassQuestions([]);
      setSessionDone(false);
      setInputMode(settings.defaultPracticeInput);
      seenFirstPassRef.current = new Set();
      sessionSavedRef.current = false;
      retrySeqRef.current = 0;
      resetQuestionInputs();
    },
    [resetQuestionInputs, settings.defaultPracticeInput]
  );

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
          initSession(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Không thể tải bài tập.');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [unitParam, retryToken, initSession]);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  const currentItem = queue[0] ?? null;
  const currentQuestion = currentItem?.question ?? null;
  const retryQueueCount = useMemo(
    () => queue.filter((item) => item.isRetry).length,
    [queue]
  );

  const canUseBank =
    (currentQuestion?.kind === 'word_bank' || currentQuestion?.kind === 'table_fill') &&
    currentQuestion.wordBankChips.length > 0;
  const effectiveMode: PracticeInputMode =
    (currentQuestion?.kind === 'word_bank' || currentQuestion?.kind === 'table_fill') && !canUseBank
      ? 'typing'
      : inputMode;

  // Initialize table_fill slots whenever question changes
  useEffect(() => {
    if (currentQuestion?.kind === 'table_fill') {
      const n = currentQuestion.expectedSlots.length;
      setTableSlotChips(Array.from({ length: n }, () => null));
      setTableTypedSlots(Array.from({ length: n }, () => ''));
      setActiveTableSlot(0);
    }
  }, [currentItem?.key, currentQuestion]);

  // Autofocus text input on desktop fine-pointer devices only
  useEffect(() => {
    if (
      !currentQuestion ||
      sessionDone ||
      feedback ||
      currentQuestion.kind !== 'word_bank' ||
      effectiveMode !== 'typing'
    ) {
      return;
    }
    const isDesktopPointer =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(pointer: fine)').matches;
    if (isDesktopPointer) {
      const id = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 40);
      return () => window.clearTimeout(id);
    }
  }, [currentItem?.key, currentQuestion, effectiveMode, feedback, sessionDone]);

  // Save completion stats once when session ends
  useEffect(() => {
    if (!sessionDone || !unit || totalQuestions === 0 || sessionSavedRef.current) return;
    sessionSavedRef.current = true;
    void (async () => {
      await completePracticeSession(unit.unitNumber, firstPassCorrect, totalQuestions);
      await recordStudySession({
        unitNumber: unit.unitNumber,
        mode: 'practice',
        itemsCompleted: totalQuestions,
        correctCount: firstPassCorrect,
        totalCount: totalQuestions,
      });
    })();
  }, [
    sessionDone,
    unit,
    totalQuestions,
    firstPassCorrect,
    completePracticeSession,
    recordStudySession,
  ]);

  const recordOutcome = useCallback(
    (q: PracticeQuestion, isCorrect: boolean) => {
      if (seenFirstPassRef.current.has(q.id)) return;
      seenFirstPassRef.current.add(q.id);
      if (isCorrect) {
        setFirstPassCorrect((c) => c + 1);
      } else {
        setWrongFirstPassQuestions((prev) =>
          prev.some((item) => item.id === q.id) ? prev : [...prev, q]
        );
      }
    },
    []
  );

  const handleCheck = useCallback(() => {
    if (!currentQuestion || feedback) return;

    if (currentQuestion.kind === 'word_bank') {
      if (effectiveMode === 'bank') {
        if (pickedIndices.length === 0) return;
        const selectedChips = pickedIndices.map((idx) => currentQuestion.wordBankChips[idx]);
        const isCorrect = checkWordBankAnswer(selectedChips, currentQuestion);
        recordOutcome(currentQuestion, isCorrect);
        setFeedback({
          status: isCorrect ? 'exact' : 'wrong',
          message: isCorrect ? 'Chính xác!' : 'Chưa đúng',
          displayAnswer: currentQuestion.displayAnswer,
        });
      } else {
        if (!typedAnswer.trim()) return;
        const accepted = getAcceptedAnswersForQuestion(currentQuestion);
        const graded = gradeTypedAnswer(typedAnswer, accepted, currentQuestion.displayAnswer);
        const isCorrect = graded.status === 'exact' || graded.status === 'near';
        recordOutcome(currentQuestion, isCorrect);
        setFeedback({
          status: graded.status,
          message:
            graded.status === 'exact'
              ? 'Chính xác!'
              : graded.status === 'near'
                ? 'Gần đúng!'
                : 'Chưa đúng',
          displayAnswer: currentQuestion.displayAnswer,
        });
      }
    } else if (currentQuestion.kind === 'choice') {
      if (!selectedChoice) return;
      const isCorrect = checkChoiceAnswer(selectedChoice, currentQuestion);
      recordOutcome(currentQuestion, isCorrect);
      setFeedback({
        status: isCorrect ? 'exact' : 'wrong',
        message: isCorrect ? 'Chính xác!' : 'Chưa đúng',
        displayAnswer: currentQuestion.displayAnswer,
      });
    } else if (currentQuestion.kind === 'table_fill') {
      const filled =
        effectiveMode === 'bank'
          ? tableSlotChips.map((ci) =>
              ci !== null && ci !== undefined ? currentQuestion.wordBankChips[ci] ?? '' : ''
            )
          : tableTypedSlots;
      if (filled.some((v) => !v.trim())) return;
      const isCorrect = checkTableFillAnswer(filled, currentQuestion);
      recordOutcome(currentQuestion, isCorrect);
      setFeedback({
        status: isCorrect ? 'exact' : 'wrong',
        message: isCorrect ? 'Hoàn thành bảng chính xác!' : 'Một số ô trong bảng chưa chính xác',
        displayAnswer: currentQuestion.displayAnswer,
      });
    } else if (currentQuestion.kind === 'ordering') {
      const total = currentQuestion.correctOrder?.length ?? 0;
      if (total === 0 || orderedPicked.length < total) return;
      const isCorrect = checkOrderingAnswer(orderedPicked, currentQuestion);
      recordOutcome(currentQuestion, isCorrect);
      setFeedback({
        status: isCorrect ? 'exact' : 'wrong',
        message: isCorrect ? 'Thứ tự chính xác!' : 'Thứ tự chưa đúng',
        displayAnswer: currentQuestion.displayAnswer,
      });
    } else if (currentQuestion.kind === 'pair_match') {
      const total = currentQuestion.matchPairs?.length ?? 0;
      if (total === 0 || Object.keys(pairedMap).length < total) return;
      const isCorrect = checkPairMatchAnswer(pairedMap, currentQuestion);
      recordOutcome(currentQuestion, isCorrect);
      setFeedback({
        status: isCorrect ? 'exact' : 'wrong',
        message: isCorrect ? 'Ghép cặp chính xác!' : 'Một số cặp ghép chưa đúng',
        displayAnswer: currentQuestion.displayAnswer,
      });
    }
  }, [
    currentQuestion,
    effectiveMode,
    feedback,
    orderedPicked,
    pairedMap,
    pickedIndices,
    recordOutcome,
    selectedChoice,
    tableSlotChips,
    tableTypedSlots,
    typedAnswer,
  ]);

  const handleSkip = useCallback(() => {
    if (!currentQuestion || feedback) return;
    recordOutcome(currentQuestion, false);
    setFeedback({
      status: 'wrong',
      message: 'Đã bỏ qua — ghi nhớ đáp án bên dưới',
      displayAnswer: currentQuestion.displayAnswer,
      skipped: true,
    });
  }, [currentQuestion, feedback, recordOutcome]);

  const handleAdvance = useCallback(() => {
    if (!currentQuestion || !feedback) return;
    stopSpeaking();
    const wasCorrect = feedback.status === 'exact' || feedback.status === 'near';

    retrySeqRef.current += 1;
    const nextKey = `${currentQuestion.id}-r${retrySeqRef.current}`;

    setQueue((prev) => {
      const rest = prev.slice(1);
      if (wasCorrect) {
        if (rest.length === 0) {
          setSessionDone(true);
        }
        return rest;
      }
      return [...rest, { key: nextKey, question: currentQuestion, isRetry: true }];
    });

    if (wasCorrect) {
      setResolvedCount((c) => c + 1);
    }

    resetQuestionInputs();
  }, [currentQuestion, feedback, resetQuestionInputs]);

  const handleSelfCheckGrade = useCallback(
    (mastered: boolean) => {
      if (!currentQuestion) return;
      stopSpeaking();
      recordOutcome(currentQuestion, mastered);

      retrySeqRef.current += 1;
      const nextKey = `${currentQuestion.id}-r${retrySeqRef.current}`;

      setQueue((prev) => {
        const rest = prev.slice(1);
        if (mastered) {
          if (rest.length === 0) {
            setSessionDone(true);
          }
          return rest;
        }
        return [...rest, { key: nextKey, question: currentQuestion, isRetry: true }];
      });

      if (mastered) {
        setResolvedCount((c) => c + 1);
      }

      resetQuestionInputs();
    },
    [currentQuestion, recordOutcome, resetQuestionInputs]
  );

  // Determine whether check button can be activated
  const hasAnswerInput = useMemo(() => {
    if (!currentQuestion) return false;
    if (currentQuestion.kind === 'word_bank') {
      if (effectiveMode === 'bank') {
        if (currentQuestion.expectedSlots.length > 0) {
          return pickedIndices.length >= currentQuestion.expectedSlots.length;
        }
        return pickedIndices.length > 0;
      }
      return typedAnswer.trim().length > 0;
    }
    if (currentQuestion.kind === 'choice') {
      return selectedChoice !== null;
    }
    if (currentQuestion.kind === 'table_fill') {
      const n = currentQuestion.expectedSlots.length;
      if (n === 0) return false;
      if (effectiveMode === 'bank') {
        return tableSlotChips.length === n && tableSlotChips.every((ci) => ci !== null);
      }
      return tableTypedSlots.length === n && tableTypedSlots.every((v) => v.trim().length > 0);
    }
    if (currentQuestion.kind === 'ordering') {
      const total = currentQuestion.correctOrder?.length ?? 0;
      return total > 0 && orderedPicked.length === total;
    }
    if (currentQuestion.kind === 'pair_match') {
      const total = currentQuestion.matchPairs?.length ?? 0;
      return total > 0 && Object.keys(pairedMap).length === total;
    }
    return false;
  }, [
    currentQuestion,
    effectiveMode,
    orderedPicked.length,
    pairedMap,
    pickedIndices.length,
    selectedChoice,
    tableSlotChips,
    tableTypedSlots,
    typedAnswer,
  ]);

  // Keyboard shortcuts for choice (1-9) and Enter (check / advance)
  useEffect(() => {
    if (!currentQuestion || sessionDone) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const inTextArea = tag === 'textarea';
      const inInput = tag === 'input';

      if (e.key === 'Enter') {
        if (inTextArea) return;
        if (feedback) {
          e.preventDefault();
          handleAdvance();
        } else if (currentQuestion.kind === 'choice' && hasAnswerInput) {
          if (tag === 'button') return;
          e.preventDefault();
          handleCheck();
        } else if (currentQuestion.kind === 'word_bank' && effectiveMode === 'bank' && hasAnswerInput) {
          if (tag === 'button') return;
          e.preventDefault();
          handleCheck();
        } else if (inInput && currentQuestion.kind === 'word_bank' && effectiveMode === 'typing' && hasAnswerInput) {
          e.preventDefault();
          handleCheck();
        }
        return;
      }

      if (
        currentQuestion.kind === 'choice' &&
        !feedback &&
        !inInput &&
        !inTextArea &&
        currentQuestion.choices &&
        /^[1-9]$/.test(e.key)
      ) {
        const idx = Number(e.key) - 1;
        const opt = currentQuestion.choices[idx];
        if (opt) {
          e.preventDefault();
          setSelectedChoice(opt.value);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    currentQuestion,
    effectiveMode,
    feedback,
    handleAdvance,
    handleCheck,
    hasAnswerInput,
    sessionDone,
  ]);

  const handleToggleChip = (chipIdx: number) => {
    if (feedback) return;
    setPickedIndices((prev) => {
      if (prev.includes(chipIdx)) {
        return prev.filter((i) => i !== chipIdx);
      }
      const maxSlots =
        currentQuestion && currentQuestion.expectedSlots.length > 0
          ? currentQuestion.expectedSlots.length
          : currentQuestion?.wordBankChips.length ?? 99;
      if (prev.length >= maxSlots) {
        return [...prev.slice(0, maxSlots - 1), chipIdx];
      }
      return [...prev, chipIdx];
    });
  };

  const handleToggleForgottenVocab = async (vocab: VocabItem) => {
    const mem = wordMemory[vocab.id];
    const inVault = mem ? isWordInForgottenVault(mem) : false;
    if (inVault) {
      await markWordMasteredManual(vocab.id);
    } else {
      await flagWordForgotten(vocab);
    }
  };

  const suggestedWrongVocab = useMemo(() => {
    if (!unit || wrongFirstPassQuestions.length === 0) return [];
    return collectSuggestedVocabFromWrongQuestions(wrongFirstPassQuestions, unit.vocabulary);
  }, [unit, wrongFirstPassQuestions]);

  const backHref = unit ? `/lessons/${unit.moduleId}` : '/lessons';
  const firstPassAccuracy =
    totalQuestions > 0 ? Math.round((firstPassCorrect / totalQuestions) * 100) : 0;

  const expectedSlotCount = currentQuestion?.expectedSlots.length ?? 0;
  const allowTrailingBlank = useMemo(() => {
    if (!currentQuestion) return false;
    if (currentQuestion.kind !== 'word_bank') return false;
    return !/\b(match|replace|underlined|referring|relate|cross out|extra word|extra unnecessary|tick|write the extra|correct form of words|classify|categorize)\b/i.test(
      currentQuestion.instruction
    );
  }, [currentQuestion]);

  const promptParts = useMemo(
    () =>
      currentQuestion
        ? splitPromptBlanks(currentQuestion.prompt, expectedSlotCount, allowTrailingBlank)
        : [],
    [currentQuestion, expectedSlotCount, allowTrailingBlank]
  );

  // Auto-scroll active marker inside contextPassage into view when question changes
  useEffect(() => {
    const box = contextBoxRef.current;
    if (!box) return;
    const marker = box.querySelector<HTMLElement>('[data-active-marker="true"]');
    if (marker) {
      const targetTop = Math.max(0, marker.offsetTop - box.clientHeight / 2 + marker.offsetHeight / 2);
      box.scrollTo({ top: targetTop, behavior: 'smooth' });
    } else {
      box.scrollTop = 0;
    }
  }, [currentItem?.key]);

  const blankCountInPrompt = useMemo(
    () => promptParts.filter((p) => p.type === 'blank').length,
    [promptParts]
  );

  const promptShowsAllSlots =
    effectiveMode === 'bank' &&
    blankCountInPrompt > 0 &&
    blankCountInPrompt === expectedSlotCount;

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
          aria-label="Đóng Practice và quay lại lộ trình"
          className="w-11 h-11 min-w-[44px] min-h-[44px] shrink-0 flex items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)] transition-colors"
          style={{ color: 'var(--text-secondary)' }}
        >
          <X size={20} strokeWidth={1.5} />
        </Link>

        <div className="flex-1 min-w-0 flex items-center gap-2.5">
          <ProgressBar
            value={resolvedCount}
            max={Math.max(1, totalQuestions)}
            height={5}
            label="Tiến độ phiên Practice"
          />
          <span
            className="shrink-0 text-xs font-semibold tabular-nums"
            style={{ color: 'var(--text-secondary)' }}
          >
            {resolvedCount}/{totalQuestions}
          </span>
        </div>

        {currentQuestion && !sessionDone && (
          <span
            className="hidden sm:inline-flex shrink-0 text-xs font-medium px-2.5 py-1 rounded-full border tabular-nums"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            Bài {currentQuestion.exerciseRef}
          </span>
        )}
      </header>

      {/* Scrollable Question Viewport */}
      <main className="flex-1 w-full overflow-y-auto">
        {loading && (
          <div className="max-w-[640px] mx-auto px-4 py-8 space-y-4 animate-pulse">
            <div className="h-4 w-48 rounded" style={{ backgroundColor: 'var(--bg-elevated)' }} />
            <div className="h-24 w-full rounded-xl" style={{ backgroundColor: 'var(--bg-elevated)' }} />
            <div className="h-12 w-full rounded-xl" style={{ backgroundColor: 'var(--bg-elevated)' }} />
          </div>
        )}

        {!loading && error && (
          <div className="max-w-[440px] mx-auto px-4 py-16 text-center space-y-4">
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
            <h1 className="text-lg font-semibold">Không thể tải bài tập</h1>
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

        {!loading && unit && totalQuestions === 0 && (
          <div className="max-w-[440px] mx-auto px-4 py-16 text-center space-y-4">
            <h1 className="text-lg font-semibold">Unit này chưa có câu hỏi Practice</h1>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Bạn có thể ôn qua bài đọc hoặc bộ Flashcard của Unit {unit.unitNumber}.
            </p>
            <div className="flex items-center justify-center gap-3">
              <Link
                to={`/unit/${unit.unitNumber}/flashcards`}
                className="min-h-[48px] px-5 rounded-xl text-sm font-semibold inline-flex items-center gap-2"
                style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-fg)' }}
              >
                <span>Mở Flashcard</span>
                <ArrowRight size={17} strokeWidth={1.75} />
              </Link>
            </div>
          </div>
        )}

        {/* Active Question */}
        {!loading && unit && currentItem && currentQuestion && !sessionDone && (
          <div className="max-w-[640px] mx-auto w-full px-4 py-5 space-y-5">
            {/* Meta & Input Mode Toggle Row */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="sm:hidden text-xs font-medium px-2.5 py-1 rounded-full border tabular-nums"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  Bài {currentQuestion.exerciseRef}
                </span>

                {currentItem.isRetry && (
                  <span
                    className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full border"
                    style={{
                      backgroundColor: 'var(--warn-bg)',
                      borderColor: 'var(--warn-border)',
                      color: 'var(--warn-text)',
                    }}
                  >
                    <RotateCcw size={12} strokeWidth={1.75} />
                    Làm lại câu sai
                  </span>
                )}

                {retryQueueCount > 0 && !currentItem.isRetry && (
                  <span
                    className="text-xs font-medium tabular-nums"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {retryQueueCount} câu chờ làm lại
                  </span>
                )}
              </div>

              {(currentQuestion.kind === 'word_bank' || currentQuestion.kind === 'table_fill') &&
                canUseBank && (
                <div
                  role="group"
                  aria-label="Chọn chế độ nhập đáp án"
                  className="inline-flex p-0.5 rounded-xl border"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <button
                    type="button"
                    disabled={feedback !== null}
                    onClick={() => {
                      setInputMode('bank');
                      setPickedIndices([]);
                    }}
                    aria-pressed={effectiveMode === 'bank'}
                    className="min-h-[44px] px-3 rounded-[10px] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                    style={{
                      backgroundColor:
                        effectiveMode === 'bank' ? 'var(--bg-canvas)' : 'transparent',
                      color:
                        effectiveMode === 'bank'
                          ? 'var(--text-primary)'
                          : 'var(--text-secondary)',
                      boxShadow:
                        effectiveMode === 'bank' ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                    }}
                  >
                    <LayoutGrid size={14} strokeWidth={1.5} />
                    <span>Chọn từ</span>
                  </button>
                  <button
                    type="button"
                    disabled={feedback !== null}
                    onClick={() => {
                      setInputMode('typing');
                      setTypedAnswer('');
                    }}
                    aria-pressed={effectiveMode === 'typing'}
                    className="min-h-[44px] px-3 rounded-[10px] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                    style={{
                      backgroundColor:
                        effectiveMode === 'typing' ? 'var(--bg-canvas)' : 'transparent',
                      color:
                        effectiveMode === 'typing'
                          ? 'var(--text-primary)'
                          : 'var(--text-secondary)',
                      boxShadow:
                        effectiveMode === 'typing' ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                    }}
                  >
                    <Keyboard size={14} strokeWidth={1.5} />
                    <span>Gõ tay</span>
                  </button>
                </div>
              )}
            </div>

            {/* Exercise Instruction */}
            <p className="text-sm leading-relaxed m-0" style={{ color: 'var(--text-secondary)' }}>
              {currentQuestion.instruction}
            </p>

            {/* Shared Context Passage */}
            {currentQuestion.contextPassage && (
              <div
                ref={contextBoxRef}
                className="relative rounded-xl border p-4 max-h-56 overflow-y-auto text-sm leading-relaxed"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                {currentQuestion.contextPassage.includes('|')
                  ? renderTextOrPipeTable(currentQuestion.contextPassage)
                  : (
                      <span className="whitespace-pre-line">
                        {renderHighlightedMarkers(
                          currentQuestion.contextPassage,
                          currentQuestion.numberLabel
                        )}
                      </span>
                    )}
              </div>
            )}

            {/* Main Question Prompt */}
            <div className="space-y-2">
              <div className="text-[17px] sm:text-[19px] font-medium leading-relaxed">
                <span
                  className="inline-block mr-2 text-xs font-semibold px-2 py-0.5 rounded-md align-middle tabular-nums border"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  Câu {currentQuestion.numberLabel}
                </span>

                {promptShowsAllSlots && currentQuestion.kind === 'word_bank' ? (
                  <span>
                    {promptParts.map((part, idx) => {
                      if (part.type === 'text') {
                        return (
                          <React.Fragment key={idx}>
                            {renderFormattedInline(part.value)}
                          </React.Fragment>
                        );
                      }
                      const bIdx = part.blankIndex ?? 0;
                      const pickedChipIdx = pickedIndices[bIdx];
                      const chipText =
                        pickedChipIdx !== undefined
                          ? currentQuestion.wordBankChips[pickedChipIdx]
                          : null;

                      if (chipText !== null) {
                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={feedback !== null}
                            onClick={() => handleToggleChip(pickedChipIdx)}
                            className="inline-flex items-center mx-1 my-0.5 px-2.5 py-0.5 rounded-lg border text-[15px] font-semibold cursor-pointer hover:opacity-85 transition-opacity align-baseline"
                            style={{
                              backgroundColor: 'var(--accent-primary)',
                              borderColor: 'var(--accent-primary)',
                              color: 'var(--accent-fg)',
                            }}
                          >
                            {chipText}
                          </button>
                        );
                      }

                      return (
                        <span
                          key={idx}
                          aria-label={`Ô trống ${bIdx + 1}`}
                          className="inline-flex items-center justify-center mx-1 my-0.5 min-w-[72px] h-7 px-2 rounded-lg border border-dashed text-xs font-medium align-middle tabular-nums"
                          style={{
                            borderColor: 'var(--border-strong)',
                            backgroundColor: 'var(--bg-surface)',
                            color: 'var(--text-muted)',
                          }}
                        >
                          {expectedSlotCount > 1 ? `${bIdx + 1}` : '…'}
                        </span>
                      );
                    })}
                  </span>
                ) : (
                  <span>
                    {currentQuestion.prompt.trim().toLowerCase() ===
                    `câu ${currentQuestion.numberLabel}`.toLowerCase()
                      ? `Hoàn thành vị trí (${currentQuestion.numberLabel}) dựa vào ngữ cảnh bài tập bên trên`
                      : renderHighlightedMarkers(
                          currentQuestion.prompt,
                          currentQuestion.numberLabel
                        )}
                  </span>
                )}
              </div>
            </div>

            {/* Interaction Area */}
            {/* (a) Word Bank Mode */}
            {currentQuestion.kind === 'word_bank' && effectiveMode === 'bank' && (
              <div className="space-y-4 pt-1">
                {/* Selected Answer Tray */}
                {!promptShowsAllSlots && (
                  <div className="space-y-1.5">
                    <p
                      className="text-xs font-medium m-0 tabular-nums"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {expectedSlotCount > 0
                        ? `Chọn ${expectedSlotCount} mảnh từ (${pickedIndices.length}/${expectedSlotCount})`
                        : `Đáp án đã chọn (${pickedIndices.length})`}
                    </p>
                    <div
                      className="min-h-[56px] rounded-xl border border-dashed p-2.5 flex flex-wrap items-center gap-2"
                      style={{
                        borderColor:
                          pickedIndices.length > 0
                            ? 'var(--border-strong)'
                            : 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-surface)',
                      }}
                    >
                      {pickedIndices.length === 0 ? (
                        <span className="text-sm px-1" style={{ color: 'var(--text-muted)' }}>
                          Chạm mảnh từ bên dưới để điền…
                        </span>
                      ) : (
                        pickedIndices.map((chipIdx, orderIdx) => (
                          <button
                            key={`${chipIdx}-${orderIdx}`}
                            type="button"
                            disabled={feedback !== null}
                            onClick={() => handleToggleChip(chipIdx)}
                            className="min-h-[44px] px-3.5 rounded-lg border text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer hover:opacity-85 transition-opacity"
                            style={{
                              backgroundColor: 'var(--accent-primary)',
                              borderColor: 'var(--accent-primary)',
                              color: 'var(--accent-fg)',
                            }}
                          >
                            {expectedSlotCount > 1 && (
                              <span className="text-[11px] opacity-70 tabular-nums">
                                {orderIdx + 1}.
                              </span>
                            )}
                            <span>{currentQuestion.wordBankChips[chipIdx]}</span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {/* Word Bank Pool */}
                <div className="flex flex-wrap gap-2">
                  {currentQuestion.wordBankChips.map((chip, idx) => {
                    const isPicked = pickedIndices.includes(idx);
                    return (
                      <button
                        key={`${chip}-${idx}`}
                        type="button"
                        disabled={isPicked || feedback !== null}
                        onClick={() => handleToggleChip(idx)}
                        className="min-h-[44px] px-3.5 rounded-lg border text-sm font-medium transition-colors cursor-pointer disabled:cursor-default"
                        style={{
                          backgroundColor: isPicked ? 'var(--bg-elevated)' : 'var(--bg-canvas)',
                          borderColor: 'var(--border-subtle)',
                          color: isPicked ? 'var(--text-muted)' : 'var(--text-primary)',
                          opacity: isPicked ? 0.45 : 1,
                        }}
                      >
                        {chip}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* (b) Typing Mode */}
            {currentQuestion.kind === 'word_bank' && effectiveMode === 'typing' && (
              <div className="space-y-2 pt-1">
                <label
                  htmlFor="practice-typing-input"
                  className="text-xs font-medium block"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {expectedSlotCount > 1
                    ? `Gõ các từ cách nhau bằng dấu phẩy (gồm ${expectedSlotCount} phần)`
                    : 'Nhập đáp án của bạn'}
                </label>
                <input
                  ref={inputRef}
                  id="practice-typing-input"
                  type="text"
                  value={typedAnswer}
                  disabled={feedback !== null}
                  onChange={(e) => setTypedAnswer(e.target.value)}
                  placeholder={
                    expectedSlotCount > 1 ? 'ví dụ: rewarding, stimulating' : 'Gõ từ hoặc cụm từ…'
                  }
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="w-full min-h-[50px] px-4 rounded-xl border text-base outline-none transition-colors disabled:opacity-70"
                  style={{
                    fontSize: '16px',
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
                <p className="text-xs m-0" style={{ color: 'var(--text-muted)' }}>
                  Nhấn <span className="font-mono-code">[Enter]</span> để kiểm tra. Chấp nhận lệch 1 ký tự chính tả (từ ≥ 5 ký tự).
                </p>
              </div>
            )}

            {/* (c) Multiple Choice Mode */}
            {currentQuestion.kind === 'choice' && currentQuestion.choices && (
              <div className="space-y-2.5 pt-1" role="radiogroup" aria-label="Chọn đáp án đúng">
                {currentQuestion.choices.map((opt, idx) => {
                  const isSelected = selectedChoice === opt.value;
                  return (
                    <button
                      key={`${opt.value}-${idx}`}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      disabled={feedback !== null}
                      onClick={() => setSelectedChoice(opt.value)}
                      className="w-full min-h-[48px] px-4 py-3 rounded-xl border text-left text-sm sm:text-[15px] font-medium flex items-center gap-3 transition-colors cursor-pointer disabled:cursor-default"
                      style={{
                        backgroundColor: isSelected ? 'var(--bg-elevated)' : 'var(--bg-canvas)',
                        borderColor: isSelected
                          ? 'var(--border-strong)'
                          : 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <span
                        className="shrink-0 w-7 h-7 rounded-md border flex items-center justify-center text-xs font-semibold tabular-nums"
                        style={{
                          backgroundColor: isSelected
                            ? 'var(--accent-primary)'
                            : 'var(--bg-surface)',
                          borderColor: isSelected
                            ? 'var(--accent-primary)'
                            : 'var(--border-subtle)',
                          color: isSelected ? 'var(--accent-fg)' : 'var(--text-secondary)',
                        }}
                      >
                        {idx + 1}
                      </span>
                      <span className="flex-1">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* (d) Interactive Table Fill Mode (table_fill) */}
            {currentQuestion.kind === 'table_fill' &&
              currentQuestion.tableHeaders &&
              currentQuestion.tableRows && (() => {
                let runningSlot = 0;
                const usedChipSet = new Set(
                  tableSlotChips.filter((ci): ci is number => ci !== null)
                );

                const handleTableChipPick = (chipIdx: number) => {
                  if (feedback) return;
                  const existingSlot = tableSlotChips.findIndex((ci) => ci === chipIdx);
                  if (existingSlot !== -1) {
                    const next = [...tableSlotChips];
                    next[existingSlot] = null;
                    setTableSlotChips(next);
                    setActiveTableSlot(existingSlot);
                    return;
                  }
                  const targetSlot =
                    tableSlotChips[activeTableSlot] === null
                      ? activeTableSlot
                      : tableSlotChips.findIndex((ci) => ci === null);
                  if (targetSlot === -1) return;
                  const next = [...tableSlotChips];
                  next[targetSlot] = chipIdx;
                  setTableSlotChips(next);
                  const nextEmpty = next.findIndex((ci, i) => i > targetSlot && ci === null);
                  const wrapEmpty = next.findIndex((ci) => ci === null);
                  if (nextEmpty !== -1) setActiveTableSlot(nextEmpty);
                  else if (wrapEmpty !== -1) setActiveTableSlot(wrapEmpty);
                };

                return (
                  <div className="space-y-4 pt-1">
                    <div
                      tabIndex={0}
                      role="region"
                      aria-label="Bảng điền từ vựng"
                      className="overflow-x-auto max-w-full rounded-xl border"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <table
                        className="w-full text-left text-xs sm:text-sm"
                        style={{ borderCollapse: 'separate', borderSpacing: 0 }}
                      >
                        <thead className="sticky top-0 z-10">
                          <tr style={{ backgroundColor: 'var(--bg-elevated)' }}>
                            {currentQuestion.tableHeaders.map((col, ci) => (
                              <th
                                key={ci}
                                scope="col"
                                className="px-3 py-2.5 font-semibold border-b whitespace-nowrap"
                                style={{
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--text-primary)',
                                }}
                              >
                                {col}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {currentQuestion.tableRows.map((row, ri) => (
                            <tr
                              key={ri}
                              style={{
                                backgroundColor:
                                  ri % 2 === 1 ? 'var(--bg-surface)' : 'var(--bg-canvas)',
                              }}
                            >
                              {row.map((cell, ci) => {
                                const hasBlank = /_{3,}/.test(cell);
                                if (!hasBlank) {
                                  return (
                                    <td
                                      key={ci}
                                      className="px-3 py-2.5 border-b align-middle"
                                      style={{
                                        borderColor: 'var(--border-subtle)',
                                        color: 'var(--text-primary)',
                                      }}
                                    >
                                      {cell}
                                    </td>
                                  );
                                }

                                const parts = cell.split(/(_{3,})/g);
                                return (
                                  <td
                                    key={ci}
                                    className="px-2.5 py-2 border-b align-middle"
                                    style={{ borderColor: 'var(--border-subtle)' }}
                                  >
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {parts.map((part, pi) => {
                                        if (!/^_{3,}$/.test(part)) {
                                          return part ? <span key={pi}>{part}</span> : null;
                                        }
                                        const sIdx = runningSlot++;
                                        const expected = currentQuestion.expectedSlots[sIdx] ?? '';
                                        const userVal =
                                          effectiveMode === 'bank'
                                            ? tableSlotChips[sIdx] !== null &&
                                              tableSlotChips[sIdx] !== undefined
                                              ? currentQuestion.wordBankChips[
                                                  tableSlotChips[sIdx]!
                                                ] ?? ''
                                              : ''
                                            : tableTypedSlots[sIdx] ?? '';
                                        const cellOk =
                                          feedback !== null &&
                                          expected
                                            .split(/\s*\/\s*/)
                                            .map((a) => normalizeAnswerText(a))
                                            .includes(normalizeAnswerText(userVal));

                                        if (effectiveMode === 'typing') {
                                          return (
                                            <input
                                              key={pi}
                                              type="text"
                                              aria-label={`Ô bảng ${sIdx + 1}`}
                                              value={tableTypedSlots[sIdx] ?? ''}
                                              disabled={feedback !== null}
                                              onChange={(e) => {
                                                const next = [...tableTypedSlots];
                                                next[sIdx] = e.target.value;
                                                setTableTypedSlots(next);
                                              }}
                                              placeholder={`(${sIdx + 1})`}
                                              className="min-w-[108px] max-w-[180px] min-h-[36px] px-2.5 rounded-lg border text-xs sm:text-sm font-medium outline-none"
                                              style={
                                                feedback
                                                  ? cellOk
                                                    ? {
                                                        backgroundColor: 'var(--success-bg)',
                                                        borderColor: 'var(--success-border)',
                                                        color: 'var(--success-text)',
                                                      }
                                                    : {
                                                        backgroundColor: 'var(--error-bg)',
                                                        borderColor: 'var(--error-border)',
                                                        color: 'var(--error-text)',
                                                      }
                                                  : {
                                                      backgroundColor: 'var(--bg-canvas)',
                                                      borderColor: 'var(--border-strong)',
                                                      color: 'var(--text-primary)',
                                                    }
                                              }
                                            />
                                          );
                                        }

                                        const isFocused =
                                          !feedback && activeTableSlot === sIdx;
                                        return (
                                          <button
                                            key={pi}
                                            type="button"
                                            disabled={feedback !== null}
                                            onClick={() => {
                                              if (tableSlotChips[sIdx] !== null) {
                                                const next = [...tableSlotChips];
                                                next[sIdx] = null;
                                                setTableSlotChips(next);
                                              }
                                              setActiveTableSlot(sIdx);
                                            }}
                                            className="min-w-[92px] min-h-[36px] px-2.5 py-1 rounded-lg border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
                                            style={
                                              feedback
                                                ? cellOk
                                                  ? {
                                                      backgroundColor: 'var(--success-bg)',
                                                      borderColor: 'var(--success-border)',
                                                      color: 'var(--success-text)',
                                                    }
                                                  : {
                                                      backgroundColor: 'var(--error-bg)',
                                                      borderColor: 'var(--error-border)',
                                                      color: 'var(--error-text)',
                                                    }
                                                : userVal
                                                  ? {
                                                      backgroundColor: 'var(--accent-primary)',
                                                      borderColor: 'var(--accent-primary)',
                                                      color: 'var(--accent-fg)',
                                                    }
                                                  : {
                                                      backgroundColor: isFocused
                                                        ? 'var(--bg-elevated)'
                                                        : 'var(--bg-canvas)',
                                                      borderColor: isFocused
                                                        ? 'var(--accent-primary)'
                                                        : 'var(--border-strong)',
                                                      borderStyle: 'dashed',
                                                      color: 'var(--text-muted)',
                                                    }
                                            }
                                          >
                                            <span>{userVal || `Ô ${sIdx + 1}`}</span>
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {effectiveMode === 'bank' && (
                      <div className="flex flex-wrap gap-2">
                        {currentQuestion.wordBankChips.map((chip, idx) => {
                          const isPicked = usedChipSet.has(idx);
                          return (
                            <button
                              key={`${chip}-${idx}`}
                              type="button"
                              disabled={feedback !== null}
                              onClick={() => handleTableChipPick(idx)}
                              className="min-h-[42px] px-3.5 rounded-lg border text-sm font-medium transition-colors cursor-pointer"
                              style={{
                                backgroundColor: isPicked
                                  ? 'var(--bg-elevated)'
                                  : 'var(--bg-canvas)',
                                borderColor: 'var(--border-subtle)',
                                color: isPicked ? 'var(--text-muted)' : 'var(--text-primary)',
                                opacity: isPicked ? 0.45 : 1,
                              }}
                            >
                              {chip}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

            {/* (e) Interactive Ordering Mode (ordering) */}
            {currentQuestion.kind === 'ordering' &&
              currentQuestion.orderingItems &&
              currentQuestion.correctOrder && (
                <div className="space-y-4 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                      Chạm từng câu bên dưới theo đúng thứ tự ({orderedPicked.length}/
                      {currentQuestion.correctOrder.length})
                    </span>
                    {orderedPicked.length > 0 && !feedback && (
                      <button
                        type="button"
                        onClick={() => setOrderedPicked([])}
                        className="text-xs font-medium px-2.5 py-1 rounded-md border cursor-pointer"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        Xếp lại
                      </button>
                    )}
                  </div>

                  {/* Assembled Sequence */}
                  {orderedPicked.length > 0 && (
                    <ol
                      className="m-0 p-3 rounded-xl border space-y-2 list-none"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      {orderedPicked.map((itemIdx, pos) => {
                        const text = currentQuestion.orderingItems?.[itemIdx] ?? '';
                        const expected = currentQuestion.correctOrder?.[pos] ?? '';
                        const posOk =
                          feedback !== null &&
                          normalizeAnswerText(text) === normalizeAnswerText(expected);
                        return (
                          <li key={`${itemIdx}-${pos}`}>
                            <button
                              type="button"
                              disabled={feedback !== null}
                              onClick={() =>
                                setOrderedPicked((prev) => prev.filter((_, i) => i !== pos))
                              }
                              className="w-full px-3 py-2.5 rounded-lg border text-left text-sm flex items-start gap-2.5 cursor-pointer transition-opacity hover:opacity-90"
                              style={
                                feedback
                                  ? posOk
                                    ? {
                                        backgroundColor: 'var(--success-bg)',
                                        borderColor: 'var(--success-border)',
                                        color: 'var(--success-text)',
                                      }
                                    : {
                                        backgroundColor: 'var(--error-bg)',
                                        borderColor: 'var(--error-border)',
                                        color: 'var(--error-text)',
                                      }
                                  : {
                                      backgroundColor: 'var(--bg-canvas)',
                                      borderColor: 'var(--border-strong)',
                                      color: 'var(--text-primary)',
                                    }
                              }
                            >
                              <span
                                className="shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold tabular-nums mt-0.5"
                                style={{
                                  backgroundColor: 'var(--accent-primary)',
                                  color: 'var(--accent-fg)',
                                }}
                              >
                                {pos + 1}
                              </span>
                              <span className="flex-1 leading-relaxed">{text}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ol>
                  )}

                  {/* Remaining Candidate Cards */}
                  <div className="space-y-2">
                    {currentQuestion.orderingItems.map((itemText, idx) => {
                      const pickedOrder = orderedPicked.indexOf(idx);
                      if (pickedOrder !== -1) return null;
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={feedback !== null}
                          onClick={() => setOrderedPicked((prev) => [...prev, idx])}
                          className="w-full px-3.5 py-3 rounded-xl border text-left text-sm leading-relaxed transition-colors hover:bg-[var(--bg-elevated)] cursor-pointer"
                          style={{
                            backgroundColor: 'var(--bg-canvas)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          {itemText}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

            {/* (f) Interactive Two-Column Pair Match Mode (pair_match) */}
            {currentQuestion.kind === 'pair_match' &&
              currentQuestion.matchPairs &&
              currentQuestion.shuffledRights && (() => {
                const rightToLeft = new Map<number, number>();
                for (const [lStr, rIdx] of Object.entries(pairedMap)) {
                  rightToLeft.set(rIdx, Number(lStr));
                }

                const handleLeftTap = (lIdx: number) => {
                  if (feedback) return;
                  if (pairedMap[lIdx] !== undefined) {
                    const next = { ...pairedMap };
                    delete next[lIdx];
                    setPairedMap(next);
                    setActiveLeftPair(lIdx);
                    return;
                  }
                  setActiveLeftPair((prev) => (prev === lIdx ? null : lIdx));
                };

                const handleRightTap = (rIdx: number) => {
                  if (feedback) return;
                  const existingLeft = rightToLeft.get(rIdx);
                  if (existingLeft !== undefined) {
                    const next = { ...pairedMap };
                    delete next[existingLeft];
                    if (activeLeftPair !== null && activeLeftPair !== existingLeft) {
                      next[activeLeftPair] = rIdx;
                      setActiveLeftPair(null);
                    }
                    setPairedMap(next);
                    return;
                  }
                  if (activeLeftPair === null) {
                    // Auto-pick first unpaired left slot for faster 1-tap flow
                    const firstUnpaired = currentQuestion.matchPairs!.findIndex(
                      (_, idx) => pairedMap[idx] === undefined
                    );
                    if (firstUnpaired !== -1) {
                      setPairedMap((prev) => ({ ...prev, [firstUnpaired]: rIdx }));
                    }
                    return;
                  }
                  setPairedMap((prev) => ({ ...prev, [activeLeftPair]: rIdx }));
                  setActiveLeftPair(null);
                };

                return (
                  <div className="space-y-3 pt-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                        Chạm cột trái rồi chạm cột phải để ghép cụm từ (
                        {Object.keys(pairedMap).length}/{currentQuestion.matchPairs.length})
                      </span>
                      {Object.keys(pairedMap).length > 0 && !feedback && (
                        <button
                          type="button"
                          onClick={() => {
                            setPairedMap({});
                            setActiveLeftPair(null);
                          }}
                          className="text-xs font-medium px-2.5 py-1 rounded-md border cursor-pointer"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          Ghép lại
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-2">
                        {currentQuestion.matchPairs.map((pair, lIdx) => {
                          const rIdx = pairedMap[lIdx];
                          const isPaired = rIdx !== undefined;
                          const isSelected = activeLeftPair === lIdx;
                          const pairOk =
                            feedback !== null &&
                            isPaired &&
                            normalizeAnswerText(currentQuestion.shuffledRights?.[rIdx] ?? '') ===
                              normalizeAnswerText(pair.right);
                          return (
                            <button
                              key={`L-${lIdx}`}
                              type="button"
                              disabled={feedback !== null}
                              onClick={() => handleLeftTap(lIdx)}
                              className="w-full min-h-[46px] px-3 py-2 rounded-xl border text-left text-xs sm:text-sm font-medium flex items-center justify-between gap-2 cursor-pointer transition-colors"
                              style={
                                feedback
                                  ? pairOk
                                    ? {
                                        backgroundColor: 'var(--success-bg)',
                                        borderColor: 'var(--success-border)',
                                        color: 'var(--success-text)',
                                      }
                                    : {
                                        backgroundColor: 'var(--error-bg)',
                                        borderColor: 'var(--error-border)',
                                        color: 'var(--error-text)',
                                      }
                                  : isSelected
                                    ? {
                                        backgroundColor: 'var(--accent-primary)',
                                        borderColor: 'var(--accent-primary)',
                                        color: 'var(--accent-fg)',
                                      }
                                    : isPaired
                                      ? {
                                          backgroundColor: 'var(--bg-elevated)',
                                          borderColor: 'var(--border-strong)',
                                          color: 'var(--text-primary)',
                                        }
                                      : {
                                          backgroundColor: 'var(--bg-canvas)',
                                          borderColor: 'var(--border-subtle)',
                                          color: 'var(--text-primary)',
                                        }
                              }
                            >
                              <span className="flex-1">{pair.left}</span>
                              {isPaired && (
                                <span
                                  className="shrink-0 w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center tabular-nums"
                                  style={{
                                    backgroundColor: 'var(--accent-primary)',
                                    color: 'var(--accent-fg)',
                                  }}
                                >
                                  {lIdx + 1}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      <div className="space-y-2">
                        {currentQuestion.shuffledRights.map((rightText, rIdx) => {
                          const lIdx = rightToLeft.get(rIdx);
                          const isPaired = lIdx !== undefined;
                          const pairOk =
                            feedback !== null &&
                            isPaired &&
                            normalizeAnswerText(rightText) ===
                              normalizeAnswerText(
                                currentQuestion.matchPairs?.[lIdx]?.right ?? ''
                              );
                          return (
                            <button
                              key={`R-${rIdx}`}
                              type="button"
                              disabled={feedback !== null}
                              onClick={() => handleRightTap(rIdx)}
                              className="w-full min-h-[46px] px-3 py-2 rounded-xl border text-left text-xs sm:text-sm font-medium flex items-center justify-between gap-2 cursor-pointer transition-colors"
                              style={
                                feedback
                                  ? pairOk
                                    ? {
                                        backgroundColor: 'var(--success-bg)',
                                        borderColor: 'var(--success-border)',
                                        color: 'var(--success-text)',
                                      }
                                    : {
                                        backgroundColor: 'var(--error-bg)',
                                        borderColor: 'var(--error-border)',
                                        color: 'var(--error-text)',
                                      }
                                  : isPaired
                                    ? {
                                        backgroundColor: 'var(--bg-elevated)',
                                        borderColor: 'var(--border-strong)',
                                        color: 'var(--text-primary)',
                                      }
                                    : {
                                        backgroundColor: 'var(--bg-canvas)',
                                        borderColor: 'var(--border-subtle)',
                                        color: 'var(--text-primary)',
                                      }
                              }
                            >
                              <span className="flex-1">{rightText}</span>
                              {isPaired && (
                                <span
                                  className="shrink-0 w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center tabular-nums"
                                  style={{
                                    backgroundColor: 'var(--accent-primary)',
                                    color: 'var(--accent-fg)',
                                  }}
                                >
                                  {lIdx + 1}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })()}

            {/* (g) Self-Check Mode */}
            {currentQuestion.kind === 'self_check' && (
              <div className="space-y-4 pt-1">
                <div className="space-y-1.5">
                  <label
                    htmlFor="practice-self-check-textarea"
                    className="text-xs font-medium block"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Nháp câu trả lời (tùy chọn)
                  </label>
                  <textarea
                    id="practice-self-check-textarea"
                    value={scratchpad}
                    onChange={(e) => setScratchpad(e.target.value)}
                    placeholder="Gõ nháp câu trả lời của bạn (tùy chọn)..."
                    rows={3}
                    className="w-full min-h-[96px] p-3.5 rounded-xl border text-base outline-none resize-y"
                    style={{
                      fontSize: '16px',
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>

                {!selfCheckRevealed ? (
                  <button
                    type="button"
                    onClick={() => setSelfCheckRevealed(true)}
                    className="w-full min-h-[48px] px-5 rounded-xl text-sm font-semibold cursor-pointer transition-opacity hover:opacity-90"
                    style={{
                      backgroundColor: 'var(--accent-primary)',
                      color: 'var(--accent-fg)',
                    }}
                  >
                    Đối chiếu Đáp án mẫu
                  </button>
                ) : (
                  <div className="space-y-4">
                    <div
                      className="rounded-xl border p-4 space-y-2"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-xs font-semibold uppercase tracking-wider"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          Đáp án mẫu trong sách
                        </span>
                        {ttsAvailable && (
                          <button
                            type="button"
                            onClick={() =>
                              speakText(
                                currentQuestion.displayAnswer,
                                settings.ttsAccent,
                                settings.ttsRate
                              )
                            }
                            aria-label="Nghe phát âm đáp án mẫu"
                            className="min-w-[44px] min-h-[44px] -my-2 -mr-2 rounded-lg flex items-center justify-center hover:bg-[var(--bg-elevated)] cursor-pointer"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            <Volume2 size={17} strokeWidth={1.5} />
                          </button>
                        )}
                      </div>
                      <div className="text-[15px] font-medium leading-relaxed">
                        {renderTextOrPipeTable(currentQuestion.displayAnswer)}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleSelfCheckGrade(false)}
                        className="min-h-[50px] px-4 rounded-xl border text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[var(--bg-elevated)] cursor-pointer"
                        style={{
                          borderColor: 'var(--error-border)',
                          backgroundColor: 'var(--error-bg)',
                          color: 'var(--error-text)',
                        }}
                      >
                        <X size={17} strokeWidth={2} />
                        <span>Chưa đúng (Làm lại cuối bài)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSelfCheckGrade(true)}
                        className="min-h-[50px] px-4 rounded-xl border text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 cursor-pointer"
                        style={{
                          borderColor: 'var(--success-border)',
                          backgroundColor: 'var(--success-bg)',
                          color: 'var(--success-text)',
                        }}
                      >
                        <Check size={17} strokeWidth={2} />
                        <span>Đã nắm vững</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Session Summary Screen */}
        {!loading && unit && sessionDone && (
          <div className="max-w-[560px] mx-auto w-full px-4 py-8 space-y-6">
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
                Hoàn thành Practice!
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
                  Độ chính xác lượt đầu
                </span>
                <div className="text-3xl font-bold tabular-nums">{firstPassAccuracy}%</div>
              </div>

              <div
                className="rounded-xl border p-4 space-y-1"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  Đúng ngay lần đầu
                </span>
                <div className="text-3xl font-bold tabular-nums">
                  {firstPassCorrect}/{totalQuestions}
                </div>
              </div>
            </div>

            {suggestedWrongVocab.length > 0 && (
              <div
                className="rounded-xl border overflow-hidden"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div
                  className="px-4 py-3 flex items-center gap-2"
                  style={{ borderBottom: '1px solid var(--border-subtle)' }}
                >
                  <AlertCircle size={15} strokeWidth={1.75} style={{ color: 'var(--warn-text)' }} />
                  <h2 className="text-sm font-semibold m-0">
                    Từ vựng nên ôn lại từ các câu sai
                  </h2>
                </div>

                <ul className="divide-y m-0 p-0 list-none" style={{ backgroundColor: 'var(--bg-canvas)' }}>
                  {suggestedWrongVocab.map((v) => {
                    const mem = wordMemory[v.id];
                    const inVault = mem ? isWordInForgottenVault(mem) : false;

                    return (
                      <li
                        key={v.id}
                        className="px-4 py-3 space-y-2"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold">{v.term}</div>
                            {v.definition && (
                              <p
                                className="text-xs sm:text-[13px] leading-relaxed m-0 mt-0.5"
                                style={{ color: 'var(--text-secondary)' }}
                              >
                                {v.definition}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleToggleForgottenVocab(v)}
                            aria-pressed={inVault}
                            className="min-h-[44px] px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                            style={
                              inVault
                                ? {
                                    backgroundColor: 'var(--success-bg)',
                                    borderColor: 'var(--success-border)',
                                    color: 'var(--success-text)',
                                  }
                                : {
                                    backgroundColor: 'var(--bg-canvas)',
                                    borderColor: 'var(--border-subtle)',
                                    color: 'var(--text-primary)',
                                  }
                            }
                          >
                            {inVault ? (
                              <>
                                <BookmarkCheck size={14} strokeWidth={1.75} />
                                <span>Đã lưu</span>
                              </>
                            ) : (
                              <>
                                <BookmarkPlus size={14} strokeWidth={1.5} />
                                <span>Lưu ôn</span>
                              </>
                            )}
                          </button>
                        </div>

                        <TranslateReveal viMeaning={v.viMeaning} resetKey={v.id} compact />
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <div className="space-y-2.5 pt-2">
              {unit.unitNumber < 66 && (
                <Link
                  to={`/unit/${unit.unitNumber + 1}/learn`}
                  className="w-full min-h-[50px] px-5 rounded-xl text-[15px] font-semibold inline-flex items-center justify-center gap-2"
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--accent-fg)',
                  }}
                >
                  <span>Sang bài tiếp theo (Unit {unit.unitNumber + 1})</span>
                  <ArrowRight size={18} strokeWidth={1.75} />
                </Link>
              )}

              <Link
                to={`/lessons/${unit.moduleId}`}
                className="w-full min-h-[48px] px-5 rounded-xl border text-sm font-semibold inline-flex items-center justify-center hover:bg-[var(--bg-elevated)] transition-colors"
                style={{
                  borderColor: unit.unitNumber < 66 ? 'var(--border-subtle)' : 'var(--accent-primary)',
                  backgroundColor: unit.unitNumber < 66 ? 'var(--bg-canvas)' : 'var(--accent-primary)',
                  color: unit.unitNumber < 66 ? 'var(--text-primary)' : 'var(--accent-fg)',
                }}
              >
                Về lộ trình chủ đề
              </Link>

              <button
                type="button"
                onClick={() => initSession(unit)}
                className="w-full min-h-[44px] px-4 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
              >
                <RotateCcw size={15} strokeWidth={1.5} />
                <span>Luyện lại Practice</span>
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Action Bar / Instant Feedback Banner */}
      {!loading && unit && currentQuestion && !sessionDone && currentQuestion.kind !== 'self_check' && (
        <footer
          className="sticky bottom-0 z-20 shrink-0 px-4 pt-3 transition-colors"
          style={
            feedback
              ? {
                  backgroundColor:
                    feedback.status === 'exact'
                      ? 'var(--success-bg)'
                      : feedback.status === 'near'
                        ? 'var(--warn-bg)'
                        : 'var(--error-bg)',
                  borderTop: `1px solid ${
                    feedback.status === 'exact'
                      ? 'var(--success-border)'
                      : feedback.status === 'near'
                        ? 'var(--warn-border)'
                        : 'var(--error-border)'
                  }`,
                  paddingBottom: 'calc(14px + env(safe-area-inset-bottom))',
                }
              : {
                  backgroundColor: 'var(--dock-bg)',
                  backdropFilter: 'blur(12px)',
                  borderTop: '1px solid var(--border-subtle)',
                  paddingBottom: 'calc(14px + env(safe-area-inset-bottom))',
                }
          }
        >
          {!feedback ? (
            <div className="max-w-[640px] mx-auto flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3">
              <button
                type="button"
                onClick={handleSkip}
                className="min-h-[44px] px-4 rounded-xl text-sm font-medium hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
              >
                Bỏ qua / Xem đáp án
              </button>

              <button
                type="button"
                onClick={handleCheck}
                disabled={!hasAnswerInput}
                className="min-h-[50px] sm:min-w-[180px] px-6 rounded-xl text-[15px] font-semibold transition-opacity disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-fg)',
                }}
              >
                Kiểm tra
              </button>
            </div>
          ) : (
            <div
              role="status"
              aria-live="polite"
              className="max-w-[640px] mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <span
                  className="shrink-0 w-8 h-8 rounded-full flex items-center justify-center border mt-0.5"
                  style={
                    feedback.status === 'exact'
                      ? {
                          backgroundColor: 'var(--bg-canvas)',
                          borderColor: 'var(--success-border)',
                          color: 'var(--success-text)',
                        }
                      : feedback.status === 'near'
                        ? {
                            backgroundColor: 'var(--bg-canvas)',
                            borderColor: 'var(--warn-border)',
                            color: 'var(--warn-text)',
                          }
                        : {
                            backgroundColor: 'var(--bg-canvas)',
                            borderColor: 'var(--error-border)',
                            color: 'var(--error-text)',
                          }
                  }
                >
                  {feedback.status === 'exact' ? (
                    <Check size={17} strokeWidth={2.2} />
                  ) : feedback.status === 'near' ? (
                    <AlertCircle size={17} strokeWidth={2} />
                  ) : (
                    <X size={17} strokeWidth={2.2} />
                  )}
                </span>

                <div className="min-w-0 flex-1 space-y-0.5">
                  <div
                    className="text-sm font-semibold leading-snug"
                    style={{
                      color:
                        feedback.status === 'exact'
                          ? 'var(--success-text)'
                          : feedback.status === 'near'
                            ? 'var(--warn-text)'
                            : 'var(--error-text)',
                    }}
                  >
                    {feedback.message}
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap text-sm">
                    <span
                      style={{
                        color:
                          feedback.status === 'exact'
                            ? 'var(--success-text)'
                            : feedback.status === 'near'
                              ? 'var(--warn-text)'
                              : 'var(--error-text)',
                      }}
                    >
                      {feedback.status === 'wrong'
                        ? 'Đáp án chuẩn: '
                        : feedback.status === 'near'
                          ? 'Chính tả chuẩn trong sách: '
                          : ''}
                      <strong className="font-semibold">{feedback.displayAnswer}</strong>
                    </span>
                    {ttsAvailable && (
                      <button
                        type="button"
                        onClick={() =>
                          speakText(
                            feedback.displayAnswer,
                            settings.ttsAccent,
                            settings.ttsRate
                          )
                        }
                        aria-label={`Nghe phát âm đáp án ${feedback.displayAnswer}`}
                        className="w-11 h-11 min-w-[44px] min-h-[44px] -my-2 rounded-lg flex items-center justify-center hover:opacity-75 cursor-pointer"
                        style={{
                          color:
                            feedback.status === 'exact'
                              ? 'var(--success-text)'
                              : feedback.status === 'near'
                                ? 'var(--warn-text)'
                                : 'var(--error-text)',
                        }}
                      >
                        <Volume2 size={17} strokeWidth={1.75} />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleAdvance}
                className="shrink-0 min-h-[50px] sm:min-w-[168px] px-5 rounded-xl text-[15px] font-semibold cursor-pointer transition-opacity hover:opacity-90"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-fg)',
                }}
              >
                {feedback.status === 'wrong' ? 'Đã hiểu, tiếp tục' : 'Tiếp tục'}
              </button>
            </div>
          )}
        </footer>
      )}
    </div>
  );
}
