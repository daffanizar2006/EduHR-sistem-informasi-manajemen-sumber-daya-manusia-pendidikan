import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  Users,
  Briefcase,
  UserCheck,
  UserX,
  Award,
  CalendarDays,
  Clock,
  ArrowRight,
  BookOpen,
} from 'lucide-react';
import { api } from '../../lib/api.ts';
import { formatDateId } from '../../lib/export.ts';
import type { ActivityLog, AttendanceRecord, AuthUser, NavModuleId, TrainingProgram } from '../../types/eduhr.ts';
import { StatusLabel } from '../ui/Primitives.tsx';

interface DashboardData {
  stats: {
    totalPendidik: number;
    totalKependidikan: number;
    guruAktif: number;
    pegawaiTidakAktif: number;
    assessedTeachersCount: number;
    pendingApprovals: number;
  };
  todayAttendance: {
    date: string;
    hadir: number;
    izin: number;
    sakit: number;
    cuti: number;
    tanpaKeterangan: number;
    totalRecorded: number;
  };
  upcomingTrainings: TrainingProgram[];
  performanceTrend: { period: string; rataRata: number; jumlahDinilai: number }[];
  monthlyAttendance: { bulan: string; hadir: number; izin: number; sakit: number; cuti: number; alpha: number }[];
  recentActivities: ActivityLog[];
  personalSummary: {
    totalTeachingHours: number;
    assignmentCount: number;
    latestScore: number | null;
    latestPredicate: string | null;
    todayAttendance: AttendanceRecord | null;
    trainingCount: number;
  } | null;
}

export const DashboardView: React.FC<{
  user: AuthUser;
  onNavigate: (module: NavModuleId) => void;
}> = ({ user, onNavigate }) => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get<DashboardData>('/api/dashboard')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Gagal memuat dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white rounded-xl border border-slate-200 p-5 h-28 animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl border border-slate-200 p-6 h-80 animate-pulse" />
          <div className="bg-white rounded-xl border border-slate-200 p-6 h-80 animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-white rounded-xl border border-red-200 p-6 text-sm text-red-700">
        {error || 'Data dashboard tidak tersedia.'}
      </div>
    );
  }

  const statCards = [
    {
      label: 'Total Tenaga Pendidik',
      value: data.stats.totalPendidik,
      sub: `${data.stats.guruAktif} guru aktif bertugas`,
      icon: Users,
      tone: 'text-[#0F2744] bg-blue-50',
    },
    {
      label: 'Total Tenaga Kependidikan',
      value: data.stats.totalKependidikan,
      sub: 'Tata usaha, pustakawan, & lab',
      icon: Briefcase,
      tone: 'text-indigo-700 bg-indigo-50',
    },
    {
      label: 'Guru Aktif / Dinilai PKG',
      value: `${data.stats.guruAktif} / ${data.stats.assessedTeachersCount}`,
      sub: 'Guru aktif · Sudah dinilai kinerja',
      icon: Award,
      tone: 'text-emerald-700 bg-emerald-50',
    },
    {
      label: 'Pegawai Tidak Aktif',
      value: data.stats.pegawaiTidakAktif,
      sub: `${data.stats.pendingApprovals} persetujuan menunggu`,
      icon: UserX,
      tone: 'text-amber-700 bg-amber-50',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Personal Guru Quick Summary Banner (for Guru Role) */}
      {user.roleCode === 'GURU' && data.personalSummary && (
        <div className="bg-[#0F2744] text-white rounded-xl p-5 sm:p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-bold">Ringkasan Pribadi — {user.fullName}</h2>
              <p className="text-xs text-blue-200 mt-1">
                Pantau beban mengajar, status presensi hari ini, nilai kinerja terakhir, dan pelatihan Anda.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigate('attendance')}
                className="px-3.5 py-2 rounded-lg bg-white text-[#0F2744] text-xs font-semibold hover:bg-blue-50 transition-colors cursor-pointer"
              >
                Buka Presensi Mandiri
              </button>
              <button
                type="button"
                onClick={() => onNavigate('teaching-assignments')}
                className="px-3.5 py-2 rounded-lg bg-white/10 text-white border border-white/20 text-xs font-semibold hover:bg-white/20 transition-colors cursor-pointer"
              >
                Lihat Jadwal Mengajar
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t border-white/15">
            <div>
              <span className="text-[11px] text-blue-200">Total Beban Mengajar</span>
              <p className="text-xl font-bold font-mono-num mt-0.5">{data.personalSummary.totalTeachingHours} JP</p>
            </div>
            <div>
              <span className="text-[11px] text-blue-200">Presensi Hari Ini</span>
              <p className="text-sm font-semibold mt-1">
                {data.personalSummary.todayAttendance
                  ? `${data.personalSummary.todayAttendance.status} (${data.personalSummary.todayAttendance.checkInTime || '-'})`
                  : 'Belum Presensi'}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-blue-200">Nilai PKG Terakhir</span>
              <p className="text-xl font-bold font-mono-num mt-0.5">
                {data.personalSummary.latestScore !== null ? `${data.personalSummary.latestScore}%` : '-'}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-blue-200">Pelatihan Diikuti</span>
              <p className="text-xl font-bold font-mono-num mt-0.5">{data.personalSummary.trainingCount} Program</p>
            </div>
          </div>
        </div>
      )}

      {/* Main KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white rounded-xl border border-slate-200 p-5 flex items-start justify-between gap-4"
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">{card.label}</p>
                <p className="text-2xl font-bold text-slate-900 font-mono-num mt-1.5">{card.value}</p>
                <p className="text-xs text-slate-500 mt-1.5 truncate">{card.sub}</p>
              </div>
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${card.tone}`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Today's Attendance Recap Strip */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#0F2744]" />
            <h2 className="font-display text-sm font-bold text-slate-900">
              Rekap Kehadiran Hari Ini
            </h2>
            <span className="text-xs text-slate-400">·</span>
            <span className="text-xs text-slate-500">{formatDateId(data.todayAttendance.date)}</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('attendance')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
          >
            Kelola Kehadiran
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-4">
          <div className="rounded-lg bg-emerald-50/70 border border-emerald-200/70 p-3">
            <span className="text-xs font-medium text-emerald-800">Hadir</span>
            <p className="text-xl font-bold text-emerald-900 font-mono-num mt-1">{data.todayAttendance.hadir}</p>
          </div>
          <div className="rounded-lg bg-blue-50/70 border border-blue-200/70 p-3">
            <span className="text-xs font-medium text-blue-800">Izin</span>
            <p className="text-xl font-bold text-blue-900 font-mono-num mt-1">{data.todayAttendance.izin}</p>
          </div>
          <div className="rounded-lg bg-amber-50/70 border border-amber-200/70 p-3">
            <span className="text-xs font-medium text-amber-800">Sakit</span>
            <p className="text-xl font-bold text-amber-900 font-mono-num mt-1">{data.todayAttendance.sakit}</p>
          </div>
          <div className="rounded-lg bg-slate-100 border border-slate-200 p-3">
            <span className="text-xs font-medium text-slate-700">Cuti</span>
            <p className="text-xl font-bold text-slate-900 font-mono-num mt-1">{data.todayAttendance.cuti}</p>
          </div>
          <div className="rounded-lg bg-red-50/70 border border-red-200/70 p-3">
            <span className="text-xs font-medium text-red-800">Tanpa Keterangan</span>
            <p className="text-xl font-bold text-red-900 font-mono-num mt-1">{data.todayAttendance.tanpaKeterangan}</p>
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Grafik Perkembangan Kinerja Pegawai */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                Grafik Perkembangan Kinerja Pegawai
              </h3>
              <p className="text-xs text-slate-500">Rata-rata persentase capaian PKG per periode</p>
            </div>
            <UserCheck className="w-4 h-4 text-slate-400" />
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.performanceTrend} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="perfGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0F2744" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#0F2744" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis domain={[50, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="rataRata"
                  name="Rata-rata Skor (%)"
                  stroke="#0F2744"
                  strokeWidth={2.5}
                  fill="url(#perfGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Grafik Kehadiran Bulanan */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                Grafik Kehadiran Bulanan
              </h3>
              <p className="text-xs text-slate-500">Distribusi presensi 6 bulan terakhir</p>
            </div>
            <CalendarDays className="w-4 h-4 text-slate-400" />
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.monthlyAttendance} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="bulan" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="hadir" name="Hadir" stackId="a" fill="#0F2744" radius={[0, 0, 0, 0]} />
                <Bar dataKey="izin" name="Izin" stackId="a" fill="#3B82F6" />
                <Bar dataKey="sakit" name="Sakit" stackId="a" fill="#D97706" />
                <Bar dataKey="cuti" name="Cuti" stackId="a" fill="#64748B" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Grid: Upcoming Trainings & Recent Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Jadwal Pelatihan Terdekat */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#0F2744]" />
              <h3 className="font-display text-sm font-bold text-slate-900">
                Jadwal Pelatihan Terdekat
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('training')}
              className="text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
            >
              Semua Pelatihan
            </button>
          </div>

          <div className="divide-y divide-slate-100 mt-2">
            {data.upcomingTrainings.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                Belum ada jadwal pelatihan mendatang.
              </p>
            ) : (
              data.upcomingTrainings.map((tr) => (
                <div key={tr.id} className="py-3.5 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{tr.title}</p>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1">
                      <span>{tr.trainingType}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateId(tr.startDate)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{tr.location}</span>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <StatusLabel
                      status={tr.approvalStatus}
                      tone={tr.approvalStatus === 'Disetujui' ? 'success' : 'warning'}
                    />
                    <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                      {tr.participantCount ?? 0} peserta
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Aktivitas Terbaru */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="font-display text-sm font-bold text-slate-900">Aktivitas Terbaru</h3>
            <span className="text-xs text-slate-500">Log operasional SDM</span>
          </div>
          <div className="divide-y divide-slate-100 mt-2">
            {data.recentActivities.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">Belum ada aktivitas tercatat.</p>
            ) : (
              data.recentActivities.map((act) => (
                <div key={act.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">
                      {act.action} <span className="font-normal text-slate-500">oleh {act.actorName}</span>
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5 truncate">{act.detail}</p>
                    <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-1">
                      <span>{act.module}</span>
                      <span aria-hidden="true">·</span>
                      <span>{act.actorRole}</span>
                    </div>
                  </div>
                  <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                    {formatDateId(act.createdAt)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
