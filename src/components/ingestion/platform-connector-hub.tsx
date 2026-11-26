'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Globe,
  Link2,
  FileCode,
  FileText,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type {
  PlatformConnectorDefinition,
  SupportedPlatformCode,
} from '@/modules/ingestion/platform-connectors';

interface ConnectorWithCount extends PlatformConnectorDefinition {
  ingestedJobCount: number;
}

const SAMPLE_JSON_LD_TEMPLATES: Record<SupportedPlatformCode, string> = {
  TOPCV: JSON.stringify(
    {
      '@context': 'https://schema.org',
      '@type': 'JobPosting',
      identifier: { value: 'TOPCV-2026-9981' },
      title: 'Senior Backend Engineer (Node.js / TypeScript / PostgreSQL)',
      hiringOrganization: {
        '@type': 'Organization',
        name: 'TopCV Partner Tech Corp',
      },
      industry: 'Công nghệ thông tin & Phần mềm',
      jobLocation: {
        '@type': 'Place',
        address: {
          addressLocality: 'Cầu Giấy, Hà Nội',
          addressRegion: 'Hà Nội',
        },
      },
      baseSalary: {
        '@type': 'MonetaryAmount',
        currency: 'VND',
        value: {
          '@type': 'QuantitativeValue',
          minValue: 35000000,
          maxValue: 50000000,
          unitText: 'MONTH',
        },
      },
      employmentType: 'FULL_TIME',
      skills: ['TypeScript', 'Node.js', 'PostgreSQL', 'Docker', 'System Design'],
      description:
        'Xây dựng và mở rộng hệ thống Backend Microservices phục vụ hàng triệu người dùng trên nền tảng tuyển dụng. Tối ưu hóa truy vấn cơ sở dữ liệu PostgreSQL.',
      qualifications:
        'Tối thiểu 4 năm kinh nghiệm lập trình Backend với Node.js và TypeScript. Thành thạo PostgreSQL, Docker và thiết kế hệ thống.',
      jobBenefits:
        'Lương tháng 13, thưởng hiệu suất 2-4 tháng lương, bảo hiểm sức khỏe cao cấp.',
      datePosted: '2026-11-25',
      url: 'https://www.topcv.vn/viec-lam/senior-backend-engineer-9981.html',
    },
    null,
    2
  ),
  VIETNAMWORKS: JSON.stringify(
    {
      '@context': 'https://schema.org',
      '@type': 'JobPosting',
      identifier: { value: 'VNW-2026-8842' },
      title: 'Lead Data & BI Manager (Power BI / SQL / Python)',
      hiringOrganization: {
        '@type': 'Organization',
        name: 'Unilever Vietnam International',
      },
      industry: 'Sản xuất, Chuỗi cung ứng & Logistics',
      jobLocation: {
        '@type': 'Place',
        address: {
          addressLocality: 'Quận 7, TP. Hồ Chí Minh',
        },
      },
      baseSalary: {
        '@type': 'MonetaryAmount',
        currency: 'USD',
        value: {
          minValue: 2200,
          maxValue: 3200,
        },
      },
      employmentType: 'FULL_TIME',
      skills: [
        'SQL',
        'Power BI',
        'Python',
        'Data Analysis',
        'Supply Chain & Logistics',
        'Tiếng Anh Giao tiếp & Chuyên ngành',
      ],
      description:
        'Dẫn dắt đội ngũ Data Analytics xây dựng nền tảng Business Intelligence cho toàn bộ chuỗi cung ứng và thương mại tại Việt Nam.',
      qualifications:
        'Từ 5 năm kinh nghiệm Data/BI, thành thạo Power BI, SQL, Python và tiếng Anh lưu loát.',
      jobBenefits:
        'Chế độ phúc lợi tập đoàn đa quốc gia, làm việc Hybrid, thưởng cổ phiếu.',
      datePosted: '2026-11-25',
      url: 'https://www.vietnamworks.com/lead-data-bi-manager-8842-jd',
    },
    null,
    2
  ),
  YBOX: JSON.stringify(
    {
      '@context': 'https://schema.org',
      '@type': 'JobPosting',
      identifier: { value: 'YBOX-MT-2026-301' },
      title: 'Management Trainee 2026 — Digital & Data Analytics Track',
      hiringOrganization: {
        '@type': 'Organization',
        name: 'L’Oréal Vietnam Youth Program',
      },
      industry: 'Marketing, Truyền thông & Thương mại điện tử',
      jobLocation: {
        '@type': 'Place',
        address: {
          addressLocality: 'Quận 1, TP. Hồ Chí Minh',
        },
      },
      baseSalary: {
        '@type': 'MonetaryAmount',
        currency: 'VND',
        value: {
          minValue: 18000000,
          maxValue: 24000000,
        },
      },
      employmentType: 'FULL_TIME',
      skills: [
        'Digital Marketing',
        'Data Analysis',
        'Advanced Excel',
        'Tiếng Anh Giao tiếp & Chuyên ngành',
        'Tư duy Giải quyết Vấn đề (Problem Solving)',
      ],
      description:
        'Chương trình Quản trị viên Tập sự dành cho sinh viên mới tốt nghiệp xuất sắc, luân chuyển qua các phòng ban E-Commerce, Digital Marketing và Data Analytics.',
      qualifications:
        'Sinh viên mới tốt nghiệp hoặc dưới 2 năm kinh nghiệm, GPA >= 3.2/4.0, tiếng Anh IELTS >= 7.0.',
      jobBenefits:
        'Lộ trình thăng tiến lên Manager sau 24 tháng, huấn luyện trực tiếp bởi Ban Giám đốc.',
      datePosted: '2026-11-25',
      url: 'https://ybox.vn/tuyen-dung/management-trainee-2026-301',
    },
    null,
    2
  ),
  JOBSGO: JSON.stringify(
    {
      '@context': 'https://schema.org',
      '@type': 'JobPosting',
      identifier: { value: 'JOBSGO-2026-512' },
      title: 'Chuyên viên Phân tích Đầu tư & Tài chính Doanh nghiệp',
      hiringOrganization: {
        '@type': 'Organization',
        name: 'SSI Securities Corporation',
      },
      industry: 'Tài chính - Ngân hàng & Đầu tư',
      jobLocation: {
        '@type': 'Place',
        address: {
          addressLocality: 'Hoàn Kiếm, Hà Nội',
        },
      },
      baseSalary: {
        '@type': 'MonetaryAmount',
        currency: 'VND',
        value: {
          minValue: 25000000,
          maxValue: 38000000,
        },
      },
      employmentType: 'FULL_TIME',
      skills: [
        'Financial Modeling',
        'Kế toán VAS / IFRS',
        'Quản trị Rủi ro (Risk Management)',
        'Advanced Excel',
      ],
      description:
        'Thực hiện phân tích vĩ mô, xây dựng mô hình định giá cổ phiếu và thẩm định các thương vụ M&A doanh nghiệp.',
      qualifications:
        'Tốt nghiệp Đại học chuyên ngành Tài chính - Ngân hàng, có từ 2-3 năm kinh nghiệm phân tích đầu tư.',
      jobBenefits:
        'Thưởng hiệu quả đầu tư cao, phụ cấp ăn trưa và đào tạo CFA.',
      datePosted: '2026-11-25',
      url: 'https://jobsgo.vn/viec-lam/chuyen-vien-phan-tich-dau-tu-512.html',
    },
    null,
    2
  ),
  UPZI: JSON.stringify(
    {
      '@context': 'https://schema.org',
      '@type': 'JobPosting',
      identifier: { value: 'UPZI-2026-704' },
      title: 'AI Product Engineer (Next.js / TypeScript / LLM Agents)',
      hiringOrganization: {
        '@type': 'Organization',
        name: 'Upzi Career Intelligence Labs',
      },
      industry: 'Công nghệ thông tin & Phần mềm',
      jobLocation: {
        '@type': 'Place',
        address: {
          addressLocality: 'Quận 3, TP. Hồ Chí Minh',
        },
      },
      baseSalary: {
        '@type': 'MonetaryAmount',
        currency: 'VND',
        value: {
          minValue: 32000000,
          maxValue: 48000000,
        },
      },
      employmentType: 'FULL_TIME',
      skills: [
        'TypeScript',
        'Next.js',
        'React',
        'Python',
        'LLM & RAG Engineering',
        'PostgreSQL',
      ],
      description:
        'Phát triển các sản phẩm AI hỗ trợ định hướng nghề nghiệp, đánh giá năng lực ứng viên và tối ưu hóa khớp lệnh tuyển dụng.',
      qualifications:
        'Từ 3 năm kinh nghiệm với TypeScript, React/Next.js và tích hợp các mô hình ngôn ngữ lớn (LLM / Structured Outputs).',
      jobBenefits:
        'Làm việc Hybrid linh hoạt, ngân sách học tập không giới hạn.',
      datePosted: '2026-11-25',
      url: 'https://upzi.vn/jobs/ai-product-engineer-704',
    },
    null,
    2
  ),
  CAREER_PAGE: '{}',
};

export function PlatformConnectorHub() {
  const [connectors, setConnectors] = useState<ConnectorWithCount[]>([]);
  const [selectedPlatform, setSelectedPlatform] =
    useState<SupportedPlatformCode>('TOPCV');
  const [activeTab, setActiveTab] = useState<
    | 'BROWSER_BOOKMARKLET'
    | 'JSON_LD_PAYLOAD'
    | 'USER_ASSISTED_IMPORT'
    | 'PUBLIC_URL_EXTRACT'
  >('BROWSER_BOOKMARKLET');
  const [copiedBookmarklet, setCopiedBookmarklet] = useState(false);

  const bookmarkletCode = `javascript:(function(){try{var origin='http://localhost:3000';var scripts=Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map(function(s){return s.textContent||''});var cards=[];var selectors=['.job-item-search-result','.job-item','.job-item-2','.box-header','.feature-job-item','article','[data-job-id]','.job-card'];var els=document.querySelectorAll(selectors.join(','));els.forEach(function(el){var titleEl=el.querySelector('h3 a, h2 a, .title a, a.title, h3, h2');var compEl=el.querySelector('.company, .company-name, a.company, .sub-title');var salEl=el.querySelector('.title-salary, .salary, . salary-text');var locEl=el.querySelector('.address, .location, .city');if(titleEl&&titleEl.textContent&&titleEl.textContent.trim().length>3){var link=titleEl.href||location.href;var t=titleEl.textContent.trim();var c=compEl&&compEl.textContent?compEl.textContent.trim():document.title.split('|')[0].trim();var s=salEl&&salEl.textContent?salEl.textContent.trim():'Thỏa thuận';var l=locEl&&locEl.textContent?locEl.textContent.trim():'Việt Nam';cards.push({title:t,companyName:c||'Doanh nghiệp tuyển dụng',salary:s,location:l,originalUrl:link,description:t+' tại '+c+' ('+l+' - '+s+'). Thu thập trực tiếp qua JOBINTEL AI Browser Clipper từ '+location.hostname});}});if(cards.length===0&&document.title){var h1=document.querySelector('h1');var bodyText=document.body.innerText.slice(0,2500);if(h1&&h1.innerText){cards.push({title:h1.innerText.trim(),companyName:location.hostname,salary:'Thỏa thuận',location:'Việt Nam',originalUrl:location.href,description:bodyText});}}fetch(origin+'/api/jobs/clipper',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pageUrl:location.href,pageTitle:document.title,jsonLdScripts:scripts,scrapedCards:cards.slice(0,40)})}).then(function(r){return r.json()}).then(function(res){if(res.success){alert('JOBINTEL AI: Đã hút thành công '+res.data.detectedCount+' tin từ '+res.data.platformName+'! (Thêm mới: +'+res.data.insertedCount+', Trùng lặp: '+res.data.duplicateCount+', Tổng kho: '+res.data.totalJobsInDatabase+' việc làm)');}else{alert('JOBINTEL AI: '+(res.error&&res.error.message||'Không tìm thấy tin trên trang này'));}}).catch(function(e){alert('Lỗi kết nối tới JOBINTEL AI (http://localhost:3000): '+e.message);});}catch(err){alert('Lỗi Clipper: '+err.message);}})();`;

  // Tab 1: JSON-LD / Webhook Payload
  const [jsonLdText, setJsonLdText] = useState(
    SAMPLE_JSON_LD_TEMPLATES.TOPCV
  );

  // Tab 2: User-Assisted Direct JD Import
  const [directTitle, setDirectTitle] = useState('');
  const [directCompany, setDirectCompany] = useState('');
  const [directLocation, setDirectLocation] = useState('TP. Hồ Chí Minh');
  const [directSalary, setDirectSalary] = useState('25 - 40 triệu VNĐ (GROSS)');
  const [directSkills, setDirectSkills] = useState(
    'TypeScript, React, Node.js, PostgreSQL, SQL'
  );
  const [directUrl, setDirectUrl] = useState('');
  const [directDescription, setDirectDescription] = useState('');

  // Tab 3: Public URL Extract
  const [targetUrl, setTargetUrl] = useState(
    'https://www.topcv.vn/viec-lam/senior-backend-engineer-9981.html'
  );

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
    insertedJobId?: string;
  } | null>(null);

  const fetchConnectors = useCallback(async () => {
    try {
      const res = await fetch('/api/jobs/connectors');
      const json = await res.json();
      if (json.success) {
        setConnectors(json.data.connectors);
      }
    } catch {
      // Ignore error on initial load
    }
  }, []);

  useEffect(() => {
    fetchConnectors();
  }, [fetchConnectors]);

  function handleSelectPlatform(code: SupportedPlatformCode) {
    setSelectedPlatform(code);
    setJsonLdText(SAMPLE_JSON_LD_TEMPLATES[code] || '{}');
    setFeedback(null);
  }

  async function handleRunConnectorSync(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);

    try {
      let payload: Record<string, unknown>;
      if (activeTab === 'JSON_LD_PAYLOAD') {
        payload = {
          mode: 'JSON_LD_PAYLOAD',
          platformCode: selectedPlatform,
          jsonLdOrHtml: jsonLdText,
        };
      } else if (activeTab === 'USER_ASSISTED_IMPORT') {
        payload = {
          mode: 'USER_ASSISTED_IMPORT',
          platformCode: selectedPlatform,
          title: directTitle,
          companyName: directCompany,
          location: directLocation,
          salary: directSalary,
          skills: directSkills,
          originalUrl: directUrl,
          description: directDescription,
        };
      } else {
        payload = {
          mode: 'PUBLIC_URL_EXTRACT',
          platformCode: selectedPlatform,
          targetUrl,
        };
      }

      const res = await fetch('/api/jobs/connectors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();

      if (!json.success) {
        setFeedback({
          type: 'error',
          message:
            json.error?.message ||
            'Không thể đồng bộ dữ liệu từ nguồn tuyển dụng.',
        });
        return;
      }

      const summary = json.data.summary;
      const inserted = summary.insertedJobs?.[0];
      const dup = summary.duplicateDetails?.[0];

      if (inserted) {
        setFeedback({
          type: 'success',
          message: `Đã đồng bộ, chuẩn hóa và lưu thành công tin "${inserted.normalized_title}" (${inserted.company_name}) từ nguồn ${selectedPlatform}!`,
          insertedJobId: inserted.id,
        });
      } else if (dup) {
        setFeedback({
          type: 'success',
          message: `Bản ghi "${dup.title}" từ ${selectedPlatform} đã tồn tại trong cơ sở dữ liệu (Chặn trùng theo tiêu chí: ${dup.reason}). Hệ thống đã cập nhật thời điểm last_seen_date.`,
          insertedJobId: dup.matchedJobId,
        });
      }

      await fetchConnectors();
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Lỗi kết nối tới Connector Hub.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="border-2 border-blue-600/80 shadow-sm">
      <CardHeader className="bg-blue-50/40">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Globe className="h-5 w-5 text-blue-600" />
              Cổng Kết nối Đa Nền tảng Tuyển dụng Việt Nam (Multi-Platform
              Connector Hub)
            </CardTitle>
            <CardDescription className="mt-1 text-slate-600">
              Kết nối và chuẩn hóa dữ liệu từ <strong>TopCV</strong>,{' '}
              <strong>VietnamWorks</strong>, <strong>YBOX.vn</strong>,{' '}
              <strong>JobsGO</strong> và <strong>Upzi</strong> qua chuẩn
              Schema.org JobPosting (JSON-LD), Partner Webhook hoặc Nhập nhanh
              JD từ ứng viên.
            </CardDescription>
          </div>
          <Badge variant="emerald">
            <ShieldCheck className="h-3.5 w-3.5" />
            Compliant Data Ingestion (No CAPTCHA Bypass)
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-5 pt-5">
        {/* 5 Major Vietnam Job Platforms Selector */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {connectors.map((c) => {
            const isSelected = selectedPlatform === c.code;
            return (
              <button
                key={c.code}
                type="button"
                onClick={() => handleSelectPlatform(c.code)}
                className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all ${
                  isSelected
                    ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-600/20'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900">
                      {c.name}
                    </span>
                    <Badge variant={c.badgeColor} className="font-mono text-[10px]">
                      {c.ingestedJobCount} tin
                    </Badge>
                  </div>
                  <p className="mt-0.5 font-mono text-[11px] text-blue-600">
                    {c.domain}
                  </p>
                </div>
                <p className="mt-2 line-clamp-2 text-[11px] text-slate-500">
                  {c.fieldMappingHints.typicalFocus}
                </p>
              </button>
            );
          })}
        </div>

        {/* 4 Compliant Connection Modes Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          <button
            type="button"
            onClick={() => setActiveTab('BROWSER_BOOKMARKLET')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'BROWSER_BOOKMARKLET'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-blue-50 text-blue-800 hover:bg-blue-100'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            ⚡ 1-Click Browser Clipper (Hút toàn bộ trang TopCV / JobsGO đang mở)
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('JSON_LD_PAYLOAD')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'JSON_LD_PAYLOAD'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <FileCode className="h-3.5 w-3.5" />
            2. Đồng bộ Schema.org JobPosting (JSON-LD)
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('USER_ASSISTED_IMPORT')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'USER_ASSISTED_IMPORT'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            3. Dán nhanh JD từ {selectedPlatform}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('PUBLIC_URL_EXTRACT')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'PUBLIC_URL_EXTRACT'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Link2 className="h-3.5 w-3.5" />
            4. Trích xuất từ URL Công khai
          </button>
        </div>

        {activeTab === 'BROWSER_BOOKMARKLET' && (
          <div className="space-y-4 rounded-xl border border-blue-200 bg-blue-50/50 p-4 text-xs">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div className="space-y-1.5">
                <h4 className="text-sm font-bold text-slate-900">
                  Công cụ Hút Tin Tuyển dụng 1-Click từ Trình duyệt Thật của Bạn
                  (Không sợ Cloudflare 403, Không cần đưa mật khẩu)
                </h4>
                <p className="text-slate-600 leading-relaxed">
                  Vì trình duyệt Chrome/Edge của bạn mở trang{' '}
                  <strong>TopCV.vn</strong>, <strong>JobsGO.vn</strong>,{' '}
                  <strong>YBOX.vn</strong>, <strong>VietnamWorks</strong> một
                  cách hợp lệ, Bookmarklet này sẽ đọc trực tiếp tới{' '}
                  <strong>40 tin tuyển dụng đang hiển thị trên màn hình</strong>{' '}
                  và bắn thẳng về cơ sở dữ liệu JOBINTEL AI của bạn chỉ với 1 cú
                  click.
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(bookmarkletCode);
                    setCopiedBookmarklet(true);
                    setTimeout(() => setCopiedBookmarklet(false), 3000);
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-blue-600"
                >
                  {copiedBookmarklet
                    ? '✓ Đã Copy Mã Bookmarklet!'
                    : '📋 Copy Mã 1-Click Clipper'}
                </button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <span className="font-bold text-blue-700">
                  Bước 1: Tạo Dấu trang (Bookmark)
                </span>
                <p className="mt-1 text-slate-600">
                  Bấm nút <strong>&quot;Copy Mã 1-Click Clipper&quot;</strong> ở
                  trên, sau đó chuột phải vào thanh Bookmarks Bar của trình duyệt
                  chọn <em>Add Page / Thêm trang</em> và dán đoạn mã vào ô{' '}
                  <strong>URL</strong>.
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <span className="font-bold text-blue-700">
                  Bước 2: Mở TopCV / JobsGO / YBOX
                </span>
                <p className="mt-1 text-slate-600">
                  Truy cập trang tìm việc của{' '}
                  <a
                    href="https://www.topcv.vn/viec-lam"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-blue-600 underline"
                  >
                    TopCV.vn
                  </a>{' '}
                  hoặc{' '}
                  <a
                    href="https://jobsgo.vn/viec-lam.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-blue-600 underline"
                  >
                    JobsGO.vn
                  </a>{' '}
                  trên trình duyệt của bạn như bình thường.
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <span className="font-bold text-blue-700">
                  Bước 3: Bấm 1 Click để Hút Tin
                </span>
                <p className="mt-1 text-slate-600">
                  Bấm vào Bookmark bạn vừa tạo. Toàn bộ danh sách tin trên màn
                  hình sẽ tự động bay về{' '}
                  <code>http://localhost:3000/api/jobs/clipper</code>, chuẩn hóa
                  lương &amp; kỹ năng tức thì!
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Form Body per Tab */}
        <form onSubmit={handleRunConnectorSync} className="space-y-4">
          {activeTab === 'JSON_LD_PAYLOAD' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">
                  Payload chuẩn Schema.org <code>JobPosting</code> hoặc HTML từ{' '}
                  <strong>{selectedPlatform}</strong>:
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setJsonLdText(SAMPLE_JSON_LD_TEMPLATES[selectedPlatform])
                  }
                  className="font-semibold text-blue-600 hover:underline"
                >
                  Nạp mẫu JSON-LD chuẩn của {selectedPlatform}
                </button>
              </div>
              <textarea
                rows={8}
                value={jsonLdText}
                onChange={(e) => setJsonLdText(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-950 p-3 font-mono text-xs text-slate-100 focus:border-blue-600 focus:outline-none"
              />
            </div>
          )}

          {activeTab === 'USER_ASSISTED_IMPORT' && (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Chức danh trên {selectedPlatform} *
                  </label>
                  <Input
                    value={directTitle}
                    onChange={(e) => setDirectTitle(e.target.value)}
                    placeholder="VD: Senior Data Analyst"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Tên công ty tuyển dụng *
                  </label>
                  <Input
                    value={directCompany}
                    onChange={(e) => setDirectCompany(e.target.value)}
                    placeholder="VD: Techcombank / VNG / Shopee"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Link bài đăng gốc trên {selectedPlatform}
                  </label>
                  <Input
                    value={directUrl}
                    onChange={(e) => setDirectUrl(e.target.value)}
                    placeholder={`https://${selectedPlatform.toLowerCase()}.vn/...`}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Địa điểm làm việc
                  </label>
                  <Input
                    value={directLocation}
                    onChange={(e) => setDirectLocation(e.target.value)}
                    placeholder="Hà Nội / TP.HCM / Đà Nẵng"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Mức lương ghi trên tin
                  </label>
                  <Input
                    value={directSalary}
                    onChange={(e) => setDirectSalary(e.target.value)}
                    placeholder="25 - 40 triệu / Thỏa thuận"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Kỹ năng yêu cầu
                  </label>
                  <Input
                    value={directSkills}
                    onChange={(e) => setDirectSkills(e.target.value)}
                    placeholder="SQL, Python, Power BI..."
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Nội dung Mô tả Công việc &amp; Yêu cầu (Copy/Paste từ{' '}
                  {selectedPlatform}) *
                </label>
                <textarea
                  rows={5}
                  value={directDescription}
                  onChange={(e) => setDirectDescription(e.target.value)}
                  placeholder="Dán toàn bộ nội dung Job Description từ TopCV, VietnamWorks, YBOX, JobsGO hoặc Upzi vào đây để AI bóc tách và chuẩn hóa..."
                  className="w-full rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
          )}

          {activeTab === 'PUBLIC_URL_EXTRACT' && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Nhập đường dẫn URL công khai của tin tuyển dụng (
                  {selectedPlatform}):
                </label>
                <Input
                  value={targetUrl}
                  onChange={(e) => setTargetUrl(e.target.value)}
                  placeholder="https://www.topcv.vn/viec-lam/..."
                />
              </div>
              <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 leading-relaxed">
                <strong>Lưu ý Tuân thủ Bảo mật (Section VIII):</strong> Nhiều
                trang tuyển dụng lớn tại Việt Nam (như TopCV, VietnamWorks) bật
                cổng chống Bot (Cloudflare Turnstile / CAPTCHA). Theo quy tắc kỹ
                thuật bắt buộc, JOBINTEL AI{' '}
                <strong>tuyệt đối không vượt CAPTCHA</strong>. Nếu URL bị chặn
                bởi Cloudflare, hệ thống sẽ báo rõ và bạn có thể dùng ngay Tab 1
                hoặc Tab 2 ở trên.
              </p>
            </div>
          )}

          {feedback && (
            <div
              className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs ${
                feedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-800'
              }`}
            >
              <div className="flex items-center gap-2">
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                )}
                <span className="font-medium">{feedback.message}</span>
              </div>

              {feedback.insertedJobId && (
                <Link href={`/jobs/${feedback.insertedJobId}`}>
                  <Button variant="primary" size="sm">
                    Mở Phân tích JD &amp; Skill Gap
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              )}
            </div>
          )}

          <div className="flex justify-end">
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  Đang đồng bộ &amp; chuẩn hóa từ {selectedPlatform}...
                </>
              ) : (
                <>
                  <Globe className="h-4 w-4" />
                  Đồng bộ Tin Tuyển dụng từ {selectedPlatform} vào Database
                </>
              )}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
