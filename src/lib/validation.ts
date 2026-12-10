import type { PredicateType, SemesterType } from '../types/rapor';

/**
 * Limits and patterns synchronized verbatim with firebase-blueprint.json & firestore.rules.
 */
export const VALIDATION_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  ACADEMIC_YEAR_PATTERN: /^[0-9]{4}\/[0-9]{4}$/,
  MAX_ID_LEN: 128,
  MAX_SHORT_ID_LEN: 64,
  SCHOOL_NAME_MAX: 140,
  ADDRESS_MAX: 240,
  NAME_MAX: 120,
  NIP_MAX: 40,
  EMAIL_MAX: 120,
  NOTE_MAX: 300,
  COMPETENCY_MAX: 600,
  HOMEROOM_NOTE_MAX: 800,
  DECISION_MAX: 120,
  CLASS_NAME_MAX: 60,
  SUBJECT_NAME_MAX: 100,
  SUBJECT_CODE_MAX: 16,
  MAX_ASSIGNED_CLASSES: 20,
  MAX_ASSIGNED_SUBJECTS: 30,
  MAX_EXTRACURRICULARS: 5,
} as const;

export function sanitizeIdSegment(raw: string, maxLen = 48): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const safe = cleaned.length > 0 ? cleaned : 'item';
  return safe.slice(0, maxLen);
}

export function buildGradeDocId(
  academicYear: string,
  semester: SemesterType,
  studentId: string,
  subjectId: string,
): string {
  const yr = academicYear.replace(/[^0-9]/g, '_');
  const raw = `${yr}_${semester}_${studentId}_${subjectId}`;
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, VALIDATION_LIMITS.MAX_ID_LEN);
}

export function buildSummaryDocId(
  academicYear: string,
  semester: SemesterType,
  studentId: string,
): string {
  const yr = academicYear.replace(/[^0-9]/g, '_');
  const raw = `${yr}_${semester}_${studentId}`;
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, VALIDATION_LIMITS.MAX_ID_LEN);
}

export function computePredicate(score: number, kktp = 70): PredicateType {
  if (score >= 90) return 'A';
  if (score >= Math.max(80, kktp + 8)) return 'B';
  if (score >= kktp) return 'C';
  return 'D';
}

export function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function clampText(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function clampDays(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(365, Math.round(value)));
}

export function generateCompetencyNarrative(
  studentName: string,
  subjectName: string,
  score: number,
  kktp: number,
): { achieved: string; needsGrowth: string } {
  const firstName = studentName.trim().split(/\s+/)[0] || 'Peserta didik';
  if (score >= 90) {
    return {
      achieved: `Menunjukkan penguasaan sangat baik pada seluruh capaian pembelajaran ${subjectName}, aktif berdiskusi, dan mampu menyelesaikan tugas secara mandiri.`,
      needsGrowth: `Pertahankan konsistensi belajar dan kembangkan eksplorasi materi lanjutan pada mata pelajaran ${subjectName}.`,
    };
  }
  if (score >= kktp) {
    return {
      achieved: `Menunjukkan penguasaan yang baik dalam memahami konsep dasar serta keterampilan inti pada mata pelajaran ${subjectName}.`,
      needsGrowth: `${firstName} perlu memperbanyak latihan penerapan soal dan ketelitian pada materi ${subjectName} agar hasilnya semakin optimal.`,
    };
  }
  return {
    achieved: `Mulai memahami sebagian materi dasar pada mata pelajaran ${subjectName} dengan bimbingan guru.`,
    needsGrowth: `${firstName} membutuhkan pendampingan lebih lanjut dan latihan terstruktur untuk mencapai ketuntasan minimum (KKTP ${kktp}) pada ${subjectName}.`,
  };
}
