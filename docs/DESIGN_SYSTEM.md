# Design System & Web Standards — Swiss Monochrome Edition

Tài liệu quy chuẩn toàn bộ hệ thống giao diện, Design Tokens, Typography, Layout **Floating Bottom Dock** (Mobile & Desktop) và các tiêu chuẩn kỹ thuật giao diện (**WCAG 2.2**, **8pt Grid**, **Core Web Vitals**).

---

## 1. Triết lý Thẩm mỹ: "Swiss / Notion Monochrome"

- **Tỷ lệ sắc độ 95 / 5:** 95% bề mặt ứng dụng sử dụng **Trắng (`#FFFFFF`), Trắng ngà (`#FAFAFA`), Đen (`#09090B`) và hệ Xám trung tính**. 5% còn lại chỉ xuất hiện dưới dạng phản hồi ngữ nghĩa cực kỳ tiết chế (Đúng / Sai ở Practice hoặc chấm trạng thái).
- **Zero Decorative Clutter:** Không sử dụng nhân vật hoạt hình, nền gradient sặc sỡ hay bóng đổ nặng (`drop-shadow` dày). Cấu trúc được định hình bằng **đường viền mảnh `1px`**, **khoảng trắng hào phóng**, và **phân cấp Typography rõ ràng**.
- **Chuyển động có chủ đích:** Tôn trọng `prefers-reduced-motion`; các chuyển động (lật thẻ, trượt Bottom Sheet, mở Popover) ngắn gọn (`150ms–220ms`, `cubic-bezier(0.16, 1, 0.3, 1)`).

---

## 2. Design Tokens (CSS Variables)

### 2.1. Bảng màu Light Mode (Mặc định) & Dark Mode

| Token CSS | Light Mode | Dark Mode | Vai trò & Mức tương phản (WCAG) |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#FFFFFF` | `#09090B` | Nền trang chính |
| `--bg-surface` | `#FAFAFA` | `#121215` | Nền phụ (Floating Bottom Dock, vùng nền Path, vùng tóm tắt) |
| `--bg-elevated` | `#F4F4F5` | `#18181B` | Nền thẻ nổi, khung icon, pill tag |
| `--bg-hover` | `#E4E4E7` | `#27272A` | Trạng thái hover / active nhẹ |
| `--text-primary` | `#09090B` | `#FAFAFA` | Văn bản chính, tiêu đề (**Contrast ~19.5:1 — Vượt chuẩn AAA**) |
| `--text-secondary` | `#52525B` | `#A1A1AA` | Văn bản phụ, định nghĩa, metadata (**Contrast ~7.4:1 — Chuẩn AAA**) |
| `--text-muted` | `#71717A` | `#71717A` | Nhãn nhỏ, gợi ý phím tắt (**Contrast ≥ 4.6:1 — Chuẩn AA**) |
| `--border-subtle` | `#E4E4E7` | `#27272A` | Đường viền `1px` mặc định cho Card, Input, Divider |
| `--border-strong` | `#09090B` | `#FAFAFA` | Đường viền nhấn (Card đang chọn, Node "Tiếp theo", Focus ring) |
| `--accent-primary` | `#09090B` | `#FAFAFA` | Nút CTA chính, thanh tiến độ đang chạy |
| `--accent-fg` | `#FFFFFF` | `#09090B` | Chữ/Icon nằm trên nền `--accent-primary` |

### 2.2. Bảng màu Ngữ nghĩa (Micro-Semantic Feedback)
> **Quy tắc WCAG 1.4.1 (Use of Color):** Tuyệt đối **không bao giờ** chỉ dùng màu sắc để phân biệt Đúng/Sai. Mọi trạng thái phản hồi bắt buộc đi kèm **Icon (`✓`, `✕`, `!`)** và **nhãn chữ rõ ràng**.

| Trạng thái | Light Mode (Text / Border / Bg) | Dark Mode (Text / Border / Bg) | Icon bắt buộc |
| :--- | :--- | :--- | :--- |
| **Đúng (Correct / Mastered)** | `#15803D` / `#86EFAC` / `#F0FDF4` | `#4ADE80` / `#166534` / `#052E16` | `Check` (`✓`) |
| **Sai (Incorrect / Forgotten)** | `#B91C1C` / `#FCA5A5` / `#FEF2F2` | `#F87171` / `#991B1B` / `#450A0A` | `X` (`✕`) |
| **Gần đúng (Near Miss / Due)** | `#A16207` / `#FDE047` / `#FEFCE8` | `#FACC15` / `#854D0E` / `#422006` | `AlertCircle` (`!`) |

---

## 3. Typography & Đọc hiểu (Readability)

### 3.1. Font Stack
- **UI & Reading Sans:** `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif` (hỗ trợ đầy đủ tiếng Việt & ký tự phiên âm IPA; hoặc dùng `system-ui` nếu ưu tiên zero-font-download).
- **Mono (Stats / Shortcuts / Phonetics fallback):** `'JetBrains Mono', ui-monospace, SFMono-Regular, monospace`.
- **Số học (`tabular-nums`):** Bắt buộc áp dụng `font-variant-numeric: tabular-nums` cho tất cả bộ đếm (`0/10`, `Streak 14`, `85%`, đồng hồ/tốc độ) để số không bị giật ngang khi cập nhật.

### 3.2. Thang Typography (Type Scale)

| Cấp độ | Size (Mobile → Desktop) | Weight | Line Height | Ứng dụng |
| :--- | :--- | :--- | :--- | :--- |
| **Display / Term** | `28px` → `36px` | `700` | `1.2` | Từ vựng mặt trước Flashcard |
| **Page Title (H1)** | `22px` → `26px` | `600` | `1.25` | Tiêu đề trang (`Home`, `Bài học`, tên Chủ đề) |
| **Section Title (H2)** | `18px` → `20px` | `600` | `1.3` | Tên bài, tiêu đề nhóm trong Cài đặt |
| **Body UI** | `15px` → `16px` | `400/500` | `1.5` | Nút bấm, câu hỏi Practice, mô tả card |
| **Reading Passage** | Cấu hình: `16px` / `18px` / `20px` | `400` | `1.7` | Bài đọc trong chế độ `Học` (`max-width: 65ch`) |
| **Caption / Meta** | `12px` → `13px` | `500` | `1.4` | Nhãn dưới Floating Bottom Dock, `10 thẻ`, gợi ý phím tắt |

---

## 4. Hệ thống Lưới, Khoảng cách & Responsive Breakpoints

### 4.1. 8pt Grid Rhythm
Mọi `padding`, `margin`, `gap` tuân thủ bội số của `4px` / `8px`:
- Micro gap (icon ↔ text): `4px` hoặc `8px`
- Card padding: `16px` (Mobile) / `20px–24px` (Desktop)
- Khoảng cách giữa các Section: `24px–32px`
- Bo góc (Border Radius):
  - Card / Node lớn: `12px` (`rounded-xl`)
  - Nút bấm / Word Bank chip / Input: `8px` (`rounded-lg`)
  - Pill / Badge: `9999px` (`rounded-full`)

### 4.2. Layout Chung: Floating Bottom Dock (Mobile & Desktop)

Ứng dụng giữ **1 ngôn ngữ điều hướng thống nhất** trên mọi kích thước màn hình bằng **Floating Bottom Dock** nổi ở cạnh dưới:

| Breakpoint | Thiết bị | Cấu trúc Layout & Floating Bottom Dock |
| :--- | :--- | :--- |
| **`< 768px` (Mobile-First)** | Điện thoại | - **Floating Bottom Dock** cố định ở đáy (`bottom: calc(12px + env(safe-area-inset-bottom))`, `width: calc(100% - 24px)`, `max-width: 440px`, cao `60px–64px`, bo góc `20px` / `9999px`)<br>- Top Header cao `56px`<br>- Nội dung `1 cột`, padding ngang `16px`, **padding đáy `calc(96px + env(safe-area-inset-bottom))`** để nội dung cuối trang không bị Dock che |
| **`768px – 1023px`** | Tablet | - **Floating Bottom Dock** căn giữa ngang (`width: auto; min-width: 400px; max-width: 480px;`, `bottom: 16px`)<br>- Vùng nội dung căn giữa `max-width: 680px`, `padding-bottom: 104px` |
| **`>= 1024px`** | Laptop / Desktop | - **Floating Bottom Dock** căn giữa đáy màn hình (`bottom: 20px`, `backdrop-filter: blur(12px)`, nền bán trong suốt + viền mảnh `1px solid var(--border-subtle)` + bóng nhẹ `0 8px 24px rgba(0,0,0,0.06)` trên Light Mode)<br>- Trên Desktop, mỗi tab trong Dock có thể xếp **Icon + Nhãn ngang** gọn gàng hoặc **Icon + Nhãn dọc** với khoảng nhấn rộng (`min-width: 96px`)<br>- Toàn bộ màn hình tập trung 1 trục căn giữa cực thoáng: `max-width: 760px` cho Path/Đọc; `max-width: 920px` cho Home/Module Grid (`padding-bottom: 112px`) |

### 4.3. Quy chuẩn Toàn màn hình cho Phiên học (Distraction-Free Mode)
- Khi vào `/lesson/:id/learn`, `/flashcards`, `/practice` hoặc `/review` (session):
  - **Ẩn hoàn toàn Floating Bottom Dock** trên cả Mobile và Desktop.
  - Sử dụng chiều cao `min-height: 100dvh` (`dvh` thay cho `vh` để không bị thanh địa chỉ trình duyệt mobile che mất nút `Kiểm tra` / `Quên` / `Đã nhớ`).
  - Vùng thao tác chính (nút `Quên`/`Đã nhớ`, nút `Kiểm tra`, mảnh từ Word Bank) luôn neo ở phần dưới màn hình trong tầm ngón cái.

---

## 5. Bộ Icon (`Lucide React`) & Ngôn ngữ Thành phần

### 5.1. Quy chuẩn Iconography
- Thư viện duy nhất: **`lucide-react`**.
- Độ dày nét (Stroke Width): **`1.5px`** mặc định (`1.75px` khi tab đang Active).
- Kích thước chuẩn: `20px` trong Floating Bottom Dock / Button; `16px` trong badge nhỏ; `24px` cho thao tác chính trong header/card.
- **Mapping Icon cho 4 Tab chính:**
  - `Home`: `Home`
  - `Bài học`: `BookOpen` hoặc `Layers`
  - `Từ đã quên`: `BookmarkX` hoặc `RotateCcw` (kèm chấm/số badge đếm từ đến hạn)
  - `Cài đặt`: `Settings`
- **Mapping Icon chức năng:**
  - Search: `Search`
  - Phát âm: `Volume2`
  - Đọc / Tài nguyên: `FileText`
  - Flashcard: `Layers` / `Copy`
  - Practice: `Target` / `CheckSquare`
  - Streak: `Flame` (nét mảnh đen/trắng, không tô cam lòe loẹt)

### 5.2. Thành phần Đặc trưng: Chuỗi Duolingo Monochrome (`ZigZagPath`)
Thay vì phong cách game tối màu có thú minh họa ở ảnh mẫu, chuỗi bài học trên nền Trắng/Đen được thiết kế như bản đồ kiến trúc sạch sẽ:
- **Đường nối:** Đường SVG cong hoặc gãy góc bo tròn `stroke: var(--border-subtle)`, `stroke-width: 2px`, `stroke-dasharray: 4 6`.
- **Nhịp Ziczac:** Các Node dịch chuyển theo chu kỳ sin/bậc (`0px → +44px → 0px → -44px` trên Mobile; `0px → +72px → 0px → -72px` trên Desktop).
- **Trạng thái Node Card (`width: 210px–240px`):**
  - *Chưa học:* Nền `--bg-canvas`, viền `1px solid var(--border-subtle)`.
  - *Tiếp theo (Next Recommended):* Nền `--bg-canvas`, viền **`2px solid var(--border-strong)`**, kèm pill đen chữ trắng nhỏ `Tiếp theo` ở góc trên.
  - *Đang học dở / Đã xong:* Hiển thị 3 chỉ báo tiến độ mảnh cho `Đọc`, `Thẻ`, `Bài tập` và tỉ lệ `X/Y`.
- **Node Popover / Bottom Sheet:**
  - Bấm vào bất kỳ Node nào sẽ mở bảng điều hướng 3 bước (`Học (Đọc + Tài nguyên)`, `Flashcard`, `Practice`), dùng `<dialog>` hoặc Popover chuẩn Accessibility (hỗ trợ `Esc` để đóng, trap focus trên desktop, light-dismiss khi chạm ra ngoài).

---

## 6. Tiêu chuẩn Kỹ thuật Web (Accessibility & Core Web Vitals)

### 6.1. Checklist WCAG 2.2 (Mức AA / AAA)
- **Vùng chạm (Target Size — WCAG 2.5.5 / 2.5.8):** Tất cả nút bấm tương tác trên mobile (Floating Bottom Dock tab, nút Word Bank, nút Đánh giá Flashcard, nút Phát âm, Node Card) đạt tối thiểu **`44×44px`** (khuyến nghị **`48×48px`** cho nút hành động chính).
- **Điều hướng Bàn phím (Keyboard Accessibility):**
  - Mọi thành phần có `:focus-visible` rõ nét (`outline: 2px solid var(--border-strong); outline-offset: 2px;`).
  - Phím tắt trong Flashcard: `Space` (Lật), `←` / `1` (Quên), `→` / `2` (Đã nhớ), `A` (Nghe phát âm).
  - Phím tắt trong Practice: `1–4` (Chọn đáp án trắc nghiệm), `Enter` (Kiểm tra / Tiếp tục).
- **Screen Reader & Semantic HTML:**
  - Dùng đúng thẻ ngữ nghĩa `<nav>`, `<main>`, `<header>`, `<article>` (cho Bài đọc), `<button>` (không dùng `<div>` gắn `onClick`).
  - Vùng banner kết quả Đúng/Sai của Practice đặt `role="status"` / `aria-live="polite"` để đọc thông báo ngay khi bấm Kiểm tra.
  - Mọi nút chỉ có icon (như nút loa phát âm, nút đóng `✕`) bắt buộc có `aria-label` mô tả rõ ràng.

### 6.2. Core Web Vitals & Mobile Ergonomics
- **LCP (Largest Contentful Paint):** `< 1.8s` (Tách dữ liệu JSON theo từng Unit, không tải toàn bộ file sách 1.5MB ngay lúc mở trang).
- **INP (Interaction to Next Paint):** `< 100ms` (Lật thẻ Flashcard và chọn Word Bank dùng CSS Transform/Opacity trên GPU, không trigger layout reflow).
- **CLS (Cumulative Layout Shift):** `< 0.05` (Đặt `min-height` cố định cho thẻ Flashcard và vùng phản hồi Practice để trang không bị nhảy giật khi lật thẻ hoặc hiện giải thích).
- **Chống zoom nhầm trên iOS:** Input trong Typing Mode và Search đặt `font-size >= 16px` để Safari iOS không tự động phóng to màn hình khi focus.
