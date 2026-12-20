import React, { useEffect, useMemo, useState } from 'react';
import { Plus, CheckCircle2, RotateCcw, Trash2, Pencil, Search, Clock } from 'lucide-react';
import { api } from '../../lib/api.ts';
import type {
  AuthUser,
  Employee,
  Institution,
  SchoolClass,
  Subject,
  TeachingAssignment,
} from '../../types/eduhr.ts';
import { Modal, StatusLabel } from '../ui/Primitives.tsx';

export const TeachingAssignmentsView: React.FC<{
  user: AuthUser;
  institution: Institution;
  subjects: Subject[];
  classes: SchoolClass[];
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ user, institution, subjects, classes, onNotify }) => {
  const [assignments, setAssignments] = useState<TeachingAssignment[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [semesterFilter, setSemesterFilter] = useState('Semua');
  const [approvalFilter, setApprovalFilter] = useState('Semua');

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({
    employeeId: 0,
    subjectId: 1,
    classId: 1,
    academicYear: institution.academicYear,
    semester: institution.activeSemester,
    hoursPerWeek: 4,
    scheduleDay: 'Senin' as TeachingAssignment['scheduleDay'],
    scheduleStart: '07:30',
    scheduleEnd: '09:00',
    additionalRole: '',
    notes: '',
  });
  const [saving, setSaving] = useState(false);

  const [approveModalItem, setApproveModalItem] = useState<TeachingAssignment | null>(null);
  const [approvalNote, setApprovalNote] = useState('');

  const canEdit = ['SUPER_ADMIN', 'OPERATOR_TU', 'KEPALA_SEKOLAH'].includes(user.roleCode);
  const canApprove = ['SUPER_ADMIN', 'KEPALA_SEKOLAH'].includes(user.roleCode);

  const loadData = async () => {
    setLoading(true);
    try {
      const [assignRes, empRes] = await Promise.all([
        api.get<{ assignments: TeachingAssignment[] }>('/api/teaching-assignments'),
        api.get<{ employees: Employee[] }>('/api/employees'),
      ]);
      setAssignments(assignRes.assignments);
      setEmployees(empRes.employees.filter((e) => e.staffCategory === 'Tenaga Pendidik'));
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memuat pembagian tugas.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filtered = useMemo(() => {
    return assignments.filter((a) => {
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        (a.employeeName ?? '').toLowerCase().includes(q) ||
        (a.subjectName ?? '').toLowerCase().includes(q) ||
        (a.className ?? '').toLowerCase().includes(q) ||
        a.additionalRole.toLowerCase().includes(q);
      const matchSem = semesterFilter === 'Semua' || a.semester === semesterFilter;
      const matchApp = approvalFilter === 'Semua' || a.approvalStatus === approvalFilter;
      return matchSearch && matchSem && matchApp;
    });
  }, [assignments, search, semesterFilter, approvalFilter]);

  // Automatic total teaching hours per teacher
  const teacherHourSummary = useMemo(() => {
    const map = new Map<number, { name: string; totalHours: number; classes: string[]; additionalRoles: string[] }>();
    filtered.forEach((a) => {
      const cur = map.get(a.employeeId) ?? {
        name: a.employeeName ?? '-',
        totalHours: 0,
        classes: [],
        additionalRoles: [],
      };
      cur.totalHours += a.hoursPerWeek;
      if (a.className && !cur.classes.includes(a.className)) cur.classes.push(a.className);
      if (a.additionalRole && !cur.additionalRoles.includes(a.additionalRole)) {
        cur.additionalRoles.push(a.additionalRole);
      }
      map.set(a.employeeId, cur);
    });
    return Array.from(map.entries()).map(([employeeId, info]) => ({ employeeId, ...info }));
  }, [filtered]);

  const openAdd = () => {
    setEditingId(null);
    setForm({
      employeeId: employees[0]?.id ?? 4,
      subjectId: subjects[0]?.id ?? 1,
      classId: classes[0]?.id ?? 1,
      academicYear: institution.academicYear,
      semester: institution.activeSemester,
      hoursPerWeek: 4,
      scheduleDay: 'Senin',
      scheduleStart: '07:30',
      scheduleEnd: '09:00',
      additionalRole: '',
      notes: '',
    });
    setFormOpen(true);
  };

  const openEdit = (item: TeachingAssignment) => {
    setEditingId(item.id);
    setForm({
      employeeId: item.employeeId,
      subjectId: item.subjectId,
      classId: item.classId,
      academicYear: item.academicYear,
      semester: item.semester,
      hoursPerWeek: item.hoursPerWeek,
      scheduleDay: item.scheduleDay,
      scheduleStart: item.scheduleStart,
      scheduleEnd: item.scheduleEnd,
      additionalRole: item.additionalRole,
      notes: item.notes,
    });
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId) {
        await api.put(`/api/teaching-assignments/${editingId}`, form);
        onNotify('success', 'Pembagian tugas mengajar berhasil diperbarui.');
      } else {
        await api.post('/api/teaching-assignments', form);
        onNotify('success', 'Pembagian tugas mengajar berhasil ditambahkan.');
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan pembagian tugas.');
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async (status: 'Disetujui' | 'Revisi') => {
    if (!approveModalItem) return;
    try {
      await api.patch(`/api/teaching-assignments/${approveModalItem.id}/approve`, {
        approvalStatus: status,
        approvalNote,
      });
      onNotify('success', `Pembagian tugas berhasil ditandai ${status}.`);
      setApproveModalItem(null);
      setApprovalNote('');
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memproses persetujuan.');
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Hapus jadwal pembagian tugas ini?')) return;
    try {
      await api.delete(`/api/teaching-assignments/${id}`);
      onNotify('success', 'Pembagian tugas berhasil dihapus.');
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus tugas.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Total Teaching Hours Summary */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900">
              Rekap Total Jam Mengajar & Tugas Tambahan
            </h2>
            <p className="text-xs text-slate-500">
              Penghitungan beban kerja mingguan otomatis berdasarkan penugasan aktif
            </p>
          </div>
          <Clock className="w-4 h-4 text-[#0F2744]" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {teacherHourSummary.length === 0 ? (
            <p className="text-xs text-slate-500 col-span-4 py-2">Belum ada beban mengajar tercatat.</p>
          ) : (
            teacherHourSummary.map((item) => (
              <div
                key={item.employeeId}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-900 truncate">{item.name}</p>
                  <span className="text-xs font-bold font-mono-num text-[#0F2744] whitespace-nowrap">
                    {item.totalHours} JP/mg
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 truncate">
                  Kelas: {item.classes.join(', ') || '-'}
                </p>
                {item.additionalRoles.length > 0 && (
                  <p className="text-[11px] text-blue-700 mt-0.5 truncate">
                    Tugas: {item.additionalRoles.join(', ')}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Filters & Action Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari guru, mapel, kelas..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>

          <select
            value={semesterFilter}
            onChange={(e) => setSemesterFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="Semua">Semua Semester</option>
            <option value="Ganjil">Semester Ganjil</option>
            <option value="Genap">Semester Genap</option>
          </select>

          <select
            value={approvalFilter}
            onChange={(e) => setApprovalFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="Semua">Semua Persetujuan</option>
            <option value="Disetujui">Disetujui</option>
            <option value="Menunggu Persetujuan">Menunggu Persetujuan</option>
            <option value="Revisi">Revisi</option>
          </select>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F2744] hover:bg-[#163A63] rounded-lg cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Pembagian Tugas
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="py-3 px-4">Guru Pengampu</th>
                <th className="py-3 px-4">Mata Pelajaran & Kelas</th>
                <th className="py-3 px-4">Jadwal Pelajaran</th>
                <th className="py-3 px-4 text-right">Jam/Minggu</th>
                <th className="py-3 px-4">Tugas Tambahan</th>
                <th className="py-3 px-4">Persetujuan Kepsek</th>
                {(canEdit || canApprove) && <th className="py-3 px-4 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    Memuat pembagian tugas...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    Tidak ada pembagian tugas mengajar.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{item.employeeName}</p>
                      <p className="text-[11px] text-slate-500 font-mono-num">
                        {item.academicYear} · {item.semester}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-800">{item.subjectName}</p>
                      <p className="text-[11px] text-slate-500">
                        {item.className} ({item.roomName})
                      </p>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-medium text-slate-800">{item.scheduleDay}</p>
                      <p className="text-[11px] text-slate-500 font-mono-num">
                        {item.scheduleStart} – {item.scheduleEnd}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-bold text-slate-900">
                      {item.hoursPerWeek} JP
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-slate-700">{item.additionalRole || '-'}</p>
                    </td>
                    <td className="py-3 px-4">
                      <StatusLabel
                        status={item.approvalStatus}
                        tone={
                          item.approvalStatus === 'Disetujui'
                            ? 'success'
                            : item.approvalStatus === 'Revisi'
                              ? 'danger'
                              : 'warning'
                        }
                      />
                      {item.approvalNote && (
                        <p className="text-[11px] text-slate-500 mt-1 max-w-[180px] truncate">
                          {item.approvalNote}
                        </p>
                      )}
                    </td>
                    {(canEdit || canApprove) && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {canApprove && (
                            <button
                              type="button"
                              onClick={() => {
                                setApproveModalItem(item);
                                setApprovalNote(item.approvalNote || '');
                              }}
                              className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-md cursor-pointer"
                              title="Persetujuan Kepala Sekolah"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                          )}
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEdit(item)}
                                className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-md cursor-pointer"
                                title="Edit Jadwal"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(item.id)}
                                className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                                title="Hapus Jadwal"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? 'Edit Pembagian Tugas Mengajar' : 'Tambah Pembagian Tugas Mengajar'}
        maxWidth="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Guru Pengampu</label>
              <select
                required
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Mata Pelajaran</label>
              <select
                value={form.subjectId}
                onChange={(e) => setForm((p) => ({ ...p, subjectId: Number(e.target.value) }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Kelas</label>
              <select
                value={form.classId}
                onChange={(e) => setForm((p) => ({ ...p, classId: Number(e.target.value) }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name} ({cls.roomName})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tahun Ajaran</label>
              <input
                type="text"
                value={form.academicYear}
                onChange={(e) => setForm((p) => ({ ...p, academicYear: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Semester</label>
              <select
                value={form.semester}
                onChange={(e) => setForm((p) => ({ ...p, semester: e.target.value as 'Ganjil' | 'Genap' }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Hari Mengajar</label>
              <select
                value={form.scheduleDay}
                onChange={(e) =>
                  setForm((p) => ({ ...p, scheduleDay: e.target.value as TeachingAssignment['scheduleDay'] }))
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'].map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Jam Mengajar / Minggu (JP)</label>
              <input
                type="number"
                min={1}
                max={40}
                value={form.hoursPerWeek}
                onChange={(e) => setForm((p) => ({ ...p, hoursPerWeek: Number(e.target.value) }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Jam Mulai</label>
              <input
                type="time"
                value={form.scheduleStart}
                onChange={(e) => setForm((p) => ({ ...p, scheduleStart: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Jam Selesai</label>
              <input
                type="time"
                value={form.scheduleEnd}
                onChange={(e) => setForm((p) => ({ ...p, scheduleEnd: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Tugas Tambahan</label>
              <input
                type="text"
                placeholder="Contoh: Wali Kelas XI-MIPA-1 / Kepala Lab / Pembina OSIS"
                value={form.additionalRole}
                onChange={(e) => setForm((p) => ({ ...p, additionalRole: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Catatan</label>
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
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
              {saving ? 'Menyimpan...' : 'Simpan Tugas Mengajar'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Principal Approval Modal */}
      <Modal
        open={Boolean(approveModalItem)}
        onClose={() => setApproveModalItem(null)}
        title="Persetujuan Kepala Sekolah"
        subtitle={approveModalItem ? `${approveModalItem.employeeName} — ${approveModalItem.subjectName} (${approveModalItem.className})` : ''}
        maxWidth="md"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Catatan Kepala Sekolah</label>
            <textarea
              rows={3}
              value={approvalNote}
              onChange={(e) => setApprovalNote(e.target.value)}
              placeholder="Berikan catatan persetujuan atau arahan revisi..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => handleApprove('Revisi')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Minta Revisi
            </button>
            <button
              type="button"
              onClick={() => handleApprove('Disetujui')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Setujui Penugasan
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
