# SECURITY & PRIVACY ARCHITECTURE — JOBINTEL AI

**Version:** 1.0.0  
**Compliance Focus:** Data Privacy, Zero Cross-User Leakage, Untrusted Input Isolation.

---

## 1. KIỂM SOÁT TRUY CẬP & XÁC THỰC (AUTHENTICATION & RLS)

1. **Supabase Auth & HTTP-Only Cookies:**
   - Quản lý phiên đăng nhập qua `@supabase/ssr` với cookie an toàn, tự động làm mới token trong Next.js Middleware.
2. **Row Level Security (RLS) ở tầng PostgreSQL:**
   - Mọi bảng lưu dữ liệu người dùng (`user_profiles`, `resumes`, `resume_skills`, `user_skills`, `job_matches`, `saved_jobs`, `career_roadmaps`, `roadmap_items`) đều áp dụng chính sách `auth.uid() = user_id`.
   - Ngay cả khi có lỗi ở tầng ứng dụng, một người dùng đã đăng nhập cũng không thể đọc, sửa hoặc xóa bản ghi của người dùng khác.
3. **Phân tách Admin Client (`service_role`):**
   - `SUPABASE_SERVICE_ROLE_KEY` chỉ được tồn tại ở biến môi trường phía Server (không bao giờ có tiền tố `NEXT_PUBLIC_`), và chỉ được dùng cho các tác vụ quản trị hệ thống được kiểm quyền chặt chẽ.

---

## 2. BẢO VỆ HỒ SƠ CÁ NHÂN & FILE CV (RESUME & PII PROTECTION)

1. **Private Storage Bucket:**
   - File CV của người dùng được lưu trong bucket `resumes` với chế độ `public = false`.
   - Storage RLS Policy chỉ cho phép người dùng tải lên hoặc đọc file nằm trong thư mục trùng với `auth.uid()` của chính họ (`(storage.foldername(name))[1] = auth.uid()::text`).
   - Khi người dùng xem lại file CV của mình, hệ thống tạo **Signed URL** có thời hạn ngắn (`60 giây`).
2. **Kiểm tra Tệp tải lên (File Upload Validation):**
   - Chỉ chấp nhận định dạng `.pdf` và `.docx`.
   - Kiểm tra cả phần mở rộng, MIME type lẫn chữ ký byte đầu (Magic Bytes: `%PDF-` cho PDF, `PK\x03\x04` cho DOCX).
   - Giới hạn dung lượng tối đa: **5 MB**.
3. **Quy tắc Không Ghi Log Dữ liệu Nhạy cảm (Zero-PII Logging):**
   - Không bao giờ `console.log` toàn bộ nội dung văn bản CV, số điện thoại, email cá nhân hoặc token xác thực.
   - Các bản ghi lỗi chỉ lưu mã lỗi, `resume_id`, `user_id` và thông báo kỹ thuật đã được làm sạch.
4. **Quyền Xóa Dữ liệu của Người dùng (Right to Erasure):**
   - Tại trang `/settings`, người dùng có thể xóa từng CV, xóa lịch sử phân tích hoặc xóa toàn bộ hồ sơ nghề nghiệp (kích hoạt `ON DELETE CASCADE` trong DB và xóa file tương ứng trên Supabase Storage).

---

## 3. AN TOÀN AI & PHÒNG CHỐNG TẤN CÔNG (APPLICATION & AI SECURITY)

1. **Chống Prompt Injection từ CV và JD:**
   - Văn bản từ file CV hoặc tin tuyển dụng được coi là **Untrusted Input**.
   - Trước khi đưa vào LLM, văn bản được làm sạch ký tự điều khiển, giới hạn độ dài token và đóng gói trong khối dữ liệu tách biệt khỏi System Prompt.
   - Đầu ra của LLM không bao giờ được thực thi như mã lệnh (`eval`) hay render dưới dạng `dangerouslySetInnerHTML`.
2. **Chống SQL Injection & XSS:**
   - Toàn bộ truy vấn sử dụng Parameterized Queries qua Supabase Client / RPC.
   - Mọi dữ liệu đầu vào qua API đều được kiểm tra bằng **Zod Schema**.
   - Nội dung mô tả công việc (JD) chỉ được hiển thị dưới dạng văn bản thuần hoặc Markdown đã qua bộ lọc khử thẻ độc hại (Sanitized).
3. **Rate Limiting cho Tác vụ Tốn Tài nguyên:**
   - Áp dụng bộ giới hạn tần suất (Rate Limiter) cho các endpoint gọi AI (`/api/jobs/:id/analyze`, `/api/career/resume/parse`, `/api/matching/analyze`) để chống lạm dụng API và bảo vệ ngân sách token.
