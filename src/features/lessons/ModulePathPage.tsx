import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckSquare,
  ChevronRight,
  FileText,
  Layers,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { fetchCatalog, prefetchUnitDetail } from '@/lib/data-loader';
import { getModulePastelTheme } from '@/lib/moduleTheme';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { ZigZagPath } from './ZigZagPath';
import type { CatalogData, UnitProgressState, UnitSummary } from '@/types';

function isUnitAllDone(progress?: UnitProgressState): boolean {
  return Boolean(
    progress &&
      progress.learnCompleted &&
      progress.flashcardCompleted &&
      progress.practiceCompleted,
  );
}

export function ModulePathPage() {
  const { moduleId } = useParams<{ moduleId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const unitProgress = useAppStore((s) => s.unitProgress);

  const [catalog, setCatalog] = useState<CatalogData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedUnit, setSelectedUnit] = useState<UnitSummary | null>(null);
  const autoOpenedUnitRef = useRef<string | null>(null);

  const loadCatalog = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchCatalog();
      setCatalog(data);
    } catch {
      setError('Không thể tải dữ liệu lộ trình.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCatalog();
  }, []);

  const currentModule = useMemo(() => {
    if (!catalog || !moduleId) return null;
    return catalog.modules.find((m) => m.id === moduleId) ?? null;
  }, [catalog, moduleId]);

  const moduleUnits = useMemo(() => {
    if (!catalog || !currentModule) return [];
    const unitMap = new Map(catalog.units.map((u) => [u.unitNumber, u]));
    return currentModule.unitNumbers
      .map((num) => unitMap.get(num))
      .filter((u): u is UnitSummary => Boolean(u));
  }, [catalog, currentModule]);

  const completedCount = useMemo(
    () => moduleUnits.filter((u) => isUnitAllDone(unitProgress[u.unitNumber])).length,
    [moduleUnits, unitProgress],
  );

  const recommendedUnitNumber = useMemo(() => {
    const firstPending = moduleUnits.find((u) => !isUnitAllDone(unitProgress[u.unitNumber]));
    return firstPending ? firstPending.unitNumber : null;
  }, [moduleUnits, unitProgress]);

  // Support ?unit=XX query param auto-scroll & auto-open
  useEffect(() => {
    const unitParam = searchParams.get('unit');
    if (!unitParam || moduleUnits.length === 0) return;
    if (autoOpenedUnitRef.current === `${moduleId}-${unitParam}`) return;

    const targetNumber = Number(unitParam);
    const match = moduleUnits.find((u) => u.unitNumber === targetNumber);
    if (!match) return;

    autoOpenedUnitRef.current = `${moduleId}-${unitParam}`;
    prefetchUnitDetail(match.unitNumber);
    setSelectedUnit(match);

    requestAnimationFrame(() => {
      const nodeEl = document.querySelector(`[data-unit-number="${match.unitNumber}"]`);
      if (nodeEl) {
        nodeEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  }, [searchParams, moduleUnits, moduleId]);

  const handleSelectUnit = (unit: UnitSummary) => {
    prefetchUnitDetail(unit.unitNumber);
    setSelectedUnit(unit);
  };

  const handleCloseDialog = () => {
    setSelectedUnit(null);
    if (searchParams.has('unit')) {
      const next = new URLSearchParams(searchParams);
      next.delete('unit');
      setSearchParams(next, { replace: true });
    }
  };

  const selectedProgress = selectedUnit ? unitProgress[selectedUnit.unitNumber] : undefined;
  const moduleTint = currentModule ? getModulePastelTheme(currentModule.id) : null;

  return (
    <div className="min-h-dvh pb-8">
      {/* Sticky Sub-Header */}
      <header
        className="sticky top-0 z-20 px-4 py-3 backdrop-blur-md"
        style={{
          backgroundColor: 'var(--dock-bg)',
          borderBottom: '1px solid var(--border-subtle)',
        }}
      >
        <div className="max-w-[760px] mx-auto flex flex-col gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/lessons"
              aria-label="Quay lại danh sách chủ đề"
              className="w-11 h-11 -ml-2 rounded-lg flex items-center justify-center shrink-0 transition-colors"
              style={{ color: 'var(--text-primary)' }}
            >
              <ArrowLeft size={20} strokeWidth={1.5} aria-hidden="true" />
            </Link>
            <div className="min-w-0 flex-1">
              <h1 className="text-[17px] md:text-[20px] font-semibold tracking-tight leading-tight truncate">
                {currentModule?.title ?? (loading ? 'Đang tải…' : 'Không tìm thấy chủ đề')}
              </h1>
              {currentModule && (
                <p
                  className="text-xs md:text-[13px] truncate"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {currentModule.viSubtitle}
                </p>
              )}
            </div>
          </div>

          {currentModule && (
            <div className="flex flex-wrap items-center gap-2 pl-1">
              <span
                className="px-2.5 py-1 rounded-full text-xs font-medium tabular-nums"
                style={{
                  backgroundColor: moduleTint?.bg ?? 'var(--bg-elevated)',
                  border: moduleTint ? `1px solid ${moduleTint.border}` : undefined,
                  color: moduleTint?.ink ?? 'var(--text-secondary)',
                }}
              >
                {currentModule.totalVocab} thẻ
              </span>
              <span
                className="px-2.5 py-1 rounded-full text-xs font-medium tabular-nums"
                style={{
                  backgroundColor: moduleTint?.bg ?? 'var(--bg-elevated)',
                  border: moduleTint ? `1px solid ${moduleTint.border}` : undefined,
                  color: moduleTint?.ink ?? 'var(--text-secondary)',
                }}
              >
                {moduleUnits.length} bài
              </span>
              <span
                className="px-2.5 py-1 rounded-full text-xs font-medium tabular-nums"
                style={{
                  backgroundColor:
                    completedCount === moduleUnits.length && moduleUnits.length > 0
                      ? 'var(--success-bg)'
                      : (moduleTint?.bg ?? 'var(--bg-elevated)'),
                  color:
                    completedCount === moduleUnits.length && moduleUnits.length > 0
                      ? 'var(--success-text)'
                      : (moduleTint?.ink ?? 'var(--text-secondary)'),
                  border:
                    completedCount === moduleUnits.length && moduleUnits.length > 0
                      ? '1px solid var(--success-border)'
                      : moduleTint
                        ? `1px solid ${moduleTint.border}`
                        : undefined,
                }}
              >
                {completedCount}/{moduleUnits.length} xong
              </span>
            </div>
          )}
        </div>
      </header>

      {/* Error State */}
      {error && (
        <div className="max-w-[560px] mx-auto px-4 pt-6">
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
              <AlertCircle size={18} strokeWidth={1.5} aria-hidden="true" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadCatalog()}
              className="px-3 min-h-[44px] rounded-lg text-sm font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              Thử lại
            </button>
          </div>
        </div>
      )}

      {/* Not Found State */}
      {!loading && !error && !currentModule && (
        <div className="max-w-[560px] mx-auto px-4 pt-12 text-center space-y-4">
          <p className="text-base font-medium">Không tìm thấy chủ đề này.</p>
          <Link
            to="/lessons"
            className="inline-flex items-center justify-center px-5 min-h-[48px] rounded-lg text-sm font-medium"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-fg)',
            }}
          >
            Quay lại danh sách chủ đề
          </Link>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div className="max-w-[560px] mx-auto px-4 py-8 flex flex-col items-center gap-7">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="w-[232px] h-[108px] rounded-xl animate-pulse"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
              }}
            />
          ))}
        </div>
      )}

      {/* Zig-Zag Winding Path */}
      {!loading && currentModule && moduleUnits.length > 0 && (
        <main aria-label={`Chuỗi bài học ${currentModule.title}`}>
          <ZigZagPath
            moduleId={currentModule.id}
            units={moduleUnits}
            unitProgress={unitProgress}
            recommendedUnitNumber={recommendedUnitNumber}
            onSelectUnit={handleSelectUnit}
          />
        </main>
      )}

      {/* Node Popover / Mobile Bottom Sheet */}
      <ModalDialog
        open={selectedUnit !== null}
        onClose={handleCloseDialog}
        title={selectedUnit ? selectedUnit.title : ''}
        subtitle={
          selectedUnit
            ? `Unit ${selectedUnit.unitNumber} · ${selectedUnit.category}`
            : undefined
        }
        variant="sheet-mobile"
      >
        {selectedUnit && (
          <div className="flex flex-col gap-2.5 pt-2">
            {/* 1. Learn */}
            <button
              type="button"
              onClick={() => {
                const n = selectedUnit.unitNumber;
                handleCloseDialog();
                navigate(`/unit/${n}/learn`);
              }}
              className="w-full min-h-[56px] px-4 py-3 rounded-xl flex items-center gap-3.5 text-left cursor-pointer transition-colors"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: selectedProgress?.learnCompleted
                  ? '1px solid var(--success-border)'
                  : '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <div
                className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: selectedProgress?.learnCompleted
                    ? 'var(--success-bg)'
                    : (moduleTint?.bg ?? 'var(--bg-elevated)'),
                  color: selectedProgress?.learnCompleted
                    ? 'var(--success-text)'
                    : (moduleTint?.ink ?? 'var(--text-primary)'),
                  border: !selectedProgress?.learnCompleted && moduleTint ? `1px solid ${moduleTint.border}` : undefined,
                }}
              >
                <FileText size={20} strokeWidth={1.5} aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-semibold">Học (Bài đọc & Tài nguyên)</div>
                <div
                  className="text-xs flex items-center gap-1 mt-0.5"
                  style={{
                    color: selectedProgress?.learnCompleted
                      ? 'var(--success-text)'
                      : 'var(--text-secondary)',
                  }}
                >
                  {selectedProgress?.learnCompleted ? (
                    <>
                      <Check size={13} strokeWidth={2} aria-hidden="true" />
                      <span>Đã đọc</span>
                    </>
                  ) : (
                    <span>Bắt đầu đọc</span>
                  )}
                </div>
              </div>
              <ChevronRight size={18} strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
            </button>

            {/* 2. Flashcard */}
            <button
              type="button"
              onClick={() => {
                const n = selectedUnit.unitNumber;
                handleCloseDialog();
                navigate(`/unit/${n}/flashcards`);
              }}
              className="w-full min-h-[56px] px-4 py-3 rounded-xl flex items-center gap-3.5 text-left cursor-pointer transition-colors"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: selectedProgress?.flashcardCompleted
                  ? '1px solid var(--success-border)'
                  : '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <div
                className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: selectedProgress?.flashcardCompleted
                    ? 'var(--success-bg)'
                    : (moduleTint?.bg ?? 'var(--bg-elevated)'),
                  color: selectedProgress?.flashcardCompleted
                    ? 'var(--success-text)'
                    : (moduleTint?.ink ?? 'var(--text-primary)'),
                  border: !selectedProgress?.flashcardCompleted && moduleTint ? `1px solid ${moduleTint.border}` : undefined,
                }}
              >
                <Layers size={20} strokeWidth={1.5} aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-semibold">Flashcard Từ vựng</div>
                <div
                  className="text-xs tabular-nums flex items-center gap-1 mt-0.5"
                  style={{
                    color: selectedProgress?.flashcardCompleted
                      ? 'var(--success-text)'
                      : 'var(--text-secondary)',
                  }}
                >
                  {selectedProgress && selectedProgress.flashcardTotalCount > 0 ? (
                    <>
                      {selectedProgress.flashcardCompleted && (
                        <Check size={13} strokeWidth={2} aria-hidden="true" />
                      )}
                      <span>
                        {selectedProgress.flashcardKnownCount}/{selectedUnit.vocabCount} thẻ
                      </span>
                    </>
                  ) : (
                    <span>Luyện {selectedUnit.vocabCount} thẻ</span>
                  )}
                </div>
              </div>
              <ChevronRight size={18} strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
            </button>

            {/* 3. Practice */}
            <button
              type="button"
              onClick={() => {
                const n = selectedUnit.unitNumber;
                handleCloseDialog();
                navigate(`/unit/${n}/practice`);
              }}
              className="w-full min-h-[56px] px-4 py-3 rounded-xl flex items-center gap-3.5 text-left cursor-pointer transition-colors"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: selectedProgress?.practiceCompleted
                  ? '1px solid var(--success-border)'
                  : '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <div
                className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: selectedProgress?.practiceCompleted
                    ? 'var(--success-bg)'
                    : (moduleTint?.bg ?? 'var(--bg-elevated)'),
                  color: selectedProgress?.practiceCompleted
                    ? 'var(--success-text)'
                    : (moduleTint?.ink ?? 'var(--text-primary)'),
                  border: !selectedProgress?.practiceCompleted && moduleTint ? `1px solid ${moduleTint.border}` : undefined,
                }}
              >
                <CheckSquare size={20} strokeWidth={1.5} aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-semibold">Practice (Bài tập sách)</div>
                <div
                  className="text-xs tabular-nums flex items-center gap-1 mt-0.5"
                  style={{
                    color: selectedProgress?.practiceCompleted
                      ? 'var(--success-text)'
                      : 'var(--text-secondary)',
                  }}
                >
                  {selectedProgress && selectedProgress.practiceAttempts > 0 ? (
                    <>
                      {selectedProgress.practiceCompleted && (
                        <Check size={13} strokeWidth={2} aria-hidden="true" />
                      )}
                      <span>Cao nhất: {Math.round(selectedProgress.practiceBestAccuracy)}%</span>
                    </>
                  ) : (
                    <span>{selectedUnit.questionCount} câu hỏi</span>
                  )}
                </div>
              </div>
              <ChevronRight size={18} strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
            </button>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
