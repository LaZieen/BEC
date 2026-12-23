import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  BookOpen,
  Check,
  ChevronDown,
  FileText,
  Volume2,
  X,
} from 'lucide-react';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { TranslateReveal } from '@/components/ui/TranslateReveal';
import { fetchUnitDetail } from '@/lib/data-loader';
import { isWordInForgottenVault } from '@/lib/leitner';
import { isTtsSupported, speakText, stopSpeaking } from '@/lib/tts';
import { useAppStore } from '@/store/useAppStore';
import type { ReadingFontSize, UnitDetail, VocabItem } from '@/types';
import {
  compileVocabMatchers,
  highlightTermInQuote,
  segmentParagraphWithVocab,
} from './vocabMatcher';

const FONT_SIZE_ORDER: ReadingFontSize[] = ['sm', 'md', 'lg'];
const FONT_SIZE_PX: Record<ReadingFontSize, string> = {
  sm: '16px',
  md: '18px',
  lg: '20px',
};
const FONT_SIZE_LABEL: Record<ReadingFontSize, string> = {
  sm: 'Nhỏ (16px)',
  md: 'Vừa (18px)',
  lg: 'Lớn (20px)',
};

export function LearnPage() {
  const { unitNumber: unitParam } = useParams<{ unitNumber: string }>();
  const navigate = useNavigate();

  const settings = useAppStore((s) => s.settings);
  const wordMemory = useAppStore((s) => s.wordMemory);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const flagWordForgotten = useAppStore((s) => s.flagWordForgotten);
  const markWordMasteredManual = useAppStore((s) => s.markWordMasteredManual);
  const markLearnCompleted = useAppStore((s) => s.markLearnCompleted);
  const recordStudySession = useAppStore((s) => s.recordStudySession);

  const [unit, setUnit] = useState<UnitDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const [inspected, setInspected] = useState<{ vocab: VocabItem; fallbackQuote?: string } | null>(
    null
  );
  const [showSampleAnswer, setShowSampleAnswer] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [activeTtsId, setActiveTtsId] = useState<string | null>(null);

  const ttsAvailable = useMemo(() => isTtsSupported(), []);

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
          setLoading(false);
          setShowSampleAnswer(false);
          setInspected(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu bài học.');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [unitParam, retryToken]);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  const compiledMatchers = useMemo(
    () => (unit ? compileVocabMatchers(unit.vocabulary) : []),
    [unit]
  );

  const handleCycleFontSize = () => {
    const currentIdx = FONT_SIZE_ORDER.indexOf(settings.readingFontSize);
    const nextSize = FONT_SIZE_ORDER[(currentIdx + 1) % FONT_SIZE_ORDER.length];
    void updateSettings({ readingFontSize: nextSize });
  };

  const handleSpeak = (text: string, key: string) => {
    if (!ttsAvailable) return;
    if (activeTtsId === key) {
      stopSpeaking();
      setActiveTtsId(null);
      return;
    }
    setActiveTtsId(key);
    speakText(text, settings.ttsAccent, settings.ttsRate);
  };

  const handleToggleForgotten = async (vocab: VocabItem) => {
    const mem = wordMemory[vocab.id];
    const inVault = mem ? isWordInForgottenVault(mem) : false;
    if (inVault) {
      await markWordMasteredManual(vocab.id);
    } else {
      await flagWordForgotten(vocab);
    }
  };

  const handleCompleteLearn = async () => {
    if (!unit || submitting) return;
    setSubmitting(true);
    try {
      stopSpeaking();
      await markLearnCompleted(unit.unitNumber);
      await recordStudySession({
        unitNumber: unit.unitNumber,
        mode: 'learn',
        itemsCompleted: Math.max(1, unit.sections.length),
        correctCount: Math.max(1, unit.sections.length),
        totalCount: Math.max(1, unit.sections.length),
      });
      navigate(`/unit/${unit.unitNumber}/flashcards`);
    } finally {
      setSubmitting(false);
    }
  };

  const backHref = unit ? `/lessons/${unit.moduleId}` : '/lessons';

  const hasExtraResources =
    unit != null &&
    (unit.footnotes.length > 0 ||
      unit.overToYou.length > 0 ||
      unit.overToYouSampleAnswer.length > 0);

  const sampleAnswerLines = useMemo(() => {
    if (!unit) return [];
    return unit.overToYouSampleAnswer.filter(
      (line, idx) => !(idx === 0 && /over to you\s*\(sample answer\)/i.test(line.trim()))
    );
  }, [unit]);

  const inspectedMem = inspected ? wordMemory[inspected.vocab.id] : undefined;
  const inspectedInVault = inspectedMem ? isWordInForgottenVault(inspectedMem) : false;
  const inspectedQuote =
    inspected?.vocab.context?.trim() || inspected?.fallbackQuote?.trim() || '';

  return (
    <div
      className="min-h-dvh flex flex-col"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
      {/* Sticky Minimal Top Bar */}
      <header
        className="sticky top-0 z-20 h-14 flex items-center gap-2 px-2 sm:px-4 shrink-0"
        style={{
          backgroundColor: 'var(--dock-bg)',
          backdropFilter: 'blur(12px)',
          borderBottom: '1px solid var(--border-subtle)',
        }}
      >
        <Link
          to={backHref}
          onClick={() => stopSpeaking()}
          aria-label="Đóng bài đọc và quay lại lộ trình"
          className="w-11 h-11 min-w-[44px] min-h-[44px] shrink-0 flex items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-elevated)]"
          style={{ color: 'var(--text-secondary)' }}
        >
          <X size={20} strokeWidth={1.5} />
        </Link>

        <div className="min-w-0 flex-1 flex items-center gap-2">
          {unit ? (
            <>
              <span
                className="shrink-0 text-xs font-medium px-2 py-0.5 rounded-full tabular-nums"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                Unit {unit.unitNumber}
              </span>
              <span
                className="truncate text-sm font-medium"
                style={{ color: 'var(--text-primary)' }}
              >
                {unit.title}
              </span>
            </>
          ) : (
            <span className="truncate text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
              Đang mở bài học…
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleCycleFontSize}
          aria-label={`Đổi cỡ chữ đọc bài. Hiện tại: ${FONT_SIZE_LABEL[settings.readingFontSize]}`}
          title={`Cỡ chữ: ${FONT_SIZE_LABEL[settings.readingFontSize]}`}
          className="h-11 min-w-[44px] min-h-[44px] px-2.5 shrink-0 flex items-center justify-center gap-1 rounded-lg border transition-colors hover:bg-[var(--bg-elevated)] cursor-pointer"
          style={{
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        >
          <span className="text-sm font-semibold tracking-tight leading-none">Aa</span>
          <span
            className="text-[11px] font-medium tabular-nums leading-none"
            style={{ color: 'var(--text-muted)' }}
          >
            {settings.readingFontSize === 'sm' ? '16' : settings.readingFontSize === 'md' ? '18' : '20'}
          </span>
        </button>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full">
        {loading && (
          <div className="max-w-[65ch] mx-auto px-4 py-10 space-y-6" aria-busy="true">
            <div
              className="h-4 w-32 rounded animate-pulse"
              style={{ backgroundColor: 'var(--bg-elevated)' }}
            />
            <div
              className="h-8 w-3/4 rounded animate-pulse"
              style={{ backgroundColor: 'var(--bg-elevated)' }}
            />
            <div className="space-y-3 pt-4">
              <div
                className="h-4 w-full rounded animate-pulse"
                style={{ backgroundColor: 'var(--bg-elevated)' }}
              />
              <div
                className="h-4 w-11/12 rounded animate-pulse"
                style={{ backgroundColor: 'var(--bg-elevated)' }}
              />
              <div
                className="h-4 w-4/5 rounded animate-pulse"
                style={{ backgroundColor: 'var(--bg-elevated)' }}
              />
            </div>
          </div>
        )}

        {!loading && error && (
          <div className="max-w-[480px] mx-auto px-4 py-16 text-center space-y-4">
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
            <h1 className="text-lg font-semibold">Không thể tải bài đọc</h1>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              {error}
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setRetryToken((t) => t + 1)}
                className="min-h-[44px] px-4 rounded-lg border text-sm font-medium cursor-pointer hover:bg-[var(--bg-elevated)]"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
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

        {!loading && unit && (
          <article className="max-w-[65ch] mx-auto px-4 py-6 pb-10 space-y-8">
            {/* Unit Heading Block */}
            <header className="space-y-3 pb-5" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
              <div
                className="flex flex-wrap items-center gap-2 text-xs font-medium"
                style={{ color: 'var(--text-muted)' }}
              >
                <span>{unit.category}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">Trang {unit.bookTheoryPage}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{unit.vocabulary.length} từ vựng</span>
              </div>
              <h1 className="text-2xl sm:text-[26px] font-semibold leading-tight tracking-tight">
                {unit.title}
              </h1>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Chạm vào các thuật ngữ <span className="border-b border-dashed border-[var(--border-strong)] font-medium text-[var(--text-primary)]">gạch chân nét đứt</span> để xem ngữ cảnh, nghe phát âm hoặc ghim vào Từ đã quên.
              </p>
            </header>

            {/* Reading Sections */}
            <div className="space-y-10">
              {unit.sections.map((section) => {
                const sectionTtsKey = `section-${section.letter}`;
                const sectionSpeechText = `${section.title}. ${section.paragraphs.join(' ')}`;

                return (
                  <section key={section.letter} className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="shrink-0 w-7 h-7 rounded-md flex items-center justify-center text-xs font-bold border tabular-nums"
                          style={{
                            backgroundColor: 'var(--bg-elevated)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          {section.letter}
                        </span>
                        <h2 className="text-lg sm:text-xl font-semibold leading-snug tracking-tight">
                          {section.title}
                        </h2>
                      </div>

                      {ttsAvailable && (
                        <button
                          type="button"
                          onClick={() => handleSpeak(sectionSpeechText, sectionTtsKey)}
                          aria-label={`Nghe đọc toàn bộ phần ${section.letter}: ${section.title}`}
                          className="shrink-0 w-11 h-11 min-w-[44px] min-h-[44px] rounded-lg border flex items-center justify-center transition-colors hover:bg-[var(--bg-elevated)] cursor-pointer"
                          style={{
                            borderColor:
                              activeTtsId === sectionTtsKey
                                ? 'var(--border-strong)'
                                : 'var(--border-subtle)',
                            color:
                              activeTtsId === sectionTtsKey
                                ? 'var(--text-primary)'
                                : 'var(--text-secondary)',
                          }}
                        >
                          <Volume2 size={18} strokeWidth={1.5} />
                        </button>
                      )}
                    </div>

                    <div
                      className="space-y-4"
                      style={{
                        fontSize: FONT_SIZE_PX[settings.readingFontSize] || 'var(--reading-font-size)',
                        lineHeight: 1.75,
                        color: 'var(--text-primary)',
                      }}
                    >
                      {section.paragraphs.map((paragraph, pIdx) => {
                        const segments = segmentParagraphWithVocab(paragraph, compiledMatchers);

                        return (
                          <p key={pIdx} className="m-0">
                            {segments.map((seg, sIdx) => {
                              if (seg.type === 'text' || !seg.vocab) {
                                return <React.Fragment key={sIdx}>{seg.text}</React.Fragment>;
                              }

                              const vocab = seg.vocab;
                              const mem = wordMemory[vocab.id];
                              const inVault = mem ? isWordInForgottenVault(mem) : false;

                              return (
                                <button
                                  key={`${vocab.id}-${sIdx}`}
                                  type="button"
                                  onClick={() =>
                                    setInspected({ vocab, fallbackQuote: paragraph })
                                  }
                                  className="inline text-left border-b border-dashed font-medium hover:bg-[var(--bg-elevated)] rounded-xs px-0.5 transition-colors cursor-pointer"
                                  style={{
                                    borderColor: inVault
                                      ? 'var(--warn-text)'
                                      : 'var(--border-strong)',
                                    backgroundColor: inVault ? 'var(--warn-bg)' : undefined,
                                    color: 'inherit',
                                    fontSize: 'inherit',
                                    lineHeight: 'inherit',
                                  }}
                                >
                                  {seg.text}
                                </button>
                              );
                            })}
                          </p>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>

            {/* Collapsible Vocabulary Reference & Extra Resources */}
            <div className="space-y-3 pt-4" style={{ borderTop: '1px solid var(--border-subtle)' }}>
              {/* Accordion 1: Vocabulary Quick Reference */}
              <details
                className="group rounded-xl border overflow-hidden"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface)',
                }}
              >
                <summary className="list-none flex items-center justify-between gap-3 px-4 py-3.5 min-h-[52px] cursor-pointer select-none hover:bg-[var(--bg-elevated)] transition-colors [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center gap-2.5 text-sm font-semibold min-w-0">
                    <BookOpen size={17} strokeWidth={1.5} className="shrink-0" style={{ color: 'var(--text-secondary)' }} />
                    <span className="truncate">
                      Danh sách từ vựng trong bài ({unit.vocabulary.length} từ)
                    </span>
                  </span>
                  <ChevronDown
                    size={18}
                    strokeWidth={1.5}
                    className="shrink-0 transition-transform duration-200 group-open:rotate-180"
                    style={{ color: 'var(--text-muted)' }}
                  />
                </summary>

                <ul
                  className="divide-y m-0 p-0 list-none"
                  style={{
                    borderTop: '1px solid var(--border-subtle)',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                >
                  {unit.vocabulary.map((v) => {
                    const mem = wordMemory[v.id];
                    const inVault = mem ? isWordInForgottenVault(mem) : false;

                    return (
                      <li
                        key={v.id}
                        className="px-4 py-3 space-y-2"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setInspected({ vocab: v })}
                            className="min-w-0 flex-1 text-left py-0.5 cursor-pointer hover:opacity-80 transition-opacity"
                          >
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                                {v.term}
                              </span>
                              <span
                                className="text-[11px] font-medium px-1.5 py-0.5 rounded tabular-nums"
                                style={{
                                  backgroundColor: 'var(--bg-elevated)',
                                  color: 'var(--text-muted)',
                                }}
                              >
                                {v.section}
                              </span>
                              {inVault && (
                                <span
                                  className="inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded-full"
                                  style={{
                                    backgroundColor: 'var(--warn-bg)',
                                    color: 'var(--warn-text)',
                                    border: '1px solid var(--warn-border)',
                                  }}
                                >
                                  <AlertCircle size={11} strokeWidth={1.75} />
                                  Đang ôn
                                </span>
                              )}
                            </div>
                            {v.definition && (
                              <p
                                className="mt-1 text-xs sm:text-[13px] leading-relaxed m-0"
                                style={{ color: 'var(--text-secondary)' }}
                              >
                                {v.definition}
                              </p>
                            )}
                          </button>

                          <div className="flex items-center gap-1 shrink-0">
                            {ttsAvailable && (
                              <button
                                type="button"
                                onClick={() => handleSpeak(v.term, `list-${v.id}`)}
                                aria-label={`Nghe phát âm ${v.term}`}
                                className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-lg flex items-center justify-center hover:bg-[var(--bg-elevated)] cursor-pointer transition-colors"
                                style={{ color: 'var(--text-secondary)' }}
                              >
                                <Volume2 size={17} strokeWidth={1.5} />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleToggleForgotten(v)}
                              aria-label={
                                inVault
                                  ? `Đánh dấu đã thuộc ${v.term}`
                                  : `Ghim ${v.term} vào Từ đã quên`
                              }
                              aria-pressed={inVault}
                              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-lg flex items-center justify-center hover:bg-[var(--bg-elevated)] cursor-pointer transition-colors"
                              style={{
                                color: inVault ? 'var(--text-primary)' : 'var(--text-muted)',
                              }}
                            >
                              {inVault ? (
                                <BookmarkCheck size={17} strokeWidth={1.75} />
                              ) : (
                                <BookmarkPlus size={17} strokeWidth={1.5} />
                              )}
                            </button>
                          </div>
                        </div>

                        <TranslateReveal viMeaning={v.viMeaning} resetKey={v.id} compact />
                      </li>
                    );
                  })}
                </ul>
              </details>

              {/* Accordion 2: Extra Resources & Over to you */}
              {hasExtraResources && (
                <details
                  className="group rounded-xl border overflow-hidden"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface)',
                  }}
                >
                  <summary className="list-none flex items-center justify-between gap-3 px-4 py-3.5 min-h-[52px] cursor-pointer select-none hover:bg-[var(--bg-elevated)] transition-colors [&::-webkit-details-marker]:hidden">
                    <span className="flex items-center gap-2.5 text-sm font-semibold min-w-0">
                      <FileText size={17} strokeWidth={1.5} className="shrink-0" style={{ color: 'var(--text-secondary)' }} />
                      <span className="truncate">Tài nguyên bổ sung &amp; Over to you</span>
                    </span>
                    <ChevronDown
                      size={18}
                      strokeWidth={1.5}
                      className="shrink-0 transition-transform duration-200 group-open:rotate-180"
                      style={{ color: 'var(--text-muted)' }}
                    />
                  </summary>

                  <div
                    className="px-4 py-4 space-y-5"
                    style={{
                      borderTop: '1px solid var(--border-subtle)',
                      backgroundColor: 'var(--bg-canvas)',
                    }}
                  >
                    {unit.footnotes.length > 0 && (
                      <div className="space-y-2">
                        <p
                          className="text-xs font-semibold uppercase tracking-wider"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          Chú thích từ sách
                        </p>
                        <ul className="space-y-1.5 text-sm leading-relaxed m-0 pl-4 list-disc" style={{ color: 'var(--text-secondary)' }}>
                          {unit.footnotes.map((note, idx) => (
                            <li key={idx}>{note}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {unit.overToYou.length > 0 && (
                      <div className="space-y-2">
                        <p
                          className="text-xs font-semibold uppercase tracking-wider"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          Over to you
                        </p>
                        <div className="space-y-2 text-sm leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                          {unit.overToYou.map((line, idx) => (
                            <p key={idx} className="m-0">
                              {line}
                            </p>
                          ))}
                        </div>
                      </div>
                    )}

                    {sampleAnswerLines.length > 0 && (
                      <div className="space-y-3">
                        <button
                          type="button"
                          onClick={() => setShowSampleAnswer((s) => !s)}
                          aria-expanded={showSampleAnswer}
                          className="min-h-[44px] px-4 rounded-lg border text-sm font-medium inline-flex items-center gap-2 hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          <span>{showSampleAnswer ? 'Ẩn câu trả lời mẫu' : 'Xem câu trả lời mẫu'}</span>
                        </button>

                        {showSampleAnswer && (
                          <div
                            className="rounded-lg border p-4 space-y-2"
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
                                Sample Answer
                              </span>
                              {ttsAvailable && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSpeak(sampleAnswerLines.join(' '), 'sample-answer')
                                  }
                                  aria-label="Nghe đọc câu trả lời mẫu"
                                  className="w-11 h-11 min-w-[44px] min-h-[44px] -my-2 -mr-2 rounded-lg flex items-center justify-center hover:bg-[var(--bg-elevated)] cursor-pointer"
                                  style={{ color: 'var(--text-secondary)' }}
                                >
                                  <Volume2 size={17} strokeWidth={1.5} />
                                </button>
                              )}
                            </div>
                            <p className="text-sm leading-relaxed m-0" style={{ color: 'var(--text-primary)' }}>
                              {sampleAnswerLines.join(' ')}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </details>
              )}
            </div>
          </article>
        )}
      </main>

      {/* Sticky Bottom Action Bar */}
      {!loading && unit && (
        <footer
          className="sticky bottom-0 z-20 px-4 pt-3 shrink-0"
          style={{
            backgroundColor: 'var(--dock-bg)',
            backdropFilter: 'blur(12px)',
            borderTop: '1px solid var(--border-subtle)',
            paddingBottom: 'calc(12px + env(safe-area-inset-bottom))',
          }}
        >
          <div className="max-w-[65ch] mx-auto flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => void handleCompleteLearn()}
              disabled={submitting}
              className="flex-1 min-h-[50px] px-5 rounded-xl text-sm sm:text-[15px] font-semibold inline-flex items-center justify-center gap-2 transition-opacity disabled:opacity-60 cursor-pointer"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-fg)',
              }}
            >
              <span>{submitting ? 'Đang lưu…' : 'Hoàn thành bài đọc & Sang Flashcard'}</span>
              <ArrowRight size={18} strokeWidth={1.75} />
            </button>

            <Link
              to={`/unit/${unit.unitNumber}/practice`}
              onClick={() => stopSpeaking()}
              className="min-h-[44px] sm:min-h-[50px] px-4 rounded-xl border text-sm font-medium inline-flex items-center justify-center whitespace-nowrap hover:bg-[var(--bg-elevated)] transition-colors"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              Làm Practice ngay
            </Link>
          </div>
        </footer>
      )}

      {/* Term Inspector Dialog (Bottom sheet on mobile, centered card on desktop) */}
      <ModalDialog
        open={inspected !== null}
        onClose={() => setInspected(null)}
        title={inspected?.vocab.term ?? ''}
        subtitle={
          inspected
            ? `Section ${inspected.vocab.section}${inspected.vocab.sectionTitle ? ` · ${inspected.vocab.sectionTitle}` : ''}`
            : undefined
        }
        variant="sheet-mobile"
      >
        {inspected && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                {inspected.vocab.inIndex && (
                  <span
                    className="text-xs font-medium px-2.5 py-1 rounded-full border"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    Từ trọng tâm
                  </span>
                )}
                {inspectedInVault && inspectedMem && (
                  <span
                    className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full border tabular-nums"
                    style={{
                      backgroundColor: 'var(--warn-bg)',
                      borderColor: 'var(--warn-border)',
                      color: 'var(--warn-text)',
                    }}
                  >
                    <AlertCircle size={12} strokeWidth={1.75} />
                    Từ đã quên · Box {inspectedMem.box}/3
                  </span>
                )}
              </div>

              {ttsAvailable && (
                <button
                  type="button"
                  onClick={() => handleSpeak(inspected.vocab.term, `inspect-${inspected.vocab.id}`)}
                  aria-label={`Nghe phát âm ${inspected.vocab.term}`}
                  className="min-h-[44px] px-3 rounded-lg border inline-flex items-center gap-2 text-sm font-medium hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer shrink-0"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Volume2 size={17} strokeWidth={1.5} />
                  <span>Nghe</span>
                </button>
              )}
            </div>

            {inspected.vocab.definition && (
              <div className="space-y-2">
                <div className="space-y-1">
                  <p
                    className="text-xs font-semibold uppercase tracking-wider m-0"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Meaning (EN)
                  </p>
                  <p className="text-sm leading-relaxed m-0" style={{ color: 'var(--text-primary)' }}>
                    {inspected.vocab.definition}
                  </p>
                </div>

                <TranslateReveal
                  viMeaning={inspected.vocab.viMeaning}
                  resetKey={inspected.vocab.id}
                />
              </div>
            )}

            {!inspected.vocab.definition && inspected.vocab.viMeaning && (
              <TranslateReveal
                viMeaning={inspected.vocab.viMeaning}
                resetKey={inspected.vocab.id}
              />
            )}

            {inspectedQuote && (
              <div
                className="rounded-xl border p-3.5 space-y-2"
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
                    Ngữ cảnh từ sách
                  </span>
                  {ttsAvailable && (
                    <button
                      type="button"
                      onClick={() =>
                        handleSpeak(inspectedQuote, `inspect-quote-${inspected.vocab.id}`)
                      }
                      aria-label="Nghe đọc câu ngữ cảnh"
                      className="min-w-[44px] min-h-[44px] -my-2 -mr-2 rounded-lg flex items-center justify-center hover:bg-[var(--bg-elevated)] cursor-pointer"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <Volume2 size={16} strokeWidth={1.5} />
                    </button>
                  )}
                </div>
                <p className="text-sm leading-relaxed m-0" style={{ color: 'var(--text-primary)' }}>
                  &ldquo;
                  {highlightTermInQuote(inspectedQuote, inspected.vocab.term).map((part, i) =>
                    part.isMatch ? (
                      <strong key={i} className="font-semibold underline decoration-dotted underline-offset-2">
                        {part.text}
                      </strong>
                    ) : (
                      <React.Fragment key={i}>{part.text}</React.Fragment>
                    )
                  )}
                  &rdquo;
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleToggleForgotten(inspected.vocab)}
              className="w-full min-h-[48px] px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer border"
              style={
                inspectedInVault
                  ? {
                      backgroundColor: 'var(--success-bg)',
                      borderColor: 'var(--success-border)',
                      color: 'var(--success-text)',
                    }
                  : {
                      backgroundColor: 'var(--accent-primary)',
                      borderColor: 'var(--accent-primary)',
                      color: 'var(--accent-fg)',
                    }
              }
            >
              {inspectedInVault ? (
                <>
                  <Check size={18} strokeWidth={1.75} />
                  <span>Đã lưu trong Từ đã quên</span>
                </>
              ) : (
                <>
                  <BookmarkPlus size={18} strokeWidth={1.5} />
                  <span>Ghim vào Từ đã quên</span>
                </>
              )}
            </button>

            {inspectedInVault && (
              <p className="text-xs text-center m-0" style={{ color: 'var(--text-muted)' }}>
                Chạm lại nút trên nếu bạn đã thuộc và muốn gỡ khỏi Từ đã quên.
              </p>
            )}
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
