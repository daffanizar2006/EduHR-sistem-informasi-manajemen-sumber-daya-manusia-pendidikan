export type RoleCode = 'SUPER_ADMIN' | 'KEPALA_SEKOLAH' | 'OPERATOR_TU' | 'GURU';

export interface Role {
  id: number;
  code: RoleCode;
  name: string;
  description: string;
  permissions: string[];
}

export interface Institution {
  id: number;
  name: string;
  npsn: string;
  accreditation: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  principalName: string;
  logoUrl: string;
  academicYear: string;
  activeSemester: 'Ganjil' | 'Genap';
  workStartTime: string; // HH:mm
  workEndTime: string; // HH:mm
  updatedAt: string;
}

export interface AuthUser {
  id: number;
  email: string;
  fullName: string;
  roleId: number;
  roleCode: RoleCode;
  roleName: string;
  employeeId: number | null;
  avatarUrl: string;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface Position {
  id: number;
  code: string;
  name: string;
  category: 'Tenaga Pendidik' | 'Tenaga Kependidikan';
  description: string;
}

export interface Subject {
  id: number;
  code: string;
  name: string;
  groupName: string;
  minHoursPerWeek: number;
}

export interface SchoolClass {
  id: number;
  name: string;
  gradeLevel: string;
  academicYear: string;
  roomName: string;
}

export type EmploymentStatus = 'PNS' | 'PPPK' | 'GTY' | 'Honorer';
export type StaffCategory = 'Tenaga Pendidik' | 'Tenaga Kependidikan';
export type EmployeeActiveStatus = 'Aktif' | 'Tidak Aktif' | 'Cuti';

export interface Employee {
  id: number;
  institutionId: number;
  nipNuptk: string;
  fullName: string;
  nik: string;
  birthPlace: string;
  birthDate: string;
  gender: 'Laki-laki' | 'Perempuan';
  address: string;
  phone: string;
  email: string;
  lastEducation: string;
  positionId: number;
  employmentStatus: EmploymentStatus;
  staffCategory: StaffCategory;
  subjectId: number | null;
  joinDate: string;
  status: EmployeeActiveStatus;
  photoUrl: string;
  createdAt: string;
  // Joined display fields
  positionName?: string;
  subjectName?: string | null;
}

export type ApprovalStatus = 'Menunggu Persetujuan' | 'Disetujui' | 'Revisi';

export interface TeachingAssignment {
  id: number;
  employeeId: number;
  subjectId: number;
  classId: number;
  academicYear: string;
  semester: 'Ganjil' | 'Genap';
  hoursPerWeek: number;
  scheduleDay: 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu';
  scheduleStart: string;
  scheduleEnd: string;
  additionalRole: string;
  notes: string;
  approvalStatus: ApprovalStatus;
  approvedBy: number | null;
  approvedAt: string | null;
  approvalNote: string;
  createdAt: string;
  employeeName?: string;
  employeeNip?: string;
  subjectName?: string;
  className?: string;
  roomName?: string;
}

export type AttendanceStatus = 'Hadir' | 'Izin' | 'Sakit' | 'Cuti' | 'Tanpa Keterangan';

export interface AttendanceRecord {
  id: number;
  employeeId: number;
  date: string;
  checkInTime: string;
  checkOutTime: string;
  status: AttendanceStatus;
  isLate: boolean;
  notes: string;
  recordedBy: number | null;
  createdAt: string;
  employeeName?: string;
  positionName?: string;
}

export type LeaveType = 'Izin' | 'Sakit' | 'Cuti Tahunan' | 'Cuti Khusus';
export type LeaveStatus = 'Menunggu' | 'Disetujui' | 'Ditolak';

export interface LeaveRequest {
  id: number;
  employeeId: number;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  reason: string;
  attachmentName: string;
  status: LeaveStatus;
  reviewedBy: number | null;
  reviewedAt: string | null;
  reviewNote: string;
  createdAt: string;
  employeeName?: string;
  positionName?: string;
}

export interface AssessmentIndicator {
  id: number;
  code: string;
  name: string;
  category: string;
  description: string;
  weight: number;
}

export type AssessmentPredicate = 'Sangat Baik' | 'Baik' | 'Cukup' | 'Perlu Pembinaan';

export interface PerformanceAssessment {
  id: number;
  employeeId: number;
  assessorId: number;
  period: string;
  assessmentDate: string;
  scores: { indicatorId: number; score: number }[];
  totalScore: number;
  averageScore: number;
  percentageScore: number;
  predicate: AssessmentPredicate;
  assessorNotes: string;
  evidenceNote: string;
  createdAt: string;
  employeeName?: string;
  employeeNip?: string;
  positionName?: string;
  assessorName?: string;
}

export type TrainingType = 'Workshop' | 'Diklat' | 'Seminar' | 'Sertifikasi' | 'In-House Training';
export type TrainingProgramStatus = 'Terjadwal' | 'Berlangsung' | 'Selesai' | 'Dibatalkan';

export interface TrainingProgram {
  id: number;
  title: string;
  trainingType: TrainingType;
  startDate: string;
  endDate: string;
  location: string;
  instructor: string;
  budget: number;
  status: TrainingProgramStatus;
  description: string;
  approvalStatus: ApprovalStatus;
  approvedBy: number | null;
  createdAt: string;
  participantCount?: number;
}

export type ParticipationStatus = 'Terdaftar' | 'Sedang Berjalan' | 'Selesai' | 'Tidak Hadir';

export interface TrainingParticipant {
  id: number;
  programId: number;
  employeeId: number;
  participationStatus: ParticipationStatus;
  evaluationScore: number | null;
  evaluationNotes: string;
  createdAt: string;
  employeeName?: string;
  positionName?: string;
  programTitle?: string;
  programStartDate?: string;
  certificate?: TrainingCertificate | null;
}

export interface TrainingCertificate {
  id: number;
  participantId: number;
  employeeId: number;
  programId: number;
  certificateNumber: string;
  issueDate: string;
  fileName: string;
  fileDataUrl: string;
  uploadedAt: string;
}

export type FollowUpStatus = 'Belum Dimulai' | 'Sedang Berjalan' | 'Selesai';

export interface EmployeeEvaluation {
  id: number;
  employeeId: number;
  evaluatorId: number;
  period: string;
  previousScore: number;
  currentScore: number;
  strengths: string;
  weaknesses: string;
  competencyRecommendations: string;
  principalNotes: string;
  followUpPlan: string;
  targetDate: string;
  followUpStatus: FollowUpStatus;
  createdAt: string;
  employeeName?: string;
  positionName?: string;
  evaluatorName?: string;
}

export type DocumentCategory =
  | 'SK Pengangkatan'
  | 'Ijazah'
  | 'Sertifikat Pelatihan'
  | 'Surat Tugas'
  | 'Dokumen Penilaian'
  | 'Arsip Digital';

export type DocumentAccessLevel = 'Publik Internal' | 'Pribadi & Pimpinan' | 'Khusus Pimpinan/TU';

export interface EmployeeDocument {
  id: number;
  employeeId: number;
  title: string;
  category: DocumentCategory;
  documentNumber: string;
  issueDate: string;
  accessLevel: DocumentAccessLevel;
  fileName: string;
  fileType: string;
  fileSize: number;
  fileDataUrl: string;
  uploadedBy: number;
  createdAt: string;
  employeeName?: string;
  positionName?: string;
}

export interface NotificationItem {
  id: number;
  userId: number | null;
  targetRoleCode: RoleCode | null;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning';
  linkModule: string;
  isRead: boolean;
  createdAt: string;
}

export interface ActivityLog {
  id: number;
  actorName: string;
  actorRole: string;
  action: string;
  module: string;
  detail: string;
  createdAt: string;
}

export type NavModuleId =
  | 'dashboard'
  | 'employees'
  | 'teaching-assignments'
  | 'performance'
  | 'training'
  | 'evaluations'
  | 'attendance'
  | 'documents'
  | 'reports'
  | 'users'
  | 'settings';
