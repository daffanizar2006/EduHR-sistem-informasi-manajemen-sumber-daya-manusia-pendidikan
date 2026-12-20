import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  appendActivity,
  getDb,
  nextId,
  pushNotification,
  saveDb,
  type StoredUser,
} from './server/db.ts';
import {
  hashPassword,
  requireAuth,
  requireRoles,
  signSessionToken,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth.ts';
import type {
  AssessmentPredicate,
  AuthUser,
  RoleCode,
} from './src/types/eduhr.ts';

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function sanitizeUser(u: StoredUser): AuthUser {
  const db = getDb();
  const role = db.roles.find((r) => r.id === u.roleId) ?? db.roles[3];
  return {
    id: u.id,
    email: u.email,
    fullName: u.fullName,
    roleId: u.roleId,
    roleCode: role.code,
    roleName: role.name,
    employeeId: u.employeeId,
    avatarUrl: u.avatarUrl,
    isActive: u.isActive,
    lastLoginAt: u.lastLoginAt,
    createdAt: u.createdAt,
  };
}

function getActorInfo(req: AuthenticatedRequest): { name: string; role: string } {
  const db = getDb();
  const u = db.users.find((user) => user.id === req.auth?.userId);
  const role = db.roles.find((r) => r.code === req.auth?.roleCode);
  return {
    name: u?.fullName ?? req.auth?.email ?? 'Pengguna',
    role: role?.name ?? req.auth?.roleCode ?? 'Sistem',
  };
}

function computePredicate(percentage: number): AssessmentPredicate {
  if (percentage >= 90) return 'Sangat Baik';
  if (percentage >= 75) return 'Baik';
  if (percentage >= 60) return 'Cukup';
  return 'Perlu Pembinaan';
}

function validateDataUrlUpload(fileDataUrl: string): boolean {
  if (!fileDataUrl) return true;
  if (fileDataUrl.length > 3_500_000) return false;
  const allowedPrefixes = [
    'data:application/pdf;base64,',
    'data:image/png;base64,',
    'data:image/jpeg;base64,',
    'data:image/webp;base64,',
    'data:text/plain;base64,',
  ];
  return allowedPrefixes.some((p) => fileDataUrl.startsWith(p));
}

function isPositiveInt(val: unknown): val is number {
  return typeof val === 'number' && Number.isInteger(val) && val > 0;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', app: 'EduHR' });
  });

  // ---------------------------------------------------------------------------
  // AUTHENTICATION ROUTES
  // ---------------------------------------------------------------------------
  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      res.status(400).json({ error: 'Email dan kata sandi wajib diisi.' });
      return;
    }
    const db = getDb();
    const user = db.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Email atau kata sandi tidak sesuai.' });
      return;
    }
    if (!user.isActive) {
      res.status(403).json({ error: 'Akun Anda sedang dinonaktifkan. Hubungi Super Admin.' });
      return;
    }
    user.lastLoginAt = new Date().toISOString();
    saveDb(db);
    const sanitized = sanitizeUser(user);
    const token = signSessionToken({
      userId: sanitized.id,
      email: sanitized.email,
      roleCode: sanitized.roleCode,
      employeeId: sanitized.employeeId,
    });
    res.json({ token, user: sanitized, institution: db.institutions[0] });
  });

  // Helper: primary owner Super Admin email & claim lock
  const getOwnerAdminEmail = (db: ReturnType<typeof getDb>): string => {
    const envEmail = process.env.OWNER_ADMIN_EMAIL?.trim().toLowerCase();
    if (envEmail && envEmail.includes('@')) return envEmail;
    return (db.ownerAdminEmail ?? '').trim().toLowerCase();
  };

  const isOwnerAdminClaimed = (db: ReturnType<typeof getDb>): boolean => {
    const ownerEmail = getOwnerAdminEmail(db);
    if (!ownerEmail) return true;
    if (db.ownerAdminClaimed) return true;
    const superAdminRole = db.roles.find((r) => r.code === 'SUPER_ADMIN');
    return db.users.some(
      (u) => u.email.toLowerCase() === ownerEmail && u.roleId === (superAdminRole?.id ?? 1),
    );
  };

  app.get('/api/auth/setup-status', (_req, res) => {
    const db = getDb();
    const ownerEmail = getOwnerAdminEmail(db);
    const claimed = isOwnerAdminClaimed(db);
    res.json({
      needsAdminSetup: Boolean(ownerEmail) && !claimed,
      ownerAdminClaimed: claimed,
    });
  });

  app.post('/api/auth/claim-admin', (req, res) => {
    const {
      fullName,
      email,
      password,
      schoolName,
      npsn,
      address,
      schoolPhone,
    } = req.body ?? {};
    const db = getDb();
    const ownerEmail = getOwnerAdminEmail(db);

    if (!ownerEmail) {
      res.status(403).json({ error: 'Email pemilik admin belum dikonfigurasi.' });
      return;
    }
    if (isOwnerAdminClaimed(db)) {
      res.status(403).json({ error: 'Akun Super Admin pemilik sudah diaktifkan sebelumnya.' });
      return;
    }
    if (typeof fullName !== 'string' || fullName.trim().length < 3) {
      res.status(400).json({ error: 'Nama lengkap administrator wajib diisi minimal 3 karakter.' });
      return;
    }
    if (typeof email !== 'string' || email.trim().toLowerCase() !== ownerEmail) {
      res.status(403).json({ error: 'Email tidak sesuai dengan email administrator terdaftar.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'Kata sandi wajib diisi minimal 6 karakter.' });
      return;
    }

    const cleanSchoolName = typeof schoolName === 'string' ? schoolName.trim() : '';
    const cleanNpsn = typeof npsn === 'string' ? npsn.replace(/[\s-]/g, '') : '';
    const cleanAddress = typeof address === 'string' ? address.trim() : '';
    const cleanSchoolPhone = typeof schoolPhone === 'string' ? schoolPhone.trim() : '';

    if (cleanSchoolName.length < 3) {
      res.status(400).json({ error: 'Nama sekolah / madrasah wajib diisi minimal 3 karakter.' });
      return;
    }
    if (!/^\d{6,12}$/.test(cleanNpsn)) {
      res.status(400).json({ error: 'NPSN wajib berupa 6–12 digit angka.' });
      return;
    }
    if (!/^[+\d()\s-]{6,20}$/.test(cleanSchoolPhone)) {
      res.status(400).json({ error: 'Nomor telepon sekolah wajib diisi dengan format yang valid.' });
      return;
    }
    if (cleanAddress.length < 5) {
      res.status(400).json({ error: 'Alamat lengkap sekolah wajib diisi minimal 5 karakter.' });
      return;
    }

    const displayName = fullName.trim();
    const superAdminRole = db.roles.find((r) => r.code === 'SUPER_ADMIN') ?? db.roles[0];
    const nowIso = new Date().toISOString();

    if (db.institutions[0]) {
      db.institutions[0] = {
        ...db.institutions[0],
        name: cleanSchoolName,
        npsn: cleanNpsn,
        address: cleanAddress,
        phone: cleanSchoolPhone,
        email: ownerEmail,
        updatedAt: nowIso,
      };
    }

    let existingUser = db.users.find((u) => u.email.toLowerCase() === ownerEmail);
    if (existingUser) {
      existingUser.fullName = displayName;
      existingUser.passwordHash = hashPassword(password);
      existingUser.roleId = superAdminRole.id;
      existingUser.isActive = true;
      existingUser.lastLoginAt = nowIso;
    } else {
      let employee = db.employees.find((e) => e.email.toLowerCase() === ownerEmail);
      if (!employee) {
        const empId = nextId(db, 'employees');
        employee = {
          id: empId,
          institutionId: db.institutions[0]?.id ?? 1,
          nipNuptk: `ADM-${Date.now().toString().slice(-6)}`,
          fullName: displayName,
          nik: '',
          birthPlace: '',
          birthDate: '',
          gender: 'Laki-laki',
          address: cleanAddress,
          phone: cleanSchoolPhone,
          email: ownerEmail,
          lastEducation: 'S1',
          positionId: 7,
          employmentStatus: 'GTY',
          staffCategory: 'Tenaga Kependidikan',
          subjectId: null,
          joinDate: nowIso.slice(0, 10),
          status: 'Aktif',
          photoUrl: '',
          createdAt: nowIso,
        };
        db.employees.push(employee);
      }

      existingUser = {
        id: nextId(db, 'users'),
        email: ownerEmail,
        passwordHash: hashPassword(password),
        fullName: displayName,
        roleId: superAdminRole.id,
        employeeId: employee.id,
        avatarUrl: employee.photoUrl,
        isActive: true,
        lastLoginAt: nowIso,
        createdAt: nowIso,
      };
      db.users.push(existingUser);
    }

    db.ownerAdminClaimed = true;
    appendActivity(
      db,
      existingUser.fullName,
      superAdminRole.name,
      'Aktivasi Super Admin & Sekolah',
      'Autentikasi',
      `Akun ${ownerEmail} diaktifkan sebagai Super Admin untuk ${cleanSchoolName} (NPSN ${cleanNpsn})`,
    );
    saveDb(db);

    const sanitized = sanitizeUser(existingUser);
    const token = signSessionToken({
      userId: sanitized.id,
      email: sanitized.email,
      roleCode: sanitized.roleCode,
      employeeId: sanitized.employeeId,
    });
    res.status(201).json({ token, user: sanitized, institution: db.institutions[0] });
  });

  app.post('/api/auth/register', (req, res) => {
    const { fullName, email, password, nipNuptk, phone } = req.body ?? {};
    if (
      typeof fullName !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      fullName.trim().length < 3 ||
      !email.includes('@') ||
      password.length < 6
    ) {
      res.status(400).json({
        error: 'Nama lengkap (min. 3 karakter), email valid, dan kata sandi (min. 6 karakter) wajib diisi.',
      });
      return;
    }

    const db = getDb();
    const normalizedEmail = email.trim().toLowerCase();
    if (!isOwnerAdminClaimed(db) && normalizedEmail === getOwnerAdminEmail(db)) {
      res.status(403).json({
        error: 'Email ini terdaftar sebagai Super Admin. Silakan gunakan tab Aktivasi Admin.',
      });
      return;
    }
    if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
      res.status(409).json({ error: 'Email tersebut sudah terdaftar di sistem.' });
      return;
    }

    // Link existing employee by email if found, else create a new employee profile
    let employee = db.employees.find((e) => e.email.toLowerCase() === normalizedEmail);
    if (!employee) {
      const empId = nextId(db, 'employees');
      employee = {
        id: empId,
        institutionId: db.institutions[0]?.id ?? 1,
        nipNuptk: typeof nipNuptk === 'string' && nipNuptk.trim() ? nipNuptk.trim() : `NUPTK-${Date.now().toString().slice(-8)}`,
        fullName: fullName.trim(),
        nik: '',
        birthPlace: '',
        birthDate: '',
        gender: 'Laki-laki',
        address: '',
        phone: typeof phone === 'string' ? phone.trim() : '',
        email: normalizedEmail,
        lastEducation: 'S1 Pendidikan',
        positionId: 4,
        employmentStatus: 'Honorer',
        staffCategory: 'Tenaga Pendidik',
        subjectId: 1,
        joinDate: new Date().toISOString().slice(0, 10),
        status: 'Aktif',
        photoUrl: '',
        createdAt: new Date().toISOString(),
      };
      db.employees.push(employee);
    }

    const assignedRole = db.roles.find((r) => r.code === 'GURU') ?? db.roles[3];

    const newUser: StoredUser = {
      id: nextId(db, 'users'),
      email: normalizedEmail,
      passwordHash: hashPassword(password),
      fullName: fullName.trim(),
      roleId: assignedRole.id,
      employeeId: employee.id,
      avatarUrl: employee.photoUrl,
      isActive: true,
      lastLoginAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };
    db.users.push(newUser);
    appendActivity(
      db,
      newUser.fullName,
      assignedRole.name,
      'Registrasi Akun Pegawai',
      'Autentikasi',
      `Akun ${newUser.email} terdaftar sebagai ${assignedRole.name}`,
    );
    saveDb(db);

    const sanitized = sanitizeUser(newUser);
    const token = signSessionToken({
      userId: sanitized.id,
      email: sanitized.email,
      roleCode: sanitized.roleCode,
      employeeId: sanitized.employeeId,
    });
    res.status(201).json({ token, user: sanitized, institution: db.institutions[0] });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.auth!.userId);
    if (!user || !user.isActive) {
      res.status(401).json({ error: 'Akun tidak aktif atau tidak ditemukan.' });
      return;
    }
    res.json({
      user: sanitizeUser(user),
      institution: db.institutions[0],
    });
  });

  // ---------------------------------------------------------------------------
  // METADATA & INSTITUTION
  // ---------------------------------------------------------------------------
  app.get('/api/meta', requireAuth, (_req, res) => {
    const db = getDb();
    res.json({
      institution: db.institutions[0],
      roles: db.roles,
      positions: db.positions,
      subjects: db.subjects,
      classes: db.classes,
      assessmentIndicators: db.assessment_indicators,
    });
  });

  // ---------------------------------------------------------------------------
  // DASHBOARD ANALYTICS
  // ---------------------------------------------------------------------------
  app.get('/api/dashboard', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const roleCode = req.auth!.roleCode;
    const myEmployeeId = req.auth!.employeeId;

    const totalPendidik = db.employees.filter((e) => e.staffCategory === 'Tenaga Pendidik').length;
    const totalKependidikan = db.employees.filter((e) => e.staffCategory === 'Tenaga Kependidikan').length;
    const guruAktif = db.employees.filter(
      (e) => e.staffCategory === 'Tenaga Pendidik' && e.status === 'Aktif',
    ).length;
    const pegawaiTidakAktif = db.employees.filter((e) => e.status !== 'Aktif').length;

    const today = new Date().toISOString().slice(0, 10);
    const todayAtt = db.attendance.filter((a) => a.date === today);
    const todayAttendance = {
      date: today,
      hadir: todayAtt.filter((a) => a.status === 'Hadir').length,
      izin: todayAtt.filter((a) => a.status === 'Izin').length,
      sakit: todayAtt.filter((a) => a.status === 'Sakit').length,
      cuti: todayAtt.filter((a) => a.status === 'Cuti').length,
      tanpaKeterangan: todayAtt.filter((a) => a.status === 'Tanpa Keterangan').length,
      totalRecorded: todayAtt.length,
    };

    const assessedEmployeeIds = new Set(db.performance_assessments.map((p) => p.employeeId));
    const assessedTeachersCount = db.employees.filter(
      (e) => e.staffCategory === 'Tenaga Pendidik' && assessedEmployeeIds.has(e.id),
    ).length;

    const upcomingTrainings = db.training_programs
      .filter((t) => t.status === 'Terjadwal' || t.status === 'Berlangsung')
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .slice(0, 4)
      .map((t) => ({
        ...t,
        participantCount: db.training_participants.filter((p) => p.programId === t.id).length,
      }));

    // Performance chart: average score per period + indicator average
    const periodMap = new Map<string, number[]>();
    db.performance_assessments.forEach((pa) => {
      const arr = periodMap.get(pa.period) ?? [];
      arr.push(pa.percentageScore);
      periodMap.set(pa.period, arr);
    });
    const performanceTrend = Array.from(periodMap.entries()).map(([period, scores]) => ({
      period,
      rataRata: Number((scores.reduce((s, v) => s + v, 0) / scores.length).toFixed(1)),
      jumlahDinilai: scores.length,
    }));

    // Monthly attendance chart across last 6 months
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const monthlyMap = new Map<string, { hadir: number; izin: number; sakit: number; cuti: number; alpha: number }>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      const key = d.toISOString().slice(0, 7);
      monthlyMap.set(key, { hadir: 0, izin: 0, sakit: 0, cuti: 0, alpha: 0 });
    }
    db.attendance.forEach((a) => {
      const key = a.date.slice(0, 7);
      const bucket = monthlyMap.get(key);
      if (!bucket) return;
      if (a.status === 'Hadir') bucket.hadir++;
      else if (a.status === 'Izin') bucket.izin++;
      else if (a.status === 'Sakit') bucket.sakit++;
      else if (a.status === 'Cuti') bucket.cuti++;
      else bucket.alpha++;
    });

    const monthlyAttendance = Array.from(monthlyMap.entries()).map(([ym, counts]) => {
      const monthIdx = Number(ym.slice(5, 7)) - 1;
      return {
        bulan: `${monthNames[monthIdx] ?? ym} ${ym.slice(2, 4)}`,
        ...counts,
      };
    });

    // Personal summary for Guru role
    let personalSummary = null;
    if (roleCode === 'GURU' && myEmployeeId) {
      const myAssignments = db.teaching_assignments.filter((t) => t.employeeId === myEmployeeId);
      const myAssessments = db.performance_assessments.filter((p) => p.employeeId === myEmployeeId);
      const latestAssessment = myAssessments.sort((a, b) => b.assessmentDate.localeCompare(a.assessmentDate))[0] ?? null;
      const myTodayAtt = db.attendance.find((a) => a.employeeId === myEmployeeId && a.date === today) ?? null;
      const myTrainings = db.training_participants.filter((tp) => tp.employeeId === myEmployeeId).length;
      personalSummary = {
        totalTeachingHours: myAssignments.reduce((sum, a) => sum + a.hoursPerWeek, 0),
        assignmentCount: myAssignments.length,
        latestScore: latestAssessment?.percentageScore ?? null,
        latestPredicate: latestAssessment?.predicate ?? null,
        todayAttendance: myTodayAtt,
        trainingCount: myTrainings,
      };
    }

    res.json({
      stats: {
        totalPendidik,
        totalKependidikan,
        guruAktif,
        pegawaiTidakAktif,
        assessedTeachersCount,
        pendingApprovals:
          db.teaching_assignments.filter((t) => t.approvalStatus === 'Menunggu Persetujuan').length +
          db.leave_requests.filter((l) => l.status === 'Menunggu').length,
      },
      todayAttendance,
      upcomingTrainings,
      performanceTrend,
      monthlyAttendance,
      recentActivities: db.activity_logs.slice(0, 8),
      personalSummary,
    });
  });

  // ---------------------------------------------------------------------------
  // EMPLOYEES (DATA PEGAWAI)
  // ---------------------------------------------------------------------------
  app.get('/api/employees', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    let list = db.employees;
    if (req.auth!.roleCode === 'GURU') {
      list = db.employees.filter((e) => e.id === req.auth!.employeeId);
    }
    const enriched = list.map((emp) => {
      const pos = db.positions.find((p) => p.id === emp.positionId);
      const subj = emp.subjectId ? db.subjects.find((s) => s.id === emp.subjectId) : null;
      return {
        ...emp,
        positionName: pos?.name ?? '-',
        subjectName: subj?.name ?? null,
      };
    });
    res.json({ employees: enriched });
  });

  app.post('/api/employees', requireAuth, requireRoles('SUPER_ADMIN', 'OPERATOR_TU'), (req: AuthenticatedRequest, res) => {
    const body = req.body ?? {};
    if (!body.fullName || typeof body.fullName !== 'string' || body.fullName.trim().length < 2) {
      res.status(400).json({ error: 'Nama lengkap pegawai wajib diisi.' });
      return;
    }
    if (!body.email || typeof body.email !== 'string' || !body.email.includes('@')) {
      res.status(400).json({ error: 'Email pegawai yang valid wajib diisi.' });
      return;
    }
    const db = getDb();
    const newEmp = {
      id: nextId(db, 'employees'),
      institutionId: db.institutions[0]?.id ?? 1,
      nipNuptk: String(body.nipNuptk ?? '').trim(),
      fullName: body.fullName.trim(),
      nik: String(body.nik ?? '').trim(),
      birthPlace: String(body.birthPlace ?? '').trim(),
      birthDate: String(body.birthDate ?? '').trim(),
      gender: body.gender === 'Perempuan' ? ('Perempuan' as const) : ('Laki-laki' as const),
      address: String(body.address ?? '').trim(),
      phone: String(body.phone ?? '').trim(),
      email: body.email.trim(),
      lastEducation: String(body.lastEducation ?? 'S1').trim(),
      positionId: Number(body.positionId) || 4,
      employmentStatus: (['PNS', 'PPPK', 'GTY', 'Honorer'].includes(body.employmentStatus)
        ? body.employmentStatus
        : 'GTY') as 'PNS' | 'PPPK' | 'GTY' | 'Honorer',
      staffCategory: (body.staffCategory === 'Tenaga Kependidikan'
        ? 'Tenaga Kependidikan'
        : 'Tenaga Pendidik') as 'Tenaga Pendidik' | 'Tenaga Kependidikan',
      subjectId: body.staffCategory === 'Tenaga Kependidikan' ? null : (body.subjectId ? Number(body.subjectId) : null),
      joinDate: String(body.joinDate || new Date().toISOString().slice(0, 10)),
      status: (['Aktif', 'Tidak Aktif', 'Cuti'].includes(body.status)
        ? body.status
        : 'Aktif') as 'Aktif' | 'Tidak Aktif' | 'Cuti',
      photoUrl: typeof body.photoUrl === 'string' && validateDataUrlUpload(body.photoUrl) ? body.photoUrl : '',
      createdAt: new Date().toISOString(),
    };
    db.employees.unshift(newEmp);
    const actor = getActorInfo(req);
    appendActivity(db, actor.name, actor.role, 'Menambah Data Pegawai', 'Data Pegawai', `${newEmp.fullName} (${newEmp.employmentStatus})`);
    saveDb(db);
    res.status(201).json({ employee: newEmp });
  });

  app.put('/api/employees/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    if (!isPositiveInt(id)) {
      res.status(400).json({ error: 'ID pegawai tidak valid.' });
      return;
    }
    const db = getDb();
    const idx = db.employees.findIndex((e) => e.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data pegawai tidak ditemukan.' });
      return;
    }

    const roleCode = req.auth!.roleCode;
    // Guru can only edit own phone & address
    if (roleCode === 'GURU') {
      if (req.auth!.employeeId !== id) {
        res.status(403).json({ error: 'Anda hanya dapat memperbarui profil pribadi Anda sendiri.' });
        return;
      }
      const { phone, address } = req.body ?? {};
      db.employees[idx] = {
        ...db.employees[idx],
        phone: typeof phone === 'string' ? phone.trim() : db.employees[idx].phone,
        address: typeof address === 'string' ? address.trim() : db.employees[idx].address,
      };
      saveDb(db);
      res.json({ employee: db.employees[idx] });
      return;
    }

    if (!['SUPER_ADMIN', 'OPERATOR_TU'].includes(roleCode)) {
      res.status(403).json({ error: 'Anda tidak memiliki hak akses untuk mengubah data pegawai.' });
      return;
    }

    const body = req.body ?? {};
    const existing = db.employees[idx];
    db.employees[idx] = {
      ...existing,
      nipNuptk: body.nipNuptk !== undefined ? String(body.nipNuptk).trim() : existing.nipNuptk,
      fullName: typeof body.fullName === 'string' && body.fullName.trim() ? body.fullName.trim() : existing.fullName,
      nik: body.nik !== undefined ? String(body.nik).trim() : existing.nik,
      birthPlace: body.birthPlace !== undefined ? String(body.birthPlace).trim() : existing.birthPlace,
      birthDate: body.birthDate !== undefined ? String(body.birthDate).trim() : existing.birthDate,
      gender: body.gender === 'Perempuan' || body.gender === 'Laki-laki' ? body.gender : existing.gender,
      address: body.address !== undefined ? String(body.address).trim() : existing.address,
      phone: body.phone !== undefined ? String(body.phone).trim() : existing.phone,
      email: typeof body.email === 'string' && body.email.includes('@') ? body.email.trim() : existing.email,
      lastEducation: body.lastEducation !== undefined ? String(body.lastEducation).trim() : existing.lastEducation,
      positionId: body.positionId ? Number(body.positionId) : existing.positionId,
      employmentStatus: ['PNS', 'PPPK', 'GTY', 'Honorer'].includes(body.employmentStatus) ? body.employmentStatus : existing.employmentStatus,
      staffCategory: body.staffCategory === 'Tenaga Kependidikan' || body.staffCategory === 'Tenaga Pendidik' ? body.staffCategory : existing.staffCategory,
      subjectId: body.staffCategory === 'Tenaga Kependidikan' ? null : (body.subjectId !== undefined ? (body.subjectId ? Number(body.subjectId) : null) : existing.subjectId),
      joinDate: body.joinDate !== undefined ? String(body.joinDate) : existing.joinDate,
      status: ['Aktif', 'Tidak Aktif', 'Cuti'].includes(body.status) ? body.status : existing.status,
      photoUrl: typeof body.photoUrl === 'string' && validateDataUrlUpload(body.photoUrl) ? body.photoUrl : existing.photoUrl,
    };

    const actor = getActorInfo(req);
    appendActivity(db, actor.name, actor.role, 'Memperbarui Data Pegawai', 'Data Pegawai', db.employees[idx].fullName);
    saveDb(db);
    res.json({ employee: db.employees[idx] });
  });

  app.delete('/api/employees/:id', requireAuth, requireRoles('SUPER_ADMIN', 'OPERATOR_TU'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    const target = db.employees.find((e) => e.id === id);
    if (!target) {
      res.status(404).json({ error: 'Pegawai tidak ditemukan.' });
      return;
    }
    if (req.auth!.employeeId === id) {
      res.status(400).json({ error: 'Tidak dapat menghapus data pegawai yang sedang digunakan akun Anda.' });
      return;
    }
    db.employees = db.employees.filter((e) => e.id !== id);
    db.teaching_assignments = db.teaching_assignments.filter((t) => t.employeeId !== id);
    db.attendance = db.attendance.filter((a) => a.employeeId !== id);
    db.leave_requests = db.leave_requests.filter((l) => l.employeeId !== id);
    db.performance_assessments = db.performance_assessments.filter((p) => p.employeeId !== id);
    db.employee_evaluations = db.employee_evaluations.filter((ev) => ev.employeeId !== id);
    db.employee_documents = db.employee_documents.filter((d) => d.employeeId !== id);
    db.training_participants = db.training_participants.filter((tp) => tp.employeeId !== id);
    db.training_certificates = db.training_certificates.filter((tc) => tc.employeeId !== id);
    db.users.forEach((u) => {
      if (u.employeeId === id) u.employeeId = null;
    });

    const actor = getActorInfo(req);
    appendActivity(db, actor.name, actor.role, 'Menghapus Data Pegawai', 'Data Pegawai', target.fullName);
    saveDb(db);
    res.json({ success: true });
  });

  // ---------------------------------------------------------------------------
  // TEACHING ASSIGNMENTS (PEMBAGIAN TUGAS MENGAJAR)
  // ---------------------------------------------------------------------------
  app.get('/api/teaching-assignments', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    let list = db.teaching_assignments;
    if (req.auth!.roleCode === 'GURU') {
      list = list.filter((t) => t.employeeId === req.auth!.employeeId);
    }
    const enriched = list.map((t) => {
      const emp = db.employees.find((e) => e.id === t.employeeId);
      const subj = db.subjects.find((s) => s.id === t.subjectId);
      const cls = db.classes.find((c) => c.id === t.classId);
      return {
        ...t,
        employeeName: emp?.fullName ?? '-',
        employeeNip: emp?.nipNuptk ?? '-',
        subjectName: subj?.name ?? '-',
        className: cls?.name ?? '-',
        roomName: cls?.roomName ?? '-',
      };
    });
    res.json({ assignments: enriched });
  });

  app.post('/api/teaching-assignments', requireAuth, requireRoles('SUPER_ADMIN', 'OPERATOR_TU', 'KEPALA_SEKOLAH'), (req: AuthenticatedRequest, res) => {
    const body = req.body ?? {};
    if (!body.employeeId || !body.subjectId || !body.classId || !body.hoursPerWeek) {
      res.status(400).json({ error: 'Guru, mata pelajaran, kelas, dan jumlah jam mengajar wajib diisi.' });
      return;
    }
    const db = getDb();
    const isAutoApproved = req.auth!.roleCode === 'KEPALA_SEKOLAH' || req.auth!.roleCode === 'SUPER_ADMIN';
    const record = {
      id: nextId(db, 'teaching_assignments'),
      employeeId: Number(body.employeeId),
      subjectId: Number(body.subjectId),
      classId: Number(body.classId),
      academicYear: String(body.academicYear || db.institutions[0]?.academicYear || '2026/2027'),
      semester: body.semester === 'Genap' ? ('Genap' as const) : ('Ganjil' as const),
      hoursPerWeek: Math.max(1, Math.min(40, Number(body.hoursPerWeek))),
      scheduleDay: (['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'].includes(body.scheduleDay)
        ? body.scheduleDay
        : 'Senin') as 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu',
      scheduleStart: String(body.scheduleStart || '07:30'),
      scheduleEnd: String(body.scheduleEnd || '09:00'),
      additionalRole: String(body.additionalRole || '').trim(),
      notes: String(body.notes || '').trim(),
      approvalStatus: isAutoApproved ? ('Disetujui' as const) : ('Menunggu Persetujuan' as const),
      approvedBy: isAutoApproved ? req.auth!.userId : null,
      approvedAt: isAutoApproved ? new Date().toISOString().slice(0, 10) : null,
      approvalNote: isAutoApproved ? 'Disetujui langsung saat pembuatan' : '',
      createdAt: new Date().toISOString(),
    };
    db.teaching_assignments.unshift(record);
    const emp = db.employees.find((e) => e.id === record.employeeId);
    const actor = getActorInfo(req);
    appendActivity(db, actor.name, actor.role, 'Menambah Pembagian Tugas', 'Pembagian Tugas', `${emp?.fullName ?? 'Guru'} (${record.hoursPerWeek} JP)`);
    if (!isAutoApproved) {
      pushNotification(db, {
        targetRoleCode: 'KEPALA_SEKOLAH',
        title: 'Pembagian Tugas Baru Menunggu Persetujuan',
        message: `Penugasan mengajar untuk ${emp?.fullName ?? 'Guru'} (${record.hoursPerWeek} JP) telah diajukan.`,
        type: 'warning',
        linkModule: 'teaching-assignments',
      });
    }
    saveDb(db);
    res.status(201).json({ assignment: record });
  });

  app.put('/api/teaching-assignments/:id', requireAuth, requireRoles('SUPER_ADMIN', 'OPERATOR_TU', 'KEPALA_SEKOLAH'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    const idx = db.teaching_assignments.findIndex((t) => t.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Pembagian tugas tidak ditemukan.' });
      return;
    }
    const body = req.body ?? {};
    const cur = db.teaching_assignments[idx];
    db.teaching_assignments[idx] = {
      ...cur,
      employeeId: body.employeeId ? Number(body.employeeId) : cur.employeeId,
      subjectId: body.subjectId ? Number(body.subjectId) : cur.subjectId,
      classId: body.classId ? Number(body.classId) : cur.classId,
      academicYear: body.academicYear ?? cur.academicYear,
      semester: body.semester === 'Genap' || body.semester === 'Ganjil' ? body.semester : cur.semester,
      hoursPerWeek: body.hoursPerWeek ? Math.max(1, Math.min(40, Number(body.hoursPerWeek))) : cur.hoursPerWeek,
      scheduleDay: body.scheduleDay ?? cur.scheduleDay,
      scheduleStart: body.scheduleStart ?? cur.scheduleStart,
      scheduleEnd: body.scheduleEnd ?? cur.scheduleEnd,
      additionalRole: body.additionalRole !== undefined ? String(body.additionalRole).trim() : cur.additionalRole,
      notes: body.notes !== undefined ? String(body.notes).trim() : cur.notes,
      approvalStatus: req.auth!.roleCode === 'OPERATOR_TU' ? 'Menunggu Persetujuan' : cur.approvalStatus,
    };
    saveDb(db);
    res.json({ assignment: db.teaching_assignments[idx] });
  });

  app.patch('/api/teaching-assignments/:id/approve', requireAuth, requireRoles('SUPER_ADMIN', 'KEPALA_SEKOLAH'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const { approvalStatus, approvalNote } = req.body ?? {};
    if (!['Disetujui', 'Revisi'].includes(approvalStatus)) {
      res.status(400).json({ error: 'Status persetujuan harus Disetujui atau Revisi.' });
      return;
    }
    const db = getDb();
    const item = db.teaching_assignments.find((t) => t.id === id);
    if (!item) {
      res.status(404).json({ error: 'Data tugas mengajar tidak ditemukan.' });
      return;
    }
    item.approvalStatus = approvalStatus;
    item.approvedBy = req.auth!.userId;
    item.approvedAt = new Date().toISOString().slice(0, 10);
    item.approvalNote = typeof approvalNote === 'string' ? approvalNote.trim() : '';

    const emp = db.employees.find((e) => e.id === item.employeeId);
    const actor = getActorInfo(req);
    appendActivity(db, actor.name, actor.role, `${approvalStatus} Pembagian Tugas`, 'Pembagian Tugas', emp?.fullName ?? `ID ${id}`);
    pushNotification(db, {
      targetRoleCode: 'GURU',
      title: `Jadwal Mengajar ${approvalStatus}`,
      message: `Pembagian tugas ${emp?.fullName ?? ''} berstatus ${approvalStatus}.`,
      type: approvalStatus === 'Disetujui' ? 'success' : 'warning',
      linkModule: 'teaching-assignments',
    });
    saveDb(db);
    res.json({ assignment: item });
  });

  app.delete('/api/teaching-assignments/:id', requireAuth, requireRoles('SUPER_ADMIN', 'OPERATOR_TU', 'KEPALA_SEKOLAH'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    db.teaching_assignments = db.teaching_assignments.filter((t) => t.id !== id);
    saveDb(db);
    res.json({ success: true });
  });

  // ---------------------------------------------------------------------------
  // PERFORMANCE ASSESSMENTS (PENILAIAN KINERJA GURU)
  // ---------------------------------------------------------------------------
  app.get('/api/performance-assessments', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    let list = db.performance_assessments;
    if (req.auth!.roleCode === 'GURU') {
      list = list.filter((p) => p.employeeId === req.auth!.employeeId);
    }
    const enriched = list.map((p) => {
      const emp = db.employees.find((e) => e.id === p.employeeId);
      const pos = emp ? db.positions.find((po) => po.id === emp.positionId) : null;
      const assessor = db.employees.find((e) => e.id === p.assessorId);
      return {
        ...p,
        employeeName: emp?.fullName ?? '-',
        employeeNip: emp?.nipNuptk ?? '-',
        positionName: pos?.name ?? '-',
        assessorName: assessor?.fullName ?? 'Kepala Sekolah',
      };
    });
    res.json({ assessments: enriched });
  });

  app.post('/api/performance-assessments', requireAuth, requireRoles('SUPER_ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR_TU'), (req: AuthenticatedRequest, res) => {
    const body = req.body ?? {};
    if (!body.employeeId || !body.period || !Array.isArray(body.scores) || body.scores.length === 0) {
      res.status(400).json({ error: 'Pegawai, periode, dan skor indikator wajib diisi.' });
      return;
    }
    const db = getDb();
    const cleanScores = body.scores.map((s: { indicatorId: number; score: number }) => ({
      indicatorId: Number(s.indicatorId),
      score: Math.max(1, Math.min(5, Math.round(Number(s.score) || 1))),
    }));
    const totalScore = cleanScores.reduce((sum: number, s: { score: number }) => sum + s.score, 0);
    const averageScore = Number((totalScore / cleanScores.length).toFixed(2));
    const percentageScore = Number(((averageScore / 5) * 100).toFixed(1));
    const predicate = computePredicate(percentageScore);

    const record = {
      id: nextId(db, 'performance_assessments'),
      employeeId: Number(body.employeeId),
      assessorId: req.auth!.employeeId ?? 1,
      period: String(body.period).trim(),
      assessmentDate: String(body.assessmentDate || new Date().toISOString().slice(0, 10)),
      scores: cleanScores,
      totalScore,
      averageScore,
      percentageScore,
      predicate,
      assessorNotes: String(body.assessorNotes ?? '').trim(),
      evidenceNote: String(body.evidenceNote ?? '').trim(),
      createdAt: new Date().toISOString(),
    };
    db.performance_assessments.unshift(record);
    const emp = db.employees.find((e) => e.id === record.employeeId);
    const actor = getActorInfo(req);
    appendActivity(db, actor.name, actor.role, 'Menerbitkan Penilaian Kinerja', 'Penilaian Kinerja', `${emp?.fullName ?? ''} (${percentageScore} · ${predicate})`);
    pushNotification(db, {
      targetRoleCode: 'GURU',
      title: 'Hasil Penilaian Kinerja Baru',
      message: `Penilaian kinerja periode ${record.period} untuk ${emp?.fullName ?? 'Guru'} telah diterbitkan.`,
      type: 'info',
      linkModule: 'performance',
    });
    saveDb(db);
    res.status(201).json({ assessment: record });
  });

  app.put('/api/performance-assessments/:id', requireAuth, requireRoles('SUPER_ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR_TU'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    const idx = db.performance_assessments.findIndex((p) => p.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Penilaian kinerja tidak ditemukan.' });
      return;
    }
    const body = req.body ?? {};
    const cur = db.performance_assessments[idx];
    const cleanScores = Array.isArray(body.scores)
      ? body.scores.map((s: { indicatorId: number; score: number }) => ({
          indicatorId: Number(s.indicatorId),
          score: Math.max(1, Math.min(5, Math.round(Number(s.score) || 1))),
        }))
      : cur.scores;
    const totalScore = cleanScores.reduce((sum: number, s: { score: number }) => sum + s.score, 0);
    const averageScore = Number((totalScore / cleanScores.length).toFixed(2));
    const percentageScore = Number(((averageScore / 5) * 100).toFixed(1));
    db.performance_assessments[idx] = {
      ...cur,
      period: body.period ? String(body.period).trim() : cur.period,
      assessmentDate: body.assessmentDate ?? cur.assessmentDate,
      scores: cleanScores,
      totalScore,
      averageScore,
      percentageScore,
      predicate: computePredicate(percentageScore),
      assessorNotes: body.assessorNotes !== undefined ? String(body.assessorNotes).trim() : cur.assessorNotes,
      evidenceNote: body.evidenceNote !== undefined ? String(body.evidenceNote).trim() : cur.evidenceNote,
    };
    saveDb(db);
    res.json({ assessment: db.performance_assessments[idx] });
  });

  app.delete('/api/performance-assessments/:id', requireAuth, requireRoles('SUPER_ADMIN', 'KEPALA_SEKOLAH'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    db.performance_assessments = db.performance_assessments.filter((p) => p.id !== id);
    saveDb(db);
    res.json({ success: true });
  });

  // ---------------------------------------------------------------------------
  // TRAINING & DEVELOPMENT (PELATIHAN & PENGEMBANGAN SDM)
  // ---------------------------------------------------------------------------
  app.get('/api/trainings', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const programs = db.training_programs.map((prog) => ({
      ...prog,
      participantCount: db.training_participants.filter((tp) => tp.programId === prog.id).length,
    }));

    let participants = db.training_participants;
    if (req.auth!.roleCode === 'GURU') {
      participants = participants.filter((tp) => tp.employeeId === req.auth!.employeeId);
    }

    const enrichedParticipants = participants.map((tp) => {
      const emp = db.employees.find((e) => e.id === tp.employeeId);
      const pos = emp ? db.positions.find((po) => po.id === emp.positionId) : null;
      const prog = db.training_programs.find((p) => p.id === tp.programId);
      const cert = db.training_certificates.find((c) => c.participantId === tp.id) ?? null;
      return {
        ...tp,
        employeeName: emp?.fullName ?? '-',
        positionName: pos?.name ?? '-',
        programTitle: prog?.title ?? '-',
        programStartDate: prog?.startDate ?? '-',
        certificate: cert,
      };
    });

    res.json({ programs, participants: enrichedParticipants });
  });

  app.post('/api/trainings/programs', requireAuth, requireRoles('SUPER_ADMIN', 'OPERATOR_TU', 'KEPALA_SEKOLAH'), (req: AuthenticatedRequest, res) => {
    const body = req.body ?? {};
    if (!body.title || !body.startDate || !body.location) {
      res.status(400).json({ error: 'Nama pelatihan, tanggal, dan tempat pelaksanaan wajib diisi.' });
      return;
    }
    const db = getDb();
    const autoApprove = req.auth!.roleCode === 'KEPALA_SEKOLAH' || req.auth!.roleCode === 'SUPER_ADMIN';
    const prog = {
      id: nextId(db, 'training_programs'),
      title: String(body.title).trim(),
      trainingType: (['Workshop', 'Diklat', 'Seminar', 'Sertifikasi', 'In-House Training'].includes(body.trainingType)
        ? body.trainingType
        : 'Workshop') as 'Workshop' | 'Diklat' | 'Seminar' | 'Sertifikasi' | 'In-House Training',
      startDate: String(body.startDate),
      endDate: String(body.endDate || body.startDate),
      location: String(body.location).trim(),
      instructor: String(body.instructor || 'Narasumber Internal').trim(),
      budget: Math.max(0, Number(body.budget) || 0),
      status: (['Terjadwal', 'Berlangsung', 'Selesai', 'Dibatalkan'].includes(body.status)
        ? body.status
        : 'Terjadwal') as 'Terjadwal' | 'Berlangsung' | 'Selesai' | 'Dibatalkan',
      description: String(body.description || '').trim(),
      approvalStatus: autoApprove ? ('Disetujui' as const) : ('Menunggu Persetujuan' as const),
      approvedBy: autoApprove ? req.auth!.userId : null,
      createdAt: new Date().toISOString(),
    };
    db.training_programs.unshift(prog);
    const actor = getActorInfo(req);
    appendActivity(db, actor.name, actor.role, 'Membuat Program Pelatihan', 'Pelatihan & Pengembangan', prog.title);
    saveDb(db);
    res.status(201).json({ program: prog });
  });

  app.put('/api/trainings/programs/:id', requireAuth, requireRoles('SUPER_ADMIN', 'OPERATOR_TU', 'KEPALA_SEKOLAH'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    const idx = db.training_programs.findIndex((p) => p.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Program pelatihan tidak ditemukan.' });
      return;
    }
    const body = req.body ?? {};
    const cur = db.training_programs[idx];
    db.training_programs[idx] = {
      ...cur,
      title: body.title ? String(body.title).trim() : cur.title,
      trainingType: body.trainingType ?? cur.trainingType,
      startDate: body.startDate ?? cur.startDate,
      endDate: body.endDate ?? cur.endDate,
      location: body.location ?? cur.location,
      instructor: body.instructor ?? cur.instructor,
      budget: body.budget !== undefined ? Math.max(0, Number(body.budget)) : cur.budget,
      status: body.status ?? cur.status,
      description: body.description !== undefined ? String(body.description).trim() : cur.description,
    };
    saveDb(db);
    res.json({ program: db.training_programs[idx] });
  });

  app.patch('/api/trainings/programs/:id/approve', requireAuth, requireRoles('SUPER_ADMIN', 'KEPALA_SEKOLAH'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const { approvalStatus } = req.body ?? {};
    if (!['Disetujui', 'Revisi'].includes(approvalStatus)) {
      res.status(400).json({ error: 'Status persetujuan tidak valid.' });
      return;
    }
    const db = getDb();
    const prog = db.training_programs.find((p) => p.id === id);
    if (!prog) {
      res.status(404).json({ error: 'Program pelatihan tidak ditemukan.' });
      return;
    }
    prog.approvalStatus = approvalStatus;
    prog.approvedBy = req.auth!.userId;
    const actor = getActorInfo(req);
    appendActivity(db, actor.name, actor.role, `${approvalStatus} Program Pelatihan`, 'Pelatihan', prog.title);
    saveDb(db);
    res.json({ program: prog });
  });

  app.delete('/api/trainings/programs/:id', requireAuth, requireRoles('SUPER_ADMIN', 'OPERATOR_TU'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    db.training_programs = db.training_programs.filter((p) => p.id !== id);
    db.training_participants = db.training_participants.filter((tp) => tp.programId !== id);
    db.training_certificates = db.training_certificates.filter((tc) => tc.programId !== id);
    saveDb(db);
    res.json({ success: true });
  });

  app.post('/api/trainings/participants', requireAuth, (req: AuthenticatedRequest, res) => {
    const body = req.body ?? {};
    const programId = Number(body.programId);
    const employeeId = req.auth!.roleCode === 'GURU' ? req.auth!.employeeId : Number(body.employeeId);
    if (!programId || !employeeId) {
      res.status(400).json({ error: 'Program dan pegawai peserta wajib dipilih.' });
      return;
    }
    const db = getDb();
    if (db.training_participants.some((tp) => tp.programId === programId && tp.employeeId === employeeId)) {
      res.status(409).json({ error: 'Pegawai sudah terdaftar pada pelatihan ini.' });
      return;
    }
    const record = {
      id: nextId(db, 'training_participants'),
      programId,
      employeeId,
      participationStatus: 'Terdaftar' as const,
      evaluationScore: null,
      evaluationNotes: '',
      createdAt: new Date().toISOString(),
    };
    db.training_participants.push(record);
    saveDb(db);
    res.status(201).json({ participant: record });
  });

  app.put('/api/trainings/participants/:id', requireAuth, requireRoles('SUPER_ADMIN', 'OPERATOR_TU', 'KEPALA_SEKOLAH'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    const item = db.training_participants.find((tp) => tp.id === id);
    if (!item) {
      res.status(404).json({ error: 'Peserta pelatihan tidak ditemukan.' });
      return;
    }
    const body = req.body ?? {};
    if (['Terdaftar', 'Sedang Berjalan', 'Selesai', 'Tidak Hadir'].includes(body.participationStatus)) {
      item.participationStatus = body.participationStatus;
    }
    if (body.evaluationScore !== undefined && body.evaluationScore !== null && body.evaluationScore !== '') {
      item.evaluationScore = Math.max(0, Math.min(100, Number(body.evaluationScore)));
    }
    if (body.evaluationNotes !== undefined) {
      item.evaluationNotes = String(body.evaluationNotes).trim();
    }
    saveDb(db);
    res.json({ participant: item });
  });

  app.delete('/api/trainings/participants/:id', requireAuth, requireRoles('SUPER_ADMIN', 'OPERATOR_TU'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    db.training_participants = db.training_participants.filter((tp) => tp.id !== id);
    db.training_certificates = db.training_certificates.filter((tc) => tc.participantId !== id);
    saveDb(db);
    res.json({ success: true });
  });

  app.post('/api/trainings/certificates', requireAuth, (req: AuthenticatedRequest, res) => {
    const body = req.body ?? {};
    const participantId = Number(body.participantId);
    if (!participantId || !body.certificateNumber) {
      res.status(400).json({ error: 'Peserta dan nomor sertifikat wajib diisi.' });
      return;
    }
    const fileDataUrl = String(body.fileDataUrl || '');
    if (!validateDataUrlUpload(fileDataUrl)) {
      res.status(400).json({ error: 'Format atau ukuran file sertifikat tidak valid (maks. 2.5MB).' });
      return;
    }
    const db = getDb();
    const participant = db.training_participants.find((tp) => tp.id === participantId);
    if (!participant) {
      res.status(404).json({ error: 'Data keikutsertaan tidak ditemukan.' });
      return;
    }
    if (req.auth!.roleCode === 'GURU' && participant.employeeId !== req.auth!.employeeId) {
      res.status(403).json({ error: 'Anda hanya dapat mengunggah sertifikat milik sendiri.' });
      return;
    }

    // Replace existing certificate if present
    db.training_certificates = db.training_certificates.filter((c) => c.participantId !== participantId);
    const cert = {
      id: nextId(db, 'training_certificates'),
      participantId,
      employeeId: participant.employeeId,
      programId: participant.programId,
      certificateNumber: String(body.certificateNumber).trim(),
      issueDate: String(body.issueDate || new Date().toISOString().slice(0, 10)),
      fileName: String(body.fileName || 'Sertifikat_Pelatihan.pdf'),
      fileDataUrl,
      uploadedAt: new Date().toISOString(),
    };
    db.training_certificates.push(cert);
    saveDb(db);
    res.status(201).json({ certificate: cert });
  });

  // ---------------------------------------------------------------------------
  // EMPLOYEE EVALUATIONS (EVALUASI PEGAWAI)
  // ---------------------------------------------------------------------------
  app.get('/api/evaluations', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    let list = db.employee_evaluations;
    if (req.auth!.roleCode === 'GURU') {
      list = list.filter((ev) => ev.employeeId === req.auth!.employeeId);
    }
    const enriched = list.map((ev) => {
      const emp = db.employees.find((e) => e.id === ev.employeeId);
      const pos = emp ? db.positions.find((p) => p.id === emp.positionId) : null;
      const evaluator = db.employees.find((e) => e.id === ev.evaluatorId);
      return {
        ...ev,
        employeeName: emp?.fullName ?? '-',
        positionName: pos?.name ?? '-',
        evaluatorName: evaluator?.fullName ?? 'Kepala Sekolah',
      };
    });
    res.json({ evaluations: enriched });
  });

  app.post('/api/evaluations', requireAuth, requireRoles('SUPER_ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR_TU'), (req: AuthenticatedRequest, res) => {
    const body = req.body ?? {};
    if (!body.employeeId || !body.period || !body.strengths) {
      res.status(400).json({ error: 'Pegawai, periode, dan analisis kelebihan wajib diisi.' });
      return;
    }
    const db = getDb();
    const record = {
      id: nextId(db, 'employee_evaluations'),
      employeeId: Number(body.employeeId),
      evaluatorId: req.auth!.employeeId ?? 1,
      period: String(body.period).trim(),
      previousScore: Number(body.previousScore) || 0,
      currentScore: Number(body.currentScore) || 0,
      strengths: String(body.strengths).trim(),
      weaknesses: String(body.weaknesses ?? '').trim(),
      competencyRecommendations: String(body.competencyRecommendations ?? '').trim(),
      principalNotes: String(body.principalNotes ?? '').trim(),
      followUpPlan: String(body.followUpPlan ?? '').trim(),
      targetDate: String(body.targetDate || new Date().toISOString().slice(0, 10)),
      followUpStatus: (['Belum Dimulai', 'Sedang Berjalan', 'Selesai'].includes(body.followUpStatus)
        ? body.followUpStatus
        : 'Belum Dimulai') as 'Belum Dimulai' | 'Sedang Berjalan' | 'Selesai',
      createdAt: new Date().toISOString(),
    };
    db.employee_evaluations.unshift(record);
    const emp = db.employees.find((e) => e.id === record.employeeId);
    const actor = getActorInfo(req);
    appendActivity(db, actor.name, actor.role, 'Menambahkan Evaluasi Pegawai', 'Evaluasi Pegawai', `${emp?.fullName ?? ''} · ${record.period}`);
    saveDb(db);
    res.status(201).json({ evaluation: record });
  });

  app.put('/api/evaluations/:id', requireAuth, requireRoles('SUPER_ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR_TU'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    const idx = db.employee_evaluations.findIndex((ev) => ev.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Evaluasi pegawai tidak ditemukan.' });
      return;
    }
    const body = req.body ?? {};
    const cur = db.employee_evaluations[idx];
    db.employee_evaluations[idx] = {
      ...cur,
      period: body.period ?? cur.period,
      previousScore: body.previousScore !== undefined ? Number(body.previousScore) : cur.previousScore,
      currentScore: body.currentScore !== undefined ? Number(body.currentScore) : cur.currentScore,
      strengths: body.strengths ?? cur.strengths,
      weaknesses: body.weaknesses ?? cur.weaknesses,
      competencyRecommendations: body.competencyRecommendations ?? cur.competencyRecommendations,
      principalNotes: body.principalNotes ?? cur.principalNotes,
      followUpPlan: body.followUpPlan ?? cur.followUpPlan,
      targetDate: body.targetDate ?? cur.targetDate,
      followUpStatus: body.followUpStatus ?? cur.followUpStatus,
    };
    saveDb(db);
    res.json({ evaluation: db.employee_evaluations[idx] });
  });

  app.delete('/api/evaluations/:id', requireAuth, requireRoles('SUPER_ADMIN', 'KEPALA_SEKOLAH'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    db.employee_evaluations = db.employee_evaluations.filter((ev) => ev.id !== id);
    saveDb(db);
    res.json({ success: true });
  });

  // ---------------------------------------------------------------------------
  // ATTENDANCE & LEAVE REQUESTS (KEHADIRAN & IZIN)
  // ---------------------------------------------------------------------------
  app.get('/api/attendance', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    let list = db.attendance;
    if (req.auth!.roleCode === 'GURU') {
      list = list.filter((a) => a.employeeId === req.auth!.employeeId);
    }
    const enriched = list
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((a) => {
        const emp = db.employees.find((e) => e.id === a.employeeId);
        const pos = emp ? db.positions.find((p) => p.id === emp.positionId) : null;
        return {
          ...a,
          employeeName: emp?.fullName ?? '-',
          positionName: pos?.name ?? '-',
        };
      });
    res.json({ attendance: enriched });
  });

  app.post('/api/attendance/check-in', requireAuth, (req: AuthenticatedRequest, res) => {
    const employeeId = req.auth!.employeeId;
    if (!employeeId) {
      res.status(400).json({ error: 'Akun ini belum ditautkan ke data pegawai.' });
      return;
    }
    const db = getDb();
    const today = new Date().toISOString().slice(0, 10);
    const nowTime = new Date().toTimeString().slice(0, 5);
    const workStart = db.institutions[0]?.workStartTime || '07:15';
    const isLate = nowTime > workStart;

    let record = db.attendance.find((a) => a.employeeId === employeeId && a.date === today);
    if (record) {
      if (record.checkInTime && record.checkInTime !== '-') {
        res.status(409).json({ error: `Anda sudah melakukan absen masuk hari ini pukul ${record.checkInTime}.` });
        return;
      }
      record.checkInTime = nowTime;
      record.status = 'Hadir';
      record.isLate = isLate;
      record.notes = isLate ? `Terlambat (masuk ${nowTime})` : 'Tepat waktu';
    } else {
      record = {
        id: nextId(db, 'attendance'),
        employeeId,
        date: today,
        checkInTime: nowTime,
        checkOutTime: '',
        status: 'Hadir',
        isLate,
        notes: isLate ? `Terlambat (masuk ${nowTime})` : 'Tepat waktu',
        recordedBy: req.auth!.userId,
        createdAt: new Date().toISOString(),
      };
      db.attendance.unshift(record);
    }

    const actor = getActorInfo(req);
    appendActivity(db, actor.name, actor.role, 'Absensi Masuk', 'Kehadiran', `Check-in pukul ${nowTime}`);
    saveDb(db);
    res.json({ record });
  });

  app.post('/api/attendance/check-out', requireAuth, (req: AuthenticatedRequest, res) => {
    const employeeId = req.auth!.employeeId;
    if (!employeeId) {
      res.status(400).json({ error: 'Akun ini belum ditautkan ke data pegawai.' });
      return;
    }
    const db = getDb();
    const today = new Date().toISOString().slice(0, 10);
    const nowTime = new Date().toTimeString().slice(0, 5);
    const record = db.attendance.find((a) => a.employeeId === employeeId && a.date === today);
    if (!record || !record.checkInTime || record.checkInTime === '-') {
      res.status(400).json({ error: 'Silakan lakukan absen masuk terlebih dahulu sebelum absen pulang.' });
      return;
    }
    record.checkOutTime = nowTime;
    const actor = getActorInfo(req);
    appendActivity(db, actor.name, actor.role, 'Absensi Pulang', 'Kehadiran', `Check-out pukul ${nowTime}`);
    saveDb(db);
    res.json({ record });
  });

  app.post('/api/attendance', requireAuth, requireRoles('SUPER_ADMIN', 'OPERATOR_TU', 'KEPALA_SEKOLAH'), (req: AuthenticatedRequest, res) => {
    const body = req.body ?? {};
    if (!body.employeeId || !body.date || !body.status) {
      res.status(400).json({ error: 'Pegawai, tanggal, dan status kehadiran wajib diisi.' });
      return;
    }
    const db = getDb();
    const empId = Number(body.employeeId);
    const dateStr = String(body.date);
    const workStart = db.institutions[0]?.workStartTime || '07:15';
    const checkIn = String(body.checkInTime || (body.status === 'Hadir' ? '07:10' : '-'));
    const isLate = body.status === 'Hadir' && checkIn !== '-' && checkIn > workStart;

    const existing = db.attendance.find((a) => a.employeeId === empId && a.date === dateStr);
    if (existing) {
      existing.status = body.status;
      existing.checkInTime = checkIn;
      existing.checkOutTime = String(body.checkOutTime || '');
      existing.isLate = isLate;
      existing.notes = String(body.notes ?? '');
      saveDb(db);
      res.json({ record: existing });
      return;
    }

    const record = {
      id: nextId(db, 'attendance'),
      employeeId: empId,
      date: dateStr,
      checkInTime: checkIn,
      checkOutTime: String(body.checkOutTime || ''),
      status: body.status,
      isLate,
      notes: String(body.notes ?? ''),
      recordedBy: req.auth!.userId,
      createdAt: new Date().toISOString(),
    };
    db.attendance.unshift(record);
    saveDb(db);
    res.status(201).json({ record });
  });

  app.delete('/api/attendance/:id', requireAuth, requireRoles('SUPER_ADMIN', 'OPERATOR_TU'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    db.attendance = db.attendance.filter((a) => a.id !== id);
    saveDb(db);
    res.json({ success: true });
  });

  app.get('/api/leave-requests', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    let list = db.leave_requests;
    if (req.auth!.roleCode === 'GURU') {
      list = list.filter((l) => l.employeeId === req.auth!.employeeId);
    }
    const enriched = list.map((l) => {
      const emp = db.employees.find((e) => e.id === l.employeeId);
      const pos = emp ? db.positions.find((p) => p.id === emp.positionId) : null;
      return {
        ...l,
        employeeName: emp?.fullName ?? '-',
        positionName: pos?.name ?? '-',
      };
    });
    res.json({ leaveRequests: enriched });
  });

  app.post('/api/leave-requests', requireAuth, (req: AuthenticatedRequest, res) => {
    const body = req.body ?? {};
    const employeeId = req.auth!.roleCode === 'GURU' ? req.auth!.employeeId : Number(body.employeeId || req.auth!.employeeId);
    if (!employeeId || !body.startDate || !body.endDate || !body.reason) {
      res.status(400).json({ error: 'Pegawai, tanggal mulai/selesai, dan alasan wajib diisi.' });
      return;
    }
    const db = getDb();
    const record = {
      id: nextId(db, 'leave_requests'),
      employeeId,
      leaveType: (['Izin', 'Sakit', 'Cuti Tahunan', 'Cuti Khusus'].includes(body.leaveType)
        ? body.leaveType
        : 'Izin') as 'Izin' | 'Sakit' | 'Cuti Tahunan' | 'Cuti Khusus',
      startDate: String(body.startDate),
      endDate: String(body.endDate),
      reason: String(body.reason).trim(),
      attachmentName: String(body.attachmentName || ''),
      status: 'Menunggu' as const,
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: '',
      createdAt: new Date().toISOString(),
    };
    db.leave_requests.unshift(record);
    const emp = db.employees.find((e) => e.id === employeeId);
    const actor = getActorInfo(req);
    appendActivity(db, actor.name, actor.role, 'Mengajukan Izin/Cuti', 'Kehadiran', `${emp?.fullName ?? ''} (${record.leaveType})`);
    pushNotification(db, {
      targetRoleCode: 'KEPALA_SEKOLAH',
      title: `Pengajuan ${record.leaveType} Baru`,
      message: `${emp?.fullName ?? 'Pegawai'} mengajukan ${record.leaveType} (${record.startDate} s.d. ${record.endDate}).`,
      type: 'warning',
      linkModule: 'attendance',
    });
    saveDb(db);
    res.status(201).json({ leaveRequest: record });
  });

  app.patch('/api/leave-requests/:id/review', requireAuth, requireRoles('SUPER_ADMIN', 'KEPALA_SEKOLAH', 'OPERATOR_TU'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const { status, reviewNote } = req.body ?? {};
    if (!['Disetujui', 'Ditolak'].includes(status)) {
      res.status(400).json({ error: 'Status persetujuan harus Disetujui atau Ditolak.' });
      return;
    }
    const db = getDb();
    const item = db.leave_requests.find((l) => l.id === id);
    if (!item) {
      res.status(404).json({ error: 'Pengajuan izin/cuti tidak ditemukan.' });
      return;
    }
    item.status = status;
    item.reviewedBy = req.auth!.userId;
    item.reviewedAt = new Date().toISOString().slice(0, 10);
    item.reviewNote = typeof reviewNote === 'string' ? reviewNote.trim() : '';

    // If approved, insert/update attendance record for startDate
    if (status === 'Disetujui') {
      const mappedStatus = item.leaveType === 'Sakit' ? 'Sakit' : item.leaveType === 'Izin' ? 'Izin' : 'Cuti';
      const existingAtt = db.attendance.find((a) => a.employeeId === item.employeeId && a.date === item.startDate);
      if (existingAtt) {
        existingAtt.status = mappedStatus;
        existingAtt.notes = item.reason;
      } else {
        db.attendance.unshift({
          id: nextId(db, 'attendance'),
          employeeId: item.employeeId,
          date: item.startDate,
          checkInTime: '-',
          checkOutTime: '-',
          status: mappedStatus,
          isLate: false,
          notes: item.reason,
          recordedBy: req.auth!.userId,
          createdAt: new Date().toISOString(),
        });
      }
    }

    const emp = db.employees.find((e) => e.id === item.employeeId);
    const actor = getActorInfo(req);
    appendActivity(db, actor.name, actor.role, `${status} Pengajuan ${item.leaveType}`, 'Kehadiran', emp?.fullName ?? '');
    saveDb(db);
    res.json({ leaveRequest: item });
  });

  // ---------------------------------------------------------------------------
  // EMPLOYEE DOCUMENTS (DOKUMEN KEPEGAWAIAN)
  // ---------------------------------------------------------------------------
  app.get('/api/documents', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    let list = db.employee_documents;
    if (req.auth!.roleCode === 'GURU') {
      list = list.filter(
        (d) =>
          (d.employeeId === req.auth!.employeeId && d.accessLevel !== 'Khusus Pimpinan/TU') ||
          d.accessLevel === 'Publik Internal',
      );
    }
    const enriched = list.map((d) => {
      const emp = db.employees.find((e) => e.id === d.employeeId);
      const pos = emp ? db.positions.find((p) => p.id === emp.positionId) : null;
      return {
        ...d,
        employeeName: emp?.fullName ?? '-',
        positionName: pos?.name ?? '-',
      };
    });
    res.json({ documents: enriched });
  });

  app.post('/api/documents', requireAuth, (req: AuthenticatedRequest, res) => {
    const body = req.body ?? {};
    const isGuru = req.auth!.roleCode === 'GURU';
    const employeeId = isGuru ? req.auth!.employeeId : Number(body.employeeId);
    if (!employeeId || !body.title || !body.category) {
      res.status(400).json({ error: 'Pegawai, judul dokumen, dan kategori wajib diisi.' });
      return;
    }
    const fileDataUrl = String(body.fileDataUrl || '');
    if (!validateDataUrlUpload(fileDataUrl)) {
      res.status(400).json({ error: 'Format file tidak didukung atau melebihi batas 2.5MB.' });
      return;
    }
    const db = getDb();
    const doc = {
      id: nextId(db, 'employee_documents'),
      employeeId,
      title: String(body.title).trim(),
      category: body.category,
      documentNumber: String(body.documentNumber || '-').trim(),
      issueDate: String(body.issueDate || new Date().toISOString().slice(0, 10)),
      accessLevel: isGuru
        ? ('Pribadi & Pimpinan' as const)
        : (['Publik Internal', 'Pribadi & Pimpinan', 'Khusus Pimpinan/TU'].includes(body.accessLevel)
            ? body.accessLevel
            : ('Pribadi & Pimpinan' as const)),
      fileName: String(body.fileName || `${String(body.title).slice(0, 24).replace(/\s+/g, '_')}.pdf`),
      fileType: String(body.fileType || 'application/pdf'),
      fileSize: Number(body.fileSize) || 124000,
      fileDataUrl,
      uploadedBy: req.auth!.userId,
      createdAt: new Date().toISOString(),
    };
    db.employee_documents.unshift(doc);
    const actor = getActorInfo(req);
    appendActivity(db, actor.name, actor.role, 'Mengunggah Dokumen', 'Dokumen Kepegawaian', doc.title);
    saveDb(db);
    res.status(201).json({ document: doc });
  });

  app.put('/api/documents/:id', requireAuth, requireRoles('SUPER_ADMIN', 'OPERATOR_TU', 'KEPALA_SEKOLAH'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    const doc = db.employee_documents.find((d) => d.id === id);
    if (!doc) {
      res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
      return;
    }
    const body = req.body ?? {};
    if (['Publik Internal', 'Pribadi & Pimpinan', 'Khusus Pimpinan/TU'].includes(body.accessLevel)) {
      doc.accessLevel = body.accessLevel;
    }
    if (body.title) doc.title = String(body.title).trim();
    if (body.documentNumber !== undefined) doc.documentNumber = String(body.documentNumber).trim();
    saveDb(db);
    res.json({ document: doc });
  });

  app.delete('/api/documents/:id', requireAuth, requireRoles('SUPER_ADMIN', 'OPERATOR_TU'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    db.employee_documents = db.employee_documents.filter((d) => d.id !== id);
    saveDb(db);
    res.json({ success: true });
  });

  // ---------------------------------------------------------------------------
  // NOTIFICATIONS
  // ---------------------------------------------------------------------------
  app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const userId = req.auth!.userId;
    const roleCode = req.auth!.roleCode;
    const items = db.notifications
      .filter(
        (n) =>
          (n.userId === null && (n.targetRoleCode === null || n.targetRoleCode === roleCode)) ||
          n.userId === userId,
      )
      .map((n) => ({
        id: n.id,
        userId: n.userId,
        targetRoleCode: n.targetRoleCode,
        title: n.title,
        message: n.message,
        type: n.type,
        linkModule: n.linkModule,
        isRead: n.readByUserIds.includes(userId),
        createdAt: n.createdAt,
      }));
    res.json({ notifications: items });
  });

  app.patch('/api/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    const n = db.notifications.find((item) => item.id === id);
    if (n && !n.readByUserIds.includes(req.auth!.userId)) {
      n.readByUserIds.push(req.auth!.userId);
      saveDb(db);
    }
    res.json({ success: true });
  });

  app.post('/api/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const userId = req.auth!.userId;
    db.notifications.forEach((n) => {
      if (!n.readByUserIds.includes(userId)) {
        n.readByUserIds.push(userId);
      }
    });
    saveDb(db);
    res.json({ success: true });
  });

  // ---------------------------------------------------------------------------
  // USER MANAGEMENT (MANAJEMEN PENGGUNA - SUPER ADMIN)
  // ---------------------------------------------------------------------------
  app.get('/api/users', requireAuth, requireRoles('SUPER_ADMIN'), (_req, res) => {
    const db = getDb();
    res.json({ users: db.users.map(sanitizeUser) });
  });

  app.post('/api/users', requireAuth, requireRoles('SUPER_ADMIN'), (req: AuthenticatedRequest, res) => {
    const body = req.body ?? {};
    if (!body.email || !body.fullName || !body.password || !body.roleId) {
      res.status(400).json({ error: 'Nama lengkap, email, peran, dan kata sandi wajib diisi.' });
      return;
    }
    const db = getDb();
    const emailNorm = String(body.email).trim().toLowerCase();
    if (db.users.some((u) => u.email.toLowerCase() === emailNorm)) {
      res.status(409).json({ error: 'Email sudah digunakan oleh akun lain.' });
      return;
    }
    const emp = body.employeeId ? db.employees.find((e) => e.id === Number(body.employeeId)) : null;
    const newUser: StoredUser = {
      id: nextId(db, 'users'),
      email: emailNorm,
      passwordHash: hashPassword(String(body.password)),
      fullName: String(body.fullName).trim(),
      roleId: Number(body.roleId),
      employeeId: emp ? emp.id : null,
      avatarUrl: emp?.photoUrl ?? '',
      isActive: body.isActive !== false,
      lastLoginAt: null,
      createdAt: new Date().toISOString(),
    };
    db.users.unshift(newUser);
    const actor = getActorInfo(req);
    appendActivity(db, actor.name, actor.role, 'Membuat Akun Pengguna', 'Manajemen Pengguna', newUser.email);
    saveDb(db);
    res.status(201).json({ user: sanitizeUser(newUser) });
  });

  app.put('/api/users/:id', requireAuth, requireRoles('SUPER_ADMIN'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    const user = db.users.find((u) => u.id === id);
    if (!user) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }
    const body = req.body ?? {};
    if (body.fullName) user.fullName = String(body.fullName).trim();
    if (body.roleId) user.roleId = Number(body.roleId);
    if (body.employeeId !== undefined) user.employeeId = body.employeeId ? Number(body.employeeId) : null;
    if (body.isActive !== undefined) user.isActive = Boolean(body.isActive);
    if (typeof body.password === 'string' && body.password.length >= 6) {
      user.passwordHash = hashPassword(body.password);
    }
    saveDb(db);
    res.json({ user: sanitizeUser(user) });
  });

  app.delete('/api/users/:id', requireAuth, requireRoles('SUPER_ADMIN'), (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    if (req.auth!.userId === id) {
      res.status(400).json({ error: 'Tidak dapat menghapus akun Anda sendiri yang sedang aktif.' });
      return;
    }
    const db = getDb();
    db.users = db.users.filter((u) => u.id !== id);
    saveDb(db);
    res.json({ success: true });
  });

  // ---------------------------------------------------------------------------
  // SYSTEM SETTINGS (PENGATURAN SISTEM - SUPER ADMIN)
  // ---------------------------------------------------------------------------
  app.put('/api/settings/institution', requireAuth, requireRoles('SUPER_ADMIN'), (req: AuthenticatedRequest, res) => {
    const body = req.body ?? {};
    const db = getDb();
    const cur = db.institutions[0];
    let nextLogoUrl = cur.logoUrl;
    if (typeof body.logoUrl === 'string') {
      const trimmedLogo = body.logoUrl.trim();
      if (
        trimmedLogo === '' ||
        trimmedLogo === '/src/assets/images/eduhr_brand_emblem_1797667560725.jpg'
      ) {
        nextLogoUrl = '/src/assets/images/eduhr_brand_emblem_1797667560725.jpg';
      } else if (
        trimmedLogo.startsWith('data:image/png;base64,') ||
        trimmedLogo.startsWith('data:image/jpeg;base64,') ||
        trimmedLogo.startsWith('data:image/webp;base64,')
      ) {
        if (!validateDataUrlUpload(trimmedLogo)) {
          res.status(400).json({ error: 'Ukuran logo lembaga maksimal 2.5 MB.' });
          return;
        }
        nextLogoUrl = trimmedLogo;
      }
    }

    db.institutions[0] = {
      ...cur,
      name: body.name ? String(body.name).trim() : cur.name,
      npsn: body.npsn !== undefined ? String(body.npsn).trim() : cur.npsn,
      accreditation: body.accreditation !== undefined ? String(body.accreditation).trim() : cur.accreditation,
      address: body.address !== undefined ? String(body.address).trim() : cur.address,
      phone: body.phone !== undefined ? String(body.phone).trim() : cur.phone,
      email: body.email !== undefined ? String(body.email).trim() : cur.email,
      website: body.website !== undefined ? String(body.website).trim() : cur.website,
      principalName: body.principalName !== undefined ? String(body.principalName).trim() : cur.principalName,
      logoUrl: nextLogoUrl,
      academicYear: body.academicYear !== undefined ? String(body.academicYear).trim() : cur.academicYear,
      activeSemester: body.activeSemester === 'Genap' ? 'Genap' : 'Ganjil',
      workStartTime: body.workStartTime !== undefined ? String(body.workStartTime).trim() : cur.workStartTime,
      workEndTime: body.workEndTime !== undefined ? String(body.workEndTime).trim() : cur.workEndTime,
      updatedAt: new Date().toISOString(),
    };
    const actor = getActorInfo(req);
    appendActivity(db, actor.name, actor.role, 'Memperbarui Profil Lembaga', 'Pengaturan Sistem', db.institutions[0].name);
    saveDb(db);
    res.json({ institution: db.institutions[0] });
  });

  app.post('/api/settings/positions', requireAuth, requireRoles('SUPER_ADMIN'), (req, res) => {
    const { code, name, category, description } = req.body ?? {};
    if (!code || !name) {
      res.status(400).json({ error: 'Kode dan nama jabatan wajib diisi.' });
      return;
    }
    const db = getDb();
    const pos = {
      id: nextId(db, 'positions'),
      code: String(code).trim().toUpperCase(),
      name: String(name).trim(),
      category: category === 'Tenaga Kependidikan' ? ('Tenaga Kependidikan' as const) : ('Tenaga Pendidik' as const),
      description: String(description ?? '').trim(),
    };
    db.positions.push(pos);
    saveDb(db);
    res.status(201).json({ position: pos });
  });

  app.delete('/api/settings/positions/:id', requireAuth, requireRoles('SUPER_ADMIN'), (req, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    db.positions = db.positions.filter((p) => p.id !== id);
    saveDb(db);
    res.json({ success: true });
  });

  app.post('/api/settings/subjects', requireAuth, requireRoles('SUPER_ADMIN'), (req, res) => {
    const { code, name, groupName, minHoursPerWeek } = req.body ?? {};
    if (!code || !name) {
      res.status(400).json({ error: 'Kode dan nama mata pelajaran wajib diisi.' });
      return;
    }
    const db = getDb();
    const subj = {
      id: nextId(db, 'subjects'),
      code: String(code).trim().toUpperCase(),
      name: String(name).trim(),
      groupName: String(groupName || 'Kelompok A (Wajib)').trim(),
      minHoursPerWeek: Math.max(1, Number(minHoursPerWeek) || 2),
    };
    db.subjects.push(subj);
    saveDb(db);
    res.status(201).json({ subject: subj });
  });

  app.delete('/api/settings/subjects/:id', requireAuth, requireRoles('SUPER_ADMIN'), (req, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    db.subjects = db.subjects.filter((s) => s.id !== id);
    saveDb(db);
    res.json({ success: true });
  });

  app.post('/api/settings/classes', requireAuth, requireRoles('SUPER_ADMIN'), (req, res) => {
    const { name, gradeLevel, academicYear, roomName } = req.body ?? {};
    if (!name || !gradeLevel) {
      res.status(400).json({ error: 'Nama kelas dan tingkat wajib diisi.' });
      return;
    }
    const db = getDb();
    const cls = {
      id: nextId(db, 'classes'),
      name: String(name).trim(),
      gradeLevel: String(gradeLevel).trim(),
      academicYear: String(academicYear || db.institutions[0]?.academicYear || '2026/2027'),
      roomName: String(roomName || 'Ruang Kelas').trim(),
    };
    db.classes.push(cls);
    saveDb(db);
    res.status(201).json({ schoolClass: cls });
  });

  app.delete('/api/settings/classes/:id', requireAuth, requireRoles('SUPER_ADMIN'), (req, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    db.classes = db.classes.filter((c) => c.id !== id);
    saveDb(db);
    res.json({ success: true });
  });

  // ---------------------------------------------------------------------------
  // VITE MIDDLEWARE (DEV) OR STATIC ASSETS (PROD)
  // ---------------------------------------------------------------------------
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('/{*splat}', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EduHR server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start EduHR server:', err);
  process.exit(1);
});
