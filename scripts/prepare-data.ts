import fs from 'node:fs';
import path from 'node:path';
import type {
  CatalogData,
  ModuleSummary,
  PracticeChoiceOption,
  PracticeExercise,
  PracticePairItem,
  PracticeQuestion,
  PracticeQuestionKind,
  SearchIndexItem,
  UnitDetail,
  UnitSection,
  UnitSummary,
  VocabItem,
} from '../src/types/index.js';

interface CuratedQuestionSpec {
  numberLabel: string;
  prompt: string;
  kind: PracticeQuestionKind;
  slots?: string[];
  displayAnswer?: string;
  acceptedAnswers?: string[];
  swapOrderOk?: boolean;
  choices?: PracticeChoiceOption[];
  correctChoice?: string;
  tableHeaders?: string[];
  tableRows?: string[][];
  correctOrder?: string[];
  matchPairs?: PracticePairItem[];
}

interface CuratedExerciseSpec {
  exerciseRef: string;
  instruction: string;
  contextPassage?: string;
  sharedChoices?: PracticeChoiceOption[];
  distractorPool?: string[];
  questions: CuratedQuestionSpec[];
}

interface RawVocab {
  id: string;
  term: string;
  section: string;
  inIndex: boolean;
  definition: string;
  context: string;
}

interface RawExercise {
  exerciseRef: string;
  instruction: string;
  lines: string[];
  answerKey: string[];
}

interface RawUnit {
  unit: number;
  category: string;
  title: string;
  bookTheoryPage: number;
  bookExercisePage: number;
  pdfPages?: number[];
  sections: UnitSection[];
  footnotes?: string[];
  vocabulary?: RawVocab[];
  exercises?: RawExercise[];
  curatedExercises?: CuratedExerciseSpec[];
  overToYou?: string[];
  overToYouSampleAnswer?: string[];
}

interface ModuleMeta {
  id: string;
  title: string;
  viSubtitle: string;
  order: number;
  iconName: string;
}

const MODULE_META_MAP: Record<string, ModuleMeta> = {
  'The Human Dimension': {
    id: 'the-human-dimension',
    title: 'The Human Dimension',
    viSubtitle: 'Nhân sự & Môi trường làm việc',
    order: 1,
    iconName: 'Users',
  },
  Quality: {
    id: 'quality',
    title: 'Quality',
    viSubtitle: 'Quản trị Chất lượng & Tiêu chuẩn',
    order: 2,
    iconName: 'Award',
  },
  'Competitive Strategy': {
    id: 'competitive-strategy',
    title: 'Competitive Strategy',
    viSubtitle: 'Chiến lược Cạnh tranh & Đổi mới',
    order: 3,
    iconName: 'Compass',
  },
  Marketing: {
    id: 'marketing',
    title: 'Marketing',
    viSubtitle: 'Marketing & Thương hiệu',
    order: 4,
    iconName: 'Megaphone',
  },
  Logistics: {
    id: 'logistics',
    title: 'Logistics',
    viSubtitle: 'Chuỗi cung ứng & Logistics',
    order: 5,
    iconName: 'Truck',
  },
  'The Internet and Its Uses': {
    id: 'the-internet-and-its-uses',
    title: 'The Internet and Its Uses',
    viSubtitle: 'Internet, Dữ liệu & Sở hữu trí tuệ',
    order: 6,
    iconName: 'Globe',
  },
  'Company Finance': {
    id: 'company-finance',
    title: 'Company Finance',
    viSubtitle: 'Tài chính Doanh nghiệp & Kế toán',
    order: 7,
    iconName: 'Landmark',
  },
  'Boom and Bust': {
    id: 'boom-and-bust',
    title: 'Boom and Bust',
    viSubtitle: 'Chu kỳ Kinh tế & Biến động',
    order: 8,
    iconName: 'TrendingUp',
  },
  'Corporate Responsibility': {
    id: 'corporate-responsibility',
    title: 'Corporate Responsibility',
    viSubtitle: 'Trách nhiệm Xã hội & Quản trị (CSR)',
    order: 9,
    iconName: 'ShieldCheck',
  },
  'The Global Economy': {
    id: 'the-global-economy',
    title: 'The Global Economy',
    viSubtitle: 'Kinh tế Toàn cầu & Thương mại',
    order: 10,
    iconName: 'Earth',
  },
  'Intercultural Issues': {
    id: 'intercultural-issues',
    title: 'Intercultural Issues',
    viSubtitle: 'Giao tiếp & Làm việc Đa văn hóa',
    order: 11,
    iconName: 'Handshake',
  },
  Writing: {
    id: 'writing',
    title: 'Writing',
    viSubtitle: 'Kỹ năng Viết Tiếng Anh Thương mại',
    order: 12,
    iconName: 'PenTool',
  },
};

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededShuffle<T>(items: T[], seedStr: string): T[] {
  const arr = [...items];
  let seed = hashSeed(seedStr) || 1;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function normalizeAnswer(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u2018\u2019'`]/g, "'")
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[.,;:!?()[\]"]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanText(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .replace(/^['"`]+|['"`]+$/g, '')
    .trim();
}

function normalizeTermBase(term: string): string {
  return term
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/^(to\s+)?(be|get|have|make|take|do|go|use)\s+/i, (match) => {
      // Keep common verb phrases intact unless generic "be "
      return /^be\s+/i.test(match) ? '' : match;
    })
    .replace(/\b(someone|somebody|something|yourself|your|my|his|her|their|our)\b/g, ' ')
    .replace(/[^\w\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractSentences(paragraph: string): string[] {
  const cleaned = paragraph.replace(/\s+/g, ' ').trim();
  const parts = cleaned.split(/(?<=[.!?])\s+(?=['"A-Z0-9])/);
  return parts.map((p) => p.replace(/^['"`\s]+|['"`\s]+$/g, '').trim()).filter(Boolean);
}

function findContextForTerm(term: string, sections: UnitSection[]): { context: string; section: string } | null {
  const candidates: string[] = [];
  const rawLower = term.toLowerCase().replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
  const base = normalizeTermBase(term);
  const words = base.split(/[\s-]+/).filter((w) => w.length >= 3);

  for (const sec of sections) {
    for (const para of sec.paragraphs) {
      for (const sentence of extractSentences(para)) {
        const sLower = sentence.toLowerCase();
        if (rawLower.length >= 3 && sLower.includes(rawLower)) {
          return { context: sentence, section: sec.letter };
        }
        if (base.length >= 4 && sLower.includes(base)) {
          candidates.push(JSON.stringify({ context: sentence, section: sec.letter }));
        } else if (words.length >= 1) {
          const allMatch = words.every((w) => {
            const stem = w.length > 5 ? w.slice(0, w.length - 1) : w;
            return sLower.includes(stem);
          });
          if (allMatch) {
            candidates.push(JSON.stringify({ context: sentence, section: sec.letter }));
          }
        }
      }
    }
  }

  if (candidates.length > 0) {
    return JSON.parse(candidates[0]) as { context: string; section: string };
  }
  return null;
}

function extractInlineDefinition(term: string, context: string): string {
  if (!context) return '';
  const termClean = term.replace(/\([^)]*\)/g, '').trim();
  const escaped = termClean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Look for "term — explanation" or "term - explanation"
  const regex = new RegExp(`\\b${escaped}[s]?\\s*(?:\\u2014|\\u2013|-)\\s+([^.\\n\\u2014;]+)`, 'i');
  const m = context.match(regex);
  if (!m) return '';
  let def = m[1].trim().replace(/^['"`]+|['"`]+$/g, '');
  // Reject fragments that look like continuation of the sentence instead of a gloss
  if (def.length < 4 || def.length > 140) return '';
  // Reject obvious false matches like "about 60 hours a week but I enjoy my job"
  if (/\b(but i|and i|when we|so i|i work|i enjoy)\b/i.test(def)) return '';
  def = def.replace(/[,;:]+$/, '').trim();
  return def.charAt(0).toUpperCase() + def.slice(1);
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

interface EnViEntry {
  en: string;
  vi: string;
}

function loadVocabEnViDictionary(): Record<string, EnViEntry> {
  const dictPath = path.resolve('data/vocab_en_vi.json');
  if (!fs.existsSync(dictPath)) {
    return {};
  }
  try {
    return JSON.parse(fs.readFileSync(dictPath, 'utf8')) as Record<string, EnViEntry>;
  } catch {
    return {};
  }
}

const VOCAB_EN_VI_MAP = loadVocabEnViDictionary();

interface ExerciseOverride {
  instruction?: string;
  lines?: string[];
  answerKey?: string[];
  choiceOptions?: Record<string, string>;
}

function loadExerciseOverrides(): Record<string, ExerciseOverride> {
  const overridePath = path.resolve('data/exercise_overrides.json');
  if (!fs.existsSync(overridePath)) {
    return {};
  }
  try {
    return JSON.parse(fs.readFileSync(overridePath, 'utf8')) as Record<string, ExerciseOverride>;
  } catch {
    return {};
  }
}

const EXERCISE_OVERRIDES = loadExerciseOverrides();

const DROPPED_OCR_VOCAB_IDS = new Set([
  'u01-v34', // split fragment "into practice" (merged into u01-v33)
  'u32-v53', // split fragment "bring"
  'u44-v40', // split fragment "asse"
  'u47-v54', // split fragment "consumer bor"
  'u47-v55', // split fragment "rowing"
  'u51-v47', // split fragment "friendly. (Eco"
  'u51-v49', // split fragment "recycled. Household"
  'u55-v43', // split fragment "countries (lDCs"
  'u66-v08', // split fragment "On the other"
]);

const VOCAB_TERM_FIXES: Record<string, string> = {
  'u01-v33': 'putting ideas into practice',
  'u24-v11': 'expansion',
  'u24-v19': 'four Cs',
  'u29-v31': 'under licence',
  'u31-v12': 'logistical challenge',
  'u31-v32': 'supply chain management',
  'u31-v34': 'upgrade',
  'u31-v46': "word combinations with 'logistical'",
  'u31-v49': 'waste electrical and electronic equipment (WEEE)',
  'u32-v40': 'non-core',
  'u32-v44': 'information technology (IT)',
  'u32-v48': 'business process outsourcing (BPO)',
  'u32-v52': 'marketing',
  'u33-v02': 'apps',
  'u33-v33': 'video-on-demand (VOD)',
  'u33-v34': 'wireless LAN (local area network)',
  'u33-v43': 'GPS (Global Positioning System)',
  'u33-v44': 'computing power',
  'u34-v57': 'blogs',
  'u34-v64': 'user-friendliness',
  'u44-v39': 'return on assets (ROA)',
  'u49-v33': 'win new business',
  'u51-v14': 'effluent',
  'u52-v03': 'capture',
  'u55-v40': 'industrialized countries or advanced economies',
  'u55-v42': 'developing countries or less-developed countries (LDCs)',
  'u55-v48': 'GDP and GNI',
  'u55-v49': 'GDP (Gross Domestic Product)',
  'u55-v50': 'GNI (Gross National Income)',
  'u55-v51': 'GNP (Gross National Product)',
  'u55-v53': 'free movement of capital',
  'u56-v02': 'capital flows',
  'u56-v31': 'foreign direct investment (FDI)',
  'u56-v34': 'capital flows — inflows and outflows',
  'u56-v39': 'International Monetary Fund (IMF)',
  'u57-v31': 'World Trade Organization (WTO)',
  'u57-v34': 'EEA (European Economic Area)',
  'u57-v37': 'GAFTA (Greater Arab Free Trade Area)',
  'u57-v41': 'World Trade Organization (WTO)',
  'u65-v35': 'In second place come(s)...',
};

function sanitizeVocabTerm(id: string, rawTerm: string): string {
  if (VOCAB_TERM_FIXES[id]) return VOCAB_TERM_FIXES[id];
  return rawTerm
    .replace(/^[•·\s]+|[•·\s]+$/g, '')
    .replace(/\s+\.?[•·]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isUsableVocabularyExample(example: string, term: string): boolean {
  const value = example.replace(/\s+/g, ' ').trim();
  if (value.length < 12) return false;
  if (/[|_]{2,}|\.{3,}|\b(?:dialog|only|AmE|BrE)\b|\bvo\.\.w/i.test(value)) return false;
  if (/\b(?:comes|come)\s*\.\.\./i.test(value)) return false;
  if (/^[•·\s]*[a-z]\s+[^ ]+$/i.test(value)) return false;
  if (value.toLowerCase() === term.toLowerCase()) return false;
  return true;
}

function createVocabularyExample(term: string, definition: string): string {
  const cleanTerm = term.replace(/[()]/g, '').trim();
  const lower = cleanTerm.toLowerCase();
  const verbLike = /^(be |have |make |take |give |keep |let |set |work |manage |use |avoid |build |create |develop |follow |hand |look |put |run |show |support |track |write |adapt |delegate |consult |empower |impose |motivate |rebalance|downshift|distribute|discriminate|defend|implement|measure|outsource|segment|target|negotiate|invest|comply|monitor|recruit|retain|train|launch|produce|reduce|increase|improve|identify|analyze|assess|communicate|coordinate|deliver|escalate|finance|forecast|prioritize|resolve|review|schedule|share|supervise|validate)\b/.test(lower);
  const adjectiveLike = /(?:able|al|ful|ic|ive|ous|ary|ent|ant|ist|less|like)$/.test(lower) && !/\s/.test(lower);
  if (verbLike) return `The company decided to ${cleanTerm} its approach after reviewing the results.`;
  if (adjectiveLike) return `The manager described the new process as ${cleanTerm} and suitable for the team.`;
  return `The team used ${cleanTerm} when planning the next business project.`;
}

function cleanVocabulary(rawUnit: RawUnit): VocabItem[] {
  const sectionTitleMap = new Map<string, string>();
  const sectionTitlesLower = new Set<string>();
  for (const sec of rawUnit.sections) {
    sectionTitleMap.set(sec.letter, sec.title);
    sectionTitlesLower.add(sec.title.toLowerCase().trim());
  }

  const rawList = rawUnit.vocabulary ?? [];
  // 1. Filter dropped OCR split fragments & clean bullets/typos, then deduplicate case-insensitively
  const byTerm = new Map<string, RawVocab>();
  for (const item of rawList) {
    if (item.id && DROPPED_OCR_VOCAB_IDS.has(item.id)) continue;
    const term = sanitizeVocabTerm(item.id || '', item.term);
    if (!term) continue;
    const key = term.toLowerCase();
    const existing = byTerm.get(key);
    if (!existing) {
      byTerm.set(key, { ...item, term });
    } else {
      const pickNew =
        (item.inIndex && !existing.inIndex) ||
        (item.inIndex === existing.inIndex &&
          (item.definition.length + item.context.length) >
            (existing.definition.length + existing.context.length));
      if (pickNew) {
        byTerm.set(key, {
          ...item,
          term,
          definition: item.definition || existing.definition,
          context: item.context || existing.context,
        });
      } else {
        byTerm.set(key, {
          ...existing,
          definition: existing.definition || item.definition,
          context: existing.context || item.context,
        });
      }
    }
  }

  const deduped = [...byTerm.values()];
  const allTermsLower = deduped.map((v) => v.term.toLowerCase());
  const indexedTermsLower = deduped.filter((v) => v.inIndex).map((v) => v.term.toLowerCase());

  // 2. Filter OCR section-heading leaks and noisy sub-fragments
  const filtered = deduped.filter((item) => {
    const lower = item.term.toLowerCase();
    // Drop leaked section headings that aren't in the index and have no definition/context
    if (!item.inIndex && !item.definition && !item.context && sectionTitlesLower.has(lower)) {
      return false;
    }
    if (!item.inIndex && !item.definition && !item.context && /^\d+$/.test(lower)) {
      return false;
    }
    // Drop "Theory X and Theory Y" style combined section heading leaks
    if (!item.inIndex && !item.definition && !item.context && lower.includes(' and ')) {
      for (const st of sectionTitlesLower) {
        if (st.includes(lower) || lower.includes(st)) return false;
      }
    }
    // Drop table-column half-word sub-fragments when an indexed compound term in the same unit already covers it
    // (unless it already has a dedicated curated dictionary entry in VOCAB_EN_VI_MAP)
    if (!item.inIndex && !(item.id && VOCAB_EN_VI_MAP[item.id])) {
      const poolToCheck = item.definition.trim() ? indexedTermsLower : allTermsLower;
      const isSubFragment = poolToCheck.some((other) => {
        if (other === lower || other.length <= lower.length) return false;
        const regex = new RegExp(`(^|[\\s\\-/])${escapeRegExp(lower)}($|[\\s\\-/])`, 'i');
        return regex.test(other);
      });
      if (isSubFragment) return false;
    }
    // Drop stray single-letter or 2-char non-acronym noise when not in index
    if (!item.inIndex && !item.definition && item.term.length <= 2) {
      return false;
    }
    return true;
  });

  // 3. Enrich context and definition, assign sectionTitle
  return filtered.map((item, idx) => {
    let section = item.section || rawUnit.sections[0]?.letter || 'A';
    let context = item.context.trim();
    let definition = item.definition.trim();

    if (!context) {
      const found = findContextForTerm(item.term, rawUnit.sections);
      if (found) {
        context = found.context;
        if (item.section === 'A' && found.section !== 'A') {
          section = found.section;
        }
      }
    } else {
      context = context.replace(/^['"`]+|['"`]+$/g, '').trim();
    }

    if (!definition && context) {
      definition = extractInlineDefinition(item.term, context);
    }

    if (!isUsableVocabularyExample(context, item.term)) {
      context = createVocabularyExample(item.term, definition);
    }

    const sectionTitle = sectionTitleMap.get(section) ?? rawUnit.sections[0]?.title ?? '';
    const id = item.id || `u${String(rawUnit.unit).padStart(2, '0')}-v${String(idx + 1).padStart(2, '0')}`;
    const curated = VOCAB_EN_VI_MAP[id];
    const finalDefinition = curated?.en?.trim() || definition;
    const finalViMeaning = curated?.vi?.trim() || '';

    return {
      id,
      unitNumber: rawUnit.unit,
      term: item.term,
      section,
      sectionTitle,
      inIndex: Boolean(item.inIndex),
      definition: finalDefinition,
      viMeaning: finalViMeaning || undefined,
      context,
    };
  });
}

function findRelatedVocabIds(answerText: string, vocab: VocabItem[]): string[] {
  const normAns = normalizeAnswer(answerText);
  if (!normAns) return [];
  const matches: string[] = [];
  for (const v of vocab) {
    const base = normalizeTermBase(v.term);
    if (base.length < 3) continue;
    const regex = new RegExp(`(^|\\s)${escapeRegExp(base)}(\\s|$)`, 'i');
    if (regex.test(normAns) || normAns === normalizeAnswer(v.term)) {
      matches.push(v.id);
    }
  }
  return matches.slice(0, 5);
}

function buildWordBankChips(
  expectedSlots: string[],
  otherAnswers: string[],
  vocab: VocabItem[],
  seedStr: string
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const slot of expectedSlots) {
    const clean = slot.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  }

  const targetDistractors = expectedSlots.length >= 2 ? 4 : 5;
  const expectedLowers = expectedSlots.map((s) => s.trim().toLowerCase()).filter(Boolean);
  const answerIsNumeric = expectedSlots.every((s) => /^\d+$/.test(s.trim()));
  const candidatePool: string[] = [];

  const isCleanDistractor = (raw: string): string | null => {
    const clean = raw
      .replace(/\([^)]*\)/g, '')
      .replace(/^[•·\s]+|[•·\s]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!clean || clean.length > 42) return null;
    if (clean.length < 2 && !answerIsNumeric) return null;
    if (!answerIsNumeric && /^\d+$/.test(clean)) return null;
    if (/[•·|,/;]/.test(clean)) return null;
    const low = clean.toLowerCase();
    // Avoid distractor fragments that are substrings of any expected answer
    if (expectedLowers.some((ans) => ans.length > low.length && ans.includes(low) && low.length >= 3)) {
      return null;
    }
    if (seen.has(low)) return null;
    return clean;
  };

  for (const other of otherAnswers) {
    const clean = isCleanDistractor(other);
    if (clean) candidatePool.push(clean);
  }
  // Prefer indexed unit vocab before non-indexed vocab
  const sortedVocab = [...vocab].sort((a, b) => Number(b.inIndex) - Number(a.inIndex));
  for (const v of sortedVocab) {
    const clean = isCleanDistractor(v.term);
    if (clean) candidatePool.push(clean);
  }

  const shuffledPool = seededShuffle(candidatePool, seedStr + '-dist');
  let added = 0;
  for (const cand of shuffledPool) {
    const key = cand.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cand);
    added++;
    if (added >= targetDistractors) break;
  }

  return seededShuffle(result, seedStr + '-chips');
}

function normalizeInstructionDup(lines: string[], instruction: string): string[] {
  return resolveFullInstruction(lines, instruction).remainingLines;
}

function resolveFullInstruction(
  rawLines: string[],
  rawInstruction: string
): { fullInstruction: string; remainingLines: string[] } {
  const trimmedLines = (rawLines ?? []).map((l) => l.trim()).filter(Boolean);
  let full = (rawInstruction ?? '').trim();

  let idx = 0;
  if (
    trimmedLines.length > 0 &&
    full &&
    normalizeAnswer(trimmedLines[0]) === normalizeAnswer(full)
  ) {
    idx = 1;
  } else if (!full && trimmedLines.length > 0) {
    full = trimmedLines[0];
    idx = 1;
  }

  while (idx < trimmedLines.length) {
    const next = trimmedLines[idx];
    // Never swallow numbered items, standalone numbers, bullets, or email/table headers
    if (
      /^(?:\(\d{1,2}\)|\d{1,2}(?:[.)]|\s|$))/.test(next) ||
      /^[•·]/.test(next) ||
      /^(?:From|To|Subject|Date|Across|Down|ASSETS|LIABILITIES)\b/i.test(next) ||
      /^[A-Z0-9\s&'()-]{4,}$/.test(next)
    ) {
      break;
    }

    const lacksTerminalPunct = full.length > 0 && !/[.?!:)"']$/.test(full);
    const hasUnclosedParen =
      (full.match(/\(/g) ?? []).length > (full.match(/\)/g) ?? []).length;
    const looksLikeRubricContinuation =
      /^(?:opposite\b|[A-D](?:,\s*[A-D])*\s+and\s+[A-D]\s+opposite\b|[A-D]\s+opposite\b|underlined\b|grammatical context\b|more than once\b|The first one has been done|You can use|Pay attention to|Use some|Use two|\(The other half|\(You can use)/i.test(
        next
      );

    if (lacksTerminalPunct || hasUnclosedParen || looksLikeRubricContinuation) {
      full = `${full} ${next}`.replace(/\s+/g, ' ').trim();
      idx++;
      continue;
    }

    break;
  }

  return {
    fullInstruction: full,
    remainingLines: trimmedLines.slice(idx),
  };
}

function cleanPromptFormatting(rawPrompt: string): string {
  return rawPrompt
    .replace(/^[·•]\s*/, '')
    .replace(/(_{2,})\s*(?:\.\s*){2,}/g, '$1 .')
    .replace(/(?:\.\s*){2,}(_{2,})/g, '$1')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeGapFillPrompt(prompt: string): string {
  let normalized = cleanPromptFormatting(prompt)
    .replace(/_{2,}\s*(?:\.+\s*)+/g, '_____')
    .replace(/(?:\.+\s*)+_{2,}/g, '_____')
    .replace(/(?:\.{2,}|…)/g, '_____')
    .replace(/_{2,}/g, '_____')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/([,.;:!?])(?=[A-Za-z])/g, '$1 ')
    .replace(/([A-Za-z])\s+(['’])\s*([A-Za-z])/g, '$1$2$3')
    .replace(/\s+/g, ' ')
    .trim();

  const adjacentBlankRuns = /(?:\s*_____\s*){2,}/g;
  normalized = normalized.replace(adjacentBlankRuns, ' _____ ');
  return normalized.replace(/\s+/g, ' ').trim();
}

function countPromptBlanks(prompt: string): number {
  return (prompt.match(/_{3,}/g) ?? []).length;
}

function repairGapFillPrompt(prompt: string, expectedSlotCount: number): string {
  if (expectedSlotCount <= 0) return prompt;
  let repaired = normalizeGapFillPrompt(prompt);
  const found = countPromptBlanks(repaired);

  if (found > expectedSlotCount) {
    let remaining = expectedSlotCount;
    repaired = repaired.replace(/_{3,}/g, () => {
      if (remaining > 0) {
        remaining--;
        return '_____';
      }
      return '';
    });
    repaired = repaired
      .replace(/_____\s*[.;,]?\s*_____?/g, '_____')
      .replace(/\s+([,.;:!?])/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
  }

  const missing = expectedSlotCount - countPromptBlanks(repaired);
  if (missing > 0) {
    const additions = Array.from({ length: missing }, () => '_____').join(' and ');
    repaired = `${repaired.replace(/[.;,:!?]+$/g, '').trim()} ${additions}`.trim();
  }
  return repaired;
}

function isGapFillInstruction(instruction: string): boolean {
  return /\b(?:complete|fill(?: in)?|gaps?|expressions? from|appropriate forms?|missing)\b/i.test(
    instruction
  ) && !/\b(?:match|replace|underlined|table|crossword|classify|categorize)\b/i.test(instruction);
}

function expandInlineSequentialNumbers(lines: string[]): string[] {
  const expanded: string[] = [];
  for (const raw of lines) {
    // Only split lines that contain 2+ sequential inline numbers like "... 2 One way ... 3 About ..."
    // without parentheses around the digits
    if (/\s+2\s+[A-Z"']/.test(raw) && /\s+3\s+[A-Z"']/.test(raw) && !/\(\d+\)/.test(raw)) {
      const parts = raw.split(
        /\s+(?=\d{1,2}\s+[A-Z"'](?!(?:January|February|March|April|May|June|July|August|September|October|November|December)\b))/
      );
      for (const p of parts) {
        if (p.trim()) expanded.push(p.trim());
      }
    } else {
      expanded.push(raw);
    }
  }
  return expanded;
}

function isInlineMarkerExercise(lines: string[], expectedLabels: string[]): boolean {
  const numericLabels = expectedLabels.filter((l) => /^\d+$/.test(l));
  if (numericLabels.length < 2) return false;
  const joined = lines.join(' ');
  let inlineCount = 0;
  for (const num of numericLabels) {
    const markerRe = new RegExp(`\\(${escapeRegExp(num)}\\)`);
    if (markerRe.test(joined)) inlineCount++;
  }
  if (inlineCount < 2) return false;
  // Detect when markers appear inside running prose/dialogue/ads (not strictly 1 per line at line start)
  const midLineMatches = joined.match(/\S\s+\(\d{1,2}\)\s+/g) ?? [];
  return midLineMatches.length >= 1 || inlineCount >= 2;
}

function extractInlineMarkerPrompts(
  lines: string[],
  expectedLabels: string[],
  fullInstruction: string
): { prompts: Map<string, string>; usedInlineCloze: boolean } {
  const found = new Map<string, string>();
  const numericLabels = expectedLabels.filter((l) => /^\d+$/.test(l));
  if (numericLabels.length === 0) return { prompts: found, usedInlineCloze: false };

  const joined = lines.join('\n');
  const isReplaceOrMatch = /\b(?:replace|match|underlined|referring|which|relate)\b/i.test(
    fullInstruction
  );
  const isGapCompletion =
    !isReplaceOrMatch && /\b(?:complete|fill|gaps?|expressions? from)\b/i.test(fullInstruction);

  // Split joined text into logical sentences / speaker turns / lines while keeping markers intact
  const rawSegments = joined
    .split(/\n(?=[A-Z][a-z]+:\s|[•·]\s|a\s+[A-Z]|b\s+[A-Z]|c\s+[A-Z])|(?<=[.?!])\s+(?=[A-Z"'(\d])|\n+/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  for (const num of numericLabels) {
    const markerRe = new RegExp(`\\(${escapeRegExp(num)}\\)`);
    let seg = rawSegments.find((s) => markerRe.test(s));
    if (!seg) continue;

    // Also attach context if this sentence has a heading/speaker prefix on the exact same logical block
    let formatted = seg;

    // Case 1: gap-fill "(num) _____" or "_____ (num)" -> replace with a single blank "_____"
    const markerWithBlank = new RegExp(
      `\\(${escapeRegExp(num)}\\)\\s*(?:_{2,}[\\s_.]*)+|(?:_{2,}\\s*)+\\(${escapeRegExp(num)}\\)`
    );
    if (markerWithBlank.test(formatted)) {
      formatted = formatted.replace(markerWithBlank, '_____ ');
    } else if (isGapCompletion) {
      formatted = formatted.replace(markerRe, '_____');
    }

    // Remove stray non-target "(other)" inline markers from prompt so the learner focuses strictly on target (num)
    const cleanNonTarget = isReplaceOrMatch
      ? formatted.replace(/\s*\((\d{1,2})\)\s*/g, (_m, d: string) =>
          d === num ? ` (${d}) ` : ' '
        )
      : formatted.replace(/\s*\((\d{1,2})\)\s*/g, ' ');

    // Keep clean sentence without trailing orphan space or punctuation glitches
    const finalPrompt = cleanPromptFormatting(
      cleanNonTarget
        .replace(/\(\s*\)/g, '')
        .replace(/\s+([,.;:?!])/g, '$1')
        .replace(/\s+/g, ' ')
    );

    // If a single long sentence still wraps across multiple lines (like 3.1 job ad "(2) ... (3) ... (4) ..."),
    // slice a clean window centered on the target marker when other markers were originally packed in the same sentence
    let displayPrompt = finalPrompt;
    const origOtherMarkers = [...seg.matchAll(/\((\d{1,2})\)/g)]
      .map((m) => m[1])
      .filter((d) => d !== num);
    if (origOtherMarkers.length >= 2 && isReplaceOrMatch && finalPrompt.length > 105) {
      const targetToken = `(${num})`;
      const idx = seg.indexOf(targetToken);
      if (idx !== -1) {
        // Find next marker after targetToken to trim cleanly
        const afterText = seg.slice(idx + targetToken.length);
        const nextMarkerMatch = afterText.match(/\s*\(\d{1,2}\)\s*/);
        const beforeText = seg.slice(0, idx);
        const prevMarkerMatches = [...beforeText.matchAll(/\s*\(\d{1,2}\)\s*/g)];
        const startOffset =
          prevMarkerMatches.length > 0
            ? (prevMarkerMatches[prevMarkerMatches.length - 1].index ?? 0) +
              prevMarkerMatches[prevMarkerMatches.length - 1][0].length
            : 0;
        const endOffset =
          nextMarkerMatch && nextMarkerMatch.index !== undefined
            ? idx + targetToken.length + nextMarkerMatch.index
            : seg.length;

        const prefixWords = beforeText
          .slice(startOffset)
          .replace(/\(\d{1,2}\)/g, '')
          .trim();
        const phraseAfter = seg
          .slice(idx + targetToken.length, endOffset)
          .replace(/\(\d{1,2}\)/g, '')
          .trim();

        const lead = startOffset > 0 ? '… ' : '';
        const trail = endOffset < seg.length ? ' …' : '';
        displayPrompt = cleanPromptFormatting(
          `${lead}${prefixWords ? `${prefixWords} ` : ''}(${num}) ${phraseAfter}${trail}`.replace(
            /\s+([,.;:?!])/g,
            '$1'
          )
        );
      }
    }

    // For gap-fill with multiple blanks inside one sentence (e.g., 3.2, 8.1, 46.1), keep target blank as _____ and mask other markers cleanly
    if (isGapCompletion && origOtherMarkers.length >= 1) {
      // Rebuild from seg so target is clearly marked as _____ while neighboring (n) become [n]
      let gapPrompt = seg;
      const targetBlankRe = new RegExp(
        `\\(${escapeRegExp(num)}\\)\\s*(?:_{2,}[\\s_.]*)+|(?:_{2,}\\s*)+\\(${escapeRegExp(num)}\\)`
      );
      if (targetBlankRe.test(gapPrompt)) {
        gapPrompt = gapPrompt.replace(targetBlankRe, ' _____ ');
      } else {
        gapPrompt = gapPrompt.replace(markerRe, ' _____ ');
      }
      // Replace remaining other "(k) _____" with clean "[k]" label so prompt has ONLY 1 blank slot!
      gapPrompt = gapPrompt
        .replace(/\((\d{1,2})\)\s*(?:_{2,})/g, '[$1]')
        .replace(/(?:_{2,})\s*\((\d{1,2})\)/g, '[$1]')
        .replace(/\((\d{1,2})\)/g, '[$1]');
      displayPrompt = cleanPromptFormatting(gapPrompt.replace(/\s+([,.;:?!])/g, '$1'));
    }

    found.set(num, displayPrompt);
  }

  return {
    prompts: found,
    usedInlineCloze: found.size > 0,
  };
}

function parseNumberedPrompts(
  lines: string[],
  instruction: string
): { intro: string[]; prompts: Map<string, string> } {
  const { remainingLines } = resolveFullInstruction(lines, instruction);
  const filtered = expandInlineSequentialNumbers(remainingLines);
  const intro: string[] = [];
  const prompts = new Map<string, string>();
  let currentKey: string | null = null;
  let currentBuf: string[] = [];
  let seenFirstNumber = false;

  const flush = () => {
    if (currentKey !== null) {
      const cleaned = cleanPromptFormatting(currentBuf.join(' '));
      if (cleaned) {
        prompts.set(currentKey, cleaned);
      }
    }
    currentKey = null;
    currentBuf = [];
  };

  for (let idx = 0; idx < filtered.length; idx++) {
    const line = filtered[idx];
    // Stop on trailing "Over to you" prompt leaked at bottom
    if (/^(Think about your job|Over to you)/i.test(line) && seenFirstNumber) {
      break;
    }
    // Stop on Options: header in matching exercises
    if (/^(Options|Statements|Responses|Definitions|Endings):?$/i.test(line) && seenFirstNumber) {
      break;
    }
    // Standalone explicit letter option line e.g. "(a) ..." or "a) ..." ends numbered prompts
    if (seenFirstNumber && /^(?:\([a-j]\)|[a-j]\))\s+/.test(line)) {
      break;
    }
    // Strictly LOWERCASE "a ..." followed by "b ..." nearby (never match capital "I ..." or "A ...")
    if (
      seenFirstNumber &&
      /^[a-j]\s+\S/.test(line) &&
      prompts.size >= 3 &&
      !/^a\s+(?:lot|few|little|number|range|great|big|good|new|company|car|team|sense|way|regular|series|high|low|large|small|short|long)\b/.test(
        line
      )
    ) {
      const nextLine = filtered[idx + 1] ?? '';
      if (/^[b-k]\s+\S/.test(nextLine) || line.startsWith('a ')) {
        if (
          !line.startsWith('a ') ||
          filtered.slice(idx + 1, idx + 4).some((nl) => /^b\s+\S/.test(nl))
        ) {
          break;
        }
      }
    }

    const m = line.match(/^(?:\((\d{1,2})\)|(\d{1,2})[.)]?)(?:\s+(.*))?$/);
    if (m) {
      const num = m[1] || m[2];
      const rest = m[3] || '';
      const n = Number(num);
      // Avoid treating years, ages or quantities like "30 per cent" as question numbers
      const looksLikeQuantity = /^(?:per\s*cent|%|years?|months?|weeks?|days?|hours?|million|billion)\b/i.test(
        rest.trim()
      );
      if (n >= 1 && n <= 30 && !looksLikeQuantity) {
        if (currentKey !== null && Number(num) === 1 && prompts.has('1')) {
          currentBuf.push(line);
          continue;
        }
        flush();
        seenFirstNumber = true;
        currentKey = num;
        if (rest) currentBuf.push(rest);
        continue;
      }
    }

    if (!seenFirstNumber) {
      // Remove corrupted OCR handwriting example token like "vo..w.ed,"
      intro.push(line.replace(/\bvo\.\.w\.ed,?/gi, '→ [Example: valued]'));
    } else {
      currentBuf.push(line.replace(/\bvo\.\.w\.ed,?/gi, '→ [Example: valued]'));
    }
  }
  flush();

  return { intro, prompts };
}

function parseLetterOptions(lines: string[]): Map<string, string> {
  const options = new Map<string, string>();
  let inOptionsArea = false;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (/^Options:?$/i.test(line)) {
      inOptionsArea = true;
      continue;
    }
    const m = line.match(/^(?:\(([a-j])\)|([a-j])\)|([a-j]))\s+(.+)$/);
    if (m) {
      const letter = (m[1] || m[2] || m[3]).toLowerCase();
      const text = m[4].trim();
      // Only accept if explicitly marked with parens, inside Options area, or looks like option prose
      const isMarked = Boolean(m[1] || m[2]);
      if (isMarked || inOptionsArea || (letter >= 'a' && letter <= 'j' && options.size > 0) || letter === 'a') {
        if (!options.has(letter) && text.length >= 2) {
          options.set(letter, text);
          inOptionsArea = true;
        }
      }
    }
  }

  return options;
}

function extractReferencedSectionOptions(
  instruction: string,
  sections: UnitSection[],
  expectedLetters: string[]
): Map<string, string> {
  const references = [...instruction.matchAll(/\b([A-C])\s+opposite\b/gi)].map((m) => m[1].toUpperCase());
  const expected = [...new Set(expectedLetters.map((letter) => letter.toLowerCase()))].sort();
  const options = new Map<string, string>();

  for (const reference of references) {
    const section = sections.find((candidate) => candidate.letter.toUpperCase() === reference);
    if (!section) continue;
    for (const paragraph of section.paragraphs) {
      const starts = [...paragraph.matchAll(/(?:^|\s)([a-j])\s+/gi)].map((match) => ({
        letter: match[1].toLowerCase(),
        index: (match.index ?? 0) + match[0].length - match[0].length + (match[0].startsWith(' ') ? 1 : 0),
      }));
      for (const first of starts) {
        if (first.letter !== expected[0]) continue;
        const sequence = expected.map((letter) => starts.find((candidate) => candidate.letter === letter && candidate.index >= first.index));
        if (sequence.some((candidate) => !candidate)) continue;
        const selected = sequence as Array<{ letter: string; index: number }>;
        for (let i = 0; i < selected.length; i += 1) {
          const start = selected[i].index + 2;
          const end = selected[i + 1]?.index ?? paragraph.length;
          const text = paragraph.slice(start, end).replace(/\s+/g, ' ').trim();
          if (text.length >= 2) options.set(selected[i].letter, text);
        }
        if (options.size >= Math.min(3, expected.length)) break;
      }
      if (options.size >= Math.min(3, expected.length)) break;
    }
    if (options.size >= Math.min(3, expected.length)) break;
  }

  return options;
}

function parseCompactLetterPairs(answerKey: string[]): Array<{ num: string; letter: string }> | null {
  const pairs: Array<{ num: string; letter: string }> = [];
  let matchedCompactLine = false;

  for (const raw of answerKey) {
    // Fix OCR "s a" -> "5 a"
    const line = raw
      .trim()
      .replace(/\bs\s+([a-j])\b/gi, '5 $1')
      .replace(/^l\s+/i, '1 ');
    if (!line) continue;

    // Check if the entire line consists of (num letter) pairs (or stray lone digit OCR quirk like "1 2 a 3 b 4 g")
    const stripped = line.replace(/\b\d{1,2}\s+[a-j]\b/gi, '').replace(/\b\d{1,2}\b/g, '').trim();
    if (stripped.length > 0) return null;

    const regex = /\b(\d{1,2})\s+([a-j])\b/gi;
    let countOnLine = 0;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(line)) !== null) {
      pairs.push({ num: m[1], letter: m[2].toLowerCase() });
      countOnLine++;
    }
    if (countOnLine >= 2) matchedCompactLine = true;
  }

  if (pairs.length >= 2 && (matchedCompactLine || pairs.length === answerKey.length)) {
    return pairs;
  }
  return null;
}

function parseTrueFalsePairs(
  answerKey: string[]
): { pairs: Array<{ num: string; label: string; norm: string; raw: string }>; hasNotGiven: boolean } | null {
  const pairs: Array<{ num: string; label: string; norm: string; raw: string }> = [];
  let hasNotGiven = false;

  for (const rawLine of answerKey) {
    const line = rawLine.trim().replace(/^l\s+/i, '1 ');
    if (!line) continue;

    // Multi-column T/F like "1 true 5 true" or "2 true 6 false"
    const multiMatches = [...line.matchAll(/\b(\d{1,2})\s+(true|false|not given|t|f)\b/gi)];
    if (multiMatches.length >= 2) {
      for (const mm of multiMatches) {
        const val = mm[2].toLowerCase();
        const norm = val === 't' ? 'true' : val === 'f' ? 'false' : val;
        if (norm === 'not given') hasNotGiven = true;
        pairs.push({
          num: mm[1],
          label: norm === 'true' ? 'True' : norm === 'false' ? 'False' : 'Not given',
          norm,
          raw: `${norm === 'true' ? 'True' : norm === 'false' ? 'False' : 'Not given'}`,
        });
      }
      continue;
    }

    // Single T/F with optional explanation e.g. "1 False: It fined the auditors..."
    const single = line.match(/^(\d{1,2})[.)]?\s+(true|false|not given)\b(.*)$/i);
    if (single) {
      const norm = single[2].toLowerCase();
      if (norm === 'not given') hasNotGiven = true;
      const tail = single[3].trim();
      const label = norm === 'true' ? 'True' : norm === 'false' ? 'False' : 'Not given';
      pairs.push({
        num: single[1],
        label,
        norm,
        raw: tail ? `${label}${tail}` : label,
      });
      continue;
    }

    return null;
  }

  return pairs.length >= 2 ? { pairs, hasNotGiven } : null;
}

function parseAnswerSlots(answer: string, prompt: string): {
  expectedSlots: string[];
  acceptedAnswers: string[];
} {
  const cleaned = answer.trim();
  const accepted = new Set<string>();
  accepted.add(normalizeAnswer(cleaned));

  // Slash alternatives like "admin / paperwork" or "red tape / bureaucracy"
  if (/\s\/\s|\//.test(cleaned) && !/https?:\/\//.test(cleaned)) {
    const slashParts = cleaned
      .split('/')
      .map((s) => s.trim())
      .filter(Boolean);
    if (slashParts.length >= 2 && slashParts.every((p) => p.length <= 45)) {
      for (const p of slashParts) accepted.add(normalizeAnswer(p));
      return {
        expectedSlots: [slashParts[0]],
        acceptedAnswers: [...accepted],
      };
    }
  }

  // Comma-separated answers like "rewarding, stimulating" or "Originality, creativity"
  if (cleaned.includes(',')) {
    const commaParts = cleaned
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (
      commaParts.length >= 2 &&
      commaParts.length <= 4 &&
      commaParts.every((p) => p.split(/\s+/).length <= 5)
    ) {
      // A comma-separated answer may fill one phrase blank or multiple explicit blanks.
      const blankGroups = countPromptBlanks(prompt);
      accepted.add(normalizeAnswer(commaParts.join(' ')));
      accepted.add(normalizeAnswer(commaParts.join(', ')));
      if (commaParts.length === 2) {
        accepted.add(normalizeAnswer(`${commaParts[1]}, ${commaParts[0]}`));
        accepted.add(normalizeAnswer(`${commaParts[1]} ${commaParts[0]}`));
      }
      // If prompt only shows 1 or 0 blanks, still allow either individual or ordered slots
      if (blankGroups === 1 && commaParts.length === 2) {
        accepted.add(normalizeAnswer(commaParts[0]));
        accepted.add(normalizeAnswer(commaParts[1]));
      }
      return {
        expectedSlots: commaParts,
        acceptedAnswers: [...accepted],
      };
    }
  }

  return {
    expectedSlots: [cleaned],
    acceptedAnswers: [...accepted],
  };
}

function parseCrossword(
  rawUnit: RawUnit,
  ex: RawExercise,
  vocab: VocabItem[]
): PracticeExercise | null {
  const joinedAk = ex.answerKey.join(' ').trim();
  if (!/\bAcross\b/i.test(joinedAk) || !/\bDown\b/i.test(joinedAk)) return null;

  // Parse answers under Across and Down
  const tokens = joinedAk.split(/\b(Across|Down)\b/i).map((t) => t.trim()).filter(Boolean);
  const items: Array<{ dir: 'Across' | 'Down'; num: string; answer: string }> = [];
  let dir: 'Across' | 'Down' | null = null;

  const parseDirChunk = (d: 'Across' | 'Down', chunk: string) => {
    const matches = [...chunk.matchAll(/(\d{1,2})\s+([a-zA-Z][a-zA-Z\s'-]*?)(?=\s+\d{1,2}\s+|$)/g)];
    for (const m of matches) {
      const ans = m[2].trim();
      if (ans) items.push({ dir: d, num: m[1], answer: ans });
    }
  };

  for (const tok of tokens) {
    if (/^Across$/i.test(tok)) {
      dir = 'Across';
    } else if (/^Down$/i.test(tok)) {
      dir = 'Down';
    } else if (dir) {
      parseDirChunk(dir, tok);
    }
  }

  if (items.length === 0) return null;

  // Parse clues by direction from ex.lines
  const clues = new Map<string, string>();
  let lineDir: 'Across' | 'Down' | null = null;
  let curClueKey: string | null = null;
  let curClueBuf: string[] = [];
  const flushClue = () => {
    if (curClueKey) {
      clues.set(curClueKey, curClueBuf.join(' ').replace(/\s+/g, ' ').trim());
    }
    curClueKey = null;
    curClueBuf = [];
  };

  for (const line of normalizeInstructionDup(ex.lines, ex.instruction)) {
    if (/^Across$/i.test(line)) {
      flushClue();
      lineDir = 'Across';
      continue;
    }
    if (/^Down$/i.test(line)) {
      flushClue();
      lineDir = 'Down';
      continue;
    }
    if (!lineDir) continue;
    const cm = line.match(/^(\d{1,2})\s+(.*)$/);
    if (cm) {
      flushClue();
      curClueKey = `${lineDir}-${cm[1]}`;
      curClueBuf.push(cm[2]);
    } else if (curClueKey) {
      curClueBuf.push(line);
    }
  }
  flushClue();

  const allAnswers = items.map((i) => i.answer);
  const questions: PracticeQuestion[] = items.map((it, idx) => {
    const qId = `u${String(rawUnit.unit).padStart(2, '0')}-${ex.exerciseRef}-q${idx + 1}`;
    const clue = clues.get(`${it.dir}-${it.num}`);
    const prompt = clue ? `${it.dir} ${it.num}: ${clue}` : `${it.dir} ${it.num}`;
    const sharedClues = !clue ? normalizeInstructionDup(ex.lines, ex.instruction).join('\n') : undefined;
    return {
      id: qId,
      unitNumber: rawUnit.unit,
      exerciseRef: ex.exerciseRef,
      numberLabel: `${it.dir === 'Across' ? 'A' : 'D'}${it.num}`,
      instruction: ex.instruction,
      contextPassage: sharedClues,
      prompt,
      kind: 'word_bank',
      displayAnswer: it.answer,
      acceptedAnswers: [normalizeAnswer(it.answer)],
      expectedSlots: [it.answer],
      wordBankChips: buildWordBankChips([it.answer], allAnswers, vocab, qId),
      relatedVocabIds: findRelatedVocabIds(it.answer, vocab),
    };
  });

  return {
    exerciseRef: ex.exerciseRef,
    instruction: ex.instruction,
    questions,
  };
}

function buildCuratedExercise(
  rawUnit: RawUnit,
  spec: CuratedExerciseSpec,
  vocab: VocabItem[]
): PracticeExercise {
  const unitPad = String(rawUnit.unit).padStart(2, '0');
  const poolFromExercise: string[] = [...(spec.distractorPool ?? [])];
  for (const q of spec.questions) {
    for (const s of q.slots ?? []) {
      const primary = s.split(/\s*\/\s*/)[0]?.trim();
      if (primary && !/[,;|]/.test(primary)) poolFromExercise.push(primary);
    }
  }

  const questions: PracticeQuestion[] = spec.questions.map((q, idx) => {
    const label = String(q.numberLabel || idx + 1);
    const qId = `u${unitPad}-${spec.exerciseRef}-q${idx + 1}`;
    const baseInstruction = spec.instruction.trim();
    const sharedPassage = spec.contextPassage?.trim() || undefined;

    if (q.kind === 'choice') {
      const choices = q.choices ?? spec.sharedChoices ?? [];
      const correctVal = (q.correctChoice ?? q.displayAnswer ?? '').trim();
      const matchedOpt = choices.find(
        (c) =>
          normalizeAnswer(c.value) === normalizeAnswer(correctVal) ||
          normalizeAnswer(c.label) === normalizeAnswer(correctVal)
      );
      const canonicalVal = matchedOpt ? matchedOpt.value : correctVal;
      const displayAns =
        q.displayAnswer?.trim() ||
        (matchedOpt ? matchedOpt.label : correctVal);

      return {
        id: qId,
        unitNumber: rawUnit.unit,
        exerciseRef: spec.exerciseRef,
        numberLabel: label,
        instruction: baseInstruction,
        contextPassage: sharedPassage,
        prompt: q.prompt.trim(),
        kind: 'choice',
        displayAnswer: displayAns,
        acceptedAnswers: [
          normalizeAnswer(canonicalVal),
          ...(q.acceptedAnswers ?? []).map(normalizeAnswer),
        ],
        expectedSlots: [canonicalVal],
        wordBankChips: [],
        choices,
        relatedVocabIds: findRelatedVocabIds(displayAns, vocab),
      };
    }

    if (q.kind === 'table_fill') {
      const rawSlots = (q.slots ?? []).map((s) => s.trim()).filter(Boolean);
      const primarySlots = rawSlots.map((s) => s.split(/\s*\/\s*/)[0].trim());
      const altExclusions = rawSlots.flatMap((s) =>
        s.split(/\s*\/\s*/).map((a) => a.trim().toLowerCase())
      );
      const filteredPool = poolFromExercise.filter(
        (p) => !altExclusions.includes(p.trim().toLowerCase())
      );
      const filteredVocab = vocab.filter(
        (v) => !altExclusions.includes(v.term.trim().toLowerCase())
      );
      const chips = buildWordBankChips(primarySlots, filteredPool, filteredVocab, qId);
      const displayAns = q.displayAnswer?.trim() || rawSlots.join(', ');

      return {
        id: qId,
        unitNumber: rawUnit.unit,
        exerciseRef: spec.exerciseRef,
        numberLabel: label,
        instruction: baseInstruction,
        contextPassage: sharedPassage,
        prompt: q.prompt.trim() || baseInstruction,
        kind: 'table_fill',
        displayAnswer: displayAns,
        acceptedAnswers: [normalizeAnswer(primarySlots.join(', '))],
        expectedSlots: rawSlots,
        wordBankChips: chips,
        tableHeaders: q.tableHeaders ?? [],
        tableRows: q.tableRows ?? [],
        relatedVocabIds: findRelatedVocabIds(rawSlots.join(' '), vocab),
      };
    }

    if (q.kind === 'ordering') {
      const correctOrder = (q.correctOrder ?? []).map((s) => s.trim()).filter(Boolean);
      let shuffled = seededShuffle(correctOrder, `${qId}-order`);
      if (
        correctOrder.length >= 2 &&
        shuffled.every((item, i) => item === correctOrder[i])
      ) {
        shuffled = [...shuffled.slice(1), shuffled[0]];
      }
      const displayAns =
        q.displayAnswer?.trim() ||
        correctOrder.map((line, i) => `${i + 1}. ${line}`).join('\n');

      return {
        id: qId,
        unitNumber: rawUnit.unit,
        exerciseRef: spec.exerciseRef,
        numberLabel: label,
        instruction: baseInstruction,
        contextPassage: sharedPassage,
        prompt: q.prompt.trim(),
        kind: 'ordering',
        displayAnswer: displayAns,
        acceptedAnswers: [],
        expectedSlots: [],
        wordBankChips: [],
        orderingItems: shuffled,
        correctOrder,
        relatedVocabIds: findRelatedVocabIds(correctOrder.join(' '), vocab),
      };
    }

    if (q.kind === 'pair_match') {
      const pairs = (q.matchPairs ?? []).map((p) => ({
        left: p.left.trim(),
        right: p.right.trim(),
      }));
      const rights = pairs.map((p) => p.right);
      let shuffledRights = seededShuffle(rights, `${qId}-pairs`);
      if (
        rights.length >= 2 &&
        shuffledRights.every((item, i) => item === rights[i])
      ) {
        shuffledRights = [...shuffledRights.slice(1), shuffledRights[0]];
      }
      const displayAns =
        q.displayAnswer?.trim() ||
        pairs.map((p) => `${p.left} ${p.right}`).join(', ');

      return {
        id: qId,
        unitNumber: rawUnit.unit,
        exerciseRef: spec.exerciseRef,
        numberLabel: label,
        instruction: baseInstruction,
        contextPassage: sharedPassage,
        prompt: q.prompt.trim() || baseInstruction,
        kind: 'pair_match',
        displayAnswer: displayAns,
        acceptedAnswers: [],
        expectedSlots: [],
        wordBankChips: [],
        matchPairs: pairs,
        shuffledRights,
        relatedVocabIds: findRelatedVocabIds(displayAns, vocab),
      };
    }

    if (q.kind === 'self_check') {
      const displayAns = q.displayAnswer?.trim() || (q.slots ?? []).join(', ');
      return {
        id: qId,
        unitNumber: rawUnit.unit,
        exerciseRef: spec.exerciseRef,
        numberLabel: label,
        instruction: baseInstruction,
        contextPassage: sharedPassage,
        prompt: q.prompt.trim(),
        kind: 'self_check',
        displayAnswer: displayAns,
        acceptedAnswers: displayAns ? [normalizeAnswer(displayAns)] : [],
        expectedSlots: [],
        wordBankChips: [],
        relatedVocabIds: findRelatedVocabIds(displayAns, vocab),
      };
    }

    // Default: word_bank
    const rawSlots = (q.slots ?? []).map((s) => s.trim()).filter(Boolean);
    const primarySlots: string[] = [];
    const altAccepted = new Set<string>();
    const altExclusionSet = new Set<string>();

    for (const s of rawSlots) {
      const parts = s.split(/\s*\/\s*/).map((p) => p.trim()).filter(Boolean);
      if (parts.length > 0) {
        primarySlots.push(parts[0]);
        for (const p of parts) {
          altExclusionSet.add(p.toLowerCase());
          if (rawSlots.length === 1) altAccepted.add(normalizeAnswer(p));
        }
      }
    }

    altAccepted.add(normalizeAnswer(primarySlots.join(', ')));
    altAccepted.add(normalizeAnswer(primarySlots.join(' ')));
    if (q.displayAnswer) altAccepted.add(normalizeAnswer(q.displayAnswer));
    for (const extra of q.acceptedAnswers ?? []) {
      altAccepted.add(normalizeAnswer(extra));
      altExclusionSet.add(extra.trim().toLowerCase());
    }
    if (primarySlots.length === 2 && (q.swapOrderOk || /_{3,}\s*(?:and|or|,)\s*_{3,}/i.test(q.prompt))) {
      altAccepted.add(normalizeAnswer(`${primarySlots[1]}, ${primarySlots[0]}`));
      altAccepted.add(normalizeAnswer(`${primarySlots[1]} ${primarySlots[0]}`));
    }

    const filteredPool = poolFromExercise.filter(
      (p) => !altExclusionSet.has(p.trim().toLowerCase())
    );
    const filteredVocab = vocab.filter(
      (v) => !altExclusionSet.has(v.term.trim().toLowerCase())
    );

    const displayAns = q.displayAnswer?.trim() || rawSlots.join(', ');
    return {
      id: qId,
      unitNumber: rawUnit.unit,
      exerciseRef: spec.exerciseRef,
      numberLabel: label,
      instruction: baseInstruction,
      contextPassage: sharedPassage,
      prompt: q.prompt.trim(),
      kind: 'word_bank',
      displayAnswer: displayAns,
      acceptedAnswers: [...altAccepted].filter(Boolean),
      expectedSlots: primarySlots,
      wordBankChips: buildWordBankChips(primarySlots, filteredPool, filteredVocab, qId),
      swapOrderOk: q.swapOrderOk,
      relatedVocabIds: findRelatedVocabIds(displayAns, vocab),
    };
  });

  return {
    exerciseRef: spec.exerciseRef,
    instruction: spec.instruction.trim(),
    contextPassage: spec.contextPassage?.trim() || undefined,
    questions,
  };
}

function parseExercise(rawUnit: RawUnit, rawEx: RawExercise, vocab: VocabItem[]): PracticeExercise {
  const override = EXERCISE_OVERRIDES[rawEx.exerciseRef];
  const ex: RawExercise = override
    ? {
        exerciseRef: rawEx.exerciseRef,
        instruction: override.instruction ?? rawEx.instruction,
        lines: override.lines ?? rawEx.lines,
        answerKey: override.answerKey ?? rawEx.answerKey,
      }
    : rawEx;

  const unitPad = String(rawUnit.unit).padStart(2, '0');
  const ak = (ex.answerKey ?? []).map((l) => l.trim()).filter(Boolean);
  const { fullInstruction, remainingLines: cleanLines } = resolveFullInstruction(
    ex.lines ?? [],
    ex.instruction
  );
  const normalizedEx: RawExercise = { ...ex, instruction: fullInstruction };

  // Special case: Crosswords
  const crossword = parseCrossword(rawUnit, normalizedEx, vocab);
  if (crossword) return crossword;

  // 1. Compact letter-matching keys (e.g. "1 g 2 e 3 b 4 a", "5 d 6 c 7 f")
  const compactPairs = parseCompactLetterPairs(ak);
  if (compactPairs) {
    const labels = compactPairs.map((p) => p.num);
    const useInlineFirst = isInlineMarkerExercise(cleanLines, labels);
    const { intro, prompts } = useInlineFirst
      ? { intro: cleanLines, prompts: new Map<string, string>() }
      : parseNumberedPrompts(cleanLines, fullInstruction);
    const inlineFallback = extractInlineMarkerPrompts(cleanLines, labels, fullInstruction);
    for (const [k, v] of inlineFallback.prompts) {
      if (useInlineFirst || !prompts.has(k)) prompts.set(k, v);
    }

    const letterOpts = parseLetterOptions(cleanLines);
    const referencedOptions = extractReferencedSectionOptions(
      fullInstruction,
      rawUnit.sections,
      [...new Set(compactPairs.map((pair) => pair.letter))]
    );
    const choiceOptions = new Map(letterOpts);
    for (const [letter, text] of referencedOptions) {
      if (!choiceOptions.has(letter)) choiceOptions.set(letter, text);
    }
    for (const [letter, text] of Object.entries(override?.choiceOptions ?? {})) {
      choiceOptions.set(letter.toLowerCase(), text);
    }
    const optionLinePattern = /^\s*(?:\(([a-j])\)|([a-j])\))\s+.+$/i;
    const isOptionSourceLine = (line: string) =>
      /^\s*options:?\s*$/i.test(line) || optionLinePattern.test(line);
    const contentLines = cleanLines.filter((line) => !isOptionSourceLine(line));
    const allLetters = [...new Set([...choiceOptions.keys(), ...compactPairs.map((p) => p.letter)])].sort();
    const choices: PracticeChoiceOption[] = allLetters.map((l) => ({
      value: l,
      label: choiceOptions.has(l) ? `${l} — ${choiceOptions.get(l)}` : l.toUpperCase(),
    }));

    const missingAny = compactPairs.some((p) => !prompts.has(p.num));
    const sharedPassage =
      inlineFallback.usedInlineCloze || missingAny || choiceOptions.size === 0
        ? contentLines.join('\n')
        : intro.length > 0 && !/^Stems:?$/i.test(intro[0])
          ? intro.filter((line) => !isOptionSourceLine(line)).join('\n')
          : undefined;

    const questions: PracticeQuestion[] = compactPairs.map((pair) => {
      const qId = `u${unitPad}-${ex.exerciseRef}-q${pair.num}`;
      const prompt = prompts.get(pair.num) || `Vị trí (${pair.num}) trong đoạn văn bên trên`;
      const fullText = choiceOptions.get(pair.letter);
      return {
        id: qId,
        unitNumber: rawUnit.unit,
        exerciseRef: ex.exerciseRef,
        numberLabel: pair.num,
        instruction: fullInstruction,
        contextPassage: sharedPassage,
        prompt,
        kind: 'choice',
        displayAnswer: fullText ? `${pair.letter} — ${fullText}` : pair.letter,
        acceptedAnswers: [pair.letter.toLowerCase()],
        expectedSlots: [pair.letter.toLowerCase()],
        wordBankChips: [],
        choices,
        relatedVocabIds: fullText ? findRelatedVocabIds(fullText, vocab) : [],
      };
    });

    return {
      exerciseRef: ex.exerciseRef,
      instruction: fullInstruction,
      contextPassage: sharedPassage,
      questions,
    };
  }

  // 2. True / False / Not given keys
  const tf = parseTrueFalsePairs(ak);
  if (tf) {
    const { intro, prompts } = parseNumberedPrompts(cleanLines, fullInstruction);
    const choices: PracticeChoiceOption[] = [
      { label: 'True', value: 'true' },
      { label: 'False', value: 'false' },
    ];
    if (tf.hasNotGiven) {
      choices.push({ label: 'Not given', value: 'not given' });
    }
    const missingAny = tf.pairs.some((p) => !prompts.has(p.num));
    const sharedPassage = missingAny
      ? cleanLines.join('\n')
      : intro.length > 0
        ? intro.join('\n')
        : undefined;

    // Sort by numeric order so 1, 2, 3, 4, 5, 6, 7 display neatly
    const sorted = [...tf.pairs].sort((a, b) => Number(a.num) - Number(b.num));
    const questions: PracticeQuestion[] = sorted.map((item) => {
      const qId = `u${unitPad}-${ex.exerciseRef}-q${item.num}`;
      return {
        id: qId,
        unitNumber: rawUnit.unit,
        exerciseRef: ex.exerciseRef,
        numberLabel: item.num,
        instruction: fullInstruction,
        contextPassage: sharedPassage,
        prompt: prompts.get(item.num) || `Nhận định (${item.num}) trong bài tập bên trên`,
        kind: 'choice',
        displayAnswer: item.raw,
        acceptedAnswers: [item.norm],
        expectedSlots: [item.norm],
        wordBankChips: [],
        choices,
        relatedVocabIds: [],
      };
    });

    return {
      exerciseRef: ex.exerciseRef,
      instruction: fullInstruction,
      contextPassage: sharedPassage,
      questions,
    };
  }

  // 3. Categorization like "creatives: 2, 3, 6 suits: 1, 4, 5"
  if (ak.length === 1 && /^([a-zA-Z\s-]+):\s*([\d,\s]+)\s+([a-zA-Z\s-]+):\s*([\d,\s]+)$/.test(ak[0])) {
    const cm = ak[0].match(/^([a-zA-Z\s-]+):\s*([\d,\s]+)\s+([a-zA-Z\s-]+):\s*([\d,\s]+)$/)!;
    const cat1 = cm[1].trim();
    const nums1 = cm[2].split(',').map((s) => s.trim()).filter(Boolean);
    const cat2 = cm[3].trim();
    const nums2 = cm[4].split(',').map((s) => s.trim()).filter(Boolean);
    const choices: PracticeChoiceOption[] = [
      { label: cat1, value: normalizeAnswer(cat1) },
      { label: cat2, value: normalizeAnswer(cat2) },
    ];
    const items: Array<{ num: string; cat: string }> = [
      ...nums1.map((n) => ({ num: n, cat: cat1 })),
      ...nums2.map((n) => ({ num: n, cat: cat2 })),
    ].sort((a, b) => Number(a.num) - Number(b.num));
    const { intro, prompts } = parseNumberedPrompts(cleanLines, fullInstruction);
    const sharedPassage = intro.length > 0 ? intro.join('\n') : cleanLines.join('\n');

    const questions: PracticeQuestion[] = items.map((it) => {
      const qId = `u${unitPad}-${ex.exerciseRef}-q${it.num}`;
      return {
        id: qId,
        unitNumber: rawUnit.unit,
        exerciseRef: ex.exerciseRef,
        numberLabel: it.num,
        instruction: fullInstruction,
        contextPassage: sharedPassage,
        prompt: prompts.get(it.num) || `Phân loại mục (${it.num}) trong danh sách bên trên`,
        kind: 'choice',
        displayAnswer: it.cat,
        acceptedAnswers: [normalizeAnswer(it.cat)],
        expectedSlots: [normalizeAnswer(it.cat)],
        wordBankChips: [],
        choices,
        relatedVocabIds: findRelatedVocabIds(it.cat, vocab),
      };
    });

    return {
      exerciseRef: ex.exerciseRef,
      instruction: fullInstruction,
      contextPassage: sharedPassage,
      questions,
    };
  }

  // 4. Open / Sample answers or Complex Table / Pipe answers
  const isSample =
    ak.length > 0 &&
    /^(?:\(sample answers?\)|sample answers?:?|possible answers?:?|suggested answers?:?|the real outcome)/i.test(
      ak[0]
    );
  const hasTablePipe = ak.some((l) => l.includes('|'));
  const hasWordFamilyHeader =
    ak.length > 0 && /^(Noun|Verb|Adjective|Adverb|Strengths)\s+(Verb|Noun|Adjective|Adverb|Weaknesses)/i.test(ak[0]);
  const isNonNumberedBlock =
    ak.length > 0 && !/^(?:\d{1,2}|l|[a-k])[.)]?\s+/i.test(ak[0]);

  if (isSample || hasTablePipe || hasWordFamilyHeader || isNonNumberedBlock) {
    const bodyAk = isSample ? ak.slice(1) : ak;
    const { intro, prompts } = parseNumberedPrompts(cleanLines, fullInstruction);
    const numberedAk = new Map<string, string>();
    let curNum: string | null = null;
    for (const line of bodyAk) {
      const m = line.match(/^(\d{1,2})[.)]?\s+(.+)$/);
      if (m) {
        curNum = m[1];
        numberedAk.set(curNum, m[2].trim());
      } else if (curNum) {
        numberedAk.set(curNum, `${numberedAk.get(curNum)} ${line}`.trim());
      }
    }

    const sharedPassage =
      intro.length > 0 ? intro.join('\n') : cleanLines.length > 0 ? cleanLines.join('\n') : undefined;

    if (numberedAk.size >= 2 && !hasTablePipe) {
      const questions: PracticeQuestion[] = [...numberedAk.entries()].map(([num, ans]) => {
        const qId = `u${unitPad}-${ex.exerciseRef}-q${num}`;
        return {
          id: qId,
          unitNumber: rawUnit.unit,
          exerciseRef: ex.exerciseRef,
          numberLabel: num,
          instruction: fullInstruction,
          contextPassage: sharedPassage,
          prompt: prompts.get(num) || `Trả lời câu (${num}) dựa vào nội dung bên trên`,
          kind: 'self_check',
          displayAnswer: ans,
          acceptedAnswers: [normalizeAnswer(ans)],
          expectedSlots: [],
          wordBankChips: [],
          relatedVocabIds: findRelatedVocabIds(ans, vocab),
        };
      });
      return {
        exerciseRef: ex.exerciseRef,
        instruction: fullInstruction,
        contextPassage: sharedPassage,
        questions,
      };
    }

    // Single structured self-check question
    const fullAnswer = ak.join('\n');
    const qId = `u${unitPad}-${ex.exerciseRef}-q1`;
    return {
      exerciseRef: ex.exerciseRef,
      instruction: fullInstruction,
      contextPassage: cleanLines.length > 0 ? cleanLines.join('\n') : undefined,
      questions: [
        {
          id: qId,
          unitNumber: rawUnit.unit,
          exerciseRef: ex.exerciseRef,
          numberLabel: '1',
          instruction: fullInstruction,
          contextPassage: cleanLines.length > 0 ? cleanLines.join('\n') : undefined,
          prompt: fullInstruction || 'Hoàn thành bài tập và đối chiếu đáp án',
          kind: 'self_check',
          displayAnswer: fullAnswer,
          acceptedAnswers: [],
          expectedSlots: [],
          wordBankChips: [],
          relatedVocabIds: findRelatedVocabIds(fullAnswer, vocab),
        },
      ],
    };
  }

  // 5. Standard numbered (and optional a/b/c sub-items) vocab / gap-fill / replacement
  const parsedItems: Array<{ label: string; answer: string }> = [];
  for (const rawLine of ak) {
    // Fix OCR "4 talent pool s Talent management" -> "4 talent pool 5 Talent management"
    const line = rawLine
      .trim()
      .replace(/^l\s+/i, '1 ')
      .replace(/^(\d\s+.+?)\s+s\s+([A-Z][a-z])/g, '$1 5 $2');
    if (!line) continue;

    // Handle multi-column short numeric answers like "1 intangible 5 service"
    const multiNum = [...line.matchAll(/(\d{1,2})\s+([a-zA-Z][a-zA-Z\s'-]*?)(?=\s+\d{1,2}\s+|$)/g)];
    if (multiNum.length >= 2 && /^\d{1,2}\s+/.test(line)) {
      for (const mm of multiNum) {
        parsedItems.push({ label: mm[1], answer: mm[2].trim() });
      }
      continue;
    }

    // Handle two-column lettered answers like "a Cash g 188" or "b Securities h Land"
    const twoColLetter = line.match(/^([a-f])\s+(.+?)\s+([g-n])\s+(.+)$/);
    if (twoColLetter) {
      parsedItems.push({ label: twoColLetter[1], answer: twoColLetter[2].trim() });
      parsedItems.push({ label: twoColLetter[3], answer: twoColLetter[4].trim() });
      continue;
    }

    const numMatch = line.match(/^(\d{1,2})[.)]?\s+(.+)$/);
    if (numMatch) {
      parsedItems.push({ label: numMatch[1], answer: numMatch[2].trim() });
      continue;
    }
    const letterMatch = line.match(/^([a-n])[.)]?\s+(.+)$/);
    if (letterMatch) {
      parsedItems.push({ label: letterMatch[1], answer: letterMatch[2].trim() });
      continue;
    }
    // Continuation of previous answer
    if (parsedItems.length > 0) {
      parsedItems[parsedItems.length - 1].answer += ` ${line}`;
    } else {
      parsedItems.push({ label: '1', answer: line });
    }
  }

  // Sort numeric labels naturally, or single-letter labels a..n alphabetically
  const allNumeric = parsedItems.every((p) => /^\d+$/.test(p.label));
  const allAlpha = parsedItems.every((p) => /^[a-z]$/.test(p.label));
  if (allNumeric) {
    parsedItems.sort((a, b) => Number(a.label) - Number(b.label));
  } else if (allAlpha && parsedItems.length >= 4) {
    parsedItems.sort((a, b) => a.label.localeCompare(b.label));
  }

  const expectedLabels = parsedItems.map((p) => p.label);
  const useInlineFirst =
    allNumeric && isInlineMarkerExercise(cleanLines, expectedLabels);
  const { intro, prompts } = useInlineFirst
    ? { intro: cleanLines, prompts: new Map<string, string>() }
    : parseNumberedPrompts(cleanLines, fullInstruction);
  const inlineExtracted = extractInlineMarkerPrompts(
    cleanLines,
    expectedLabels,
    fullInstruction
  );
  for (const [k, v] of inlineExtracted.prompts) {
    if (useInlineFirst || !prompts.has(k)) {
      prompts.set(k, v);
    }
  }

  // Include solved example #1 note in intro if answerKey starts at #2 and #1 was parsed
  const hasSolvedExampleOne =
    allNumeric &&
    parsedItems.length > 0 &&
    parsedItems[0].label === '2' &&
    prompts.has('1');
  const effectiveIntro = [...intro];
  if (hasSolvedExampleOne) {
    effectiveIntro.push(`Ví dụ mẫu (Câu 1): ${prompts.get('1')}`);
  }

  const missingAnyPrompt = parsedItems.some((p) => !prompts.has(p.label));
  const sharedPassage =
    inlineExtracted.usedInlineCloze || missingAnyPrompt
      ? cleanLines.length > 0
        ? cleanLines.join('\n')
        : undefined
      : effectiveIntro.length > 0
        ? effectiveIntro.join('\n')
        : undefined;

  const allShortAnswers = parsedItems.map((p) => p.answer).filter((a) => a.length <= 45);
  const letterOpts = parseLetterOptions(cleanLines);

  const questions: PracticeQuestion[] = parsedItems.map((item, idx) => {
    const qId = `u${unitPad}-${ex.exerciseRef}-q${item.label || idx + 1}`;
    let prompt =
      prompts.get(item.label) || `Hoàn thành vị trí (${item.label}) dựa vào ngữ cảnh bài tập bên trên`;
    const ansClean = item.answer.replace(/\s+/g, ' ').trim();
    if (isGapFillInstruction(fullInstruction)) {
      const parsedAnswer = parseAnswerSlots(ansClean, prompt);
      prompt = repairGapFillPrompt(prompt, parsedAnswer.expectedSlots.length);
    }
    const wordCount = ansClean.split(/\s+/).length;
    const isLong = ansClean.length > 65 || wordCount > 9;

    // Single-letter answer pointing to an option in lines
    if (/^[a-j]$/i.test(ansClean) && letterOpts.size >= 2) {
      const choices: PracticeChoiceOption[] = [...letterOpts.entries()].map(([k, v]) => ({
        value: k,
        label: `${k} — ${v}`,
      }));
      return {
        id: qId,
        unitNumber: rawUnit.unit,
        exerciseRef: ex.exerciseRef,
        numberLabel: item.label,
        instruction: fullInstruction,
        contextPassage: sharedPassage,
        prompt,
        kind: 'choice',
        displayAnswer: letterOpts.has(ansClean.toLowerCase())
          ? `${ansClean.toLowerCase()} — ${letterOpts.get(ansClean.toLowerCase())}`
          : ansClean,
        acceptedAnswers: [ansClean.toLowerCase()],
        expectedSlots: [ansClean.toLowerCase()],
        wordBankChips: [],
        choices,
        relatedVocabIds: [],
      };
    }

    if (isLong) {
      return {
        id: qId,
        unitNumber: rawUnit.unit,
        exerciseRef: ex.exerciseRef,
        numberLabel: item.label,
        instruction: fullInstruction,
        contextPassage: sharedPassage,
        prompt,
        kind: 'self_check',
        displayAnswer: ansClean,
        acceptedAnswers: [normalizeAnswer(ansClean)],
        expectedSlots: [],
        wordBankChips: [],
        relatedVocabIds: findRelatedVocabIds(ansClean, vocab),
      };
    }

    const { expectedSlots, acceptedAnswers } = parseAnswerSlots(ansClean, prompt);
    return {
      id: qId,
      unitNumber: rawUnit.unit,
      exerciseRef: ex.exerciseRef,
      numberLabel: item.label,
      instruction: fullInstruction,
      contextPassage: sharedPassage,
      prompt,
      kind: 'word_bank',
      displayAnswer: ansClean,
      acceptedAnswers,
      expectedSlots,
      wordBankChips: buildWordBankChips(expectedSlots, allShortAnswers, vocab, qId),
      relatedVocabIds: findRelatedVocabIds(ansClean, vocab),
    };
  });

  // Safety guarantee: never return 0 questions
  if (questions.length === 0) {
    questions.push({
      id: `u${unitPad}-${ex.exerciseRef}-q1`,
      unitNumber: rawUnit.unit,
      exerciseRef: ex.exerciseRef,
      numberLabel: '1',
      instruction: fullInstruction,
      contextPassage: cleanLines.join('\n') || undefined,
      prompt: fullInstruction || 'Hoàn thành bài tập',
      kind: 'self_check',
      displayAnswer: ak.join('\n'),
      acceptedAnswers: [],
      expectedSlots: [],
      wordBankChips: [],
      relatedVocabIds: [],
    });
  }

  return {
    exerciseRef: ex.exerciseRef,
    instruction: fullInstruction,
    contextPassage: sharedPassage,
    questions,
  };
}

function main() {
  const rootDir = process.cwd();
  const srcUnitsDir = path.join(rootDir, 'data', 'units');
  const outDataDir = path.join(rootDir, 'public', 'data');
  const outUnitsDir = path.join(outDataDir, 'units');

  fs.mkdirSync(outUnitsDir, { recursive: true });

  const files = fs
    .readdirSync(srcUnitsDir)
    .filter((f) => /^unit-\d+\.json$/i.test(f))
    .sort();

  const modulesMap = new Map<string, ModuleSummary>();
  const unitsSummary: UnitSummary[] = [];
  const searchIndex: SearchIndexItem[] = [];

  let totalVocab = 0;
  let totalExercises = 0;
  let totalQuestions = 0;
  let wordBankCount = 0;
  let choiceCount = 0;
  let tableFillCount = 0;
  let orderingCount = 0;
  let pairMatchCount = 0;
  let selfCheckCount = 0;
  const gapFillAudit: Array<{
    unit: number;
    exerciseRef: string;
    question: string;
    issue: string;
    prompt: string;
    answer: string;
  }> = [];

  for (const file of files) {
    const raw: RawUnit = JSON.parse(fs.readFileSync(path.join(srcUnitsDir, file), 'utf8'));
    const unitPad = String(raw.unit).padStart(2, '0');
    const meta = MODULE_META_MAP[raw.category] ?? {
      id: slugify(raw.category),
      title: raw.category,
      viSubtitle: raw.category,
      order: modulesMap.size + 1,
      iconName: 'BookOpen',
    };

    const cleanedVocab = cleanVocabulary(raw);
    const parsedExercises =
      raw.curatedExercises && raw.curatedExercises.length > 0
        ? raw.curatedExercises.map((spec) => buildCuratedExercise(raw, spec, cleanedVocab))
        : (raw.exercises ?? []).map((ex) => parseExercise(raw, ex, cleanedVocab));

    let unitQuestions = 0;
    for (const ex of parsedExercises) {
      if (ex.questions.length === 0) {
        throw new Error(`Unit ${raw.unit} exercise ${ex.exerciseRef} produced 0 questions!`);
      }
      unitQuestions += ex.questions.length;
      for (const q of ex.questions) {
        if (q.kind === 'word_bank') {
          wordBankCount++;
          const expected = q.expectedSlots.length;
          const found = countPromptBlanks(q.prompt);
          const hasBoldTarget = /\*\*[^*]+\*\*/.test(q.prompt);
          const isCurated = Boolean(raw.curatedExercises && raw.curatedExercises.length > 0);
          if (
            isGapFillInstruction(q.instruction) &&
            expected > 0 &&
            found !== expected &&
            !(hasBoldTarget && found === 0)
          ) {
            gapFillAudit.push({
              unit: raw.unit,
              exerciseRef: ex.exerciseRef,
              question: q.numberLabel,
              issue: `expected ${expected} blank(s), found ${found}`,
              prompt: q.prompt,
              answer: q.displayAnswer,
            });
          }
          if (
            !isCurated &&
            isGapFillInstruction(q.instruction) &&
            (/[·•]|\.\s*\.+|\.{3,}|…/.test(q.prompt))
          ) {
            gapFillAudit.push({
              unit: raw.unit,
              exerciseRef: ex.exerciseRef,
              question: q.numberLabel,
              issue: 'residual OCR marker',
              prompt: q.prompt,
              answer: q.displayAnswer,
            });
          }
        } else if (q.kind === 'choice') choiceCount++;
        else if (q.kind === 'table_fill') tableFillCount++;
        else if (q.kind === 'ordering') orderingCount++;
        else if (q.kind === 'pair_match') pairMatchCount++;
        else selfCheckCount++;
      }
    }

    const detail: UnitDetail = {
      unitNumber: raw.unit,
      id: `unit-${unitPad}`,
      moduleId: meta.id,
      category: raw.category,
      title: raw.title,
      bookTheoryPage: raw.bookTheoryPage,
      bookExercisePage: raw.bookExercisePage,
      sections: raw.sections.map((s) => ({
        letter: s.letter,
        title: s.title,
        paragraphs: s.paragraphs.map((p) => cleanText(p)),
      })),
      footnotes: raw.footnotes ?? [],
      overToYou: raw.overToYou ?? [],
      overToYouSampleAnswer: raw.overToYouSampleAnswer ?? [],
      vocabulary: cleanedVocab,
      exercises: parsedExercises,
    };

    fs.writeFileSync(
      path.join(outUnitsDir, `unit-${unitPad}.json`),
      JSON.stringify(detail),
      'utf8'
    );

    const summary: UnitSummary = {
      unitNumber: raw.unit,
      id: detail.id,
      moduleId: meta.id,
      category: raw.category,
      title: raw.title,
      vocabCount: cleanedVocab.length,
      exerciseCount: parsedExercises.length,
      questionCount: unitQuestions,
      sectionTitles: raw.sections.map((s) => `${s.letter}. ${s.title}`),
    };
    unitsSummary.push(summary);

    let mod = modulesMap.get(meta.id);
    if (!mod) {
      mod = {
        id: meta.id,
        title: meta.title,
        viSubtitle: meta.viSubtitle,
        order: meta.order,
        iconName: meta.iconName,
        unitNumbers: [],
        totalVocab: 0,
        totalExercises: 0,
        totalQuestions: 0,
      };
      modulesMap.set(meta.id, mod);
    }
    mod.unitNumbers.push(raw.unit);
    mod.totalVocab += cleanedVocab.length;
    mod.totalExercises += parsedExercises.length;
    mod.totalQuestions += unitQuestions;

    searchIndex.push({
      id: detail.id,
      type: 'unit',
      term: `Unit ${raw.unit}: ${raw.title}`,
      subtitle: `${meta.title} · ${cleanedVocab.length} từ vựng`,
      unitNumber: raw.unit,
      moduleId: meta.id,
    });

    for (const v of cleanedVocab) {
      searchIndex.push({
        id: v.id,
        type: 'vocab',
        term: v.term,
        subtitle: v.definition || `Unit ${raw.unit} · ${raw.title}`,
        viMeaning: v.viMeaning,
        unitNumber: raw.unit,
        moduleId: meta.id,
        section: v.section,
      });
    }

    totalVocab += cleanedVocab.length;
    totalExercises += parsedExercises.length;
    totalQuestions += unitQuestions;
  }

  const modules = [...modulesMap.values()].sort((a, b) => a.order - b.order);
  if (gapFillAudit.length > 0) {
    const auditPath = path.join(outDataDir, 'gap-fill-audit.json');
    fs.writeFileSync(auditPath, JSON.stringify(gapFillAudit, null, 2), 'utf8');
    console.warn(`Gap-fill audit found ${gapFillAudit.length} issue(s): ${auditPath}`);
  } else {
    const staleAudit = path.join(outDataDir, 'gap-fill-audit.json');
    if (fs.existsSync(staleAudit)) fs.unlinkSync(staleAudit);
    console.log('Gap-fill audit passed: all word-bank prompts match their expected slot counts.');
  }

  const catalog: CatalogData = {
    bookTitle: 'Business Vocabulary in Practice',
    totalUnits: unitsSummary.length,
    totalVocab,
    totalExercises,
    totalQuestions,
    modules,
    units: unitsSummary,
  };

  fs.writeFileSync(path.join(outDataDir, 'catalog.json'), JSON.stringify(catalog), 'utf8');
  fs.writeFileSync(path.join(outDataDir, 'search-index.json'), JSON.stringify(searchIndex), 'utf8');

  console.log(
    `Prepared ${catalog.totalUnits} units, ${modules.length} modules, ${totalVocab} vocab items, ${totalExercises} exercises, ${totalQuestions} questions (word_bank: ${wordBankCount}, choice: ${choiceCount}, table_fill: ${tableFillCount}, ordering: ${orderingCount}, pair_match: ${pairMatchCount}, self_check: ${selfCheckCount}), ${searchIndex.length} search entries.`
  );
}

main();
