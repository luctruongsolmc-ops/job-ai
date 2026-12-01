'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Radio,
  RefreshCw,
  CheckCircle2,
  Globe,
  Clock,
  Copy,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import type { RealtimeMarketSyncReport } from '@/modules/ingestion/realtime-sync';

export const ONE_CLICK_CLIPPER_BOOKMARKLET = `javascript:(async function(){try{var origin='http://localhost:3000';var maxPages=5;var allCards=[];var seenLinks={};var scripts=Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map(function(s){return s.textContent||''});function extractFromDoc(doc,baseUrl){var selectors=['.job-item-search-result','.job-item','.job-item-2','.box-header','.feature-job-item','article','[data-job-id]','.job-card','.job-list-2 .job-item','div[class*="job-item"]','div[class*="JobItem"]'];var els=doc.querySelectorAll(selectors.join(','));els.forEach(function(el){var titleEl=el.querySelector('h3 a, h2 a, .title a, a.title, a[href*="viec-lam"], a[href*="tuyen-dung"], a[href*="-jd"], h3, h2');var compEl=el.querySelector('.company, .company-name, a.company, .sub-title, a[href*="cong-ty"]');var salEl=el.querySelector('.title-salary, .salary, .salary-text, [class*="salary"]');var locEl=el.querySelector('.address, .location, .city, [class*="address"], [class*="location"]');if(titleEl&&titleEl.textContent&&titleEl.textContent.trim().length>4){var rawHref=titleEl.getAttribute&&titleEl.getAttribute('href')||titleEl.href||baseUrl;var link=rawHref;try{link=new URL(rawHref,baseUrl).href;}catch(e){}if(seenLinks[link])return;seenLinks[link]=true;var t=titleEl.textContent.replace(/\\s+/g,' ').trim();var c=compEl&&compEl.textContent?compEl.textContent.replace(/\\s+/g,' ').trim():doc.title.split('|')[0].trim();var s=salEl&&salEl.textContent?salEl.textContent.replace(/\\s+/g,' ').trim():'Thỏa thuận';var l=locEl&&locEl.textContent?locEl.textContent.replace(/\\s+/g,' ').trim():'Việt Nam';allCards.push({title:t,companyName:c||'Doanh nghiệp tuyển dụng',salary:s,location:l,originalUrl:link,description:t+' tại '+c+' ('+l+' - '+s+'). Thu thập hàng loạt qua JOBINTEL AI Bulk Browser Clipper từ '+location.hostname});}});if(els.length<3){var links=doc.querySelectorAll('a[href*="/viec-lam/"], a[href*="/tuyen-dung/"], a[href*="-jv"], a[href*="-jd"]');links.forEach(function(a){var t=(a.textContent||'').replace(/\\s+/g,' ').trim();if(t.length<8||t.length>180)return;var link=a.href||baseUrl;if(seenLinks[link])return;seenLinks[link]=true;var card=a.closest('div, li, article, tr')||a.parentElement;var textBlock=card?(card.innerText||'').replace(/\\s+/g,' ').trim():t;allCards.push({title:t,companyName:location.hostname.replace('www.',''),salary:'Thỏa thuận',location:'Việt Nam',originalUrl:link,description:textBlock.slice(0,1200)});});}}extractFromDoc(document,location.href);var curUrl=new URL(location.href);var curPage=parseInt(curUrl.searchParams.get('page')||'1',10);for(var p=1;p<maxPages;p++){try{var nextUrl=new URL(location.href);nextUrl.searchParams.set('page',String(curPage+p));var resp=await fetch(nextUrl.href,{credentials:'include'});if(!resp.ok)break;var html=await resp.text();var parser=new DOMParser();var nextDoc=parser.parseFromString(html,'text/html');extractFromDoc(nextDoc,nextUrl.href);}catch(e){break;}}if(allCards.length===0&&document.title){var h1=document.querySelector('h1');if(h1&&h1.innerText){allCards.push({title:h1.innerText.trim(),companyName:location.hostname,salary:'Thỏa thuận',location:'Việt Nam',originalUrl:location.href,description:document.body.innerText.slice(0,2500)});}}var apiRes=await fetch(origin+'/api/jobs/clipper',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pageUrl:location.href,pageTitle:document.title,jsonLdScripts:scripts,scrapedCards:allCards.slice(0,300)})});var res=await apiRes.json();if(res.success){alert('JOBINTEL AI (BULK CLIPPER): Đã quét 5 trang liên tiếp & hút thành công '+res.data.detectedCount+' tin từ '+res.data.platformName+'!\\n• Thêm mới: +'+res.data.insertedCount+' tin\\n• Chặn trùng lặp: '+res.data.duplicateCount+' tin\\n• Tổng kho hiện tại: '+res.data.totalJobsInDatabase+' việc làm!');}else{alert('JOBINTEL AI: '+(res.error&&res.error.message||'Không tìm thấy tin trên trang này'));}}catch(err){alert('Lỗi Bulk Clipper: '+err.message);}})();`;

interface PlatformSummaryItem {
  code: 'TOPCV' | 'VIETNAMWORKS' | 'YBOX' | 'JOBSGO' | 'UPZI' | 'CAREER_PAGE';
  name: string;
  domain: string;
  badgeColor: 'emerald' | 'blue' | 'amber' | 'navy';
  activeJobCount: number;
}

// Client-side memory cache so navigating between /dashboard and /jobs renders in 0ms without flicker
let cachedBarSnapshot: {
  fetchedAtMs: number;
  platforms: PlatformSummaryItem[];
  lastUpdatedText: string;
  vnwIntervalMinutes: number;
  firecrawlIntervalMinutes: number;
  autoSyncEnabled: boolean;
} | null = null;

export function RealtimePlatformSyncBar({
  onSyncCompleted,
  selectedSourceFilter,
  onSelectSourceFilter,
}: {
  onSyncCompleted?: () => void;
  selectedSourceFilter?: string;
  onSelectSourceFilter?: (sourceCode: string) => void;
}) {
  const [platforms, setPlatforms] = useState<PlatformSummaryItem[]>(
    () => cachedBarSnapshot?.platforms ?? []
  );
  const [syncing, setSyncing] = useState(false);
  const [vnwIntervalMinutes, setVnwIntervalMinutes] = useState<number>(
    () => cachedBarSnapshot?.vnwIntervalMinutes ?? 5
  );
  const [firecrawlIntervalMinutes, setFirecrawlIntervalMinutes] =
    useState<number>(() => cachedBarSnapshot?.firecrawlIntervalMinutes ?? 180);
  const [autoSyncEnabled, setAutoSyncEnabled] = useState<boolean>(
    () => cachedBarSnapshot?.autoSyncEnabled ?? true
  );
  const [vnwPageCount] = useState<number>(2);
  const [lastUpdatedText, setLastUpdatedText] = useState<string>(
    () => cachedBarSnapshot?.lastUpdatedText ?? 'Đang tải...'
  );

  const formatTimestampVi = useCallback((isoStr?: string | null) => {
    if (!isoStr) return 'Vừa xong';
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return 'Vừa xong';
    return d.toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    });
  }, []);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/jobs/realtime-sync');
      const json = await res.json();
      if (json.success) {
        const nextPlatforms = json.data.platforms || [];
        const nextUpdatedText = json.data.lastUpdatedAt
          ? formatTimestampVi(json.data.lastUpdatedAt)
          : 'Vừa xong';
        const nextVnwMin =
          Number(json.data.schedule?.vnwIntervalMinutes) || 5;
        const nextFcMin =
          Number(json.data.schedule?.firecrawlIntervalMinutes) || 180;
        const nextAuto = Boolean(
          json.data.schedule?.autoRefreshEnabled ?? true
        );

        setPlatforms(nextPlatforms);
        setLastUpdatedText(nextUpdatedText);
        setVnwIntervalMinutes(nextVnwMin);
        setFirecrawlIntervalMinutes(nextFcMin);
        setAutoSyncEnabled(nextAuto);

        cachedBarSnapshot = {
          fetchedAtMs: Date.now(),
          platforms: nextPlatforms,
          lastUpdatedText: nextUpdatedText,
          vnwIntervalMinutes: nextVnwMin,
          firecrawlIntervalMinutes: nextFcMin,
          autoSyncEnabled: nextAuto,
        };
        return json.data;
      }
    } catch {
      // Ignore background status poll errors
    }
    return null;
  }, [formatTimestampVi]);

  const triggerRealtimeSync = useCallback(
    async (
      targetPlatform?: 'TOPCV' | 'VIETNAMWORKS' | 'YBOX' | 'JOBSGO' | 'UPZI',
      onlyIfDue: boolean = false
    ) => {
      setSyncing(true);
      try {
        const res = await fetch('/api/jobs/realtime-sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...(targetPlatform ? { platforms: [targetPlatform] } : {}),
            vietnamWorksPages: vnwPageCount,
            onlyIfDue,
          }),
        });
        const json = await res.json();
        if (json.success) {
          if (json.data?.syncedAt) {
            setLastUpdatedText(formatTimestampVi(json.data.syncedAt));
          }
          await fetchStatus();
          if (!json.skipped && onSyncCompleted) {
            onSyncCompleted();
          }
        }
      } finally {
        setSyncing(false);
      }
    },
    [fetchStatus, formatTimestampVi, onSyncCompleted, vnwPageCount]
  );

  // On mount: if cached within 45s, skip redundant network check; otherwise run silently in background
  useEffect(() => {
    if (
      cachedBarSnapshot &&
      Date.now() - cachedBarSnapshot.fetchedAtMs < 45_000
    ) {
      return;
    }
    let cancelled = false;
    async function init() {
      const statusData = await fetchStatus();
      if (cancelled || !statusData) return;
      const totalPersisted = Number(statusData.totalJobsInDatabase) || 0;
      const isDue = Boolean(statusData.schedule?.isDueForRefresh);
      if (totalPersisted === 0 || isDue) {
        // Defer background sync slightly so page interactive rendering finishes first
        setTimeout(() => {
          if (!cancelled) {
            void triggerRealtimeSync(undefined, totalPersisted > 0);
          }
        }, 1200);
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, [fetchStatus, triggerRealtimeSync]);

  // Scheduled background auto-refresh: checks every 5 minutes (VietnamWorks API = 5m, TopCV/YBOX/JobsGO/Upzi = 3h)
  useEffect(() => {
    if (!autoSyncEnabled) return;
    const intervalMs = Math.max(5, vnwIntervalMinutes) * 60_000;
    const interval = setInterval(() => {
      triggerRealtimeSync(undefined, true);
    }, intervalMs);
    return () => clearInterval(interval);
  }, [autoSyncEnabled, vnwIntervalMinutes, triggerRealtimeSync]);

  return (
    <div className="rounded-2xl border border-slate-200/85 bg-white p-4 shadow-[0_1px_3px_0_rgba(15,23,42,0.02),0_4px_12px_-2px_rgba(15,23,42,0.03)] sm:px-5">
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        {/* Left Platform Source Filter & Counters */}
        <div className="w-full space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-bold text-slate-800">
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
              </span>
              Nguồn dữ liệu trực tiếp: TopCV • VietnamWorks • YBOX.vn • JobsGO • Upzi
            </span>
            <span className="flex items-center gap-1.5 rounded-full bg-slate-50 px-3 py-1 text-[11px] text-slate-500 ring-1 ring-slate-200/70">
              <Clock aria-hidden="true" className="h-3 w-3 text-blue-600" />
              Đồng bộ: <strong className="text-slate-700">{lastUpdatedText}</strong>
              {autoSyncEnabled && (
                <span className="text-slate-400">
                  • VNW {vnwIntervalMinutes}p • 4 cổng khác {Math.round(firecrawlIntervalMinutes / 60)}h
                </span>
              )}
              {syncing && (
                <span className="ml-1 font-semibold text-blue-600">
                  (Đang cập nhật...)
                </span>
              )}
            </span>
          </div>

          {/* Clickable Platform Counters & Quick Filter */}
          <div className="flex flex-wrap items-center gap-2">
            {onSelectSourceFilter && (
              <button
                type="button"
                onClick={() => onSelectSourceFilter('')}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  !selectedSourceFilter
                    ? 'border-blue-600 bg-blue-600 text-white shadow-2xs'
                    : 'border-slate-200/90 bg-slate-50/80 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                }`}
              >
                Tất cả nguồn
              </button>
            )}

            {platforms.map((p) => {
              const isSelected = selectedSourceFilter === p.code;
              return (
                <button
                  key={p.code}
                  type="button"
                  onClick={() =>
                    onSelectSourceFilter
                      ? onSelectSourceFilter(isSelected ? '' : p.code)
                      : triggerRealtimeSync(
                          p.code as
                            | 'TOPCV'
                            | 'VIETNAMWORKS'
                            | 'YBOX'
                            | 'JOBSGO'
                            | 'UPZI'
                        )
                  }
                  title={`Lọc dữ liệu từ ${p.name} (${p.domain})`}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-all focus:outline-none ${
                    isSelected
                      ? 'border-blue-600 bg-blue-50 font-bold text-blue-800 ring-2 ring-blue-600/15'
                      : 'border-slate-200/90 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <Globe aria-hidden="true" className="h-3.5 w-3.5 text-blue-600" />
                  <span className="font-semibold">{p.name}</span>
                  <Badge
                    variant={p.badgeColor}
                    className="tabular-metric font-mono text-[10px]"
                  >
                    {p.activeJobCount}
                  </Badge>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
