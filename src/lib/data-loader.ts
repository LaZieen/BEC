import type { CatalogData, SearchIndexItem, UnitDetail } from '../types/index';

let catalogPromise: Promise<CatalogData> | null = null;
let searchIndexPromise: Promise<SearchIndexItem[]> | null = null;
const unitCache = new Map<number, Promise<UnitDetail>>();

function padUnit(unitNumber: number): string {
  return String(unitNumber).padStart(2, '0');
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Không thể tải dữ liệu (${res.status}): ${url}`);
  }
  return (await res.json()) as T;
}

export async function fetchCatalog(): Promise<CatalogData> {
  if (!catalogPromise) {
    catalogPromise = fetchJson<CatalogData>('/data/catalog.json').catch((err) => {
      catalogPromise = null;
      throw err;
    });
  }
  return catalogPromise;
}

export async function fetchSearchIndex(): Promise<SearchIndexItem[]> {
  if (!searchIndexPromise) {
    searchIndexPromise = fetchJson<SearchIndexItem[]>('/data/search-index.json').catch((err) => {
      searchIndexPromise = null;
      throw err;
    });
  }
  return searchIndexPromise;
}

export async function fetchUnitDetail(unitNumber: number): Promise<UnitDetail> {
  const cached = unitCache.get(unitNumber);
  if (cached) return cached;

  const url = `/data/units/unit-${padUnit(unitNumber)}.json`;
  const promise = fetchJson<UnitDetail>(url).catch((err) => {
    unitCache.delete(unitNumber);
    throw err;
  });
  unitCache.set(unitNumber, promise);
  return promise;
}

export function prefetchUnitDetail(unitNumber: number): void {
  if (unitNumber < 1 || unitNumber > 66) return;
  if (unitCache.has(unitNumber)) return;
  void fetchUnitDetail(unitNumber).catch(() => {
    // Silent prefetch failure; real navigation will surface any error.
  });
}
