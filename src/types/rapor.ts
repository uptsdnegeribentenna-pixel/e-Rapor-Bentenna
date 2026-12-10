import type { Timestamp } from 'firebase/firestore';

export type TeacherRole = 'admin' | 'wali_kelas' | 'guru_mapel';
export type RecordStatus = 'active' | 'archived';
export type GradeStatus = 'draft' | 'final';
export type SemesterType = 'Ganjil' | 'Genap';
export type CurriculumMode = 'Kurikulum Merdeka' | 'Kurikulum 2013';
export type PredicateType = 'A' | 'B' | 'C' | 'D';

export interface SchoolConfig {
  schoolName: string;
  npsn: string;
  address: string;
  district: string;
  principalName: string;
  principalNip: string;
  academicYear: string;
  semester: SemesterType;
  reportDate: string;
  reportCity: string;
  curriculumMode: CurriculumMode;
  seededDemo: boolean;
  updatedBy: string;
  updatedAt?: Timestamp | unknown;
}

export interface TeacherProfile {
  uid: string;
  fullName: string;
  nip: string;
  role: TeacherRole;
  assignedClassIds: string[];
  assignedSubjectIds: string[];
  status: 'active' | 'inactive';
  inviteId: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface TeacherPrivateContact {
  uid: string;
  email: string;
  phone: string;
  updatedAt?: Timestamp | unknown;
}

export interface TeacherInvite {
  inviteId: string;
  email: string;
  fullName: string;
  nip: string;
  role: TeacherRole;
  assignedClassIds: string[];
  assignedSubjectIds: string[];
  status: 'pending' | 'claimed';
  createdBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface AccessRequest {
  uid: string;
  email: string;
  fullName: string;
  nip: string;
  requestedRole: 'wali_kelas' | 'guru_mapel';
  note: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface SchoolClass {
  id: string;
  name: string;
  gradeLevel: number;
  phase: string;
  homeroomTeacherUid: string;
  homeroomTeacherName: string;
  homeroomTeacherNip: string;
  academicYear: string;
  status: RecordStatus;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface Subject {
  id: string;
  code: string;
  name: string;
  category: 'wajib' | 'muatan_lokal';
  sortOrder: number;
  kktp: number;
  status: RecordStatus;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface Student {
  id: string;
  nis: string;
  nisn: string;
  fullName: string;
  gender: 'L' | 'P';
  birthPlace: string;
  birthDate: string;
  religion: string;
  parentName: string;
  address: string;
  classId: string;
  className: string;
  status: RecordStatus;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface StudentGrade {
  id: string;
  studentId: string;
  classId: string;
  subjectId: string;
  academicYear: string;
  semester: SemesterType;
  score: number;
  predicate: PredicateType;
  competencyAchieved: string;
  competencyNeedsGrowth: string;
  teacherUid: string;
  teacherName: string;
  status: GradeStatus;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface ExtracurricularEntry {
  name: string;
  predicate: string;
  description: string;
}

export interface ReportSummary {
  id: string;
  studentId: string;
  classId: string;
  academicYear: string;
  semester: SemesterType;
  sickDays: number;
  permitDays: number;
  absentDays: number;
  homeroomNote: string;
  characterNote: string;
  decision: string;
  heightCm: number;
  weightKg: number;
  extracurriculars: ExtracurricularEntry[];
  status: GradeStatus;
  updatedByUid: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}
