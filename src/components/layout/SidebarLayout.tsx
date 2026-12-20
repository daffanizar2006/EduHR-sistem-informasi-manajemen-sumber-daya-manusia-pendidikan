import React, { useState } from 'react';
import {
  LayoutDashboard,
  Users,
  CalendarClock,
  Award,
  BookOpenCheck,
  TrendingUp,
  Clock,
  FolderArchive,
  FileBarChart2,
  UserCog,
  Settings,
  LogOut,
  Bell,
  Menu,
  X,
  CheckCheck,
} from 'lucide-react';
import type { AuthUser, Institution, NavModuleId, NotificationItem } from '../../types/eduhr.ts';
import { Avatar } from '../ui/Primitives.tsx';
import { formatDateId } from '../../lib/export.ts';

interface NavItem {
  id: NavModuleId;
  label: string;
  icon: React.FC<{ className?: string }>;
  roles: AuthUser['roleCode'][];
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['SUPER_ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR_TU', 'GURU'] },
  { id: 'employees', label: 'Data Pegawai', icon: Users, roles: ['SUPER_ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR_TU', 'GURU'] },
  { id: 'teaching-assignments', label: 'Pembagian Tugas', icon: CalendarClock, roles: ['SUPER_ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR_TU', 'GURU'] },
  { id: 'performance', label: 'Penilaian Kinerja', icon: Award, roles: ['SUPER_ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR_TU', 'GURU'] },
  { id: 'training', label: 'Pelatihan & Pengembangan', icon: BookOpenCheck, roles: ['SUPER_ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR_TU', 'GURU'] },
  { id: 'evaluations', label: 'Evaluasi Pegawai', icon: TrendingUp, roles: ['SUPER_ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR_TU', 'GURU'] },
  { id: 'attendance', label: 'Kehadiran', icon: Clock, roles: ['SUPER_ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR_TU', 'GURU'] },
  { id: 'documents', label: 'Dokumen Kepegawaian', icon: FolderArchive, roles: ['SUPER_ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR_TU', 'GURU'] },
  { id: 'reports', label: 'Laporan', icon: FileBarChart2, roles: ['SUPER_ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR_TU'] },
  { id: 'users', label: 'Manajemen Pengguna', icon: UserCog, roles: ['SUPER_ADMIN'] },
  { id: 'settings', label: 'Pengaturan Sistem', icon: Settings, roles: ['SUPER_ADMIN'] },
];

export const SidebarLayout: React.FC<{
  user: AuthUser;
  institution: Institution;
  activeModule: NavModuleId;
  onSelectModule: (id: NavModuleId) => void;
  notifications: NotificationItem[];
  onMarkNotifRead: (id: number) => void;
  onMarkAllNotifRead: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}> = ({
  user,
  institution,
  activeModule,
  onSelectModule,
  notifications,
  onMarkNotifRead,
  onMarkAllNotifRead,
  onLogout,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const visibleNavItems = NAV_ITEMS.filter((item) => item.roles.includes(user.roleCode));
  const currentNav = visibleNavItems.find((item) => item.id === activeModule) ?? visibleNavItems[0];
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const handleNavClick = (id: NavModuleId) => {
    onSelectModule(id);
    setMobileMenuOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0F2744] text-slate-100 select-none">
      {/* Brand Header */}
      <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={institution.logoUrl || '/src/assets/images/eduhr_brand_emblem_1797667560725.jpg'}
            alt={institution.name}
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-lg object-cover bg-white p-0.5 shrink-0"
          />
          <div className="min-w-0">
            <div className="font-display font-bold text-base text-white tracking-tight truncate">
              EduHR
            </div>
            <div className="text-[11px] text-blue-200/80 truncate">{institution.name}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden text-slate-300 hover:text-white p-1"
          aria-label="Tutup menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation Items */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          const active = activeModule === item.id;
          const displayLabel =
            item.id === 'employees' && user.roleCode === 'GURU' ? 'Profil Pegawai' : item.label;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-colors cursor-pointer text-left ${
                active
                  ? 'bg-[#1D4ED8] text-white shadow-sm'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{displayLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Bottom Logout Button */}
      <div className="p-3 border-t border-white/10">
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium text-red-200 hover:bg-red-500/15 hover:text-white transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F6F9]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[260px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-[265px] max-w-[82vw] h-full z-10">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
              aria-label="Buka navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-bold text-slate-900 truncate">
                {currentNav?.id === 'employees' && user.roleCode === 'GURU'
                  ? 'Profil Pribadi Pegawai'
                  : currentNav?.label}
              </h1>
              <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
                <span className="truncate">{institution.name}</span>
                <span aria-hidden="true">·</span>
                <span className="whitespace-nowrap">
                  TA {institution.academicYear} ({institution.activeSemester})
                </span>
              </div>
            </div>
          </div>

          {/* Right Header Controls: Notifications + User Profile */}
          <div className="flex items-center gap-3 shrink-0">
            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen(!notifOpen)}
                className="relative p-2 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
                aria-label="Notifikasi"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-xl border border-slate-200 shadow-xl z-50 overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
                      <span className="text-xs font-semibold text-slate-900">
                        Notifikasi ({unreadCount} belum dibaca)
                      </span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={() => onMarkAllNotifRead()}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline cursor-pointer"
                        >
                          <CheckCheck className="w-3.5 h-3.5" />
                          Tandai semua dibaca
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                      {notifications.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-500">
                          Tidak ada notifikasi saat ini.
                        </div>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              onMarkNotifRead(n.id);
                              if (n.linkModule) {
                                onSelectModule(n.linkModule as NavModuleId);
                              }
                              setNotifOpen(false);
                            }}
                            className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors cursor-pointer ${
                              !n.isRead ? 'bg-blue-50/40' : 'bg-white'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className={`text-xs font-semibold ${!n.isRead ? 'text-[#0F2744]' : 'text-slate-700'}`}>
                                {n.title}
                              </span>
                              <span className="text-[11px] text-slate-400 whitespace-nowrap">
                                {formatDateId(n.createdAt)}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 mt-1 leading-relaxed">{n.message}</p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Profile Summary */}
            <div className="flex items-center gap-2.5 pl-2 border-l border-slate-200">
              <Avatar src={user.avatarUrl} name={user.fullName} size="md" />
              <div className="hidden sm:block text-left">
                <div className="text-xs font-semibold text-slate-900 max-w-[170px] truncate">
                  {user.fullName}
                </div>
                <div className="text-[11px] text-slate-500">{user.roleName}</div>
              </div>
            </div>
          </div>
        </header>

        {/* Viewport Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
};
