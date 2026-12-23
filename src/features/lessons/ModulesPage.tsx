import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  BookOpen,
  ChevronRight,
  Layers,
  Search,
  Volume2,
  X,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { fetchCatalog, fetchSearchIndex } from '@/lib/data-loader';
import { getModulePastelTheme } from '@/lib/moduleTheme';
import { isTtsSupported, speakText } from '@/lib/tts';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { ModuleIcon } from '@/components/ui/ModuleIcon';
import { TranslateReveal } from '@/components/ui/TranslateReveal';
import type { CatalogData, SearchIndexItem, UnitProgressState } from '@/types';

const MAX_RESULTS = 60;

function isUnitFullyDone(progress?: UnitProgressState): boolean {
  return Boolean(
    progress &&
      progress.learnCompleted &&
      progress.flashcardCompleted &&
      progress.practiceCompleted,
  );
}

export function ModulesPage() {
  const unitProgress = useAppStore((s) => s.unitProgress);
  const settings = useAppStore((s) => s.settings);

  const [catalog, setCatalog] = useState<CatalogData | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [query, setQuery] = useState('');
  const [searchIndex, setSearchIndex] = useState<SearchIndexItem[] | null>(null);
  const [loadingSearch, setLoadingSearch] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const searchPromiseRef = useRef<Promise<void> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const ttsAvailable = useMemo(() => isTtsSupported(), []);

  const loadCatalog = async () => {
    setLoadingCatalog(true);
    setCatalogError(null);
    try {
      const data = await fetchCatalog();
      setCatalog(data);
    } catch {
      setCatalogError('Không thể tải danh sách chủ đề.');
    } finally {
      setLoadingCatalog(false);
    }
  };

  useEffect(() => {
    void loadCatalog();
  }, []);

  const ensureSearchIndexLoaded = () => {
    if (searchIndex !== null || searchPromiseRef.current) return;
    setLoadingSearch(true);
    setSearchError(null);
    const promise = fetchSearchIndex()
      .then((items) => {
        setSearchIndex(items);
      })
      .catch(() => {
        setSearchError('Không thể tải chỉ mục tìm kiếm.');
      })
      .finally(() => {
        setLoadingSearch(false);
        searchPromiseRef.current = null;
      });
    searchPromiseRef.current = promise;
  };

  const trimmedQuery = query.trim().toLowerCase();
  const isSearching = trimmedQuery.length > 0;

  const filteredModules = useMemo(() => {
    if (!catalog) return [];
    const sorted = [...catalog.modules].sort((a, b) => a.order - b.order);
    if (!trimmedQuery) return sorted;
    return sorted.filter(
      (mod) =>
        mod.title.toLowerCase().includes(trimmedQuery) ||
        mod.viSubtitle.toLowerCase().includes(trimmedQuery),
    );
  }, [catalog, trimmedQuery]);

  const searchResults = useMemo(() => {
    if (!isSearching || !searchIndex) return { items: [], totalMatches: 0 };
    const matchedUnits: SearchIndexItem[] = [];
    const matchedVocab: SearchIndexItem[] = [];
    for (const item of searchIndex) {
      const haystackTerm = item.term.toLowerCase();
      const haystackSub = item.subtitle.toLowerCase();
      if (haystackTerm.includes(trimmedQuery) || haystackSub.includes(trimmedQuery)) {
        if (item.type === 'unit') {
          matchedUnits.push(item);
        } else {
          matchedVocab.push(item);
        }
      }
    }
    const combined = [...matchedUnits, ...matchedVocab];
    return {
      items: combined.slice(0, MAX_RESULTS),
      totalMatches: combined.length,
    };
  }, [isSearching, searchIndex, trimmedQuery]);

  return (
    <div className="max-w-[920px] mx-auto px-4 pt-6 md:pt-10 pb-8 space-y-6">
      {/* Header */}
      <header className="space-y-4">
        <div className="space-y-1">
          <h1 className="text-[22px] md:text-[26px] font-semibold tracking-tight leading-tight">
            Lộ trình học tập
          </h1>
          <p className="text-sm tabular-nums" style={{ color: 'var(--text-secondary)' }}>
            {catalog
              ? `${catalog.modules.length} chủ đề · ${catalog.totalUnits} bài học · ${catalog.totalVocab.toLocaleString('vi-VN')} từ vựng`
              : 'Mở tự do tất cả bài học theo chủ đề'}
          </p>
        </div>

        {/* Search Bar — font-size 16px prevents iOS Safari zoom */}
        <div className="relative">
          <Search
            size={18}
            strokeWidth={1.5}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: 'var(--text-muted)' }}
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onFocus={ensureSearchIndexLoaded}
            onChange={(e) => {
              ensureSearchIndexLoaded();
              setQuery(e.target.value);
            }}
            placeholder="Tìm chủ đề, bài học hoặc từ vựng…"
            aria-label="Tìm chủ đề, bài học hoặc từ vựng"
            className="w-full min-h-[48px] pl-11 pr-12 rounded-xl text-[16px] leading-normal outline-none transition-colors"
            style={{
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
            }}
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="Xóa từ khóa tìm kiếm"
              className="absolute right-1 top-1/2 -translate-y-1/2 w-11 h-11 rounded-lg flex items-center justify-center cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <X size={18} strokeWidth={1.5} aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      {/* Catalog Error */}
      {catalogError && (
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
            <span>{catalogError}</span>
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
      )}

      {/* Search Results View */}
      {isSearching ? (
        <section aria-label="Kết quả tìm kiếm" className="space-y-4">
          {/* Matched Modules if any */}
          {filteredModules.length > 0 && (
            <div className="space-y-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Chủ đề ({filteredModules.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredModules.map((mod) => {
                  const tint = getModulePastelTheme(mod.id);
                  return (
                    <Link
                      key={mod.id}
                      to={`/lessons/${mod.id}`}
                      className="rounded-xl p-3.5 flex items-center gap-3 transition-colors"
                      style={{
                        backgroundColor: tint.bg,
                        border: `1px solid ${tint.border}`,
                      }}
                    >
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
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold truncate">{mod.title}</div>
                        <div className="text-xs truncate" style={{ color: 'var(--text-secondary)' }}>
                          {mod.viSubtitle}
                        </div>
                      </div>
                      <ChevronRight size={16} strokeWidth={1.5} style={{ color: tint.ink }} aria-hidden="true" />
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          {/* Search index loading / error */}
          {loadingSearch && (
            <div className="py-8 text-center text-sm" style={{ color: 'var(--text-secondary)' }}>
              Đang tải chỉ mục từ vựng…
            </div>
          )}

          {searchError && (
            <div
              role="alert"
              className="rounded-xl p-4 flex items-center justify-between gap-3"
              style={{
                backgroundColor: 'var(--error-bg)',
                border: '1px solid var(--error-border)',
                color: 'var(--error-text)',
              }}
            >
              <div className="flex items-center gap-2 text-sm">
                <AlertCircle size={16} strokeWidth={1.5} aria-hidden="true" />
                <span>{searchError}</span>
              </div>
              <button
                type="button"
                onClick={ensureSearchIndexLoaded}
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
          )}

          {/* Units & Vocab results */}
          {!loadingSearch && searchIndex && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2
                  className="text-xs font-semibold uppercase tracking-wider tabular-nums"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Bài học & Từ vựng ({searchResults.totalMatches})
                </h2>
                {searchResults.totalMatches > MAX_RESULTS && (
                  <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    Hiển thị {MAX_RESULTS} kết quả đầu tiên
                  </span>
                )}
              </div>

              {searchResults.items.length === 0 && filteredModules.length === 0 ? (
                <div
                  className="rounded-xl p-8 text-center space-y-2"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <p className="text-sm font-medium">Không tìm thấy kết quả cho &ldquo;{query.trim()}&rdquo;</p>
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Hãy thử từ khóa tiếng Anh ngắn hơn hoặc số bài học.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {searchResults.items.map((item) => {
                    if (item.type === 'unit') {
                      return (
                        <Link
                          key={item.id}
                          to={`/lessons/${item.moduleId}?unit=${item.unitNumber}`}
                          className="rounded-xl p-4 flex items-center justify-between gap-3 transition-colors"
                          style={{
                            backgroundColor: 'var(--bg-canvas)',
                            border: '1px solid var(--border-subtle)',
                          }}
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className="px-2 py-0.5 rounded-full text-[11px] font-medium tabular-nums"
                                style={{
                                  backgroundColor: 'var(--bg-elevated)',
                                  color: 'var(--text-secondary)',
                                }}
                              >
                                Unit {item.unitNumber}
                              </span>
                              <span className="text-sm font-semibold">{item.term}</span>
                            </div>
                            <p className="text-xs truncate" style={{ color: 'var(--text-secondary)' }}>
                              {item.subtitle}
                            </p>
                          </div>
                          <ChevronRight
                            size={18}
                            strokeWidth={1.5}
                            className="shrink-0"
                            style={{ color: 'var(--text-muted)' }}
                            aria-hidden="true"
                          />
                        </Link>
                      );
                    }

                    return (
                      <div
                        key={item.id}
                        className="rounded-xl p-4 space-y-3"
                        style={{
                          backgroundColor: 'var(--bg-canvas)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1.5 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[15px] font-semibold">{item.term}</span>
                              <span
                                className="px-2 py-0.5 rounded-full text-[11px] font-medium tabular-nums"
                                style={{
                                  backgroundColor: 'var(--bg-elevated)',
                                  color: 'var(--text-secondary)',
                                }}
                              >
                                Unit {item.unitNumber}
                                {item.section ? ` · ${item.section}` : ''}
                              </span>
                            </div>
                            <p
                              className="text-xs md:text-sm leading-relaxed"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {item.subtitle}
                            </p>
                            <TranslateReveal
                              viMeaning={item.viMeaning}
                              resetKey={item.id}
                              compact
                            />
                          </div>
                          {ttsAvailable && (
                            <button
                              type="button"
                              onClick={() =>
                                speakText(item.term, settings.ttsAccent, settings.ttsRate)
                              }
                              aria-label={`Phát âm ${item.term}`}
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

                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/unit/${item.unitNumber}/learn`}
                            className="inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded-lg text-xs font-medium"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              color: 'var(--text-primary)',
                              border: '1px solid var(--border-subtle)',
                            }}
                          >
                            <BookOpen size={14} strokeWidth={1.5} aria-hidden="true" />
                            <span>Học bài này</span>
                          </Link>
                          <Link
                            to={`/unit/${item.unitNumber}/flashcards`}
                            className="inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded-lg text-xs font-medium"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              color: 'var(--text-primary)',
                              border: '1px solid var(--border-subtle)',
                            }}
                          >
                            <Layers size={14} strokeWidth={1.5} aria-hidden="true" />
                            <span>Flashcard</span>
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      ) : (
        /* 12 Module Cards Grid */
        <section aria-label="Danh sách chủ đề">
          {loadingCatalog ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="rounded-xl p-4 h-[118px] animate-pulse"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                  }}
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredModules.map((mod) => {
                const completedUnits = mod.unitNumbers.filter((num) =>
                  isUnitFullyDone(unitProgress[num]),
                ).length;
                const totalUnits = mod.unitNumbers.length;
                const tint = getModulePastelTheme(mod.id);

                return (
                  <Link
                    key={mod.id}
                    to={`/lessons/${mod.id}`}
                    className="group rounded-xl p-4 md:p-5 flex flex-col gap-3.5 transition-colors hover:brightness-[0.98]"
                    style={{
                      backgroundColor: tint.bg,
                      border: `1px solid ${tint.border}`,
                    }}
                  >
                    <div className="flex items-start gap-3.5">
                      <div
                        className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: 'var(--bg-canvas)',
                          border: `1px solid ${tint.border}`,
                          color: tint.ink,
                        }}
                      >
                        <ModuleIcon name={mod.iconName} size={22} strokeWidth={1.5} />
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-start justify-between gap-2">
                          <h2 className="text-[16px] font-semibold leading-snug tracking-tight">
                            {mod.title}
                          </h2>
                          <ChevronRight
                            size={18}
                            strokeWidth={1.5}
                            className="shrink-0 mt-0.5 transition-transform group-hover:translate-x-0.5"
                            style={{ color: tint.ink }}
                            aria-hidden="true"
                          />
                        </div>
                        <p className="text-xs md:text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                          {mod.viSubtitle}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div
                        className="flex items-center justify-between gap-2 text-xs tabular-nums"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <span>
                          {totalUnits} bài · {mod.totalVocab} từ
                        </span>
                        <span className="font-medium" style={{ color: tint.ink }}>
                          {completedUnits}/{totalUnits} hoàn thành
                        </span>
                      </div>
                      <ProgressBar
                        value={completedUnits}
                        max={totalUnits}
                        height={4}
                        color={tint.accent}
                        label={`Tiến độ ${mod.title}: ${completedUnits} trên ${totalUnits} bài`}
                      />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
