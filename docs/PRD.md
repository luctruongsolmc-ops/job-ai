# PRODUCT REQUIREMENTS DOCUMENT (PRD) — JOBINTEL AI

**Version:** 1.0.0  
**Status:** Draft / Phase 0 Planning  
**Product Name:** JOBINTEL AI  
**Tagline:** *"Understand the market. Discover your potential. Build your career."*

---

## 1. TỔNG QUAN SẢN PHẨM (PRODUCT OVERVIEW)

### 1.1 Định nghĩa sản phẩm
**JOBINTEL AI** là nền tảng phân tích thị trường lao động ứng dụng AI (AI-Powered Labor Market Intelligence Platform), tập trung chuyên sâu vào thị trường tuyển dụng Việt Nam trên đa ngành nghề (IT/Software, Tài chính - Ngân hàng, Marketing, Sản xuất, Bán lẻ, Logistics, Nhân sự, v.v.).

Khác với các cổng thông tin việc làm truyền thống (Job Boards) vốn chỉ tập trung vào đăng tin và nộp CV hàng loạt, JOBINTEL AI đóng vai trò là **hệ thống tình báo và cố vấn dữ liệu nghề nghiệp**, giúp người lao động đưa ra quyết định dựa trên dữ liệu thực tế (data-driven) và phân tích AI có khả năng giải thích (explainable AI).

### 1.2 Tầm nhìn & Giá trị cốt lõi
- **Minh bạch hóa thị trường lao động:** Biến hàng nghìn tin tuyển dụng rời rạc thành các chỉ số thống kê chuẩn hóa (nhu cầu kỹ năng, phân bổ lương, xu hướng ngành, địa phương).
- **Định lượng khoảng cách năng lực (Skill Gap):** Đối chiếu hồ sơ cá nhân với yêu cầu thực tế của thị trường theo thang đo chuẩn hóa 1–5.
- **Chống ảo giác dữ liệu (Zero-Hallucination & Data Provenance):** Mọi số liệu thống kê đều truy xuất được nguồn gốc, cỡ mẫu (sample size) và trạng thái xác minh (`RAW`, `CLEANED`, `ENRICHED`, `VERIFIED`, `SAMPLE`).

---

## 2. ĐỐI TƯỢNG NGƯỜI DÙNG MỤC TIÊU (TARGET PERSONAS)

| Nhóm người dùng | Đặc điểm & Nỗi đau (Pain Points) | Giá trị JOBINTEL AI mang lại |
| :--- | :--- | :--- |
| **1. Fresh Graduates** (Sinh viên mới ra trường) | Thiếu kinh nghiệm thực tế, không biết thị trường cần kỹ năng gì ở mức Entry/Fresher, CV sơ sài. | Xác định bộ kỹ năng cốt lõi cho vị trí Entry-level, phân tích CV, gợi ý lộ trình học tập thực tế. |
| **2. Job Seekers** (Người đang tìm việc) | Đọc JD dài nhưng không rõ trọng tâm, không biết mức lương đề xuất có hợp lý không, tốn thời gian lọc tin rác. | JD Analyzer bóc tách yêu cầu cốt lõi vs. ưu tiên, chấm điểm Matching Score minh bạch, quản lý trạng thái ứng tuyển. |
| **3. Career Switchers** (Người chuyển ngành) | Không biết kỹ năng hiện tại có thể chuyển đổi (transferable skills) sang ngành mới được bao nhiêu phần trăm. | Skill Gap Analysis chỉ rõ kỹ năng chuyển giao được và kỹ năng thiếu hụt cần bù đắp. |
| **4. Career Developers** (Người đang đi làm) | Muốn thăng tiến lên Senior/Lead hoặc tăng thu nhập nhưng không rõ chuẩn thị trường hiện tại. | Phân tích yêu cầu Seniority và chuẩn lương theo phân vị (Median, P25, P75) khi đủ cỡ mẫu. |

---

## 3. PHẠM VI SẢN PHẨM & PHÂN CHIA MODULE (PRODUCT MODULES)

### 3.1 Các Module thuộc phạm vi MVP (Core MVP Scope)
1. **Authentication & User Security:** Đăng ký, đăng nhập, bảo mật phiên làm việc qua Supabase Auth & RLS.
2. **Module 1 — Market Overview Dashboard:**
   - KPI Cards: Total Active Jobs, New Jobs This Week, Total Companies Hiring, Median Salary (ẩn hoặc cảnh báo nếu cỡ mẫu `n < 10`), Most Demanded Skills, Most Active Industries.
   - Biểu đồ phân tích: Job Posting Trend, Industry Distribution, Location Distribution, Salary Distribution, Top Required Skills, Experience Level Distribution.
   - Bộ lọc động: Date Range, Industry, Job Category, Location (Tỉnh/Thành), Experience Level, Employment Type.
   - Hiển thị nhãn phân biệt rõ: `VERIFIED REAL DATA`, `SAMPLE DATA`, hoặc `INSUFFICIENT DATA`.
3. **Module 2 — Job Explorer:**
   - Tìm kiếm toàn văn (Full-text search) theo chức danh, công ty, kỹ năng.
   - Bộ lọc đa chiều & sắp xếp (Độ liên quan, Mới nhất, Mức lương).
   - Phân trang chuẩn server-side, lưu việc làm yêu thích, gắn nhãn nguồn gốc tin tuyển dụng và link gốc.
4. **Module 3 — Job Detail & JD Analyzer:**
   - Hiển thị chi tiết JD, doanh nghiệp, phúc lợi, mức lương chuẩn hóa.
   - AI JD Analyzer trích xuất có cấu trúc (Structured Output): Seniority, Technical Skills, Soft Skills, Required vs. Preferred Skills, Responsibilities, Education/Experience Requirements.
   - **Phân tách bằng chứng (Evidence Attribution):** Phân biệt rõ thông tin trích xuất trực tiếp từ văn bản (`EXTRACTED`) và thông tin do AI suy luận/chuẩn hóa (`INFERRED`). Nếu không có trong JD, trả về `null` hoặc `[]`.
5. **Module 4 — Career Profile & Resume Parser:**
   - Quản lý học vấn, kinh nghiệm, dự án, chứng chỉ, kỹ năng (thang 1–5) và mục tiêu nghề nghiệp.
   - Upload CV (PDF/DOCX), lưu trữ bảo mật qua Supabase Storage (Private Bucket + Signed URL).
   - AI Resume Parser bóc tách hồ sơ và đưa vào **Giao diện Kiểm duyệt (Editable Review Staging)** — chỉ lưu chính thức khi người dùng xác nhận.
6. **Module 5 — Skill Normalization & Skill Gap Analysis:**
   - Hệ thống chuẩn hóa kỹ năng qua từ điển Canonical Skills & Skill Aliases (ví dụ: `ReactJS`, `React.js` -> `React`).
   - Đối chiếu `Career Profile` với `Job Requirements`: tính toán Matched Skills, Missing Skills, Proficiency Gap (1–5), Experience Gap, Education Gap.
   - Tính điểm **Matching Score (0–100)** theo công thức trọng số minh bạch, kèm giải thích chi tiết (không tuyên bố là xác suất trúng tuyển).
7. **Module 6 — Saved Jobs & Application Tracker:**
   - Lưu tin tuyển dụng, ghi chú cá nhân, lưu lịch sử phân tích matching.
   - Quản lý vòng đời ứng tuyển: `SAVED` -> `APPLIED` -> `INTERVIEW` -> `OFFER` -> `ACCEPTED` / `REJECTED`.
8. **Data Quality & Ingestion Engine:**
   - Công cụ Import CSV/JSON chuẩn hóa lương, địa điểm (63 tỉnh thành Việt Nam), chức danh, kỹ năng và chống trùng lặp (Deduplication).

### 3.2 Các Module Giai đoạn Mở rộng (Post-MVP / Phase 2+)
- **Module 7 — Advanced Salary Intelligence:** Phân tích sâu Gross vs. Net, Fixed vs. Total Compensation, quy đổi ngoại tệ chuẩn hóa theo ngành/cấp bậc khi kho dữ liệu đạt ngưỡng thống kê lớn.
- **Module 8 — Career Roadmap:** Lộ trình học tập cá nhân hóa theo tuần/tháng dựa trên Skill Gap, cho phép người dùng chỉnh sửa mục tiêu và theo dõi tiến độ.
- **Module 9 — AI Career Copilot:** Trợ lý hội thoại RAG truy vấn trực tiếp trên Career Profile và Database thị trường thực tế.

---

## 4. YÊU CẦU PHI CHỨC NĂNG (NON-FUNCTIONAL REQUIREMENTS)

1. **Tính toàn vẹn dữ liệu (Data Integrity):**
   - Không trộn lẫn lương Gross/Net, VND/USD, Tháng/Năm khi chưa qua bước chuẩn hóa.
   - Mọi bản ghi việc làm phải có `source_id`, `content_hash`, `data_tier` (`RAW`, `CLEANED`, `ENRICHED`, `VERIFIED`, `SAMPLE`).
2. **Hiệu năng & Trải nghiệm giao diện (Performance & Premium UI):**
   - Thời gian phản hồi API danh sách việc làm và dashboard `< 500ms` với dữ liệu đã lập chỉ mục.
   - Giao diện đạt chuẩn **Professional Data Intelligence SaaS** kết hợp kỹ thuật **Premium Frontend UI** (chuyển động mượt mà bằng `transform`/`opacity`, hỗ trợ `prefers-reduced-motion`, skeleton loading đầy đủ).
3. **Bảo mật & Quyền riêng tư (Security & Privacy):**
   - Bắt buộc bật Row Level Security (RLS) trên toàn bộ bảng dữ liệu người dùng.
   - Không log nội dung CV hoặc PII (Số điện thoại, Email, CCCD) ra hệ thống log.
   - Phòng chống Prompt Injection khi xử lý văn bản CV và JD.
