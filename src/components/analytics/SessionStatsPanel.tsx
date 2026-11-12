'use client';

import React from 'react';
import type { SessionStats, LogEntry } from '@/modules/analytics/types/analytics.types.ts';

interface SessionStatsPanelProps {
  stats: SessionStats;
  clockFormatted: string;
  goodPosturePercentage: number;
  logs: LogEntry[];
}

export function SessionStatsPanel({
  stats,
  clockFormatted,
  goodPosturePercentage,
  logs,
}: SessionStatsPanelProps) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-sm flex-1 flex flex-col justify-between">
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">
            Thống kê Phiên học (Số liệu KHKT)
          </h2>
          <span
            id="session-clock"
            className="font-mono text-xs bg-slate-800 px-2.5 py-1 rounded text-indigo-300 border border-slate-700"
          >
            {clockFormatted}
          </span>
        </div>

        {/* 3 Metric Cards */}
        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="bg-slate-800/50 border border-slate-700/60 rounded-xl p-3">
            <div className="text-[11px] text-slate-400 mb-1">Tỷ lệ Ngồi đúng</div>
            <div
              className={`text-xl sm:text-2xl font-extrabold ${
                goodPosturePercentage >= 80 ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {goodPosturePercentage}%
            </div>
          </div>
          <div className="bg-slate-800/50 border border-slate-700/60 rounded-xl p-3">
            <div className="text-[11px] text-slate-400 mb-1">Lượt Cảnh báo</div>
            <div className="text-xl sm:text-2xl font-extrabold text-amber-400">
              {stats.alertCount}
            </div>
          </div>
          <div className="bg-slate-800/50 border border-slate-700/60 rounded-xl p-3">
            <div className="text-[11px] text-slate-400 mb-1">TG Vi phạm</div>
            <div className="text-xl sm:text-2xl font-extrabold text-rose-400">
              {Math.round(stats.badSeconds)}s
            </div>
          </div>
        </div>

        {/* Violation Breakdown */}
        <div className="space-y-2 pt-1">
          <div className="text-xs font-semibold text-slate-400">
            Phân loại lỗi vi phạm (lần cảnh báo):
          </div>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="bg-slate-800/40 px-3 py-2 rounded-lg border border-slate-800 flex justify-between">
              <span className="text-slate-400">Cúi sát vở:</span>
              <span className="font-bold text-white">{stats.closeCount}</span>
            </div>
            <div className="bg-slate-800/40 px-3 py-2 rounded-lg border border-slate-800 flex justify-between">
              <span className="text-slate-400">Lệch/nghiêng:</span>
              <span className="font-bold text-white">{stats.tiltCount}</span>
            </div>
            <div className="bg-slate-800/40 px-3 py-2 rounded-lg border border-slate-800 flex justify-between">
              <span className="text-slate-400">Cúi/gập:</span>
              <span className="font-bold text-white">{stats.slouchCount}</span>
            </div>
          </div>
          <div className="text-xs font-semibold text-slate-400 pt-1">
            Thời gian ở tư thế bất lợi (giây):
          </div>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="bg-slate-800/40 px-3 py-2 rounded-lg border border-slate-800 flex justify-between">
              <span className="text-slate-400">Cúi sát vở:</span>
              <span className="font-bold text-white">{Math.round(stats.postureSeconds.close)}</span>
            </div>
            <div className="bg-slate-800/40 px-3 py-2 rounded-lg border border-slate-800 flex justify-between">
              <span className="text-slate-400">Lệch/nghiêng:</span>
              <span className="font-bold text-white">{Math.round(stats.postureSeconds.tilt)}</span>
            </div>
            <div className="bg-slate-800/40 px-3 py-2 rounded-lg border border-slate-800 flex justify-between">
              <span className="text-slate-400">Cúi/gập:</span>
              <span className="font-bold text-white">{Math.round(stats.postureSeconds.slouch)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Event Log Container */}
      <div className="space-y-2 pt-3 border-t border-slate-800">
        <div className="text-xs font-semibold text-slate-400">Nhật ký cảnh báo (Giáo viên / Học sinh):</div>
        <div
          id="log-container"
          className="bg-slate-950 rounded-xl p-3 h-28 overflow-y-auto text-xs space-y-1.5 font-mono text-slate-400 border border-slate-800/80"
        >
          {logs.map((log) => {
            let color = 'text-slate-400';
            if (log.type === 'alert') color = 'text-rose-400 font-semibold';
            if (log.type === 'success') color = 'text-emerald-400';

            return (
              <div key={log.id} className={color}>
                [{log.timestamp}] {log.message}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
