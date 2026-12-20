import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Download, Trash2, Search, Lock, FileText } from 'lucide-react';
import { api } from '../../lib/api.ts';
import { formatDateId } from '../../lib/export.ts';
import type {
  AuthUser,
  DocumentAccessLevel,
  DocumentCategory,
  Employee,
  EmployeeDocument,
} from '../../types/eduhr.ts';
import { Modal, StatusLabel } from '../ui/Primitives.tsx';

export const DocumentsView: React.FC<{
  user: AuthUser;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ user, onNotify }) => {
  const [documents, setDocuments] = useState<EmployeeDocument[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Semua');

  const [uploadOpen, setUploadOpen] = useState(false);
  const [form, setForm] = useState({
    employeeId: user.employeeId ?? 4,
    title: '',
    category: 'SK Pengangkatan' as DocumentCategory,
    documentNumber: '',
    issueDate: new Date().toISOString().slice(0, 10),
    accessLevel: 'Pribadi & Pimpinan' as DocumentAccessLevel,
    fileName: '',
    fileType: 'application/pdf',
    fileSize: 0,
    fileDataUrl: '',
  });

  const canManageAccess = ['SUPER_ADMIN', 'OPERATOR_TU', 'KEPALA_SEKOLAH'].includes(user.roleCode);
  const canDelete = ['SUPER_ADMIN', 'OPERATOR_TU'].includes(user.roleCode);

  const loadData = async () => {
    setLoading(true);
    try {
      const [docRes, empRes] = await Promise.all([
        api.get<{ documents: EmployeeDocument[] }>('/api/documents'),
        api.get<{ employees: Employee[] }>('/api/employees'),
      ]);
      setDocuments(docRes.documents);
      setEmployees(empRes.employees);
      if (empRes.employees[0] && user.roleCode !== 'GURU') {
        setForm((p) => ({ ...p, employeeId: empRes.employees[0].id }));
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memuat dokumen kepegawaian.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filtered = useMemo(() => {
    return documents.filter((d) => {
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        d.title.toLowerCase().includes(q) ||
        d.documentNumber.toLowerCase().includes(q) ||
        (d.employeeName ?? '').toLowerCase().includes(q);
      const matchCat = categoryFilter === 'Semua' || d.category === categoryFilter;
      return matchSearch && matchCat;
    });
  }, [documents, search, categoryFilter]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2_500_000) {
      onNotify('error', 'Ukuran file maksimal 2.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((p) => ({
          ...p,
          fileName: file.name,
          fileType: file.type || 'application/pdf',
          fileSize: file.size,
          fileDataUrl: reader.result as string,
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/api/documents', form);
      onNotify('success', 'Dokumen kepegawaian berhasil diarsipkan.');
      setUploadOpen(false);
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan dokumen.');
    }
  };

  const handleChangeAccess = async (doc: EmployeeDocument, accessLevel: DocumentAccessLevel) => {
    try {
      await api.put(`/api/documents/${doc.id}`, { accessLevel });
      onNotify('success', `Hak akses dokumen diubah menjadi ${accessLevel}.`);
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengubah hak akses.');
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Hapus dokumen arsip ini secara permanen?')) return;
    try {
      await api.delete(`/api/documents/${id}`);
      onNotify('success', 'Dokumen berhasil dihapus.');
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus dokumen.');
    }
  };

  const handleDownload = (doc: EmployeeDocument) => {
    if (doc.fileDataUrl) {
      const a = document.createElement('a');
      a.href = doc.fileDataUrl;
      a.download = doc.fileName || `${doc.title}.pdf`;
      a.click();
      return;
    }
    // Generate clean metadata summary file for archived entries without an uploaded file
    const content = [
      'ARSIP DOKUMEN KEPEGAWAIAN EDUHR',
      '================================',
      `Judul Dokumen : ${doc.title}`,
      `Kategori      : ${doc.category}`,
      `Nomor Dokumen : ${doc.documentNumber}`,
      `Pemilik       : ${doc.employeeName ?? '-'}`,
      `Tanggal Terbit: ${doc.issueDate}`,
      `Hak Akses     : ${doc.accessLevel}`,
      `Nama Berkas   : ${doc.fileName}`,
    ].join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.fileName.replace(/\.[^.]+$/, '')}_ringkasan.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari judul, nomor SK, pegawai..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="Semua">Semua Kategori</option>
            <option value="SK Pengangkatan">SK Pengangkatan</option>
            <option value="Ijazah">Ijazah</option>
            <option value="Sertifikat Pelatihan">Sertifikat Pelatihan</option>
            <option value="Surat Tugas">Surat Tugas</option>
            <option value="Dokumen Penilaian">Dokumen Penilaian</option>
            <option value="Arsip Digital">Arsip Digital</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => setUploadOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F2744] hover:bg-[#163A63] rounded-lg cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Unggah Dokumen
        </button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="py-3 px-4">Dokumen</th>
                <th className="py-3 px-4">Pemilik (Pegawai)</th>
                <th className="py-3 px-4">Kategori & Nomor</th>
                <th className="py-3 px-4">Tanggal Terbit</th>
                <th className="py-3 px-4">Hak Akses</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    Memuat arsip dokumen...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    Tidak ada dokumen yang sesuai atau diizinkan untuk ditampilkan.
                  </td>
                </tr>
              ) : (
                filtered.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4">
                      <div className="flex items-start gap-2.5">
                        <FileText className="w-4 h-4 text-[#0F2744] shrink-0 mt-0.5" />
                        <div>
                          <p className="font-semibold text-slate-900">{doc.title}</p>
                          <p className="text-[11px] text-slate-500">
                            {doc.fileName} ({Math.round((doc.fileSize || 0) / 1024)} KB)
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-800">{doc.employeeName}</p>
                      <p className="text-[11px] text-slate-500">{doc.positionName}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-800">{doc.category}</p>
                      <p className="text-[11px] text-slate-500 font-mono-num">{doc.documentNumber}</p>
                    </td>
                    <td className="py-3 px-4 font-mono-num text-slate-700 whitespace-nowrap">
                      {formatDateId(doc.issueDate)}
                    </td>
                    <td className="py-3 px-4">
                      {canManageAccess ? (
                        <select
                          value={doc.accessLevel}
                          onChange={(e) =>
                            handleChangeAccess(doc, e.target.value as DocumentAccessLevel)
                          }
                          className="px-2 py-1 text-[11px] border border-slate-300 rounded-md bg-white text-slate-700"
                        >
                          <option value="Publik Internal">Publik Internal</option>
                          <option value="Pribadi & Pimpinan">Pribadi & Pimpinan</option>
                          <option value="Khusus Pimpinan/TU">Khusus Pimpinan/TU</option>
                        </select>
                      ) : (
                        <StatusLabel
                          status={doc.accessLevel}
                          tone={doc.accessLevel === 'Publik Internal' ? 'success' : 'info'}
                        />
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDownload(doc)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0F2744] bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Unduh
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDelete(doc.id)}
                            className="p-1.5 text-slate-400 hover:text-red-700 rounded-md cursor-pointer"
                            title="Hapus Dokumen"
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

      {/* Upload Document Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Unggah Arsip Dokumen Kepegawaian"
        maxWidth="lg"
      >
        <form onSubmit={handleUploadSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {user.roleCode !== 'GURU' && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Pemilik Dokumen (Pegawai)</label>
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
            )}

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Judul Dokumen *</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="Contoh: SK Pengangkatan Guru Tetap 2026"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Kategori Arsip</label>
              <select
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value as DocumentCategory }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="SK Pengangkatan">SK Pengangkatan</option>
                <option value="Ijazah">Ijazah</option>
                <option value="Sertifikat Pelatihan">Sertifikat Pelatihan</option>
                <option value="Surat Tugas">Surat Tugas</option>
                <option value="Dokumen Penilaian">Dokumen Penilaian</option>
                <option value="Arsip Digital">Arsip Digital</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nomor Dokumen</label>
              <input
                type="text"
                value={form.documentNumber}
                onChange={(e) => setForm((p) => ({ ...p, documentNumber: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal Terbit</label>
              <input
                type="date"
                value={form.issueDate}
                onChange={(e) => setForm((p) => ({ ...p, issueDate: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            {canManageAccess && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  <span className="inline-flex items-center gap-1">
                    <Lock className="w-3 h-3" /> Hak Akses Dokumen
                  </span>
                </label>
                <select
                  value={form.accessLevel}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, accessLevel: e.target.value as DocumentAccessLevel }))
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Publik Internal">Publik Internal</option>
                  <option value="Pribadi & Pimpinan">Pribadi & Pimpinan</option>
                  <option value="Khusus Pimpinan/TU">Khusus Pimpinan/TU</option>
                </select>
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Lampiran Berkas (PDF / Gambar, maks. 2.5MB)
              </label>
              <input
                type="file"
                accept=".pdf,image/png,image/jpeg,image/webp,.txt"
                onChange={handleFileChange}
                className="text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-slate-300 file:text-xs file:font-semibold file:bg-slate-50"
              />
              {form.fileName && (
                <p className="text-[11px] text-emerald-700 mt-1">Berkas dipilih: {form.fileName}</p>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setUploadOpen(false)}
              className="px-4 py-2 text-xs font-semibold border border-slate-300 rounded-lg cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2744] rounded-lg cursor-pointer"
            >
              Simpan Dokumen
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
