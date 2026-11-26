'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Award,
  Plus,
  Trash2,
  Save,
  CheckCircle2,
  Target,
  ArrowLeft,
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
import type { UserSkillEntry } from '@/modules/career/career-service';
import type { CanonicalSkillDefinition } from '@/modules/skills/skill-normalizer';

const PROFICIENCY_SCALE = [
  { level: 1, title: '1. Beginner', desc: 'Mới tìm hiểu khái niệm cơ bản' },
  { level: 2, title: '2. Basic', desc: 'Đã sử dụng qua bài tập / dự án nhỏ' },
  {
    level: 3,
    title: '3. Intermediate',
    desc: 'Làm việc độc lập trong dự án thực tế',
  },
  {
    level: 4,
    title: '4. Advanced',
    desc: 'Thành thạo sâu, tối ưu hóa và xử lý bài toán khó',
  },
  {
    level: 5,
    title: '5. Expert',
    desc: 'Thiết kế kiến trúc và dẫn dắt tiêu chuẩn kỹ thuật',
  },
];

export default function SkillAssessmentPage() {
  const [userSkills, setUserSkills] = useState<UserSkillEntry[]>([]);
  const [catalog, setCatalog] = useState<CanonicalSkillDefinition[]>([]);
  const [newSkillInput, setNewSkillInput] = useState('');
  const [newSkillLevel, setNewSkillLevel] = useState<number>(3);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const fetchSkills = useCallback(async () => {
    const res = await fetch('/api/career/skills');
    const json = await res.json();
    if (json.success) {
      setUserSkills(json.data.userSkills || []);
      setCatalog(json.data.canonicalCatalog || []);
    }
  }, []);

  useEffect(() => {
    fetchSkills();
  }, [fetchSkills]);

  async function persistSkills(nextList: UserSkillEntry[]) {
    setSaving(true);
    setSavedNotice(null);
    try {
      const res = await fetch('/api/career/skills', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          skills: nextList.map((s) => ({
            rawOrCanonicalName: s.canonicalName,
            proficiencyLevel: s.proficiencyLevel,
            yearsOfExperience: s.yearsOfExperience,
            source: s.source,
            evidenceText: s.evidenceText,
          })),
        }),
      });
      const json = await res.json();
      if (json.success) {
        setUserSkills(json.data);
        setSavedNotice(
          'Đã chuẩn hóa qua từ điển Canonical Skills và lưu mức độ thành thạo (1–5)!'
        );
      }
    } finally {
      setSaving(false);
    }
  }

  function handleAddSkill(e: React.FormEvent) {
    e.preventDefault();
    if (!newSkillInput.trim()) return;
    const next: UserSkillEntry[] = [
      ...userSkills,
      {
        skillId: `temp-${Date.now()}`,
        canonicalName: newSkillInput.trim(),
        slug: newSkillInput.trim().toLowerCase(),
        category: 'TECHNICAL',
        proficiencyLevel: newSkillLevel,
        yearsOfExperience: 1,
        source: 'ASSESSMENT',
        evidenceText: 'Tự đánh giá trên hệ thống Skill Assessment',
      },
    ];
    setNewSkillInput('');
    persistSkills(next);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Đánh giá & Chuẩn hóa Năng lực Kỹ năng (Thang 1–5)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Tự động ánh xạ các biến thể kỹ năng (VD: <code>ReactJS</code> →{' '}
            <code>React</code>, <code>Postgres</code> → <code>PostgreSQL</code>)
            để tính toán khoảng cách kỹ năng chính xác.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link href="/career/profile">
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-4 w-4" />
              Hồ sơ Nghề nghiệp
            </Button>
          </Link>
          <Link href="/skills/gap-analysis">
            <Button variant="primary" size="sm">
              <Target className="h-4 w-4" />
              Chạy Phân tích Skill Gap
            </Button>
          </Link>
        </div>
      </div>

      {/* 1-5 Proficiency Scale Reference Bar */}
      <div className="grid gap-3 sm:grid-cols-5">
        {PROFICIENCY_SCALE.map((p) => (
          <div
            key={p.level}
            className="rounded-xl border border-slate-200 bg-white p-3 text-xs"
          >
            <p className="font-bold text-blue-700">{p.title}</p>
            <p className="mt-1 text-[11px] text-slate-500">{p.desc}</p>
          </div>
        ))}
      </div>

      {savedNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Add Skill Form */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="h-4 w-4 text-blue-600" />
            Thêm Kỹ năng Mới (Hỗ trợ tự động nhận diện Skill Aliases)
          </CardTitle>
          <CardDescription>
            Bạn có thể chọn từ danh mục hoặc gõ tên bất kỳ (VD:{' '}
            <code>ReactJS</code>, <code>TS</code>, <code>Postgres</code>,{' '}
            <code>VAS</code>, <code>PowerBI</code>).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleAddSkill}
            className="flex flex-col gap-3 sm:flex-row"
          >
            <Input
              list="canonical-skills-datalist"
              value={newSkillInput}
              onChange={(e) => setNewSkillInput(e.target.value)}
              placeholder="Nhập tên kỹ năng (VD: Golang, Power BI, Kế toán VAS / IFRS)..."
              className="flex-1"
            />
            <datalist id="canonical-skills-datalist">
              {catalog.map((c) => (
                <option key={c.id} value={c.canonicalName} />
              ))}
            </datalist>

            <select
              aria-label="Chọn mức độ thành thạo 1-5"
              value={newSkillLevel}
              onChange={(e) => setNewSkillLevel(Number(e.target.value))}
              className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900"
            >
              {PROFICIENCY_SCALE.map((p) => (
                <option key={p.level} value={p.level}>
                  {p.title}
                </option>
              ))}
            </select>

            <Button type="submit" variant="primary" disabled={saving}>
              <Plus className="h-4 w-4" />
              Chuẩn hóa & Thêm
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Current User Skills Matrix */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Award className="h-5 w-5 text-blue-600" />
              Danh sách Kỹ năng Cá nhân Đã Xác nhận ({userSkills.length})
            </CardTitle>
          </div>
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={saving}
            onClick={() => persistSkills(userSkills)}
          >
            <Save className="h-3.5 w-3.5" />
            Lưu Thay đổi
          </Button>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {userSkills.map((sk, idx) => (
              <div
                key={sk.skillId}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">
                      {sk.canonicalName}
                    </span>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {sk.category}
                    </Badge>
                    <Badge variant="blue" className="font-mono text-[10px]">
                      {sk.source}
                    </Badge>
                  </div>
                  {sk.evidenceText && (
                    <p className="mt-1 text-xs text-slate-500">
                      {sk.evidenceText}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((lv) => (
                    <button
                      key={lv}
                      type="button"
                      onClick={() => {
                        const next = [...userSkills];
                        next[idx] = { ...sk, proficiencyLevel: lv };
                        setUserSkills(next);
                      }}
                      className={`h-8 w-8 rounded-lg border font-mono text-xs font-bold transition-colors ${
                        sk.proficiencyLevel === lv
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {lv}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => {
                      const next = userSkills.filter((_, i) => i !== idx);
                      persistSkills(next);
                    }}
                    title="Xóa kỹ năng"
                    className="ml-2 rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
