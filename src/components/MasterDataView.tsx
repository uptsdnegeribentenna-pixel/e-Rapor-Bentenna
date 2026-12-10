import { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Upload } from 'lucide-react';
import type {
  SchoolClass,
  SchoolConfig,
  Student,
  Subject,
  TeacherProfile,
} from '../types/rapor';
import {
  batchImportStudents,
  upsertSchoolClass,
  upsertStudent,
  upsertSubject,
} from '../lib/raporService';

interface MasterDataViewProps {
  schoolConfig: SchoolConfig;
  teacherProfile: TeacherProfile;
  isAdmin: boolean;
  classes: SchoolClass[];
  subjects: Subject[];
  students: Student[];
  teachers: TeacherProfile[];
}

export function MasterDataView({
  schoolConfig,
  teacherProfile,
  isAdmin,
  classes,
  subjects,
  students,
  teachers,
}: MasterDataViewProps) {
  const [subTab, setSubTab] = useState<'students' | 'classes' | 'subjects'>('students');
  const [search, setSearch] = useState('');
  const [filterClassId, setFilterClassId] = useState('all');

  // Student modal state
  const [editingStudent, setEditingStudent] = useState<Partial<Student> | null>(null);
  const [isNewStudent, setIsNewStudent] = useState(false);

  // Bulk paste import modal
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [bulkClassId, setBulkClassId] = useState(classes[0]?.id ?? '');
  const [bulkText, setBulkText] = useState('');

  // Class modal state
  const [editingClass, setEditingClass] = useState<Partial<SchoolClass> | null>(null);
  const [isNewClass, setIsNewClass] = useState(false);

  // Subject modal state
  const [editingSubject, setEditingSubject] = useState<Partial<Subject> | null>(null);
  const [isNewSubject, setIsNewSubject] = useState(false);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => filterClassId === 'all' || s.classId === filterClassId)
      .filter(
        (s) =>
          !q ||
          s.fullName.toLowerCase().includes(q) ||
          s.nisn.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q),
      )
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'));
  }, [students, filterClassId, search]);

  async function handleSaveStudent(e: React.FormEvent) {
    e.preventDefault();
    if (!editingStudent || !editingStudent.fullName || !editingStudent.classId) return;
    const cls = classes.find((c) => c.id === editingStudent.classId);
    if (!cls) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await upsertStudent(
        {
          id: editingStudent.id || '',
          nis: editingStudent.nis || '-',
          nisn: editingStudent.nisn || '-',
          fullName: editingStudent.fullName,
          gender: editingStudent.gender === 'P' ? 'P' : 'L',
          birthPlace: editingStudent.birthPlace || '-',
          birthDate: editingStudent.birthDate || '-',
          religion: editingStudent.religion || 'Islam',
          parentName: editingStudent.parentName || '-',
          address: editingStudent.address || '-',
          classId: cls.id,
          className: cls.name,
          status: 'active',
        },
        isNewStudent,
        isAdmin,
      );
      setEditingStudent(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan data siswa.');
    } finally {
      setSaving(false);
    }
  }

  async function handleBulkImport(e: React.FormEvent) {
    e.preventDefault();
    const cls = classes.find((c) => c.id === (bulkClassId || classes[0]?.id));
    if (!cls) return;
    const lines = bulkText
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length === 0) return;

    setSaving(true);
    setErrorMsg(null);
    try {
      const parsed = lines.map((line, idx) => {
        const parts = line.split(/[\t,;]+/).map((p) => p.trim());
        // Supports: "Nama" OR "NISN, Nama, L/P" OR "NIS, NISN, Nama, L/P"
        let nis = String(1001 + idx);
        let nisn = '-';
        let fullName = parts[0] || 'Siswa';
        let gender: 'L' | 'P' = 'L';

        if (parts.length >= 4) {
          nis = parts[0] || nis;
          nisn = parts[1] || '-';
          fullName = parts[2] || fullName;
          gender = parts[3]?.toUpperCase().startsWith('P') ? 'P' : 'L';
        } else if (parts.length === 3) {
          nisn = parts[0] || '-';
          fullName = parts[1] || fullName;
          gender = parts[2]?.toUpperCase().startsWith('P') ? 'P' : 'L';
        } else if (parts.length === 2) {
          nisn = parts[0] || '-';
          fullName = parts[1] || fullName;
        }

        return {
          id: '',
          nis,
          nisn,
          fullName,
          gender,
          birthPlace: '-',
          birthDate: '-',
          religion: 'Islam',
          parentName: '-',
          address: '-',
          classId: cls.id,
          className: cls.name,
          status: 'active' as const,
        };
      });

      await batchImportStudents(parsed);
      setBulkText('');
      setShowBulkImport(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengimpor daftar siswa.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveClass(e: React.FormEvent) {
    e.preventDefault();
    if (!editingClass || !editingClass.name) return;
    const teacher = teachers.find((t) => t.uid === editingClass.homeroomTeacherUid);
    setSaving(true);
    setErrorMsg(null);
    try {
      await upsertSchoolClass(
        {
          id: editingClass.id || editingClass.name,
          name: editingClass.name,
          gradeLevel: Number(editingClass.gradeLevel || 1),
          phase: editingClass.phase || 'Fase A',
          homeroomTeacherUid: teacher?.uid || editingClass.homeroomTeacherUid || '',
          homeroomTeacherName: teacher?.fullName || editingClass.homeroomTeacherName || '',
          homeroomTeacherNip: teacher?.nip || editingClass.homeroomTeacherNip || '-',
          academicYear: schoolConfig.academicYear,
          status: 'active',
        },
        isNewClass,
      );
      setEditingClass(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan kelas.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveSubject(e: React.FormEvent) {
    e.preventDefault();
    if (!editingSubject || !editingSubject.name || !editingSubject.code) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await upsertSubject(
        {
          id: editingSubject.id || editingSubject.code,
          code: editingSubject.code,
          name: editingSubject.name,
          category: editingSubject.category === 'muatan_lokal' ? 'muatan_lokal' : 'wajib',
          sortOrder: Number(editingSubject.sortOrder ?? subjects.length + 1),
          kktp: Number(editingSubject.kktp ?? 75),
          status: 'active',
        },
        isNewSubject,
      );
      setEditingSubject(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan mata pelajaran.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Data Master Sekolah · {schoolConfig.schoolName}
          </p>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            Kelola Siswa, Kelas &amp; Mata Pelajaran
          </h1>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setSubTab('students')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              subTab === 'students' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Data Siswa ({students.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('classes')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              subTab === 'classes' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Kelas ({classes.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('subjects')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              subTab === 'subjects' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Mata Pelajaran ({subjects.length})
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
          {errorMsg}
        </div>
      )}

      {/* TAB 1: STUDENTS */}
      {subTab === 'students' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row gap-3 md:items-center justify-between">
            <div className="flex flex-col sm:flex-row gap-3 flex-1">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama atau NISN..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
              </div>
              <select
                value={filterClassId}
                onChange={(e) => setFilterClassId(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">Semua Kelas</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {(isAdmin || teacherProfile.assignedClassIds.length > 0) && classes.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setBulkClassId(
                      teacherProfile.assignedClassIds[0] || classes[0]?.id || '',
                    );
                    setShowBulkImport(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-sm font-medium rounded-lg whitespace-nowrap shrink-0"
                >
                  <Upload className="w-4 h-4" />
                  Impor dari Excel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsNewStudent(true);
                    setEditingStudent({
                      classId: teacherProfile.assignedClassIds[0] || classes[0]?.id || '',
                      gender: 'L',
                      religion: 'Islam',
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  Tambah Siswa
                </button>
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">NIS / NISN</th>
                    <th className="py-3 px-4">Nama Lengkap</th>
                    <th className="py-3 px-4">L/P</th>
                    <th className="py-3 px-4">Kelas</th>
                    <th className="py-3 px-4">Orang Tua / Wali</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        Belum ada data siswa yang cocok.
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((st) => {
                      const canEdit =
                        isAdmin || teacherProfile.assignedClassIds.includes(st.classId);
                      return (
                        <tr key={st.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-600">
                            {st.nis} / {st.nisn}
                          </td>
                          <td className="py-3 px-4 font-semibold text-slate-900">{st.fullName}</td>
                          <td className="py-3 px-4 text-slate-700">{st.gender}</td>
                          <td className="py-3 px-4 text-slate-700">{st.className}</td>
                          <td className="py-3 px-4 text-slate-600">{st.parentName}</td>
                          <td className="py-3 px-4 text-right">
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => {
                                  setIsNewStudent(false);
                                  setEditingStudent(st);
                                }}
                                className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                Ubah
                              </button>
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
      )}

      {/* TAB 2: CLASSES */}
      {subTab === 'classes' && (
        <div className="space-y-4">
          {isAdmin && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setIsNewClass(true);
                  setEditingClass({ gradeLevel: 1, phase: 'Fase A', name: '' });
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg"
              >
                <Plus className="w-4 h-4" />
                Tambah Kelas
              </button>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-5">Nama Kelas</th>
                  <th className="py-3 px-4">Tingkat / Fase</th>
                  <th className="py-3 px-4">Wali Kelas</th>
                  <th className="py-3 px-4">NIP Wali Kelas</th>
                  <th className="py-3 px-5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {classes.map((cls) => (
                  <tr key={cls.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-5 font-semibold text-slate-900">{cls.name}</td>
                    <td className="py-3.5 px-4 text-slate-600">
                      Tingkat {cls.gradeLevel} · {cls.phase}
                    </td>
                    <td className="py-3.5 px-4 text-slate-800">
                      {cls.homeroomTeacherName || '-'}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs tabular-nums text-slate-600">
                      {cls.homeroomTeacherNip || '-'}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsNewClass(false);
                            setEditingClass(cls);
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Ubah
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: SUBJECTS */}
      {subTab === 'subjects' && (
        <div className="space-y-4">
          {isAdmin && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setIsNewSubject(true);
                  setEditingSubject({
                    code: '',
                    name: '',
                    category: 'wajib',
                    sortOrder: subjects.length + 1,
                    kktp: 75,
                  });
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg"
              >
                <Plus className="w-4 h-4" />
                Tambah Mata Pelajaran
              </button>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 w-16">Urutan</th>
                  <th className="py-3 px-4 w-24">Kode</th>
                  <th className="py-3 px-4">Nama Mata Pelajaran</th>
                  <th className="py-3 px-4">Kelompok</th>
                  <th className="py-3 px-4 text-right">KKTP</th>
                  <th className="py-3 px-5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {[...subjects]
                  .sort((a, b) => a.sortOrder - b.sortOrder)
                  .map((subj) => (
                    <tr key={subj.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-500">
                        {subj.sortOrder}
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-slate-800">
                        {subj.code}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900">{subj.name}</td>
                      <td className="py-3 px-4 text-slate-600">
                        {subj.category === 'muatan_lokal' ? 'Muatan Lokal' : 'Mata Pelajaran Wajib'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                        {subj.kktp}
                      </td>
                      <td className="py-3 px-5 text-right">
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsNewSubject(false);
                              setEditingSubject(subj);
                            }}
                            className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Ubah
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: Student Form */}
      {editingStudent && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-bold text-slate-900">
              {isNewStudent ? 'Tambah Siswa Baru' : 'Ubah Data Siswa'}
            </h2>
            <form onSubmit={handleSaveStudent} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">NIS</label>
                  <input
                    type="text"
                    required
                    value={editingStudent.nis || ''}
                    onChange={(e) => setEditingStudent({ ...editingStudent, nis: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">NISN</label>
                  <input
                    type="text"
                    required
                    value={editingStudent.nisn || ''}
                    onChange={(e) => setEditingStudent({ ...editingStudent, nisn: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Nama Lengkap Siswa
                </label>
                <input
                  type="text"
                  required
                  value={editingStudent.fullName || ''}
                  onChange={(e) =>
                    setEditingStudent({ ...editingStudent, fullName: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Kelas</label>
                  <select
                    required
                    disabled={!isNewStudent && !isAdmin}
                    value={editingStudent.classId || ''}
                    onChange={(e) =>
                      setEditingStudent({ ...editingStudent, classId: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Jenis Kelamin
                  </label>
                  <select
                    value={editingStudent.gender || 'L'}
                    onChange={(e) =>
                      setEditingStudent({
                        ...editingStudent,
                        gender: e.target.value === 'P' ? 'P' : 'L',
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="L">Laki-laki (L)</option>
                    <option value="P">Perempuan (P)</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Tempat Lahir
                  </label>
                  <input
                    type="text"
                    value={editingStudent.birthPlace || ''}
                    onChange={(e) =>
                      setEditingStudent({ ...editingStudent, birthPlace: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Tanggal Lahir
                  </label>
                  <input
                    type="text"
                    placeholder="14 Mei 2016"
                    value={editingStudent.birthDate || ''}
                    onChange={(e) =>
                      setEditingStudent({ ...editingStudent, birthDate: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Nama Orang Tua / Wali
                </label>
                <input
                  type="text"
                  value={editingStudent.parentName || ''}
                  onChange={(e) =>
                    setEditingStudent({ ...editingStudent, parentName: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setEditingStudent(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Siswa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Bulk Excel Paste Import */}
      {showBulkImport && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Impor Cepat dari Excel / CSV</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Salin baris dari Excel dengan format <code>NISN, Nama Lengkap, L/P</code> atau{' '}
              <code>NIS, NISN, Nama Lengkap, L/P</code> (satu siswa per baris, maks. 50 siswa).
            </p>
            <form onSubmit={handleBulkImport} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Kelas Tujuan</label>
                <select
                  value={bulkClassId}
                  onChange={(e) => setBulkClassId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={7}
                required
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={'0154238801, Ahmad Fauzan, L\n0154238802, Aulia Putri, P'}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowBulkImport(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
                >
                  {saving ? 'Mengimpor...' : 'Impor Siswa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Class Form */}
      {editingClass && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">
              {isNewClass ? 'Tambah Kelas Baru' : 'Ubah Data Kelas'}
            </h2>
            <form onSubmit={handleSaveClass} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Nama Kelas</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Kelas IV-A"
                  value={editingClass.name || ''}
                  onChange={(e) => setEditingClass({ ...editingClass, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Tingkat</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={editingClass.gradeLevel ?? 1}
                    onChange={(e) =>
                      setEditingClass({ ...editingClass, gradeLevel: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Fase</label>
                  <select
                    value={editingClass.phase || 'Fase A'}
                    onChange={(e) => setEditingClass({ ...editingClass, phase: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Fase A">Fase A (Kelas 1–2)</option>
                    <option value="Fase B">Fase B (Kelas 3–4)</option>
                    <option value="Fase C">Fase C (Kelas 5–6)</option>
                    <option value="Fase D">Fase D (SMP)</option>
                    <option value="Fase E">Fase E (SMA X)</option>
                    <option value="Fase F">Fase F (SMA XI–XII)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Wali Kelas (Pilih dari Guru Terdaftar)
                </label>
                <select
                  value={editingClass.homeroomTeacherUid || ''}
                  onChange={(e) =>
                    setEditingClass({ ...editingClass, homeroomTeacherUid: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">-- Belum Ditetapkan --</option>
                  {teachers.map((t) => (
                    <option key={t.uid} value={t.uid}>
                      {t.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setEditingClass(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Kelas'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Subject Form */}
      {editingSubject && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">
              {isNewSubject ? 'Tambah Mata Pelajaran' : 'Ubah Mata Pelajaran'}
            </h2>
            <form onSubmit={handleSaveSubject} className="space-y-3.5">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Kode</label>
                  <input
                    type="text"
                    required
                    placeholder="MTK"
                    value={editingSubject.code || ''}
                    onChange={(e) =>
                      setEditingSubject({ ...editingSubject, code: e.target.value.toUpperCase() })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Nama Mata Pelajaran
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Matematika"
                    value={editingSubject.name || ''}
                    onChange={(e) => setEditingSubject({ ...editingSubject, name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Urutan</label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={editingSubject.sortOrder ?? 1}
                    onChange={(e) =>
                      setEditingSubject({ ...editingSubject, sortOrder: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">KKTP</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={editingSubject.kktp ?? 75}
                    onChange={(e) =>
                      setEditingSubject({ ...editingSubject, kktp: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Kelompok</label>
                  <select
                    value={editingSubject.category || 'wajib'}
                    onChange={(e) =>
                      setEditingSubject({
                        ...editingSubject,
                        category:
                          e.target.value === 'muatan_lokal' ? 'muatan_lokal' : 'wajib',
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="wajib">Wajib</option>
                    <option value="muatan_lokal">Mulok</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setEditingSubject(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Mapel'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
