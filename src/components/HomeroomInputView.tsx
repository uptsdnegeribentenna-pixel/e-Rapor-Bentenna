import { useMemo, useState } from 'react';
import { Check, Plus, Save, Trash2 } from 'lucide-react';
import type {
  ExtracurricularEntry,
  ReportSummary,
  SchoolClass,
  SchoolConfig,
  Student,
  TeacherProfile,
} from '../types/rapor';
import { saveReportSummary } from '../lib/raporService';

interface HomeroomInputViewProps {
  schoolConfig: SchoolConfig;
  teacherProfile: TeacherProfile;
  isAdmin: boolean;
  classes: SchoolClass[];
  students: Student[];
  summaries: ReportSummary[];
}

export function HomeroomInputView({
  schoolConfig,
  teacherProfile,
  isAdmin,
  classes,
  students,
  summaries,
}: HomeroomInputViewProps) {
  const defaultClassId =
    teacherProfile.assignedClassIds[0] &&
    classes.some((c) => c.id === teacherProfile.assignedClassIds[0])
      ? teacherProfile.assignedClassIds[0]
      : (classes[0]?.id ?? '');

  const [selectedClassId, setSelectedClassId] = useState(defaultClassId);
  const activeClassId = classes.some((c) => c.id === selectedClassId)
    ? selectedClassId
    : (classes[0]?.id ?? '');

  const classStudents = useMemo(
    () =>
      students
        .filter((s) => s.classId === activeClassId)
        .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id')),
    [students, activeClassId],
  );

  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const activeStudent =
    classStudents.find((s) => s.id === selectedStudentId) ?? classStudents[0] ?? null;

  const existingSummary = useMemo(
    () => (activeStudent ? summaries.find((s) => s.studentId === activeStudent.id) : undefined),
    [summaries, activeStudent],
  );

  const [sickDays, setSickDays] = useState<number | null>(null);
  const [permitDays, setPermitDays] = useState<number | null>(null);
  const [absentDays, setAbsentDays] = useState<number | null>(null);
  const [heightCm, setHeightCm] = useState<number | null>(null);
  const [weightKg, setWeightKg] = useState<number | null>(null);
  const [homeroomNote, setHomeroomNote] = useState<string | null>(null);
  const [characterNote, setCharacterNote] = useState<string | null>(null);
  const [decision, setDecision] = useState<string | null>(null);
  const [extras, setExtras] = useState<ExtracurricularEntry[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  function resetDraft() {
    setSickDays(null);
    setPermitDays(null);
    setAbsentDays(null);
    setHeightCm(null);
    setWeightKg(null);
    setHomeroomNote(null);
    setCharacterNote(null);
    setDecision(null);
    setExtras(null);
    setSavedMsg(null);
    setErrorMsg(null);
  }

  const canEditClass = isAdmin || teacherProfile.assignedClassIds.includes(activeClassId);
  const isLocked = existingSummary?.status === 'final' && !isAdmin;
  const readOnly = !canEditClass || isLocked;

  const valSick = sickDays ?? existingSummary?.sickDays ?? 0;
  const valPermit = permitDays ?? existingSummary?.permitDays ?? 0;
  const valAbsent = absentDays ?? existingSummary?.absentDays ?? 0;
  const valHeight = heightCm ?? existingSummary?.heightCm ?? 0;
  const valWeight = weightKg ?? existingSummary?.weightKg ?? 0;
  const valHomeroomNote = homeroomNote ?? existingSummary?.homeroomNote ?? '';
  const valCharacterNote = characterNote ?? existingSummary?.characterNote ?? '';
  const valDecision = decision ?? existingSummary?.decision ?? '-';
  const valExtras = extras ?? existingSummary?.extracurriculars ?? [];

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!activeStudent) return;
    setSaving(true);
    setErrorMsg(null);
    setSavedMsg(null);
    try {
      await saveReportSummary({
        existing: existingSummary,
        studentId: activeStudent.id,
        classId: activeStudent.classId,
        academicYear: schoolConfig.academicYear,
        semester: schoolConfig.semester,
        sickDays: valSick,
        permitDays: valPermit,
        absentDays: valAbsent,
        homeroomNote: valHomeroomNote,
        characterNote: valCharacterNote,
        decision: valDecision,
        heightCm: valHeight,
        weightKg: valWeight,
        extracurriculars: valExtras,
        status: existingSummary?.status ?? 'draft',
        updatedByUid: teacherProfile.uid,
      });
      resetDraft();
      setSavedMsg(`Data wali kelas untuk ${activeStudent.fullName} tersimpan.`);
      setTimeout(() => setSavedMsg(null), 3000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan catatan wali kelas.');
    } finally {
      setSaving(false);
    }
  }

  if (classes.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
        <h2 className="text-lg font-bold text-slate-900">Belum Ada Data Kelas</h2>
        <p className="text-sm text-slate-600 mt-1">
          Tambahkan kelas dan siswa terlebih dahulu pada menu Data Master.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Catatan Wali Kelas · {schoolConfig.semester} {schoolConfig.academicYear}
          </p>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            Absensi, Ekstrakurikuler &amp; Catatan Perkembangan
          </h1>
        </div>
        <div className="w-full sm:w-64">
          <select
            value={activeClassId}
            onChange={(e) => {
              setSelectedClassId(e.target.value);
              setSelectedStudentId('');
              resetDraft();
            }}
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.phase})
              </option>
            ))}
          </select>
        </div>
      </div>

      {!canEditClass && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
          Mode Lihat Saja: Anda hanya dapat mengubah absensi dan catatan untuk kelas yang Anda ampu
          sebagai Wali Kelas.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Student Sidebar List */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
            <h2 className="text-sm font-bold text-slate-900">
              Daftar Siswa ({classStudents.length})
            </h2>
          </div>
          <div className="divide-y divide-slate-200 max-h-[560px] overflow-y-auto">
            {classStudents.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">Belum ada siswa di kelas ini.</p>
            ) : (
              classStudents.map((st, idx) => {
                const hasSummary = summaries.some((sum) => sum.studentId === st.id);
                const isSelected = activeStudent?.id === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setSelectedStudentId(st.id);
                      resetDraft();
                    }}
                    className={`w-full text-left px-4 py-3 transition-colors flex items-center justify-between gap-2 ${
                      isSelected ? 'bg-teal-50 text-teal-950' : 'hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">
                        {idx + 1}. {st.fullName}
                      </p>
                      <p className="text-xs font-mono text-slate-500 tabular-nums">
                        NIS {st.nis}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-medium shrink-0 ${
                        hasSummary ? 'text-teal-700' : 'text-slate-400'
                      }`}
                    >
                      {hasSummary ? 'Terisi' : 'Kosong'}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Detail Form */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6">
          {!activeStudent ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              Pilih siswa di sebelah kiri untuk mengisi absensi dan catatan rapor.
            </p>
          ) : (
            <form onSubmit={handleSave} className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{activeStudent.fullName}</h2>
                  <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                    NIS {activeStudent.nis} · NISN {activeStudent.nisn} · {activeStudent.className}
                  </p>
                </div>
                {!readOnly && (
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Save className="w-4 h-4" />
                    {saving ? 'Menyimpan...' : 'Simpan Data Wali Kelas'}
                  </button>
                )}
              </div>

              {savedMsg && (
                <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-sm text-teal-900 flex items-center gap-2">
                  <Check className="w-4 h-4 text-teal-700 shrink-0" />
                  <span>{savedMsg}</span>
                </div>
              )}

              {errorMsg && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800">
                  {errorMsg}
                </div>
              )}

              {/* Attendance & Physical */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Sakit (Hari)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    disabled={readOnly}
                    value={valSick}
                    onChange={(e) => setSickDays(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700 disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Izin (Hari)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    disabled={readOnly}
                    value={valPermit}
                    onChange={(e) => setPermitDays(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700 disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Tanpa Ket. (Hari)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    disabled={readOnly}
                    value={valAbsent}
                    onChange={(e) => setAbsentDays(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700 disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Tinggi (cm)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={250}
                    disabled={readOnly}
                    value={valHeight}
                    onChange={(e) => setHeightCm(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700 disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Berat (kg)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={200}
                    disabled={readOnly}
                    value={valWeight}
                    onChange={(e) => setWeightKg(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700 disabled:bg-slate-100"
                  />
                </div>
              </div>

              {/* Extracurriculars */}
              <div className="space-y-3 pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    Kegiatan Ekstrakurikuler (maks. 5)
                  </h3>
                  {!readOnly && valExtras.length < 5 && (
                    <button
                      type="button"
                      onClick={() =>
                        setExtras([
                          ...valExtras,
                          { name: 'Pramuka', predicate: 'Baik', description: '' },
                        ])
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tambah Ekstrakurikuler
                    </button>
                  )}
                </div>

                {valExtras.length === 0 ? (
                  <p className="text-xs text-slate-500">Belum ada kegiatan ekstrakurikuler ditambahkan.</p>
                ) : (
                  <div className="space-y-2.5">
                    {valExtras.map((extra, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center bg-slate-50 p-3 rounded-lg border border-slate-200"
                      >
                        <input
                          type="text"
                          disabled={readOnly}
                          value={extra.name}
                          onChange={(e) => {
                            const next = [...valExtras];
                            next[idx] = { ...extra, name: e.target.value };
                            setExtras(next);
                          }}
                          placeholder="Nama kegiatan"
                          className="sm:col-span-4 px-2.5 py-1.5 text-sm bg-white border border-slate-300 rounded-md"
                        />
                        <select
                          disabled={readOnly}
                          value={extra.predicate}
                          onChange={(e) => {
                            const next = [...valExtras];
                            next[idx] = { ...extra, predicate: e.target.value };
                            setExtras(next);
                          }}
                          className="sm:col-span-3 px-2.5 py-1.5 text-sm bg-white border border-slate-300 rounded-md"
                        >
                          <option value="Sangat Baik">Sangat Baik</option>
                          <option value="Baik">Baik</option>
                          <option value="Cukup">Cukup</option>
                        </select>
                        <input
                          type="text"
                          disabled={readOnly}
                          value={extra.description}
                          onChange={(e) => {
                            const next = [...valExtras];
                            next[idx] = { ...extra, description: e.target.value };
                            setExtras(next);
                          }}
                          placeholder="Keterangan singkat..."
                          className="sm:col-span-4 px-2.5 py-1.5 text-sm bg-white border border-slate-300 rounded-md"
                        />
                        {!readOnly && (
                          <button
                            type="button"
                            onClick={() => setExtras(valExtras.filter((_, i) => i !== idx))}
                            aria-label="Hapus ekstrakurikuler"
                            className="sm:col-span-1 text-slate-400 hover:text-rose-600 flex justify-center"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Character & Homeroom Notes */}
              <div className="space-y-4 pt-2 border-t border-slate-200">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Catatan Perkembangan Sikap / Profil Pelajar Pancasila
                  </label>
                  <textarea
                    rows={2}
                    disabled={readOnly}
                    value={valCharacterNote}
                    onChange={(e) => setCharacterNote(e.target.value)}
                    placeholder="Contoh: Menunjukkan kemandirian, gotong royong, dan akhlak mulia..."
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700 disabled:bg-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Catatan Wali Kelas
                  </label>
                  <textarea
                    rows={3}
                    disabled={readOnly}
                    value={valHomeroomNote}
                    onChange={(e) => setHomeroomNote(e.target.value)}
                    placeholder="Pesan motivasi dan evaluasi untuk siswa dan orang tua..."
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700 disabled:bg-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Keputusan Kenaikan Kelas / Kelulusan (Khusus Semester Genap)
                  </label>
                  <input
                    type="text"
                    disabled={readOnly}
                    value={valDecision}
                    onChange={(e) => setDecision(e.target.value)}
                    placeholder="Contoh: Naik ke Kelas V / - (untuk Semester Ganjil)"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700 disabled:bg-slate-100"
                  />
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
