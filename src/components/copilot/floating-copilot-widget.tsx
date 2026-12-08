'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import {
  Bot,
  X,
  Send,
  GripHorizontal,
  FileText,
  Sparkles,
  MapPin,
  Banknote,
  Target,
  UserCheck,
  Maximize2,
  Minimize2,
  Trash2,
  BarChart3,
  Search,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import type { CopilotChatResponse } from '@/modules/ai/copilot-service';

interface WidgetMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  payload?: CopilotChatResponse;
}

/**
 * Lightweight, XSS-safe Markdown renderer for Gemini-style chat responses
 * (headings, bold, italic, inline code, bullet & numbered lists).
 */
function renderInlineMarkdown(line: string): React.ReactNode[] {
  const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-200/80 px-1 py-0.5 font-mono text-[11px] text-slate-900"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic text-slate-700">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedCopilotMarkdown({ text }: { text: string }) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  return (
    <div className="space-y-1.5 text-xs leading-relaxed text-slate-800">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;

        const headingMatch = line.match(/^#{1,3}\s+(.+)$/);
        if (headingMatch?.[1]) {
          return (
            <h4
              key={idx}
              className="pt-1 text-[13px] font-bold tracking-tight text-slate-900"
            >
              {renderInlineMarkdown(headingMatch[1])}
            </h4>
          );
        }

        const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
        if (bulletMatch?.[1]) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
              <span className="flex-1">
                {renderInlineMarkdown(bulletMatch[1])}
              </span>
            </div>
          );
        }

        const numberedMatch = line.match(/^(\d+)\.\s+(.+)$/);
        if (numberedMatch?.[1] && numberedMatch[2]) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="min-w-[16px] font-bold text-blue-700">
                {numberedMatch[1]}.
              </span>
              <span className="flex-1">
                {renderInlineMarkdown(numberedMatch[2])}
              </span>
            </div>
          );
        }

        return <p key={idx}>{renderInlineMarkdown(line)}</p>;
      })}
    </div>
  );
}

const QUICK_STARTERS = [
  {
    icon: BarChart3,
    label: 'Báo cáo xu hướng việc làm & mức lương',
    prompt:
      'Hãy lập báo cáo xu hướng thị trường việc làm hiện tại, mức lương trung vị theo cấp bậc và top kỹ năng đang được săn đón nhất.',
  },
  {
    icon: Target,
    label: 'Tìm việc làm phù hợp nhất với CV của tôi',
    prompt:
      'Hãy tìm và chấm điểm các công việc phù hợp nhất với hồ sơ và kỹ năng hiện tại của tôi.',
  },
  {
    icon: Sparkles,
    label: 'Phân tích điểm mạnh, điểm yếu & kỹ năng thiếu trong CV',
    prompt:
      'Phân tích chi tiết CV của tôi: những kỹ năng mạnh, những kỹ năng thị trường đang cần nhưng tôi còn thiếu và gợi ý việc làm.',
  },
  {
    icon: Banknote,
    label: 'Phân tích mức lương theo cấp bậc Junior / Middle / Senior',
    prompt:
      'Phân tích mức lương trung vị (P25, P50, P75) theo từng cấp bậc kinh nghiệm trên thị trường hiện nay.',
  },
];

export function FloatingCopilotWidget() {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [showCvInput, setShowCvInput] = useState(false);
  const [customCvText, setCustomCvText] = useState('');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<WidgetMessage[]>([]);

  // Free Draggable Position State (Default: 2/3 height on the left edge of the screen)
  const [position, setPosition] = useState<{ x: number; y: number }>({
    x: 16,
    y: 480,
  });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{
    pointerX: number;
    pointerY: number;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    // Initialize compact launcher neatly at 2/3 height on the left edge of the viewport
    if (typeof window !== 'undefined') {
      const targetY = Math.round(window.innerHeight * (2 / 3)) - 22;
      setPosition({
        x: 16,
        y: Math.min(Math.max(72, targetY), window.innerHeight - 60),
      });
    }
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  function handlePointerDown(e: React.PointerEvent<HTMLElement>) {
    // Only drag on primary mouse button or touch
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      startX: position.x,
      startY: position.y,
      moved: false,
    };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLElement>) {
    if (!dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.pointerX;
    const dy = e.clientY - dragStartRef.current.pointerY;

    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      dragStartRef.current.moved = true;
    }

    const maxW = typeof window !== 'undefined' ? window.innerWidth - 80 : 1200;
    const maxH = typeof window !== 'undefined' ? window.innerHeight - 60 : 800;

    const nextX = Math.min(maxW, Math.max(8, dragStartRef.current.startX + dx));
    const nextY = Math.min(maxH, Math.max(8, dragStartRef.current.startY + dy));

    setPosition({ x: nextX, y: nextY });
  }

  function handlePointerUp(
    e: React.PointerEvent<HTMLElement>,
    toggleOnClick: boolean = false
  ) {
    if (!dragStartRef.current) return;
    const wasMoved = dragStartRef.current.moved;
    dragStartRef.current = null;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture already released
    }

    if (toggleOnClick && !wasMoved) {
      setOpen((prev) => !prev);
    }
  }

  async function askCopilot(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text: trimmed },
    ]);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/copilot/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          customCvText: customCvText.trim() || undefined,
          history: messages.slice(-10).map((m) => ({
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
              'Không thể xử lý câu hỏi lúc này. Vui lòng thử lại.',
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

  // Compute panel coordinates so the opened dialog always stays inside viewport bounds
  const panelWidth = expanded ? 680 : 450;
  const panelHeight = expanded ? 650 : 560;
  const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const viewportH = typeof window !== 'undefined' ? window.innerHeight : 800;
  const safeLeft = Math.min(
    Math.max(12, position.x),
    Math.max(12, viewportW - panelWidth - 16)
  );
  const safeTop = Math.min(
    Math.max(12, position.y - panelHeight + 52),
    Math.max(12, viewportH - panelHeight - 16)
  );

  return (
    <>
      {!open ? (
        /* Compact Icon-Only Draggable Gemini AI Launcher (Default: 2/3 Left Edge) */
        <button
          type="button"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(e) => handlePointerUp(e, true)}
          style={{
            left: `${position.x}px`,
            top: `${position.y}px`,
            touchAction: 'none',
          }}
          aria-label="Mở Trợ lý AI"
          title="Trợ lý AI — Bấm để trò chuyện hoặc kéo để di chuyển"
          className={`group fixed z-50 flex h-11 w-11 select-none items-center justify-center rounded-full bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 text-white shadow-lg shadow-blue-600/30 ring-2 ring-white/90 transition-transform duration-150 hover:scale-105 hover:shadow-xl hover:shadow-blue-600/40 ${
            isDragging ? 'cursor-grabbing scale-110 opacity-90' : 'cursor-pointer'
          }`}
        >
          <Sparkles className="h-5 w-5 transition-transform duration-200 group-hover:rotate-12" />
          <span
            aria-hidden="true"
            className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-400"
          />
        </button>
      ) : (
        /* Draggable & Resizable Intelligent Chat Window */
        <div
          style={{
            left: `${safeLeft}px`,
            top: `${safeTop}px`,
            width: `${Math.min(panelWidth, viewportW - 24)}px`,
            height: `${Math.min(panelHeight, viewportH - 24)}px`,
          }}
          className="fixed z-50 flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-2xl"
        >
          {/* Draggable Top Header Bar */}
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={(e) => handlePointerUp(e, false)}
            style={{ touchAction: 'none' }}
            className={`flex select-none items-center justify-between bg-slate-900 px-4 py-3 text-white ${
              isDragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <GripHorizontal className="h-4 w-4 text-slate-400" />
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 via-indigo-500 to-violet-600 text-white shadow-xs">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-bold">Trợ lý AI</p>
                  <span className="rounded bg-blue-500/20 px-1.5 py-0.5 font-mono text-[10px] text-blue-300">
                    Gemini AI
                  </span>
                </div>
                <p className="text-[10px] text-slate-300">
                  Hỏi đáp thông minh • Thị trường • Tìm việc • CV • Phỏng vấn
                </p>
              </div>
            </div>

            <div
              className="flex items-center gap-1"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setShowCvInput((v) => !v)}
                title="Dán nội dung CV để Copilot phân tích trực tiếp"
                className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                  showCvInput
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <span className="flex items-center gap-1">
                  <FileText className="h-3 w-3" />
                  Dán CV
                </span>
              </button>

              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMessages([])}
                  title="Xóa lịch sử trò chuyện"
                  className="rounded-md p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                title={expanded ? 'Thu nhỏ khung chat' : 'Mở rộng khung chat'}
                className="rounded-md p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                {expanded ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setOpen(false)}
                title="Đóng khung chat"
                className="rounded-md p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Optional Inline CV Paste Drawer */}
          {showCvInput && (
            <div className="border-b border-blue-200 bg-blue-50/70 p-3 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800">
                  Dán văn bản CV của bạn (Hoặc để trống để dùng Hồ sơ đã lưu):
                </span>
                <button
                  type="button"
                  onClick={() => setShowCvInput(false)}
                  className="text-slate-500 hover:text-slate-800"
                >
                  Ẩn
                </button>
              </div>
              <textarea
                rows={3}
                value={customCvText}
                onChange={(e) => setCustomCvText(e.target.value)}
                placeholder="Dán nội dung CV (Họ tên, số năm kinh nghiệm, kỹ năng, học vấn, dự án...) vào đây..."
                className="w-full rounded-lg border border-slate-200 bg-white p-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setShowCvInput(false);
                    askCopilot(
                      'Hãy phân tích toàn diện CV tôi vừa dán: đánh giá điểm mạnh, chỉ ra kỹ năng còn thiếu so với thị trường và tìm các việc làm phù hợp nhất.'
                    );
                  }}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Phân tích CV này &amp; Gợi ý Việc làm
                </Button>
              </div>
            </div>
          )}

          {/* Chat Conversation Stream */}
          <div className="flex-1 space-y-3.5 overflow-y-auto p-3.5 text-xs">
            {messages.length === 0 && (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-blue-600" />
                  <p className="font-bold text-slate-900">
                    Trợ lý AI Phân tích Thị trường, Tìm việc &amp; Đánh giá CV
                  </p>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Tôi tự động bóc tách câu hỏi của bạn (Vị trí, Kỹ năng, Tỉnh/Thành,
                  Ngành nghề, Mức lương) để truy vấn trực tiếp trên kho dữ liệu
                  thực tế và đối chiếu với Hồ sơ CV của bạn.
                </p>
                <div className="flex flex-col gap-1.5">
                  {QUICK_STARTERS.map((q) => {
                    const StarterIcon = q.icon;
                    return (
                      <button
                        key={q.label}
                        type="button"
                        onClick={() => askCopilot(q.prompt)}
                        className="flex items-center gap-2.5 rounded-xl border border-slate-200/90 bg-white px-3 py-2.5 text-left font-medium text-slate-800 shadow-2xs transition-all hover:border-blue-600 hover:bg-blue-50/40 hover:text-blue-700"
                      >
                        <StarterIcon
                          aria-hidden="true"
                          className="h-4 w-4 shrink-0 text-blue-600"
                        />
                        <span>{q.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col gap-1.5 ${
                  m.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                {m.role === 'user' ? (
                  <div className="max-w-[85%] rounded-2xl bg-slate-900 px-3.5 py-2.5 text-white shadow-xs">
                    {m.text}
                  </div>
                ) : (
                  <div className="w-full space-y-3 rounded-2xl border border-slate-200 bg-slate-50/90 p-3.5 text-slate-800">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 pb-2">
                      <div className="flex items-center gap-2">
                        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 text-white">
                          <Sparkles className="h-3.5 w-3.5" />
                        </div>
                        <span className="text-[11px] font-bold text-slate-900">
                          JOBINTEL AI
                        </span>
                      </div>
                      {m.payload?.aiEngine === 'GEMINI_LIVE' && (
                        <span className="rounded-full bg-blue-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-blue-700">
                          Gemini Live
                        </span>
                      )}
                    </div>
                    {/* Deep Question Analysis Trace Header (for market/job/CV queries) */}
                    {m.payload?.questionAnalysis &&
                      m.payload.intent !== 'GENERAL_CAREER_COACHING' && (
                        <div className="flex items-start gap-1.5 rounded-xl border border-blue-200/80 bg-blue-50/70 px-2.5 py-1.5 text-[11px] text-blue-950">
                          <Search
                            aria-hidden="true"
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600"
                          />
                          <div>
                            <span className="font-bold text-blue-700">
                              Phân tích câu hỏi:{' '}
                            </span>
                            <span>
                              {m.payload.questionAnalysis.understoodSummaryVi}
                            </span>
                          </div>
                        </div>
                      )}

                    {/* Main Structured Answer (Clean Markdown) */}
                    <FormattedCopilotMarkdown text={m.text} />

                    {/* CV Strengths & Market Skill Gaps Card */}
                    {m.payload?.cvAnalysis &&
                      (m.payload.intent === 'CV_ANALYSIS' ||
                        m.payload.intent === 'SKILL_GAP_ROADMAP') && (
                        <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
                          <div className="flex items-center justify-between">
                            <span className="flex items-center gap-1 font-bold text-slate-900">
                              <UserCheck className="h-3.5 w-3.5 text-blue-600" />
                              Hồ sơ: {m.payload.cvAnalysis.candidateName} (
                              {m.payload.cvAnalysis.seniority} •{' '}
                              {m.payload.cvAnalysis.experienceYears} năm KN)
                            </span>
                            <Link
                              href="/career/profile"
                              className="text-[11px] font-semibold text-blue-600 hover:underline"
                            >
                              Mở Hồ sơ →
                            </Link>
                          </div>

                          <div className="flex flex-wrap gap-1">
                            {m.payload.cvAnalysis.topStrengths.map((sk) => (
                              <Badge key={sk.name} variant="emerald">
                                ✓ {sk.name} (Lv.{sk.level}/5)
                              </Badge>
                            ))}
                          </div>

                          {m.payload.cvAnalysis.marketDemandGaps.length > 0 && (
                            <div className="border-t border-slate-100 pt-2">
                              <p className="mb-1 text-[11px] font-semibold text-amber-800">
                                Kỹ năng thị trường cần nhiều nhưng CV còn thiếu:
                              </p>
                              <div className="flex flex-wrap gap-1">
                                {m.payload.cvAnalysis.marketDemandGaps.map(
                                  (g) => (
                                    <Badge key={g.skillName} variant="amber">
                                      + {g.skillName} ({g.marketJobCount} tin)
                                    </Badge>
                                  )
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                    {/* Top Ranked Jobs with Matching Score */}
                    {m.payload && m.payload.recommendedJobs.length > 0 && (
                      <div className="space-y-2 border-t border-slate-200 pt-2.5">
                        <div className="flex items-center justify-between">
                          <p className="font-bold text-slate-900">
                            Top Việc làm Phù hợp Nhất (Matching 0–100):
                          </p>
                          <Link
                            href="/jobs"
                            className="text-[11px] font-semibold text-blue-600 hover:underline"
                          >
                            Xem tất cả →
                          </Link>
                        </div>

                        <div className="space-y-2">
                          {m.payload.recommendedJobs.slice(0, 4).map((j) => (
                            <div
                              key={j.id}
                              className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-2xs"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <Link
                                  href={`/jobs/${j.id}`}
                                  className="font-bold text-slate-900 hover:text-blue-600"
                                >
                                  {j.title}
                                </Link>
                                <Badge
                                  variant="emerald"
                                  className="shrink-0 font-mono text-[10px]"
                                >
                                  Match {j.matchScore}/100
                                </Badge>
                              </div>
                              <p className="mt-0.5 text-[11px] font-medium text-slate-600">
                                {j.companyName} • {j.sourceName}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                                <span className="flex items-center gap-1">
                                  <MapPin className="h-3 w-3 text-blue-600" />
                                  {j.provinceName} ({j.workMode})
                                </span>
                                <span className="tabular-metric flex items-center gap-1 font-semibold text-emerald-700">
                                  <Banknote className="h-3 w-3" />
                                  {j.salaryDisplay}
                                </span>
                              </div>
                              <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-1.5 text-[11px]">
                                <Link
                                  href={`/skills/gap-analysis?jobId=${j.id}`}
                                  className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline"
                                >
                                  <Target className="h-3 w-3" />
                                  Phân tích Skill Gap
                                </Link>
                                <Link
                                  href={`/jobs/${j.id}`}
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

                    {/* Follow-up Question Suggestions */}
                    {m.payload &&
                      m.payload.followUpSuggestions.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 border-t border-slate-200 pt-2">
                          {m.payload.followUpSuggestions.map((sug) => (
                            <button
                              key={sug}
                              type="button"
                              onClick={() => askCopilot(sug)}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-left text-[11px] font-medium text-slate-700 hover:border-blue-600 hover:text-blue-600"
                            >
                              → {sug}
                            </button>
                          ))}
                        </div>
                      )}
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                Đang bóc tách câu hỏi, truy vấn cơ sở dữ liệu thị trường và đối
                chiếu hồ sơ CV của bạn...
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Bottom Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              askCopilot(input);
            }}
            className="flex items-center gap-2 border-t border-slate-200 bg-white p-3"
          >
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Hỏi xu hướng, lương, tìm việc theo kỹ năng/địa điểm, hoặc phân tích CV..."
              disabled={loading}
              className="h-9 text-xs"
            />
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={loading}
            >
              <Send className="h-3.5 w-3.5" />
            </Button>
          </form>
        </div>
      )}
    </>
  );
}
