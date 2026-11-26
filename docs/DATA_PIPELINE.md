# DATA ENGINEERING & INGESTION PIPELINE — JOBINTEL AI

**Version:** 1.0.0  
**Module:** `src/modules/ingestion/*`

---

## 1. KIẾN TRÚC PIPELINE DỮ LIỆU

```mermaid
flowchart LR
    A["Data Sources (CSV / Manual / Permitted API / User JD)"] --> B["1. Ingestion & Batch Tracking"]
    B --> C["2. Schema & Zod Validation"]
    C --> D["3. Normalization (Salary, Location, Title, Skills)"]
    D --> E["4. Deterministic Deduplication"]
    E --> F["5. AI Enrichment (Optional / On-Demand)"]
    F --> G[("6. PostgreSQL Storage & Analytics Views")]
```

---

## 2. PHÂN TẦNG CHẤT LƯỢNG DỮ LIỆU (DATA QUALITY TIERS)

Mỗi bản ghi trong `job_postings` bắt buộc mang một giá trị `data_tier` rõ ràng:
1. **`SAMPLE`**: Dữ liệu mẫu khởi tạo hệ thống để kiểm thử hoặc trình diễn tính năng. Được gắn nhãn `[DỮ LIỆU MẪU / SAMPLE]` trên giao diện và có bộ lọc bật/tắt trên Dashboard.
2. **`RAW`**: Dữ liệu mới nhập từ nguồn hợp lệ nhưng chưa qua làm sạch đầy đủ.
3. **`CLEANED`**: Đã qua bộ chuẩn hóa lương, địa điểm, chức danh, kỹ năng và vượt qua kiểm tra trùng lặp.
4. **`ENRICHED`**: Đã được bóc tách sâu bởi AI JD Analyzer với trích dẫn bằng chứng.
5. **`VERIFIED`**: Dữ liệu thực tế đã được xác minh nguồn gốc, liên kết gốc và tính hợp lệ của thông tin.

---

## 3. QUY TẮC CHUẨN HÓA (NORMALIZATION RULES)

### 3.1 Chuẩn hóa Mức lương (`SalaryNormalizer`)
- **Không tự tạo số liệu:** Nếu chuỗi lương là `"Thỏa thuận"`, `"Cạnh tranh"`, `"Negotiable"`, đặt `is_salary_disclosed = false`, `salary_min = null`, `salary_max = null`.
- **Phân tích đơn vị tiền tệ & định kỳ:**
  - Hỗ trợ nhận diện `VND` (`triệu`, `tr`, `M`, `VNĐ`, `VND`) và `USD` (`$`, `USD`).
  - Hỗ trợ phân biệt `GROSS` và `NET` (mặc định `UNKNOWN` nếu không ghi rõ), `MONTHLY` và `ANNUAL`.
  - Hỗ trợ khoảng lương: `"15 - 25 triệu"` -> `salary_min = 15000000`, `salary_max = 25000000`, `currency = 'VND'`.
  - Hỗ trợ cận dưới/cận trên: `"Tới 30 triệu"` / `"Up to 30M"` -> `salary_min = null`, `salary_max = 30000000`; `"Từ 20 triệu"` -> `salary_min = 20000000`, `salary_max = null`.
- **Quy tắc Thống kê An toàn (Anti-Mixing Rule):**
  - Các biểu đồ thống kê lương mặc định chỉ tổng hợp trên tập bản ghi tương đương (`MONTHLY`, quy đổi chuẩn về VND, loại trừ các giá trị ngoại lai `< 1.000.000 VND/tháng` hoặc `> 500.000.000 VND/tháng`).

### 3.2 Chuẩn hóa Địa điểm Việt Nam (`LocationNormalizer`)
- Ánh xạ các biến thể tên tỉnh/thành phố về mã chuẩn (`province_code` & `province_name`):
  - `"TP.HCM"`, `"Hồ Chí Minh"`, `"HCMC"`, `"Sài Gòn"`, `"Quận 1, TP HCM"` -> `province_code: "SG"`, `province_name: "TP. Hồ Chí Minh"`.
  - `"Hà Nội"`, `"Ha Noi"`, `"HN"`, `"Cầu Giấy, Hà Nội"` -> `province_code: "HN"`, `province_name: "Hà Nội"`.
  - `"Đà Nẵng"`, `"Da Nang"` -> `province_code: "DN"`, `province_name: "Đà Nẵng"`.
  - `"Remote"`, `"Làm việc từ xa"` -> `province_code: "REMOTE"`, `work_mode: "REMOTE"`.

### 3.3 Chuẩn hóa Chức danh & Cấp bậc (`TitleNormalizer`)
- Chuẩn hóa khoảng trắng, loại bỏ ký tự rác quảng cáo trong tiêu đề (vd: `"[Urgent/Hot] Senior Backend Developer (Golang) - Lương tới 45M"` -> `normalized_title: "Senior Backend Developer (Golang)"`, `seniority_level: "SENIOR"`).

### 3.4 Chuẩn hóa Kỹ năng (`SkillNormalizer`)
- Tra cứu không phân biệt hoa thường qua bảng `skill_aliases` (`normalized_alias`).
- Ví dụ: `"reactjs"`, `"react.js"`, `"react"` đều ánh xạ về cùng một `skill_id` của Canonical Skill `"React"`.

---

## 4. THUẬT TOÁN CHỐNG TRÙNG LẶP (DETERMINISTIC DEDUPLICATION)

Khi một bản ghi mới đi vào pipeline, hệ thống kiểm tra trùng lặp theo 3 cấp độ:
1. **Cấp độ 1 — Source External ID:** Trùng `(source_id, external_id)` (khi `external_id` khác null).
2. **Cấp độ 2 — Canonical Original URL:** Trùng `original_url` (sau khi đã loại bỏ query tracking như `utm_source`, `fbclid`).
3. **Cấp độ 3 — Content Signature (`dedup_signature`):**
   - Tạo chữ ký SHA-256 từ tổ hợp: `normalize(company_name) + "|" + normalize(title) + "|" + province_code + "|" + normalize(first_300_chars_of_description)`.
   - **Quy tắc an toàn:** Không bao giờ tự động gộp hai bản ghi chỉ vì có tên chức danh gần giống nhau nhưng khác công ty, khác địa điểm hoặc khác mô tả công việc.
   - Khi phát hiện trùng lặp chính xác: Cập nhật `last_seen_date = now()`, ghi nhận vào `duplicate_rows` của `data_import_batches` và lưu lịch sử vào `job_posting_history` nếu có thay đổi trạng thái/mức lương.
