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
import { LogIn, LogOut, Plus, Check, X, Download, FileText, CalendarRange } from 'lucide-react';
import { api } from '../../lib/api.ts';
import { exportToExcel, exportToPdf, formatDateId } from '../../lib/export.ts';
import type {
  AttendanceRecord,
  AuthUser,
  Employee,
  Institution,
  LeaveRequest,
} from '../../types/eduhr.ts';
import { Modal, Pagination, StatusLabel } from '../ui/Primitives.tsx';

export const AttendanceView: React.FC<{
  user: AuthUser;
  institution: Institution;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ user, institution, onNotify }) => {
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState<'harian' | 'mingguan' | 'bulanan' | 'izin'>('harian');
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7));
  const [statusFilter, setStatusFilter] = useState('Semua');
  const [page, setPage] = useState(1);

  const [manualOpen, setManualOpen] = useState(false);
  const [manualForm, setManualForm] = useState({
    employeeId: 0,
    date: new Date().toISOString().slice(0, 10),
    status: 'Hadir' as AttendanceRecord['status'],
    checkInTime: '07:10',
    checkOutTime: '15:30',
    notes: '',
  });

  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveForm, setLeaveForm] = useState({
    employeeId: user.employeeId ?? 0,
    leaveType: 'Izin' as LeaveRequest['leaveType'],
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    reason: '',
    attachmentName: '',
  });

  const canManage = ['SUPER_ADMIN', 'OPERATOR_TU', 'KEPALA_SEKOLAH'].includes(user.roleCode);
  const todayStr = new Date().toISOString().slice(0, 10);

  const loadData = async () => {
    setLoading(true);
    try {
      const [attRes, leaveRes, empRes] = await Promise.all([
        api.get<{ attendance: AttendanceRecord[] }>('/api/attendance'),
        api.get<{ leaveRequests: LeaveRequest[] }>('/api/leave-requests'),
        api.get<{ employees: Employee[] }>('/api/employees'),
      ]);
      setRecords(attRes.attendance);
      setLeaveRequests(leaveRes.leaveRequests);
      setEmployees(empRes.employees);
      if (empRes.employees[0]) {
        setManualForm((p) => ({ ...p, employeeId: p.employeeId || empRes.employees[0].id }));
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memuat data kehadiran.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const myTodayRecord = useMemo(() => {
    if (!user.employeeId) return null;
    return records.find((r) => r.employeeId === user.employeeId && r.date === todayStr) ?? null;
  }, [records, user.employeeId, todayStr]);

  const filteredRecords = useMemo(() => {
    const base = records.filter((r) => {
      if (statusFilter !== 'Semua' && r.status !== statusFilter) return false;
      if (viewMode === 'harian') return r.date === selectedDate;
      if (viewMode === 'mingguan') {
        const diff = (new Date(selectedDate).getTime() - new Date(r.date).getTime()) / (1000 * 60 * 60 * 24);
        return diff >= 0 && diff <= 6;
      }
      if (viewMode === 'bulanan') return r.date.startsWith(selectedMonth);
      return true;
    });
    return base;
  }, [records, viewMode, selectedDate, selectedMonth, statusFilter]);

  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const paginated = filteredRecords.slice((page - 1) * pageSize, page * pageSize);

  const attendanceChartData = useMemo(() => {
    const monthRecords = records.filter((r) => r.date.startsWith(selectedMonth));
    const byDate = new Map<string, { tanggal: string; hadir: number; izinSakitCuti: number; alpha: number }>();
    monthRecords.forEach((r) => {
      const bucket = byDate.get(r.date) ?? {
        tanggal: r.date.slice(8, 10) + '/' + r.date.slice(5, 7),
        hadir: 0,
        izinSakitCuti: 0,
        alpha: 0,
      };
      if (r.status === 'Hadir') bucket.hadir++;
      else if (r.status === 'Tanpa Keterangan') bucket.alpha++;
      else bucket.izinSakitCuti++;
      byDate.set(r.date, bucket);
    });
    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => v);
  }, [records, selectedMonth]);

  const handleCheckIn = async () => {
    try {
      await api.post('/api/attendance/check-in');
      onNotify('success', 'Absensi masuk hari ini berhasil dicatat.');
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal melakukan absen masuk.');
    }
  };

  const handleCheckOut = async () => {
    try {
      await api.post('/api/attendance/check-out');
      onNotify('success', 'Absensi pulang hari ini berhasil dicatat.');
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal melakukan absen pulang.');
    }
  };

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/api/attendance', manualForm);
      onNotify('success', 'Data kehadiran berhasil disimpan.');
      setManualOpen(false);
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan presensi.');
    }
  };

  const handleSubmitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/api/leave-requests', leaveForm);
      onNotify('success', 'Pengajuan izin/cuti berhasil dikirim.');
      setLeaveOpen(false);
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengajukan izin/cuti.');
    }
  };

  const handleReviewLeave = async (id: number, status: 'Disetujui' | 'Ditolak') => {
    try {
      await api.patch(`/api/leave-requests/${id}/review`, {
        status,
        reviewNote: status === 'Disetujui' ? 'Disetujui oleh pimpinan/TU' : 'Ditolak',
      });
      onNotify('success', `Pengajuan izin/cuti berhasil ${status.toLowerCase()}.`);
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memproses persetujuan izin.');
    }
  };

  const handleExportExcel = () => {
    exportToExcel(
      `Laporan_Kehadiran_${viewMode}.xlsx`,
      'Kehadiran',
      [
        { header: 'Tanggal', key: 'date' },
        { header: 'Nama Pegawai', key: 'employeeName' },
        { header: 'Jabatan', key: 'positionName' },
        { header: 'Jam Masuk', key: 'checkInTime' },
        { header: 'Jam Pulang', key: 'checkOutTime' },
        { header: 'Status', key: 'status' },
        { header: 'Keterangan', key: 'notes' },
      ],
      filteredRecords as unknown as Record<string, unknown>[],
    );
    onNotify('success', 'Laporan absensi Excel berhasil diunduh.');
  };

  const handleExportPdf = () => {
    exportToPdf({
      title: `Laporan Kehadiran Pegawai (${viewMode.toUpperCase()})`,
      subtitle: `Total Catatan: ${filteredRecords.length} | Jam Masuk Standar: ${institution.workStartTime}`,
      institution,
      headers: ['Tanggal', 'Nama Pegawai', 'Masuk', 'Pulang', 'Status', 'Keterangan'],
      rows: filteredRecords.map((r) => [
        r.date,
        r.employeeName || '-',
        r.checkInTime || '-',
        r.checkOutTime || '-',
        r.status,
        r.notes || '-',
      ]),
      filename: `Laporan_Kehadiran_${viewMode}.pdf`,
    });
    onNotify('success', 'Laporan absensi PDF berhasil diunduh.');
  };

  return (
    <div className="space-y-6">
      {/* Self Attendance & Quick Actions Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900">
            Presensi Harian & Pengajuan Izin
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Jam kerja lembaga: <strong className="font-mono-num">{institution.workStartTime} – {institution.workEndTime}</strong>
            {myTodayRecord && (
              <span>
                {' '}· Status Anda hari ini: <strong>{myTodayRecord.status}</strong> (Masuk:{' '}
                <span className="font-mono-num">{myTodayRecord.checkInTime || '-'}</span>, Pulang:{' '}
                <span className="font-mono-num">{myTodayRecord.checkOutTime || '-'}</span>)
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user.employeeId && (
            <>
              <button
                type="button"
                onClick={handleCheckIn}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                Absen Masuk
              </button>
              <button
                type="button"
                onClick={handleCheckOut}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F2744] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Absen Pulang
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setLeaveOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <CalendarRange className="w-3.5 h-3.5" />
            Ajukan Izin / Cuti
          </button>
          {canManage && (
            <button
              type="button"
              onClick={() => setManualOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F2744] hover:bg-[#163A63] rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Input Presensi
            </button>
          )}
        </div>
      </div>

      {/* Attendance Chart */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900">
              Grafik Tingkat Kehadiran ({selectedMonth})
            </h3>
            <p className="text-xs text-slate-500">Tren kehadiran harian pegawai dalam bulan terpilih</p>
          </div>
        </div>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={attendanceChartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="tanggal" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Bar dataKey="hadir" name="Hadir" fill="#0F2744" radius={[3, 3, 0, 0]} />
              <Bar dataKey="izinSakitCuti" name="Izin / Sakit / Cuti" fill="#3B82F6" radius={[3, 3, 0, 0]} />
              <Bar dataKey="alpha" name="Tanpa Keterangan" fill="#DC2626" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Mode Switcher & Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                ['harian', 'Rekap Harian'],
                ['mingguan', 'Mingguan'],
                ['bulanan', 'Bulanan'],
                ['izin', `Pengajuan Izin/Cuti (${leaveRequests.filter((l) => l.status === 'Menunggu').length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setViewMode(key);
                  setPage(1);
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  viewMode === key ? 'bg-white text-[#0F2744] shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {viewMode !== 'izin' && (
            <>
              {viewMode === 'bulanan' ? (
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => {
                    setSelectedMonth(e.target.value);
                    setPage(1);
                  }}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              ) : (
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => {
                    setSelectedDate(e.target.value);
                    setPage(1);
                  }}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              )}

              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="Semua">Semua Status</option>
                <option value="Hadir">Hadir</option>
                <option value="Izin">Izin</option>
                <option value="Sakit">Sakit</option>
                <option value="Cuti">Cuti</option>
                <option value="Tanpa Keterangan">Tanpa Keterangan</option>
              </select>
            </>
          )}
        </div>

        {viewMode !== 'izin' && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Excel
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              PDF
            </button>
          </div>
        )}
      </div>

      {/* Tables */}
      {viewMode === 'izin' ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-3 px-4">Pegawai</th>
                  <th className="py-3 px-4">Jenis & Rentang Tanggal</th>
                  <th className="py-3 px-4">Alasan</th>
                  <th className="py-3 px-4">Status</th>
                  {canManage && <th className="py-3 px-4 text-right">Persetujuan</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {leaveRequests.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500">
                      Belum ada pengajuan izin atau cuti.
                    </td>
                  </tr>
                ) : (
                  leaveRequests.map((lr) => (
                    <tr key={lr.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{lr.employeeName}</p>
                        <p className="text-[11px] text-slate-500">{lr.positionName}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-800">{lr.leaveType}</p>
                        <p className="text-[11px] text-slate-500 font-mono-num">
                          {formatDateId(lr.startDate)} – {formatDateId(lr.endDate)}
                        </p>
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <p className="text-slate-700">{lr.reason}</p>
                        {lr.reviewNote && (
                          <p className="text-[11px] text-slate-500 mt-0.5">Catatan: {lr.reviewNote}</p>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <StatusLabel
                          status={lr.status}
                          tone={
                            lr.status === 'Disetujui'
                              ? 'success'
                              : lr.status === 'Ditolak'
                                ? 'danger'
                                : 'warning'
                          }
                        />
                      </td>
                      {canManage && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {lr.status === 'Menunggu' ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleReviewLeave(lr.id, 'Disetujui')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Setujui
                              </button>
                              <button
                                type="button"
                                onClick={() => handleReviewLeave(lr.id, 'Ditolak')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-md hover:bg-red-100 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                                Tolak
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">
                              Diproses {formatDateId(lr.reviewedAt ?? '')}
                            </span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4">Nama Pegawai</th>
                  <th className="py-3 px-4">Jam Masuk</th>
                  <th className="py-3 px-4">Jam Pulang</th>
                  <th className="py-3 px-4">Status Kehadiran</th>
                  <th className="py-3 px-4">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      Memuat data absensi...
                    </td>
                  </tr>
                ) : paginated.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      Tidak ada catatan kehadiran pada periode yang dipilih.
                    </td>
                  </tr>
                ) : (
                  paginated.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 font-mono-num text-slate-700 whitespace-nowrap">
                        {formatDateId(r.date)}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{r.employeeName}</p>
                        <p className="text-[11px] text-slate-500">{r.positionName}</p>
                      </td>
                      <td className="py-3 px-4 font-mono-num">
                        <span className={r.isLate ? 'text-amber-700 font-semibold' : 'text-slate-800'}>
                          {r.checkInTime || '-'}
                        </span>
                        {r.isLate && <span className="text-[10px] text-amber-600 ml-1">(Terlambat)</span>}
                      </td>
                      <td className="py-3 px-4 font-mono-num text-slate-800">
                        {r.checkOutTime || '-'}
                      </td>
                      <td className="py-3 px-4">
                        <StatusLabel
                          status={r.status}
                          tone={
                            r.status === 'Hadir'
                              ? 'success'
                              : r.status === 'Tanpa Keterangan'
                                ? 'danger'
                                : r.status === 'Sakit'
                                  ? 'warning'
                                  : 'info'
                          }
                        />
                      </td>
                      <td className="py-3 px-4 text-slate-600">{r.notes || '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            page={page}
            totalPages={totalPages}
            totalItems={filteredRecords.length}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* Manual Attendance Modal */}
      <Modal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        title="Input / Koreksi Kehadiran Pegawai"
        maxWidth="md"
      >
        <form onSubmit={handleSaveManual} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Pegawai</label>
            <select
              value={manualForm.employeeId}
              onChange={(e) => setManualForm((p) => ({ ...p, employeeId: Number(e.target.value) }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal</label>
              <input
                type="date"
                required
                value={manualForm.date}
                onChange={(e) => setManualForm((p) => ({ ...p, date: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select
                value={manualForm.status}
                onChange={(e) =>
                  setManualForm((p) => ({ ...p, status: e.target.value as AttendanceRecord['status'] }))
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Hadir">Hadir</option>
                <option value="Izin">Izin</option>
                <option value="Sakit">Sakit</option>
                <option value="Cuti">Cuti</option>
                <option value="Tanpa Keterangan">Tanpa Keterangan</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Jam Masuk</label>
              <input
                type="time"
                value={manualForm.checkInTime}
                onChange={(e) => setManualForm((p) => ({ ...p, checkInTime: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Jam Pulang</label>
              <input
                type="time"
                value={manualForm.checkOutTime}
                onChange={(e) => setManualForm((p) => ({ ...p, checkOutTime: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Catatan</label>
            <input
              type="text"
              value={manualForm.notes}
              onChange={(e) => setManualForm((p) => ({ ...p, notes: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setManualOpen(false)}
              className="px-4 py-2 text-xs font-semibold border border-slate-300 rounded-lg cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2744] rounded-lg cursor-pointer"
            >
              Simpan Presensi
            </button>
          </div>
        </form>
      </Modal>

      {/* Leave Request Modal */}
      <Modal
        open={leaveOpen}
        onClose={() => setLeaveOpen(false)}
        title="Form Pengajuan Izin & Cuti"
        maxWidth="md"
      >
        <form onSubmit={handleSubmitLeave} className="space-y-4">
          {canManage && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Pegawai</label>
              <select
                value={leaveForm.employeeId}
                onChange={(e) => setLeaveForm((p) => ({ ...p, employeeId: Number(e.target.value) }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Jenis Pengajuan</label>
            <select
              value={leaveForm.leaveType}
              onChange={(e) =>
                setLeaveForm((p) => ({ ...p, leaveType: e.target.value as LeaveRequest['leaveType'] }))
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="Izin">Izin</option>
              <option value="Sakit">Sakit</option>
              <option value="Cuti Tahunan">Cuti Tahunan</option>
              <option value="Cuti Khusus">Cuti Khusus</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal Mulai</label>
              <input
                type="date"
                required
                value={leaveForm.startDate}
                onChange={(e) => setLeaveForm((p) => ({ ...p, startDate: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal Selesai</label>
              <input
                type="date"
                required
                value={leaveForm.endDate}
                onChange={(e) => setLeaveForm((p) => ({ ...p, endDate: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Alasan Pengajuan *</label>
            <textarea
              rows={3}
              required
              value={leaveForm.reason}
              onChange={(e) => setLeaveForm((p) => ({ ...p, reason: e.target.value }))}
              placeholder="Jelaskan keperluan izin/cuti secara ringkas..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setLeaveOpen(false)}
              className="px-4 py-2 text-xs font-semibold border border-slate-300 rounded-lg cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2744] rounded-lg cursor-pointer"
            >
              Kirim Pengajuan
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
