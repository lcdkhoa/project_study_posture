'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { PostureMode } from '@/modules/posture/types/posture.types.ts';

interface HeaderProps {
  mode?: PostureMode;
  onModeChange?: (mode: PostureMode) => void;
  statusText?: string;
  isAiRunning?: boolean;
  soundEnabled?: boolean;
  onToggleSound?: (enabled: boolean) => void;
  speechEnabled?: boolean;
  onToggleSpeech?: (enabled: boolean) => void;
}

export function Header({
  mode = 'personal',
  onModeChange,
  statusText = 'Chưa bật Camera',
  isAiRunning = false,
  soundEnabled = true,
  onToggleSound,
  speechEnabled = true,
  onToggleSpeech,
}: HeaderProps) {
  const pathname = usePathname();

  return (
    <header className="bg-slate-900/90 border-b border-slate-800 sticky top-0 z-30 backdrop-blur">
      <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        {/* Brand / Logo */}
        <div className="flex items-center space-x-3">
          <Link href="/" className="flex items-center space-x-3 group">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-500/30 group-hover:scale-105 transition-transform">
              <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                />
              </svg>
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-white flex items-center gap-1.5">
                AI Posture Guard
                <span className="text-[11px] font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 px-2 py-0.5 rounded-full">
                  KHKT Pro
                </span>
              </h1>
              <p className="text-[11px] text-slate-400 hidden sm:block">
                Hệ thống nhận diện & cảnh báo tư thế học tập Đa Chế Độ
              </p>
            </div>
          </Link>
        </div>

        {/* Navigation Links */}
        <nav className="flex items-center gap-1 bg-slate-950/70 p-1 rounded-xl border border-slate-800 text-xs">
          <Link
            href="/"
            className={`px-3 py-1.5 rounded-lg font-medium transition ${
              pathname === '/'
                ? 'bg-slate-800 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Giám Sát Live
          </Link>
          <Link
            href="/history"
            className={`px-3 py-1.5 rounded-lg font-medium transition ${
              pathname === '/history'
                ? 'bg-slate-800 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Lịch Sử Phiên
          </Link>
          <Link
            href="/students"
            className={`px-3 py-1.5 rounded-lg font-medium transition ${
              pathname === '/students'
                ? 'bg-slate-800 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Danh Sách Lớp
          </Link>
        </nav>

        {/* Mode Switcher (on Live page) */}
        {pathname === '/' && onModeChange && (
          <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800">
            <button
              id="mode-personal-btn"
              title="Theo dõi 1 học sinh ngồi trước máy, có hiệu chuẩn tư thế riêng"
              onClick={() => onModeChange('personal')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${
                mode === 'personal'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <span>👤</span> Cá nhân (1 HS)
            </button>
            <button
              id="mode-classroom-btn"
              title="Theo dõi tối đa 6 học sinh cùng lúc qua một camera"
              onClick={() => onModeChange('classroom')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${
                mode === 'classroom'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <span>🏫</span> Lớp học (Nhiều HS)
            </button>
          </div>
        )}

        {/* Status & Audio Control */}
        <div className="flex items-center gap-2 sm:gap-3">
          <div
            id="model-status"
            className="flex items-center gap-2 bg-slate-800/80 px-2.5 sm:px-3 py-1.5 rounded-lg border border-slate-700/80 text-xs font-medium text-slate-300"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isAiRunning ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
              }`}
            />
            <span className="hidden sm:inline">{statusText}</span>
          </div>

          {onToggleSound && (
            <label
              title="Bật/tắt tiếng beep khi phát hiện ngồi sai"
              className="flex items-center gap-2 cursor-pointer bg-slate-800/80 hover:bg-slate-700/80 px-2.5 sm:px-3 py-1.5 rounded-lg border border-slate-700/80 text-xs font-medium transition select-none"
            >
              <input
                type="checkbox"
                id="sound-toggle"
                checked={soundEnabled}
                onChange={(e) => onToggleSound(e.target.checked)}
                className="accent-indigo-500 rounded"
              />
              <span>🔔<span className="hidden sm:inline"> Beep</span></span>
            </label>
          )}
          {onToggleSpeech && (
            <label
              title="Bật/tắt giọng nói nhắc nhở tiếng Việt"
              className="flex items-center gap-2 cursor-pointer bg-slate-800/80 hover:bg-slate-700/80 px-2.5 sm:px-3 py-1.5 rounded-lg border border-slate-700/80 text-xs font-medium transition select-none"
            >
              <input
                type="checkbox"
                id="speech-toggle"
                checked={speechEnabled}
                onChange={(e) => onToggleSpeech(e.target.checked)}
                className="accent-indigo-500 rounded"
              />
              <span>🗣️<span className="hidden sm:inline"> Giọng nói</span></span>
            </label>
          )}
        </div>
      </div>
    </header>
  );
}
