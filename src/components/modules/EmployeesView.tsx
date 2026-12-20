import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Download,
  FileText,
  Pencil,
  Trash2,
  Eye,
  Mail,
  Phone,
  MapPin,
} from 'lucide-react';
import { api } from '../../lib/api.ts';
import { exportToExcel, exportToPdf, formatDateId } from '../../lib/export.ts';
import type {
  AuthUser,
  Employee,
  EmployeeDocument,
  Institution,
  Position,
  Subject,
} from '../../types/eduhr.ts';
import { Avatar, Modal, Pagination, StatusLabel } from '../ui/Primitives.tsx';

const EMPTY_FORM: Partial<Employee> = {
  nipNuptk: '',
  fullName: '',
  nik: '',
  birthPlace: '',
  birthDate: '',
  gender: 'Laki-laki',
  address: '',
  phone: '',
  email: '',
  lastEducation: 'S1 Pendidikan',
  positionId: 4,
  employmentStatus: 'GTY',
  staffCategory: 'Tenaga Pendidik',
  subjectId: 1,
  joinDate: new Date().toISOString().slice(0, 10),
  status: 'Aktif',
  photoUrl: '',
};

export const EmployeesView: React.FC<{
  user: AuthUser;
  institution: Institution;
  positions: Position[];
  subjects: Subject[];
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ user, institution, positions, subjects, onNotify }) => {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [documents, setDocuments] = useState<EmployeeDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Semua');
  const [statusFilter, setStatusFilter] = useState('Semua');
  const [employmentFilter, setEmploymentFilter] = useState('Semua');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<Partial<Employee>>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [detailEmployee, setDetailEmployee] = useState<Employee | null>(null);

  const canManage = ['SUPER_ADMIN', 'OPERATOR_TU'].includes(user.roleCode);
  const isGuru = user.roleCode === 'GURU';

  const loadData = async () => {
    setLoading(true);
    try {
      const [empRes, docRes] = await Promise.all([
        api.get<{ employees: Employee[] }>('/api/employees'),
        api.get<{ documents: EmployeeDocument[] }>('/api/documents'),
      ]);
      setEmployees(empRes.employees);
      setDocuments(docRes.documents);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memuat data pegawai.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filtered = useMemo(() => {
    return employees.filter((e) => {
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        e.fullName.toLowerCase().includes(q) ||
        e.nipNuptk.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q) ||
        (e.positionName ?? '').toLowerCase().includes(q);
      const matchCat = categoryFilter === 'Semua' || e.staffCategory === categoryFilter;
      const matchStat = statusFilter === 'Semua' || e.status === statusFilter;
      const matchEmp = employmentFilter === 'Semua' || e.employmentStatus === employmentFilter;
      return matchSearch && matchCat && matchStat && matchEmp;
    });
  }, [employees, search, categoryFilter, statusFilter, employmentFilter]);

  const pageSize = 8;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openAdd = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      positionId: positions[0]?.id ?? 4,
      subjectId: subjects[0]?.id ?? 1,
    });
    setFormOpen(true);
  };

  const openEdit = (emp: Employee) => {
    setEditingId(emp.id);
    setForm({ ...emp });
    setFormOpen(true);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_500_000) {
      onNotify('error', 'Ukuran foto maksimal 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({ ...prev, photoUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.fullName?.trim() || !form.email?.trim()) {
      onNotify('error', 'Nama lengkap dan email wajib diisi.');
      return;
    }
    setSaving(true);
    try {
      if (editingId) {
        await api.put(`/api/employees/${editingId}`, form);
        onNotify('success', 'Data pegawai berhasil diperbarui.');
      } else {
        await api.post('/api/employees', form);
        onNotify('success', 'Pegawai baru berhasil ditambahkan.');
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan data pegawai.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (emp: Employee) => {
    if (!window.confirm(`Hapus data pegawai ${emp.fullName}?`)) return;
    try {
      await api.delete(`/api/employees/${emp.id}`);
      onNotify('success', `Data pegawai ${emp.fullName} berhasil dihapus.`);
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus pegawai.');
    }
  };

  const handleExportExcel = () => {
    exportToExcel(
      'Data_Pegawai_EduHR.xlsx',
      'Data Pegawai',
      [
        { header: 'NIP / NUPTK', key: 'nipNuptk' },
        { header: 'Nama Lengkap', key: 'fullName' },
        { header: 'NIK', key: 'nik' },
        { header: 'Kategori', key: 'staffCategory' },
        { header: 'Jabatan', key: 'positionName' },
        { header: 'Mata Pelajaran', key: 'subjectName' },
        { header: 'Status Kepegawaian', key: 'employmentStatus' },
        { header: 'Pendidikan Terakhir', key: 'lastEducation' },
        { header: 'Email', key: 'email' },
        { header: 'Telepon', key: 'phone' },
        { header: 'Status Aktif', key: 'status' },
      ],
      filtered as unknown as Record<string, unknown>[],
    );
    onNotify('success', 'File Excel data pegawai berhasil diunduh.');
  };

  const handleExportPdf = () => {
    exportToPdf({
      title: 'Daftar Data Pegawai (Tenaga Pendidik & Kependidikan)',
      subtitle: `Total Data: ${filtered.length} pegawai · Filter Status: ${statusFilter}`,
      institution,
      headers: ['NIP / NUPTK', 'Nama Lengkap', 'Jabatan', 'Kategori', 'Status Pegawai', 'Aktif'],
      rows: filtered.map((e) => [
        e.nipNuptk || '-',
        e.fullName,
        e.positionName || '-',
        e.staffCategory,
        e.employmentStatus,
        e.status,
      ]),
      filename: 'Data_Pegawai_EduHR.pdf',
    });
    onNotify('success', 'File PDF data pegawai berhasil diunduh.');
  };

  // Dedicated personal profile card view for Guru role
  if (isGuru) {
    const me = employees[0];
    if (loading) {
      return <div className="bg-white rounded-xl border border-slate-200 p-8 animate-pulse h-64" />;
    }
    if (!me) {
      return (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          Profil pegawai belum ditautkan dengan akun Anda. Hubungi Operator TU atau Super Admin.
        </div>
      );
    }
    const myDocs = documents.filter((d) => d.employeeId === me.id);
    return (
      <div className="space-y-6">
        <div className="bg-white rounded-xl border border-slate-200 p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100">
            <div className="flex items-center gap-4">
              <Avatar src={me.photoUrl} name={me.fullName} size="xl" />
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">{me.fullName}</h2>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1">
                  <span>{me.positionName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{me.employmentStatus}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">NIP/NUPTK: {me.nipNuptk || '-'}</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => openEdit(me)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F2744] text-white text-xs font-semibold hover:bg-[#163A63] cursor-pointer self-start"
            >
              <Pencil className="w-3.5 h-3.5" />
              Perbarui Kontak Pribadi
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 mt-6 text-sm">
            <div>
              <span className="text-xs text-slate-500">NIK</span>
              <p className="font-medium text-slate-900 font-mono-num mt-0.5">{me.nik || '-'}</p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Tempat, Tanggal Lahir</span>
              <p className="font-medium text-slate-900 mt-0.5">
                {me.birthPlace || '-'}, {formatDateId(me.birthDate)}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Pendidikan Terakhir</span>
              <p className="font-medium text-slate-900 mt-0.5">{me.lastEducation}</p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Mata Pelajaran Utama</span>
              <p className="font-medium text-slate-900 mt-0.5">{me.subjectName || '-'}</p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Tanggal Mulai Bekerja</span>
              <p className="font-medium text-slate-900 mt-0.5">{formatDateId(me.joinDate)}</p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Status Kepegawaian</span>
              <div className="mt-1">
                <StatusLabel status={`${me.employmentStatus} · ${me.status}`} tone="success" />
              </div>
            </div>
            <div>
              <span className="text-xs text-slate-500">Email</span>
              <p className="font-medium text-slate-900 mt-0.5 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-slate-400" />
                {me.email}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Nomor Telepon</span>
              <p className="font-medium text-slate-900 font-mono-num mt-0.5 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-slate-400" />
                {me.phone || '-'}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Alamat Domisili</span>
              <p className="font-medium text-slate-900 mt-0.5 flex items-start gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-1" />
                <span>{me.address || '-'}</span>
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6">
          <h3 className="font-display text-sm font-bold text-slate-900 mb-3">
            Dokumen Pendukung Pribadi ({myDocs.length})
          </h3>
          <div className="divide-y divide-slate-100">
            {myDocs.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">Belum ada dokumen pendukung pribadi.</p>
            ) : (
              myDocs.map((doc) => (
                <div key={doc.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{doc.title}</p>
                    <p className="text-xs text-slate-500">
                      {doc.category} · No: {doc.documentNumber} · {formatDateId(doc.issueDate)}
                    </p>
                  </div>
                  <StatusLabel status={doc.accessLevel} tone="info" />
                </div>
              ))
            )}
          </div>
        </div>

        {/* Limited Contact Edit Modal for Guru */}
        <Modal
          open={formOpen}
          onClose={() => setFormOpen(false)}
          title="Perbarui Kontak Pribadi"
          maxWidth="md"
        >
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nomor Telepon</label>
              <input
                type="text"
                value={form.phone ?? ''}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Alamat Lengkap</label>
              <textarea
                rows={3}
                value={form.address ?? ''}
                onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2744] rounded-lg hover:bg-[#163A63] cursor-pointer"
              >
                {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari nama, NIP/NUPTK, email..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2744]/20"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-700"
          >
            <option value="Semua">Semua Kategori</option>
            <option value="Tenaga Pendidik">Tenaga Pendidik</option>
            <option value="Tenaga Kependidikan">Tenaga Kependidikan</option>
          </select>

          <select
            value={employmentFilter}
            onChange={(e) => {
              setEmploymentFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-700"
          >
            <option value="Semua">Semua Status Pegawai</option>
            <option value="PNS">PNS</option>
            <option value="PPPK">PPPK</option>
            <option value="GTY">GTY</option>
            <option value="Honorer">Honorer</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-700"
          >
            <option value="Semua">Semua Status Aktif</option>
            <option value="Aktif">Aktif</option>
            <option value="Cuti">Cuti</option>
            <option value="Tidak Aktif">Tidak Aktif</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            PDF
          </button>
          {canManage && (
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F2744] hover:bg-[#163A63] rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Pegawai
            </button>
          )}
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="py-3 px-4">Pegawai</th>
                <th className="py-3 px-4">NIP / NUPTK</th>
                <th className="py-3 px-4">Jabatan & Mapel</th>
                <th className="py-3 px-4">Kepegawaian</th>
                <th className="py-3 px-4">Kontak</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    Memuat data pegawai...
                  </td>
                </tr>
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    Tidak ada data pegawai yang sesuai dengan filter.
                  </td>
                </tr>
              ) : (
                paginated.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <Avatar src={emp.photoUrl} name={emp.fullName} size="md" />
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate max-w-[200px]">
                            {emp.fullName}
                          </p>
                          <p className="text-[11px] text-slate-500">{emp.staffCategory}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono-num text-slate-700 whitespace-nowrap">
                      {emp.nipNuptk || '-'}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-800">{emp.positionName}</p>
                      {emp.subjectName && (
                        <p className="text-[11px] text-slate-500">{emp.subjectName}</p>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-medium text-slate-800">{emp.employmentStatus}</span>
                      <p className="text-[11px] text-slate-500">{emp.lastEducation}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-slate-700 truncate max-w-[170px]">{emp.email}</p>
                      <p className="text-[11px] text-slate-500 font-mono-num">{emp.phone || '-'}</p>
                    </td>
                    <td className="py-3 px-4">
                      <StatusLabel
                        status={emp.status}
                        tone={
                          emp.status === 'Aktif'
                            ? 'success'
                            : emp.status === 'Cuti'
                              ? 'warning'
                              : 'danger'
                        }
                      />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailEmployee(emp)}
                          className="p-1.5 text-slate-500 hover:text-[#0F2744] hover:bg-slate-100 rounded-md cursor-pointer"
                          title="Detail Pegawai"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(emp)}
                              className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-md cursor-pointer"
                              title="Edit Pegawai"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(emp)}
                              className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                              title="Hapus Pegawai"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          page={page}
          totalPages={totalPages}
          totalItems={filtered.length}
          onPageChange={setPage}
        />
      </div>

      {/* Add/Edit Employee Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? 'Edit Data Pegawai' : 'Tambah Data Pegawai Baru'}
        subtitle="Lengkapi biodata, jabatan, status kepegawaian, dan kontak pegawai"
        maxWidth="xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Nama Lengkap & Gelar *</label>
              <input
                type="text"
                required
                value={form.fullName ?? ''}
                onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">NIP / NUPTK</label>
              <input
                type="text"
                value={form.nipNuptk ?? ''}
                onChange={(e) => setForm((p) => ({ ...p, nipNuptk: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">NIK</label>
              <input
                type="text"
                value={form.nik ?? ''}
                onChange={(e) => setForm((p) => ({ ...p, nik: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tempat Lahir</label>
              <input
                type="text"
                value={form.birthPlace ?? ''}
                onChange={(e) => setForm((p) => ({ ...p, birthPlace: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal Lahir</label>
              <input
                type="date"
                value={form.birthDate ?? ''}
                onChange={(e) => setForm((p) => ({ ...p, birthDate: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Jenis Kelamin</label>
              <select
                value={form.gender ?? 'Laki-laki'}
                onChange={(e) => setForm((p) => ({ ...p, gender: e.target.value as 'Laki-laki' | 'Perempuan' }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Laki-laki">Laki-laki</option>
                <option value="Perempuan">Perempuan</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Pendidikan Terakhir</label>
              <input
                type="text"
                value={form.lastEducation ?? ''}
                onChange={(e) => setForm((p) => ({ ...p, lastEducation: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email *</label>
              <input
                type="email"
                required
                value={form.email ?? ''}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nomor Telepon</label>
              <input
                type="text"
                value={form.phone ?? ''}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Kategori SDM</label>
              <select
                value={form.staffCategory ?? 'Tenaga Pendidik'}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    staffCategory: e.target.value as Employee['staffCategory'],
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Tenaga Pendidik">Tenaga Pendidik</option>
                <option value="Tenaga Kependidikan">Tenaga Kependidikan</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Jabatan</label>
              <select
                value={form.positionId ?? ''}
                onChange={(e) => setForm((p) => ({ ...p, positionId: Number(e.target.value) }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {positions.map((pos) => (
                  <option key={pos.id} value={pos.id}>
                    {pos.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status Kepegawaian</label>
              <select
                value={form.employmentStatus ?? 'GTY'}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    employmentStatus: e.target.value as Employee['employmentStatus'],
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="PNS">PNS</option>
                <option value="PPPK">PPPK</option>
                <option value="GTY">GTY</option>
                <option value="Honorer">Honorer</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Mata Pelajaran (Pendidik)</label>
              <select
                disabled={form.staffCategory === 'Tenaga Kependidikan'}
                value={form.subjectId ?? ''}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    subjectId: e.target.value ? Number(e.target.value) : null,
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
              >
                <option value="">Tidak ada / Non-Mapel</option>
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal Mulai Bekerja</label>
              <input
                type="date"
                value={form.joinDate ?? ''}
                onChange={(e) => setForm((p) => ({ ...p, joinDate: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status Aktif</label>
              <select
                value={form.status ?? 'Aktif'}
                onChange={(e) =>
                  setForm((p) => ({ ...p, status: e.target.value as Employee['status'] }))
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Aktif">Aktif</option>
                <option value="Cuti">Cuti</option>
                <option value="Tidak Aktif">Tidak Aktif</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Alamat Lengkap</label>
              <textarea
                rows={2}
                value={form.address ?? ''}
                onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Foto Profil (Opsional)</label>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handlePhotoUpload}
                className="text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-slate-300 file:text-xs file:font-semibold file:bg-slate-50 hover:file:bg-slate-100"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2744] rounded-lg hover:bg-[#163A63] cursor-pointer"
            >
              {saving ? 'Menyimpan...' : 'Simpan Data Pegawai'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Detail Modal */}
      <Modal
        open={Boolean(detailEmployee)}
        onClose={() => setDetailEmployee(null)}
        title="Detail Informasi Pegawai"
        maxWidth="xl"
      >
        {detailEmployee && (
          <div className="space-y-6">
            <div className="flex items-center gap-4 pb-4 border-b border-slate-200">
              <Avatar src={detailEmployee.photoUrl} name={detailEmployee.fullName} size="xl" />
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  {detailEmployee.fullName}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  {detailEmployee.positionName} · {detailEmployee.staffCategory} · {detailEmployee.employmentStatus}
                </p>
                <div className="mt-2">
                  <StatusLabel
                    status={detailEmployee.status}
                    tone={detailEmployee.status === 'Aktif' ? 'success' : 'warning'}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-slate-500">NIP / NUPTK</span>
                <p className="font-semibold text-slate-900 font-mono-num mt-0.5">{detailEmployee.nipNuptk || '-'}</p>
              </div>
              <div>
                <span className="text-slate-500">NIK</span>
                <p className="font-semibold text-slate-900 font-mono-num mt-0.5">{detailEmployee.nik || '-'}</p>
              </div>
              <div>
                <span className="text-slate-500">Tempat & Tanggal Lahir</span>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {detailEmployee.birthPlace || '-'}, {formatDateId(detailEmployee.birthDate)}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Jenis Kelamin</span>
                <p className="font-semibold text-slate-900 mt-0.5">{detailEmployee.gender}</p>
              </div>
              <div>
                <span className="text-slate-500">Email</span>
                <p className="font-semibold text-slate-900 mt-0.5">{detailEmployee.email}</p>
              </div>
              <div>
                <span className="text-slate-500">Nomor Telepon</span>
                <p className="font-semibold text-slate-900 font-mono-num mt-0.5">{detailEmployee.phone || '-'}</p>
              </div>
              <div>
                <span className="text-slate-500">Pendidikan Terakhir</span>
                <p className="font-semibold text-slate-900 mt-0.5">{detailEmployee.lastEducation}</p>
              </div>
              <div>
                <span className="text-slate-500">Mata Pelajaran / Mulai Bekerja</span>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {detailEmployee.subjectName || 'Non-Mapel'} · {formatDateId(detailEmployee.joinDate)}
                </p>
              </div>
              <div className="sm:col-span-2">
                <span className="text-slate-500">Alamat</span>
                <p className="font-semibold text-slate-900 mt-0.5">{detailEmployee.address || '-'}</p>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200">
              <h4 className="text-xs font-bold text-slate-900 mb-2">
                Dokumen Pendukung Terkait
              </h4>
              {documents.filter((d) => d.employeeId === detailEmployee.id).length === 0 ? (
                <p className="text-xs text-slate-500">Belum ada dokumen tersimpan untuk pegawai ini.</p>
              ) : (
                <div className="space-y-2">
                  {documents
                    .filter((d) => d.employeeId === detailEmployee.id)
                    .map((doc) => (
                      <div
                        key={doc.id}
                        className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 bg-slate-50/60 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">{doc.title}</p>
                          <p className="text-slate-500">
                            {doc.category} · {doc.documentNumber}
                          </p>
                        </div>
                        <StatusLabel status={doc.accessLevel} tone="info" />
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
