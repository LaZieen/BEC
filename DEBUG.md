# DEBUG & LOCAL IMPROVEMENT BACKLOG — Business Vocabulary in Practice

**Cập nhật:** 2026-12-23  
**Chế độ vận hành:** **Local-First (`IndexedDB` + Xuất/Nhập `.json`)** — Đã gỡ bỏ hoàn toàn Netlify; sẵn sàng deploy qua **GitHub → Cloudflare Pages** (`public/_redirects`, `public/_headers`).

---

## 5. Đợt Sửa lỗi Sâu, Pastel Neutral & Di chuyển sang Cloudflare Pages (2026-12-23)

- [x] **Sửa tận gốc `prepare-data.ts`:**
  - Chạy bộ tách inline marker `(1)..(N)` **trước** bộ tách số đầu dòng để không còn tình trạng dòng bắt đầu bằng `(2)` nuốt các mốc `(3)..(6)` (như `3.1`).
  - Trích riêng từng câu/mệnh đề chứa đúng mốc `(num)` và ẩn các mốc phụ không liên quan.
  - Làm sạch ký tự bullet OCR (`•`, `·`) và tách/gộp mảnh từ lỗi (`putting ideas` + `into practice` → `putting ideas into practice`, `biogs` → `blogs`, `expansion grep` → `expansion`, `four ts` → `four Cs`, `1,1!der` → `under licence`, loại bỏ các nửa từ gãy).
  - Gỡ meta-note OCR trong `data/vocab_en_vi.json` (`40` mục).
  - Lọc `wordBankChips` (không còn mảnh từ gãy, không chứa bullet/số rác, ưu tiên từ trọng tâm `inIndex: true`).
- [x] **Sửa dữ liệu 2 cột OCR bằng `data/exercise_overrides.json`:**
  - Đã xử lý sạch hơn `35` bài bị trộn 2 cột / cụt câu dẫn / thiếu bảng (`3.1`, `3.2`, `3.3`, `5.2`, `6.2`, `7.2`, `8.1`, `11.1`, `12.3`, `13.1`, `14.1`, `14.2`, `16.3`, `18.2`, `19.2`, `20.1`, `21.2`, `23.2`, `26.3`, `30.2`, `31.3`, `34.2`, `34.3`, `35.3`, `37.3`, `39.2`, `41.1`, `42.1`, `44.1`, `45.1`, `46.1`, `47.1`, `48.1`, `49.3`, `51.1`, `52.1`, `52.2`, `53.2`, `53.3`, `59.1`, `63.2`).
- [x] **Sửa hiển thị `PracticePage.tsx` & `practiceHelpers.ts`:**
  - Không tự chèn ô trống `[...]` vào cuối câu hỏi dạng `Match / Replace / Choice / Self-check` (chấm dứt lỗi ô trống sau email `jmartin@duvalandsmith.fr` ở bài `3.1`).
  - Tự động cuộn và highlight mốc `(X)` trong hộp ngữ cảnh & ngay trong câu hỏi.
  - Render các đáp án/bài tập bảng có dấu `|` thành HTML `<table>` cuộn ngang gọn trên điện thoại.
- [x] **Màu Neutral Pastel (Light & Dark Mode):**
  - Thêm 12 bảng màu Neutral Pastel tinh tế (`--pastel-1-*` .. `--pastel-12-*`) qua `src/lib/moduleTheme.ts`, áp dụng cho `ModulesPage`, `ModulePathPage`, `ZigZagPath` (nối, thẻ Unit, nhãn `TIẾP THEO`, step pills), và `HomePage`.
- [x] **Gỡ bỏ hoàn toàn Netlify & Chuẩn bị Cloudflare Pages:**
  - Xóa `netlify/`, `netlify.toml`, `.netlify/`, `src/lib/sync.ts`, gỡ `@netlify/database` & `@netlify/functions` khỏi `package.json` (giảm 335 package thừa) và dọn code sync chết khỏi `src/types/index.ts`, `src/store/useAppStore.ts`, `HomePage.tsx`, `SettingsPage.tsx`.
  - Thêm `public/_redirects` và `public/_headers` chuẩn cho Cloudflare Pages.

---

## 1. Hạng mục bị gián đoạn ở lượt trước — ĐÃ HOÀN TẤT

> Yêu cầu: *"Các từ vựng có thêm phần giải thích nghĩa bằng tiếng Anh và tiếng Việt (nhưng tiếng Việt chỉ xuất hiện sau khi nhấn button `Translate`), dịch sát với ngữ cảnh từng bài."*

- [x] **Bộ từ điển ngữ cảnh Song ngữ Anh – Việt (`2.509 / 2.509` mục từ trên toàn bộ `66 / 66` Units):**
  - Đã tổng hợp và lưu cố định tại [`data/vocab_en_vi.json`](./data/vocab_en_vi.json) (`0` từ bị thiếu nghĩa).
  - Pipeline [`scripts/prepare-data.ts`](./scripts/prepare-data.ts) tự động nạp `data/vocab_en_vi.json` mỗi lần chạy `npm.cmd run prepare-data`, đảm bảo 100% từ vựng trong `public/data/units/unit-01..66.json` và `public/data/search-index.json` đều có đủ `definition` (tiếng Anh) và `viMeaning` (tiếng Việt theo ngữ cảnh kinh doanh).
- [x] **Nút `Translate` ẩn/hiện nghĩa tiếng Việt ([`src/components/ui/TranslateReveal.tsx`](./src/components/ui/TranslateReveal.tsx)):**
  - Mặc định khi tra từ / lật mặt sau thẻ chỉ hiện **`Meaning (EN)`** + **`Ngữ cảnh trong sách`**.
  - Nghĩa tiếng Việt (**`Nghĩa tiếng Việt (theo ngữ cảnh)`**) **chỉ xuất hiện sau khi người học bấm nút `Translate`** (tự động đóng lại khi chuyển sang thẻ mới, chặn nổi bọt sự kiện `stopPropagation` để không bị lật ngược thẻ Flashcard khi bấm).
  - Đã gắn đồng bộ trên toàn bộ 6 khu vực hiển thị từ vựng:
    1. `LearnPage` — Bảng tra nhanh khi bấm từ gạch chân trong bài đọc & danh sách từ cuối bài.
    2. `FlashcardsPage` — Mặt sau thẻ Flashcard.
    3. `ReviewPage` — Danh sách kho `Từ đã quên`.
    4. `ReviewSessionPage` — Mặt sau thẻ trong phiên ôn tập Leitner.
    5. `ModulesPage` — Kết quả tìm kiếm từ vựng trên thanh Search.
    6. `PracticePage` — Danh sách từ gợi ý ôn lại ở màn hình tổng kết Practice.

---

## 2. Báo cáo Dò lỗi Toàn diện Phần `Practice` & Dữ liệu Bài tập (ĐÃ THỰC THI & KIỂM ĐỊNH 66/66 UNITS)

Qua ảnh chụp lỗi thực tế tại **Bài `1.3` — `Câu 6`** và kết quả chạy script quét tự động toàn bộ **66 Units / 175 Bài tập / 937 Câu hỏi**, hệ thống phát hiện **6 nhóm lỗi gốc (Root Causes)** cần sửa trong đợt thực thi kế tiếp:

### BUG-01 (Nghiêm trọng — Nguyên nhân trực tiếp gây lỗi trong ảnh chụp Bài `1.3` Câu 6)
- **Triệu chứng:** Ở bài `1.2` (câu 6–7) và bài `1.3` (câu 5–9), nội dung câu hỏi biến mất, chỉ hiện **`[Câu 6] Câu 6 [...]`**, đồng thời toàn bộ 9 câu của đề bài bị đổ dồn vào hộp xám phía trên.
- **Nguyên nhân gốc (`scripts/prepare-data.ts`, dòng `509`):**
  ```ts
  if (seenFirstNumber && /^[a-j]\s+[a-z"']/i.test(line) && prompts.size >= 3 && !/^\d/.test(line)) {
    break;
  }
  ```
  Biểu thức chính quy dùng cờ `/i` (không phân biệt hoa/thường) để tìm dòng đáp án trắc nghiệm `a..j`. Khi một câu hỏi xuống dòng bắt đầu bằng đại từ nhân xưng in hoa **`I `** (ví dụ dòng `"I really like the _____ .. ."` ở câu 4 bài `1.3`, hoặc `"I feel"` ở câu 5 bài `1.2`) hay chữ **`A `**, parser tưởng nhầm chữ `I` là đáp án trắc nghiệm `(i)` và gọi `break;` thoát vòng lặp ngay lập tức!
- **Phạm vi ảnh hưởng:** **34 bài tập** có dòng bắt đầu bằng `I ` hoặc `A ` bị cắt đứt các câu phía sau.
- **Hướng sửa:**
  1. Bỏ cờ `/i` ở dòng nhận diện đáp án chữ cái thường (`a–j`), chỉ dừng khi thực sự gặp khối danh sách đáp án liên tiếp (`a ...`, `b ...`, `c ...`) hoặc ký hiệu `(a)`, `a)`.
  2. Xử lý các dòng số thứ tự đứng riêng một mình do OCR ngắt dòng (ví dụ ở `1.3`: dòng `"2"` rồi dòng sau mới là `"· Being on the train..."` — lọc sạch luôn ký tự chấm giữa `·` đầu dòng).

---

### BUG-02 (Nghiêm trọng — Các bài đoạn văn điền khuyết / thay thế có số `(1)`, `(2)` nằm giữa câu)
- **Triệu chứng:** Có các bài tập dạng đoạn email, mẩu quảng cáo tuyển dụng hoặc hội thoại (ví dụ `3.1`, `3.2`, `5.2`, `8.1`, `23.2`, `37.3`, `46.1`...) hiển thị toàn bộ các câu là `Câu 1`, `Câu 2`... thay vì trích câu hỏi tương ứng.
- **Nguyên nhân gốc (`scripts/prepare-data.ts`, dòng `513`):**
  `parseNumberedPrompts` chỉ khớp số thứ tự nằm ở **đầu dòng** (`^(?:\((\d{1,2})\)|(\d{1,2})[.)]?)`), trong khi các bài hội thoại/quảng cáo đánh số chèn **ngay giữa dòng văn bản**:
  - Ví dụ `5.2`: `"Melinda: It's ridiculous! We can't (1) get rid of people without a lot of (2) meetings and discussion with (3) employee organizations..."`
  - Ví dụ `3.1`: `"Based in the firm's busy translation department, you will work (2) under the head of translation (3) as part of a team..."`
- **Phạm vi ảnh hưởng:** Góp phần tạo ra tổng cộng **230 câu hỏi** (trên **58 bài tập**) bị rơi vào fallback `prompt: "Câu X"`.
- **Hướng sửa:**
  - Viết thêm bộ tách ngữ cảnh inline `extractInlineNumberedPrompts(lines)`: khi phát hiện các mốc `(1)`, `(2)`, `(3)`... (hoặc `1 _____`, `2 _____`) nằm rải rác trong đoạn văn:
    1. Trích riêng câu văn (hoặc lời thoại) chứa mốc `(${num})` làm `prompt` trực tiếp cho câu hỏi đó (làm nổi bật cụm gạch chân ngay sau `(${num})` hoặc biến `(${num})` thành ô trống `[...]`).
    2. Giữ đoạn văn đầy đủ ở `contextPassage` với định dạng xuống dòng rõ ràng theo từng nhân vật/đoạn, đồng thời **tô sáng (highlight) đúng vị trí `(${num})`** đang hỏi để người học nhìn thấy ngay ngữ cảnh mà không phải dò mắt tìm.

---

### BUG-03 (Lớn — Đề bài `instruction` bị cắt lửng ở `63 / 175` bài tập)
- **Triệu chứng:** Như trong ảnh chụp bài `1.3`, dòng hướng dẫn phía trên cùng bị đứt câu:  
  `"Complete what these people say with appropriate forms of words and expressions from"`  
  còn chữ `"C opposite."` lại bị đẩy xuống dòng đầu tiên của hộp ngữ cảnh bên dưới.
- **Nguyên nhân gốc:** Trong `data/units/unit-XX.json`, trường `instruction` của OCR chỉ lấy đúng `lines[0]`, trong khi các câu hướng dẫn dài 2–3 dòng (ví dụ `1.2`, `1.3`, `2.1`, `3.2`, `4.2`, `5.2`...) tràn sang `lines[1]` và `lines[2]`.
- **Phạm vi ảnh hưởng:** **63 / 175 bài tập** có `instruction` chưa kết thúc bằng dấu chấm câu (`.`, `?`, `!`, `:`).
- **Hướng sửa:** Trong `scripts/prepare-data.ts`, trước khi tách câu hỏi, tự động nối tiếp các dòng đầu của `lines` vào `instruction` cho đến khi kết thúc câu hướng dẫn (trước dòng câu hỏi `1` hoặc trước tiêu đề đoạn đọc), đồng thời loại bỏ phần đã nối khỏi `intro` / `contextPassage` để không bị lặp chữ.

---

### BUG-04 (Lớn — Hộp `contextPassage` dính liền không xuống dòng & lặp nhãn `[Câu 6] Câu 6`)
- **Triệu chứng (thấy rõ trong ảnh chụp):**
  1. Hộp xám `contextPassage` gộp tất cả các dòng thành **1 khối chữ dính liền** (`"...She's always 2 · Being on the train... 3 I start... 6 I hated..."`), rất rối mắt.
  2. Bên dưới hiển thị lặp 2 lần chữ `Câu 6`: `<badge>Câu 6</badge> Câu 6 [ ... ]`.
- **Nguyên nhân gốc:**
  1. Trong [`src/features/practice/PracticePage.tsx`](./src/features/practice/PracticePage.tsx) (khoảng dòng `688`), thẻ `<div>` render `currentQuestion.contextPassage` chưa có class `whitespace-pre-line` (hoặc tách đoạn `<p>`), nên trình duyệt gộp mọi ký tự `\n` thành khoảng trắng đơn.
  2. Khi `currentQuestion.prompt` trùng với `"Câu ${currentQuestion.numberLabel}"`, UI vừa vẽ badge `Câu 6` vừa in chuỗi `prompt` `"Câu 6"` ngay sát bên cạnh.
- **Hướng sửa:**
  1. Chỉ truyền `contextPassage` khi bài tập **thực sự có đoạn đọc/hội thoại/bảng dùng chung** (sau khi sửa BUG-01, các bài câu rời như `1.2`, `1.3` mỗi câu đã có `prompt` đầy đủ riêng nên không cần hộp `contextPassage` thừa nữa!).
  2. Với các bài có đoạn đọc chung thực sự: render `whitespace-pre-line` thoáng sạch, tách đoạn rõ ràng và tự động cuộn/highlight tới mốc `(X)` đang làm.
  3. Trong `PracticePage.tsx`, nếu `prompt` chỉ là `"Câu X"`, ẩn chuỗi chữ lặp và hiển thị câu dẫn hợp lý (ví dụ `"Điền đáp án cho vị trí (${numberLabel}) trong đoạn văn trên:"` kèm ô trống `[...]`).

---

### BUG-05 (Trung bình — Ô trống dạng dấu chấm lửng `...` / `.. .` chưa được nhận diện thành pill `[...]`)
- **Triệu chứng:** Có **7 câu hỏi** `word_bank` dùng dấu `...` thay vì gạch dưới `_____` (ví dụ `1.3` câu 5: `"She even works on holiday, so it doesn't really count as ..."` hoặc câu 4: `"I really like the _____ .. ."`).
- **Hướng sửa:** Chuẩn hóa trong `scripts/prepare-data.ts` và `splitPromptBlanks` (`practiceHelpers.ts`): gộp cụm rác `_____ .. .` thành `_____ .`, và nhận diện `...` cuối/giữa câu điền từ tương đương với `_____`.

---

### BUG-06 (Nhỏ — Dòng ví dụ mẫu Câu `1` làm sẵn trong sách & Cụm từ vựng OCR bị tách mảnh)
- **Triệu chứng:**
  1. Ở một số bài (như `2.1`), câu `1` là ví dụ đã điền sẵn trong sách (*"The first one has been done as an example"*), chữ viết tay minh họa trong sách bị OCR đọc nhầm thành ký tự rác (`"vo..w.ed,"` thay cho `"valued"`), và `answerKey` bắt đầu từ câu `2`.
  2. Có **5 mục từ phụ (`inIndex: false`)** bị OCR tách lẻ giới từ (như `u01-v33: "putting ideas"` + `u01-v34: "into practice"` trong Unit 1).
- **Hướng sửa:**
  1. Nếu đề bài có câu `1` không nằm trong `answerKey` (do đã làm mẫu), dọn ký tự rác OCR hoặc tách riêng thành hộp ghi chú nhỏ `Ví dụ mẫu:` thay vì để lẫn trong đoạn văn.
  2. Rà và gộp các cặp từ bị chẻ đôi (`putting ideas` + `into practice` → `putting ideas into practice`) trong `prepare-data.ts` (đồng thời giữ tương thích `vocab_en_vi.json`).

---

## 3. Chuyển đổi Kiến trúc sang `Local-Only` (ĐÃ HOÀN TẤT)

- [x] **`SettingsPage.tsx` & `HomePage.tsx`:** Đã gỡ bỏ khu vực *"Netlify Cloud Sync"* và badge trạng thái Cloud trên Header Home; thay bằng trạng thái **Lưu tự động (Local / IndexedDB)** + **Xuất / Nhập file sao lưu (`.json`)**.
- [x] **`useAppStore.ts`:** Đã tắt bộ hẹn giờ gọi `/api/sync` ngầm để chạy local sạch 100%, không sinh request thừa.
- [x] **Kiểm định tự động 66/66 Units (`947` câu hỏi tương tác, `2.509` từ vựng):** `0` section rỗng, `0` từ thiếu nghĩa EN/VI, `0` lỗi Word Bank / Choice, bài `1.2`, `1.3`, `2.1`, `3.1`, `3.2`, `5.2`, `8.1`, `41.1`, `46.1`, `52.1` hiển thị trọn vẹn đề bài và từng câu hỏi.

---

## 4. Thứ tự Thực thi Đề xuất (Khi bắt đầu phiên Fix)
1. **Bước 1 (ETL Parser — `scripts/prepare-data.ts`):** Sửa dứt điểm **BUG-01, BUG-02, BUG-03, BUG-05, BUG-06** → chạy kiểm định tự động đảm bảo số câu fallback `"Câu X"` giảm từ `230` về `0` (hoặc chỉ còn đúng các bài bảng biểu đặc biệt có hướng dẫn rõ), và `truncInstCount` giảm từ `63` về `0`.
2. **Bước 2 (Practice UI — `PracticePage.tsx` & `practiceHelpers.ts`):** Sửa **BUG-04** (`whitespace-pre-line`, highlight mốc `(X)` trong đoạn văn chung, bỏ lặp `[Câu X] Câu X`).
3. **Bước 3 (Local-Only Cleanup):** Dọn gọn UI Cloud Sync ở `SettingsPage` / `HomePage` / `useAppStore`.
4. **Bước 4 (QA Trình duyệt Local):** Mở trực tiếp các bài `1.2`, `1.3`, `2.1`, `3.1`, `5.2`, `23.2` trên trình duyệt local kiểm tra từng câu hỏi.
