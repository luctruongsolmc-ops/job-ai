'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Map,
  Target,
  CheckCircle2,
  Clock,
  ArrowRight,
  Plus,
  Trash2,
  ExternalLink,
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
import type { ExplainableJobMatchReport } from '@/modules/matching/matching-engine';

interface EditableRoadmapItem {
  id: string;
  skillName: string;
  learningObjective: string;
  targetProficiency: number;
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  timelineWeeks: number;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';
  resourceUrl: string;
}

const DEFAULT_ROADMAP_ITEMS: EditableRoadmapItem[] = [
  {
    id: 'rm-1',
    skillName: 'Docker & Containerization',
    learningObjective:
      'Đóng gói ứng dụng Full-stack & Backend với multi-stage Dockerfile và Docker Compose.',
    targetProficiency: 4,
    priority: 'CRITICAL',
    timelineWeeks: 3,
    status: 'IN_PROGRESS',
    resourceUrl: 'https://docs.docker.com/get-started/',
  },
  {
    id: 'rm-2',
    skillName: 'System Design & Distributed Architecture',
    learningObjective:
      'Thiết kế hệ thống chịu tải cao, Caching, Message Queue, Database Indexing & Partitioning.',
    targetProficiency: 4,
    priority: 'HIGH',
    timelineWeeks: 4,
    status: 'PENDING',
    resourceUrl: 'https://postgresql.org/docs/current/',
  },
];

export default function CareerRoadmapPage() {
  const [targetRoleTitle, setTargetRoleTitle] = useState(
    'Senior Full-stack & Data Intelligence Engineer'
  );
  const [items, setItems] = useState<EditableRoadmapItem[]>(
    DEFAULT_ROADMAP_ITEMS
  );
  const [newSkill, setNewSkill] = useState('');
  const [newObjective, setNewObjective] = useState('');
  const [newWeeks, setNewWeeks] = useState(2);

  useEffect(() => {
    async function loadFromLatestMatch() {
      try {
        const res = await fetch('/api/matching/history');
        const json = await res.json();
        if (json.success && Array.isArray(json.data) && json.data.length > 0) {
          const latest = json.data[0] as ExplainableJobMatchReport;
          setTargetRoleTitle(`${latest.job_title} (${latest.company_name})`);

          if (
            latest.missing_skills.length > 0 ||
            latest.proficiency_gaps.length > 0
          ) {
            const generated: EditableRoadmapItem[] = [
              ...latest.missing_skills.map((ms, idx) => ({
                id: `ms-${idx}`,
                skillName: ms.canonicalName,
                learningObjective: `Bổ sung kỹ năng còn thiếu trong JD để đạt mức độ thành thạo Lv.${ms.requiredProficiency}/5.`,
                targetProficiency: ms.requiredProficiency,
                priority: ms.priority,
                timelineWeeks: 3,
                status: 'PENDING' as const,
                resourceUrl: 'https://roadmap.sh',
              })),
              ...latest.proficiency_gaps.map((pg, idx) => ({
                id: `pg-${idx}`,
                skillName: pg.canonicalName,
                learningObjective: `Nâng cấp trình độ từ Lv.${pg.userProficiency}/5 lên Lv.${pg.requiredProficiency}/5 thông qua dự án thực tế.`,
                targetProficiency: pg.requiredProficiency,
                priority: 'HIGH' as const,
                timelineWeeks: 2,
                status: 'IN_PROGRESS' as const,
                resourceUrl: 'https://roadmap.sh',
              })),
            ];
            if (generated.length > 0) {
              setItems(generated);
            }
          }
        }
      } catch {
        // Keep default roadmap items
      }
    }
    loadFromLatestMatch();
  }, []);

  function handleAddMilestone(e: React.FormEvent) {
    e.preventDefault();
    if (!newSkill.trim() || !newObjective.trim()) return;
    setItems([
      ...items,
      {
        id: `custom-${Date.now()}`,
        skillName: newSkill.trim(),
        learningObjective: newObjective.trim(),
        targetProficiency: 4,
        priority: 'HIGH',
        timelineWeeks: newWeeks,
        status: 'PENDING',
        resourceUrl: 'https://roadmap.sh',
      },
    ]);
    setNewSkill('');
    setNewObjective('');
  }

  const completedCount = items.filter((i) => i.status === 'COMPLETED').length;
  const totalWeeks = items.reduce((acc, i) => acc + i.timelineWeeks, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Lộ trình Phát triển Nghề nghiệp (Career Roadmap)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Được khởi tạo tự động từ khoảng cách kỹ năng (Skill Gap) của bạn.
            Bạn có toàn quyền chỉnh sửa mục tiêu, thời gian và theo dõi tiến độ.
          </p>
        </div>

        <Link href="/skills/gap-analysis">
          <Button variant="primary" size="sm">
            <Target className="h-4 w-4" />
            Đối chiếu với Vị trí Khác
          </Button>
        </Link>
      </div>

      {/* Roadmap Summary Banner */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Vị trí Công việc Mục tiêu</CardDescription>
            <CardTitle className="text-base font-bold text-slate-900">
              {targetRoleTitle}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Tổng Thời lượng Dự kiến</CardDescription>
            <CardTitle className="tabular-metric text-2xl font-bold text-blue-700">
              {totalWeeks} tuần
            </CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Tiến độ Hoàn thành</CardDescription>
            <CardTitle className="tabular-metric text-2xl font-bold text-emerald-700">
              {completedCount} / {items.length} mục tiêu
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Add Custom Milestone Form */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="h-4 w-4 text-blue-600" />
            Thêm Mục tiêu Học tập Cá nhân
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleAddMilestone}
            className="grid gap-3 sm:grid-cols-12"
          >
            <div className="sm:col-span-3">
              <Input
                value={newSkill}
                onChange={(e) => setNewSkill(e.target.value)}
                placeholder="Kỹ năng cần bổ sung..."
              />
            </div>
            <div className="sm:col-span-5">
              <Input
                value={newObjective}
                onChange={(e) => setNewObjective(e.target.value)}
                placeholder="Mục tiêu đầu ra cụ thể..."
              />
            </div>
            <div className="sm:col-span-2">
              <Input
                type="number"
                min={1}
                max={24}
                value={newWeeks}
                onChange={(e) => setNewWeeks(Number(e.target.value))}
                placeholder="Số tuần"
              />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" variant="primary" className="w-full">
                Thêm mục tiêu
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Milestones List */}
      <div className="space-y-4">
        {items.map((item, idx) => (
          <Card key={item.id} className="premium-card-lift">
            <CardContent className="flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-center">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-900 font-mono text-xs font-bold text-white">
                    {idx + 1}
                  </span>
                  <span className="text-base font-bold text-slate-900">
                    {item.skillName}
                  </span>
                  <Badge
                    variant={
                      item.priority === 'CRITICAL'
                        ? 'red'
                        : item.priority === 'HIGH'
                        ? 'amber'
                        : 'blue'
                    }
                  >
                    Ưu tiên: {item.priority}
                  </Badge>
                  <Badge variant="outline" className="font-mono">
                    Mục tiêu Lv.{item.targetProficiency}/5
                  </Badge>
                  <span className="flex items-center gap-1 text-xs text-slate-500">
                    <Clock className="h-3.5 w-3.5 text-blue-600" />
                    {item.timelineWeeks} tuần
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {item.learningObjective}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Trạng thái mục tiêu"
                  value={item.status}
                  onChange={(e) => {
                    const next = [...items];
                    next[idx] = {
                      ...item,
                      status: e.target.value as EditableRoadmapItem['status'],
                    };
                    setItems(next);
                  }}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800"
                >
                  <option value="PENDING">PENDING (Chưa bắt đầu)</option>
                  <option value="IN_PROGRESS">IN_PROGRESS (Đang học)</option>
                  <option value="COMPLETED">COMPLETED (Đã hoàn thành)</option>
                </select>

                <a
                  href={item.resourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-blue-600 hover:bg-slate-50"
                >
                  Tài liệu
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setItems(items.filter((_, i) => i !== idx))
                  }
                  className="text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
