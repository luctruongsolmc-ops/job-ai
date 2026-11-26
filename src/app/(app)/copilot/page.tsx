'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Bot,
  Send,
  Sparkles,
  BarChart3,
  Briefcase,
  FileText,
  Target,
  MapPin,
  Banknote,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  UserCheck,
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
import type { CopilotChatResponse } from '@/modules/ai/copilot-service';

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  payload?: CopilotChatResponse;
}

const QUICK_PROMPTS = [
  {
    label: '📊 Báo cáo xu hướng thị trường & lương',
    prompt:
      'Hãy lập báo cáo xu hướng thị trường việc làm hiện tại, mức lương trung vị và top kỹ năng đang được tuyển dụng nhiều nhất.',
  },
  {
    label: '🎯 Tìm việc làm phù hợp với CV của tôi',
    prompt:
      'Hãy tìm và xếp hạng các công việc phù hợp nhất với hồ sơ và kỹ năng hiện tại của tôi.',
  },
  {
    label: '🧠 Phân tích điểm mạnh & khoảng cách kỹ năng CV',
    prompt:
      'Phân tích chi tiết CV và hồ sơ nghề nghiệp của tôi: điểm mạnh, kỹ năng còn thiếu so với thị trường và lộ trình nâng cấp.',
  },
  {
    label: '💻 Tìm việc Backend / Data tại Hà Nội & TP.HCM',
    prompt:
      'Tìm các vị trí Backend, Data hoặc Software Engineer đang tuyển kèm điểm Matching Score với hồ sơ của tôi.',
  },
];

export default function AICareerCopilotPage() {
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [inputMessage, setInputMessage] = useState('');
  const [customCvText, setCustomCvText] = useState('');
  const [showCvBox, setShowCvBox] = useState(false);
  const [loading, setLoading] = useState(false);

  async function sendQuestion(questionText: string) {
    const trimmed = questionText.trim();
    if (!trimmed || loading) return;

    const userTurn: ChatTurn = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    setMessages((prev) => [...prev, userTurn]);
    setInputMessage('');
    setLoading(true);

    try {
      const res = await fetch('/api/copilot/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          customCvText: customCvText.trim() || undefined,
          history: messages.slice(-6).map((m) => ({
            role: m.role,
            content: m.text,
          })),
        }),
      });
      const json = await res.json();
      if (json.success && json.data) {
        const data: CopilotChatResponse = json.data;
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: data.answerMarkdown,
            payload: data,
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            text:
              json.error?.message ||
              'Xin lỗi, hiện không thể xử lý câu hỏi. Vui lòng thử lại.',
          },
        ]);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text:
            err instanceof Error
              ? `Lỗi kết nối: ${err.message}`
              : 'Lỗi kết nối tới AI Career Copilot.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    sendQuestion(inputMessage);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              AI Career Copilot — Trợ lý Tình báo Thị trường &amp; Phân tích Sự
              nghiệp
            </h1>
            <Badge variant="emerald">
              <ShieldCheck className="h-3.5 w-3.5" />
              Zero-Hallucination RAG (545+ Live Jobs)
            </Badge>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Trả lời trực tiếp dựa trên dữ liệu thị trường thực tế, tìm kiếm và
            chấm điểm việc làm phù hợp (0–100), đồng thời phân tích sâu CV của
            bạn.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={showCvBox ? 'secondary' : 'outline'}
            size="sm"
            onClick={() => setShowCvBox((v) => !v)}
          >
            <FileText className="h-4 w-4 text-blue-600" />
            {showCvBox
              ? 'Ẩn khung dán CV trực tiếp'
              : 'Dán thêm văn bản CV để Copilot phân tích'}
          </Button>
          <Link href="/career/resume">
            <Button variant="outline" size="sm">
              Quản lý File CV PDF/DOCX
            </Button>
          </Link>
        </div>
      </div>

      {/* Optional Inline Custom CV Paste Drawer */}
      {showCvBox && (
        <Card className="border-blue-200 bg-blue-50/40">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">
              Dán nội dung CV cần AI Career Copilot phân tích tức thì (Hoặc để
              trống để dùng Hồ sơ Nghề nghiệp đã lưu của bạn)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <textarea
              rows={4}
              value={customCvText}
              onChange={(e) => setCustomCvText(e.target.value)}
              placeholder="Dán nội dung CV của bạn vào đây (Họ tên, số năm kinh nghiệm, kỹ năng, học vấn, dự án...) rồi bấm hỏi AI Copilot..."
              className="w-full rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            <div className="flex justify-end">
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() =>
                  sendQuestion(
                    'Hãy phân tích toàn diện CV tôi vừa dán, chỉ ra điểm mạnh, kỹ năng còn thiếu và gợi ý các việc làm phù hợp nhất.'
                  )
                }
              >
                <Sparkles className="h-3.5 w-3.5" />
                Phân tích CV vừa dán &amp; Tìm việc phù hợp
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Quick Action Prompts */}
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q.label}
            type="button"
            disabled={loading}
            onClick={() => sendQuestion(q.prompt)}
            className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left text-xs font-semibold text-slate-800 shadow-2xs transition-all hover:border-blue-600 hover:bg-blue-50/40"
          >
            <span>{q.label}</span>
          </button>
        ))}
      </div>

      {/* Chat Conversation Stream */}
      <Card className="border-slate-200/90">
        <CardContent className="space-y-6 p-5">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <img
                src="/brand-logo.jpg"
                alt="JOBINTEL AI Logo"
                className="h-16 w-16 rounded-2xl border border-slate-200 bg-white object-contain p-1 shadow-md"
              />
              <h3 className="mt-4 text-base font-bold text-slate-900">
                Xin chào! Tôi là AI Career Copilot của JOBINTEL AI
              </h3>
              <p className="mt-1.5 max-w-xl text-xs text-slate-600 leading-relaxed">
                Bạn có thể hỏi tôi bất kỳ câu hỏi nào về{' '}
                <strong>Báo cáo xu hướng việc làm &amp; mức lương</strong>,{' '}
                <strong>Tìm kiếm việc làm khớp với hồ sơ</strong>, hoặc{' '}
                <strong>Phân tích CV &amp; Khoảng cách kỹ năng (Skill Gap)</strong>.
                Mọi câu trả lời đều trích xuất số liệu thật từ cơ sở dữ liệu.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {messages.map((turn) => (
                <div
                  key={turn.id}
                  className={`flex flex-col gap-3 ${
                    turn.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  {turn.role === 'user' ? (
                    <div className="max-w-2xl rounded-2xl bg-slate-900 px-4 py-3 text-xs font-medium text-white shadow-xs">
                      {turn.text}
                    </div>
                  ) : (
                    <div className="w-full space-y-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                        <div className="flex items-center gap-2">
                          <img
                            src="/brand-logo.jpg"
                            alt="Copilot Logo"
                            className="h-7 w-7 rounded-lg border border-slate-200 bg-white object-contain p-0.5"
                          />
                          <span className="text-xs font-bold text-slate-900">
                            JOBINTEL AI Career Copilot
                          </span>
                          {turn.payload && (
                            <Badge variant="blue" className="font-mono text-[10px]">
                              {turn.payload.intent}
                            </Badge>
                          )}
                        </div>
                        {turn.payload && (
                          <span className="text-[11px] text-slate-500">
                            {turn.payload.dataProvenanceNote}
                          </span>
                        )}
                      </div>

                      {/* Main Markdown Answer */}
                      <div className="whitespace-pre-line text-xs text-slate-800 leading-relaxed">
                        {turn.text}
                      </div>

                      {/* Structured Interactive Cards: Market Snapshot, CV Analysis & Top Matched Jobs */}
                      {turn.payload && (
                        <div className="space-y-4 pt-2">
                          {/* 1. CV Analysis & Skill Gap Card */}
                          {turn.payload.cvAnalysis && (
                            <div className="rounded-xl border border-slate-200 bg-white p-4">
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                                <span className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                                  <UserCheck className="h-4 w-4 text-blue-600" />
                                  Tóm tắt Phân tích CV:{' '}
                                  {turn.payload.cvAnalysis.candidateName} (
                                  {turn.payload.cvAnalysis.seniority} •{' '}
                                  {turn.payload.cvAnalysis.experienceYears} năm
                                  KN)
                                </span>
                                <Link
                                  href="/career/profile"
                                  className="text-xs font-semibold text-blue-600 hover:underline"
                                >
                                  Chỉnh sửa Hồ sơ →
                                </Link>
                              </div>

                              <div className="mt-3 grid gap-3 md:grid-cols-2 text-xs">
                                <div>
                                  <p className="mb-1.5 font-semibold text-emerald-800">
                                    Kỹ năng Điểm mạnh trong CV:
                                  </p>
                                  <div className="flex flex-wrap gap-1.5">
                                    {turn.payload.cvAnalysis.topStrengths.map(
                                      (sk) => (
                                        <Badge key={sk.name} variant="emerald">
                                          {sk.name} (Lv.{sk.level}/5)
                                        </Badge>
                                      )
                                    )}
                                  </div>
                                </div>

                                <div>
                                  <p className="mb-1.5 font-semibold text-amber-800">
                                    Kỹ năng Thị trường Đang Cần Nhưng CV Còn
                                    Thiếu:
                                  </p>
                                  <div className="flex flex-wrap gap-1.5">
                                    {turn.payload.cvAnalysis.marketDemandGaps.map(
                                      (gap) => (
                                        <Badge
                                          key={gap.skillName}
                                          variant="amber"
                                        >
                                          {gap.skillName} ({gap.marketJobCount}{' '}
                                          tin • {gap.marketSharePercent}%)
                                        </Badge>
                                      )
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* 2. Top Recommended Jobs Ranked by Matching Score */}
                          {turn.payload.recommendedJobs.length > 0 && (
                            <div className="space-y-2.5">
                              <div className="flex items-center justify-between">
                                <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                                  <Briefcase className="h-4 w-4 text-blue-600" />
                                  Top Việc làm Phù hợp Nhất (Đã chấm điểm
                                  Matching Score 0–100):
                                </p>
                                <Link
                                  href="/jobs"
                                  className="text-xs font-semibold text-blue-600 hover:underline"
                                >
                                  Xem toàn bộ {turn.payload.marketSnapshot?.totalActiveJobs} việc làm →
                                </Link>
                              </div>

                              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                                {turn.payload.recommendedJobs.map((job) => (
                                  <div
                                    key={job.id}
                                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 text-xs shadow-2xs"
                                  >
                                    <div className="space-y-1.5">
                                      <div className="flex items-center justify-between">
                                        <Badge variant="emerald" className="font-mono">
                                          Match: {job.matchScore}/100
                                        </Badge>
                                        <span className="text-[11px] text-slate-500">
                                          {job.sourceName}
                                        </span>
                                      </div>

                                      <Link
                                        href={`/jobs/${job.id}`}
                                        className="line-clamp-2 font-bold text-slate-900 hover:text-blue-600"
                                      >
                                        {job.title}
                                      </Link>
                                      <p className="font-medium text-slate-600">
                                        {job.companyName}
                                      </p>
                                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                                        <span className="flex items-center gap-1">
                                          <MapPin className="h-3 w-3 text-blue-600" />
                                          {job.provinceName}
                                        </span>
                                        <span className="tabular-metric flex items-center gap-1 font-semibold text-emerald-700">
                                          <Banknote className="h-3 w-3" />
                                          {job.salaryDisplay}
                                        </span>
                                      </div>
                                    </div>

                                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                                      <Link
                                        href={`/skills/gap-analysis?jobId=${job.id}`}
                                        className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline"
                                      >
                                        <Target className="h-3.5 w-3.5" />
                                        Skill Gap
                                      </Link>
                                      <Link
                                        href={`/jobs/${job.id}`}
                                        className="font-semibold text-slate-700 hover:text-blue-600"
                                      >
                                        Chi tiết JD →
                                      </Link>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Follow-up Question Chips */}
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <span className="text-[11px] font-semibold text-slate-500">
                              Câu hỏi tiếp theo:
                            </span>
                            {turn.payload.followUpSuggestions.map((sug) => (
                              <button
                                key={sug}
                                type="button"
                                onClick={() => sendQuestion(sug)}
                                className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-600 hover:text-blue-600"
                              >
                                {sug}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Input Box */}
          <form
            onSubmit={handleFormSubmit}
            className="flex flex-col gap-2.5 border-t border-slate-200 pt-4 sm:flex-row"
          >
            <Input
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              placeholder="Hỏi AI Copilot: 'Xu hướng việc làm & lương hiện nay?', 'Tìm việc Backend tại Hà Nội', 'Phân tích CV của tôi'..."
              disabled={loading}
              className="flex-1"
            />
            <Button type="submit" variant="primary" disabled={loading}>
              <Send className="h-4 w-4" />
              {loading ? 'Đang phân tích...' : 'Gửi câu hỏi'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
