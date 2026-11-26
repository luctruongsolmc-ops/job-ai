# SITEMAP & NAVIGATION ARCHITECTURE — JOBINTEL AI

**Version:** 1.0.0  
**Status:** Phase 0 Approved Architecture

---

## 1. NGUYÊN TẮC ĐIỀU HƯỚNG (NAVIGATION PRINCIPLES)

1. **Zero Dead-Routes Rule:** Chỉ hiển thị trên thanh điều hướng (Sidebar / Topbar) những route đã được triển khai logic thực tế và kết nối cơ sở dữ liệu. Không tạo trang rỗng ("Coming Soon" giả tạo).
2. **Contextual Breadcrumbs & Deep Linking:** Mọi bộ lọc trên `/jobs` và `/dashboard` đều được đồng bộ qua URL Search Params (`?q=...&industry=...&location=...`) để có thể chia sẻ liên kết hoặc bookmark.
3. **Phân quyền Route (Route Protection):**
   - **Public / Guest Accessible:** `/`, `/login`, `/register`, `/jobs`, `/jobs/[id]`, `/dashboard` (chế độ xem tổng quan thị trường).
   - **Authenticated Required:** `/career/*`, `/skills/*`, `/saved-jobs`, `/roadmap`, `/settings`, `/admin/data-import` (chỉ dành cho Admin/Data Operator).

---

## 2. CẤU TRÚC SITEMAP TỔNG THỂ

```text
/                                   # Landing & Executive Market Snapshot (Hero + Live Pulse)
├── /login                          # Đăng nhập (Supabase Auth)
├── /register                       # Đăng ký tài khoản mới
│
├── /dashboard                      # [MVP] MODULE 1: Market Overview Dashboard
│
├── /jobs                           # [MVP] MODULE 2: Job Explorer (Search, Filter, Pagination)
│   └── /jobs/[id]                  # [MVP] MODULE 3: Job Detail, AI JD Analyzer & Instant Match
│
├── /market                         # [MVP & Phase 2] Chuyên trang Phân tích Thị trường Sâu
│   ├── /market/industries          # [MVP] Phân tích nhu cầu theo Ngành nghề
│   ├── /market/skills              # [MVP] Bảng xếp hạng Kỹ năng & Xu hướng
│   ├── /market/locations           # [MVP] Bản đồ tuyển dụng theo Tỉnh/Thành phố
│   └── /market/salary              # [Post-MVP Gate] Salary Intelligence (Hiển thị theo ngưỡng mẫu)
│
├── /career                         # [MVP] MODULE 4: Quản lý Hồ sơ Nghề nghiệp
│   ├── /career/profile             # [MVP] Hồ sơ tổng quan, Học vấn, Dự án, Chứng chỉ, Mục tiêu
│   ├── /career/resume              # [MVP] Upload CV (PDF/DOCX) & AI Extraction Review Staging
│   └── /career/experience          # [MVP] Quản lý chi tiết Kinh nghiệm làm việc
│
├── /skills                         # [MVP] MODULE 5: Đánh giá Năng lực & Khoảng cách Kỹ năng
│   ├── /skills/assessment          # [MVP] Tự đánh giá & Chuẩn hóa Kỹ năng cá nhân (Thang 1-5)
│   └── /skills/gap-analysis        # [MVP] Đối chiếu Hồ sơ vs. Công việc mục tiêu (Matching Score)
│
├── /saved-jobs                     # [MVP] MODULE 6: Việc làm đã lưu & Kanban/List Ứng tuyển
│
├── /roadmap                        # [Post-MVP] MODULE 8: Lộ trình Phát triển Nghề nghiệp
└── /settings                       # [MVP] Quản lý Tài khoản, Quyền riêng tư & Xóa dữ liệu
```

*Lưu ý quản trị dữ liệu (Data Engine):*
- `/settings/data-management` (hoặc `/admin/import`): Giao diện quản lý Import CSV, kiểm tra chất lượng dữ liệu, deduplication và xem trạng thái các batch dữ liệu (`data_import_batches`).

---

## 3. ÁNH XẠ GIAO DIỆN & LAYOUT (LAYOUT HIERARCHY)

### 3.1 Public & Auth Layout (`(auth)` & Landing)
- **`/` (Landing Page):** Thiết kế theo chuẩn **Premium Data Intelligence** với Hero trực quan hóa chỉ số thị trường thời gian thực, thanh tìm kiếm nhanh, và lối tắt vào Dashboard.
- **`/login` & `/register`:** Giao diện chia đôi (Split-screen): bên trái là biểu đồ thông tin thị trường trực quan, bên phải là biểu mẫu xác thực tối giản có kiểm lỗi Zod.

### 3.2 Main Application Shell (`(app)`)
- **Fixed Left Sidebar (Desktop 260px / Collapsible 72px):**
  - Nhóm 1 — *Thị trường (Market Intelligence)*: Tổng quan (`/dashboard`), Khám phá việc làm (`/jobs`), Phân tích chuyên sâu (`/market/*`).
  - Nhóm 2 — *Sự nghiệp cá nhân (My Career)*: Hồ sơ & CV (`/career/profile`, `/career/resume`), Phân tích Kỹ năng (`/skills/gap-analysis`), Việc làm đã lưu (`/saved-jobs`).
  - Nhóm 3 — *Hệ thống (System)*: Quản lý dữ liệu & Import CSV, Cài đặt (`/settings`).
- **Sticky Top Header:**
  - Breadcrumb điều hướng + Thanh tìm kiếm toàn cục (`Cmd/Ctrl + K`).
  - Nhãn trạng thái dữ liệu (`Data Freshness Badge` & `Dataset Filter: All / Verified Only`).
  - Menu tài khoản người dùng.
