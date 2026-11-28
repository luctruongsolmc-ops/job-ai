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

  // Free Draggable Position State (Default: Bottom-Left corner as requested)
  const [position, setPosition] = useState<{ x: number; y: number }>({
    x: 20,
    y: 520,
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
    // Initialize default position at bottom-left of viewport on client mount
    if (typeof window !== 'undefined') {
      setPosition({
        x: 20,
        y: Math.max(80, window.innerHeight - 76),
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
        /* Draggable Floating Button at Left Corner (Can be dragged anywhere on screen) */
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
          title="Kéo để di chuyển nút Chat tới bất kỳ vị trí nào, hoặc bấm để mở AI Career Copilot"
          className={`fixed z-50 flex select-none items-center gap-2.5 rounded-full bg-slate-900 px-4 py-3 text-xs font-bold text-white shadow-2xl ring-2 ring-blue-500/60 transition-all hover:bg-slate-800 ${
            isDragging ? 'cursor-grabbing opacity-90 scale-105' : 'cursor-grab'
          }`}
        >
          <GripHorizontal className="h-4 w-4 text-slate-400" />
          <img
            src="/brand-logo.jpg"
            alt="AI Career Copilot Avatar"
            className="h-7 w-7 rounded-full border border-slate-700 bg-white object-contain p-0.5"
          />
          <span>AI Career Copilot</span>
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
              <img
                src="/brand-logo.jpg"
                alt="AI Career Copilot Logo"
                className="h-8 w-8 rounded-lg border border-slate-700 bg-white object-contain p-0.5"
              />
              <div>
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-bold">AI Career Copilot</p>
                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                    545+ Live Jobs
                  </span>
                </div>
                <p className="text-[10px] text-slate-300">
                  Kéo thanh này để di chuyển • Phân tích Xu hướng • Tìm việc •
                  CV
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
                    <div className="flex items-center gap-2 border-b border-slate-200/80 pb-2">
                      <img
                        src="/brand-logo.jpg"
                        alt="Copilot Avatar"
                        className="h-6 w-6 rounded-full border border-slate-200 bg-white object-contain p-0.5"
                      />
                      <span className="text-[11px] font-bold text-slate-900">
                        JOBINTEL AI Career Copilot
                      </span>
                    </div>
                    {/* Deep Question Analysis Trace Header */}
                    {m.payload?.questionAnalysis && (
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

                    {/* Main Structured Answer */}
                    <div className="whitespace-pre-line leading-relaxed">
                      {m.text}
                    </div>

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
