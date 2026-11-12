'use client';

import React from 'react';

interface StartScreenProps {
  isLoading: boolean;
  errorText?: string | null;
  onStart: () => void;
  onOpenSettings: () => void;
}

/** Shown until the camera runs (and again when it stops): one big button, nothing else to learn. */
export function StartScreen({ isLoading, errorText, onStart, onOpenSettings }: StartScreenProps) {
  return (
    <div className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-5 overflow-y-auto bg-slate-950 px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center">
      <h1 className="text-2xl font-bold text-white">AI Posture Guard</h1>

      <button
        type="button"
        onClick={onStart}
        disabled={isLoading}
        className="w-full max-w-xs min-h-[64px] rounded-2xl bg-indigo-600 px-6 text-lg font-bold text-white shadow-lg shadow-indigo-600/30 transition hover:bg-indigo-500 active:bg-indigo-700 disabled:opacity-60"
      >
        {isLoading ? 'Đang nạp mô hình AI...' : '📷 Bật camera'}
      </button>

      {/* Mode, camera and sound can be chosen before starting (or after a failed start) */}
      <button
        type="button"
        onClick={onOpenSettings}
        className="min-h-[48px] rounded-xl border border-slate-700 bg-slate-800 px-5 text-base font-semibold text-slate-100 hover:bg-slate-700"
      >
        ⚙️ Cài đặt
      </button>

      <div className="max-w-sm space-y-2 text-sm text-slate-300">
        <p>🔒 Hình ảnh xử lý ngay trên máy, không gửi đi đâu</p>
        <p>📐 Đặt điện thoại bên hông nếu được — đo cúi cổ và gập lưng chính xác hơn</p>
        <p className="text-slate-500">Trình duyệt sẽ hỏi quyền dùng camera, hãy chọn Cho phép.</p>
      </div>

      {errorText && (
        <p role="alert" className="max-w-sm rounded-xl border border-rose-500/50 bg-rose-950/60 px-4 py-3 text-sm text-rose-100">
          {errorText}
        </p>
      )}
    </div>
  );
}
