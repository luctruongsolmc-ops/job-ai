# TEST PLAN & QUALITY ASSURANCE STRATEGY — JOBINTEL AI

**Version:** 1.0.0  
**Testing Framework:** Vitest (Unit & Integration) + Playwright / Browser Verification (E2E) + PostgreSQL RLS Policy Verification.

---

## 1. PHÂN LOẠI TRẠNG THÁI KIỂM THỬ (TEST STATUS DEFINITIONS)

Mọi báo cáo kiểm thử sau từng Phase bắt buộc phân biệt rõ 4 trạng thái:
- **PASSED:** Test đã được viết, đã chạy thực tế và vượt qua 100% assertions.
- **FAILED:** Test đã chạy nhưng phát hiện lỗi (phải kèm log nguyên nhân và kế hoạch sửa).
- **BLOCKED:** Chưa thể chạy do thiếu tài nguyên bên ngoài (ví dụ: thiếu API key của nhà cung cấp thứ ba trên môi trường thật).
- **NOT TESTED:** Chưa được kiểm thử ở phase hiện tại.

---

## 2. MA TRẬN KIỂM THỬ BẮT BUỘC (MANDATORY TEST MATRIX)

| Hạng mục kiểm thử | Loại Test | Kịch bản kiểm thử cốt lõi (Key Test Cases) | Phase áp dụng |
| :--- | :--- | :--- | :--- |
| **1. Authentication & Session** | Integration / E2E | Đăng ký tài khoản mới, đăng nhập đúng/sai mật khẩu, bảo vệ route `/career/*` khi chưa đăng nhập. | Phase 1 |
| **2. Authorization & RLS** | Database / Security | User A không thể `SELECT/UPDATE/DELETE` bản ghi `user_profiles`, `resumes`, `saved_jobs`, `job_matches` của User B. Guest chỉ đọc được `job_postings` public, không thể `INSERT`. | Phase 1 & 7 |
| **3. Salary Normalization** | Unit Test | Phân tích đúng `"15 - 25 triệu"`, `"Up to $2000"`, `"Thỏa thuận"` -> `null`, phân biệt `GROSS`/`NET`, `VND`/`USD`, không trộn lẫn đơn vị. | Phase 2 |
| **4. Location & Title Normalization** | Unit Test | Chuẩn hóa `"Q.1, TP.HCM"` -> `SG`, `"Cầu Giấy, HN"` -> `HN`, tách đúng `seniority_level` từ tiêu đề. | Phase 2 |
| **5. Skill Normalization** | Unit Test | Ánh xạ đúng các biến thể `"ReactJS"`, `"react.js"`, `"TS"`, `"Postgres"` về đúng Canonical Skill ID. | Phase 2 & 6 |
| **6. Deduplication Engine** | Unit + Integration | Phát hiện trùng theo `external_id`, `original_url` và `dedup_signature`. Không gộp nhầm 2 job cùng tên nhưng khác công ty hoặc địa điểm. | Phase 2 |
| **7. Job Search & Filters** | Integration | Tìm kiếm từ khóa, lọc kết hợp (Ngành + Tỉnh thành + Mức lương + Cấp bậc), sắp xếp và phân trang trả về đúng tổng số bản ghi. | Phase 3 |
| **8. Market Analytics & Sample Size** | Integration | Tổng hợp đúng KPI từ DB; khi số lượng tin có lương `< 5`, trả về `status: 'INSUFFICIENT_DATA'` và `medianSalaryVnd: null`. | Phase 4 |
| **9. File Upload & Resume Parsing** | Unit + Integration | Từ chối file `.exe`, `.txt` hoặc file `> 5MB`; chấp nhận `.pdf`/`.docx` hợp lệ; bóc tách ra trạng thái `PENDING_REVIEW` chờ người dùng xác nhận. | Phase 5 |
| **10. JD Extraction (Zero-Hallucination)** | Unit + Integration | Khi JD không đề cập mức lương hoặc bằng cấp, output bắt buộc trả về `null`; phân biệt rõ `EXTRACTED` (kèm `evidence`) và `INFERRED`. | Phase 6 |
| **11. Matching Score Formula** | Unit Test | Kiểm chứng công thức trọng số (45% Required + 15% Preferred + 15% Proficiency + 15% Experience + 10% Education) cho kết quả chính xác từ 0–100 và lưu lịch sử append-only. | Phase 6 |
| **12. API Input Validation** | Unit + Integration | Mọi payload sai định dạng Zod đều bị chặn với HTTP `400/422` và thông báo lỗi rõ ràng. | Phase 1–7 |
