import fs from 'node:fs';
import path from 'node:path';
import type {
  ActivityLog,
  AssessmentIndicator,
  AttendanceRecord,
  Employee,
  EmployeeDocument,
  EmployeeEvaluation,
  Institution,
  LeaveRequest,
  PerformanceAssessment,
  Position,
  Role,
  RoleCode,
  SchoolClass,
  Subject,
  TeachingAssignment,
  TrainingCertificate,
  TrainingParticipant,
  TrainingProgram,
} from '../src/types/eduhr.ts';

export interface StoredUser {
  id: number;
  email: string;
  passwordHash: string;
  fullName: string;
  roleId: number;
  employeeId: number | null;
  avatarUrl: string;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface StoredNotification {
  id: number;
  userId: number | null;
  targetRoleCode: RoleCode | null;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning';
  linkModule: string;
  readByUserIds: number[];
  createdAt: string;
}

export interface DatabaseSchema {
  counters: Record<string, number>;
  institutions: Institution[];
  roles: Role[];
  users: StoredUser[];
  positions: Position[];
  subjects: Subject[];
  classes: SchoolClass[];
  employees: Employee[];
  teaching_assignments: TeachingAssignment[];
  attendance: AttendanceRecord[];
  leave_requests: LeaveRequest[];
  assessment_indicators: AssessmentIndicator[];
  performance_assessments: PerformanceAssessment[];
  training_programs: TrainingProgram[];
  training_participants: TrainingParticipant[];
  training_certificates: TrainingCertificate[];
  employee_evaluations: EmployeeEvaluation[];
  employee_documents: EmployeeDocument[];
  notifications: StoredNotification[];
  activity_logs: ActivityLog[];
  ownerAdminEmail?: string;
  ownerAdminClaimed?: boolean;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'eduhr-db.json');

function todayIso(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function monthDayIso(monthsAgo: number, day: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() - monthsAgo);
  d.setDate(Math.min(day, 28));
  return d.toISOString().slice(0, 10);
}

function createInitialSeed(): DatabaseSchema {
  const nowIso = new Date().toISOString();

  const roles: Role[] = [
    {
      id: 1,
      code: 'SUPER_ADMIN',
      name: 'Super Admin',
      description: 'Mengelola seluruh sistem, akun pengguna, hak akses, dan identitas lembaga.',
      permissions: ['all'],
    },
    {
      id: 2,
      code: 'KEPALA_SEKOLAH',
      name: 'Kepala Sekolah / Madrasah',
      description: 'Memantau seluruh SDM, menyetujui pembagian tugas, pelatihan, izin, dan evaluasi.',
      permissions: ['employees:read', 'assignments:approve', 'performance:write', 'training:approve', 'evaluations:write', 'attendance:approve', 'documents:read', 'reports:read'],
    },
    {
      id: 3,
      code: 'OPERATOR_TU',
      name: 'Operator / Tata Usaha',
      description: 'Mengelola data pegawai, absensi, administrasi kepegawaian, dokumen, dan laporan.',
      permissions: ['employees:write', 'assignments:write', 'attendance:write', 'training:write', 'documents:write', 'reports:read'],
    },
    {
      id: 4,
      code: 'GURU',
      name: 'Guru / Tenaga Kependidikan',
      description: 'Melihat profil pribadi, jadwal mengajar, absensi mandiri, kinerja, pelatihan, dan dokumen pribadi.',
      permissions: ['self:read', 'attendance:self', 'leave:self', 'documents:self'],
    },
  ];

  const institutions: Institution[] = [
    {
      id: 1,
      name: 'Sekolah / Madrasah',
      npsn: '-',
      accreditation: 'A (Unggul)',
      address: 'Alamat lembaga pendidikan Anda',
      phone: '-',
      email: 'admin@eduhr.sch.id',
      website: '',
      principalName: 'Dr. H. Hendra Wijaya, M.Pd.',
      logoUrl: '/src/assets/images/eduhr_brand_emblem_1797667560725.jpg',
      academicYear: '2026/2027',
      activeSemester: 'Ganjil',
      workStartTime: '07:15',
      workEndTime: '15:30',
      updatedAt: nowIso,
    },
  ];

  const positions: Position[] = [
    { id: 1, code: 'KPS', name: 'Kepala Sekolah', category: 'Tenaga Pendidik', description: 'Pimpinan tertinggi satuan pendidikan' },
    { id: 2, code: 'WKS-KUR', name: 'Wakil Kepala Bidang Kurikulum', category: 'Tenaga Pendidik', description: 'Koordinator kurikulum dan jadwal pembelajaran' },
    { id: 3, code: 'GRU-MAD', name: 'Guru Madya', category: 'Tenaga Pendidik', description: 'Tenaga pendidik mata pelajaran senior' },
    { id: 4, code: 'GRU-PRT', name: 'Guru Pertama', category: 'Tenaga Pendidik', description: 'Tenaga pendidik mata pelajaran' },
    { id: 5, code: 'GRU-BK', name: 'Guru Bimbingan Konseling', category: 'Tenaga Pendidik', description: 'Pembimbing konseling peserta didik' },
    { id: 6, code: 'K-TU', name: 'Kepala Tata Usaha', category: 'Tenaga Kependidikan', description: 'Koordinator administrasi dan ketatausahaan sekolah' },
    { id: 7, code: 'STF-TU', name: 'Staf Administrasi & Operator', category: 'Tenaga Kependidikan', description: 'Pelaksana administrasi kepegawaian & dapodik' },
    { id: 8, code: 'PST', name: 'Pustakawan', category: 'Tenaga Kependidikan', description: 'Pengelola perpustakaan sekolah' },
    { id: 9, code: 'LBR', name: 'Laboran IPA & Komputer', category: 'Tenaga Kependidikan', description: 'Pengelola laboratorium pembelajaran' },
  ];

  const subjects: Subject[] = [
    { id: 1, code: 'MTK', name: 'Matematika', groupName: 'Kelompok A (Wajib)', minHoursPerWeek: 4 },
    { id: 2, code: 'BIN', name: 'Bahasa Indonesia', groupName: 'Kelompok A (Wajib)', minHoursPerWeek: 4 },
    { id: 3, code: 'ING', name: 'Bahasa Inggris', groupName: 'Kelompok A (Wajib)', minHoursPerWeek: 3 },
    { id: 4, code: 'FIS', name: 'Fisika', groupName: 'Peminatan MIPA', minHoursPerWeek: 4 },
    { id: 5, code: 'KIM', name: 'Kimia', groupName: 'Peminatan MIPA', minHoursPerWeek: 4 },
    { id: 6, code: 'BIO', name: 'Biologi', groupName: 'Peminatan MIPA', minHoursPerWeek: 4 },
    { id: 7, code: 'EKO', name: 'Ekonomi', groupName: 'Peminatan IPS', minHoursPerWeek: 4 },
    { id: 8, code: 'INF', name: 'Informatika', groupName: 'Muatan Pilihan', minHoursPerWeek: 3 },
    { id: 9, code: 'PAI', name: 'Pendidikan Agama & Budi Pekerti', groupName: 'Kelompok A (Wajib)', minHoursPerWeek: 3 },
  ];

  const classes: SchoolClass[] = [
    { id: 1, name: 'X-A', gradeLevel: 'Kelas X', academicYear: '2026/2027', roomName: 'Ruang 101' },
    { id: 2, name: 'X-B', gradeLevel: 'Kelas X', academicYear: '2026/2027', roomName: 'Ruang 102' },
    { id: 3, name: 'XI-MIPA-1', gradeLevel: 'Kelas XI', academicYear: '2026/2027', roomName: 'Ruang 201' },
    { id: 4, name: 'XI-MIPA-2', gradeLevel: 'Kelas XI', academicYear: '2026/2027', roomName: 'Ruang 202' },
    { id: 5, name: 'XII-MIPA-1', gradeLevel: 'Kelas XII', academicYear: '2026/2027', roomName: 'Ruang 301' },
    { id: 6, name: 'XII-IPS-1', gradeLevel: 'Kelas XII', academicYear: '2026/2027', roomName: 'Ruang 302' },
  ];

  const employees: Employee[] = [
    {
      id: 1,
      institutionId: 1,
      nipNuptk: '197605142003121004',
      fullName: 'Dr. H. Hendra Wijaya, M.Pd.',
      nik: '3174011405760002',
      birthPlace: 'Bandung',
      birthDate: '1976-05-14',
      gender: 'Laki-laki',
      address: 'Jl. Kemang Timur No. 18, Jakarta Selatan',
      phone: '081288901234',
      email: 'kepsek@eduhr.sch.id',
      lastEducation: 'S3 Manajemen Pendidikan',
      positionId: 1,
      employmentStatus: 'PNS',
      staffCategory: 'Tenaga Pendidik',
      subjectId: 1,
      joinDate: '2003-12-01',
      status: 'Aktif',
      photoUrl: '/src/assets/images/avatar_kepala_sekolah_1797595095181.jpg',
      createdAt: nowIso,
    },
    {
      id: 2,
      institutionId: 1,
      nipNuptk: '199208102019031008',
      fullName: 'Rizky Pratama, S.Kom.',
      nik: '3174021008920005',
      birthPlace: 'Jakarta',
      birthDate: '1992-08-10',
      gender: 'Laki-laki',
      address: 'Jl. Gandaria Selatan No. 9, Jakarta Selatan',
      phone: '081345678901',
      email: 'admin@eduhr.sch.id',
      lastEducation: 'S1 Teknik Informatika',
      positionId: 7,
      employmentStatus: 'PPPK',
      staffCategory: 'Tenaga Kependidikan',
      subjectId: null,
      joinDate: '2019-03-01',
      status: 'Aktif',
      photoUrl: '/src/assets/images/avatar_super_admin_1797595096575.jpg',
      createdAt: nowIso,
    },
    {
      id: 3,
      institutionId: 1,
      nipNuptk: '199004222018012003',
      fullName: 'Siti Aminah, S.E.',
      nik: '3174036204900001',
      birthPlace: 'Bogor',
      birthDate: '1990-04-22',
      gender: 'Perempuan',
      address: 'Jl. Cipete Raya No. 27, Jakarta Selatan',
      phone: '081567890234',
      email: 'tu@eduhr.sch.id',
      lastEducation: 'S1 Administrasi Pendidikan',
      positionId: 6,
      employmentStatus: 'PNS',
      staffCategory: 'Tenaga Kependidikan',
      subjectId: null,
      joinDate: '2018-01-15',
      status: 'Aktif',
      photoUrl: '/src/assets/images/avatar_operator_tu_1797595094474.jpg',
      createdAt: nowIso,
    },
    {
      id: 4,
      institutionId: 1,
      nipNuptk: '198411032009022007',
      fullName: 'Dra. Ratna Kusuma, M.Pd.',
      nik: '3174044311840009',
      birthPlace: 'Yogyakarta',
      birthDate: '1984-11-03',
      gender: 'Perempuan',
      address: 'Jl. Fatmawati No. 54, Jakarta Selatan',
      phone: '081712345678',
      email: 'guru@eduhr.sch.id',
      lastEducation: 'S2 Pendidikan Bahasa Indonesia',
      positionId: 2,
      employmentStatus: 'PNS',
      staffCategory: 'Tenaga Pendidik',
      subjectId: 2,
      joinDate: '2009-02-01',
      status: 'Aktif',
      photoUrl: '/src/assets/images/avatar_guru_senior_1797595094943.jpg',
      createdAt: nowIso,
    },
    {
      id: 5,
      institutionId: 1,
      nipNuptk: '198907182015041002',
      fullName: 'Budi Santoso, M.Si.',
      nik: '3174051807890004',
      birthPlace: 'Semarang',
      birthDate: '1989-07-18',
      gender: 'Laki-laki',
      address: 'Jl. Antasari No. 12, Jakarta Selatan',
      phone: '081899001122',
      email: 'budi.matematika@eduhr.sch.id',
      lastEducation: 'S2 Pendidikan Matematika',
      positionId: 3,
      employmentStatus: 'PNS',
      staffCategory: 'Tenaga Pendidik',
      subjectId: 1,
      joinDate: '2015-04-01',
      status: 'Aktif',
      photoUrl: '/src/assets/images/avatar_guru_matematika_1797595096696.jpg',
      createdAt: nowIso,
    },
    {
      id: 6,
      institutionId: 1,
      nipNuptk: '199302152020122011',
      fullName: 'Nadia Permata Sari, S.Pd.',
      nik: '3174065502930003',
      birthPlace: 'Depok',
      birthDate: '1993-02-15',
      gender: 'Perempuan',
      address: 'Jl. Lenteng Agung No. 88, Jakarta Selatan',
      phone: '081933445566',
      email: 'nadia.inggris@eduhr.sch.id',
      lastEducation: 'S1 Pendidikan Bahasa Inggris',
      positionId: 4,
      employmentStatus: 'PPPK',
      staffCategory: 'Tenaga Pendidik',
      subjectId: 3,
      joinDate: '2020-12-01',
      status: 'Aktif',
      photoUrl: '',
      createdAt: nowIso,
    },
    {
      id: 7,
      institutionId: 1,
      nipNuptk: '198709252014031005',
      fullName: 'Ahmad Fauzi, S.Pd., M.Sc.',
      nik: '3174072509870006',
      birthPlace: 'Surabaya',
      birthDate: '1987-09-25',
      gender: 'Laki-laki',
      address: 'Jl. Pasar Minggu No. 33, Jakarta Selatan',
      phone: '081277665544',
      email: 'ahmad.fisika@eduhr.sch.id',
      lastEducation: 'S2 Pendidikan Fisika',
      positionId: 3,
      employmentStatus: 'PNS',
      staffCategory: 'Tenaga Pendidik',
      subjectId: 4,
      joinDate: '2014-03-01',
      status: 'Aktif',
      photoUrl: '',
      createdAt: nowIso,
    },
    {
      id: 8,
      institutionId: 1,
      nipNuptk: '199506112022032009',
      fullName: 'Dewi Lestari, S.Si.',
      nik: '3174085106950002',
      birthPlace: 'Bekasi',
      birthDate: '1995-06-11',
      gender: 'Perempuan',
      address: 'Jl. Kalibata Tengah No. 7, Jakarta Selatan',
      phone: '082144556677',
      email: 'dewi.kimia@eduhr.sch.id',
      lastEducation: 'S1 Kimia Murni',
      positionId: 4,
      employmentStatus: 'GTY',
      staffCategory: 'Tenaga Pendidik',
      subjectId: 5,
      joinDate: '2022-03-10',
      status: 'Aktif',
      photoUrl: '',
      createdAt: nowIso,
    },
    {
      id: 9,
      institutionId: 1,
      nipNuptk: '199103282019022004',
      fullName: 'Fitri Handayani, S.Sos.',
      nik: '3174096803910008',
      birthPlace: 'Tangerang',
      birthDate: '1991-03-28',
      gender: 'Perempuan',
      address: 'Jl. Radio Dalam No. 14, Jakarta Selatan',
      phone: '085611223344',
      email: 'fitri.pustaka@eduhr.sch.id',
      lastEducation: 'S1 Ilmu Perpustakaan',
      positionId: 8,
      employmentStatus: 'PPPK',
      staffCategory: 'Tenaga Kependidikan',
      subjectId: null,
      joinDate: '2019-02-15',
      status: 'Aktif',
      photoUrl: '',
      createdAt: nowIso,
    },
    {
      id: 10,
      institutionId: 1,
      nipNuptk: '196708121994031001',
      fullName: 'Drs. Bambang Sutrisno',
      nik: '3174101208670001',
      birthPlace: 'Solo',
      birthDate: '1967-08-12',
      gender: 'Laki-laki',
      address: 'Jl. Cilandak KKO No. 21, Jakarta Selatan',
      phone: '081199887766',
      email: 'bambang.ekonomi@eduhr.sch.id',
      lastEducation: 'S1 Pendidikan Ekonomi',
      positionId: 3,
      employmentStatus: 'PNS',
      staffCategory: 'Tenaga Pendidik',
      subjectId: 7,
      joinDate: '1994-03-01',
      status: 'Tidak Aktif',
      photoUrl: '',
      createdAt: nowIso,
    },
  ];

  const users: StoredUser[] = [];

  const teaching_assignments: TeachingAssignment[] = [
    {
      id: 1,
      employeeId: 4,
      subjectId: 2,
      classId: 3,
      academicYear: '2026/2027',
      semester: 'Ganjil',
      hoursPerWeek: 4,
      scheduleDay: 'Senin',
      scheduleStart: '07:30',
      scheduleEnd: '09:00',
      additionalRole: 'Wakil Kepala Kurikulum',
      notes: 'Pembelajaran berbasis literasi teks ilmiah',
      approvalStatus: 'Disetujui',
      approvedBy: 2,
      approvedAt: todayIso(-12),
      approvalNote: 'Disetujui sesuai struktur kurikulum 2026/2027',
      createdAt: nowIso,
    },
    {
      id: 2,
      employeeId: 4,
      subjectId: 2,
      classId: 5,
      academicYear: '2026/2027',
      semester: 'Ganjil',
      hoursPerWeek: 4,
      scheduleDay: 'Rabu',
      scheduleStart: '09:30',
      scheduleEnd: '11:00',
      additionalRole: 'Pembina Ekskul Jurnalistik',
      notes: 'Persiapan Ujian Literasi Kelas XII',
      approvalStatus: 'Disetujui',
      approvedBy: 2,
      approvedAt: todayIso(-12),
      approvalNote: 'Disetujui',
      createdAt: nowIso,
    },
    {
      id: 3,
      employeeId: 5,
      subjectId: 1,
      classId: 3,
      academicYear: '2026/2027',
      semester: 'Ganjil',
      hoursPerWeek: 6,
      scheduleDay: 'Selasa',
      scheduleStart: '07:30',
      scheduleEnd: '09:45',
      additionalRole: 'Wali Kelas XI-MIPA-1',
      notes: 'Matematika Wajib & Peminatan',
      approvalStatus: 'Disetujui',
      approvedBy: 2,
      approvedAt: todayIso(-10),
      approvalNote: 'Sesuai beban jam sertifikasi',
      createdAt: nowIso,
    },
    {
      id: 4,
      employeeId: 5,
      subjectId: 1,
      classId: 5,
      academicYear: '2026/2027',
      semester: 'Ganjil',
      hoursPerWeek: 6,
      scheduleDay: 'Kamis',
      scheduleStart: '08:00',
      scheduleEnd: '10:15',
      additionalRole: 'Pembina Olimpiade Matematika',
      notes: 'Pengayaan Kalkulus',
      approvalStatus: 'Disetujui',
      approvedBy: 2,
      approvedAt: todayIso(-10),
      approvalNote: 'Disetujui',
      createdAt: nowIso,
    },
    {
      id: 5,
      employeeId: 6,
      subjectId: 3,
      classId: 1,
      academicYear: '2026/2027',
      semester: 'Ganjil',
      hoursPerWeek: 4,
      scheduleDay: 'Senin',
      scheduleStart: '10:00',
      scheduleEnd: '11:30',
      additionalRole: 'Wali Kelas X-A',
      notes: 'English Conversation & Academic Reading',
      approvalStatus: 'Menunggu Persetujuan',
      approvedBy: null,
      approvedAt: null,
      approvalNote: '',
      createdAt: nowIso,
    },
    {
      id: 6,
      employeeId: 7,
      subjectId: 4,
      classId: 4,
      academicYear: '2026/2027',
      semester: 'Ganjil',
      hoursPerWeek: 4,
      scheduleDay: 'Jumat',
      scheduleStart: '07:30',
      scheduleEnd: '09:30',
      additionalRole: 'Kepala Laboratorium IPA',
      notes: 'Praktikum Mekanika & Optika',
      approvalStatus: 'Menunggu Persetujuan',
      approvedBy: null,
      approvedAt: null,
      approvalNote: '',
      createdAt: nowIso,
    },
  ];

  const assessment_indicators: AssessmentIndicator[] = [
    { id: 1, code: 'IND-01', name: 'Kompetensi Pedagogik', category: 'Kompetensi Inti', description: 'Penguasaan karakteristik peserta didik dan rancangan pembelajaran efektif', weight: 15 },
    { id: 2, code: 'IND-02', name: 'Kompetensi Profesional', category: 'Kompetensi Inti', description: 'Penguasaan materi ajar, struktur konsep, dan keilmuan mata pelajaran', weight: 15 },
    { id: 3, code: 'IND-03', name: 'Kompetensi Sosial', category: 'Kompetensi Inti', description: 'Komunikasi efektif dengan rekan sejawat, peserta didik, dan orang tua', weight: 10 },
    { id: 4, code: 'IND-04', name: 'Kompetensi Kepribadian', category: 'Kompetensi Inti', description: 'Keteladanan, integritas moral, dan kearifan dalam bertindak', weight: 10 },
    { id: 5, code: 'IND-05', name: 'Kedisiplinan', category: 'Perilaku Kerja', description: 'Kepatuhan terhadap jam kerja, tata tertib, dan jadwal pembelajaran', weight: 12 },
    { id: 6, code: 'IND-06', name: 'Tanggung Jawab', category: 'Perilaku Kerja', description: 'Penyelesaian administrasi ajar, evaluasi, dan tugas tambahan tepat waktu', weight: 13 },
    { id: 7, code: 'IND-07', name: 'Kehadiran', category: 'Perilaku Kerja', description: 'Tingkat kehadiran tatap muka dan presensi harian', weight: 10 },
    { id: 8, code: 'IND-08', name: 'Pelaksanaan Pembelajaran', category: 'Kualitas Ajar', description: 'Inovasi metode, pemanfaatan media digital, dan keterlibatan siswa', weight: 15 },
  ];

  const performance_assessments: PerformanceAssessment[] = [
    {
      id: 1,
      employeeId: 4,
      assessorId: 1,
      period: 'Semester Genap 2025/2026',
      assessmentDate: monthDayIso(3, 18),
      scores: [
        { indicatorId: 1, score: 5 },
        { indicatorId: 2, score: 5 },
        { indicatorId: 3, score: 4 },
        { indicatorId: 4, score: 5 },
        { indicatorId: 5, score: 5 },
        { indicatorId: 6, score: 5 },
        { indicatorId: 7, score: 5 },
        { indicatorId: 8, score: 4 },
      ],
      totalScore: 38,
      averageScore: 4.75,
      percentageScore: 95,
      predicate: 'Sangat Baik',
      assessorNotes: 'Sangat konsisten dalam supervisi akademik dan penyusunan perangkat ajar Kurikulum Merdeka.',
      evidenceNote: 'Modul Ajar Terverifikasi & Log Supervisi Kelas XI',
      createdAt: nowIso,
    },
    {
      id: 2,
      employeeId: 5,
      assessorId: 1,
      period: 'Semester Genap 2025/2026',
      assessmentDate: monthDayIso(3, 20),
      scores: [
        { indicatorId: 1, score: 4 },
        { indicatorId: 2, score: 5 },
        { indicatorId: 3, score: 4 },
        { indicatorId: 4, score: 5 },
        { indicatorId: 5, score: 4 },
        { indicatorId: 6, score: 5 },
        { indicatorId: 7, score: 5 },
        { indicatorId: 8, score: 5 },
      ],
      totalScore: 37,
      averageScore: 4.63,
      percentageScore: 92.5,
      predicate: 'Sangat Baik',
      assessorNotes: 'Penguasaan materi olimpiade luar biasa; tingkatkan variasi asesmen formatif digital.',
      evidenceNote: 'Portofolio Pembinaan OSN & Rekap Nilai Kelas XI',
      createdAt: nowIso,
    },
    {
      id: 3,
      employeeId: 6,
      assessorId: 1,
      period: 'Semester Genap 2025/2026',
      assessmentDate: monthDayIso(2, 14),
      scores: [
        { indicatorId: 1, score: 4 },
        { indicatorId: 2, score: 4 },
        { indicatorId: 3, score: 5 },
        { indicatorId: 4, score: 4 },
        { indicatorId: 5, score: 4 },
        { indicatorId: 6, score: 4 },
        { indicatorId: 7, score: 4 },
        { indicatorId: 8, score: 4 },
      ],
      totalScore: 33,
      averageScore: 4.13,
      percentageScore: 82.5,
      predicate: 'Baik',
      assessorNotes: 'Interaksi kelas sangat komunikatif dan hangat; terus kembangkan rubrik speaking.',
      evidenceNote: 'Video Observasi Kelas X-A',
      createdAt: nowIso,
    },
    {
      id: 4,
      employeeId: 7,
      assessorId: 1,
      period: 'Semester Ganjil 2026/2027',
      assessmentDate: todayIso(-8),
      scores: [
        { indicatorId: 1, score: 4 },
        { indicatorId: 2, score: 5 },
        { indicatorId: 3, score: 4 },
        { indicatorId: 4, score: 4 },
        { indicatorId: 5, score: 4 },
        { indicatorId: 6, score: 4 },
        { indicatorId: 7, score: 5 },
        { indicatorId: 8, score: 4 },
      ],
      totalScore: 34,
      averageScore: 4.25,
      percentageScore: 85,
      predicate: 'Baik',
      assessorNotes: 'Pengelolaan praktikum laboratorium tertib dan aman.',
      evidenceNote: 'Berita Acara Praktikum Fisika & Inventaris Lab',
      createdAt: nowIso,
    },
    {
      id: 5,
      employeeId: 4,
      assessorId: 1,
      period: 'Semester Ganjil 2026/2027',
      assessmentDate: todayIso(-4),
      scores: [
        { indicatorId: 1, score: 5 },
        { indicatorId: 2, score: 5 },
        { indicatorId: 3, score: 5 },
        { indicatorId: 4, score: 5 },
        { indicatorId: 5, score: 5 },
        { indicatorId: 6, score: 5 },
        { indicatorId: 7, score: 5 },
        { indicatorId: 8, score: 5 },
      ],
      totalScore: 40,
      averageScore: 5,
      percentageScore: 100,
      predicate: 'Sangat Baik',
      assessorNotes: 'Kinerja teladan dan menjadi mentor utama implementasi asesmen autentik.',
      evidenceNote: 'Laporan Supervisi Kepala Sekolah Q4 2026',
      createdAt: nowIso,
    },
  ];

  // Seed rich multi-month attendance records so monthly chart & today's recap are live
  const attendance: AttendanceRecord[] = [];
  let attId = 1;
  const activeEmps = employees.filter((e) => e.status === 'Aktif');

  // Today's attendance for 8 of 9 active employees (1 izin, 7 hadir, 1 belum absen / sakit)
  activeEmps.forEach((emp, idx) => {
    if (idx < 7) {
      attendance.push({
        id: attId++,
        employeeId: emp.id,
        date: todayIso(0),
        checkInTime: idx === 5 ? '07:24' : '07:05',
        checkOutTime: '',
        status: 'Hadir',
        isLate: idx === 5,
        notes: idx === 5 ? 'Terlambat 9 menit (kendala lalu lintas)' : 'Tepat waktu',
        recordedBy: 3,
        createdAt: nowIso,
      });
    } else if (idx === 7) {
      attendance.push({
        id: attId++,
        employeeId: emp.id,
        date: todayIso(0),
        checkInTime: '-',
        checkOutTime: '-',
        status: 'Izin',
        isLate: false,
        notes: 'Izin keperluan keluarga resmi',
        recordedBy: 3,
        createdAt: nowIso,
      });
    } else {
      attendance.push({
        id: attId++,
        employeeId: emp.id,
        date: todayIso(0),
        checkInTime: '-',
        checkOutTime: '-',
        status: 'Sakit',
        isLate: false,
        notes: 'Surat keterangan dokter',
        recordedBy: 3,
        createdAt: nowIso,
      });
    }
  });

  // Historical attendance across previous 5 months for monthly attendance trends
  for (let m = 5; m >= 0; m--) {
    const sampleDays = m === 0 ? [-3, -2, -1] : [5, 12, 19, 24];
    for (const dayOrOffset of sampleDays) {
      const dateStr = m === 0 ? todayIso(dayOrOffset) : monthDayIso(m, dayOrOffset);
      activeEmps.forEach((emp, idx) => {
        let status: AttendanceRecord['status'] = 'Hadir';
        if ((m + idx) % 13 === 0) status = 'Izin';
        else if ((m + idx) % 17 === 0) status = 'Sakit';
        else if (m === 2 && idx === 6) status = 'Cuti';

        attendance.push({
          id: attId++,
          employeeId: emp.id,
          date: dateStr,
          checkInTime: status === 'Hadir' ? (idx % 4 === 0 ? '07:18' : '07:03') : '-',
          checkOutTime: status === 'Hadir' ? '15:35' : '-',
          status,
          isLate: status === 'Hadir' && idx % 4 === 0,
          notes: status === 'Hadir' ? 'Presensi normal' : `Keterangan ${status.toLowerCase()}`,
          recordedBy: 3,
          createdAt: nowIso,
        });
      });
    }
  }

  const leave_requests: LeaveRequest[] = [
    {
      id: 1,
      employeeId: 8,
      leaveType: 'Izin',
      startDate: todayIso(0),
      endDate: todayIso(0),
      reason: 'Menghadiri wisuda adik kandung di Bandung',
      attachmentName: 'surat_izin_keluarga.pdf',
      status: 'Disetujui',
      reviewedBy: 2,
      reviewedAt: todayIso(-1),
      reviewNote: 'Disetujui, tugas praktikum dialihkan ke asisten lab.',
      createdAt: nowIso,
    },
    {
      id: 2,
      employeeId: 6,
      leaveType: 'Cuti Tahunan',
      startDate: todayIso(5),
      endDate: todayIso(7),
      reason: 'Keperluan keluarga di luar kota',
      attachmentName: 'formulir_cuti_nadia.pdf',
      status: 'Menunggu',
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: '',
      createdAt: nowIso,
    },
    {
      id: 3,
      employeeId: 4,
      leaveType: 'Izin',
      startDate: todayIso(10),
      endDate: todayIso(11),
      reason: 'Menjadi narasumber MGMP Bahasa Indonesia Provinsi',
      attachmentName: 'surat_undangan_mgmp.pdf',
      status: 'Menunggu',
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: '',
      createdAt: nowIso,
    },
  ];

  const training_programs: TrainingProgram[] = [
    {
      id: 1,
      title: 'Workshop Penyusunan Asesmen Berbasis AI & Literasi Digital',
      trainingType: 'Workshop',
      startDate: todayIso(4),
      endDate: todayIso(5),
      location: 'Aula Utama Lembaga',
      instructor: 'Prof. Dr. Ridwan Kamiluddin (LPMP DKI)',
      budget: 14500000,
      status: 'Terjadwal',
      description: 'Peningkatan kompetensi guru dalam merancang instrumen evaluasi pembelajaran abad 21.',
      approvalStatus: 'Disetujui',
      approvedBy: 2,
      createdAt: nowIso,
    },
    {
      id: 2,
      title: 'Diklat Manajemen Tata Usaha & Arsip Digital Sekolah',
      trainingType: 'Diklat',
      startDate: todayIso(14),
      endDate: todayIso(16),
      location: 'Balai Diklat Kepegawaian Jakarta',
      instructor: 'Tim Arsip Nasional & Kemendikbud',
      budget: 9800000,
      status: 'Terjadwal',
      description: 'Standardisasi kearsipan SK, dokumen kepegawaian, dan tata kelola data pendidik.',
      approvalStatus: 'Menunggu Persetujuan',
      approvedBy: null,
      createdAt: nowIso,
    },
    {
      id: 3,
      title: 'In-House Training Pembelajaran Berdiferensiasi Kurikulum Merdeka',
      trainingType: 'In-House Training',
      startDate: todayIso(-20),
      endDate: todayIso(-18),
      location: 'Ruang Rapat Guru Lt. 2',
      instructor: 'Dra. Ratna Kusuma, M.Pd.',
      budget: 6500000,
      status: 'Selesai',
      description: 'Implementasi modul ajar terdiferensiasi untuk kelas X, XI, dan XII.',
      approvalStatus: 'Disetujui',
      approvedBy: 2,
      createdAt: nowIso,
    },
  ];

  const training_participants: TrainingParticipant[] = [
    { id: 1, programId: 1, employeeId: 4, participationStatus: 'Terdaftar', evaluationScore: null, evaluationNotes: '', createdAt: nowIso },
    { id: 2, programId: 1, employeeId: 5, participationStatus: 'Terdaftar', evaluationScore: null, evaluationNotes: '', createdAt: nowIso },
    { id: 3, programId: 1, employeeId: 6, participationStatus: 'Terdaftar', evaluationScore: null, evaluationNotes: '', createdAt: nowIso },
    { id: 4, programId: 2, employeeId: 3, participationStatus: 'Terdaftar', evaluationScore: null, evaluationNotes: '', createdAt: nowIso },
    { id: 5, programId: 2, employeeId: 9, participationStatus: 'Terdaftar', evaluationScore: null, evaluationNotes: '', createdAt: nowIso },
    { id: 6, programId: 3, employeeId: 4, participationStatus: 'Selesai', evaluationScore: 96, evaluationNotes: 'Sangat aktif & menjadi fasilitator sesi praktik.', createdAt: nowIso },
    { id: 7, programId: 3, employeeId: 5, participationStatus: 'Selesai', evaluationScore: 92, evaluationNotes: 'Mampu menyusun rubrik diferensiasi Matematika.', createdAt: nowIso },
    { id: 8, programId: 3, employeeId: 7, participationStatus: 'Selesai', evaluationScore: 89, evaluationNotes: 'Menerapkan lembar kerja praktikum berjenjang.', createdAt: nowIso },
  ];

  const training_certificates: TrainingCertificate[] = [
    {
      id: 1,
      participantId: 6,
      employeeId: 4,
      programId: 3,
      certificateNumber: 'CERT/IHT/2026/0014',
      issueDate: todayIso(-17),
      fileName: 'Sertifikat_IHT_Ratna_Kusuma.pdf',
      fileDataUrl: '',
      uploadedAt: nowIso,
    },
    {
      id: 2,
      participantId: 7,
      employeeId: 5,
      programId: 3,
      certificateNumber: 'CERT/IHT/2026/0015',
      issueDate: todayIso(-17),
      fileName: 'Sertifikat_IHT_Budi_Santoso.pdf',
      fileDataUrl: '',
      uploadedAt: nowIso,
    },
  ];

  const employee_evaluations: EmployeeEvaluation[] = [
    {
      id: 1,
      employeeId: 4,
      evaluatorId: 1,
      period: 'Semester Ganjil 2026/2027',
      previousScore: 95,
      currentScore: 100,
      strengths: 'Kepemimpinan akademik kuat, ketepatan waktu penyusunan perangkat ajar 100%, serta membimbing guru muda.',
      weaknesses: 'Beban tugas tambahan cukup padat sehingga perlu delegasi administratif.',
      competencyRecommendations: 'Direkomendasikan mengikuti sertifikasi asesor PKG tingkat provinsi.',
      principalNotes: 'Dipertahankan sebagai Wakil Kepala Bidang Kurikulum dan koordinator tim pengembang sekolah.',
      followUpPlan: 'Membentuk tim kecil penjaminan mutu pembelajaran lintas MGMP.',
      targetDate: todayIso(45),
      followUpStatus: 'Sedang Berjalan',
      createdAt: nowIso,
    },
    {
      id: 2,
      employeeId: 5,
      evaluatorId: 1,
      period: 'Semester Genap 2025/2026',
      previousScore: 89,
      currentScore: 92.5,
      strengths: 'Prestasi bimbingan olimpiade Matematika sangat baik dan kedisiplinan mengajar tinggi.',
      weaknesses: 'Perlu memperkaya media simulasi visual interaktif pada kelas reguler.',
      competencyRecommendations: 'Ikut serta dalam Workshop Asesmen Berbasis AI & Literasi Digital.',
      principalNotes: 'Kinerja meningkat signifikan (+3.5%). Teruskan pembinaan siswa unggulan.',
      followUpPlan: 'Integrasi modul GeoGebra dan latihan adaptif pada kelas XI-MIPA.',
      targetDate: todayIso(30),
      followUpStatus: 'Selesai',
      createdAt: nowIso,
    },
    {
      id: 3,
      employeeId: 6,
      evaluatorId: 1,
      period: 'Semester Genap 2025/2026',
      previousScore: 79,
      currentScore: 82.5,
      strengths: 'Relasi sosial dengan peserta didik sangat baik dan kreatif dalam kegiatan bahasa.',
      weaknesses: 'Pelaporan administrasi wali kelas terkadang mendekati tenggat waktu.',
      competencyRecommendations: 'Pendampingan manajemen kelas dan penyusunan rubrik terstandar.',
      principalNotes: 'Menunjukkan progres positif dibanding semester sebelumnya.',
      followUpPlan: 'Supervisi lanjutan setiap pertengahan semester oleh Waka Kurikulum.',
      targetDate: todayIso(60),
      followUpStatus: 'Belum Dimulai',
      createdAt: nowIso,
    },
  ];

  const employee_documents: EmployeeDocument[] = [
    {
      id: 1,
      employeeId: 4,
      title: 'SK Pengangkatan PNS & Jabatan Fungsional Guru Madya',
      category: 'SK Pengangkatan',
      documentNumber: 'SK/823.3/1142/BKD/2021',
      issueDate: '2021-04-01',
      accessLevel: 'Pribadi & Pimpinan',
      fileName: 'SK_PNS_Ratna_Kusuma.pdf',
      fileType: 'application/pdf',
      fileSize: 428190,
      fileDataUrl: '',
      uploadedBy: 3,
      createdAt: nowIso,
    },
    {
      id: 2,
      employeeId: 4,
      title: 'Ijazah S2 Pendidikan Bahasa Indonesia UNY',
      category: 'Ijazah',
      documentNumber: 'IJZ/UNY/2016/08812',
      issueDate: '2016-08-20',
      accessLevel: 'Pribadi & Pimpinan',
      fileName: 'Ijazah_S2_Ratna_Kusuma.pdf',
      fileType: 'application/pdf',
      fileSize: 312400,
      fileDataUrl: '',
      uploadedBy: 3,
      createdAt: nowIso,
    },
    {
      id: 3,
      employeeId: 4,
      title: 'Surat Tugas Wakil Kepala Bidang Kurikulum 2026/2027',
      category: 'Surat Tugas',
      documentNumber: 'ST/042/EDUHR/VII/2026',
      issueDate: '2026-07-14',
      accessLevel: 'Publik Internal',
      fileName: 'Surat_Tugas_Waka_Kurikulum.pdf',
      fileType: 'application/pdf',
      fileSize: 198200,
      fileDataUrl: '',
      uploadedBy: 3,
      createdAt: nowIso,
    },
    {
      id: 4,
      employeeId: 4,
      title: 'Catatan Audit Internal Kepegawaian Rahasia',
      category: 'Dokumen Penilaian',
      documentNumber: 'AUD/2026/009',
      issueDate: '2026-10-05',
      accessLevel: 'Khusus Pimpinan/TU',
      fileName: 'Audit_Internal_SDM_2026.pdf',
      fileType: 'application/pdf',
      fileSize: 256000,
      fileDataUrl: '',
      uploadedBy: 3,
      createdAt: nowIso,
    },
    {
      id: 5,
      employeeId: 5,
      title: 'SK Pembagian Tugas Mengajar Matematika 2026/2027',
      category: 'Surat Tugas',
      documentNumber: 'ST/048/EDUHR/VII/2026',
      issueDate: '2026-07-14',
      accessLevel: 'Publik Internal',
      fileName: 'Surat_Tugas_Budi_Santoso.pdf',
      fileType: 'application/pdf',
      fileSize: 215400,
      fileDataUrl: '',
      uploadedBy: 3,
      createdAt: nowIso,
    },
    {
      id: 6,
      employeeId: 1,
      title: 'SK Penugasan Kepala Sekolah Negeri',
      category: 'SK Pengangkatan',
      documentNumber: 'SK/821.2/019/DINAS/2023',
      issueDate: '2023-01-05',
      accessLevel: 'Publik Internal',
      fileName: 'SK_Kepala_Sekolah_Hendra_Wijaya.pdf',
      fileType: 'application/pdf',
      fileSize: 512000,
      fileDataUrl: '',
      uploadedBy: 1,
      createdAt: nowIso,
    },
  ];

  const notifications: StoredNotification[] = [
    {
      id: 1,
      userId: null,
      targetRoleCode: 'KEPALA_SEKOLAH',
      title: '2 Jadwal Mengajar Menunggu Persetujuan',
      message: 'Penugasan mengajar Nadia Permata Sari & Ahmad Fauzi menunggu tanda tangan persetujuan Anda.',
      type: 'warning',
      linkModule: 'teaching-assignments',
      readByUserIds: [],
      createdAt: nowIso,
    },
    {
      id: 2,
      userId: null,
      targetRoleCode: 'KEPALA_SEKOLAH',
      title: 'Pengajuan Cuti & Izin Baru',
      message: 'Terdapat 2 pengajuan cuti/izin pegawai yang memerlukan peninjauan.',
      type: 'info',
      linkModule: 'attendance',
      readByUserIds: [],
      createdAt: nowIso,
    },
    {
      id: 3,
      userId: null,
      targetRoleCode: 'GURU',
      title: 'Workshop Asesmen Digital Akan Dimulai',
      message: 'Anda terdaftar sebagai peserta Workshop Penyusunan Asesmen Berbasis AI dalam 4 hari.',
      type: 'info',
      linkModule: 'training',
      readByUserIds: [],
      createdAt: nowIso,
    },
    {
      id: 4,
      userId: null,
      targetRoleCode: 'OPERATOR_TU',
      title: 'Rekap Kehadiran Harian Aktif',
      message: '7 pegawai telah melakukan presensi masuk hari ini; 2 pegawai tercatat izin/sakit.',
      type: 'success',
      linkModule: 'attendance',
      readByUserIds: [],
      createdAt: nowIso,
    },
  ];

  const activity_logs: ActivityLog[] = [
    {
      id: 1,
      actorName: 'Dr. H. Hendra Wijaya, M.Pd.',
      actorRole: 'Kepala Sekolah',
      action: 'Menerbitkan Penilaian Kinerja',
      module: 'Penilaian Kinerja',
      detail: 'Nilai PKG Dra. Ratna Kusuma, M.Pd. periode Semester Ganjil 2026/2027 (Skor 100 · Sangat Baik)',
      createdAt: new Date(Date.now() - 1000 * 60 * 35).toISOString(),
    },
    {
      id: 2,
      actorName: 'Siti Aminah, S.E.',
      actorRole: 'Operator TU',
      action: 'Menyetujui Absensi Izin',
      module: 'Kehadiran',
      detail: 'Izin resmi Dewi Lestari, S.Si. untuk tanggal hari ini',
      createdAt: new Date(Date.now() - 1000 * 60 * 95).toISOString(),
    },
    {
      id: 3,
      actorName: 'Siti Aminah, S.E.',
      actorRole: 'Operator TU',
      action: 'Mengajukan Jadwal Mengajar',
      module: 'Pembagian Tugas',
      detail: 'Pengajuan beban mengajar Bahasa Inggris X-A & Fisika XI-MIPA-2',
      createdAt: new Date(Date.now() - 1000 * 60 * 240).toISOString(),
    },
    {
      id: 4,
      actorName: 'Rizky Pratama, S.Kom.',
      actorRole: 'Super Admin',
      action: 'Memperbarui Tahun Ajaran',
      module: 'Pengaturan Sistem',
      detail: 'Tahun Ajaran aktif ditetapkan ke 2026/2027 Semester Ganjil',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
    },
  ];

  return {
    counters: {
      institutions: 1,
      roles: 4,
      users: 0,
      positions: 9,
      subjects: 9,
      classes: 6,
      employees: 10,
      teaching_assignments: 6,
      attendance: attId - 1,
      leave_requests: 3,
      assessment_indicators: 8,
      performance_assessments: 5,
      training_programs: 3,
      training_participants: 8,
      training_certificates: 2,
      employee_evaluations: 3,
      employee_documents: 6,
      notifications: 4,
      activity_logs: 4,
    },
    institutions,
    roles,
    users,
    positions,
    subjects,
    classes,
    employees,
    teaching_assignments,
    attendance,
    leave_requests,
    assessment_indicators,
    performance_assessments,
    training_programs,
    training_participants,
    training_certificates,
    employee_evaluations,
    employee_documents,
    notifications,
    activity_logs,
    ownerAdminEmail: (process.env.OWNER_ADMIN_EMAIL?.trim().toLowerCase() || 'daffanizar2006@gmail.com'),
    ownerAdminClaimed: false,
  };
}

let cachedDb: DatabaseSchema | null = null;

export function getDb(): DatabaseSchema {
  if (cachedDb) return cachedDb;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      cachedDb = JSON.parse(raw) as DatabaseSchema;
      if (!cachedDb.ownerAdminEmail) {
        cachedDb.ownerAdminEmail =
          process.env.OWNER_ADMIN_EMAIL?.trim().toLowerCase() || 'daffanizar2006@gmail.com';
        saveDb(cachedDb);
      }
      return cachedDb;
    } catch (err) {
      console.error('Failed to read EduHR DB file, re-initializing seed:', err);
    }
  }
  cachedDb = createInitialSeed();
  saveDb(cachedDb);
  return cachedDb;
}

export function saveDb(db: DatabaseSchema): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function nextId(db: DatabaseSchema, table: keyof DatabaseSchema['counters'] | string): number {
  const current = db.counters[table] ?? 0;
  const next = current + 1;
  db.counters[table] = next;
  return next;
}

export function appendActivity(
  db: DatabaseSchema,
  actorName: string,
  actorRole: string,
  action: string,
  module: string,
  detail: string,
): void {
  db.activity_logs.unshift({
    id: nextId(db, 'activity_logs'),
    actorName,
    actorRole,
    action,
    module,
    detail,
    createdAt: new Date().toISOString(),
  });
  if (db.activity_logs.length > 60) {
    db.activity_logs.length = 60;
  }
}

export function pushNotification(
  db: DatabaseSchema,
  payload: {
    userId?: number | null;
    targetRoleCode?: RoleCode | null;
    title: string;
    message: string;
    type?: 'info' | 'success' | 'warning';
    linkModule: string;
  },
): void {
  db.notifications.unshift({
    id: nextId(db, 'notifications'),
    userId: payload.userId ?? null,
    targetRoleCode: payload.targetRoleCode ?? null,
    title: payload.title,
    message: payload.message,
    type: payload.type ?? 'info',
    linkModule: payload.linkModule,
    readByUserIds: [],
    createdAt: new Date().toISOString(),
  });
  if (db.notifications.length > 80) {
    db.notifications.length = 80;
  }
}
