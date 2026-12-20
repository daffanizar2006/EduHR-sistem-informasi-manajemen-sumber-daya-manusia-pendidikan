import React, { useEffect, useState } from 'react';
import { Plus, Users, Award, CheckCircle2, Trash2, Upload, UserPlus } from 'lucide-react';
import { api } from '../../lib/api.ts';
import { formatCurrencyIdr, formatDateId } from '../../lib/export.ts';
import type {
  AuthUser,
  Employee,
  TrainingParticipant,
  TrainingProgram,
} from '../../types/eduhr.ts';
import { Modal, StatusLabel } from '../ui/Primitives.tsx';

export const TrainingView: React.FC<{
  user: AuthUser;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ user, onNotify }) => {
  const [programs, setPrograms] = useState<TrainingProgram[]>([]);
  const [participants, setParticipants] = useState<TrainingParticipant[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'programs' | 'participants'>('programs');

  const [programModalOpen, setProgramModalOpen] = useState(false);
  const [programForm, setProgramForm] = useState({
    title: '',
    trainingType: 'Workshop' as TrainingProgram['trainingType'],
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    location: '',
    instructor: '',
    budget: 5000000,
    status: 'Terjadwal' as TrainingProgram['status'],
    description: '',
  });

  const [selectedProgram, setSelectedProgram] = useState<TrainingProgram | null>(null);
  const [addEmpId, setAddEmpId] = useState<number>(0);

  const [certModalParticipant, setCertModalParticipant] = useState<TrainingParticipant | null>(null);
  const [certForm, setCertForm] = useState({
    certificateNumber: '',
    issueDate: new Date().toISOString().slice(0, 10),
    fileName: '',
    fileDataUrl: '',
  });

  const [evalParticipant, setEvalParticipant] = useState<TrainingParticipant | null>(null);
  const [evalForm, setEvalForm] = useState({
    participationStatus: 'Selesai' as TrainingParticipant['participationStatus'],
    evaluationScore: 90,
    evaluationNotes: '',
  });

  const canManage = ['SUPER_ADMIN', 'OPERATOR_TU', 'KEPALA_SEKOLAH'].includes(user.roleCode);
  const canApprove = ['SUPER_ADMIN', 'KEPALA_SEKOLAH'].includes(user.roleCode);

  const loadData = async () => {
    setLoading(true);
    try {
      const [trRes, empRes] = await Promise.all([
        api.get<{ programs: TrainingProgram[]; participants: TrainingParticipant[] }>('/api/trainings'),
        api.get<{ employees: Employee[] }>('/api/employees'),
      ]);
      setPrograms(trRes.programs);
      setParticipants(trRes.participants);
      setEmployees(empRes.employees);
      if (empRes.employees[0]) setAddEmpId(empRes.employees[0].id);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memuat data pelatihan.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateProgram = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/api/trainings/programs', programForm);
      onNotify('success', 'Program pelatihan berhasil dibuat.');
      setProgramModalOpen(false);
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal membuat program.');
    }
  };

  const handleApproveProgram = async (id: number, approvalStatus: 'Disetujui' | 'Revisi') => {
    try {
      await api.patch(`/api/trainings/programs/${id}/approve`, { approvalStatus });
      onNotify('success', `Program pelatihan ditandai ${approvalStatus}.`);
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memproses persetujuan.');
    }
  };

  const handleDeleteProgram = async (id: number) => {
    if (!window.confirm('Hapus program pelatihan beserta daftar pesertanya?')) return;
    try {
      await api.delete(`/api/trainings/programs/${id}`);
      onNotify('success', 'Program pelatihan berhasil dihapus.');
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus program.');
    }
  };

  const handleAddParticipant = async (programId: number, employeeId?: number) => {
    try {
      await api.post('/api/trainings/participants', { programId, employeeId });
      onNotify('success', 'Peserta berhasil didaftarkan ke pelatihan.');
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mendaftarkan peserta.');
    }
  };

  const handleUpdateParticipantEval = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evalParticipant) return;
    try {
      await api.put(`/api/trainings/participants/${evalParticipant.id}`, evalForm);
      onNotify('success', 'Evaluasi & status peserta berhasil diperbarui.');
      setEvalParticipant(null);
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memperbarui peserta.');
    }
  };

  const handleCertFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2_500_000) {
      onNotify('error', 'Ukuran file sertifikat maksimal 2.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCertForm((p) => ({ ...p, fileName: file.name, fileDataUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUploadCertificate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!certModalParticipant) return;
    try {
      await api.post('/api/trainings/certificates', {
        participantId: certModalParticipant.id,
        ...certForm,
      });
      onNotify('success', 'Sertifikat pelatihan berhasil diunggah.');
      setCertModalParticipant(null);
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengunggah sertifikat.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Tabs */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setActiveTab('programs')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              activeTab === 'programs' ? 'bg-white text-[#0F2744] shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Program Pelatihan ({programs.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('participants')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              activeTab === 'participants' ? 'bg-white text-[#0F2744] shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Riwayat & Sertifikat Peserta ({participants.length})
          </button>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => setProgramModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F2744] hover:bg-[#163A63] rounded-lg cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            Buat Program Pelatihan
          </button>
        )}
      </div>

      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-xs text-slate-500">
          Memuat data pelatihan...
        </div>
      ) : activeTab === 'programs' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {programs.map((prog) => {
            const progParticipants = participants.filter((p) => p.programId === prog.id);
            const alreadyEnrolled =
              user.roleCode === 'GURU' &&
              progParticipants.some((p) => p.employeeId === user.employeeId);

            return (
              <div key={prog.id} className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-xs font-medium text-blue-700">{prog.trainingType}</span>
                      <h3 className="font-display text-base font-bold text-slate-900 mt-0.5">
                        {prog.title}
                      </h3>
                    </div>
                    <StatusLabel
                      status={prog.status}
                      tone={
                        prog.status === 'Selesai'
                          ? 'success'
                          : prog.status === 'Berlangsung'
                            ? 'info'
                            : 'warning'
                      }
                    />
                  </div>

                  <p className="text-xs text-slate-600 mt-2 leading-relaxed">{prog.description}</p>

                  <div className="grid grid-cols-2 gap-3 mt-4 pt-3 border-t border-slate-100 text-xs">
                    <div>
                      <span className="text-slate-500">Tanggal Pelaksanaan</span>
                      <p className="font-medium text-slate-900 mt-0.5">
                        {formatDateId(prog.startDate)} – {formatDateId(prog.endDate)}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">Tempat</span>
                      <p className="font-medium text-slate-900 mt-0.5 truncate">{prog.location}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">Pemateri / Instruktur</span>
                      <p className="font-medium text-slate-900 mt-0.5 truncate">{prog.instructor}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">Anggaran Pelatihan</span>
                      <p className="font-semibold text-slate-900 font-mono-num mt-0.5">
                        {formatCurrencyIdr(prog.budget)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <StatusLabel
                      status={prog.approvalStatus}
                      tone={prog.approvalStatus === 'Disetujui' ? 'success' : 'warning'}
                    />
                    <span className="text-slate-500 tabular-nums">
                      {prog.participantCount ?? progParticipants.length} peserta
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {user.roleCode === 'GURU' && !alreadyEnrolled && prog.approvalStatus === 'Disetujui' && (
                      <button
                        type="button"
                        onClick={() => handleAddParticipant(prog.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F2744] rounded-lg cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        Daftar Pelatihan
                      </button>
                    )}

                    {canApprove && prog.approvalStatus !== 'Disetujui' && (
                      <button
                        type="button"
                        onClick={() => handleApproveProgram(prog.id, 'Disetujui')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Setujui
                      </button>
                    )}

                    {canManage && (
                      <button
                        type="button"
                        onClick={() => setSelectedProgram(prog)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        <Users className="w-3.5 h-3.5" />
                        Kelola Peserta
                      </button>
                    )}

                    {['SUPER_ADMIN', 'OPERATOR_TU'].includes(user.roleCode) && (
                      <button
                        type="button"
                        onClick={() => handleDeleteProgram(prog.id)}
                        className="p-1.5 text-slate-400 hover:text-red-700 rounded-md cursor-pointer"
                        title="Hapus Program"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-3 px-4">Pegawai Peserta</th>
                  <th className="py-3 px-4">Program Pelatihan</th>
                  <th className="py-3 px-4">Status Keikutsertaan</th>
                  <th className="py-3 px-4 text-right">Skor Evaluasi</th>
                  <th className="py-3 px-4">Sertifikat</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {participants.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      Belum ada riwayat peserta pelatihan.
                    </td>
                  </tr>
                ) : (
                  participants.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{p.employeeName}</p>
                        <p className="text-[11px] text-slate-500">{p.positionName}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-800">{p.programTitle}</p>
                        <p className="text-[11px] text-slate-500">{formatDateId(p.programStartDate ?? '')}</p>
                      </td>
                      <td className="py-3 px-4">
                        <StatusLabel
                          status={p.participationStatus}
                          tone={
                            p.participationStatus === 'Selesai'
                              ? 'success'
                              : p.participationStatus === 'Tidak Hadir'
                                ? 'danger'
                                : 'info'
                          }
                        />
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num font-bold text-slate-900">
                        {p.evaluationScore !== null ? p.evaluationScore : '-'}
                      </td>
                      <td className="py-3 px-4">
                        {p.certificate ? (
                          <div>
                            <span className="font-medium text-emerald-700 font-mono-num">
                              {p.certificate.certificateNumber}
                            </span>
                            {p.certificate.fileDataUrl && (
                              <a
                                href={p.certificate.fileDataUrl}
                                download={p.certificate.fileName}
                                className="block text-[11px] text-blue-700 hover:underline"
                              >
                                Unduh File
                              </a>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">Belum diunggah</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setCertModalParticipant(p);
                              setCertForm({
                                certificateNumber: p.certificate?.certificateNumber || '',
                                issueDate: p.certificate?.issueDate || new Date().toISOString().slice(0, 10),
                                fileName: p.certificate?.fileName || '',
                                fileDataUrl: p.certificate?.fileDataUrl || '',
                              });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                          >
                            <Upload className="w-3 h-3" />
                            Sertifikat
                          </button>
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => {
                                setEvalParticipant(p);
                                setEvalForm({
                                  participationStatus: p.participationStatus,
                                  evaluationScore: p.evaluationScore ?? 88,
                                  evaluationNotes: p.evaluationNotes || '',
                                });
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#0F2744] bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 cursor-pointer"
                            >
                              <Award className="w-3 h-3" />
                              Evaluasi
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
      )}

      {/* Create Training Program Modal */}
      <Modal
        open={programModalOpen}
        onClose={() => setProgramModalOpen(false)}
        title="Buat Program Pelatihan Baru"
        maxWidth="lg"
      >
        <form onSubmit={handleCreateProgram} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Nama Program Pelatihan *</label>
              <input
                type="text"
                required
                value={programForm.title}
                onChange={(e) => setProgramForm((p) => ({ ...p, title: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Jenis Pelatihan</label>
              <select
                value={programForm.trainingType}
                onChange={(e) =>
                  setProgramForm((p) => ({
                    ...p,
                    trainingType: e.target.value as TrainingProgram['trainingType'],
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Workshop">Workshop</option>
                <option value="Diklat">Diklat</option>
                <option value="Seminar">Seminar</option>
                <option value="Sertifikasi">Sertifikasi</option>
                <option value="In-House Training">In-House Training</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Anggaran (Rp)</label>
              <input
                type="number"
                min={0}
                value={programForm.budget}
                onChange={(e) => setProgramForm((p) => ({ ...p, budget: Number(e.target.value) }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal Mulai</label>
              <input
                type="date"
                required
                value={programForm.startDate}
                onChange={(e) => setProgramForm((p) => ({ ...p, startDate: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal Selesai</label>
              <input
                type="date"
                required
                value={programForm.endDate}
                onChange={(e) => setProgramForm((p) => ({ ...p, endDate: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tempat Pelaksanaan *</label>
              <input
                type="text"
                required
                value={programForm.location}
                onChange={(e) => setProgramForm((p) => ({ ...p, location: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Pemateri / Instruktur</label>
              <input
                type="text"
                value={programForm.instructor}
                onChange={(e) => setProgramForm((p) => ({ ...p, instructor: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Deskripsi & Tujuan</label>
              <textarea
                rows={3}
                value={programForm.description}
                onChange={(e) => setProgramForm((p) => ({ ...p, description: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setProgramModalOpen(false)}
              className="px-4 py-2 text-xs font-semibold border border-slate-300 rounded-lg cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2744] rounded-lg cursor-pointer"
            >
              Simpan Program
            </button>
          </div>
        </form>
      </Modal>

      {/* Manage Program Participants Modal */}
      <Modal
        open={Boolean(selectedProgram)}
        onClose={() => setSelectedProgram(null)}
        title="Daftar Peserta Pelatihan"
        subtitle={selectedProgram?.title}
        maxWidth="lg"
      >
        {selectedProgram && (
          <div className="space-y-4">
            <div className="flex gap-2">
              <select
                value={addEmpId}
                onChange={(e) => setAddEmpId(Number(e.target.value))}
                className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName} ({e.positionName})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => handleAddParticipant(selectedProgram.id, addEmpId)}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F2744] rounded-lg cursor-pointer"
              >
                Tambah Peserta
              </button>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {participants.filter((p) => p.programId === selectedProgram.id).length === 0 ? (
                <p className="p-4 text-xs text-slate-500 text-center">Belum ada peserta terdaftar.</p>
              ) : (
                participants
                  .filter((p) => p.programId === selectedProgram.id)
                  .map((p) => (
                    <div key={p.id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-semibold text-slate-900">{p.employeeName}</p>
                        <p className="text-[11px] text-slate-500">{p.positionName}</p>
                      </div>
                      <StatusLabel status={p.participationStatus} tone="info" />
                    </div>
                  ))
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Certificate Upload Modal */}
      <Modal
        open={Boolean(certModalParticipant)}
        onClose={() => setCertModalParticipant(null)}
        title="Unggah Sertifikat Pelatihan"
        subtitle={certModalParticipant ? `${certModalParticipant.employeeName} — ${certModalParticipant.programTitle}` : ''}
        maxWidth="md"
      >
        <form onSubmit={handleUploadCertificate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nomor Sertifikat *</label>
            <input
              type="text"
              required
              value={certForm.certificateNumber}
              onChange={(e) => setCertForm((p) => ({ ...p, certificateNumber: e.target.value }))}
              placeholder="Contoh: CERT/2026/0142"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal Terbit</label>
            <input
              type="date"
              required
              value={certForm.issueDate}
              onChange={(e) => setCertForm((p) => ({ ...p, issueDate: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">File Sertifikat (PDF/Gambar, maks. 2.5MB)</label>
            <input
              type="file"
              accept=".pdf,image/png,image/jpeg,image/webp"
              onChange={handleCertFile}
              className="text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-slate-300 file:text-xs file:font-semibold file:bg-slate-50"
            />
            {certForm.fileName && (
              <p className="text-[11px] text-emerald-700 mt-1">File terpilih: {certForm.fileName}</p>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCertModalParticipant(null)}
              className="px-4 py-2 text-xs font-semibold border border-slate-300 rounded-lg cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2744] rounded-lg cursor-pointer"
            >
              Simpan Sertifikat
            </button>
          </div>
        </form>
      </Modal>

      {/* Participant Evaluation Modal */}
      <Modal
        open={Boolean(evalParticipant)}
        onClose={() => setEvalParticipant(null)}
        title="Evaluasi Hasil Pelatihan Peserta"
        subtitle={evalParticipant ? `${evalParticipant.employeeName} — ${evalParticipant.programTitle}` : ''}
        maxWidth="md"
      >
        <form onSubmit={handleUpdateParticipantEval} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Status Keikutsertaan</label>
            <select
              value={evalForm.participationStatus}
              onChange={(e) =>
                setEvalForm((p) => ({
                  ...p,
                  participationStatus: e.target.value as TrainingParticipant['participationStatus'],
                }))
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="Terdaftar">Terdaftar</option>
              <option value="Sedang Berjalan">Sedang Berjalan</option>
              <option value="Selesai">Selesai</option>
              <option value="Tidak Hadir">Tidak Hadir</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Skor Evaluasi Pasca-Pelatihan (0–100)</label>
            <input
              type="number"
              min={0}
              max={100}
              value={evalForm.evaluationScore}
              onChange={(e) => setEvalForm((p) => ({ ...p, evaluationScore: Number(e.target.value) }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Catatan Dampak & Evaluasi</label>
            <textarea
              rows={3}
              value={evalForm.evaluationNotes}
              onChange={(e) => setEvalForm((p) => ({ ...p, evaluationNotes: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEvalParticipant(null)}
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
