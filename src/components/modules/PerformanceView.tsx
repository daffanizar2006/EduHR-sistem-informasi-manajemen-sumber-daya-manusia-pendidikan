import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Plus, Printer, Trash2, Eye, Search } from 'lucide-react';
import { api } from '../../lib/api.ts';
import { exportAssessmentPdf, formatDateId } from '../../lib/export.ts';
import type {
  AssessmentIndicator,
  AuthUser,
  Employee,
  Institution,
  PerformanceAssessment,
} from '../../types/eduhr.ts';
import { Modal, StatusLabel } from '../ui/Primitives.tsx';

export const PerformanceView: React.FC<{
  user: AuthUser;
  institution: Institution;
  indicators: AssessmentIndicator[];
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ user, institution, indicators, onNotify }) => {
  const [assessments, setAssessments] = useState<PerformanceAssessment[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedTeacherId, setSelectedTeacherId] = useState<number | 'all'>('all');

  const [formOpen, setFormOpen] = useState(false);
  const [detailItem, setDetailItem] = useState<PerformanceAssessment | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState<{
    employeeId: number;
    period: string;
    assessmentDate: string;
    scores: Record<number, number>;
    assessorNotes: string;
    evidenceNote: string;
  }>({
    employeeId: 4,
    period: `Semester ${institution.activeSemester} ${institution.academicYear}`,
    assessmentDate: new Date().toISOString().slice(0, 10),
    scores: {},
    assessorNotes: '',
    evidenceNote: '',
  });

  const canAssess = ['SUPER_ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR_TU'].includes(user.roleCode);
  const canDelete = ['SUPER_ADMIN', 'KEPALA_SEKOLAH'].includes(user.roleCode);

  const loadData = async () => {
    setLoading(true);
    try {
      const [paRes, empRes] = await Promise.all([
        api.get<{ assessments: PerformanceAssessment[] }>('/api/performance-assessments'),
        api.get<{ employees: Employee[] }>('/api/employees'),
      ]);
      setAssessments(paRes.assessments);
      setEmployees(empRes.employees.filter((e) => e.staffCategory === 'Tenaga Pendidik'));
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memuat penilaian kinerja.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filtered = useMemo(() => {
    return assessments.filter((a) => {
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        (a.employeeName ?? '').toLowerCase().includes(q) ||
        a.period.toLowerCase().includes(q) ||
        a.predicate.toLowerCase().includes(q);
      const matchTeacher =
        selectedTeacherId === 'all' || a.employeeId === selectedTeacherId;
      return matchSearch && matchTeacher;
    });
  }, [assessments, search, selectedTeacherId]);

  const indicatorAverageData = useMemo(() => {
    return indicators.map((ind) => {
      const vals = filtered
        .map((a) => a.scores.find((s) => s.indicatorId === ind.id)?.score ?? 0)
        .filter((v) => v > 0);
      const avg = vals.length > 0 ? Number((vals.reduce((s, v) => s + v, 0) / vals.length).toFixed(2)) : 0;
      return {
        aspek: ind.name.replace('Kompetensi ', ''),
        rataRata: avg,
        fullMark: 5,
      };
    });
  }, [filtered, indicators]);

  const teacherComparisonData = useMemo(() => {
    const latestByTeacher = new Map<number, PerformanceAssessment>();
    filtered.forEach((a) => {
      const cur = latestByTeacher.get(a.employeeId);
      if (!cur || a.assessmentDate > cur.assessmentDate) {
        latestByTeacher.set(a.employeeId, a);
      }
    });
    return Array.from(latestByTeacher.values()).map((a) => ({
      nama: (a.employeeName ?? '-').split(',')[0],
      skor: a.percentageScore,
    }));
  }, [filtered]);

  const openNewForm = () => {
    const initScores: Record<number, number> = {};
    indicators.forEach((ind) => {
      initScores[ind.id] = 4;
    });
    setForm({
      employeeId: employees[0]?.id ?? 4,
      period: `Semester ${institution.activeSemester} ${institution.academicYear}`,
      assessmentDate: new Date().toISOString().slice(0, 10),
      scores: initScores,
      assessorNotes: '',
      evidenceNote: '',
    });
    setFormOpen(true);
  };

  const liveCalc = useMemo(() => {
    const vals = indicators.map((ind) => form.scores[ind.id] ?? 4);
    const total = vals.reduce((s, v) => s + v, 0);
    const avg = vals.length > 0 ? total / vals.length : 0;
    const pct = (avg / 5) * 100;
    const pred =
      pct >= 90 ? 'Sangat Baik' : pct >= 75 ? 'Baik' : pct >= 60 ? 'Cukup' : 'Perlu Pembinaan';
    return {
      total,
      avg: avg.toFixed(2),
      pct: pct.toFixed(1),
      pred,
    };
  }, [form.scores, indicators]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const scoresPayload = indicators.map((ind) => ({
        indicatorId: ind.id,
        score: form.scores[ind.id] ?? 4,
      }));
      await api.post('/api/performance-assessments', {
        employeeId: form.employeeId,
        period: form.period,
        assessmentDate: form.assessmentDate,
        scores: scoresPayload,
        assessorNotes: form.assessorNotes,
        evidenceNote: form.evidenceNote,
      });
      onNotify('success', 'Penilaian kinerja guru berhasil disimpan.');
      setFormOpen(false);
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan penilaian.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Hapus catatan penilaian kinerja ini?')) return;
    try {
      await api.delete(`/api/performance-assessments/${id}`);
      onNotify('success', 'Penilaian kinerja berhasil dihapus.');
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus penilaian.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="font-display text-sm font-bold text-slate-900">
            Profil 8 Aspek Penilaian Kinerja (Skala 1–5)
          </h3>
          <p className="text-xs text-slate-500 mb-3">
            Rata-rata capaian kompetensi pedagogik, profesional, sosial, kepribadian, dan perilaku kerja
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={indicatorAverageData}>
                <PolarGrid stroke="#E2E8F0" />
                <PolarAngleAxis dataKey="aspek" tick={{ fontSize: 10, fill: '#475569' }} />
                <PolarRadiusAxis domain={[0, 5]} tick={{ fontSize: 10 }} />
                <Radar
                  name="Rata-rata Skor"
                  dataKey="rataRata"
                  stroke="#0F2744"
                  fill="#1D4ED8"
                  fillOpacity={0.22}
                />
                <Tooltip />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="font-display text-sm font-bold text-slate-900">
            Perbandingan Capaian Kinerja Guru (%)
          </h3>
          <p className="text-xs text-slate-500 mb-3">
            Persentase nilai akhir PKG terbaru per tenaga pendidik
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={teacherComparisonData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="nama" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Bar dataKey="skor" name="Skor PKG (%)" fill="#0F2744" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama guru, periode, predikat..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>
          {user.roleCode !== 'GURU' && (
            <select
              value={selectedTeacherId}
              onChange={(e) =>
                setSelectedTeacherId(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="all">Semua Guru (Riwayat)</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName}
                </option>
              ))}
            </select>
          )}
        </div>

        {canAssess && (
          <button
            type="button"
            onClick={openNewForm}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F2744] hover:bg-[#163A63] rounded-lg cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Input Penilaian Kinerja
          </button>
        )}
      </div>

      {/* Assessments Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="py-3 px-4">Guru Dinilai</th>
                <th className="py-3 px-4">Periode & Tanggal</th>
                <th className="py-3 px-4 text-right">Total Skor</th>
                <th className="py-3 px-4 text-right">Rata-rata</th>
                <th className="py-3 px-4 text-right">Capaian (%)</th>
                <th className="py-3 px-4">Predikat</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    Memuat data penilaian kinerja...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    Belum ada riwayat penilaian kinerja.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{item.employeeName}</p>
                      <p className="text-[11px] text-slate-500">Penilai: {item.assessorName}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-800">{item.period}</p>
                      <p className="text-[11px] text-slate-500">{formatDateId(item.assessmentDate)}</p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-slate-800">
                      {item.totalScore} / {item.scores.length * 5}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-semibold text-slate-900">
                      {item.averageScore}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-bold text-[#0F2744]">
                      {item.percentageScore}%
                    </td>
                    <td className="py-3 px-4">
                      <StatusLabel
                        status={item.predicate}
                        tone={
                          item.predicate === 'Sangat Baik'
                            ? 'success'
                            : item.predicate === 'Baik'
                              ? 'info'
                              : item.predicate === 'Cukup'
                                ? 'warning'
                                : 'danger'
                        }
                      />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailItem(item)}
                          className="p-1.5 text-slate-500 hover:text-[#0F2744] hover:bg-slate-100 rounded-md cursor-pointer"
                          title="Lihat Rincian"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            exportAssessmentPdf(item, indicators, institution);
                            onNotify('success', 'Laporan PDF penilaian kinerja berhasil diunduh.');
                          }}
                          className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-md cursor-pointer"
                          title="Cetak Laporan PDF"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                            title="Hapus Penilaian"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Digital Assessment Form Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title="Form Penilaian Kinerja Guru (PKG)"
        subtitle="Penilaian 8 aspek kompetensi dengan skala 1–5 dan kalkulasi nilai otomatis"
        maxWidth="2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Guru yang Dinilai</label>
              <select
                value={form.employeeId}
                onChange={(e) => setForm((p) => ({ ...p, employeeId: Number(e.target.value) }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Periode Penilaian</label>
              <input
                type="text"
                required
                value={form.period}
                onChange={(e) => setForm((p) => ({ ...p, period: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal Penilaian</label>
              <input
                type="date"
                required
                value={form.assessmentDate}
                onChange={(e) => setForm((p) => ({ ...p, assessmentDate: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
            {indicators.map((ind, index) => {
              const currentScore = form.scores[ind.id] ?? 4;
              return (
                <div key={ind.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">
                      {index + 1}. {ind.name}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{ind.description}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {[1, 2, 3, 4, 5].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            scores: { ...p.scores, [ind.id]: val },
                          }))
                        }
                        className={`w-9 h-9 rounded-lg text-xs font-bold font-mono-num border transition-colors cursor-pointer ${
                          currentScore === val
                            ? 'bg-[#0F2744] text-white border-[#0F2744]'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {val}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Automatic Calculation Box */}
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="text-xs text-slate-500">Perhitungan Otomatis</span>
              <p className="text-sm font-bold text-slate-900 mt-0.5 font-mono-num">
                Total: {liveCalc.total} / {indicators.length * 5} · Rata-rata: {liveCalc.avg} · Capaian: {liveCalc.pct}%
              </p>
            </div>
            <StatusLabel status={liveCalc.pred} tone="info" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Bukti Pendukung Penilaian</label>
              <input
                type="text"
                value={form.evidenceNote}
                onChange={(e) => setForm((p) => ({ ...p, evidenceNote: e.target.value }))}
                placeholder="Contoh: Modul Ajar, Log Supervisi, Portofolio"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Catatan Penilai</label>
              <input
                type="text"
                value={form.assessorNotes}
                onChange={(e) => setForm((p) => ({ ...p, assessorNotes: e.target.value }))}
                placeholder="Ringkasan temuan dan apresiasi penilai..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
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
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2744] rounded-lg cursor-pointer"
            >
              {saving ? 'Menyimpan...' : 'Simpan Penilaian Kinerja'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Assessment Detail Modal */}
      <Modal
        open={Boolean(detailItem)}
        onClose={() => setDetailItem(null)}
        title="Rincian Hasil Penilaian Kinerja"
        subtitle={detailItem ? `${detailItem.employeeName} · ${detailItem.period}` : ''}
        maxWidth="lg"
      >
        {detailItem && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3 p-4 rounded-lg bg-slate-50 border border-slate-200 text-center">
              <div>
                <span className="text-[11px] text-slate-500">Rata-rata</span>
                <p className="text-lg font-bold font-mono-num text-slate-900">{detailItem.averageScore}</p>
              </div>
              <div>
                <span className="text-[11px] text-slate-500">Capaian</span>
                <p className="text-lg font-bold font-mono-num text-[#0F2744]">{detailItem.percentageScore}%</p>
              </div>
              <div>
                <span className="text-[11px] text-slate-500">Predikat</span>
                <div className="mt-1">
                  <StatusLabel status={detailItem.predicate} tone="success" />
                </div>
              </div>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {indicators.map((ind) => {
                const sc = detailItem.scores.find((s) => s.indicatorId === ind.id)?.score ?? 0;
                return (
                  <div key={ind.id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800">{ind.name}</span>
                    <span className="font-mono-num font-bold text-[#0F2744]">{sc} / 5</span>
                  </div>
                );
              })}
            </div>

            <div className="text-xs space-y-2">
              <div>
                <span className="text-slate-500">Bukti Pendukung:</span>
                <p className="font-medium text-slate-900 mt-0.5">{detailItem.evidenceNote || '-'}</p>
              </div>
              <div>
                <span className="text-slate-500">Catatan Penilai:</span>
                <p className="font-medium text-slate-900 mt-0.5">{detailItem.assessorNotes || '-'}</p>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => exportAssessmentPdf(detailItem, indicators, institution)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F2744] rounded-lg cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Unduh Laporan PDF
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
