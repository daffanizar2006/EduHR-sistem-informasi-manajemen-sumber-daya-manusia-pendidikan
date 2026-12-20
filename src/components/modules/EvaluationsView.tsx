import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Plus, FileText, Pencil, Trash2, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { api } from '../../lib/api.ts';
import { exportToPdf, formatDateId } from '../../lib/export.ts';
import type {
  AuthUser,
  Employee,
  EmployeeEvaluation,
  Institution,
} from '../../types/eduhr.ts';
import { Modal, StatusLabel } from '../ui/Primitives.tsx';

export const EvaluationsView: React.FC<{
  user: AuthUser;
  institution: Institution;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ user, institution, onNotify }) => {
  const [evaluations, setEvaluations] = useState<EmployeeEvaluation[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({
    employeeId: 4,
    period: `Semester ${institution.activeSemester} ${institution.academicYear}`,
    previousScore: 85,
    currentScore: 90,
    strengths: '',
    weaknesses: '',
    competencyRecommendations: '',
    principalNotes: '',
    followUpPlan: '',
    targetDate: new Date().toISOString().slice(0, 10),
    followUpStatus: 'Sedang Berjalan' as EmployeeEvaluation['followUpStatus'],
  });

  const canManage = ['SUPER_ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR_TU'].includes(user.roleCode);
  const canDelete = ['SUPER_ADMIN', 'KEPALA_SEKOLAH'].includes(user.roleCode);

  const loadData = async () => {
    setLoading(true);
    try {
      const [evRes, empRes] = await Promise.all([
        api.get<{ evaluations: EmployeeEvaluation[] }>('/api/evaluations'),
        api.get<{ employees: Employee[] }>('/api/employees'),
      ]);
      setEvaluations(evRes.evaluations);
      setEmployees(empRes.employees);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memuat evaluasi pegawai.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const chartData = useMemo(() => {
    return evaluations.map((ev) => ({
      nama: (ev.employeeName ?? '-').split(',')[0],
      periodeLalu: ev.previousScore,
      periodeKini: ev.currentScore,
    }));
  }, [evaluations]);

  const openAdd = () => {
    setEditingId(null);
    setForm({
      employeeId: employees[0]?.id ?? 4,
      period: `Semester ${institution.activeSemester} ${institution.academicYear}`,
      previousScore: 85,
      currentScore: 90,
      strengths: '',
      weaknesses: '',
      competencyRecommendations: '',
      principalNotes: '',
      followUpPlan: '',
      targetDate: new Date().toISOString().slice(0, 10),
      followUpStatus: 'Belum Dimulai',
    });
    setFormOpen(true);
  };

  const openEdit = (ev: EmployeeEvaluation) => {
    setEditingId(ev.id);
    setForm({
      employeeId: ev.employeeId,
      period: ev.period,
      previousScore: ev.previousScore,
      currentScore: ev.currentScore,
      strengths: ev.strengths,
      weaknesses: ev.weaknesses,
      competencyRecommendations: ev.competencyRecommendations,
      principalNotes: ev.principalNotes,
      followUpPlan: ev.followUpPlan,
      targetDate: ev.targetDate,
      followUpStatus: ev.followUpStatus,
    });
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingId) {
        await api.put(`/api/evaluations/${editingId}`, form);
        onNotify('success', 'Evaluasi pegawai berhasil diperbarui.');
      } else {
        await api.post('/api/evaluations', form);
        onNotify('success', 'Evaluasi pegawai baru berhasil disimpan.');
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan evaluasi.');
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Hapus laporan evaluasi pegawai ini?')) return;
    try {
      await api.delete(`/api/evaluations/${id}`);
      onNotify('success', 'Evaluasi pegawai berhasil dihapus.');
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus evaluasi.');
    }
  };

  const handleExportSinglePdf = (ev: EmployeeEvaluation) => {
    exportToPdf({
      title: `Laporan Evaluasi Individu — ${ev.employeeName}`,
      subtitle: `Periode: ${ev.period} | Skor Sebelumnya: ${ev.previousScore}% | Skor Saat Ini: ${ev.currentScore}%`,
      institution,
      headers: ['Aspek Evaluasi', 'Uraian & Analisis'],
      rows: [
        ['Kelebihan Pegawai', ev.strengths],
        ['Kekurangan / Area Perbaikan', ev.weaknesses || '-'],
        ['Rekomendasi Pengembangan Kompetensi', ev.competencyRecommendations || '-'],
        ['Catatan Kepala Sekolah', ev.principalNotes || '-'],
        ['Rencana Tindak Lanjut', `${ev.followUpPlan || '-'} (Target: ${formatDateId(ev.targetDate)} · ${ev.followUpStatus})`],
      ],
      filename: `Evaluasi_${(ev.employeeName || 'Pegawai').replace(/\s+/g, '_')}.pdf`,
      orientation: 'portrait',
    });
    onNotify('success', 'Laporan PDF evaluasi individu berhasil diunduh.');
  };

  const handleExportAllPdf = () => {
    exportToPdf({
      title: 'Laporan Evaluasi Kinerja Pegawai Keseluruhan',
      subtitle: `Total Evaluasi: ${evaluations.length} pegawai`,
      institution,
      headers: ['Pegawai', 'Periode', 'Lalu (%)', 'Kini (%)', 'Rekomendasi', 'Tindak Lanjut'],
      rows: evaluations.map((ev) => [
        ev.employeeName || '-',
        ev.period,
        ev.previousScore,
        ev.currentScore,
        ev.competencyRecommendations || '-',
        `${ev.followUpPlan} (${ev.followUpStatus})`,
      ]),
      filename: 'Laporan_Evaluasi_Keseluruhan_EduHR.pdf',
    });
    onNotify('success', 'Laporan PDF evaluasi keseluruhan berhasil diunduh.');
  };

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900">
            Evaluasi Berkala & Rencana Tindak Lanjut SDM
          </h2>
          <p className="text-xs text-slate-500">
            Perbandingan hasil penilaian antar periode, analisis kekuatan/kelemahan, dan arahan Kepala Sekolah
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportAllPdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            Unduh PDF Keseluruhan
          </button>
          {canManage && (
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F2744] hover:bg-[#163A63] rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Evaluasi
            </button>
          )}
        </div>
      </div>

      {/* Period Comparison Chart */}
      {chartData.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="font-display text-sm font-bold text-slate-900 mb-3">
            Perbandingan Hasil Penilaian Periode Sebelumnya vs Periode Kini
          </h3>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="nama" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="periodeLalu" name="Periode Sebelumnya (%)" fill="#94A3B8" radius={[3, 3, 0, 0]} />
                <Bar dataKey="periodeKini" name="Periode Saat Ini (%)" fill="#0F2744" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Evaluations List */}
      <div className="space-y-4">
        {loading ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
            Memuat evaluasi pegawai...
          </div>
        ) : evaluations.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
            Belum ada data evaluasi pegawai.
          </div>
        ) : (
          evaluations.map((ev) => {
            const delta = Number((ev.currentScore - ev.previousScore).toFixed(1));
            return (
              <div key={ev.id} className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900">
                      {ev.employeeName}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {ev.positionName} · {ev.period}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2 text-xs font-mono-num bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
                      <span className="text-slate-500">Lalu: {ev.previousScore}%</span>
                      <span className="text-slate-400">→</span>
                      <span className="font-bold text-[#0F2744]">Kini: {ev.currentScore}%</span>
                      <span
                        className={`inline-flex items-center font-semibold ${
                          delta >= 0 ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {delta >= 0 ? (
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowDownRight className="w-3.5 h-3.5" />
                        )}
                        {delta >= 0 ? `+${delta}%` : `${delta}%`}
                      </span>
                    </div>

                    <StatusLabel
                      status={ev.followUpStatus}
                      tone={
                        ev.followUpStatus === 'Selesai'
                          ? 'success'
                          : ev.followUpStatus === 'Sedang Berjalan'
                            ? 'info'
                            : 'warning'
                      }
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="p-3.5 rounded-lg bg-slate-50/70 border border-slate-200/70">
                    <span className="font-semibold text-slate-900 block mb-1">Analisis Kelebihan</span>
                    <p className="text-slate-700 leading-relaxed">{ev.strengths}</p>
                  </div>
                  <div className="p-3.5 rounded-lg bg-slate-50/70 border border-slate-200/70">
                    <span className="font-semibold text-slate-900 block mb-1">Area Pengembangan / Kekurangan</span>
                    <p className="text-slate-700 leading-relaxed">{ev.weaknesses || '-'}</p>
                  </div>
                  <div className="p-3.5 rounded-lg bg-blue-50/40 border border-blue-200/60">
                    <span className="font-semibold text-[#0F2744] block mb-1">Rekomendasi Pengembangan Kompetensi</span>
                    <p className="text-slate-700 leading-relaxed">{ev.competencyRecommendations || '-'}</p>
                  </div>
                  <div className="p-3.5 rounded-lg bg-slate-50/70 border border-slate-200/70">
                    <span className="font-semibold text-slate-900 block mb-1">Catatan Kepala Sekolah</span>
                    <p className="text-slate-700 leading-relaxed">{ev.principalNotes || '-'}</p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 text-xs">
                  <div>
                    <span className="text-slate-500">Rencana Tindak Lanjut: </span>
                    <span className="font-medium text-slate-900">{ev.followUpPlan || '-'}</span>
                    <span className="text-slate-400 mx-1.5">·</span>
                    <span className="text-slate-500">Target: {formatDateId(ev.targetDate)}</span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleExportSinglePdf(ev)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      PDF Individu
                    </button>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => openEdit(ev)}
                        className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-md cursor-pointer"
                        title="Edit Evaluasi"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDelete(ev.id)}
                        className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                        title="Hapus Evaluasi"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add/Edit Evaluation Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? 'Edit Evaluasi Kinerja Pegawai' : 'Tambah Evaluasi Kinerja Pegawai'}
        maxWidth="xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Pegawai</label>
              <select
                value={form.employeeId}
                onChange={(e) => setForm((p) => ({ ...p, employeeId: Number(e.target.value) }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Periode</label>
              <input
                type="text"
                required
                value={form.period}
                onChange={(e) => setForm((p) => ({ ...p, period: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Skor Periode Sebelumnya (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                step="0.1"
                value={form.previousScore}
                onChange={(e) => setForm((p) => ({ ...p, previousScore: Number(e.target.value) }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Skor Periode Saat Ini (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                step="0.1"
                value={form.currentScore}
                onChange={(e) => setForm((p) => ({ ...p, currentScore: Number(e.target.value) }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Analisis Kelebihan *</label>
              <textarea
                rows={2}
                required
                value={form.strengths}
                onChange={(e) => setForm((p) => ({ ...p, strengths: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Analisis Kekurangan</label>
              <textarea
                rows={2}
                value={form.weaknesses}
                onChange={(e) => setForm((p) => ({ ...p, weaknesses: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Rekomendasi Pengembangan Kompetensi</label>
              <input
                type="text"
                value={form.competencyRecommendations}
                onChange={(e) => setForm((p) => ({ ...p, competencyRecommendations: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Catatan Kepala Sekolah</label>
              <textarea
                rows={2}
                value={form.principalNotes}
                onChange={(e) => setForm((p) => ({ ...p, principalNotes: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Rencana Tindak Lanjut</label>
              <input
                type="text"
                value={form.followUpPlan}
                onChange={(e) => setForm((p) => ({ ...p, followUpPlan: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Target Penyelesaian</label>
              <input
                type="date"
                value={form.targetDate}
                onChange={(e) => setForm((p) => ({ ...p, targetDate: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status Tindak Lanjut</label>
              <select
                value={form.followUpStatus}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    followUpStatus: e.target.value as EmployeeEvaluation['followUpStatus'],
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Belum Dimulai">Belum Dimulai</option>
                <option value="Sedang Berjalan">Sedang Berjalan</option>
                <option value="Selesai">Selesai</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 text-xs font-semibold border border-slate-300 rounded-lg cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2744] rounded-lg cursor-pointer"
            >
              Simpan Evaluasi
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
