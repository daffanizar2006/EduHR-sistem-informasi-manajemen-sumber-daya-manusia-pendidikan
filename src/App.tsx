import React, { useCallback, useEffect, useState } from 'react';
import { api, setAuthToken } from './lib/api.ts';
import type {
  AssessmentIndicator,
  AuthUser,
  Institution,
  NavModuleId,
  NotificationItem,
  Position,
  Role,
  SchoolClass,
  Subject,
} from './types/eduhr.ts';
import { LoginScreen } from './components/auth/LoginScreen.tsx';
import { SidebarLayout } from './components/layout/SidebarLayout.tsx';
import { ToastContainer, type ToastMessage } from './components/ui/Primitives.tsx';
import { DashboardView } from './components/modules/DashboardView.tsx';
import { EmployeesView } from './components/modules/EmployeesView.tsx';
import { TeachingAssignmentsView } from './components/modules/TeachingAssignmentsView.tsx';
import { PerformanceView } from './components/modules/PerformanceView.tsx';
import { TrainingView } from './components/modules/TrainingView.tsx';
import { EvaluationsView } from './components/modules/EvaluationsView.tsx';
import { AttendanceView } from './components/modules/AttendanceView.tsx';
import { DocumentsView } from './components/modules/DocumentsView.tsx';
import { ReportsView } from './components/modules/ReportsView.tsx';
import { UsersView } from './components/modules/UsersView.tsx';
import { SettingsView } from './components/modules/SettingsView.tsx';

interface MetaResponse {
  institution: Institution;
  roles: Role[];
  positions: Position[];
  subjects: Subject[];
  classes: SchoolClass[];
  assessmentIndicators: AssessmentIndicator[];
}

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [institution, setInstitution] = useState<Institution | null>(null);
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [activeModule, setActiveModule] = useState<NavModuleId>('dashboard');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((type: ToastMessage['type'], message: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const loadMetaAndNotifs = useCallback(async () => {
    try {
      const [metaRes, notifRes] = await Promise.all([
        api.get<MetaResponse>('/api/meta'),
        api.get<{ notifications: NotificationItem[] }>('/api/notifications'),
      ]);
      setMeta(metaRes);
      setInstitution(metaRes.institution);
      setNotifications(notifRes.notifications);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memuat konfigurasi sistem.');
    }
  }, [notify]);

  useEffect(() => {
    if (user) {
      loadMetaAndNotifs();
    }
  }, [user, loadMetaAndNotifs]);

  const handleAuthenticated = (loggedUser: AuthUser, inst: Institution) => {
    setUser(loggedUser);
    setInstitution(inst);
    setActiveModule('dashboard');
    notify('success', `Selamat datang, ${loggedUser.fullName}`);
  };

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    setMeta(null);
    setNotifications([]);
    setActiveModule('dashboard');
  };

  const handleMarkNotifRead = async (id: number) => {
    try {
      await api.patch(`/api/notifications/${id}/read`);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    } catch {
      // ignore non-critical
    }
  };

  const handleMarkAllNotifRead = async () => {
    try {
      await api.post('/api/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch {
      // ignore
    }
  };

  if (!user || !institution) {
    return (
      <>
        <LoginScreen onAuthenticated={handleAuthenticated} />
        <ToastContainer
          toasts={toasts}
          onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
        />
      </>
    );
  }

  return (
    <>
      <SidebarLayout
        user={user}
        institution={institution}
        activeModule={activeModule}
        onSelectModule={setActiveModule}
        notifications={notifications}
        onMarkNotifRead={handleMarkNotifRead}
        onMarkAllNotifRead={handleMarkAllNotifRead}
        onLogout={handleLogout}
      >
        {!meta ? (
          <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-xs text-slate-500">
            Menyiapkan modul EduHR...
          </div>
        ) : (
          <>
            {activeModule === 'dashboard' && (
              <DashboardView user={user} onNavigate={setActiveModule} />
            )}
            {activeModule === 'employees' && (
              <EmployeesView
                user={user}
                institution={institution}
                positions={meta.positions}
                subjects={meta.subjects}
                onNotify={notify}
              />
            )}
            {activeModule === 'teaching-assignments' && (
              <TeachingAssignmentsView
                user={user}
                institution={institution}
                subjects={meta.subjects}
                classes={meta.classes}
                onNotify={notify}
              />
            )}
            {activeModule === 'performance' && (
              <PerformanceView
                user={user}
                institution={institution}
                indicators={meta.assessmentIndicators}
                onNotify={notify}
              />
            )}
            {activeModule === 'training' && (
              <TrainingView user={user} onNotify={notify} />
            )}
            {activeModule === 'evaluations' && (
              <EvaluationsView user={user} institution={institution} onNotify={notify} />
            )}
            {activeModule === 'attendance' && (
              <AttendanceView user={user} institution={institution} onNotify={notify} />
            )}
            {activeModule === 'documents' && (
              <DocumentsView user={user} onNotify={notify} />
            )}
            {activeModule === 'reports' && user.roleCode !== 'GURU' && (
              <ReportsView
                institution={institution}
                positions={meta.positions}
                onNotify={notify}
              />
            )}
            {activeModule === 'users' && user.roleCode === 'SUPER_ADMIN' && (
              <UsersView currentUser={user} roles={meta.roles} onNotify={notify} />
            )}
            {activeModule === 'settings' && user.roleCode === 'SUPER_ADMIN' && (
              <SettingsView
                institution={institution}
                positions={meta.positions}
                subjects={meta.subjects}
                classes={meta.classes}
                onRefreshMeta={loadMetaAndNotifs}
                onNotify={notify}
              />
            )}
          </>
        )}
      </SidebarLayout>

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </>
  );
}
