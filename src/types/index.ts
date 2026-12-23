// Shared TypeScript Contracts across ETL, Store, and UI Features (Local-First)

export interface ModuleSummary {
  id: string;           // slug e.g. "the-human-dimension"
  title: string;        // e.g. "The Human Dimension"
  viSubtitle: string;   // concise Vietnamese subtitle e.g. "Nhân sự & Môi trường làm việc"
  order: number;        // 1..12
  iconName: string;     // lucide icon identifier e.g. "Users", "Award", "Compass"...
  unitNumbers: number[];
  totalVocab: number;
  totalExercises: number;
  totalQuestions: number;
}

export interface UnitSummary {
  unitNumber: number;   // 1..66
  id: string;           // e.g. "unit-01"
  moduleId: string;     // e.g. "the-human-dimension"
  category: string;
  title: string;        // e.g. "The working environment"
  vocabCount: number;
  exerciseCount: number;
  questionCount: number;
  sectionTitles: string[];
}

export interface CatalogData {
  bookTitle: string;
  totalUnits: number;
  totalVocab: number;
  totalExercises: number;
  totalQuestions: number;
  modules: ModuleSummary[];
  units: UnitSummary[];
}

export interface SearchIndexItem {
  id: string;
  type: 'unit' | 'vocab';
  term: string;
  subtitle: string;
  viMeaning?: string;
  unitNumber: number;
  moduleId: string;
  section?: string;
}

export interface UnitSection {
  letter: string;
  title: string;
  paragraphs: string[];
}

export interface VocabItem {
  id: string;           // e.g. "u01-v01"
  unitNumber: number;
  term: string;
  section: string;
  sectionTitle: string;
  inIndex: boolean;
  definition: string;   // Contextual English definition/explanation
  viMeaning?: string;   // Contextual Vietnamese translation/explanation (shown on Translate click)
  context: string;
}

export type PracticeQuestionKind =
  | 'word_bank'
  | 'choice'
  | 'table_fill'
  | 'ordering'
  | 'pair_match'
  | 'self_check';

export interface PracticeChoiceOption {
  label: string;
  value: string;
}

export interface PracticePairItem {
  left: string;
  right: string;
}

export interface PracticeQuestion {
  id: string;               // e.g. "u01-1.1-q1"
  unitNumber: number;
  exerciseRef: string;      // e.g. "1.1"
  numberLabel: string;      // e.g. "1"
  instruction: string;
  contextPassage?: string;  // optional shared text or intro lines
  prompt: string;           // specific numbered item text
  kind: PracticeQuestionKind;
  displayAnswer: string;    // clean official book answer e.g. "rewarding, stimulating"
  acceptedAnswers: string[]; // normalized strings accepted in typing mode
  expectedSlots: string[];  // ordered slots for word_bank / table_fill
  wordBankChips: string[];  // shuffled options (expectedSlots + distractors)
  swapOrderOk?: boolean;
  choices?: PracticeChoiceOption[];
  tableHeaders?: string[];
  tableRows?: string[][];
  orderingItems?: string[];
  correctOrder?: string[];
  matchPairs?: PracticePairItem[];
  shuffledRights?: string[];
  relatedVocabIds: string[];
}

export interface PracticeExercise {
  exerciseRef: string;
  instruction: string;
  contextPassage?: string;
  questions: PracticeQuestion[];
}

export interface UnitDetail {
  unitNumber: number;
  id: string;               // "unit-01"
  moduleId: string;
  category: string;
  title: string;
  bookTheoryPage: number;
  bookExercisePage: number;
  sections: UnitSection[];
  footnotes: string[];
  overToYou: string[];
  overToYouSampleAnswer: string[];
  vocabulary: VocabItem[];
  exercises: PracticeExercise[];
}

// ==========================================
// Learner Progress, Leitner & Cloud Sync
// ==========================================

// 0 = unseen, 1..3 = in "Từ đã quên" (needs 3 spaced recalls to graduate), 4 = Mastered
export type LeitnerBox = 0 | 1 | 2 | 3 | 4;

export interface WordMemoryState {
  wordId: string;
  term: string;
  definition: string;
  viMeaning?: string;
  context: string;
  unitNumber: number;
  box: LeitnerBox;
  forgottenCount: number;
  consecutiveCorrect: number;
  nextReviewAt: string | null;
  lastReviewedAt: string | null;
  updatedAt: string;
}

export interface UnitProgressState {
  unitNumber: number;
  learnCompleted: boolean;
  flashcardCompleted: boolean;
  flashcardKnownCount: number;
  flashcardTotalCount: number;
  practiceCompleted: boolean;
  practiceBestAccuracy: number; // 0..100
  practiceAttempts: number;
  updatedAt: string;
}

export type StudyMode = 'learn' | 'flashcard' | 'practice' | 'review';

export interface StudySessionRecord {
  id: string;
  unitNumber: number | null;
  mode: StudyMode;
  itemsCompleted: number;
  correctCount: number;
  totalCount: number;
  studyDate: string; // YYYY-MM-DD local date
  createdAt: string; // ISO UTC
}

export type ThemePreference = 'system' | 'light' | 'dark';
export type ReadingFontSize = 'sm' | 'md' | 'lg';
export type TtsAccent = 'en-GB' | 'en-US';
export type PracticeInputMode = 'bank' | 'typing';

export interface UserSettings {
  theme: ThemePreference;
  readingFontSize: ReadingFontSize;
  dailyGoal: number; // target items/cards per day e.g. 20
  ttsAccent: TtsAccent;
  ttsRate: number;   // 0.8 | 1.0 | 1.15
  autoPlayAudio: boolean;
  defaultPracticeInput: PracticeInputMode;
  updatedAt: string;
}

export interface BackupSnapshot {
  version: 1;
  exportedAt: string;
  settings: UserSettings;
  unitProgress: Record<number, UnitProgressState>;
  wordMemory: Record<string, WordMemoryState>;
  sessions: StudySessionRecord[];
}

export interface AppStoreState {
  hydrated: boolean;
  settings: UserSettings;
  unitProgress: Record<number, UnitProgressState>;
  wordMemory: Record<string, WordMemoryState>;
  sessions: StudySessionRecord[];

  hydrate: () => Promise<void>;
  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  markLearnCompleted: (unitNumber: number) => Promise<void>;
  recordFlashcardResult: (vocab: VocabItem, remembered: boolean) => Promise<void>;
  completeFlashcardSession: (unitNumber: number, knownCount: number, totalCount: number) => Promise<void>;
  completePracticeSession: (unitNumber: number, correctCount: number, totalCount: number) => Promise<void>;
  flagWordForgotten: (vocab: Pick<VocabItem, 'id' | 'term' | 'definition' | 'viMeaning' | 'context' | 'unitNumber'>) => Promise<void>;
  markWordMasteredManual: (wordId: string) => Promise<void>;
  recordReviewAttempt: (wordId: string, remembered: boolean) => Promise<void>;
  recordStudySession: (session: Omit<StudySessionRecord, 'id' | 'studyDate' | 'createdAt'>) => Promise<void>;
  exportBackupJson: () => string;
  importBackupJson: (rawJson: string) => Promise<{ ok: boolean; message: string }>;
  resetAllProgress: () => Promise<void>;
}
