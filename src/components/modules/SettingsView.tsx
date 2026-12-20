import React, { useState } from 'react';
import { Building2, Plus, Trash2, Save, Upload, RotateCcw } from 'lucide-react';
import { api } from '../../lib/api.ts';
import type { Institution, Position, SchoolClass, Subject } from '../../types/eduhr.ts';

const DEFAULT_LOGO = '/src/assets/images/eduhr_brand_emblem_1797667560725.jpg';

export const SettingsView: React.FC<{
  institution: Institution;
  positions: Position[];
  subjects: Subject[];
  classes: SchoolClass[];
  onRefreshMeta: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ institution, positions, subjects, classes, onRefreshMeta, onNotify }) => {
  const [instForm, setInstForm] = useState<Institution>({ ...institution });
  const [savingInst, setSavingInst] = useState(false);

  const [newPos, setNewPos] = useState({
    code: '',
    name: '',
    category: 'Tenaga Pendidik' as 'Tenaga Pendidik' | 'Tenaga Kependidikan',
  });
  const [newSubj, setNewSubj] = useState({
    code: '',
    name: '',
    groupName: 'Kelompok A (Wajib)',
    minHoursPerWeek: 4,
  });
  const [newClass, setNewClass] = useState({
    name: '',
    gradeLevel: 'Kelas X',
    roomName: '',
  });

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_500_000) {
      onNotify('error', 'Ukuran logo maksimal 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setInstForm((p) => ({ ...p, logoUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveInstitution = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingInst(true);
    try {
      await api.put('/api/settings/institution', instForm);
      await onRefreshMeta();
      onNotify('success', 'Identitas dan konfigurasi lembaga berhasil disimpan.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSavingInst(false);
    }
  };

  const handleAddPosition = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/api/settings/positions', newPos);
      setNewPos({ code: '', name: '', category: 'Tenaga Pendidik' });
      await onRefreshMeta();
      onNotify('success', 'Jabatan baru berhasil ditambahkan.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menambah jabatan.');
    }
  };

  const handleDeletePosition = async (id: number) => {
    try {
      await api.delete(`/api/settings/positions/${id}`);
      await onRefreshMeta();
      onNotify('success', 'Jabatan dihapus.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus jabatan.');
    }
  };

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/api/settings/subjects', newSubj);
      setNewSubj({ code: '', name: '', groupName: 'Kelompok A (Wajib)', minHoursPerWeek: 4 });
      await onRefreshMeta();
      onNotify('success', 'Mata pelajaran baru berhasil ditambahkan.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menambah mata pelajaran.');
    }
  };

  const handleDeleteSubject = async (id: number) => {
    try {
      await api.delete(`/api/settings/subjects/${id}`);
      await onRefreshMeta();
      onNotify('success', 'Mata pelajaran dihapus.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus mata pelajaran.');
    }
  };

  const handleAddClass = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/api/settings/classes', newClass);
      setNewClass({ name: '', gradeLevel: 'Kelas X', roomName: '' });
      await onRefreshMeta();
      onNotify('success', 'Kelas baru berhasil ditambahkan.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menambah kelas.');
    }
  };

  const handleDeleteClass = async (id: number) => {
    try {
      await api.delete(`/api/settings/classes/${id}`);
      await onRefreshMeta();
      onNotify('success', 'Kelas dihapus.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus kelas.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Institution Identity Card */}
      <form onSubmit={handleSaveInstitution} className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <Building2 className="w-5 h-5 text-[#0F2744]" />
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Identitas Lembaga Pendidikan & Jam Operasional
              </h2>
              <p className="text-xs text-slate-500">
                Informasi ini digunakan pada kop laporan PDF/Excel dan acuan keterlambatan presensi
              </p>
            </div>
          </div>
          <button
            type="submit"
            disabled={savingInst}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F2744] hover:bg-[#163A63] rounded-lg cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {savingInst ? 'Menyimpan...' : 'Simpan Identitas'}
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-4 border-b border-slate-100">
          <img
            src={instForm.logoUrl || DEFAULT_LOGO}
            alt="Logo Lembaga"
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-xl object-cover border border-slate-200 bg-white p-1 shrink-0"
          />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-slate-900">Logo Sekolah / Madrasah</p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Unggah logo lembaga Anda agar tampil pada sidebar dan kop laporan (PNG/JPG/WebP, maks. 1.5 MB).
            </p>
            <div className="flex flex-wrap items-center gap-2 mt-2.5">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Ganti Logo
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
              </label>
              {instForm.logoUrl !== DEFAULT_LOGO && (
                <button
                  type="button"
                  onClick={() => setInstForm((p) => ({ ...p, logoUrl: DEFAULT_LOGO }))}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Gunakan Logo EduHR
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Nama Sekolah / Madrasah</label>
            <input
              type="text"
              required
              placeholder="Contoh: SMA / SMK / MA / SMP / MTs / SD Negeri ..."
              value={instForm.name}
              onChange={(e) => setInstForm((p) => ({ ...p, name: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">NPSN</label>
            <input
              type="text"
              value={instForm.npsn}
              onChange={(e) => setInstForm((p) => ({ ...p, npsn: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Kepala Sekolah / Madrasah</label>
            <input
              type="text"
              value={instForm.principalName}
              onChange={(e) => setInstForm((p) => ({ ...p, principalName: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Akreditasi</label>
            <input
              type="text"
              value={instForm.accreditation}
              onChange={(e) => setInstForm((p) => ({ ...p, accreditation: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email Resmi</label>
            <input
              type="email"
              value={instForm.email}
              onChange={(e) => setInstForm((p) => ({ ...p, email: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Telepon</label>
            <input
              type="text"
              value={instForm.phone}
              onChange={(e) => setInstForm((p) => ({ ...p, phone: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Tahun Ajaran Aktif</label>
            <input
              type="text"
              value={instForm.academicYear}
              onChange={(e) => setInstForm((p) => ({ ...p, academicYear: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Semester Aktif</label>
            <select
              value={instForm.activeSemester}
              onChange={(e) =>
                setInstForm((p) => ({ ...p, activeSemester: e.target.value as 'Ganjil' | 'Genap' }))
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="Ganjil">Ganjil</option>
              <option value="Genap">Genap</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Jam Masuk Standar</label>
            <input
              type="time"
              value={instForm.workStartTime}
              onChange={(e) => setInstForm((p) => ({ ...p, workStartTime: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Jam Pulang Standar</label>
            <input
              type="time"
              value={instForm.workEndTime}
              onChange={(e) => setInstForm((p) => ({ ...p, workEndTime: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">Alamat Lembaga</label>
            <input
              type="text"
              value={instForm.address}
              onChange={(e) => setInstForm((p) => ({ ...p, address: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>
      </form>

      {/* Master Data Tables Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Master Jabatan */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <h3 className="font-display text-sm font-bold text-slate-900">Master Jabatan ({positions.length})</h3>
          <form onSubmit={handleAddPosition} className="space-y-2">
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                required
                placeholder="Kode"
                value={newPos.code}
                onChange={(e) => setNewPos((p) => ({ ...p, code: e.target.value }))}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                required
                placeholder="Nama Jabatan"
                value={newPos.name}
                onChange={(e) => setNewPos((p) => ({ ...p, name: e.target.value }))}
                className="col-span-2 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex gap-2">
              <select
                value={newPos.category}
                onChange={(e) =>
                  setNewPos((p) => ({
                    ...p,
                    category: e.target.value as 'Tenaga Pendidik' | 'Tenaga Kependidikan',
                  }))
                }
                className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="Tenaga Pendidik">Tenaga Pendidik</option>
                <option value="Tenaga Kependidikan">Tenaga Kependidikan</option>
              </select>
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F2744] rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah
              </button>
            </div>
          </form>

          <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto text-xs">
            {positions.map((pos) => (
              <div key={pos.id} className="py-2 flex items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900">{pos.name}</p>
                  <p className="text-[11px] text-slate-500">
                    {pos.code} · {pos.category}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeletePosition(pos.id)}
                  className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
                  aria-label="Hapus jabatan"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Master Mata Pelajaran */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <h3 className="font-display text-sm font-bold text-slate-900">Master Mata Pelajaran ({subjects.length})</h3>
          <form onSubmit={handleAddSubject} className="space-y-2">
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                required
                placeholder="Kode"
                value={newSubj.code}
                onChange={(e) => setNewSubj((p) => ({ ...p, code: e.target.value }))}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                required
                placeholder="Nama Mapel"
                value={newSubj.name}
                onChange={(e) => setNewSubj((p) => ({ ...p, name: e.target.value }))}
                className="col-span-2 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Kelompok"
                value={newSubj.groupName}
                onChange={(e) => setNewSubj((p) => ({ ...p, groupName: e.target.value }))}
                className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F2744] rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah
              </button>
            </div>
          </form>

          <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto text-xs">
            {subjects.map((sub) => (
              <div key={sub.id} className="py-2 flex items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900">{sub.name}</p>
                  <p className="text-[11px] text-slate-500">
                    {sub.code} · {sub.groupName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteSubject(sub.id)}
                  className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
                  aria-label="Hapus mata pelajaran"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Master Kelas */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <h3 className="font-display text-sm font-bold text-slate-900">Master Kelas ({classes.length})</h3>
          <form onSubmit={handleAddClass} className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                placeholder="Nama Kelas (X-C)"
                value={newClass.name}
                onChange={(e) => setNewClass((p) => ({ ...p, name: e.target.value }))}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                required
                placeholder="Tingkat (Kelas X)"
                value={newClass.gradeLevel}
                onChange={(e) => setNewClass((p) => ({ ...p, gradeLevel: e.target.value }))}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Ruang Kelas"
                value={newClass.roomName}
                onChange={(e) => setNewClass((p) => ({ ...p, roomName: e.target.value }))}
                className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F2744] rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah
              </button>
            </div>
          </form>

          <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto text-xs">
            {classes.map((cls) => (
              <div key={cls.id} className="py-2 flex items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900">{cls.name}</p>
                  <p className="text-[11px] text-slate-500">
                    {cls.gradeLevel} · {cls.roomName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteClass(cls.id)}
                  className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
                  aria-label="Hapus kelas"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
