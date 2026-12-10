import { useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import type {
  ReportSummary,
  SchoolClass,
  SchoolConfig,
  Student,
  StudentGrade,
  Subject,
} from '../types/rapor';
import { SchoolEmblem } from './SchoolEmblem';

interface ReportPrintViewProps {
  schoolConfig: SchoolConfig;
  classes: SchoolClass[];
  subjects: Subject[];
  students: Student[];
  grades: StudentGrade[];
  summaries: ReportSummary[];
}

export function ReportPrintView({
  schoolConfig,
  classes,
  subjects,
  students,
  grades,
  summaries,
}: ReportPrintViewProps) {
  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id ?? '');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [printAllInClass, setPrintAllInClass] = useState(false);

  const activeClassId = classes.some((c) => c.id === selectedClassId)
    ? selectedClassId
    : (classes[0]?.id ?? '');

  const currentClass = classes.find((c) => c.id === activeClassId);

  const classStudents = useMemo(
    () =>
      students
        .filter((s) => s.classId === activeClassId)
        .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id')),
    [students, activeClassId],
  );

  const activeStudent =
    classStudents.find((s) => s.id === selectedStudentId) ?? classStudents[0] ?? null;

  const studentsToRender = printAllInClass
    ? classStudents
    : activeStudent
      ? [activeStudent]
      : [];

  const sortedSubjects = useMemo(
    () => [...subjects].sort((a, b) => a.sortOrder - b.sortOrder),
    [subjects],
  );

  if (classes.length === 0 || classStudents.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
        <h2 className="text-lg font-bold text-slate-900">Belum Ada Data Siswa untuk Dicetak</h2>
        <p className="text-sm text-slate-600 mt-1">
          Tambahkan kelas dan siswa terlebih dahulu untuk melihat pratinjau rapor A4.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Print Controls (hidden when printing) */}
      <div className="no-print flex flex-col lg:flex-row lg:items-end justify-between gap-4 bg-white border border-slate-200 rounded-xl p-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Kelas</label>
            <select
              value={activeClassId}
              onChange={(e) => {
                setSelectedClassId(e.target.value);
                setSelectedStudentId('');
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

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Siswa</label>
            <select
              disabled={printAllInClass}
              value={activeStudent?.id ?? ''}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700 disabled:bg-slate-100"
            >
              {classStudents.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Mode Cetak</label>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setPrintAllInClass(false)}
                className={`flex-1 py-1.5 px-2.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  !printAllInClass ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                1 Siswa
              </button>
              <button
                type="button"
                onClick={() => setPrintAllInClass(true)}
                className={`flex-1 py-1.5 px-2.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  printAllInClass ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Semua ({classStudents.length})
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Printer className="w-4 h-4" />
          Cetak / Simpan PDF
        </button>
      </div>

      {/* Printable A4 Sheets */}
      <div className="space-y-8">
        {studentsToRender.map((student, sheetIdx) => {
          const studentGrades = grades.filter((g) => g.studentId === student.id);
          const summary = summaries.find((sum) => sum.studentId === student.id);
          const isLast = sheetIdx === studentsToRender.length - 1;

          return (
            <article
              key={student.id}
              className={`print-only-container bg-white border border-slate-200 rounded-xl p-8 sm:p-10 max-w-[210mm] mx-auto text-slate-900 ${
                !isLast ? 'print-page-break' : ''
              }`}
            >
              {/* Kop Surat Sekolah */}
              <div className="flex items-center gap-4 pb-4 border-b-2 border-slate-900">
                <SchoolEmblem className="w-14 h-14 text-slate-900 shrink-0" />
                <div className="flex-1 text-center">
                  <p className="text-xs font-semibold tracking-wide text-slate-700">
                    {schoolConfig.district}
                  </p>
                  <h2 className="text-xl font-extrabold text-slate-950 tracking-tight">
                    {schoolConfig.schoolName}
                  </h2>
                  <p className="text-xs text-slate-700 mt-0.5">
                    {schoolConfig.address} · NPSN: {schoolConfig.npsn}
                  </p>
                </div>
                <div className="w-14 shrink-0 hidden sm:block" />
              </div>

              <div className="text-center my-5">
                <h3 className="text-base font-bold tracking-wide text-slate-950">
                  LAPORAN HASIL BELAJAR (RAPOR)
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">{schoolConfig.curriculumMode}</p>
              </div>

              {/* Identitas Siswa */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1.5 text-xs mb-6 pb-4 border-b border-slate-300">
                <div className="grid grid-cols-3 gap-2">
                  <span className="text-slate-600">Nama Peserta Didik</span>
                  <span className="col-span-2 font-bold">: {student.fullName}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <span className="text-slate-600">Kelas / Fase</span>
                  <span className="col-span-2 font-semibold">
                    : {student.className} / {currentClass?.phase ?? '-'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <span className="text-slate-600">NIS / NISN</span>
                  <span className="col-span-2 font-mono tabular-nums">
                    : {student.nis} / {student.nisn}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <span className="text-slate-600">Semester</span>
                  <span className="col-span-2">: {schoolConfig.semester}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <span className="text-slate-600">Nama Sekolah</span>
                  <span className="col-span-2">: {schoolConfig.schoolName}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <span className="text-slate-600">Tahun Pelajaran</span>
                  <span className="col-span-2 font-mono tabular-nums">
                    : {schoolConfig.academicYear}
                  </span>
                </div>
              </div>

              {/* A. Nilai Mata Pelajaran */}
              <div className="mb-6">
                <h4 className="text-xs font-bold text-slate-900 mb-2">
                  A. Nilai dan Capaian Kompetensi Intrakurikuler
                </h4>
                <table className="w-full border-collapse border border-slate-400 text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-900">
                      <th className="border border-slate-400 py-2 px-2 w-8 text-center">No</th>
                      <th className="border border-slate-400 py-2 px-2.5 w-48 text-left">
                        Mata Pelajaran
                      </th>
                      <th className="border border-slate-400 py-2 px-2 w-16 text-center">
                        Nilai Akhir
                      </th>
                      <th className="border border-slate-400 py-2 px-2.5 text-left">
                        Capaian Kompetensi
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedSubjects.map((subj, idx) => {
                      const g = studentGrades.find((item) => item.subjectId === subj.id);
                      return (
                        <tr key={subj.id} className="align-top">
                          <td className="border border-slate-400 py-2 px-2 text-center font-mono tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="border border-slate-400 py-2 px-2.5 font-medium">
                            {subj.name}
                          </td>
                          <td className="border border-slate-400 py-2 px-2 text-center font-mono font-bold tabular-nums">
                            {g ? g.score : '-'}
                          </td>
                          <td className="border border-slate-400 py-2 px-2.5 leading-relaxed">
                            {g ? (
                              <div className="space-y-1">
                                <p>{g.competencyAchieved}</p>
                                {g.competencyNeedsGrowth && (
                                  <p className="text-slate-700">{g.competencyNeedsGrowth}</p>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400 italic">Nilai belum diinput</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* B. Ekstrakurikuler */}
              <div className="mb-6">
                <h4 className="text-xs font-bold text-slate-900 mb-2">B. Kegiatan Ekstrakurikuler</h4>
                <table className="w-full border-collapse border border-slate-400 text-xs">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-400 py-1.5 px-2 w-8 text-center">No</th>
                      <th className="border border-slate-400 py-1.5 px-2.5 w-48 text-left">
                        Kegiatan Ekstrakurikuler
                      </th>
                      <th className="border border-slate-400 py-1.5 px-2 w-24 text-center">
                        Predikat
                      </th>
                      <th className="border border-slate-400 py-1.5 px-2.5 text-left">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary && summary.extracurriculars.length > 0 ? (
                      summary.extracurriculars.map((ext, i) => (
                        <tr key={i}>
                          <td className="border border-slate-400 py-1.5 px-2 text-center font-mono tabular-nums">
                            {i + 1}
                          </td>
                          <td className="border border-slate-400 py-1.5 px-2.5">{ext.name}</td>
                          <td className="border border-slate-400 py-1.5 px-2 text-center">
                            {ext.predicate}
                          </td>
                          <td className="border border-slate-400 py-1.5 px-2.5">
                            {ext.description}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td className="border border-slate-400 py-1.5 px-2 text-center">-</td>
                        <td className="border border-slate-400 py-1.5 px-2.5">-</td>
                        <td className="border border-slate-400 py-1.5 px-2 text-center">-</td>
                        <td className="border border-slate-400 py-1.5 px-2.5">-</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* C. Ketidakhadiran & Catatan */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 mb-8">
                <div className="sm:col-span-5">
                  <h4 className="text-xs font-bold text-slate-900 mb-2">C. Ketidakhadiran</h4>
                  <table className="w-full border-collapse border border-slate-400 text-xs">
                    <tbody>
                      <tr>
                        <td className="border border-slate-400 py-1.5 px-2.5">Sakit</td>
                        <td className="border border-slate-400 py-1.5 px-2.5 text-right font-mono tabular-nums">
                          {summary?.sickDays ?? 0} hari
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-400 py-1.5 px-2.5">Izin</td>
                        <td className="border border-slate-400 py-1.5 px-2.5 text-right font-mono tabular-nums">
                          {summary?.permitDays ?? 0} hari
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-400 py-1.5 px-2.5">Tanpa Keterangan</td>
                        <td className="border border-slate-400 py-1.5 px-2.5 text-right font-mono tabular-nums">
                          {summary?.absentDays ?? 0} hari
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="sm:col-span-7">
                  <h4 className="text-xs font-bold text-slate-900 mb-2">D. Catatan Wali Kelas</h4>
                  <div className="border border-slate-400 p-3 text-xs leading-relaxed min-h-[82px]">
                    <p>{summary?.homeroomNote || '-'}</p>
                    {summary?.characterNote && (
                      <p className="mt-1.5 text-slate-700">{summary.characterNote}</p>
                    )}
                    {summary?.decision && summary.decision !== '-' && (
                      <p className="mt-2 font-bold">Keputusan: {summary.decision}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Tanda Tangan */}
              <div className="grid grid-cols-3 gap-6 text-xs pt-2">
                <div className="text-center">
                  <p className="mb-14">Mengetahui,</p>
                  <p>Orang Tua / Wali</p>
                  <p className="mt-14 font-semibold border-t border-slate-400 pt-1 inline-block min-w-[140px]">
                    {student.parentName || '.........................'}
                  </p>
                </div>

                <div className="text-center">
                  <p className="mb-14">&nbsp;</p>
                  <p>Wali Kelas {student.className}</p>
                  <p className="mt-14 font-bold underline">
                    {currentClass?.homeroomTeacherName || '.........................'}
                  </p>
                  <p className="font-mono text-[11px] tabular-nums">
                    NIP. {currentClass?.homeroomTeacherNip || '-'}
                  </p>
                </div>

                <div className="text-center">
                  <p>
                    {schoolConfig.reportCity}, {schoolConfig.reportDate}
                  </p>
                  <p className="mt-1 mb-12">Kepala {schoolConfig.schoolName}</p>
                  <p className="mt-12 font-bold underline">{schoolConfig.principalName}</p>
                  <p className="font-mono text-[11px] tabular-nums">
                    NIP. {schoolConfig.principalNip || '-'}
                  </p>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
