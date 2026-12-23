import type { VocabItem } from '@/types';

export interface TextSegment {
  type: 'text' | 'vocab';
  text: string;
  vocab?: VocabItem;
}

interface CompiledPattern {
  pattern: string;
  lower: string;
  vocab: VocabItem;
}

function isWordChar(ch: string | undefined): boolean {
  if (!ch) return false;
  return /[a-zA-Z0-9'-]/.test(ch);
}

/**
 * Strip parenthetical hints (e.g. "(with something)", "(sth)") and leading/trailing quotes
 * so dictionary entries match naturally inside running prose.
 */
export function buildVocabMatchPatterns(term: string): string[] {
  const cleaned = term
    .replace(/\([^)]*\)/g, ' ')
    .replace(/^['"“”‘’]+|['"“”‘’]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const variants = new Set<string>();
  if (cleaned.length >= 2) {
    variants.add(cleaned);
  }

  // Also strip leading infinitive "be " for idioms like "be chained to a desk"
  if (/^be\s+/i.test(cleaned)) {
    const withoutBe = cleaned.replace(/^be\s+/i, '').trim();
    if (withoutBe.length >= 3) {
      variants.add(withoutBe);
    }
  }

  // Strip trailing " ..." ellipsis if present
  if (cleaned.endsWith('...')) {
    const withoutEllipsis = cleaned.slice(0, -3).trim();
    if (withoutEllipsis.length >= 2) {
      variants.add(withoutEllipsis);
    }
  }

  // Strip trailing " someone" / " sth" / " sb" placeholders
  const strippedPlaceholders = cleaned
    .replace(/\b(someone|somebody|something|sth|sb)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (strippedPlaceholders.length >= 3) {
    variants.add(strippedPlaceholders);
  }

  return Array.from(variants);
}

/**
 * Compile sorted vocabulary matchers (longest phrase first to avoid partial shadowing).
 */
export function compileVocabMatchers(vocabulary: VocabItem[]): CompiledPattern[] {
  const seen = new Map<string, CompiledPattern>();

  for (const vocab of vocabulary) {
    const patterns = buildVocabMatchPatterns(vocab.term);
    for (const pattern of patterns) {
      const lower = pattern.toLowerCase();
      if (lower.length < 2) continue;

      const existing = seen.get(lower);
      // Prefer inIndex or richer entry (has definition/context) when two terms share the same match string
      if (!existing) {
        seen.set(lower, { pattern, lower, vocab });
      } else {
        const existingScore =
          (existing.vocab.inIndex ? 2 : 0) +
          (existing.vocab.definition ? 2 : 0) +
          (existing.vocab.context ? 1 : 0);
        const nextScore =
          (vocab.inIndex ? 2 : 0) + (vocab.definition ? 2 : 0) + (vocab.context ? 1 : 0);
        if (nextScore > existingScore) {
          seen.set(lower, { pattern, lower, vocab });
        }
      }
    }
  }

  return Array.from(seen.values()).sort((a, b) => b.lower.length - a.lower.length);
}

/**
 * Split a paragraph into plain text and interactive vocab button segments.
 * Uses longest-match-first, case-insensitive, word-boundary-safe scanning with zero overlaps.
 */
export function segmentParagraphWithVocab(
  paragraph: string,
  compiled: CompiledPattern[]
): TextSegment[] {
  if (!paragraph || compiled.length === 0) {
    return [{ type: 'text', text: paragraph }];
  }

  const lowerPara = paragraph.toLowerCase();
  const occupied = new Uint8Array(paragraph.length);
  const matches: Array<{ start: number; end: number; vocab: VocabItem }> = [];

  for (const item of compiled) {
    let searchFrom = 0;
    const len = item.lower.length;

    while (searchFrom <= lowerPara.length - len) {
      const idx = lowerPara.indexOf(item.lower, searchFrom);
      if (idx === -1) break;

      const end = idx + len;
      searchFrom = idx + 1;

      const beforeChar = idx > 0 ? paragraph[idx - 1] : undefined;
      const afterChar = end < paragraph.length ? paragraph[end] : undefined;

      // Require word boundary (avoid matching inside longer words)
      if (isWordChar(beforeChar) || isWordChar(afterChar)) {
        continue;
      }

      // Skip if overlaps any already-claimed longer term match
      let overlaps = false;
      for (let i = idx; i < end; i++) {
        if (occupied[i] === 1) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;

      for (let i = idx; i < end; i++) {
        occupied[i] = 1;
      }
      matches.push({ start: idx, end, vocab: item.vocab });
    }
  }

  if (matches.length === 0) {
    return [{ type: 'text', text: paragraph }];
  }

  matches.sort((a, b) => a.start - b.start);

  const segments: TextSegment[] = [];
  let cursor = 0;

  for (const m of matches) {
    if (m.start > cursor) {
      segments.push({ type: 'text', text: paragraph.slice(cursor, m.start) });
    }
    segments.push({
      type: 'vocab',
      text: paragraph.slice(m.start, m.end),
      vocab: m.vocab,
    });
    cursor = m.end;
  }

  if (cursor < paragraph.length) {
    segments.push({ type: 'text', text: paragraph.slice(cursor) });
  }

  return segments;
}

/**
 * Highlight target term inside a context quote sentence (used on Flashcard back and Term Inspector).
 */
export function highlightTermInQuote(
  quote: string,
  term: string
): Array<{ text: string; isMatch: boolean }> {
  if (!quote) return [];
  const patterns = buildVocabMatchPatterns(term).sort((a, b) => b.length - a.length);
  const lowerQuote = quote.toLowerCase();

  for (const pattern of patterns) {
    const lowerPat = pattern.toLowerCase();
    let from = 0;
    while (from <= lowerQuote.length - lowerPat.length) {
      const idx = lowerQuote.indexOf(lowerPat, from);
      if (idx === -1) break;
      const end = idx + lowerPat.length;
      const before = idx > 0 ? quote[idx - 1] : undefined;
      const after = end < quote.length ? quote[end] : undefined;
      if (!isWordChar(before) && !isWordChar(after)) {
        const result: Array<{ text: string; isMatch: boolean }> = [];
        if (idx > 0) result.push({ text: quote.slice(0, idx), isMatch: false });
        result.push({ text: quote.slice(idx, end), isMatch: true });
        if (end < quote.length) result.push({ text: quote.slice(end), isMatch: false });
        return result;
      }
      from = idx + 1;
    }
  }

  return [{ text: quote, isMatch: false }];
}

/**
 * Mask target term in a quote sentence for reversed Flashcard recall mode.
 */
export function maskTermInQuote(quote: string, term: string): string {
  const parts = highlightTermInQuote(quote, term);
  return parts.map((p) => (p.isMatch ? '_____' : p.text)).join('');
}
