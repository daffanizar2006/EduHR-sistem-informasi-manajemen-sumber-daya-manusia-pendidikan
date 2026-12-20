import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Download, FileText, Search } from 'lucide-react';
import { api } from '../../lib/api.ts';
import { exportToExcel, exportToPdf, formatCurrencyIdr } from '../../lib/export.ts';
import type {
  AttendanceRecord,
  Employee,
  EmployeeEvaluation,
  Institution,
  PerformanceAssessment,
  Position,
  TeachingAssignment,
  TrainingProgram,
} from '../../types/eduhr.ts';

type ReportTab =
  | 'employees'
  | 'assignments'
  | 'performance'
  | 'training'
  | 'evaluations'
  | 'attendance'
  | 'analytics';

const CHART_COLORS = ['#0F2744', '#1D4ED8', '#0284C7', '#16A34A', '#D97706'];

export const ReportsView: React.FC<{
  institution: Institution;
  positions: Position[];
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ institution, positions, onNotify }) => {
  const [activeTab, setActiveTab] = useState<ReportTab>('employees');
  const [loading, setLoading] = useState(true);

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [assignments, setAssignments] = useState<TeachingAssignment[]>([]);
  const [assessments, setAssessments] = useState<PerformanceAssessment[]>([]);
  const [trainings, setTrainings] = useState<TrainingProgram[]>([]);
  const [evaluations, setEvaluations] = useState<EmployeeEvaluation[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);

  // Shared filters
  const [nameQuery, setNameQuery] = useState('');
  const [positionFilter, setPositionFilter] = useState('Semua');
  const [statusFilter, setStatusFilter] = useState('Semua');
  const [periodFilter, setPeriodFilter] = useState('');

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.get<{ employees: Employee[] }>('/api/employees'),
      api.get<{ assignments: TeachingAssignment[] }>('/api/teaching-assignments'),
      api.get<{ assessments: PerformanceAssessment[] }>('/api/performance-assessments'),
      api.get<{ programs: TrainingProgram[] }>('/api/trainings'),
      api.get<{ evaluations: EmployeeEvaluation[] }>('/api/evaluations'),
      api.get<{ attendance: AttendanceRecord[] }>('/api/attendance'),
    ])
      .then(([empRes, assignRes, perfRes, trRes, evRes, attRes]) => {
        setEmployees(empRes.employees);
        setAssignments(assignRes.assignments);
        setAssessments(perfRes.assessments);
        setTrainings(trRes.programs);
        setEvaluations(evRes.evaluations);
        setAttendance(attRes.attendance);
      })
      .catch((err) => {
        onNotify('error', err instanceof Error ? err.message : 'Gagal memuat pusat laporan.');
      })
      .finally(() => setLoading(false));
  }, []);

  const employeeLookup = useMemo(() => {
    const map = new Map<number, Employee>();
    employees.forEach((e) => map.set(e.id, e));
    return map;
  }, [employees]);

  const matchesEmployeeFilter = (empId?: number, empName?: string) => {
    const emp = empId ? employeeLookup.get(empId) : undefined;
    const targetName = (emp?.fullName ?? empName ?? '').toLowerCase();
    if (nameQuery.trim() && !targetName.includes(nameQuery.trim().toLowerCase())) return false;
    if (positionFilter !== 'Semua' && emp && emp.positionName !== positionFilter) return false;
    if (statusFilter !== 'Semua' && emp && emp.status !== statusFilter) return false;
    return true;
  };

  const filteredEmployees = useMemo(
    () => employees.filter((e) => matchesEmployeeFilter(e.id, e.fullName)),
    [employees, nameQuery, positionFilter, statusFilter],
  );

  const filteredAssignments = useMemo(
    () =>
      assignments.filter(
        (a) =>
          matchesEmployeeFilter(a.employeeId, a.employeeName) &&
          (!periodFilter || a.academicYear.includes(periodFilter) || a.semester.toLowerCase().includes(periodFilter.toLowerCase())),
      ),
    [assignments, nameQuery, positionFilter, statusFilter, periodFilter],
  );

  const filteredAssessments = useMemo(
    () =>
      assessments.filter(
        (p) =>
          matchesEmployeeFilter(p.employeeId, p.employeeName) &&
          (!periodFilter || p.period.toLowerCase().includes(periodFilter.toLowerCase())),
      ),
    [assessments, nameQuery, positionFilter, statusFilter, periodFilter],
  );

  const filteredTrainings = useMemo(
    () =>
      trainings.filter(
        (t) =>
          (!nameQuery.trim() || t.title.toLowerCase().includes(nameQuery.trim().toLowerCase())) &&
          (!periodFilter || t.startDate.includes(periodFilter)),
      ),
    [trainings, nameQuery, periodFilter],
  );

  const filteredEvaluations = useMemo(
    () =>
      evaluations.filter(
        (ev) =>
          matchesEmployeeFilter(ev.employeeId, ev.employeeName) &&
          (!periodFilter || ev.period.toLowerCase().includes(periodFilter.toLowerCase())),
      ),
    [evaluations, nameQuery, positionFilter, statusFilter, periodFilter],
  );

  const filteredAttendance = useMemo(
    () =>
      attendance.filter(
        (a) =>
          matchesEmployeeFilter(a.employeeId, a.employeeName) &&
          (!periodFilter || a.date.includes(periodFilter)),
      ),
    [attendance, nameQuery, positionFilter, statusFilter, periodFilter],
  );

  // Analytics datasets
  const employmentPieData = useMemo(() => {
    const counts = new Map<string, number>();
    employees.forEach((e) => {
      counts.set(e.employmentStatus, (counts.get(e.employmentStatus) ?? 0) + 1);
    });
    return Array.from(counts.entries()).map(([name, value]) => ({ name, value }));
  }, [employees]);

  const educationBarData = useMemo(() => {
    const counts = new Map<string, number>();
    employees.forEach((e) => {
      const level = e.lastEducation.split(' ')[0] || 'Lainnya';
      counts.set(level, (counts.get(level) ?? 0) + 1);
    });
    return Array.from(counts.entries()).map(([jenjang, jumlah]) => ({ jenjang, jumlah }));
  }, [employees]);

  const handleDownloadReport = (format: 'excel' | 'pdf') => {
    const filterNote = `Filter: Jabatan=${positionFilter} | Status=${statusFilter}${periodFilter ? ` | Periode=${periodFilter}` : ''}`;

    if (activeTab === 'employees') {
      if (format === 'excel') {
        exportToExcel(
          'Laporan_Data_Pegawai.xlsx',
          'Pegawai',
          [
            { header: 'NIP/NUPTK', key: 'nipNuptk' },
            { header: 'Nama Lengkap', key: 'fullName' },
            { header: 'Jabatan', key: 'positionName' },
            { header: 'Kategori', key: 'staffCategory' },
            { header: 'Status Pegawai', key: 'employmentStatus' },
            { header: 'Status Aktif', key: 'status' },
          ],
          filteredEmployees as unknown as Record<string, unknown>[],
        );
      } else {
        exportToPdf({
          title: 'Laporan Data Pegawai',
          subtitle: filterNote,
          institution,
          headers: ['NIP/NUPTK', 'Nama Lengkap', 'Jabatan', 'Kategori', 'Status Pegawai', 'Aktif'],
          rows: filteredEmployees.map((e) => [
            e.nipNuptk || '-',
            e.fullName,
            e.positionName || '-',
            e.staffCategory,
            e.employmentStatus,
            e.status,
          ]),
          filename: 'Laporan_Data_Pegawai.pdf',
        });
      }
    } else if (activeTab === 'assignments') {
      if (format === 'excel') {
        exportToExcel(
          'Laporan_Pembagian_Tugas.xlsx',
          'Pembagian Tugas',
          [
            { header: 'Guru', key: 'employeeName' },
            { header: 'Mata Pelajaran', key: 'subjectName' },
            { header: 'Kelas', key: 'className' },
            { header: 'Jam/Minggu', key: 'hoursPerWeek' },
            { header: 'Hari', key: 'scheduleDay' },
            { header: 'Tugas Tambahan', key: 'additionalRole' },
            { header: 'Persetujuan', key: 'approvalStatus' },
          ],
          filteredAssignments as unknown as Record<string, unknown>[],
        );
      } else {
        exportToPdf({
          title: 'Laporan Pembagian Tugas Mengajar',
          subtitle: filterNote,
          institution,
          headers: ['Guru', 'Mata Pelajaran', 'Kelas', 'JP', 'Jadwal', 'Tugas Tambahan', 'Status'],
          rows: filteredAssignments.map((a) => [
            a.employeeName || '-',
            a.subjectName || '-',
            a.className || '-',
            a.hoursPerWeek,
            `${a.scheduleDay} ${a.scheduleStart}`,
            a.additionalRole || '-',
            a.approvalStatus,
          ]),
          filename: 'Laporan_Pembagian_Tugas.pdf',
        });
      }
    } else if (activeTab === 'performance') {
      if (format === 'excel') {
        exportToExcel(
          'Laporan_Penilaian_Kinerja.xlsx',
          'Penilaian Kinerja',
          [
            { header: 'Guru', key: 'employeeName' },
            { header: 'Periode', key: 'period' },
            { header: 'Tanggal', key: 'assessmentDate' },
            { header: 'Rata-rata', key: 'averageScore' },
            { header: 'Capaian (%)', key: 'percentageScore' },
            { header: 'Predikat', key: 'predicate' },
          ],
          filteredAssessments as unknown as Record<string, unknown>[],
        );
      } else {
        exportToPdf({
          title: 'Laporan Penilaian Kinerja Guru',
          subtitle: filterNote,
          institution,
          headers: ['Guru', 'Periode', 'Tanggal', 'Rata-rata', 'Capaian (%)', 'Predikat'],
          rows: filteredAssessments.map((p) => [
            p.employeeName || '-',
            p.period,
            p.assessmentDate,
            p.averageScore,
            `${p.percentageScore}%`,
            p.predicate,
          ]),
          filename: 'Laporan_Penilaian_Kinerja.pdf',
        });
      }
    } else if (activeTab === 'training') {
      if (format === 'excel') {
        exportToExcel(
          'Laporan_Pelatihan_SDM.xlsx',
          'Pelatihan',
          [
            { header: 'Program Pelatihan', key: 'title' },
            { header: 'Jenis', key: 'trainingType' },
            { header: 'Tanggal Mulai', key: 'startDate' },
            { header: 'Lokasi', key: 'location' },
            { header: 'Anggaran', key: 'budget' },
            { header: 'Peserta', key: 'participantCount' },
            { header: 'Status', key: 'status' },
          ],
          filteredTrainings as unknown as Record<string, unknown>[],
        );
      } else {
        exportToPdf({
          title: 'Laporan Program Pelatihan & Pengembangan SDM',
          subtitle: filterNote,
          institution,
          headers: ['Program', 'Jenis', 'Tanggal', 'Lokasi', 'Anggaran', 'Peserta', 'Status'],
          rows: filteredTrainings.map((t) => [
            t.title,
            t.trainingType,
            t.startDate,
            t.location,
            formatCurrencyIdr(t.budget),
            t.participantCount ?? 0,
            t.status,
          ]),
          filename: 'Laporan_Pelatihan_SDM.pdf',
        });
      }
    } else if (activeTab === 'evaluations') {
      if (format === 'excel') {
        exportToExcel(
          'Laporan_Evaluasi_Pegawai.xlsx',
          'Evaluasi',
          [
            { header: 'Pegawai', key: 'employeeName' },
            { header: 'Periode', key: 'period' },
            { header: 'Skor Lalu', key: 'previousScore' },
            { header: 'Skor Kini', key: 'currentScore' },
            { header: 'Rekomendasi', key: 'competencyRecommendations' },
            { header: 'Status Tindak Lanjut', key: 'followUpStatus' },
          ],
          filteredEvaluations as unknown as Record<string, unknown>[],
        );
      } else {
        exportToPdf({
          title: 'Laporan Evaluasi Kinerja Pegawai',
          subtitle: filterNote,
          institution,
          headers: ['Pegawai', 'Periode', 'Skor Lalu', 'Skor Kini', 'Rekomendasi', 'Tindak Lanjut'],
          rows: filteredEvaluations.map((ev) => [
            ev.employeeName || '-',
            ev.period,
            `${ev.previousScore}%`,
            `${ev.currentScore}%`,
            ev.competencyRecommendations || '-',
            ev.followUpStatus,
          ]),
          filename: 'Laporan_Evaluasi_Pegawai.pdf',
        });
      }
    } else {
      if (format === 'excel') {
        exportToExcel(
          'Laporan_Absensi_Pegawai.xlsx',
          'Absensi',
          [
            { header: 'Tanggal', key: 'date' },
            { header: 'Pegawai', key: 'employeeName' },
            { header: 'Masuk', key: 'checkInTime' },
            { header: 'Pulang', key: 'checkOutTime' },
            { header: 'Status', key: 'status' },
            { header: 'Keterangan', key: 'notes' },
          ],
          filteredAttendance as unknown as Record<string, unknown>[],
        );
      } else {
        exportToPdf({
          title: 'Laporan Kehadiran & Absensi Pegawai',
          subtitle: filterNote,
          institution,
          headers: ['Tanggal', 'Pegawai', 'Masuk', 'Pulang', 'Status', 'Keterangan'],
          rows: filteredAttendance.slice(0, 80).map((a) => [
            a.date,
            a.employeeName || '-',
            a.checkInTime || '-',
            a.checkOutTime || '-',
            a.status,
            a.notes || '-',
          ]),
          filename: 'Laporan_Absensi_Pegawai.pdf',
        });
      }
    }
    onNotify('success', `Laporan ${format.toUpperCase()} berhasil diunduh.`);
  };

  const tabs: { id: ReportTab; label: string }[] = [
    { id: 'employees', label: 'Data Pegawai' },
    { id: 'assignments', label: 'Pembagian Tugas' },
    { id: 'performance', label: 'Penilaian Kinerja' },
    { id: 'training', label: 'Pelatihan' },
    { id: 'evaluations', label: 'Evaluasi' },
    { id: 'attendance', label: 'Absensi' },
    { id: 'analytics', label: 'Statistik SDM' },
  ];

  return (
    <div className="space-y-6">
      {/* Report Type Tabs */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                activeTab === tab.id ? 'bg-white text-[#0F2744] shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Filters + Export */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={nameQuery}
                onChange={(e) => setNameQuery(e.target.value)}
                placeholder="Filter nama pegawai / program..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <select
              value={positionFilter}
              onChange={(e) => setPositionFilter(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="Semua">Semua Jabatan</option>
              {positions.map((pos) => (
                <option key={pos.id} value={pos.name}>
                  {pos.name}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="Semua">Semua Status Pegawai</option>
              <option value="Aktif">Aktif</option>
              <option value="Cuti">Cuti</option>
              <option value="Tidak Aktif">Tidak Aktif</option>
            </select>

            <input
              type="text"
              value={periodFilter}
              onChange={(e) => setPeriodFilter(e.target.value)}
              placeholder="Periode / Tahun (mis. 2026)"
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg w-44"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleDownloadReport('excel')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh Excel
            </button>
            <button
              type="button"
              onClick={() => handleDownloadReport('pdf')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F2744] hover:bg-[#163A63] rounded-lg cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              Unduh PDF
            </button>
          </div>
        </div>
      </div>

      {/* Report Content */}
      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-xs text-slate-500">
          Menyiapkan data laporan...
        </div>
      ) : activeTab === 'analytics' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h3 className="font-display text-sm font-bold text-slate-900 mb-3">
              Komposisi Status Kepegawaian
            </h3>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={employmentPieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={88}
                    label
                  >
                    {employmentPieData.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h3 className="font-display text-sm font-bold text-slate-900 mb-3">
              Sebaran Kualifikasi Pendidikan SDM
            </h3>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={educationBarData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="jenjang" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="jumlah" name="Jumlah Pegawai" fill="#0F2744" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            {activeTab === 'employees' && (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                    <th className="py-3 px-4">NIP/NUPTK</th>
                    <th className="py-3 px-4">Nama Lengkap</th>
                    <th className="py-3 px-4">Jabatan</th>
                    <th className="py-3 px-4">Status Pegawai</th>
                    <th className="py-3 px-4">Status Aktif</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredEmployees.map((e) => (
                    <tr key={e.id}>
                      <td className="py-2.5 px-4 font-mono-num">{e.nipNuptk || '-'}</td>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{e.fullName}</td>
                      <td className="py-2.5 px-4">{e.positionName}</td>
                      <td className="py-2.5 px-4">{e.employmentStatus}</td>
                      <td className="py-2.5 px-4">{e.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === 'assignments' && (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                    <th className="py-3 px-4">Guru</th>
                    <th className="py-3 px-4">Mata Pelajaran</th>
                    <th className="py-3 px-4">Kelas</th>
                    <th className="py-3 px-4 text-right">JP/Mg</th>
                    <th className="py-3 px-4">Persetujuan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAssignments.map((a) => (
                    <tr key={a.id}>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{a.employeeName}</td>
                      <td className="py-2.5 px-4">{a.subjectName}</td>
                      <td className="py-2.5 px-4">{a.className}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num">{a.hoursPerWeek}</td>
                      <td className="py-2.5 px-4">{a.approvalStatus}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === 'performance' && (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                    <th className="py-3 px-4">Guru</th>
                    <th className="py-3 px-4">Periode</th>
                    <th className="py-3 px-4 text-right">Rata-rata</th>
                    <th className="py-3 px-4 text-right">Capaian (%)</th>
                    <th className="py-3 px-4">Predikat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAssessments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{p.employeeName}</td>
                      <td className="py-2.5 px-4">{p.period}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num">{p.averageScore}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num">{p.percentageScore}%</td>
                      <td className="py-2.5 px-4">{p.predicate}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === 'training' && (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                    <th className="py-3 px-4">Nama Pelatihan</th>
                    <th className="py-3 px-4">Jenis</th>
                    <th className="py-3 px-4">Tanggal</th>
                    <th className="py-3 px-4 text-right">Anggaran</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTrainings.map((t) => (
                    <tr key={t.id}>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{t.title}</td>
                      <td className="py-2.5 px-4">{t.trainingType}</td>
                      <td className="py-2.5 px-4 font-mono-num">{t.startDate}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num">{formatCurrencyIdr(t.budget)}</td>
                      <td className="py-2.5 px-4">{t.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === 'evaluations' && (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                    <th className="py-3 px-4">Pegawai</th>
                    <th className="py-3 px-4">Periode</th>
                    <th className="py-3 px-4 text-right">Skor Lalu</th>
                    <th className="py-3 px-4 text-right">Skor Kini</th>
                    <th className="py-3 px-4">Tindak Lanjut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredEvaluations.map((ev) => (
                    <tr key={ev.id}>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{ev.employeeName}</td>
                      <td className="py-2.5 px-4">{ev.period}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num">{ev.previousScore}%</td>
                      <td className="py-2.5 px-4 text-right font-mono-num">{ev.currentScore}%</td>
                      <td className="py-2.5 px-4">{ev.followUpStatus}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === 'attendance' && (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                    <th className="py-3 px-4">Tanggal</th>
                    <th className="py-3 px-4">Pegawai</th>
                    <th className="py-3 px-4">Masuk</th>
                    <th className="py-3 px-4">Pulang</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAttendance.slice(0, 40).map((a) => (
                    <tr key={a.id}>
                      <td className="py-2.5 px-4 font-mono-num">{a.date}</td>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{a.employeeName}</td>
                      <td className="py-2.5 px-4 font-mono-num">{a.checkInTime || '-'}</td>
                      <td className="py-2.5 px-4 font-mono-num">{a.checkOutTime || '-'}</td>
                      <td className="py-2.5 px-4">{a.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
