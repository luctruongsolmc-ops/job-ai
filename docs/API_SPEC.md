# REST API SPECIFICATION — JOBINTEL AI

**Version:** 1.0.0  
**Base Path:** `/api`  
**Format:** JSON (`application/json`)  
**Validation:** Zod Schema cho mọi Query Params, Path Params và Request Body.

---

## 1. QUY ƯỚC CHUNG (STANDARD RESPONSE ENVELOPE)

### 1.1 Thành công (HTTP `200 OK`, `201 Created`)
```json
{
  "success": true,
  "data": { ... },
  "meta": {
    "timestamp": "2026-11-25T13:00:00Z",
    "dataFreshness": "2026-11-25T12:30:00Z",
    "dataTierSummary": {
      "verifiedCount": 120,
      "sampleCount": 45
    },
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 165,
      "totalPages": 9
    }
  }
}
```

### 1.2 Lỗi (HTTP `400`, `401`, `403`, `404`, `422`, `429`, `500`)
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Dữ liệu đầu vào không hợp lệ.",
    "details": [
      { "field": "salaryMin", "issue": "Phải là số dương" }
    ]
  }
}
```

---

## 2. NHÓM API VIỆC LÀM (JOBS ENDPOINTS)

### 2.1 `GET /api/jobs`
Tìm kiếm, lọc và phân trang danh sách việc làm.
- **Auth:** Public (Nếu đã đăng nhập, trả kèm trạng thái `isSaved` và `applicationStatus` của user đó).
- **Query Parameters (Validated by Zod):**
  - `q` (string, optional): Từ khóa chức danh, công ty hoặc kỹ năng.
  - `industry` (string, optional): Slug ngành nghề.
  - `category` (string, optional): Slug nhóm công việc.
  - `province` (string, optional): Mã tỉnh/thành phố (`SG`, `HN`, `DN`, `REMOTE`...).
  - `seniority` (enum, optional): `INTERN` | `FRESHER` | `JUNIOR` | `MIDDLE` | `SENIOR` | `LEAD` | `MANAGER`.
  - `employmentType` (enum, optional): `FULL_TIME` | `PART_TIME` | `CONTRACT` | `INTERNSHIP` | `FREELANCE`.
  - `workMode` (enum, optional): `ONSITE` | `HYBRID` | `REMOTE`.
  - `salaryMinVnd` (number, optional): Mức lương tối thiểu (VND/tháng).
  - `skill` (string, optional): Slug kỹ năng chuẩn.
  - `dataTier` (enum, optional): `ALL` | `REAL_ONLY` | `SAMPLE_ONLY` (Mặc định hiển thị rõ nhãn trên từng card).
  - `postedWithinDays` (number, optional): `7` | `14` | `30` | `90`.
  - `sortBy` (enum, default `posted_date`): `relevance` | `posted_date` | `salary_desc`.
  - `page` (number, default `1`), `limit` (number, default `12`, max `50`).

### 2.2 `GET /api/jobs/:id`
Lấy thông tin chi tiết một tin tuyển dụng kèm danh sách kỹ năng chuẩn hóa, nguồn gốc dữ liệu và kết quả phân tích AI gần nhất (nếu có).

### 2.3 `GET /api/jobs/:id/analysis`
Lấy kết quả phân tích AI (`job_analyses`) mới nhất của tin tuyển dụng, phân tách rõ `extracted_data` (có trích dẫn bằng chứng) và `inferred_data`.

### 2.4 `POST /api/jobs/:id/analyze`
Kích hoạt luồng **AI JD Analyzer Workflow** cho tin tuyển dụng.
- **Auth:** Authenticated (`USER` hoặc `ADMIN`).
- **Rate Limit:** Tối đa 10 requests / phút / user.
- **Cơ chế Cache:** Nếu đã tồn tại bản ghi `job_analyses` với cùng `content_hash` và `prompt_version` ở trạng thái `COMPLETED` (trừ khi gửi `forceRefresh: true`), trả về ngay bản ghi đó.

### 2.5 `POST /api/jobs/:id/save` & `DELETE /api/jobs/:id/save`
- `POST /api/jobs/:id/save`: Lưu việc làm hoặc cập nhật trạng thái ứng tuyển (`SAVED`, `APPLIED`, `INTERVIEW`, `REJECTED`, `OFFER`, `ACCEPTED`) và ghi chú (`notes`).
- `DELETE /api/jobs/:id/save`: Xóa việc làm khỏi danh sách đã lưu của người dùng.

### 2.6 `POST /api/jobs/import` (Data Engine Endpoint)
Import dữ liệu việc làm từ CSV hoặc JSON payload qua pipeline Validate -> Normalize -> Deduplicate -> Store.
- **Auth:** Authenticated.

---

## 3. NHÓM API THỊ TRƯỜNG (MARKET INTELLIGENCE ENDPOINTS)

Mọi endpoint trong `/api/market/*` đều hỗ trợ bộ lọc đồng nhất: `dateFrom`, `dateTo`, `industry`, `category`, `province`, `seniority`, `employmentType`, `includeSampleData` (boolean).

### 3.1 `GET /api/market/overview`
Trả về các chỉ số KPI cốt lõi:
- `totalActiveJobs`, `newJobsThisWeek`, `totalCompaniesHiring`
- `salaryKpi`:
  - `status`: `'AVAILABLE'` | `'INSUFFICIENT_DATA'` (khi số lượng tin có công khai lương chuẩn hóa VND/tháng `< 5`)
  - `sampleSize`: Số lượng tin có lương hợp lệ
  - `medianSalaryVnd`, `p25SalaryVnd`, `p75SalaryVnd` (chỉ trả giá trị số khi `status === 'AVAILABLE'`, ngược lại trả `null`)
- `topSkills` (Top 5), `topIndustries` (Top 5)
- `dataQualityBreakdown`: Tỷ lệ `VERIFIED` / `CLEANED` / `SAMPLE` và thời điểm cập nhật gần nhất (`lastUpdatedAt`).

### 3.2 `GET /api/market/trends`
Chuỗi thời gian số lượng tin đăng theo ngày/tuần và xu hướng nhóm ngành.

### 3.3 `GET /api/market/skills`
Phân tích nhu cầu kỹ năng (Required vs. Preferred, phân nhóm Technical / Soft Skill / Tool).

### 3.4 `GET /api/market/industries`
Phân bổ việc làm, doanh nghiệp đang tuyển và kỹ năng đặc trưng theo từng ngành.

### 3.5 `GET /api/market/salaries`
Phân tích phân phối lương theo khoảng (Histogram buckets), theo kinh nghiệm và theo ngành (tự động ẩn các nhóm có `sampleSize < 3` để tránh sai lệch thống kê, gắn cờ `INSUFFICIENT_SAMPLE`).

### 3.6 `GET /api/market/locations`
Phân bổ việc làm và hình thức làm việc (`ONSITE`, `HYBRID`, `REMOTE`) theo Tỉnh/Thành phố tại Việt Nam.

---

## 4. NHÓM API HỒ SƠ NGHỀ NGHIỆP (CAREER & RESUME ENDPOINTS)

### 4.1 `GET /api/career/profile` & `PUT /api/career/profile`
- `GET`: Lấy hồ sơ nghề nghiệp (`user_profiles`), danh sách CV (`resumes`) và kỹ năng hiện tại (`user_skills`).
- `PUT`: Cập nhật thông tin hồ sơ, học vấn, kinh nghiệm, dự án, chứng chỉ, mục tiêu nghề nghiệp (Validated bằng Zod).

### 4.2 `POST /api/career/resume`
Tải file CV (PDF hoặc DOCX, dung lượng tối đa `5MB`) lên Supabase Private Storage.
- Kiểm tra Magic Bytes & MIME type (`application/pdf`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`).
- Lưu metadata vào bảng `resumes` với trạng thái `UPLOADED`.

### 4.3 `POST /api/career/resume/parse`
Trích xuất văn bản từ CV đã tải lên, chạy luồng **AI Resume Parser Workflow**, chuẩn hóa kỹ năng và lưu kết quả vào `resumes.parsed_draft_json` với trạng thái `PENDING_REVIEW`.
- **Quan trọng:** Không tự động ghi đè vào `user_profiles` hay `user_skills` cho đến khi người dùng xem xét và bấm xác nhận.

### 4.4 ` GET /api/career/skills` & `PUT /api/career/skills`
- `GET`: Lấy danh sách kỹ năng đã xác nhận của người dùng kèm mức độ thành thạo (1–5).
- `PUT`: Cập nhật danh sách kỹ năng cá nhân, tự động ánh xạ qua từ điển Canonical Skills.

---

## 5. NHÓM API ĐỐI CHIẾU & PHÂN TÍCH KHOẢNG CÁCH (MATCHING ENDPOINTS)

### 5.1 `POST /api/matching/analyze`
Thực hiện đối chiếu giữa `Career Profile` của người dùng và một `job_id` cụ thể (hoặc JD văn bản).
- Tính toán điểm số minh bạch 0–100, phân tích Matched Skills, Missing Skills, Proficiency Gap, Experience Gap, Education Gap và lưu bản ghi mới vào `job_matches`.

### 5.2 `GET /api/matching/:id`
Xem chi tiết một bản báo cáo Matching & Skill Gap cụ thể.

### 5.3 `GET /api/matching/history`
Lấy lịch sử các lần phân tích Matching của người dùng (phân trang, lọc theo `job_id`).
