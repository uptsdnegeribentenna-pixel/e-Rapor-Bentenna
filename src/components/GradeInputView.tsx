import { useMemo, useState } from 'react';
import { Check, Lock, Save, Search, Unlock, Wand2 } from 'lucide-react';
import type {
  GradeStatus,
  SchoolClass,
  SchoolConfig,
  Student,
  StudentGrade,
  Subject,
  TeacherProfile,
} from '../types/rapor';
import {
  buildGradeDocId,
  clampScore,
  computePredicate,
  generateCompetencyNarrative,
} from '../lib/validation';
import { saveGradesBatch } from '../lib/raporService';

interface GradeInputViewProps {
  schoolConfig: SchoolConfig;
  teacherProfile: TeacherProfile;
  isAdmin: boolean;
  classes: SchoolClass[];
  subjects: Subject[];
  students: Student[];
  grades: StudentGrade[];
}

interface DraftRow {
  score: number;
  competencyAchieved: string;
  competencyNeedsGrowth: string;
  status: GradeStatus;
}

export function GradeInputView({
  schoolConfig,
  teacherProfile,
  isAdmin,
  classes,
  subjects,
  students,
  grades,
}: GradeInputViewProps) {
  const defaultClassId =
    teacherProfile.assignedClassIds[0] &&
    classes.some((c) => c.id === teacherProfile.assignedClassIds[0])
      ? teacherProfile.assignedClassIds[0]
      : (classes[0]?.id ?? '');

  const defaultSubjectId =
    teacherProfile.assignedSubjectIds[0] &&
    subjects.some((s) => s.id === teacherProfile.assignedSubjectIds[0])
      ? teacherProfile.assignedSubjectIds[0]
      : (subjects[0]?.id ?? '');

  const [selectedClassId, setSelectedClassId] = useState(defaultClassId);
  const [selectedSubjectId, setSelectedSubjectId] = useState(defaultSubjectId);
  const [searchTerm, setSearchTerm] = useState('');
  const [drafts, setDrafts] = useState<Record<string, DraftRow>>({});
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const activeClassId = classes.some((c) => c.id === selectedClassId)
    ? selectedClassId
    : (classes[0]?.id ?? '');
  const activeSubjectId = subjects.some((s) => s.id === selectedSubjectId)
    ? selectedSubjectId
    : (subjects[0]?.id ?? '');

  const currentSubject = subjects.find((s) => s.id === activeSubjectId);
  const kktp = currentSubject?.kktp ?? 70;

  const canEditSubjectOrClass =
    isAdmin ||
    teacherProfile.assignedSubjectIds.includes(activeSubjectId) ||
    teacherProfile.assignedClassIds.includes(activeClassId);

  const filteredStudents = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return students
      .filter((s) => s.classId === activeClassId)
      .filter(
        (s) =>
          !term ||
          s.fullName.toLowerCase().includes(term) ||
          s.nisn.toLowerCase().includes(term) ||
          s.nis.toLowerCase().includes(term),
      )
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'));
  }, [students, activeClassId, searchTerm]);

  const gradeMap = useMemo(() => {
    const map = new Map<string, StudentGrade>();
    for (const g of grades) {
      if (g.classId === activeClassId && g.subjectId === activeSubjectId) {
        map.set(g.studentId, g);
      }
    }
    return map;
  }, [grades, activeClassId, activeSubjectId]);

  function getDraftKey(studentId: string) {
    return `${activeClassId}::${activeSubjectId}::${studentId}`;
  }

  function getRowValue(student: Student): DraftRow {
    const key = getDraftKey(student.id);
    if (drafts[key]) return drafts[key];
    const existing = gradeMap.get(student.id);
    if (existing) {
      return {
        score: existing.score,
        competencyAchieved: existing.competencyAchieved,
        competencyNeedsGrowth: existing.competencyNeedsGrowth,
        status: existing.status,
      };
    }
    return {
      score: 0,
      competencyAchieved: '',
      competencyNeedsGrowth: '',
      status: 'draft',
    };
  }

  function updateDraft(student: Student, patch: Partial<DraftRow>) {
    const key = getDraftKey(student.id);
    const current = getRowValue(student);
    setDrafts((prev) => ({
      ...prev,
      [key]: { ...current, ...patch },
    }));
  }

  function handleAutoDescribeAll() {
    if (!currentSubject) return;
    const nextDrafts = { ...drafts };
    for (const student of filteredStudents) {
      const existing = gradeMap.get(student.id);
      if (existing?.status === 'final' && !isAdmin) continue;
      const row = getRowValue(student);
      const safeScore = clampScore(row.score);
      const narrative = generateCompetencyNarrative(
        student.fullName,
        currentSubject.name,
        safeScore,
        kktp,
      );
      nextDrafts[getDraftKey(student.id)] = {
        ...row,
        score: safeScore,
        competencyAchieved: narrative.achieved,
        competencyNeedsGrowth: narrative.needsGrowth,
      };
    }
    setDrafts(nextDrafts);
  }

  const dirtyStudentIds = useMemo(() => {
    return filteredStudents
      .filter((st) => Boolean(drafts[getDraftKey(st.id)]))
      .map((st) => st.id);
  }, [filteredStudents, drafts, activeClassId, activeSubjectId]);

  async function handleSaveAll(targetStatus?: GradeStatus) {
    if (!currentSubject || !activeClassId) return;
    const studentsToSave = targetStatus
      ? filteredStudents
      : filteredStudents.filter((st) => Boolean(drafts[getDraftKey(st.id)]));

    if (studentsToSave.length === 0) return;

    setSaving(true);
    setSaveError(null);
    setSaveNotice(null);

    try {
      const entries = studentsToSave
        .filter((st) => {
          const existing = gradeMap.get(st.id);
          if (existing?.status === 'final' && !isAdmin) return false;
          return true;
        })
        .map((st) => {
          const existing = gradeMap.get(st.id);
          const row = getRowValue(st);
          const safeScore = clampScore(row.score);
          const fallbackNarrative = generateCompetencyNarrative(
            st.fullName,
            currentSubject.name,
            safeScore,
            kktp,
          );
          return {
            existing,
            studentId: st.id,
            classId: activeClassId,
            subjectId: activeSubjectId,
            academicYear: schoolConfig.academicYear,
            semester: schoolConfig.semester,
            score: safeScore,
            kktp,
            competencyAchieved: row.competencyAchieved || fallbackNarrative.achieved,
            competencyNeedsGrowth: row.competencyNeedsGrowth || fallbackNarrative.needsGrowth,
            teacherUid: teacherProfile.uid,
            teacherName: teacherProfile.fullName,
            status: targetStatus ?? row.status,
          };
        });

      await saveGradesBatch(entries);

      // Clear saved drafts for this view
      setDrafts((prev) => {
        const copy = { ...prev };
        for (const st of studentsToSave) {
          delete copy[getDraftKey(st.id)];
        }
        return copy;
      });
      setSaveNotice(`${entries.length} nilai siswa tersimpan ke server pusat.`);
      setTimeout(() => setSaveNotice(null), 3000);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Gagal menyimpan nilai ke server.');
    } finally {
      setSaving(false);
    }
  }

  if (classes.length === 0 || subjects.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
        <h2 className="text-lg font-bold text-slate-900">Kelas atau Mata Pelajaran Belum Tersedia</h2>
        <p className="text-sm text-slate-600 mt-1">
          Tambahkan data kelas dan mata pelajaran terlebih dahulu melalui menu Data Master.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Input Nilai Akademik · {schoolConfig.semester} {schoolConfig.academicYear}
          </p>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            Daftar Nilai &amp; Capaian Kompetensi
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canEditSubjectOrClass && (
            <>
              <button
                type="button"
                onClick={handleAutoDescribeAll}
                className="inline-flex items-center gap-2 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Wand2 className="w-4 h-4 text-teal-700" />
                Buat Deskripsi Otomatis
              </button>
              <button
                type="button"
                disabled={saving || dirtyStudentIds.length === 0}
                onClick={() => void handleSaveAll()}
                className="inline-flex items-center gap-2 px-4 py-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Save className="w-4 h-4" />
                {saving
                  ? 'Menyimpan...'
                  : `Simpan Perubahan${dirtyStudentIds.length > 0 ? ` (${dirtyStudentIds.length})` : ''}`}
              </button>
            </>
          )}

          {isAdmin && (
            <>
              <button
                type="button"
                disabled={saving || filteredStudents.length === 0}
                onClick={() => void handleSaveAll('final')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Lock className="w-3.5 h-3.5" />
                Kunci Final
              </button>
              <button
                type="button"
                disabled={saving || filteredStudents.length === 0}
                onClick={() => void handleSaveAll('draft')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 border border-slate-200 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Unlock className="w-3.5 h-3.5" />
                Buka Kunci
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
        <div className="md:col-span-3">
          <label className="block text-xs font-medium text-slate-600 mb-1.5">Pilih Kelas</label>
          <select
            value={activeClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.phase})
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-4">
          <label className="block text-xs font-medium text-slate-600 mb-1.5">
            Pilih Mata Pelajaran (KKTP: {kktp})
          </label>
          <select
            value={activeSubjectId}
            onChange={(e) => setSelectedSubjectId(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
          >
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.code})
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-5">
          <label className="block text-xs font-medium text-slate-600 mb-1.5">Cari Siswa</label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Ketik nama atau NISN siswa..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
          </div>
        </div>
      </div>

      {!canEditSubjectOrClass && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
          Mode Lihat Saja: Mata pelajaran atau kelas ini diampu oleh guru lain. Anda tetap dapat
          memantau progres nilainya secara langsung.
        </div>
      )}

      {saveNotice && (
        <div className="p-3.5 rounded-xl bg-teal-50 border border-teal-200 text-sm text-teal-900 flex items-center gap-2">
          <Check className="w-4 h-4 text-teal-700 shrink-0" />
          <span>{saveNotice}</span>
        </div>
      )}

      {saveError && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
          {saveError}
        </div>
      )}

      {/* Spreadsheet Grade Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 w-12">No</th>
                <th className="py-3 px-4 min-w-[200px]">Nama Siswa &amp; NISN</th>
                <th className="py-3 px-3 w-28">Nilai (0–100)</th>
                <th className="py-3 px-3 w-20 text-center">Predikat</th>
                <th className="py-3 px-4 min-w-[260px]">Capaian Kompetensi Tercapai</th>
                <th className="py-3 px-4 min-w-[240px]">Perlu Peningkatan</th>
                <th className="py-3 px-4 w-28">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    Tidak ada siswa pada kelas ini atau sesuai kata kunci pencarian.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((student, index) => {
                  const existing = gradeMap.get(student.id);
                  const row = getRowValue(student);
                  const isLocked = existing?.status === 'final' && !isAdmin;
                  const readOnly = !canEditSubjectOrClass || isLocked;
                  const isDirty = Boolean(drafts[getDraftKey(student.id)]);
                  const pred = computePredicate(clampScore(row.score), kktp);
                  const gradeDocKey = buildGradeDocId(
                    schoolConfig.academicYear,
                    schoolConfig.semester,
                    student.id,
                    activeSubjectId,
                  );

                  return (
                    <tr
                      key={gradeDocKey}
                      className={`align-top ${isDirty ? 'bg-teal-50/30' : 'hover:bg-slate-50/70'}`}
                    >
                      <td className="py-3.5 px-4 font-mono tabular-nums text-slate-500">
                        {index + 1}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">{student.fullName}</div>
                        <div className="text-xs font-mono text-slate-500 mt-0.5 tabular-nums">
                          NIS {student.nis} · NISN {student.nisn}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          disabled={readOnly}
                          value={row.score}
                          onChange={(e) => {
                            const val = clampScore(Number(e.target.value));
                            updateDraft(student, { score: val });
                          }}
                          className="w-20 px-2.5 py-1.5 text-sm font-mono tabular-nums text-right bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700 disabled:bg-slate-100 disabled:text-slate-500"
                        />
                      </td>
                      <td className="py-3.5 px-3 text-center font-mono font-bold text-slate-800">
                        {pred}
                      </td>
                      <td className="py-3 px-4">
                        <textarea
                          rows={2}
                          disabled={readOnly}
                          value={row.competencyAchieved}
                          onChange={(e) =>
                            updateDraft(student, { competencyAchieved: e.target.value })
                          }
                          placeholder="Deskripsi capaian tertinggi siswa..."
                          className="w-full px-2.5 py-1.5 text-xs leading-relaxed bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700 disabled:bg-slate-100 disabled:text-slate-600"
                        />
                      </td>
                      <td className="py-3 px-4">
                        <textarea
                          rows={2}
                          disabled={readOnly}
                          value={row.competencyNeedsGrowth}
                          onChange={(e) =>
                            updateDraft(student, { competencyNeedsGrowth: e.target.value })
                          }
                          placeholder="Kompetensi yang perlu bimbingan..."
                          className="w-full px-2.5 py-1.5 text-xs leading-relaxed bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700 disabled:bg-slate-100 disabled:text-slate-600"
                        />
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        {existing?.status === 'final' ? (
                          <span className="font-semibold text-slate-800">Final</span>
                        ) : isDirty ? (
                          <span className="font-semibold text-amber-700">Belum Disimpan</span>
                        ) : existing ? (
                          <span className="text-teal-700 font-medium">Tersimpan</span>
                        ) : (
                          <span className="text-slate-400">Kosong</span>
                        )}
                        {existing?.teacherName && (
                          <p className="text-[11px] text-slate-400 mt-0.5 truncate max-w-[100px]">
                            {existing.teacherName}
                          </p>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
