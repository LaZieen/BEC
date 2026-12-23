# Product Requirements Document (PRD) — Business Vocab Practice Web App

**Phiên bản:** 1.0  
**Trạng thái:** Ready for Implementation  
**Nền tảng mục tiêu:** Responsive Web App & PWA (Mobile + Desktop), deploy trên **Netlify**

---

## 1. Mục tiêu Sản phẩm & Người dùng

### 1.1. Tầm nhìn
Xây dựng một ứng dụng web học **Business Vocabulary in Practice** có cấu trúc dẫn dắt như **Duolingo** nhưng mang thẩm mỹ tối giản, sạch sẽ, tập trung cao độ (**Swiss / Notion Monochrome — Trắng & Đen**). Người học có thể bắt đầu một phiên học 3–5 phút trên điện thoại hoặc làm bài tập chuyên sâu trên máy tính với dữ liệu tiến độ đồng bộ liền mạch.

### 1.2. Đối tượng sử dụng & Ngữ cảnh học
- **Học nhanh trên Điện thoại (Mobile-First):** Ôn Flashcard, lướt từ đã quên, làm Practice bằng thao tác một tay (Word Bank, chạm chọn, vuốt thẻ) khi đang di chuyển hoặc nghỉ giữa giờ.
- **Học sâu trên Máy tính (Desktop):** Đọc kỹ bài đọc ngữ cảnh (`Reading`), gõ phím trả lời bài tập (`Typing Mode`), tra cứu từ vựng bằng phím tắt (`Space`, `Enter`, `←`, `→`).

---

## 2. Kiến trúc Thông tin (Information Architecture)

### 2.1. Điều hướng chính (4 Tab Cốt lõi)
Thanh điều hướng nổi ở cạnh dưới (**Floating Bottom Dock** đồng nhất cho cả Mobile & Desktop) gồm đúng **4 mục** (kèm thanh Search đặt tại Header của mục Bài học):

| Tab | Route | Vai trò chính |
| :--- | :--- | :--- |
| **Home** | `/` | Tổng quan tiến độ (KPIs), mục tiêu ngày, Streak, nút học tiếp nhanh và cảnh báo số "Từ đã quên" cần ôn. |
| **Bài học** | `/lessons` | Danh sách Chủ đề lớn (Modules) kèm thanh tìm kiếm ở Header; bấm vào Chủ đề để mở chuỗi bài học ziczac. |
| **Từ đã quên** | `/review` | Kho từ yếu & hàng đợi ôn tập giãn cách (Leitner/SM-2 nhẹ); hiển thị badge đếm số từ đến hạn ôn. |
| **Cài đặt** | `/settings` | Giao diện Sáng/Tối, mục tiêu ngày, giọng đọc TTS (UK/US & tốc độ), cỡ chữ đọc bài, đồng bộ Cloud & Export/Import. |

### 2.2. Sơ đồ luồng điều hướng tổng thể

```mermaid
flowchart TD
    accTitle: Information Architecture and Lesson Flow
    accDescr: Navigation from the four primary tabs into modules, the Duolingo-style zig-zag lesson path, node popover actions, and distraction-free study modes.

    Nav["Điều hướng chính (4 Tab)<br/>Home | Bài học | Từ đã quên | Cài đặt"]

    Nav --> Home["Home Dashboard<br/>KPIs + Tiếp tục học"]
    Nav --> Modules["Bài học — Danh sách Chủ đề lớn<br/>+ Thanh Search ở Header"]
    Nav --> Review["Từ đã quên<br/>Hàng đợi Leitner/SM-2"]
    Nav --> Settings["Cài đặt<br/>Theme, TTS, Mục tiêu, Sync"]

    Modules -->|"Chọn 1 Chủ đề"| Path["Chuỗi bài học ziczac (Duolingo Path)<br/>Mở tự do + Highlight 'Tiếp theo'"]
    Path -->|"Bấm vào Node Bài học"| Popover["Node Popover / Bottom Sheet<br/>3 hành động nhanh"]

    Popover --> Learn["1. Học (Đọc + Tài nguyên)<br/>Distraction-free Fullscreen"]
    Popover --> Flash["2. Flashcard Từ vựng<br/>Distraction-free Fullscreen"]
    Popover --> Practice["3. Practice (Dữ liệu sách)<br/>Distraction-free Stepper"]

    Flash -->|"Bấm 'Quên' / Vuốt trái"| Review
    Practice -->|"Câu sai -> Tùy chọn lưu từ"| Review
    Review -->|"Bấm 'Ôn tập ngay'"| ReviewSession["Phiên ôn tập Tập trung<br/>Nhớ đúng 2-3 lượt -> Tốt nghiệp"]
```

---

## 3. Đặc tả Chi tiết Từng Màn hình & Tính năng

### 3.1. Home (`/`)
- **Greeting & Quick Resume Card (CTA chính):**
  - Hiển thị tên Chủ đề & Bài học đang học dở hoặc bài **"Tiếp theo"** được đề xuất.
  - Nút hành động chính `Tiếp tục học` đưa thẳng tới Unit tương ứng.
- **Dashboard Chỉ số Đo lường (Learning KPIs — 2x2 Grid trên Mobile, 4 Cards ngang trên Desktop):**
  1. **Mục tiêu ngày (Daily Goal):** Thanh/vòng tiến độ tối giản (vd: `12 / 20 thẻ` hoặc `1 / 2 bài hôm nay`).
  2. **Chuỗi ngày (Streak):** Số ngày duy trì học liên tiếp (`tabular-nums`).
  3. **Đã thành thạo (Mastered):** `Số từ đã thuộc / Tổng số từ trong sách` + `% hoàn thành`.
  4. **Độ chính xác (Accuracy):** Tỉ lệ trả lời đúng trung bình trong Practice (7 ngày gần nhất / toàn thời gian).
- **Card Nhắc ôn "Từ đã quên" (Conditional):**
  - Chỉ hiển thị nổi bật khi có từ đến hạn ôn (`dueCount > 0`), kèm nút `Ôn ngay (X từ)`.

### 3.2. Bài học — Danh sách Chủ đề lớn (`/lessons`)
- **Header Search:** Thanh tìm kiếm tối giản trên đầu trang cho phép lọc nhanh theo tên Chủ đề, tên Bài (Unit) hoặc tìm kiếm từ vựng tiếng Anh/nghĩa trên toàn bộ sách.
- **Danh sách Module Cards (giống cấu trúc ảnh mẫu 2 nhưng tối giản Trắng/Đen):**
  - Mỗi thẻ hiển thị:
    - Icon đường nét `Lucide 1.5px` đại diện chủ đề (đặt trong khung vuông bo góc tối giản, nền xám nhạt `#F4F4F5`).
    - Tên Chủ đề lớn.
    - Metadata tóm tắt: `X bài · Y từ vựng` (dùng `tabular-nums`).
    - Thanh tiến độ mảnh (`2px–4px` đen trên nền xám nhạt) + icon `ChevronRight`.

### 3.3. Chuỗi bài học Duolingo (`/lessons/:moduleId`)
- **Header cố định (Sticky Sub-header):** Nút quay lại `←`, tên Chủ đề lớn, và tóm tắt tiến độ tổng của Chủ đề (`X/Y bài`, `A/B thẻ`).
- **Chuỗi Node Ziczac (Winding Path):**
  - Các bài học (`Bài 1`, `Bài 2`, `Bài 3`, ...) xếp dọc và lệch trái/phải nhịp nhàng theo đường nối nét đứt dọc (`SVG dashed path`).
  - **Không dùng hình thú minh họa rườm rà:** Giữ khoảng trắng sạch sẽ quanh đường đi để tối ưu tập trung.
  - **Quy tắc mở khóa (Non-blocking):**
    - Tất cả các bài đều **mở tự do** (không hiện ổ khóa chặn người học).
    - Bài được hệ thống xác định là **"Tiếp theo" (Next Recommended)** có viền đậm `#09090B` (`2px`), nhãn nhỏ `Tiếp theo` phía trên hoặc trong card.
  - **Nội dung mỗi Node Card:**
    - Tên bài / Tiêu đề chủ đề của Unit.
    - 3 chấm/icon tiến độ nhỏ thể hiện trạng thái hoàn thành 3 chặng: `[Đọc] · [Flashcard] · [Practice]`.
    - Chỉ số tiến độ (ví dụ `0/10` hoặc `100%`).
- **Node Popover / Bottom Sheet (khi bấm vào một Node):**
  - Trên **Desktop**: Hiện Popover neo ngay cạnh Node (đóng khi click ngoài hoặc nhấn `Esc`).
  - Trên **Mobile**: Hiện Bottom Sheet trượt từ đáy lên (vuốt xuống hoặc chạm nền tối để đóng).
  - Hiển thị tóm tắt tên Unit + 3 nút hành động rõ ràng (mỗi nút kèm trạng thái `Chưa học` / `Đã xong` / `% điểm`):
    1. **`Học (Đọc & Tài nguyên)`** — Vào đọc bài ngữ cảnh & tài nguyên Unit.
    2. **`Flashcard`** — Vào luyện bộ thẻ từ vựng của Unit (`X thẻ`).
    3. **`Practice`** — Vào làm chuỗi câu hỏi bài tập của Unit (`Y câu`).

### 3.4. Chế độ Học — Bài đọc & Tài nguyên (`/lesson/:unitId/learn`)
- **Ẩn thanh điều hướng:** Toàn bộ các chế độ học toàn màn hình ẩn hoàn toàn Floating Bottom Dock để tránh phân tâm, nhường vùng dưới cho nút thao tác học.
- **Bài đọc ngữ cảnh (Reading Passage):**
  - Định dạng chuẩn sách/Notion sạch sẽ, cột chữ tối ưu độ rộng (`60ch–70ch`), giãn dòng thoáng (`1.7`).
  - **Tương tác từ trọng tâm (Interactive Term Tooltip):** Các từ vựng thuộc danh sách từ của Unit xuất hiện trong bài đọc được gạch chân nét đứt mảnh (`border-b border-dashed`).
  - Khi người học **chạm/click** vào từ gạch chân, hiện Popover/Tooltip ngay tại chỗ gồm: Từ vựng, loại từ, phiên âm (nếu có), nút loa phát âm TTS, giải nghĩa/ví dụ, và nút `Ghim vào Từ đã quên` nếu cần.
- **Tài nguyên bổ sung (Resources / Notes / Collocations):**
  - Trình bày dạng Accordion hoặc các khối card tối giản bên dưới bài đọc (tùy theo dữ liệu Unit có sẵn bảng biểu, collocations, lưu ý ngữ pháp hay không).
- **Sticky Footer CTA:**
  - Nút `Đánh dấu đã đọc & Chuyển sang Flashcard →`.

### 3.5. Chế độ Flashcard (`/lesson/:unitId/flashcards`)
*Mở ở chế độ tập trung toàn màn hình.*
- **Top Bar:** Nút `✕`, thanh tiến độ mỏng (`Đã xong / Tổng số thẻ`), nút đổi nhanh chiều thẻ (Mặc định: `Mặt trước: Từ tiếng Anh` → `Mặt sau: Nghĩa & Ví dụ`), và nút cài đặt TTS nhanh.
- **Thẻ Flashcard (Center Stage):**
  - **Mặt trước:** Từ vựng (chữ lớn đậm), Loại từ (`n.`, `v.`, `adj.`...), Phiên âm (nếu có trong data), Nút Loa phát âm (Web Speech API — hỗ trợ tự động đọc khi mở thẻ nếu bật trong Cài đặt).
  - **Mặt sau (khi bấm vào thẻ hoặc nhấn `Space`):** Nghĩa / Giải thích từ data, Câu ví dụ ngữ cảnh từ sách (có nút nghe đọc cả câu ví dụ), Collocations / Từ đồng nghĩa (nếu có).
- **Cơ chế đánh giá 2 mức tối giản:**
  - 2 nút bấm lớn ở đáy màn hình (`height >= 52px`, đạt chuẩn vùng chạm mobile):
    - Trái: **`Quên`** (Icon `RotateCcw` / `X`, phím tắt `←` hoặc `1`, hỗ trợ vuốt thẻ sang trái trên mobile).
    - Phải: **`Đã nhớ`** (Icon `Check`, phím tắt `→` hoặc `2`, hỗ trợ vuốt thẻ sang phải trên mobile).
- **Vòng lặp Active Recall trong phiên:**
  - Thẻ bấm **`Quên`**:
    1. Lập tức được đưa vào hàng đợi **lặp lại ở cuối phiên hiện tại** cho đến khi người học bấm `Đã nhớ` (giúp ghi nhớ ngắn hạn ngay trong buổi).
    2. Tự động ghi nhận/reset vào mục **Từ đã quên** (`/review`) với trạng thái Leitner Box 1.
- **Màn hình tổng kết phiên:** Thống kê `Số thẻ nhớ ngay lượt đầu`, `Số thẻ đã bấm Quên (đã thêm vào danh sách ôn)`, nút `Chuyển sang Practice →` hoặc `Ôn lại bộ thẻ`.

### 3.6. Chế độ Practice (`/lesson/:unitId/practice`)
*Mở ở chế độ tập trung toàn màn hình, sử dụng dữ liệu từ `exercises_with_keys.json`.*
- **Top Bar:** Nút `✕`, thanh tiến độ (`Câu hiện tại / Tổng số câu`), và nút Toggle chế độ nhập (`Chọn từ / Chạm` ↔ `Gõ phím`).
- **Trình tự câu hỏi từng bước (Duolingo Stepper):**
  - Mỗi bước hiển thị **1 câu hỏi** (hoặc nhóm câu gắn chặt chung 1 đoạn ngữ cảnh ngắn có thanh cuộn gọn).
  - Nếu câu hỏi quá dài hoặc cần ngữ cảnh của bài tập, giữ hộp ngữ cảnh cố định gọn phía trên và vùng thao tác ở nửa dưới màn hình (vừa tầm ngón cái trên điện thoại).
- **Các dạng tương tác chuẩn Mobile-First:**
  1. **Word Bank (Chạm mảnh từ):** Với bài điền khuyết (*fill-in-the-blank*), cung cấp các mảnh từ có sẵn (gồm đáp án đúng + từ nhiễu cùng Unit) để chạm ghép vào ô trống.
  2. **Typing Mode (Gõ phím tùy chọn):** Khi người dùng bật nút `Gõ tay` (hoặc chủ động chọn làm mặc định trên PC), ô nhập văn bản hiện ra. Áp dụng chuẩn chấm điểm linh hoạt:
     - Bỏ qua chữ hoa/thường và khoảng trắng thừa đầu/cuối hoặc dấu chấm cuối câu.
     - Nếu lệch đúng **1 ký tự** (Levenshtein distance = 1, với từ ≥ 5 ký tự): đánh dấu **Chấp nhận / Cảnh báo "Gần đúng — chú ý chính tả"** hoặc hiển thị chính tả chuẩn.
  3. **Multiple Choice (Trắc nghiệm 1 chạm):** Cho các câu chọn đáp án A/B/C/D hoặc chọn nghĩa đúng.
  4. **Matching (Ghép cặp):** Ghép 4–5 cặp từ vựng – định nghĩa trên 2 cột sạch sẽ bằng thao tác chạm lần lượt.
- **Phản hồi tức thì (Bottom Feedback Banner):**
  - Nút `Kiểm tra` (khi chưa chọn) → Sau khi bấm, hiện dải banner cố định phía dưới:
    - **Đúng:** Banner nền xanh rất nhạt (kèm icon `✓` và dòng giải thích/đáp án từ sách) + nút `Tiếp tục` (`Enter`).
    - **Sai:** Banner nền đỏ rất nhạt (kèm icon `✕`, hiển thị rõ **Đáp án chuẩn của sách**, và giải thích nếu có) + nút `Đã hiểu / Tiếp tục`.
- **Hàng đợi làm lại cuối bài:** Các câu làm sai được đẩy xuống cuối phiên để người học tự làm lại một lần nữa cho đến khi hoàn thành 100% chuỗi câu hỏi.
- **Kết nối với "Từ đã quên":** Ở màn hình tổng kết Practice, nếu người học làm sai những câu liên quan đến từ vựng trọng tâm, hệ thống liệt kê các từ đó và cho phép tích chọn (hoặc tự động gợi ý) đưa vào mục **Từ đã quên**.

### 3.7. Kho "Từ đã quên" & Ôn tập Giãn cách (`/review`)
- **Cơ chế Leitner / SM-2 nhẹ (Spaced Repetition State Machine):**

```mermaid
stateDiagram-v2
    accTitle: Forgotten Word Leitner State Machine
    accDescr: Lifecycle of a forgotten word across spaced repetition boxes until graduation to Mastered status.

    [*] --> Box1: Bấm "Quên" ở Flashcard hoặc thêm từ Practice
    Box1 --> Box2: Ôn đúng (Lượt 1) / Hẹn +1 ngày
    Box2 --> Box3: Ôn đúng (Lượt 2) / Hẹn +3 ngày
    Box3 --> Mastered: Ôn đúng (Lượt 3) / Hẹn +7 ngày -> Tốt nghiệp
    Box2 --> Box1: Bấm "Quên" khi ôn
    Box3 --> Box1: Bấm "Quên" khi ôn
    Mastered --> Box1: Người học bấm "Quên lại" sau này
```

- **Quy tắc tốt nghiệp:** Một từ trong **Từ đã quên** cần được nhớ lại đúng **3 lượt ôn giãn cách** (hoặc **2 lượt** — cấu hình mặc định 3 lượt qua Box 1 → Box 2 → Box 3) mới chuyển sang `Mastered` và rời khỏi danh sách `Từ đã quên`.
- **Giao diện trang `/review`:**
  - Bộ lọc nhanh: `Cần ôn hôm nay (Due)` | `Tất cả từ đang quên` | Lọc theo Chủ đề/Bài.
  - Nút CTA lớn: **`Ôn tập ngay (X từ)`** — chạy phiên Flashcard / Recall tập trung cho các từ đến hạn.
  - Danh sách từ bên dưới hiển thị sạch sẽ: Từ, nghĩa ngắn, chỉ báo tiến độ nhớ (3 vạch/chấm nhỏ `● ● ○`), nút nghe loa nhanh, và nút thao tác thủ công (`Đánh dấu đã thuộc` nếu người học chắc chắn đã nhớ).

### 3.8. Cài đặt (`/settings`)
Chia nhóm tối giản theo phong cách iOS/Notion Settings:
1. **Giao diện (Appearance):** Chọn `Sáng (Light)`, `Tối (Dark)`, hoặc `Theo hệ thống (System)`; Chỉnh **Cỡ chữ bài đọc** (`Nhỏ 16px` / `Vừa 18px` / `Lớn 20px`).
2. **Học tập & Âm thanh (Study & Audio):**
   - **Mục tiêu hàng ngày (Daily Goal):** Chọn số thẻ/câu mỗi ngày (`10 / 20 / 30 / 50`).
   - **Giọng đọc TTS:** `Anh - Anh (en-GB)` | `Anh - Mỹ (en-US)`.
   - **Tốc độ đọc:** `0.8x (Chậm)` | `1.0x (Chuẩn)` | `1.15x`.
   - **Tự động phát âm** khi mở Flashcard mới (Bật/Tắt).
   - **Chế độ nhập Practice mặc định:** `Word Bank (Chạm chọn)` | `Gõ phím`.
3. **Đồng bộ & Dữ liệu (Cloud Sync & Backup):**
   - Trạng thái kết nối Cloud (Đã đồng bộ lúc `HH:MM` / Ngoại tuyến).
   - Quản lý mã đồng bộ / Tài khoản (`Sync Code` hoặc đăng nhập nhanh) + nút `Đồng bộ ngay`.
   - Nút `Export JSON (Sao lưu)` & `Import JSON (Khôi phục)` để luôn có bản dự phòng độc lập.
   - Nút `Reset tiến độ` (có hộp thoại xác nhận 2 bước tránh bấm nhầm).

---

## 4. Bộ Tiêu chuẩn Đo lường & Đánh giá Chất lượng (Measurement Frameworks)

Để đảm bảo sản phẩm thực sự phục vụ tốt mục tiêu học từ vựng chuyên ngành và thân thiện trên cả Mobile lẫn Desktop, sản phẩm áp dụng **2 bộ khung đo lường chuẩn**:

### 4.1. Bộ chỉ số Đo lường Hiệu quả Học tập (Learning Effectiveness KPIs)

| Chỉ số (Metric) | Công thức / Định nghĩa | Mục tiêu / Ý nghĩa |
| :--- | :--- | :--- |
| **Daily Goal Completion Rate** | Số ngày đạt mục tiêu ngày / Tổng số ngày có hoạt động | Đảm bảo thói quen học đều đặn, không quá tải |
| **First-Pass Practice Accuracy (%)** | Số câu đúng ngay lần đầu / Tổng số câu làm trong phiên | Đo mức độ hiểu thực sự từ phần Học + Flashcard trước khi làm Practice |
| **Forgotten-Word Graduation Rate** | Số từ rời Box 3 sang `Mastered` / Tổng số từ từng rơi vào `Từ đã quên` | Đo khả năng chuyển từ trí nhớ ngắn hạn sang dài hạn |
| **Active Recall Recovery Rate** | % từ `Box 1` lên `Box 2` trong lần ôn kế tiếp | Phát hiện từ vựng/khái niệm khó cần đọc lại ngữ cảnh sách |
| **Unit Mastery Velocity** | Thời gian trung bình hoàn thành đủ 3 chặng (`Đọc + Flashcard + Practice`) của 1 Unit | Tối ưu độ dài phiên học lý tưởng (mục tiêu **5–10 phút/Unit**) |

### 4.2. Chuẩn Đo lường Khả năng Sử dụng (Nielsen's 10 Usability Heuristics)

| Nguyên lý Nielsen | Áp dụng cụ thể trong Web App |
| :--- | :--- |
| **1. Visibility of system status** | Thanh tiến độ trong Flashcard/Practice; 3 chấm trạng thái trên từng Node; badge số từ cần ôn trên Floating Bottom Dock; trạng thái "Đã đồng bộ Cloud". |
| **2. Match between system & real world** | Ngôn ngữ tiếng Việt tự nhiên cho giao diện điều hướng; thuật ngữ học tập quen thuộc (`Bài đọc`, `Flashcard`, `Từ đã quên`, `Kiểm tra`). |
| **3. User control and freedom** | Mở khóa tự do toàn bộ bài học (không ép buộc tuần tự); nút `✕` thoát phiên học bất cứ lúc nào; cho phép chuyển qua lại Word Bank ↔ Gõ phím. |
| **4. Consistency and standards** | Dùng nhất quán 1 bộ icon `Lucide 1.5px`; vị trí nút chính luôn ở cạnh dưới trong tầm ngón cái; phím tắt thống nhất (`Space`, `Enter`, `←`, `→`). |
| **5. Error prevention** | Dùng Word Bank mặc định trên mobile để tránh lỗi gõ sai bàn phím nhỏ; hộp thoại xác nhận trước khi `Reset tiến độ`. |
| **6. Recognition rather than recall** | Từ trọng tâm trong Bài đọc gạch chân rõ ràng, chạm là hiện nghĩa; Node Popover hiển thị sẵn phần nào đã học / chưa học. |
| **7. Flexibility and efficiency of use** | Phím tắt đầy đủ cho người dùng Desktop; thao tác vuốt & chạm một tay cho Mobile; Header Search nhảy thẳng tới Unit hoặc từ cần tra. |
| **8. Aesthetic and minimalist design** | Loại bỏ hình minh họa gây nhiễu; bảng màu Trắng/Đen/Xám sạch sẽ; Floating Bottom Dock gọn nhẹ; chế độ học toàn màn hình ẩn hết menu điều hướng. |
| **9. Help users recognize, diagnose, and recover from errors** | Khi làm sai Practice, hiển thị ngay đáp án đúng + lý do + đẩy câu sai về cuối phiên để sửa sai ngay; cảnh báo "Gần đúng" nếu chỉ gõ nhầm 1 ký tự. |
| **10. Help and documentation** | Tooltip hướng dẫn phím tắt tinh tế trên Desktop (ví dụ hiển thị `[Space] Lật thẻ` mờ ở đáy thẻ). |

### 4.3. Ngưỡng Kiểm định UX trước khi Phát hành (Acceptance Benchmarks)
- **System Usability Scale (SUS):** Thiết kế luồng thao tác đạt mục tiêu tự đánh giá **≥ 80/100**.
- **Time-to-First-Interaction:** Từ lúc mở web đến khi bắt đầu lật thẻ hoặc làm câu hỏi đầu tiên **≤ 2–3 thao tác chạm/click**.
- **Mobile Ergonomics:** 100% thao tác chính trong Flashcard và Practice thực hiện được bằng **1 tay (ngón cái ở 1/3 dưới màn hình)**.
