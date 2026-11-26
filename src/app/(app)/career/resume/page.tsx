'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  FileUp,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  Eye,
  Lock,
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
  ResumeParsedDraft,
  StoredResumeRecord,
} from '@/modules/career/career-service';

const SAMPLE_RESUME_TEXT = `Họ và tên: Trần Hoàng Minh
Vị trí ứng tuyển: Senior Data & Backend Engineer
4 năm kinh nghiệm phát triển hệ thống dữ liệu và ứng dụng Backend quy mô lớn tại Việt Nam.

HỌC VẤN:
Trường Đại học Bách Khoa Hà Nội (HUST)
Chuyên ngành: Khoa học Máy tính & Kỹ thuật Dữ liệu

KINH NGHIỆM LÀM VIỆC:
Công ty: Viettel Cyber Security | Senior Backend & Data Engineer (2023 - Hiện tại)
- Thiết kế kiến trúc hệ thống xử lý dữ liệu thời gian thực với Python, Golang và PostgreSQL.
- Triển khai dịch vụ trên Docker, Kubernetes và AWS Cloud.
Công ty: FPT Software | Backend Software Engineer (2021 - 2023)
- Xây dựng RESTful API với TypeScript, Node.js, React, Next.js và SQL.

DỰ ÁN:
Dự án: Enterprise Threat Intelligence Lakehouse - Xây dựng pipeline phân tích dữ liệu bảo mật sử dụng Python, SQL và Power BI.

CHỨNG CHỈ:
Chứng chỉ: AWS Certified Solutions Architect Associate - Amazon Web Services
Chứng chỉ: IELTS Academic 7.5 - IDP Education

KỸ NĂNG CHUYÊN MÔN:
Thành thạo cao (5+ năm): Python, SQL, PostgreSQL
Thành thạo (3 năm): Golang, TypeScript, Node.js, Docker, Kubernetes, AWS, Power BI, Data Analysis, System Design, Tiếng Anh`;

export default function ResumeUploadAndReviewPage() {
  const router = useRouter();
  const [fileName, setFileName] = useState('Tran_Hoang_Minh_CV_2026.pdf');
  const [mimeType, setMimeType] = useState('application/pdf');
  const [fileSizeBytes, setFileSizeBytes] = useState(245_000);
  const [extractedText, setExtractedText] = useState(SAMPLE_RESUME_TEXT);

  const [stagedResume, setStagedResume] = useState<StoredResumeRecord | null>(
    null
  );
  const [editableDraft, setEditableDraft] = useState<ResumeParsedDraft | null>(
    null
  );
  const [parsing, setParsing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedSuccess, setConfirmedSuccess] = useState(false);

  async function handleFileInput(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setMimeType(
      file.type ||
        (file.name.toLowerCase().endsWith('.docx')
          ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          : 'application/pdf')
    );
    setFileSizeBytes(file.size);
    setErrorMsg(null);
    setParsing(true);
    setConfirmedSuccess(false);

    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/career/resume', {
        method: 'POST',
        body: formData,
      });
      const json = await res.json();
      if (!json.success) {
        setErrorMsg(
          json.error?.message ||
            'Không thể đọc văn bản từ tệp CV này. Bạn có thể dán trực tiếp văn bản CV vào ô bên dưới.'
        );
        return;
      }
      if (typeof json.extractedText === 'string' && json.extractedText.trim()) {
        setExtractedText(json.extractedText);
      }
      const record: StoredResumeRecord = json.data;
      setStagedResume(record);
      setEditableDraft(record.parsed_draft_json);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Lỗi khi tải lên và bóc tách tệp CV.'
      );
    } finally {
      setParsing(false);
    }
  }

  async function handleUploadAndStageForReview(e: React.FormEvent) {
    e.preventDefault();
    setParsing(true);
    setErrorMsg(null);
    setConfirmedSuccess(false);

    try {
      const res = await fetch('/api/career/resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName,
          mimeType,
          fileSizeBytes,
          extractedText,
        }),
      });
      const json = await res.json();
      if (!json.success) {
        setErrorMsg(
          json.error?.message || 'Tệp CV không hợp lệ hoặc không thể phân tích.'
        );
        return;
      }
      const record: StoredResumeRecord = json.data;
      setStagedResume(record);
      setEditableDraft(record.parsed_draft_json);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi kết nối.');
    } finally {
      setParsing(false);
    }
  }

  async function handleConfirmAndSaveProfile() {
    if (!stagedResume || !editableDraft) return;
    setConfirming(true);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/career/resume/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CONFIRM_DRAFT',
          resumeId: stagedResume.id,
          reviewedDraft: editableDraft,
        }),
      });
      const json = await res.json();
      if (!json.success) {
        setErrorMsg(
          json.error?.message || 'Lỗi khi xác nhận lưu vào Hồ sơ chính thức.'
        );
        return;
      }
      setConfirmedSuccess(true);
      setTimeout(() => {
        router.push('/career/profile');
      }, 1200);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi kết nối.');
    } finally {
      setConfirming(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Tải lên CV (PDF/DOCX) & Kiểm duyệt Bóc tách AI
            </h1>
            <Badge variant="emerald">
              <Lock className="h-3 w-3" />
              Private Storage + Review Staging
            </Badge>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            AI trích xuất thông tin có cấu trúc vào vùng kiểm duyệt tạm thời (
            <code>PENDING_REVIEW</code>). Hồ sơ chính thức chỉ được cập nhật sau
            khi bạn kiểm tra và xác nhận.
          </p>
        </div>

        <Link href="/career/profile">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Quay lại Hồ sơ Nghề nghiệp
          </Button>
        </Link>
      </div>

      {/* Step 1: Upload & Extract Form */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileUp className="h-5 w-5 text-blue-600" />
            Bước 1: Chọn Tệp CV (.pdf / .docx, tối đa 5MB) & Nội dung Trích xuất
          </CardTitle>
          <CardDescription>
            Hệ thống kiểm tra định dạng tệp, dung lượng và ẩn tự động các thông
            tin định danh nhạy cảm (Email, SĐT, CCCD) khỏi nhật ký hệ thống.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleUploadAndStageForReview} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="resume-file"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Chọn tệp CV từ máy tính (.pdf, .docx)
                </label>
                <Input
                  id="resume-file"
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={handleFileInput}
                  className="cursor-pointer text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Tên tệp đã chọn
                </label>
                <Input
                  value={fileName}
                  onChange={(e) => setFileName(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Kích thước & MIME
                </label>
                <div className="flex h-10 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-700">
                  {(fileSizeBytes / 1024).toFixed(1)} KB •{' '}
                  {fileName.endsWith('.docx') ? 'DOCX' : 'PDF'}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="resume-text"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Văn bản trích xuất từ CV (Untrusted Input Sandbox)
                </label>
                <button
                  type="button"
                  onClick={() => setExtractedText(SAMPLE_RESUME_TEXT)}
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  Nạp văn bản CV mẫu để kiểm thử
                </button>
              </div>
              <textarea
                id="resume-text"
                rows={8}
                value={extractedText}
                onChange={(e) => setExtractedText(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white p-3 font-mono text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
              />
            </div>

            {errorMsg && (
              <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                <span>
                  Không tự động ghi đè hồ sơ cho đến khi bạn xác nhận ở Bước 2.
                </span>
              </div>
              <Button type="submit" variant="primary" disabled={parsing}>
                <Sparkles className="h-4 w-4" />
                {parsing
                  ? 'Đang phân tích cấu trúc CV...'
                  : 'Phân tích CV & Đưa vào Vùng Kiểm duyệt'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Step 2: Editable Review Staging (PENDING_REVIEW) */}
      {stagedResume && editableDraft && (
        <Card className="border-2 border-blue-600 shadow-md">
          <CardHeader className="bg-blue-50/70">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base text-slate-900">
                <Eye className="h-5 w-5 text-blue-600" />
                Bước 2: Kiểm duyệt & Chỉnh sửa Kết quả AI Bóc tách (Review
                Staging)
              </CardTitle>
              <Badge variant="amber">
                Trạng thái: {stagedResume.parse_status}
              </Badge>
            </div>
            <CardDescription className="text-slate-700">
              Đường dẫn Private Storage:{' '}
              <code className="font-mono text-xs font-semibold text-blue-800">
                {stagedResume.storage_path}
              </code>{' '}
              • Hãy kiểm tra và chỉnh sửa các trường bên dưới trước khi bấm{' '}
              <strong>&quot;Xác nhận &amp; Cập nhật Hồ sơ Chính thức&quot;</strong>.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5 pt-5">
            {confirmedSuccess && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-xs font-bold text-emerald-900">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <span>
                  Đã xác nhận và cập nhật thành công vào Hồ sơ Nghề nghiệp chính
                  thức! Đang chuyển hướng...
                </span>
              </div>
            )}

            {/* Basic Extracted Identity */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Họ và tên trích xuất
                </label>
                <Input
                  value={editableDraft.fullName || ''}
                  onChange={(e) =>
                    setEditableDraft({
                      ...editableDraft,
                      fullName: e.target.value,
                    })
                  }
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Vị trí mục tiêu (Target Role)
                </label>
                <Input
                  value={editableDraft.targetRole || ''}
                  onChange={(e) =>
                    setEditableDraft({
                      ...editableDraft,
                      targetRole: e.target.value,
                    })
                  }
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Cấp bậc nhận diện
                </label>
                <select
                  value={editableDraft.detectedSeniority}
                  onChange={(e) =>
                    setEditableDraft({
                      ...editableDraft,
                      detectedSeniority: e.target
                        .value as ResumeParsedDraft['detectedSeniority'],
                    })
                  }
                  className="flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900"
                >
                  <option value="FRESHER">FRESHER</option>
                  <option value="JUNIOR">JUNIOR</option>
                  <option value="MIDDLE">MIDDLE</option>
                  <option value="SENIOR">SENIOR</option>
                  <option value="LEAD">LEAD</option>
                  <option value="MANAGER">MANAGER</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Số năm kinh nghiệm
                </label>
                <Input
                  type="number"
                  step="0.5"
                  value={editableDraft.estimatedExperienceYears}
                  onChange={(e) =>
                    setEditableDraft({
                      ...editableDraft,
                      estimatedExperienceYears: Number(e.target.value),
                    })
                  }
                />
              </div>
            </div>

            {/* Extracted Skills with Editable 1-5 Proficiency & Evidence */}
            <div>
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-600">
                Kỹ năng Chuẩn hóa Trích xuất ({editableDraft.extractedSkills.length}
                ) — Điều chỉnh mức thành thạo 1–5:
              </h4>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {editableDraft.extractedSkills.map((sk, idx) => (
                  <div
                    key={sk.skillId}
                    className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">
                        {sk.canonicalName}
                      </span>
                      <select
                        aria-label={`Mức độ thành thạo ${sk.canonicalName}`}
                        value={sk.proficiencyLevel}
                        onChange={(e) => {
                          const next = [...editableDraft.extractedSkills];
                          next[idx] = {
                            ...sk,
                            proficiencyLevel: Number(e.target.value),
                          };
                          setEditableDraft({
                            ...editableDraft,
                            extractedSkills: next,
                          });
                        }}
                        className="rounded border border-blue-300 bg-white px-2 py-1 font-mono text-xs font-bold text-blue-700"
                      >
                        <option value={1}>1 - Beginner</option>
                        <option value={2}>2 - Basic</option>
                        <option value={3}>3 - Intermediate</option>
                        <option value={4}>4 - Advanced</option>
                        <option value={5}>5 - Expert</option>
                      </select>
                    </div>
                    {sk.evidenceText && (
                      <p className="truncate text-[11px] text-slate-500">
                        Bằng chứng: <em>{sk.evidenceText}</em>
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Extracted Education, Experience & Certifications Summary */}
            <div className="grid gap-4 lg:grid-cols-3 text-xs">
              <div className="rounded-xl border border-slate-200 p-3.5">
                <p className="font-bold text-slate-900">
                  Học vấn ({editableDraft.educationEntries.length})
                </p>
                {editableDraft.educationEntries.map((edu, i) => (
                  <p key={i} className="mt-1 text-slate-600">
                    • {edu.institution} ({edu.major})
                  </p>
                ))}
              </div>

              <div className="rounded-xl border border-slate-200 p-3.5">
                <p className="font-bold text-slate-900">
                  Kinh nghiệm ({editableDraft.experienceEntries.length})
                </p>
                {editableDraft.experienceEntries.map((exp, i) => (
                  <p key={i} className="mt-1 text-slate-600">
                    • {exp.roleTitle} tại <strong>{exp.company}</strong>
                  </p>
                ))}
              </div>

              <div className="rounded-xl border border-slate-200 p-3.5">
                <p className="font-bold text-slate-900">
                  Chứng chỉ ({editableDraft.certificationEntries.length})
                </p>
                {editableDraft.certificationEntries.map((cert, i) => (
                  <p key={i} className="mt-1 text-slate-600">
                    • {cert.name} ({cert.issuer})
                  </p>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
              <p className="text-xs text-slate-500">
                Khi bấm xác nhận, trạng thái bản ghi CV sẽ chuyển từ{' '}
                <code>PENDING_REVIEW</code> sang <code>CONFIRMED</code>.
              </p>
              <Button
                type="button"
                variant="primary"
                size="lg"
                onClick={handleConfirmAndSaveProfile}
                disabled={confirming}
              >
                <CheckCircle2 className="h-4 w-4" />
                {confirming
                  ? 'Đang lưu vào Hồ sơ chính thức...'
                  : 'Xác nhận & Cập nhật vào Hồ sơ Chính thức'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
