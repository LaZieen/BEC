# Business Vocabulary in Use: Advanced — Cleaned & Organized Dataset

Bộ dữ liệu đã được làm sạch OCR và sắp xếp cấu trúc từ [bviu_advanced.pdf](file:///home/antigravity/bviu_advanced.pdf) bằng pipeline Python tiết kiệm token (đối chiếu PDF embedded text theo tọa độ + Tesseract 280/350 DPI + bộ lọc màu IPA Index + từ điển tiếng Anh 338.000 từ).

## Thống kê chất lượng (`cleaning_report.json`)
- **Số Unit:** 66 / 66 (`0` section rỗng trong tổng số `187` sections)
- **Từ vựng theo Unit (`vocabulary.json` / `vocabulary.csv`):** 2768 mục (gồm 550 giải nghĩa trực tiếp trích xuất từ sách)
- **Chỉ mục A–Z (`index_clean.json` / `INDEX.md`):** 1579 cụm từ chuẩn (đã lọc sạch ký tự IPA lỗi font)
- **Bài tập & Đáp án (`exercises_with_keys.json`):** 175 / 175 bài tập đã ghép đúng Answer Key chính thức (tách riêng hộp `Over to you`)
- **Tỷ lệ lỗi còn sót qua kiểm tra từ điển:** 0 dòng lỗi ký tự, 0 từ nghi lỗi chữ thường

## Cấu trúc thư mục
- `full_book_clean.md`: Toàn bộ sách đã sắp xếp lại sạch sẽ theo thứ tự: Mục lục → Front Matter → Unit 01–66 (Lý thuyết A/B/C/D + Từ vựng + Bài tập kèm Answer Key) → Index A–Z.
- `dataset.json`: File JSON tổng hợp toàn bộ dữ liệu có cấu trúc.
- `units/unit-01.json` .. `unit-66.json`: JSON riêng từng Unit.
- `units_md/unit-01.md` .. `unit-66.md`: Markdown riêng từng Unit.
- `vocabulary.csv` & `vocabulary.json`: Bảng phẳng danh sách toàn bộ từ vựng (mở trực tiếp bằng Excel/Google Sheets hoặc import vào Anki/Notion).
- `exercises_with_keys.json`: Toàn bộ 175 bài tập kèm Answer Key.
- `index_clean.json` & `INDEX.md`: Danh mục từ vựng A–Z kèm số Unit.
- `cleaning_report.json`: Báo cáo kiểm định tự động.
