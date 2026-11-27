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

export function RealtimePlatformSyncBar({
  onSyncCompleted,
  selectedSourceFilter,
  onSelectSourceFilter,
}: {
  onSyncCompleted?: () => void;
  selectedSourceFilter?: string;
  onSelectSourceFilter?: (sourceCode: string) => void;
}) {
  const [platforms, setPlatforms] = useState<PlatformSummaryItem[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(true);
  const [vnwPageCount, setVnwPageCount] = useState<number>(10);
  const [showClipperGuide, setShowClipperGuide] = useState(false);
  const [copiedClipper, setCopiedClipper] = useState(false);
  const [lastSyncReport, setLastSyncReport] =
    useState<RealtimeMarketSyncReport | null>(null);
  const [lastUpdatedText, setLastUpdatedText] = useState<string>('Vừa xong');

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/jobs/realtime-sync');
      const json = await res.json();
      if (json.success) {
        setPlatforms(json.data.platforms || []);
      }
    } catch {
      // Ignore background status poll errors
    }
  }, []);

  const triggerRealtimeSync = useCallback(
    async (
      targetPlatform?: 'TOPCV' | 'VIETNAMWORKS' | 'YBOX' | 'JOBSGO' | 'UPZI'
    ) => {
      setSyncing(true);
      try {
        const res = await fetch('/api/jobs/realtime-sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...(targetPlatform ? { platforms: [targetPlatform] } : {}),
            vietnamWorksPages: vnwPageCount,
          }),
        });
        const json = await res.json();
        if (json.success) {
          setLastSyncReport(json.data);
          setLastUpdatedText(
            new Date().toLocaleTimeString('vi-VN', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })
          );
          await fetchStatus();
          if (onSyncCompleted) {
            onSyncCompleted();
          }
        }
      } finally {
        setSyncing(false);
      }
    },
    [fetchStatus, onSyncCompleted, vnwPageCount]
  );

  // Initial sync on first load if database has fewer than 40 platform jobs
  useEffect(() => {
    async function init() {
      const res = await fetch('/api/jobs/realtime-sync');
      const json = await res.json();
      if (json.success) {
        const list: PlatformSummaryItem[] = json.data.platforms || [];
        setPlatforms(list);
        const totalSynced = list.reduce((acc, p) => acc + p.activeJobCount, 0);
        if (totalSynced < 30) {
          await triggerRealtimeSync();
        }
      }
    }
    init();
  }, [triggerRealtimeSync]);

  // Automatic real-time polling interval when Auto-Sync is enabled (every 45 seconds)
  useEffect(() => {
    if (!autoSyncEnabled) return;
    const interval = setInterval(() => {
      triggerRealtimeSync();
    }, 45_000);
    return () => clearInterval(interval);
  }, [autoSyncEnabled, triggerRealtimeSync]);

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.03)]">
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        {/* Left Platform Source Filter & Counters (Background Auto-Sync runs silently) */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <span className="h-2 w-2 rounded-full bg-[#84CC16]" />
              Kết nối trực tiếp: TopCV • VietnamWorks • YBOX.vn • JobsGO • Upzi
            </span>
            <span className="flex items-center gap-1 text-[11px] text-slate-500">
              <Clock className="h-3 w-3 text-[#65A30D]" />
              Đồng bộ gần nhất: <strong>{lastUpdatedText}</strong>
            </span>
          </div>

          {/* Clickable Platform Counters & Quick Filter */}
          <div className="flex flex-wrap items-center gap-2">
            {onSelectSourceFilter && (
              <button
                type="button"
                onClick={() => onSelectSourceFilter('')}
                className={`rounded-full border px-3 py-1 text-xs font-bold transition-all ${
                  !selectedSourceFilter
                    ? 'border-[#111827] bg-[#111827] text-white shadow-2xs'
                    : 'border-slate-200/90 bg-[#F8FAFC] text-slate-700 hover:bg-slate-100'
                }`}
              >
                Tất cả nguồn
              </button>
            )}

            {platforms.map((p) => {
              const isSelected = selectedSourceFilter === p.code;
              return (
                <div
                  key={p.code}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-all ${
                    isSelected
                      ? 'border-[#84CC16] bg-[#ECFCCB] text-slate-950 font-bold shadow-2xs'
                      : 'border-slate-200/80 bg-[#F8FAFC] text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <button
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
                    className="flex items-center gap-1.5 focus:outline-none"
                    title={`Lọc dữ liệu từ ${p.name} (${p.domain})`}
                  >
                    <Globe className="h-3 w-3 text-blue-600" />
                    <span className="font-semibold">{p.name}</span>
                    <Badge
                      variant={p.badgeColor}
                      className="tabular-metric font-mono text-[10px]"
                    >
                      {p.activeJobCount}
                    </Badge>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
