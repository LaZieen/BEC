# Technical Architecture & Netlify Deployment Spec

Tài liệu đặc tả kiến trúc phần mềm, mô hình đồng bộ dữ liệu đa thiết bị (Máy tính ↔ Điện thoại), chiến lược xử lý dữ liệu sách từ thư mục `data/`, và cấu hình triển khai trên **Netlify**.

---

## 1. Tech Stack Đề xuất

| Lớp (Layer) | Công nghệ đề xuất | Lý do lựa chọn |
| :--- | :--- | :--- |
| **Frontend Framework** | **React 19 + TypeScript + Vite** | Tốc độ build cực nhanh, bundle nhẹ, hoạt động hoàn hảo dạng SPA/PWA trên Netlify CDN. |
| **Styling & UI Primitives** | **Tailwind CSS v4 + CSS Variables** | Quản lý Design Tokens Trắng/Đen (Light/Dark) gọn gàng; kết hợp nguyên bản HTML `<dialog>` / Radix UI Primitives cho Accessibility. |
| **Icons** | **`lucide-react`** | Bộ icon đường nét `1.5px` đồng nhất, tree-shaking tốt. |
| **Routing & State** | **React Router** + **Zustand** (hoặc React Context + `IndexedDB`) | Điều hướng mượt mà giữa 4 Tab chính và các chế độ học toàn màn hình. |
| **Offline & PWA** | **`vite-plugin-pwa`** (Workbox) | Lưu cache bộ app shell & các Unit đã mở để học ổn định khi mạng yếu trên điện thoại, cài đặt được lên màn hình chính. |
| **Local Persistence** | **`IndexedDB`** (`idb-keyval` hoặc `Dexie`) | Lưu tiến độ, hàng đợi đồng bộ offline (`outbox`), và cache Unit nhanh hơn `localStorage`. |
| **Backend API** | **Netlify Functions (`.mts`)** | Serverless Web `Request`/`Response` handler, bundle tự động bằng `esbuild`, không cần quản lý server. |
| **Cloud Database** | **`@netlify/database` (PostgreSQL)** + **Drizzle ORM (`drizzle-orm/netlify-db`)** | Tích hợp trực tiếp trên Netlify (zero-config provisioning, tự chạy migrations khi deploy), có branching cho Deploy Preview. |
| **Audio (TTS)** | **Browser Web Speech API (`window.speechSynthesis`)** | Phát âm UK/US miễn phí, zero latency, không tốn băng thông server. |

---

## 2. Kiến trúc Hệ thống & Đồng bộ Đa Thiết bị

```mermaid
flowchart LR
    accTitle: Hybrid Offline-First and Netlify Cloud Sync Architecture
    accDescr: Client browsers on desktop and mobile read bundled unit chunks, store progress in IndexedDB first, and sync deltas through Netlify Functions to Netlify Database Postgres.

    subgraph Client["Client App (Desktop & Mobile PWA)"]
        UI["React UI<br/>(Monochrome Design System)"]
        IDB["IndexedDB<br/>(Progress + Leitner + Sync Outbox)"]
        SW["Service Worker<br/>(App Shell & Unit JSON Cache)"]
    end

    subgraph Netlify["Netlify Platform"]
        CDN["Netlify Edge CDN<br/>(Static Assets + /data/units/*.json)"]
        FN["Netlify Functions<br/>(/api/sync, /api/profile)"]
        DB[("Netlify Database<br/>PostgreSQL")]
    end

    UI <--> IDB
    UI --> SW
    SW <--> CDN
    IDB <-->|"HTTPS JSON Delta Sync"| FN
    FN <-->|"@netlify/database / Drizzle"| DB
```

### 2.1. Chiến lược Đồng bộ "Offline-First + Lightweight Cloud Sync"
Để học mượt trên cả điện thoại (khi sóng yếu) và máy tính (chuyển thiết bị tức thì):
1. **Optimistic Local Write:** Mọi hành động (đánh dấu đã đọc, bấm `Quên`/`Đã nhớ` ở Flashcard, hoàn thành câu Practice) ghi ngay lập tức vào **IndexedDB** (`< 5ms`, không bao giờ bắt người dùng chờ mạng).
2. **Sync Outbox & Trigger:** Các thay đổi được đưa vào hàng đợi đồng bộ cục bộ và đẩy lên `/api/sync`:
   - Tự động sync dạng debounce (2–3 giây sau khi kết thúc thao tác hoặc khi kết thúc phiên học).
   - Sync kéo về (`pull`) khi mở app / chuyển tab trở lại (`visibilitychange`).
   - Hỗ trợ nút **Đồng bộ ngay** trong `Cài đặt`.
3. **Định danh Sync nhẹ (Lightweight Auth):**
   - **Phương án 1 (Khuyên dùng cho cá nhân — Zero Friction):** Tự sinh một **Sync Key** (dạng mã dễ nhập hoặc link/QR ghép nối giữa PC & Điện thoại) hoặc đăng nhập tối giản bằng Email + OTP/Passcode. Người dùng bấm "Kết nối thiết bị" trên PC và nhập mã trên Điện thoại là đồng bộ ngay không cần quy trình đăng ký rườm rà.
   - **Phương án 2 (Mở rộng nhiều người):** Nếu sau này mở rộng thành web cộng đồng, có thể gắn thêm Netlify Identity hoặc Auth provider mà không phải sửa lại cấu trúc bảng tiến độ.
4. **Quy tắc giải quyết xung đột (Conflict Resolution):**
   - Dùng `updated_at` (UTC timestamp) cho mỗi bản ghi `(user_id, unit_id)` và `(user_id, word_id)` để áp dụng **Last-Write-Wins** cấp độ từng mục (không bao giờ ghi đè toàn bộ file tiến độ làm mất bài vừa học trên thiết bị kia).
   - Các log phiên học (`study_sessions`) chỉ append (`INSERT ON CONFLICT DO NOTHING` theo `session_uuid`), giúp cộng dồn chính xác Streak và Accuracy %.

---

## 3. Chiến lược Dữ liệu & Tích hợp Thư mục `data/`

Thư mục [`data/`](../data) hiện có các file gốc với tổng dung lượng lớn (trong đó `dataset.json` ~1.5 MB, `vocabulary.json` ~1 MB, `exercises_with_keys.json` ~240 KB, `index_clean.json` ~111 KB, cùng `units/` và `units_md/`).

> **Nguyên tắc Hiệu năng (Core Web Vitals):** **Tuyệt đối không** bundle trực tiếp toàn bộ `dataset.json` + `vocabulary.json` (~2.8 MB JSON) vào file JS khởi động của Vite, vì sẽ làm chậm LCP nghiêm trọng trên mạng di động 4G.

### 3.1. Pipeline Tiền xử lý Lúc Build (`scripts/prepare-data.ts`)
Khi bước vào giai đoạn code, bước đầu tiên là **đọc cấu trúc schema thực tế** của `data/index_clean.json`, `data/dataset.json`, `data/vocabulary.json` và `data/exercises_with_keys.json`, sau đó viết script `scripts/prepare-data.ts` để tạo ra các file tối ưu đặt trong `public/data/` (hoặc `src/generated/`):

1. **`public/data/catalog.json` (Siêu nhẹ ~15–30 KB):**
   - Chứa danh sách **Chủ đề lớn (Modules)** + danh sách rút gọn các **Bài (Units)** (ID, tên bài, số từ vựng, số câu hỏi practice, slug).
   - Dùng để render tức thì màn hình **Home**, **Danh sách Chủ đề**, và **Chuỗi Duolingo Path** mà chưa cần tải nội dung bài đọc hay bài tập.
2. **`public/data/search-index.json` (~50–100 KB):**
   - Chỉ chứa `(word, unitId, moduleId, shortMeaning)` để thanh **Search ở Header** tìm kiếm tức thì toàn bộ sách.
3. **`public/data/units/<unitId>.json` (Tải theo nhu cầu / Lazy-load ~10–30 KB/file):**
   - Chứa trọn vẹn dữ liệu của riêng 1 Unit:
     - `reading`: Bài đọc + các đoạn tài nguyên bổ sung / collocations / notes.
     - `vocabulary`: Danh sách thẻ Flashcard (word, pos, phonetic, definition, example, collocations).
     - `exercises`: Các câu hỏi Practice đã chuẩn hóa type (`word_bank`, `multiple_choice`, `matching`, `typing`) kèm đáp án chuẩn (`answerKey`) và giải thích (`explanation`).
   - Khi người dùng bấm vào một Node trên lộ trình, ứng dụng tải trước (prefetch) file `units/<unitId>.json` ngay lúc Popover mở — gần như tức thì khi người dùng bấm `Học`, `Flashcard`, hoặc `Practice`.

### 3.2. Gợi ý TypeScript Interfaces Cốt lõi (Draft)

```ts
export interface ModuleSummary {
  id: string;
  title: string;
  order: number;
  iconKey: string;
  unitIds: string[];
  totalWords: number;
}

export interface UnitSummary {
  id: string;
  moduleId: string;
  unitNumber: number;
  title: string;
  vocabCount: number;
  exerciseCount: number;
}

export interface WordMemoryState {
  wordId: string;
  unitId: string;
  box: 0 | 1 | 2 | 3 | 4; // 0 = chưa học, 1..3 = Đang trong "Từ đã quên" (Leitner), 4 = Mastered
  forgottenCount: number;
  nextReviewAt: string | null; // ISO timestamp
  lastReviewedAt: string | null;
  updatedAt: string;
}

export interface UnitProgressState {
  unitId: string;
  learnCompleted: boolean;
  flashcardCompletedCount: number;
  practiceBestAccuracy: number; // 0..100
  practiceCompleted: boolean;
  updatedAt: string;
}
```

---

## 4. Thiết kế Cơ sở dữ liệu (`@netlify/database` + Drizzle ORM)

Sử dụng **Netlify Database** (quản lý bằng Drizzle ORM `drizzle-orm/netlify-db`, lưu migrations tại `netlify/database/migrations/`):

### 4.1. Các bảng chính (`db/schema.ts`)

1. **`sync_profiles`**
   - `id` (`uuid` PK), `sync_code_hash` (`text` unique), `created_at`, `last_synced_at`.
2. **`unit_progress`**
   - `profile_id` (`uuid` FK), `unit_id` (`text`), `learn_completed` (`boolean`), `flashcard_completed_count` (`int`), `practice_best_accuracy` (`int`), `practice_completed` (`boolean`), `updated_at` (`timestamp`).
   - Unique index: `(profile_id, unit_id)`.
3. **`word_memory`**
   - `profile_id` (`uuid` FK), `word_id` (`text`), `unit_id` (`text`), `box` (`smallint`), `forgotten_count` (`int`), `next_review_at` (`timestamp`), `last_reviewed_at` (`timestamp`), `updated_at` (`timestamp`).
   - Unique index: `(profile_id, word_id)`.
4. **`study_sessions`**
   - `id` (`uuid` PK — client-generated để chống trùng khi retry), `profile_id` (`uuid` FK), `unit_id` (`text`), `mode` (`'learn' | 'flashcard' | 'practice' | 'review'`), `items_completed` (`int`), `correct_count` (`int`), `study_date` (`date`), `created_at` (`timestamp`).
5. **`user_settings`**
   - `profile_id` (`uuid` PK/FK), `theme` (`'light' | 'dark' | 'system'`), `daily_goal` (`int`), `tts_accent` (`'en-GB' | 'en-US'`), `tts_rate` (`real`), `reading_font_size` (`'sm' | 'md' | 'lg'`), `default_practice_input` (`'bank' | 'typing'`), `updated_at` (`timestamp`).

### 4.2. Endpoints (Netlify Functions — `netlify/functions/`)
Tất cả viết bằng TypeScript chuẩn ESM (`.mts`), dùng `export const config: Config = { path: "/api/..." }`:
- `POST /api/profile` — Tạo mới Sync Profile hoặc xác thực Sync Key khi ghép nối thiết bị.
- `POST /api/sync` — Nhận mảng thay đổi (`deltas`) từ client kể từ `lastSyncAt`, upsert vào Postgres theo `updated_at`, và trả về các bản ghi mới hơn từ server để đồng bộ 2 chiều.
- `GET /api/health` — Kiểm tra trạng thái kết nối Function & `@netlify/database`.

---

## 5. Cấu hình Triển khai Netlify (`netlify.toml`)

```toml
"$schema" = "https://open-api.netlify.com/netlify.schema.json"

[build]
  command = "npm run prepare-data && npm run build"
  publish = "dist"

[functions]
  directory = "netlify/functions"
  node_bundler = "esbuild"

[dev]
  command = "npm run dev"
  port = 8888
  targetPort = 5173

# SPA fallback cho React Router (Netlify Functions có custom config.path sẽ ưu tiên chạy trước)
[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200

# Tối ưu cache cho PWA & Static Unit Data
[[headers]]
  for = "/sw.js"
  [headers.values]
    Cache-Control = "no-cache, no-store, must-revalidate"

[[headers]]
  for = "/index.html"
  [headers.values]
    Cache-Control = "no-cache, no-store, must-revalidate"

[[headers]]
  for = "/data/*"
  [headers.values]
    Cache-Control = "public, max-age=86400, stale-while-revalidate=604800"
```

> **Lưu ý quy trình Drizzle trên Netlify:** Không chạy `drizzle-kit push` hay `migrate` trực tiếp vào database production. Luôn dùng `npx drizzle-kit generate` để sinh file SQL trong `netlify/database/migrations/`, commit vào repo và để quy trình deploy của Netlify tự áp dụng migrations.

---

## 6. Cấu trúc Thư mục Dự án Đề xuất (Khi bắt đầu Code)

```text
BES web/
├── data/                         # Dữ liệu gốc cuốn sách (giữ nguyên)
├── docs/                         # Tài liệu đặc tả (PRD, DESIGN_SYSTEM, ARCHITECTURE)
├── scripts/
│   └── prepare-data.ts           # Script kiểm tra & tách chunk từ data/ -> public/data/
├── db/
│   ├── schema.ts                 # Drizzle PostgreSQL schema
│   └── index.ts                  # Drizzle client (drizzle-orm/netlify-db)
├── netlify/
│   ├── database/migrations/      # SQL migrations do drizzle-kit generate tạo ra
│   └── functions/                # API endpoints (.mts)
│       ├── profile.mts
│       └── sync.mts
├── public/
│   ├── data/                     # Dữ liệu đã tối ưu (catalog.json, units/*.json)
│   └── icons/                    # PWA icons tối giản (Trắng/Đen)
├── src/
│   ├── components/
│   │   ├── layout/               # AppShell (FloatingBottomDock + Header + SafeArea Container)
│   │   └── ui/                   # Monochrome Button, Card, Dialog/BottomSheet, Badge
│   ├── features/
│   │   ├── home/                 # Dashboard KPIs, Daily Goal, Streak, Quick Resume
│   │   ├── lessons/              # ModuleList, ZigZagPath, NodePopover, SearchHeader
│   │   ├── learn/                # ReadingView, InteractiveTermTooltip, ResourcesAccordion
│   │   ├── flashcards/           # FlashcardDeck, Swipe/Keyboard Handler, TTS Control
│   │   ├── practice/             # QuestionStepper, WordBank, TypingInput, Matching, FeedbackBanner
│   │   ├── review/               # ForgottenWordsVault, LeitnerQueue, ReviewSession
│   │   └── settings/             # Theme, TTS, Daily Goal, Cloud Sync & JSON Export
│   ├── lib/
│   │   ├── idb.ts                # IndexedDB persistence & sync outbox
│   │   ├── sync.ts               # Delta sync client
│   │   ├── leitner.ts            # Thuật toán Leitner/SM-2 nhẹ
│   │   ├── tts.ts                # Wrapper Web Speech API (en-GB / en-US)
│   │   └── grading.ts            # Chuẩn hóa & chấm điểm gõ tay (Levenshtein tolerance)
│   ├── styles/
│   │   └── tokens.css            # Design Tokens (Light/Dark Monochrome)
│   ├── App.tsx
│   └── main.tsx
├── drizzle.config.ts
├── netlify.toml
├── package.json
└── vite.config.ts                # Cấu hình React + Tailwind + vite-plugin-pwa
```

---

## 7. Lộ trình Triển khai Đề xuất (Phased Implementation)

1. **Phase 1 — Data Discovery & ETL:** Đọc schema thực tế trong `data/`, viết `scripts/prepare-data.ts` để xuất `catalog.json`, `search-index.json`, và `units/*.json`; kiểm tra 100% đáp án bài tập map đúng vào dạng câu hỏi.
2. **Phase 2 — Foundation & Monochrome Shell:** Khởi tạo Vite + React + TS + Tailwind, thiết lập `tokens.css`, bộ icon `lucide-react`, và `AppShell` (`FloatingBottomDock` cho cả Mobile & Desktop + `Header`) kèm Dark Mode.
3. **Phase 3 — Duolingo Path & Node Popover:** Dựng màn hình `Bài học` (2 tầng: Modules → ZigZag Path), highlight bài `Tiếp theo`, `NodePopover` / `BottomSheet`, và `Header Search`.
4. **Phase 4 — 3 Chế độ Học (Full-screen Focus):**
   - `Learn`: Bài đọc + Tooltip chạm từ + Audio TTS + Tài nguyên.
   - `Flashcard`: Lật thẻ, vuốt/phím tắt, vòng lặp thẻ `Quên` & ghi nhận vào `Từ đã quên`.
   - `Practice`: Stepper từng câu, Word Bank + Typing Mode (có độ dung sai), phản hồi tức thì `✓`/`✕` + làm lại câu sai.
5. **Phase 5 — "Từ đã quên" & Home KPIs:** Triển khai thuật toán Leitner 3 bước tốt nghiệp, hàng đợi ôn tập và Dashboard chỉ số học tập tại `Home`.
6. **Phase 6 — Netlify Cloud Sync, PWA & Quality Audit:** Cấu hình `@netlify/database` + `netlify/functions/sync.mts`, `vite-plugin-pwa`, chạy kiểm định WCAG 2.2, `modern-web-guidance` và test thực tế trên trình duyệt Mobile + Desktop thông qua `netlify dev`.
