'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Header } from '@/components/layout/Header.tsx';
import type { StudentProfile } from '@/modules/storage/types/storage.types.ts';

export default function StudentsPage() {
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [className, setClassName] = useState<string>('10A1');
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Form states
  const [id, setId] = useState<string>('');
  const [name, setName] = useState<string>('');
  const [seatIndex, setSeatIndex] = useState<number>(1);
  const [notes, setNotes] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const fetchStudents = useCallback(async (cls: string) => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/students?className=${encodeURIComponent(cls)}`);
      if (res.ok) {
        const data = await res.json();
        setStudents(data.students || []);
      }
    } catch (e) {
      console.error('Failed fetching students:', e);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStudents(className);
  }, [className, fetchStudents]);

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id.trim() || !name.trim()) {
      setStatusMsg({ text: 'Vui lòng điền mã và họ tên học sinh', type: 'error' });
      return;
    }

    try {
      const res = await fetch('/api/students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: id.trim(),
          name: name.trim(),
          className,
          seatIndex: Number(seatIndex),
          notes: notes.trim(),
        }),
      });

      if (res.ok) {
        setStatusMsg({ text: `Đã lưu học sinh ${name} thành công`, type: 'success' });
        setId('');
        setName('');
        setNotes('');
        setSeatIndex((prev) => prev + 1);
        fetchStudents(className);
      } else {
        const data = await res.json();
        setStatusMsg({ text: data.error || 'Lỗi khi lưu học sinh', type: 'error' });
      }
    } catch (err: any) {
      setStatusMsg({ text: err.message, type: 'error' });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100">
      <Header />

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 space-y-6">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">Quản Lý Danh Sách Học Sinh Theo Lớp</h1>
          <p className="text-xs text-slate-400">
            Gán danh tính và vị trí ngồi cho học sinh để hệ thống nhắc nhở đích danh trong Chế độ Lớp học
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Form thêm học sinh (4 cols) */}
          <div className="lg:col-span-4 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl">
            <h2 className="text-sm font-bold text-slate-200 uppercase tracking-wider">
              Thêm / Cập nhật Học Sinh
            </h2>

            {statusMsg && (
              <div
                className={`p-2.5 rounded-xl text-xs ${
                  statusMsg.type === 'success'
                    ? 'bg-emerald-950/80 border border-emerald-500/40 text-emerald-300'
                    : 'bg-rose-950/80 border border-rose-500/40 text-rose-300'
                }`}
              >
                {statusMsg.text}
              </div>
            )}

            <form onSubmit={handleAddStudent} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1 font-medium">Lớp học:</label>
                <input
                  type="text"
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-indigo-500"
                  placeholder="vd: 10A1"
                  required
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-medium">Mã học sinh:</label>
                <input
                  type="text"
                  value={id}
                  onChange={(e) => setId(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-indigo-500 font-mono"
                  placeholder="vd: HS01"
                  required
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-medium">Họ và tên:</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-indigo-500"
                  placeholder="vd: Nguyễn Văn A"
                  required
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-medium">
                  Vị trí bàn (Từ Trái sang Phải màn hình):
                </label>
                <input
                  type="number"
                  min="1"
                  max="10"
                  value={seatIndex}
                  onChange={(e) => setSeatIndex(Number(e.target.value))}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-medium">Ghi chú (Thị lực, cột sống):</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-indigo-500"
                  placeholder="vd: Cận thị 2 độ, hay cúi gục"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold shadow-lg shadow-indigo-600/20 transition mt-2"
              >
                Lưu Học Sinh
              </button>
            </form>
          </div>

          {/* Bảng danh sách học sinh (8 cols) */}
          <div className="lg:col-span-8 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-200 uppercase tracking-wider">
                Danh Sách Học Sinh Lớp {className} ({students.length} học sinh)
              </h2>
            </div>

            {isLoading ? (
              <div className="p-8 text-center text-xs text-slate-500">Đang nạp danh sách học sinh...</div>
            ) : students.length === 0 ? (
              <div className="p-12 text-center text-xs text-slate-500">
                Lớp này chưa có học sinh nào. Hãy thêm ở bảng bên cạnh.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/80 text-slate-400 uppercase font-semibold border-b border-slate-800">
                    <tr>
                      <th className="px-4 py-3">Vị trí</th>
                      <th className="px-4 py-3">Mã HS</th>
                      <th className="px-4 py-3">Họ và tên</th>
                      <th className="px-4 py-3">Ghi chú</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {students.map((st) => (
                      <tr key={st.id} className="hover:bg-slate-800/40 transition">
                        <td className="px-4 py-3 font-mono text-indigo-400 font-bold">
                          Bàn #{st.seatIndex || 1}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-300 font-semibold">{st.id}</td>
                        <td className="px-4 py-3 text-white font-medium">{st.name}</td>
                        <td className="px-4 py-3 text-slate-400">{st.notes || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
