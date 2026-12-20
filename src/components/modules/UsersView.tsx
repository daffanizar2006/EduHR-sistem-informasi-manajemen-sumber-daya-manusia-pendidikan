import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Shield } from 'lucide-react';
import { api } from '../../lib/api.ts';
import { formatDateId } from '../../lib/export.ts';
import type { AuthUser, Employee, Role } from '../../types/eduhr.ts';
import { Avatar, Modal, StatusLabel } from '../ui/Primitives.tsx';

export const UsersView: React.FC<{
  currentUser: AuthUser;
  roles: Role[];
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ currentUser, roles, onNotify }) => {
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AuthUser | null>(null);
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    roleId: roles[3]?.id ?? 4,
    employeeId: '' as string | number,
    isActive: true,
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [uRes, eRes] = await Promise.all([
        api.get<{ users: AuthUser[] }>('/api/users'),
        api.get<{ employees: Employee[] }>('/api/employees'),
      ]);
      setUsers(uRes.users);
      setEmployees(eRes.employees);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memuat daftar pengguna.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openAdd = () => {
    setEditingUser(null);
    setForm({
      fullName: '',
      email: '',
      password: '',
      roleId: roles[3]?.id ?? 4,
      employeeId: '',
      isActive: true,
    });
    setFormOpen(true);
  };

  const openEdit = (u: AuthUser) => {
    setEditingUser(u);
    setForm({
      fullName: u.fullName,
      email: u.email,
      password: '',
      roleId: u.roleId,
      employeeId: u.employeeId ?? '',
      isActive: u.isActive,
    });
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...form,
        employeeId: form.employeeId ? Number(form.employeeId) : null,
      };
      if (editingUser) {
        await api.put(`/api/users/${editingUser.id}`, payload);
        onNotify('success', 'Akun pengguna berhasil diperbarui.');
      } else {
        await api.post('/api/users', payload);
        onNotify('success', 'Akun pengguna baru berhasil dibuat.');
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan akun pengguna.');
    }
  };

  const handleDelete = async (u: AuthUser) => {
    if (!window.confirm(`Hapus akun pengguna ${u.email}?`)) return;
    try {
      await api.delete(`/api/users/${u.id}`);
      onNotify('success', `Akun ${u.email} berhasil dihapus.`);
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus pengguna.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Roles Matrix Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {roles.map((r) => (
          <div key={r.id} className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="flex items-center gap-2 text-[#0F2744] font-semibold text-xs">
              <Shield className="w-4 h-4 shrink-0" />
              <span>{r.name}</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">{r.description}</p>
          </div>
        ))}
      </div>

      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900">
            Daftar Akun Pengguna & Hak Akses ({users.length})
          </h2>
          <p className="text-xs text-slate-500">Atur peran pengguna dan tautan profil kepegawaian</p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F2744] hover:bg-[#163A63] rounded-lg cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Tambah Pengguna
        </button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="py-3 px-4">Pengguna</th>
                <th className="py-3 px-4">Peran (RBAC)</th>
                <th className="py-3 px-4">Pegawai Tertaut</th>
                <th className="py-3 px-4">Login Terakhir</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    Memuat akun pengguna...
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const linkedEmp = employees.find((e) => e.id === u.employeeId);
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <Avatar src={u.avatarUrl} name={u.fullName} size="md" />
                          <div>
                            <p className="font-semibold text-slate-900">{u.fullName}</p>
                            <p className="text-[11px] text-slate-500">{u.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <StatusLabel status={u.roleName} tone="info" />
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        {linkedEmp ? linkedEmp.fullName : <span className="text-slate-400">Belum ditautkan</span>}
                      </td>
                      <td className="py-3 px-4 font-mono-num text-slate-500">
                        {u.lastLoginAt ? formatDateId(u.lastLoginAt) : '-'}
                      </td>
                      <td className="py-3 px-4">
                        <StatusLabel
                          status={u.isActive ? 'Aktif' : 'Nonaktif'}
                          tone={u.isActive ? 'success' : 'danger'}
                        />
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(u)}
                            className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-md cursor-pointer"
                            title="Edit Pengguna"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          {u.id !== currentUser.id && (
                            <button
                              type="button"
                              onClick={() => handleDelete(u)}
                              className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                              title="Hapus Pengguna"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* User Form Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingUser ? 'Edit Akun Pengguna' : 'Tambah Akun Pengguna Baru'}
        maxWidth="md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nama Lengkap *</label>
            <input
              type="text"
              required
              value={form.fullName}
              onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email *</label>
            <input
              type="email"
              required
              disabled={Boolean(editingUser)}
              value={form.email}
              onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {editingUser ? 'Kata Sandi Baru (Kosongkan jika tidak diubah)' : 'Kata Sandi * (min. 6 karakter)'}
            </label>
            <input
              type="password"
              required={!editingUser}
              minLength={editingUser ? undefined : 6}
              value={form.password}
              onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Peran Hak Akses</label>
            <select
              value={form.roleId}
              onChange={(e) => setForm((p) => ({ ...p, roleId: Number(e.target.value) }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Tautkan ke Data Pegawai</label>
            <select
              value={form.employeeId}
              onChange={(e) => setForm((p) => ({ ...p, employeeId: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="">Tidak ditautkan</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName}
                </option>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
              className="rounded border-slate-300"
            />
            Akun Aktif
          </label>
          <div className="flex justify-end gap-2 pt-2">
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
              Simpan Pengguna
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
