'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Header } from '@/components/layout/Header.tsx';
import type { SessionRecord, SessionSummary } from '@/modules/storage/types/storage.types.ts';
import { ReportExporter } from '@/modules/analytics/services/report-exporter.ts';

export default function HistoryPage() {
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [selectedSession, setSelectedSession] = useState<SessionRecord | null>(null);
  const [isDetailLoading, setIsDetailLoading] = useState<boolean>(false);

  const fetchSessions = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/sessions');
      if (res.ok) {
        const data = await res.json();
        setSessions(data.sessions || []);
      }
    } catch (e) {
      console.error('Failed fetching sessions:', e);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  const handleViewDetail = async (id: string) => {
    setIsDetailLoading(true);
    try {
      const res = await fetch(`/api/sessions/${id}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedSession(data);
      }
    } catch (e) {
      console.error('Failed fetching session detail:', e);
    } finally {
      setIsDetailLoading(false);
    }
  };

  const handleDeleteSession = async (id: string) => {
    if (!confirm('Bạn có chắc chắn muốn xóa phiên học này?')) return;

    try {
      const res = await fetch(`/api/sessions/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setSessions((prev) => prev.filter((s) => s.id !== id));
        if (selectedSession?.id === id) {
          setSelectedSession(null);
        }
      }
    } catch (e) {
      console.error('Failed deleting session:', e);
    }
  };

  const handleExportCsv = async (id: string) => {
    try {
      const res = await fetch(`/api/sessions/${id}`);
      if (res.ok) {
        const session = (await res.json()) as SessionRecord;
        const csv = ReportExporter.exportToCsv(session);
        ReportExporter.downloadFile(csv, `bao-cao-tu-the-${session.id}.csv`, 'text/csv;charset=utf-8;');
      }
    } catch (e) {
      console.error('Failed exporting CSV:', e);
    }
  };

  const handleExportJson = async (id: string) => {
    try {
      const res = await fetch(`/api/sessions/${id}`);
      if (res.ok) {
        const session = (await res.json()) as SessionRecord;
        const json = ReportExporter.exportToJson(session);
        ReportExporter.downloadFile(json, `bao-cao-tu-the-${session.id}.json`, 'application/json');
      }
    } catch (e) {
      console.error('Failed exporting JSON:', e);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100">
      <Header />

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-white tracking-tight">Lịch Sử Phiên Giám Sát Tư Thế</h1>
            <p className="text-xs text-slate-400">
              Tổng hợp dữ liệu các phiên học cá nhân và lớp học phục vụ báo cáo KHKT
            </p>
          </div>
          <button
            onClick={fetchSessions}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 border border-slate-700 transition"
          >
            🔄 Tải lại dữ liệu
          </button>
        </div>

        {/* Sessions Table */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          {isLoading ? (
            <div className="p-8 text-center text-xs text-slate-500">Đang tải lịch sử phiên học...</div>
          ) : sessions.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-500 space-y-3">
              <p>Chưa có phiên học nào được lưu.</p>
              <Link
                href="/"
                className="inline-block px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs transition shadow"
              >
                Bắt đầu phiên học ngay
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/80 text-slate-400 uppercase font-semibold border-b border-slate-800">
                  <tr>
                    <th className="px-4 py-3.5">Tiêu đề phiên</th>
                    <th className="px-4 py-3.5">Chế độ</th>
                    <th className="px-4 py-3.5">Thời gian</th>
                    <th className="px-4 py-3.5 text-center">Thời lượng</th>
                    <th className="px-4 py-3.5 text-center">Tỷ lệ chuẩn</th>
                    <th className="px-4 py-3.5 text-center">Cảnh báo</th>
                    <th className="px-4 py-3.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {sessions.map((s) => {
                    const mins = Math.floor(s.totalSeconds / 60);
                    const secs = s.totalSeconds % 60;
                    const durationStr = `${mins}m ${secs}s`;
                    const dateFormatted = new Date(s.startTime).toLocaleString('vi-VN');

                    return (
                      <tr key={s.id} className="hover:bg-slate-800/40 transition">
                        <td className="px-4 py-3.5 font-semibold text-white">
                          {s.title}
                          <div className="text-[10px] text-slate-500 font-mono">{s.id}</div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                              s.mode === 'personal'
                                ? 'bg-indigo-500/10 text-indigo-300 border-indigo-500/20'
                                : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20'
                            }`}
                          >
                            {s.mode === 'personal' ? '👤 Cá nhân' : '🏫 Lớp học'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-slate-400">{dateFormatted}</td>
                        <td className="px-4 py-3.5 text-center font-mono text-slate-300">{durationStr}</td>
                        <td className="px-4 py-3.5 text-center font-bold text-emerald-400">
                          {s.goodPosturePercentage}%
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold ${
                              s.totalAlerts > 0 ? 'bg-rose-500/20 text-rose-300' : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {s.totalAlerts}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right space-x-1.5 whitespace-nowrap">
                          <button
                            onClick={() => handleViewDetail(s.id)}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
                          >
                            Chi tiết
                          </button>
                          <button
                            onClick={() => handleExportCsv(s.id)}
                            title="Tải tệp CSV"
                            className="px-2 py-1 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/40 text-indigo-300 border border-indigo-500/30 transition"
                          >
                            CSV
                          </button>
                          <button
                            onClick={() => handleExportJson(s.id)}
                            title="Tải tệp JSON"
                            className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition"
                          >
                            JSON
                          </button>
                          <button
                            onClick={() => handleDeleteSession(s.id)}
                            title="Xóa phiên"
                            className="px-2 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/30 text-rose-300 border border-rose-500/20 transition"
                          >
                            Xóa
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Modal Chi tiết phiên học */}
        {selectedSession && (
          <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden shadow-2xl">
              <div className="p-4 border-b border-slate-800 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-white text-sm">{selectedSession.title}</h3>
                  <div className="text-[11px] text-slate-400">Mã phiên: {selectedSession.id}</div>
                </div>
                <button
                  onClick={() => setSelectedSession(null)}
                  className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center"
                >
                  ✕
                </button>
              </div>

              <div className="p-4 overflow-y-auto space-y-4 text-xs">
                {/* Metrics Grid */}
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="bg-slate-800/50 p-2.5 rounded-xl border border-slate-700">
                    <div className="text-slate-400 text-[10px]">Tỷ lệ chuẩn</div>
                    <div className="text-lg font-bold text-emerald-400">
                      {selectedSession.goodPosturePercentage}%
                    </div>
                  </div>
                  <div className="bg-slate-800/50 p-2.5 rounded-xl border border-slate-700">
                    <div className="text-slate-400 text-[10px]">TG Vi phạm</div>
                    <div className="text-lg font-bold text-rose-400">
                      {selectedSession.totalSeconds - selectedSession.goodPostureSeconds}s
                    </div>
                  </div>
                  <div className="bg-slate-800/50 p-2.5 rounded-xl border border-slate-700">
                    <div className="text-slate-400 text-[10px]">Lượt Cảnh báo</div>
                    <div className="text-lg font-bold text-amber-400">{selectedSession.totalAlerts}</div>
                  </div>
                </div>

                {/* Breakdown */}
                <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800 space-y-1.5">
                  <div className="font-semibold text-slate-300">Phân bố lỗi vi phạm:</div>
                  <div className="grid grid-cols-3 gap-2 text-slate-400">
                    <div>Quá gần: <strong className="text-white">{selectedSession.violationsBreakdown.closeCount}</strong></div>
                    <div>Lệch/nghiêng: <strong className="text-white">{selectedSession.violationsBreakdown.tiltCount}</strong></div>
                    <div>Cúi/gập: <strong className="text-white">{selectedSession.violationsBreakdown.slouchCount}</strong></div>
                  </div>
                  {selectedSession.postureSeconds && (
                    <>
                      <div className="font-semibold text-slate-300 pt-1">Thời gian ở tư thế bất lợi (giây):</div>
                      <div className="grid grid-cols-3 gap-2 text-slate-400">
                        <div>Quá gần: <strong className="text-white">{selectedSession.postureSeconds.close}</strong></div>
                        <div>Lệch/nghiêng: <strong className="text-white">{selectedSession.postureSeconds.tilt}</strong></div>
                        <div>Cúi/gập: <strong className="text-white">{selectedSession.postureSeconds.slouch}</strong></div>
                      </div>
                    </>
                  )}
                  {selectedSession.screeningAdvice && (
                    <p className="text-sky-200 pt-1">ℹ️ {selectedSession.screeningAdvice}</p>
                  )}
                </div>

                {/* Event Logs */}
                {selectedSession.logs && selectedSession.logs.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="font-semibold text-slate-300">Nhật ký sự kiện trong phiên:</div>
                    <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 max-h-40 overflow-y-auto space-y-1 font-mono text-[11px]">
                      {selectedSession.logs.map((log, idx) => (
                        <div key={idx} className={log.type === 'alert' ? 'text-rose-400' : 'text-slate-400'}>
                          [{log.timestamp}] {log.message}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="p-3 border-t border-slate-800 bg-slate-950/50 flex justify-end gap-2">
                <button
                  onClick={() => handleExportCsv(selectedSession.id)}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs"
                >
                  Tải Báo Cáo CSV
                </button>
                <button
                  onClick={() => setSelectedSession(null)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
