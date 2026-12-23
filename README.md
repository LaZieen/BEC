# Business Vocabulary in Practice — Web App (Local-First & Cloudflare Workers)

Ứng dụng web học **Business Vocabulary in Practice** (tối ưu đồng thời cho **Máy tính** & **Điện thoại**, giao diện **Swiss/Notion kết hợp sắc độ Neutral Pastel dịu mắt**), lưu tiến độ theo mô hình **Local-First (`IndexedDB` + Xuất/Nhập `.json`)** và hỗ trợ đồng bộ thủ công giữa thiết bị qua **Cloudflare Workers + D1**.

---

## Cách chạy trên Local & Deploy lên Cloudflare Workers

### Chạy Local (Windows PowerShell)
```powershell
npm.cmd install
npm.cmd run dev
```

Để thử API đồng bộ trên local, mở thêm terminal:
```powershell
npx wrangler d1 migrations apply bizvocab-sync --local
npx wrangler dev --local --ip 127.0.0.1 --port 8787
```
Vite proxy `/api/*` sang Worker local ở cổng `8787`.

### Build Production (kèm ETL dữ liệu từ `data/` & PWA)
```powershell
npm.cmd run build
```
Lệnh build tự động chạy `scripts/prepare-data.ts` (áp dụng `data/vocab_en_vi.json` và `data/exercise_overrides.json`), kiểm tra TypeScript (`tsc --noEmit`), rồi đóng gói Vite + PWA vào `dist/`.

### Deploy lên Cloudflare Workers

Ứng dụng phục vụ giao diện tĩnh qua Workers Static Assets và dùng Worker + D1 cho API đồng bộ thủ công. Dữ liệu học vẫn lưu cục bộ; chỉ gửi/nhận khi bấm **Đồng bộ ngay**.

1. Cài/đăng nhập Wrangler: `npx wrangler login`.
2. Tạo D1 database: `npx wrangler d1 create bizvocab-sync`.
3. Chép `database_id` mà lệnh trả về vào `wrangler.jsonc`, thay giá trị `REPLACE_WITH_D1_DATABASE_ID`.
4. Chạy migration: `npx wrangler d1 migrations apply bizvocab-sync --remote`.
5. Build và deploy:
   ```powershell
   npm.cmd run build
   npx wrangler deploy
   ```

`wrangler.jsonc` thiết lập SPA fallback cho Workers Static Assets và chuyển `/api/*` qua Worker. `public/_headers` chứa cache/security headers. Không commit khóa đồng bộ của người dùng vào Git; khóa được lưu trên thiết bị và gửi qua HTTPS khi họ chủ động bấm đồng bộ.

---

## Tài liệu chi tiết

1. **[PRD.md](./docs/PRD.md)** — Đặc tả Sản phẩm, Luồng Học Tập (Duolingo Path → Node Popover → Học / Flashcard / Practice), Hệ thống "Từ đã quên" (Leitner/SM-2 nhẹ).
2. **[DESIGN_SYSTEM.md](./docs/DESIGN_SYSTEM.md)** — Hệ thống Thiết kế **Swiss/Notion Monochrome + 12 sắc độ Neutral Pastel** cho các Chủ đề/Unit, Typography, 8pt Grid, Floating Bottom Dock, `Lucide 1.5px`, và chuẩn **WCAG 2.2**.
3. **[ARCHITECTURE.md](./docs/ARCHITECTURE.md)** — Kiến trúc kỹ thuật (**Vite + React + TypeScript + Tailwind CSS + IndexedDB + PWA**) & cấu trúc pipeline dữ liệu.
4. **[DEBUG.md](./DEBUG.md)** — Nhật ký rà soát & sửa toàn bộ lỗi dữ liệu/OCR/Practice trên 66 Units.

---

## Tóm tắt 12 Quyết định đã chốt (Discovery Summary)

| Hạng mục | Quyết định đã thống nhất |
| :--- | :--- |
| **1. Nền tảng & Đồng bộ** | Web App (PWA) deploy trên **Netlify**, đồng bộ Cloud nhẹ (tài khoản đơn giản / Sync Code) để học liền mạch giữa Máy tính và Điện thoại |
| **2. Kiến trúc lộ trình (IA)** | Cấu trúc **2 tầng**: Danh sách **Chủ đề lớn (Modules)** → bên trong là **Chuỗi bài học ziczac kiểu Duolingo** |
| **3. Quy tắc mở khóa** | **Mở tự do tất cả bài** (Non-blocking theo chuẩn User Control), làm nổi bật **"Bài tiếp theo / Đề xuất"** trên đường đi |
| **4. Entry vào Bài học** | **Duolingo Node Popover / Bottom Sheet**: Bấm vào Node mở bảng chọn nhanh `[Học (Đọc + Tài nguyên)]` \| `[Flashcard]` \| `[Practice]` |
| **5. Tương tác Flashcard** | Lật thẻ + **2 nút đánh giá tối giản** (`Quên` / `Đã nhớ`), hỗ trợ vuốt trên Mobile & phím tắt (`Space`, `←`, `→`) trên PC; từ `Quên` lặp lại cuối phiên & lưu vào `Từ đã quên` |
| **6. Trải nghiệm Practice** | **Stepper từng câu kiểu Duolingo** dùng dữ liệu bài tập của sách, thanh tiến độ trên cùng, bấm `Kiểm tra` phản hồi Đúng/Sai tức thì + đáp án chuẩn, câu sai cho làm lại cuối bài |
| **7. Thao tác nhập Practice** | **Mobile-First**: Mặc định dùng Word Bank / Ghép cặp / Trắc nghiệm; có nút chuyển sang **Chế độ gõ tay** + chấm điểm có độ dung sai lỗi gõ nhẹ |
| **8. Từ đã quên & Đo lường** | **Leitner/SM-2 nhẹ**: Từ quên cần nhớ lại đúng **2–3 lần** qua các lượt ôn mới "tốt nghiệp"; Home hiển thị **Daily Goal, Streak, Accuracy %, Mastered / Cần ôn** |
| **9. Điều hướng Responsive** | **Floating Bottom Dock + 4 Tab** (`Home`, `Bài học`, `Từ đã quên`, `Cài đặt`): Thanh điều hướng nổi gọn gàng ở cạnh dưới cho cả Mobile và Desktop; thanh Search đặt ở Header |
| **10. Ngôn ngữ Thiết kế** | **Swiss/Notion Monochrome** (95% Trắng/Đen/Xám, bỏ hình minh họa hoạt hình, `Lucide 1.5px`), chỉ điểm màu ngữ nghĩa nhẹ khi báo Đúng/Sai (kèm icon `✓`/`✕`), có Dark Mode |
| **11. Trợ năng Học tập** | Phát âm **Web Speech API** (chọn giọng Anh-Anh / Anh-Mỹ, tốc độ `0.8x–1.0x`), Tooltip xem nghĩa nhanh khi bấm vào từ trọng tâm trong Bài đọc, PWA installable, chỉnh Cỡ chữ & Mục tiêu ngày |
| **12. Tech Stack & Tài liệu** | **Vite + React + TypeScript + Tailwind CSS + Netlify Functions/DB + PWA**; bộ 3 tài liệu `.md` chuyên sâu tại `docs/` |

---

## Dữ liệu nguồn hiện có trong `data/`

Thư mục [`data/`](./data) hiện chứa sẵn các tài nguyên đã tách và làm sạch từ sách (*chưa đọc chi tiết schema ở bước đặc tả theo yêu cầu*):
- `units/`, `units_md/`
- `dataset.json`, `vocabulary.json`, `vocabulary.csv`, `exercises_with_keys.json`
- `index_clean.json`, `INDEX.md`, `full_book_clean.md`, `cleaning_report.json`, `README.md`

> **Bước đầu tiên khi bắt đầu code:** Kiểm tra cấu trúc JSON thực tế của `index_clean.json`, `dataset.json`, `vocabulary.json` và `exercises_with_keys.json` để viết script chuẩn hóa (`scripts/prepare-data.ts`) tách nhỏ dữ liệu theo từng Unit trước khi build giao diện.
