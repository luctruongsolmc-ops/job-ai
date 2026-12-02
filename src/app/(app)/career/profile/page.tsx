'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  UserCheck,
  FileUp,
  Briefcase,
  GraduationCap,
  FolderGit2,
  Award,
  Target,
  Plus,
  Trash2,
  Save,
  CheckCircle2,
  Sparkles,
  Loader2,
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
import { Skeleton } from '@/components/ui/skeleton';
import type {
  UserProfileRecord,
  EducationEntry,
  ExperienceEntry,
  ProjectEntry,
  CertificationEntry,
} from '@/types/database';
import type {
  ResumeParsedDraft,
  StoredResumeRecord,
  UserSkillEntry,
} from '@/modules/career/career-service';
import { SEED_INDUSTRIES } from '@/modules/ingestion/seed-data';

const PROFICIENCY_LABELS: Record<number, string> = {
  1: '1 - Beginner (Mới tìm hiểu)',
  2: '2 - Basic (Cơ bản)',
  3: '3 - Intermediate (Khá / Làm việc độc lập)',
  4: '4 - Advanced (Thành thạo cao)',
  5: '5 - Expert (Chuyên gia / Dẫn dắt)',
};

export default function CareerProfilePage() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [skills, setSkills] = useState<UserSkillEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingCv, setUploadingCv] = useState(false);
  const [stagedResumeId, setStagedResumeId] = useState<string | null>(null);
  const [autoFillBanner, setAutoFillBanner] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Form states
  const [fullName, setFullName] = useState('');
  const [headline, setHeadline] = useState('');
  const [targetRole, setTargetRole] = useState('');
  const [targetIndustryId, setTargetIndustryId] = useState('ind-it-software');
  const [currentSeniority, setCurrentSeniority] = useState('MIDDLE');
  const [totalExperienceYears, setTotalExperienceYears] = useState<number>(3);
  const [highestEducation, setHighestEducation] = useState('BACHELOR');
  const [desiredSalaryMinMillion, setDesiredSalaryMinMillion] =
    useState<number>(35);
  const [desiredWorkMode, setDesiredWorkMode] = useState<
    'ONSITE' | 'HYBRID' | 'REMOTE'
  >('HYBRID');
  const [careerGoals, setCareerGoals] = useState('');

  const [educationEntries, setEducationEntries] = useState<EducationEntry[]>(
    []
  );
  const [experienceEntries, setExperienceEntries] = useState<ExperienceEntry[]>(
    []
  );
  const [projectEntries, setProjectEntries] = useState<ProjectEntry[]>([]);
  const [certificationEntries, setCertificationEntries] = useState<
    CertificationEntry[]
  >([]);

  const fetchProfile = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/career/profile');
      const json = await res.json();
      if (json.success && json.data.profile) {
        const p: UserProfileRecord = json.data.profile;
        setProfile(p);
        setSkills(json.data.skills || []);
        setFullName(p.full_name || '');
        setHeadline(p.headline || '');
        setTargetRole(p.target_role || '');
        setTargetIndustryId(p.target_industry_id || 'ind-it-software');
        setCurrentSeniority(p.current_seniority || 'MIDDLE');
        setTotalExperienceYears(p.total_experience_years ?? 0);
        setHighestEducation(p.highest_education || 'BACHELOR');
        setDesiredSalaryMinMillion(
          p.desired_salary_min_vnd
            ? Math.round(p.desired_salary_min_vnd / 1_000_000)
            : 0
        );
        setDesiredWorkMode(
          p.desired_work_mode && p.desired_work_mode !== 'UNSPECIFIED'
            ? p.desired_work_mode
            : 'HYBRID'
        );
        setCareerGoals(p.career_goals || '');
        setEducationEntries(p.education_entries || []);
        setExperienceEntries(p.experience_entries || []);
        setProjectEntries(p.project_entries || []);
        setCertificationEntries(p.certification_entries || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  /**
   * Fills all form fields directly from the AI-extracted CV draft
   */
  function applyParsedDraftToForm(
    draft: ResumeParsedDraft,
    uploadedFileName: string,
    resumeId: string
  ) {
    if (draft.fullName) setFullName(draft.fullName);
    if (draft.headline) setHeadline(draft.headline);
    if (draft.targetRole) setTargetRole(draft.targetRole);
    if (draft.targetIndustryId) setTargetIndustryId(draft.targetIndustryId);
    if (draft.detectedSeniority) setCurrentSeniority(draft.detectedSeniority);
    if (typeof draft.estimatedExperienceYears === 'number') {
      setTotalExperienceYears(draft.estimatedExperienceYears);
    }
    if (draft.highestEducation) setHighestEducation(draft.highestEducation);
    if (
      typeof draft.desiredSalaryMinMillion === 'number' &&
      draft.desiredSalaryMinMillion > 0
    ) {
      setDesiredSalaryMinMillion(draft.desiredSalaryMinMillion);
    }
    if (draft.desiredWorkMode) setDesiredWorkMode(draft.desiredWorkMode);
    if (draft.careerGoals) setCareerGoals(draft.careerGoals);

    if (draft.extractedSkills && draft.extractedSkills.length > 0) {
      setSkills(draft.extractedSkills);
    }
    if (draft.experienceEntries && draft.experienceEntries.length > 0) {
      setExperienceEntries(draft.experienceEntries);
    }
    if (draft.educationEntries && draft.educationEntries.length > 0) {
      setEducationEntries(draft.educationEntries);
    }
    if (draft.projectEntries && draft.projectEntries.length > 0) {
      setProjectEntries(draft.projectEntries);
    }
    if (draft.certificationEntries && draft.certificationEntries.length > 0) {
      setCertificationEntries(draft.certificationEntries);
    }

    setStagedResumeId(resumeId);
    setAutoFillBanner(
      `AI đã phân tích CV "${uploadedFileName}" và tự động điền thông tin vào các ô bên dưới (${draft.extractedSkills.length} kỹ năng, ${draft.experienceEntries.length} kinh nghiệm, ${draft.educationEntries.length} học vấn). Hãy kiểm tra lại và bấm "Xác nhận & Lưu Hồ sơ" để lưu chính thức!`
    );
  }

  async function handleDirectCvFileSelect(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingCv(true);
    setErrorMsg(null);
    setSaveMessage(null);
    setAutoFillBanner(null);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/career/resume', {
        method: 'POST',
        body: formData,
      });
      const json = await res.json();

      if (!json.success || !json.data) {
        setErrorMsg(
          json.error?.message ||
            'Không thể bóc tách tệp CV này. Vui lòng kiểm tra định dạng PDF/DOCX.'
        );
        return;
      }

      const record: StoredResumeRecord = json.data;
      if (record.parsed_draft_json) {
        applyParsedDraftToForm(
          record.parsed_draft_json,
          file.name,
          record.id
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Đã xảy ra lỗi khi tải lên và phân tích CV.'
      );
    } finally {
      setUploadingCv(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  async function persistProfileData() {
    setSaving(true);
    setSaveMessage(null);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/career/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          headline,
          targetRole,
          targetIndustryId,
          currentSeniority,
          totalExperienceYears: Number(totalExperienceYears),
          highestEducation,
          preferredProvinces: profile?.preferred_provinces || ['SG', 'HN'],
          desiredSalaryMinVnd:
            desiredSalaryMinMillion > 0
              ? desiredSalaryMinMillion * 1_000_000
              : null,
          desiredWorkMode,
          educationEntries,
          experienceEntries,
          projectEntries,
          certificationEntries,
          careerGoals,
          skills,
          stagedResumeId,
        }),
      });
      const json = await res.json();
      if (!json.success) {
        setErrorMsg(json.error?.message || 'Lỗi khi lưu hồ sơ nghề nghiệp.');
        return;
      }
      setAutoFillBanner(null);
      setStagedResumeId(null);
      setSaveMessage(
        'Đã lưu Hồ sơ Nghề nghiệp & Kỹ năng chính thức! Dữ liệu này đã sẵn sàng cho Skill Gap & Job Matching.'
      );
      await fetchProfile();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi kết nối.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    await persistProfileData();
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Hidden File Input for 1-Click Direct CV Upload & AI Auto-Fill */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        onChange={handleDirectCvFileSelect}
        className="hidden"
      />

      {/* Header & Sub-navigation */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-center">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Hồ sơ Nghề nghiệp Cá nhân (Career Profile)
            </h1>
            {profile?.is_profile_confirmed && (
              <Badge variant="emerald">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Hồ sơ đã xác nhận
              </Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Quản lý học vấn, kinh nghiệm, dự án, chứng chỉ, kỹ năng (thang 1–5)
            và mục tiêu sự nghiệp để tính điểm Matching Score minh bạch.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={uploadingCv}
            onClick={() => fileInputRef.current?.click()}
          >
            {uploadingCv ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileUp className="h-4 w-4" />
            )}
            {uploadingCv
              ? 'Đang phân tích & điền CV...'
              : 'Tải CV PDF/DOCX & Bóc tách AI'}
          </Button>
          <Link href="/skills/assessment">
            <Button variant="outline" size="sm">
              <Award className="h-4 w-4 text-blue-600" />
              Quản lý & Đánh giá Kỹ năng (1–5)
            </Button>
          </Link>
          <Link href="/skills/gap-analysis">
            <Button variant="outline" size="sm">
              <Target className="h-4 w-4 text-emerald-600" />
              Phân tích Skill Gap
            </Button>
          </Link>
        </div>
      </div>

      {autoFillBanner && (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-blue-300 bg-blue-50/90 p-4 text-xs text-blue-950 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
            <div>
              <p className="font-bold text-blue-900">
                Đã tự động điền thông tin từ CV của bạn (Trạng thái: PENDING_REVIEW)
              </p>
              <p className="mt-0.5 text-slate-700">{autoFillBanner}</p>
            </div>
          </div>
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={saving}
            onClick={persistProfileData}
            className="shrink-0"
          >
            <CheckCircle2 className="h-4 w-4" />
            {saving ? 'Đang lưu...' : 'Xác nhận & Lưu Hồ sơ'}
          </Button>
        </div>
      )}

      {saveMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{saveMessage}</span>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-red-800">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSaveProfile} className="space-y-6">
        {/* Section 1: Core Overview & Career Goals */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-blue-600" />
              1. Thông tin Tổng quan & Mục tiêu Nghề nghiệp
            </CardTitle>
            <CardDescription>
              Được sử dụng làm chuẩn đối chiếu Seniority, Kinh nghiệm, Học vấn
              và Mức lương kỳ vọng.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Họ và tên *
                </label>
                <Input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nguyễn Minh Quân"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Chức danh / Headline hiện tại
                </label>
                <Input
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder="Full-stack Software Engineer"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Vị trí nghề nghiệp mục tiêu (Target Role)
                </label>
                <Input
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  placeholder="Senior Full-stack Engineer / Tech Lead"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Ngành nghề mục tiêu
                </label>
                <select
                  value={targetIndustryId}
                  onChange={(e) => setTargetIndustryId(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {SEED_INDUSTRIES.map((ind) => (
                    <option key={ind.id} value={ind.id}>
                      {ind.nameVi}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Cấp bậc hiện tại (Seniority)
                </label>
                <select
                  value={currentSeniority}
                  onChange={(e) => setCurrentSeniority(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="INTERN">Intern (Thực tập sinh)</option>
                  <option value="FRESHER">Fresher (Mới tốt nghiệp)</option>
                  <option value="JUNIOR">Junior (1-2 năm)</option>
                  <option value="MIDDLE">Middle (2-4 năm)</option>
                  <option value="SENIOR">Senior (4+ năm)</option>
                  <option value="LEAD">Lead / Principal</option>
                  <option value="MANAGER">Manager (Quản lý)</option>
                  <option value="DIRECTOR">Director (Giám đốc)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Tổng số năm kinh nghiệm thực tế
                </label>
                <Input
                  type="number"
                  step="0.5"
                  min={0}
                  max={45}
                  value={totalExperienceYears}
                  onChange={(e) =>
                    setTotalExperienceYears(Number(e.target.value))
                  }
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Trình độ học vấn cao nhất
                </label>
                <select
                  value={highestEducation}
                  onChange={(e) => setHighestEducation(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="HIGH_SCHOOL">Trung học phổ thông</option>
                  <option value="COLLEGE">Cao đẳng (College)</option>
                  <option value="BACHELOR">Cử nhân / Kỹ sư (Bachelor)</option>
                  <option value="MASTER">Thạc sĩ (Master / MBA)</option>
                  <option value="PHD">Tiến sĩ (PhD)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Mức lương kỳ vọng tối thiểu (Triệu VNĐ/tháng)
                </label>
                <Input
                  type="number"
                  min={0}
                  value={desiredSalaryMinMillion}
                  onChange={(e) =>
                    setDesiredSalaryMinMillion(Number(e.target.value))
                  }
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Hình thức làm việc ưu tiên
                </label>
                <select
                  value={desiredWorkMode}
                  onChange={(e) =>
                    setDesiredWorkMode(
                      e.target.value as 'ONSITE' | 'HYBRID' | 'REMOTE'
                    )
                  }
                  className="flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="ONSITE">Tại văn phòng (Onsite)</option>
                  <option value="HYBRID">Linh hoạt (Hybrid)</option>
                  <option value="REMOTE">Từ xa (Remote)</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                Định hướng & Mục tiêu Phát triển Sự nghiệp (Career Goals)
              </label>
              <textarea
                rows={2}
                value={careerGoals}
                onChange={(e) => setCareerGoals(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                placeholder="Mô tả mục tiêu ngắn hạn và dài hạn của bạn..."
              />
            </div>
          </CardContent>
        </Card>

        {/* Section 2: Confirmed Skills Snapshot */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-blue-600" />
                2. Hồ sơ Kỹ năng Đã Xác nhận ({skills.length} Canonical Skills)
              </CardTitle>
              <CardDescription>
                Thang đo năng lực 1–5 (Beginner → Basic → Intermediate →
                Advanced → Expert).
              </CardDescription>
            </div>
            <Link href="/skills/assessment">
              <Button type="button" variant="outline" size="sm">
                Chỉnh sửa Kỹ năng (1–5)
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {skills.map((sk, idx) => (
                <div
                  key={sk.skillId}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900">
                      {sk.canonicalName}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {PROFICIENCY_LABELS[sk.proficiencyLevel]}
                    </p>
                  </div>
                  <select
                    aria-label={`Mức độ thành thạo ${sk.canonicalName}`}
                    value={sk.proficiencyLevel}
                    onChange={(e) => {
                      const next = [...skills];
                      next[idx] = {
                        ...sk,
                        proficiencyLevel: Number(e.target.value),
                      };
                      setSkills(next);
                    }}
                    className="rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 font-mono text-xs font-bold text-blue-700 focus:border-blue-600 focus:outline-none"
                  >
                    <option value={1}>Lv.1/5</option>
                    <option value={2}>Lv.2/5</option>
                    <option value={3}>Lv.3/5</option>
                    <option value={4}>Lv.4/5</option>
                    <option value={5}>Lv.5/5</option>
                  </select>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Section 3: Work Experience Management */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Briefcase className="h-5 w-5 text-blue-600" />
                3. Kinh nghiệm Làm việc ({experienceEntries.length})
              </CardTitle>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setExperienceEntries([
                  ...experienceEntries,
                  {
                    company: 'Doanh nghiệp mới',
                    roleTitle: 'Chuyên viên / Kỹ sư',
                    startDate: '01/2024',
                    endDate: null,
                    isCurrent: true,
                    summary:
                      'Mô tả trách nhiệm và thành tựu chính trong công việc.',
                  },
                ])
              }
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm Kinh nghiệm
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {experienceEntries.map((exp, idx) => (
              <div
                key={idx}
                className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">
                    Kinh nghiệm #{idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setExperienceEntries(
                        experienceEntries.filter((_, i) => i !== idx)
                      )
                    }
                    className="flex items-center gap-1 text-xs text-red-600 hover:underline"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Xóa
                  </button>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Input
                    value={exp.company}
                    onChange={(e) => {
                      const next = [...experienceEntries];
                      next[idx] = { ...exp, company: e.target.value };
                      setExperienceEntries(next);
                    }}
                    placeholder="Tên công ty"
                  />
                  <Input
                    value={exp.roleTitle}
                    onChange={(e) => {
                      const next = [...experienceEntries];
                      next[idx] = { ...exp, roleTitle: e.target.value };
                      setExperienceEntries(next);
                    }}
                    placeholder="Vị trí đảm nhiệm"
                  />
                  <Input
                    value={exp.startDate}
                    onChange={(e) => {
                      const next = [...experienceEntries];
                      next[idx] = { ...exp, startDate: e.target.value };
                      setExperienceEntries(next);
                    }}
                    placeholder="Thời gian (VD: 06/2023 - Hiện tại)"
                  />
                </div>
                <textarea
                  rows={2}
                  value={exp.summary}
                  onChange={(e) => {
                    const next = [...experienceEntries];
                    next[idx] = { ...exp, summary: e.target.value };
                    setExperienceEntries(next);
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-800"
                  placeholder="Mô tả công việc và kết quả đạt được..."
                />
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Section 4: Education, Projects & Certifications */}
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Education */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-sm">
                <GraduationCap className="h-4 w-4 text-blue-600" />
                Học vấn ({educationEntries.length})
              </CardTitle>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  setEducationEntries([
                    ...educationEntries,
                    {
                      institution: 'Trường Đại học',
                      degree: 'BACHELOR',
                      major: 'Chuyên ngành đào tạo',
                      startYear: 2020,
                      endYear: 2024,
                      description: null,
                    },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {educationEntries.map((edu, idx) => (
                <div
                  key={idx}
                  className="space-y-2 rounded-lg border border-slate-200 p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-600">
                      Học vấn #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setEducationEntries(
                          educationEntries.filter((_, i) => i !== idx)
                        )
                      }
                      className="text-red-600 hover:underline"
                    >
                      Xóa
                    </button>
                  </div>
                  <Input
                    value={edu.institution}
                    onChange={(e) => {
                      const next = [...educationEntries];
                      next[idx] = { ...edu, institution: e.target.value };
                      setEducationEntries(next);
                    }}
                    placeholder="Trường đào tạo"
                  />
                  <Input
                    value={edu.major}
                    onChange={(e) => {
                      const next = [...educationEntries];
                      next[idx] = { ...edu, major: e.target.value };
                      setEducationEntries(next);
                    }}
                    placeholder="Chuyên ngành"
                  />
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Projects */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-sm">
                <FolderGit2 className="h-4 w-4 text-blue-600" />
                Dự án Tiêu biểu ({projectEntries.length})
              </CardTitle>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  setProjectEntries([
                    ...projectEntries,
                    {
                      name: 'Dự án mới',
                      role: 'Developer',
                      technologies: ['TypeScript'],
                      description: 'Mô tả kiến trúc và kết quả dự án.',
                      url: null,
                    },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {projectEntries.map((proj, idx) => (
                <div
                  key={idx}
                  className="space-y-2 rounded-lg border border-slate-200 p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-600">
                      Dự án #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setProjectEntries(
                          projectEntries.filter((_, i) => i !== idx)
                        )
                      }
                      className="text-red-600 hover:underline"
                    >
                      Xóa
                    </button>
                  </div>
                  <Input
                    value={proj.name}
                    onChange={(e) => {
                      const next = [...projectEntries];
                      next[idx] = { ...proj, name: e.target.value };
                      setProjectEntries(next);
                    }}
                    placeholder="Tên dự án"
                  />
                  <Input
                    value={proj.description}
                    onChange={(e) => {
                      const next = [...projectEntries];
                      next[idx] = { ...proj, description: e.target.value };
                      setProjectEntries(next);
                    }}
                    placeholder="Mô tả dự án"
                  />
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Certifications */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Award className="h-4 w-4 text-blue-600" />
                Chứng chỉ ({certificationEntries.length})
              </CardTitle>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  setCertificationEntries([
                    ...certificationEntries,
                    {
                      name: 'Chứng chỉ chuyên môn',
                      issuer: 'Tổ chức cấp',
                      issueYear: 2025,
                      credentialUrl: null,
                    },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {certificationEntries.map((cert, idx) => (
                <div
                  key={idx}
                  className="space-y-2 rounded-lg border border-slate-200 p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-600">
                      Chứng chỉ #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setCertificationEntries(
                          certificationEntries.filter((_, i) => i !== idx)
                        )
                      }
                      className="text-red-600 hover:underline"
                    >
                      Xóa
                    </button>
                  </div>
                  <Input
                    value={cert.name}
                    onChange={(e) => {
                      const next = [...certificationEntries];
                      next[idx] = { ...cert, name: e.target.value };
                      setCertificationEntries(next);
                    }}
                    placeholder="Tên chứng chỉ"
                  />
                  <Input
                    value={cert.issuer}
                    onChange={(e) => {
                      const next = [...certificationEntries];
                      next[idx] = { ...cert, issuer: e.target.value };
                      setCertificationEntries(next);
                    }}
                    placeholder="Đơn vị cấp"
                  />
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        <div className="flex justify-end">
          <Button type="submit" variant="primary" size="lg" disabled={saving}>
            <Save className="h-4 w-4" />
            {saving ? 'Đang lưu hồ sơ...' : 'Lưu Hồ sơ Nghề nghiệp Chính thức'}
          </Button>
        </div>
      </form>
    </div>
  );
}
