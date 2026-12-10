import {
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  buildGradeDocId,
  buildSummaryDocId,
  clampDays,
  clampScore,
  clampText,
  computePredicate,
  generateCompetencyNarrative,
  sanitizeIdSegment,
  VALIDATION_LIMITS,
} from './validation';
import type {
  AccessRequest,
  ExtracurricularEntry,
  GradeStatus,
  ReportSummary,
  SchoolClass,
  SchoolConfig,
  SemesterType,
  Student,
  StudentGrade,
  Subject,
  TeacherInvite,
  TeacherRole,
} from '../types/rapor';

export async function saveSchoolConfig(config: SchoolConfig, uid: string): Promise<void> {
  try {
    await setDoc(doc(db, 'schoolConfig', 'main'), {
      schoolName: clampText(config.schoolName, VALIDATION_LIMITS.SCHOOL_NAME_MAX),
      npsn: clampText(config.npsn || '-', 32),
      address: clampText(config.address || '-', VALIDATION_LIMITS.ADDRESS_MAX),
      district: clampText(config.district || '-', VALIDATION_LIMITS.NAME_MAX),
      principalName: clampText(config.principalName || '-', VALIDATION_LIMITS.NAME_MAX),
      principalNip: clampText(config.principalNip || '-', VALIDATION_LIMITS.NIP_MAX),
      academicYear: VALIDATION_LIMITS.ACADEMIC_YEAR_PATTERN.test(config.academicYear.trim())
        ? config.academicYear.trim()
        : '2026/2027',
      semester: config.semester === 'Genap' ? 'Genap' : 'Ganjil',
      reportDate: clampText(config.reportDate || '19 Desember 2026', 60),
      reportCity: clampText(config.reportCity || 'Bentenan', 80),
      curriculumMode:
        config.curriculumMode === 'Kurikulum 2013'
          ? 'Kurikulum 2013'
          : 'Kurikulum Merdeka',
      seededDemo: Boolean(config.seededDemo),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'schoolConfig/main');
  }
}

export async function upsertSchoolClass(
  input: Omit<SchoolClass, 'createdAt' | 'updatedAt'>,
  isNew: boolean,
): Promise<void> {
  const id = sanitizeIdSegment(input.id || input.name, VALIDATION_LIMITS.MAX_SHORT_ID_LEN);
  const ref = doc(db, 'classes', id);
  try {
    if (isNew) {
      await setDoc(ref, {
        id,
        name: clampText(input.name, VALIDATION_LIMITS.CLASS_NAME_MAX),
        gradeLevel: Math.max(1, Math.min(12, Math.round(input.gradeLevel))),
        phase: clampText(input.phase || 'Fase B', 32),
        homeroomTeacherUid: clampText(input.homeroomTeacherUid || '', 128),
        homeroomTeacherName: clampText(input.homeroomTeacherName || '', VALIDATION_LIMITS.NAME_MAX),
        homeroomTeacherNip: clampText(input.homeroomTeacherNip || '', VALIDATION_LIMITS.NIP_MAX),
        academicYear: clampText(input.academicYear || '2026/2027', 20),
        status: input.status === 'archived' ? 'archived' : 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: clampText(input.name, VALIDATION_LIMITS.CLASS_NAME_MAX),
        gradeLevel: Math.max(1, Math.min(12, Math.round(input.gradeLevel))),
        phase: clampText(input.phase || 'Fase B', 32),
        homeroomTeacherUid: clampText(input.homeroomTeacherUid || '', 128),
        homeroomTeacherName: clampText(input.homeroomTeacherName || '', VALIDATION_LIMITS.NAME_MAX),
        homeroomTeacherNip: clampText(input.homeroomTeacherNip || '', VALIDATION_LIMITS.NIP_MAX),
        academicYear: clampText(input.academicYear || '2026/2027', 20),
        status: input.status === 'archived' ? 'archived' : 'active',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `classes/${id}`);
  }
}

export async function upsertSubject(
  input: Omit<Subject, 'createdAt' | 'updatedAt'>,
  isNew: boolean,
): Promise<void> {
  const id = sanitizeIdSegment(input.id || input.name, VALIDATION_LIMITS.MAX_SHORT_ID_LEN);
  const ref = doc(db, 'subjects', id);
  try {
    if (isNew) {
      await setDoc(ref, {
        id,
        code: clampText(input.code, VALIDATION_LIMITS.SUBJECT_CODE_MAX),
        name: clampText(input.name, VALIDATION_LIMITS.SUBJECT_NAME_MAX),
        category: input.category === 'muatan_lokal' ? 'muatan_lokal' : 'wajib',
        sortOrder: Math.max(0, Math.min(200, Math.round(input.sortOrder))),
        kktp: clampScore(input.kktp),
        status: input.status === 'archived' ? 'archived' : 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        code: clampText(input.code, VALIDATION_LIMITS.SUBJECT_CODE_MAX),
        name: clampText(input.name, VALIDATION_LIMITS.SUBJECT_NAME_MAX),
        category: input.category === 'muatan_lokal' ? 'muatan_lokal' : 'wajib',
        sortOrder: Math.max(0, Math.min(200, Math.round(input.sortOrder))),
        kktp: clampScore(input.kktp),
        status: input.status === 'archived' ? 'archived' : 'active',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `subjects/${id}`);
  }
}

export async function upsertStudent(
  input: Omit<Student, 'createdAt' | 'updatedAt'>,
  isNew: boolean,
  isAdminUser: boolean,
): Promise<void> {
  const id = sanitizeIdSegment(
    input.id || `${input.nis}-${input.fullName}`,
    VALIDATION_LIMITS.MAX_SHORT_ID_LEN,
  );
  const ref = doc(db, 'students', id);
  try {
    if (isNew) {
      await setDoc(ref, {
        id,
        nis: clampText(input.nis || '-', 32),
        nisn: clampText(input.nisn || '-', 32),
        fullName: clampText(input.fullName, VALIDATION_LIMITS.NAME_MAX),
        gender: input.gender === 'P' ? 'P' : 'L',
        birthPlace: clampText(input.birthPlace || '-', 80),
        birthDate: clampText(input.birthDate || '-', 32),
        religion: clampText(input.religion || 'Islam', 32),
        parentName: clampText(input.parentName || '-', VALIDATION_LIMITS.NAME_MAX),
        address: clampText(input.address || '-', VALIDATION_LIMITS.ADDRESS_MAX),
        classId: input.classId,
        className: clampText(input.className, VALIDATION_LIMITS.CLASS_NAME_MAX),
        status: input.status === 'archived' ? 'archived' : 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (isAdminUser) {
      await updateDoc(ref, {
        nis: clampText(input.nis || '-', 32),
        nisn: clampText(input.nisn || '-', 32),
        fullName: clampText(input.fullName, VALIDATION_LIMITS.NAME_MAX),
        gender: input.gender === 'P' ? 'P' : 'L',
        birthPlace: clampText(input.birthPlace || '-', 80),
        birthDate: clampText(input.birthDate || '-', 32),
        religion: clampText(input.religion || 'Islam', 32),
        parentName: clampText(input.parentName || '-', VALIDATION_LIMITS.NAME_MAX),
        address: clampText(input.address || '-', VALIDATION_LIMITS.ADDRESS_MAX),
        classId: input.classId,
        className: clampText(input.className, VALIDATION_LIMITS.CLASS_NAME_MAX),
        status: input.status === 'archived' ? 'archived' : 'active',
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        nis: clampText(input.nis || '-', 32),
        nisn: clampText(input.nisn || '-', 32),
        fullName: clampText(input.fullName, VALIDATION_LIMITS.NAME_MAX),
        gender: input.gender === 'P' ? 'P' : 'L',
        birthPlace: clampText(input.birthPlace || '-', 80),
        birthDate: clampText(input.birthDate || '-', 32),
        religion: clampText(input.religion || 'Islam', 32),
        parentName: clampText(input.parentName || '-', VALIDATION_LIMITS.NAME_MAX),
        address: clampText(input.address || '-', VALIDATION_LIMITS.ADDRESS_MAX),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `students/${id}`);
  }
}

export async function batchImportStudents(
  studentsList: Omit<Student, 'createdAt' | 'updatedAt'>[],
): Promise<void> {
  if (studentsList.length === 0) return;
  const batch = writeBatch(db);
  studentsList.slice(0, 50).forEach((s, idx) => {
    const id = sanitizeIdSegment(
      s.id || `${s.nisn || s.nis || idx}-${s.fullName}-${Date.now().toString(36).slice(-4)}`,
      VALIDATION_LIMITS.MAX_SHORT_ID_LEN,
    );
    batch.set(doc(db, 'students', id), {
      id,
      nis: clampText(s.nis || '-', 32),
      nisn: clampText(s.nisn || '-', 32),
      fullName: clampText(s.fullName, VALIDATION_LIMITS.NAME_MAX),
      gender: s.gender === 'P' ? 'P' : 'L',
      birthPlace: clampText(s.birthPlace || '-', 80),
      birthDate: clampText(s.birthDate || '-', 32),
      religion: clampText(s.religion || 'Islam', 32),
      parentName: clampText(s.parentName || '-', VALIDATION_LIMITS.NAME_MAX),
      address: clampText(s.address || '-', VALIDATION_LIMITS.ADDRESS_MAX),
      classId: s.classId,
      className: clampText(s.className, VALIDATION_LIMITS.CLASS_NAME_MAX),
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'students');
  }
}

export async function saveGradesBatch(
  entries: Array<{
    existing?: StudentGrade;
    studentId: string;
    classId: string;
    subjectId: string;
    academicYear: string;
    semester: SemesterType;
    score: number;
    kktp: number;
    competencyAchieved: string;
    competencyNeedsGrowth: string;
    teacherUid: string;
    teacherName: string;
    status: GradeStatus;
  }>,
): Promise<void> {
  if (entries.length === 0) return;
  const batch = writeBatch(db);

  for (const item of entries) {
    const id = buildGradeDocId(item.academicYear, item.semester, item.studentId, item.subjectId);
    const ref = doc(db, 'grades', id);
    const safeScore = clampScore(item.score);
    const predicate = computePredicate(safeScore, item.kktp);
    const achieved = clampText(item.competencyAchieved, VALIDATION_LIMITS.COMPETENCY_MAX);
    const needsGrowth = clampText(item.competencyNeedsGrowth, VALIDATION_LIMITS.COMPETENCY_MAX);

    if (item.existing) {
      batch.update(ref, {
        score: safeScore,
        predicate,
        competencyAchieved: achieved,
        competencyNeedsGrowth: needsGrowth,
        teacherUid: item.teacherUid,
        teacherName: clampText(item.teacherName, VALIDATION_LIMITS.NAME_MAX),
        status: item.status,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(ref, {
        id,
        studentId: item.studentId,
        classId: item.classId,
        subjectId: item.subjectId,
        academicYear: clampText(item.academicYear, 20),
        semester: item.semester,
        score: safeScore,
        predicate,
        competencyAchieved: achieved,
        competencyNeedsGrowth: needsGrowth,
        teacherUid: item.teacherUid,
        teacherName: clampText(item.teacherName, VALIDATION_LIMITS.NAME_MAX),
        status: item.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'grades');
  }
}

export async function saveReportSummary(
  input: {
    existing?: ReportSummary;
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
  },
): Promise<void> {
  const id = buildSummaryDocId(input.academicYear, input.semester, input.studentId);
  const ref = doc(db, 'reportSummaries', id);
  const cleanExtras = input.extracurriculars
    .filter((e) => e.name.trim().length > 0)
    .slice(0, VALIDATION_LIMITS.MAX_EXTRACURRICULARS)
    .map((e) => ({
      name: clampText(e.name, 80),
      predicate: clampText(e.predicate || 'Baik', 32),
      description: clampText(e.description || '-', 240),
    }));

  const payload = {
    sickDays: clampDays(input.sickDays),
    permitDays: clampDays(input.permitDays),
    absentDays: clampDays(input.absentDays),
    homeroomNote: clampText(input.homeroomNote, VALIDATION_LIMITS.HOMEROOM_NOTE_MAX),
    characterNote: clampText(input.characterNote, VALIDATION_LIMITS.COMPETENCY_MAX),
    decision: clampText(input.decision, VALIDATION_LIMITS.DECISION_MAX),
    heightCm: Math.max(0, Math.min(250, Math.round(input.heightCm || 0))),
    weightKg: Math.max(0, Math.min(200, Math.round(input.weightKg || 0))),
    extracurriculars: cleanExtras,
    status: input.status,
    updatedByUid: input.updatedByUid,
    updatedAt: serverTimestamp(),
  };

  try {
    if (input.existing) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        id,
        studentId: input.studentId,
        classId: input.classId,
        academicYear: clampText(input.academicYear, 20),
        semester: input.semester,
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(
      err,
      input.existing ? OperationType.UPDATE : OperationType.CREATE,
      `reportSummaries/${id}`,
    );
  }
}

export async function createTeacherInvite(
  input: {
    email: string;
    fullName: string;
    nip: string;
    role: TeacherRole;
    assignedClassIds: string[];
    assignedSubjectIds: string[];
  },
  adminUid: string,
): Promise<void> {
  const emailLower = clampText(input.email.toLowerCase(), VALIDATION_LIMITS.EMAIL_MAX);
  const inviteId = sanitizeIdSegment(
    `inv-${emailLower.split('@')[0]}-${Date.now().toString(36).slice(-5)}`,
    VALIDATION_LIMITS.MAX_ID_LEN,
  );
  try {
    await setDoc(doc(db, 'teacherInvites', inviteId), {
      inviteId,
      email: emailLower,
      fullName: clampText(input.fullName, VALIDATION_LIMITS.NAME_MAX),
      nip: clampText(input.nip || '-', VALIDATION_LIMITS.NIP_MAX),
      role: input.role,
      assignedClassIds: input.assignedClassIds.slice(0, VALIDATION_LIMITS.MAX_ASSIGNED_CLASSES),
      assignedSubjectIds: input.assignedSubjectIds.slice(0, VALIDATION_LIMITS.MAX_ASSIGNED_SUBJECTS),
      status: 'pending',
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `teacherInvites/${inviteId}`);
  }
}

export async function updateTeacherAssignments(
  uid: string,
  payload: {
    fullName: string;
    nip: string;
    role: TeacherRole;
    assignedClassIds: string[];
    assignedSubjectIds: string[];
    status: 'active' | 'inactive';
  },
): Promise<void> {
  try {
    await updateDoc(doc(db, 'teachers', uid), {
      fullName: clampText(payload.fullName, VALIDATION_LIMITS.NAME_MAX),
      nip: clampText(payload.nip || '-', VALIDATION_LIMITS.NIP_MAX),
      role: payload.role,
      assignedClassIds: payload.assignedClassIds.slice(0, VALIDATION_LIMITS.MAX_ASSIGNED_CLASSES),
      assignedSubjectIds: payload.assignedSubjectIds.slice(0, VALIDATION_LIMITS.MAX_ASSIGNED_SUBJECTS),
      status: payload.status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `teachers/${uid}`);
  }
}

export async function approveAccessRequest(
  req: AccessRequest,
  role: TeacherRole,
  assignedClassIds: string[],
  assignedSubjectIds: string[],
): Promise<void> {
  const batch = writeBatch(db);
  batch.set(doc(db, 'teachers', req.uid), {
    uid: req.uid,
    fullName: clampText(req.fullName, VALIDATION_LIMITS.NAME_MAX),
    nip: clampText(req.nip || '-', VALIDATION_LIMITS.NIP_MAX),
    role,
    assignedClassIds: assignedClassIds.slice(0, VALIDATION_LIMITS.MAX_ASSIGNED_CLASSES),
    assignedSubjectIds: assignedSubjectIds.slice(0, VALIDATION_LIMITS.MAX_ASSIGNED_SUBJECTS),
    status: 'active',
    inviteId: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'teachers', req.uid, 'private', 'contact'), {
    uid: req.uid,
    email: clampText(req.email.toLowerCase(), VALIDATION_LIMITS.EMAIL_MAX),
    phone: '',
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'accessRequests', req.uid), {
    status: 'approved',
    updatedAt: serverTimestamp(),
  });
  if (role === 'admin') {
    batch.set(doc(db, 'admins', req.uid), {
      uid: req.uid,
      email: clampText(req.email.toLowerCase(), VALIDATION_LIMITS.EMAIL_MAX),
      createdAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `accessRequests/${req.uid}`);
  }
}

export async function rejectAccessRequest(uid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'accessRequests', uid), {
      status: 'rejected',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `accessRequests/${uid}`);
  }
}

export async function seedDemoSchoolData(
  adminUid: string,
  adminName: string,
  schoolConfig: SchoolConfig,
): Promise<void> {
  if (schoolConfig.seededDemo) return;

  const batch = writeBatch(db);
  const academicYear = schoolConfig.academicYear || '2026/2027';
  const semester = schoolConfig.semester || 'Ganjil';

  const demoClasses = [
    { id: 'kelas-4a', name: 'Kelas IV-A', gradeLevel: 4, phase: 'Fase B' },
    { id: 'kelas-5a', name: 'Kelas V-A', gradeLevel: 5, phase: 'Fase C' },
    { id: 'kelas-6a', name: 'Kelas VI-A', gradeLevel: 6, phase: 'Fase C' },
  ];

  for (const cls of demoClasses) {
    batch.set(doc(db, 'classes', cls.id), {
      id: cls.id,
      name: cls.name,
      gradeLevel: cls.gradeLevel,
      phase: cls.phase,
      homeroomTeacherUid: adminUid,
      homeroomTeacherName: clampText(adminName, VALIDATION_LIMITS.NAME_MAX),
      homeroomTeacherNip: '-',
      academicYear,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const demoSubjects: Array<{
    id: string;
    code: string;
    name: string;
    category: 'wajib' | 'muatan_lokal';
    sortOrder: number;
    kktp: number;
  }> = [
    { id: 'pai', code: 'PAI', name: 'Pendidikan Agama dan Budi Pekerti', category: 'wajib', sortOrder: 1, kktp: 75 },
    { id: 'pkn', code: 'PPKn', name: 'Pendidikan Pancasila', category: 'wajib', sortOrder: 2, kktp: 75 },
    { id: 'bindo', code: 'IND', name: 'Bahasa Indonesia', category: 'wajib', sortOrder: 3, kktp: 72 },
    { id: 'mtk', code: 'MTK', name: 'Matematika', category: 'wajib', sortOrder: 4, kktp: 70 },
    { id: 'ipas', code: 'IPAS', name: 'Ilmu Pengetahuan Alam dan Sosial', category: 'wajib', sortOrder: 5, kktp: 72 },
    { id: 'sbdp', code: 'SBdP', name: 'Seni Budaya dan Prakarya', category: 'wajib', sortOrder: 6, kktp: 75 },
    { id: 'pjok', code: 'PJOK', name: 'Pendidikan Jasmani, Olahraga, dan Kesehatan', category: 'wajib', sortOrder: 7, kktp: 75 },
    { id: 'bing', code: 'ING', name: 'Bahasa Inggris', category: 'muatan_lokal', sortOrder: 8, kktp: 70 },
  ];

  for (const subj of demoSubjects) {
    batch.set(doc(db, 'subjects', subj.id), {
      ...subj,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const demoStudents = [
    { id: 'siswa-4a-01', nis: '2401', nisn: '0154238801', fullName: 'Ahmad Fauzan Pratama', gender: 'L', birthPlace: 'Makassar', birthDate: '14 Mei 2016', parentName: 'Hendra Pratama' },
    { id: 'siswa-4a-02', nis: '2402', nisn: '0154238802', fullName: 'Aulia Putri Ramadhani', gender: 'P', birthPlace: 'Gowa', birthDate: '22 Agustus 2016', parentName: 'Siti Aminah' },
    { id: 'siswa-4a-03', nis: '2403', nisn: '0154238803', fullName: 'Muhammad Rifky Hidayat', gender: 'L', birthPlace: 'Bentenan', birthDate: '03 Januari 2016', parentName: 'Baharuddin' },
    { id: 'siswa-4a-04', nis: '2404', nisn: '0154238804', fullName: 'Nadia Khairunnisa', gender: 'P', birthPlace: 'Bentenan', birthDate: '19 November 2016', parentName: 'Hasnah' },
    { id: 'siswa-5a-01', nis: '2301', nisn: '0148821901', fullName: 'Daffa Alfarizi', gender: 'L', birthPlace: 'Bentenan', birthDate: '11 Maret 2015', parentName: 'Syamsul Bahri' },
  ] as const;

  for (const st of demoStudents) {
    const isClass5 = st.id.startsWith('siswa-5a');
    batch.set(doc(db, 'students', st.id), {
      id: st.id,
      nis: st.nis,
      nisn: st.nisn,
      fullName: st.fullName,
      gender: st.gender,
      birthPlace: st.birthPlace,
      birthDate: st.birthDate,
      religion: 'Islam',
      parentName: st.parentName,
      address: 'Desa Bentenna',
      classId: isClass5 ? 'kelas-5a' : 'kelas-4a',
      className: isClass5 ? 'Kelas V-A' : 'Kelas IV-A',
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // Seed sample grades for first student so Rapor preview is immediately populated
  const firstStudent = demoStudents[0];
  const sampleScores = [88, 90, 86, 84, 89, 92, 91, 85];
  demoSubjects.forEach((subj, idx) => {
    const score = sampleScores[idx] ?? 85;
    const narrative = generateCompetencyNarrative(firstStudent.fullName, subj.name, score, subj.kktp);
    const gradeId = buildGradeDocId(academicYear, semester, firstStudent.id, subj.id);
    batch.set(doc(db, 'grades', gradeId), {
      id: gradeId,
      studentId: firstStudent.id,
      classId: 'kelas-4a',
      subjectId: subj.id,
      academicYear,
      semester,
      score,
      predicate: computePredicate(score, subj.kktp),
      competencyAchieved: narrative.achieved,
      competencyNeedsGrowth: narrative.needsGrowth,
      teacherUid: adminUid,
      teacherName: clampText(adminName, VALIDATION_LIMITS.NAME_MAX),
      status: 'draft',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  const summaryId = buildSummaryDocId(academicYear, semester, firstStudent.id);
  batch.set(doc(db, 'reportSummaries', summaryId), {
    id: summaryId,
    studentId: firstStudent.id,
    classId: 'kelas-4a',
    academicYear,
    semester,
    sickDays: 1,
    permitDays: 0,
    absentDays: 0,
    homeroomNote: 'Ananda Ahmad menunjukkan semangat belajar yang sangat baik dan aktif membantu teman di kelas.',
    characterNote: 'Menunjukkan sikap gotong royong, disiplin, dan santun dalam keseharian di sekolah.',
    decision: '-',
    heightCm: 138,
    weightKg: 32,
    extracurriculars: [
      {
        name: 'Pramuka',
        predicate: 'Sangat Baik',
        description: 'Aktif mengikuti latihan kepramukaan dan kerja sama regu dengan sangat baik.',
      },
    ],
    status: 'draft',
    updatedByUid: adminUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'schoolConfig', 'main'), {
    seededDemo: true,
    updatedBy: adminUid,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'schoolConfig/main');
  }
}
