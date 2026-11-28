import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'JOBINTEL AI — Nền tảng Phân tích Thị trường Lao động Ứng dụng AI',
  description:
    'Understand the market. Discover your potential. Build your career. Phân tích thị trường lao động Việt Nam, bóc tách JD và đối chiếu khoảng cách kỹ năng minh bạch.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi">
      <body className="min-h-screen bg-[#F8FAFC] font-sans text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
