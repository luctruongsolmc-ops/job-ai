# UI/UX DESIGN SYSTEM & PREMIUM FRONTEND ARCHITECTURE — JOBINTEL AI

**Version:** 1.0.0  
**Aesthetic Direction:** Professional Data Intelligence SaaS + Immersive Craftsmanship (`/premium-frontend-ui`)

---

## 1. TRIẾT LÝ THIẾT KẾ (DESIGN PHILOSOPHY)

JOBINTEL AI kết hợp sự chuẩn mực, rõ ràng của một **Nền tảng Tình báo Dữ liệu (Data Intelligence Platform)** (lấy cảm hứng từ Linear, Bloomberg Terminal hiện đại, Stripe Dashboard) với kỹ thuật chế tác giao diện cao cấp từ tiêu chuẩn **`premium-frontend-ui`**:
- **Không thiết kế như trang rao vặt việc làm truyền thống:** Tuyệt đối không dùng banner quảng cáo nhấp nháy, logo dày đặc hay màu sắc lòe loẹt.
- **Ưu tiên mật độ thông tin hợp lý & khả năng đọc (Data Legibility):** Mọi con số, mức lương, điểm số matching và khoảng cách kỹ năng đều sử dụng `font-variant-numeric: tabular-nums` để căn hàng thẳng tuyệt đối.
- **Chuyển động có chủ đích & tối ưu phần cứng (Hardware-Accelerated Motion):** Chỉ sử dụng `transform` và `opacity` cho hiệu ứng chuyển cảnh, staggered card reveals và micro-interactions; tuân thủ `@media (prefers-reduced-motion: no-preference)`.

---

## 2. HỆ THỐNG MÀU SẮC (COLOR TOKENS)

Hệ thống hỗ trợ giao diện **Neutral Light Mode** làm mặc định cho không gian phân tích dữ liệu ban ngày, kết hợp các vùng nhấn **Deep Navy/Slate** tạo chiều sâu sang trọng:

| Token | Giá trị Hex / Tailwind | Mục đích sử dụng |
| :--- | :--- | :--- |
| **Background Primary** | `#F8FAFC` (`slate-50`) | Nền tổng thể của ứng dụng, giảm mỏi mắt khi đọc bảng biểu lâu |
| **Surface / Card** | `#FFFFFF` (`white`) | Bề mặt thẻ KPI, biểu đồ, Job Card với viền mảnh `#E2E8F0` (`slate-200`) |
| **Sidebar / Brand Navy** | `#0F172A` (`slate-900`) | Thanh điều hướng cố định bên trái & Hero khối nhấn chuyên nghiệp |
| **Primary Text** | `#0F172A` (`slate-900`) | Tiêu đề, số liệu KPI chính |
| **Secondary Text** | `#475569` (`slate-600`) | Mô tả JD, nhãn phụ, chú thích nguồn dữ liệu |
| **Muted Text** | `#94A3B8` (`slate-400`) | Placeholder, metadata thời gian |
| **Accent Primary** | `#2563EB` (`blue-600`) | Nút hành động chính (CTA), trạng thái active, đường xu hướng chính |
| **Success / Matched** | `#059669` (`emerald-600`) | Kỹ năng đã đáp ứng (Matched Skill), dữ liệu `VERIFIED`, điểm Match cao (`>= 75`) |
| **Warning / Gap** | `#D97706` (`amber-600`) | Khoảng cách kỹ năng cần cải thiện, dữ liệu `SAMPLE`, cỡ mẫu thấp |
| **Danger / Missing** | `#DC2626` (`red-600`) | Kỹ năng bắt buộc còn thiếu (Missing Required Skill), lỗi xác thực |

---

## 3. TYPOGRAPHY & VISUAL TEXTURE

- **UI Sans Font:** `Inter` hoặc `Plus Jakarta Sans` (hỗ trợ đầy đủ dấu tiếng Việt sắc nét).
- **Monospace / Data Font:** `JetBrains Mono` hoặc `Geist Mono` cho các chỉ số mã tỉnh, hash nguồn dữ liệu, công thức điểm số và phần trăm khớp.
- **Scale & Hierarchy:**
  - Hero Headline (Landing): `clamp(2.25rem, 4.5vw, 3.75rem)`, `tracking-tight`, `font-bold`.
  - Page Title: `1.5rem` (`24px`), `font-semibold`, `text-slate-900`.
  - KPI Metric Value: `1.875rem` (`30px`), `font-bold`, `tabular-nums`.
  - Body Copy: `0.9375rem` (`15px`) – `1rem` (`16px`), `leading-relaxed`.
- **Visual Texture & Glassmorphism:**
  - Top Navigation sử dụng `backdrop-filter: blur(12px)` với nền `bg-white/85` và đường viền `border-slate-200/80`.
  - Các thẻ KPI có viền tinh tế và hiệu ứng nâng nhẹ (`hover:-translate-y-0.5 transition-transform duration-200`) khi tương tác.

---

## 4. CẤU TRÚC LAYOUT & COMPONENTS CHUẨN

1. **App Shell:**
   - **Desktop:** Fixed Sidebar bên trái (`w-64`), vùng nội dung chính bên phải có `max-w-7xl mx-auto px-6 py-6`.
   - **Mobile/Tablet:** Collapsible Drawer thông qua Sheet component của `shadcn/ui`.
2. **Data Provenance & Freshness Components (Bắt buộc trên mọi màn hình dữ liệu):**
   - `DataTierBadge`: Hiển thị rõ `VERIFIED DATA` (Emerald), `CLEANED DATA` (Blue), hoặc `SAMPLE DATA` (Amber).
   - `SampleSizeIndicator`: Hiển thị số lượng mẫu `(n = 42 tin tuyển dụng)` ngay cạnh mỗi biểu đồ và thẻ lương.
   - `InsufficientDataCard`: Khi `n < ngưỡng tối thiểu`, hiển thị khung thông báo chuyên nghiệp giải thích lý do ẩn chỉ số thống kê thay vì hiển thị con số `0` gây hiểu lầm.
3. **Trạng thái Giao diện Đầy đủ (Mandatory UI States):**
   - **Skeleton Loading:** Khớp đúng bố cục của KPI Cards, Biểu đồ và danh sách Job Cards.
   - **Empty State:** Có biểu tượng minh họa tối giản, giải thích nguyên nhân (vd: bộ lọc quá hẹp) và nút `"Đặt lại bộ lọc"`.
   - **Error State:** Thông báo lỗi thân thiện kèm mã lỗi và nút `"Thử lại"`.
   - **Evidence Badge (AI Transparency):** Gắn nhãn `[Trích xuất từ JD]` kèm tooltip hiển thị câu trích dẫn gốc, tách biệt với nhãn `[AI Suy luận]`.
