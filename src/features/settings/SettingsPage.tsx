import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { isTtsSupported, speakText } from '@/lib/tts';
import { ModalDialog } from '@/components/ui/ModalDialog';
import type {
  PracticeInputMode,
  ReadingFontSize,
  ThemePreference,
  TtsAccent,
} from '@/types';

const FONT_SIZE_OPTIONS: { value: ReadingFontSize; label: string; px: number }[] = [
  { value: 'sm', label: 'Nhỏ (16px)', px: 16 },
  { value: 'md', label: 'Vừa (18px)', px: 18 },
  { value: 'lg', label: 'Lớn (20px)', px: 20 },
];

const DAILY_GOALS = [10, 20, 30, 50];
const TTS_RATES = [
  { value: 0.8, label: '0.8x' },
  { value: 1.0, label: '1.0x' },
  { value: 1.15, label: '1.15x' },
];

const SAMPLE_SENTENCE = 'Originality and creativity are essential in business strategy.';

function getTodayFileDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function SettingsPage() {
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const exportBackupJson = useAppStore((s) => s.exportBackupJson);
  const importBackupJson = useAppStore((s) => s.importBackupJson);
  const resetAllProgress = useAppStore((s) => s.resetAllProgress);

  const ttsAvailable = useMemo(() => isTtsSupported(), []);

  // Track current OS color scheme so "Theo hệ thống" shows live resolved hint
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false,
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    setSystemPrefersDark(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const [backupMessage, setBackupMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [resetStep, setResetStep] = useState<1 | 2>(1);
  const cancelResetBtnRef = useRef<HTMLButtonElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (resetDialogOpen) {
      cancelResetBtnRef.current?.focus();
    }
  }, [resetDialogOpen, resetStep]);

  const previewFontPx =
    FONT_SIZE_OPTIONS.find((opt) => opt.value === settings.readingFontSize)?.px ?? 18;

  const handleExport = () => {
    setBackupMessage(null);
    try {
      const json = exportBackupJson();
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bizvocab-backup-${getTodayFileDate()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setBackupMessage({ ok: true, text: 'Đã tải xuống file sao lưu JSON.' });
    } catch {
      setBackupMessage({ ok: false, text: 'Không thể xuất file sao lưu.' });
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBackupMessage(null);
    try {
      const raw = await file.text();
      const res = await importBackupJson(raw);
      setBackupMessage({ ok: res.ok, text: res.message });
    } catch {
      setBackupMessage({ ok: false, text: 'Không thể đọc file JSON đã chọn.' });
    }
  };

  const openResetDialog = () => {
    setResetStep(1);
    setResetDialogOpen(true);
  };

  const handleConfirmReset = async () => {
    await resetAllProgress();
    setResetDialogOpen(false);
    setResetStep(1);
    setBackupMessage({ ok: true, text: 'Đã xóa toàn bộ tiến độ học tập.' });
  };

  const themeOptions: { value: ThemePreference; label: string; hint?: string }[] = [
    {
      value: 'system',
      label: 'Theo hệ thống',
      hint: systemPrefersDark ? '(Đang Tối)' : '(Đang Sáng)',
    },
    { value: 'light', label: 'Sáng' },
    { value: 'dark', label: 'Tối' },
  ];

  return (
    <div className="max-w-[680px] mx-auto px-4 pt-6 md:pt-10 pb-8 space-y-6">
      <header className="space-y-1">
        <h1 className="text-[22px] md:text-[26px] font-semibold tracking-tight leading-tight">
          Cài đặt
        </h1>
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          Tùy chỉnh giao diện, giọng đọc phát âm và đồng bộ đa thiết bị.
        </p>
      </header>

      {/* Section 1: Appearance & Reading */}
      <section aria-labelledby="settings-appearance-title" className="space-y-2.5">
        <h2
          id="settings-appearance-title"
          className="text-xs font-semibold uppercase tracking-wider px-1"
          style={{ color: 'var(--text-muted)' }}
        >
          Giao diện & Đọc hiểu
        </h2>

        <div
          className="rounded-xl divide-y"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            border: '1px solid var(--border-subtle)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {/* Theme 3-state control */}
          <div className="p-4 space-y-3" style={{ borderColor: 'var(--border-subtle)' }}>
            <div>
              <div className="text-[15px] font-medium">Chế độ màu sắc</div>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                Khuyến nghị chọn &ldquo;Theo hệ thống&rdquo; để tự động khớp sáng/tối của thiết bị.
              </p>
            </div>

            <div
              role="radiogroup"
              aria-label="Chế độ màu sắc"
              className="grid grid-cols-3 gap-1.5 p-1 rounded-xl"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              {themeOptions.map((opt) => {
                const active = settings.theme === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => void updateSettings({ theme: opt.value })}
                    className="min-h-[46px] px-2 py-1.5 rounded-lg text-xs sm:text-[13px] font-medium flex flex-col items-center justify-center leading-tight cursor-pointer transition-colors"
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--bg-canvas)',
                            color: 'var(--text-primary)',
                            border: '1px solid var(--border-strong)',
                          }
                        : {
                            backgroundColor: 'transparent',
                            color: 'var(--text-secondary)',
                            border: '1px solid transparent',
                          }
                    }
                  >
                    <span>{opt.label}</span>
                    {opt.hint && (
                      <span
                        className="text-[10px] font-normal mt-0.5"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {opt.hint}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Reading Font Size */}
          <div className="p-4 space-y-3" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="text-[15px] font-medium">Cỡ chữ bài đọc</div>
            <div className="grid grid-cols-3 gap-2">
              {FONT_SIZE_OPTIONS.map((opt) => {
                const active = settings.readingFontSize === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => void updateSettings({ readingFontSize: opt.value })}
                    className="min-h-[44px] px-2 rounded-lg text-xs sm:text-sm font-medium cursor-pointer transition-colors tabular-nums"
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--accent-primary)',
                            color: 'var(--accent-fg)',
                          }
                        : {
                            backgroundColor: 'var(--bg-surface)',
                            color: 'var(--text-primary)',
                            border: '1px solid var(--border-subtle)',
                          }
                    }
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <p
              className="rounded-lg px-3.5 py-2.5 leading-relaxed"
              style={{
                fontSize: `${previewFontPx}px`,
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              A stimulating work environment boosts employee morale and retention.
            </p>
          </div>
        </div>
      </section>

      {/* Section 2: Goals & Audio */}
      <section aria-labelledby="settings-study-title" className="space-y-2.5">
        <h2
          id="settings-study-title"
          className="text-xs font-semibold uppercase tracking-wider px-1"
          style={{ color: 'var(--text-muted)' }}
        >
          Mục tiêu & Phát âm (Web Speech API)
        </h2>

        <div
          className="rounded-xl divide-y"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            border: '1px solid var(--border-subtle)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {/* Daily Goal */}
          <div className="p-4 space-y-3" style={{ borderColor: 'var(--border-subtle)' }}>
            <div>
              <div className="text-[15px] font-medium">Mục tiêu hàng ngày</div>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                Số mục/thẻ/câu hỏi muốn hoàn thành mỗi ngày.
              </p>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {DAILY_GOALS.map((goal) => {
                const active = settings.dailyGoal === goal;
                return (
                  <button
                    key={goal}
                    type="button"
                    aria-pressed={active}
                    onClick={() => void updateSettings({ dailyGoal: goal })}
                    className="min-h-[44px] rounded-lg text-sm font-medium cursor-pointer tabular-nums"
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--accent-primary)',
                            color: 'var(--accent-fg)',
                          }
                        : {
                            backgroundColor: 'var(--bg-surface)',
                            color: 'var(--text-primary)',
                            border: '1px solid var(--border-subtle)',
                          }
                    }
                  >
                    {goal}
                  </button>
                );
              })}
            </div>
          </div>

          {/* TTS Accent & Rate */}
          <div className="p-4 space-y-4" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="space-y-2.5">
              <div className="text-[15px] font-medium">Giọng đọc phát âm</div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { value: 'en-GB', label: 'Anh - Anh (en-GB)' },
                    { value: 'en-US', label: 'Anh - Mỹ (en-US)' },
                  ] as { value: TtsAccent; label: string }[]
                ).map((opt) => {
                  const active = settings.ttsAccent === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => void updateSettings({ ttsAccent: opt.value })}
                      className="min-h-[44px] px-3 rounded-lg text-xs sm:text-sm font-medium cursor-pointer"
                      style={
                        active
                          ? {
                              backgroundColor: 'var(--accent-primary)',
                              color: 'var(--accent-fg)',
                            }
                          : {
                              backgroundColor: 'var(--bg-surface)',
                              color: 'var(--text-primary)',
                              border: '1px solid var(--border-subtle)',
                            }
                      }
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="text-[15px] font-medium">Tốc độ đọc</div>
              <div className="grid grid-cols-3 gap-2">
                {TTS_RATES.map((opt) => {
                  const active = Math.abs(settings.ttsRate - opt.value) < 0.01;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => void updateSettings({ ttsRate: opt.value })}
                      className="min-h-[44px] rounded-lg text-sm font-medium cursor-pointer tabular-nums"
                      style={
                        active
                          ? {
                              backgroundColor: 'var(--accent-primary)',
                              color: 'var(--accent-fg)',
                            }
                          : {
                              backgroundColor: 'var(--bg-surface)',
                              color: 'var(--text-primary)',
                              border: '1px solid var(--border-subtle)',
                            }
                      }
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Auto Play Switch */}
            <div className="flex items-center justify-between gap-4 min-h-[44px]">
              <div className="min-w-0">
                <div id="autoplay-label" className="text-[15px] font-medium">
                  Tự động phát âm khi lật mở Flashcard
                </div>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                  Tự đọc từ vựng mỗi khi mở thẻ mới hoặc lật thẻ.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.autoPlayAudio}
                aria-labelledby="autoplay-label"
                onClick={() =>
                  void updateSettings({ autoPlayAudio: !settings.autoPlayAudio })
                }
                className="relative w-12 h-7 rounded-full shrink-0 cursor-pointer transition-colors"
                style={{
                  backgroundColor: settings.autoPlayAudio
                    ? 'var(--accent-primary)'
                    : 'var(--bg-hover)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <span
                  className="block w-5 h-5 rounded-full transition-transform absolute top-[3px]"
                  style={{
                    backgroundColor: settings.autoPlayAudio
                      ? 'var(--accent-fg)'
                      : 'var(--bg-canvas)',
                    transform: settings.autoPlayAudio ? 'translateX(23px)' : 'translateX(3px)',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.2)',
                  }}
                  aria-hidden="true"
                />
              </button>
            </div>

            {/* Test Audio Button */}
            <div className="pt-1">
              {ttsAvailable ? (
                <button
                  type="button"
                  onClick={() => speakText(SAMPLE_SENTENCE, settings.ttsAccent, settings.ttsRate)}
                  className="inline-flex items-center gap-2 px-4 min-h-[44px] rounded-lg text-sm font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <Volume2 size={17} strokeWidth={1.5} aria-hidden="true" />
                  <span>Nghe thử giọng đọc</span>
                </button>
              ) : (
                <p className="text-xs flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
                  <AlertCircle size={14} strokeWidth={1.5} aria-hidden="true" />
                  Trình duyệt này chưa hỗ trợ Web Speech API.
                </p>
              )}
            </div>
          </div>

          {/* Default Practice Mode */}
          <div className="p-4 space-y-3" style={{ borderColor: 'var(--border-subtle)' }}>
            <div>
              <div className="text-[15px] font-medium">Chế độ trả lời Practice mặc định</div>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                Bạn vẫn có thể đổi nhanh ngay trong màn hình làm bài tập.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { value: 'bank', label: 'Chọn từ (Word Bank)' },
                  { value: 'typing', label: 'Gõ phím (Typing)' },
                ] as { value: PracticeInputMode; label: string }[]
              ).map((opt) => {
                const active = settings.defaultPracticeInput === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => void updateSettings({ defaultPracticeInput: opt.value })}
                    className="min-h-[44px] px-3 rounded-lg text-xs sm:text-sm font-medium cursor-pointer"
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--accent-primary)',
                            color: 'var(--accent-fg)',
                          }
                        : {
                            backgroundColor: 'var(--bg-surface)',
                            color: 'var(--text-primary)',
                            border: '1px solid var(--border-subtle)',
                          }
                    }
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Local Storage & Backup */}
      <section aria-labelledby="settings-sync-title" className="space-y-2.5">
        <h2
          id="settings-sync-title"
          className="text-xs font-semibold uppercase tracking-wider px-1"
          style={{ color: 'var(--text-muted)' }}
        >
          Lưu trữ Cục bộ & Sao lưu Dữ liệu
        </h2>

        <div
          className="rounded-xl divide-y"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            border: '1px solid var(--border-subtle)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {/* Local IndexedDB Status */}
          <div className="p-4 space-y-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center justify-between gap-3">
              <div className="text-[15px] font-medium">Lưu trữ tự động trên trình duyệt (Local)</div>
              <span
                className="px-2.5 py-1 rounded-full text-[11px] font-medium shrink-0"
                style={{
                  backgroundColor: 'var(--success-bg)',
                  color: 'var(--success-text)',
                  border: '1px solid var(--success-border)',
                }}
              >
                Đang hoạt động
              </span>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Mọi tiến độ bài học, điểm Practice và danh sách Từ đã quên được lưu tức thì xuống IndexedDB ngay trên máy của bạn mà không cần kết nối server.
            </p>
          </div>

          {/* JSON Export / Import */}
          <div className="p-4 space-y-3" style={{ borderColor: 'var(--border-subtle)' }}>
            <div>
              <div className="text-[15px] font-medium">Sao lưu ngoại tuyến (.json)</div>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                Tải file dự phòng toàn bộ tiến độ, Từ đã quên và cài đặt.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex items-center gap-2 px-4 min-h-[44px] rounded-lg text-sm font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <Download size={16} strokeWidth={1.5} aria-hidden="true" />
                <span>Xuất file sao lưu (.json)</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 min-h-[44px] rounded-lg text-sm font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <Upload size={16} strokeWidth={1.5} aria-hidden="true" />
                <span>Nhập file sao lưu (.json)</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={(e) => void handleImportFile(e)}
                className="hidden"
                aria-hidden="true"
                tabIndex={-1}
              />
            </div>

            {backupMessage && (
              <div
                role="status"
                className="rounded-lg px-3 py-2 text-xs font-medium flex items-center gap-2"
                style={
                  backupMessage.ok
                    ? {
                        backgroundColor: 'var(--success-bg)',
                        color: 'var(--success-text)',
                        border: '1px solid var(--success-border)',
                      }
                    : {
                        backgroundColor: 'var(--error-bg)',
                        color: 'var(--error-text)',
                        border: '1px solid var(--error-border)',
                      }
                }
              >
                {backupMessage.ok ? (
                  <Check size={14} strokeWidth={2} className="shrink-0" aria-hidden="true" />
                ) : (
                  <AlertCircle size={14} strokeWidth={2} className="shrink-0" aria-hidden="true" />
                )}
                <span>{backupMessage.text}</span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Section 4: Danger Zone */}
      <section aria-labelledby="settings-danger-title" className="space-y-2.5">
        <h2
          id="settings-danger-title"
          className="text-xs font-semibold uppercase tracking-wider px-1"
          style={{ color: 'var(--error-text)' }}
        >
          Vùng nguy hiểm
        </h2>

        <div
          className="rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            border: '1px solid var(--error-border)',
          }}
        >
          <div className="space-y-0.5">
            <div className="text-[15px] font-medium">Xóa toàn bộ tiến độ học</div>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Đặt lại toàn bộ bài đã học, chuỗi ngày, điểm Practice và kho Từ đã quên.
            </p>
          </div>
          <button
            type="button"
            onClick={openResetDialog}
            className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-lg text-sm font-medium shrink-0 cursor-pointer"
            style={{
              backgroundColor: 'var(--error-bg)',
              color: 'var(--error-text)',
              border: '1px solid var(--error-border)',
            }}
          >
            <Trash2 size={16} strokeWidth={1.5} aria-hidden="true" />
            <span>Xóa toàn bộ tiến độ</span>
          </button>
        </div>
      </section>

      {/* 2-Step Reset Confirmation Dialog (safe Hủy button receives autofocus) */}
      <ModalDialog
        open={resetDialogOpen}
        onClose={() => {
          setResetDialogOpen(false);
          setResetStep(1);
        }}
        title={
          resetStep === 1
            ? 'Xóa toàn bộ tiến độ học?'
            : 'Xác nhận lần cuối'
        }
        subtitle={
          resetStep === 1
            ? 'Bước 1/2 — Hành động này không thể hoàn tác'
            : 'Bước 2/2 — Toàn bộ dữ liệu học trên thiết bị sẽ bị đặt lại về 0'
        }
        variant="center"
      >
        <div className="space-y-5 pt-2">
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {resetStep === 1
              ? 'Bạn nên xuất file sao lưu (.json) trước khi xóa nếu muốn giữ lại lịch sử học tập và kho Từ đã quên.'
              : 'Nhấn "Xác nhận xóa vĩnh viễn" để đặt lại toàn bộ bài đọc, Flashcard, điểm Practice và chuỗi ngày học.'}
          </p>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
            <button
              ref={cancelResetBtnRef}
              type="button"
              autoFocus
              onClick={() => {
                setResetDialogOpen(false);
                setResetStep(1);
              }}
              className="px-4 min-h-[46px] rounded-lg text-sm font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              Hủy
            </button>

            {resetStep === 1 ? (
              <button
                type="button"
                onClick={() => setResetStep(2)}
                className="px-4 min-h-[46px] rounded-lg text-sm font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--error-bg)',
                  color: 'var(--error-text)',
                  border: '1px solid var(--error-border)',
                }}
              >
                Tiếp tục xóa
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleConfirmReset()}
                className="px-4 min-h-[46px] rounded-lg text-sm font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--error-text)',
                  color: 'var(--bg-canvas)',
                }}
              >
                Xác nhận xóa vĩnh viễn
              </button>
            )}
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
