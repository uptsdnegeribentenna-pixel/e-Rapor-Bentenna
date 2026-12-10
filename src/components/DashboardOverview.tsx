import { useState } from 'react';
import {
  Check,
  Copy,
  Database,
  ExternalLink,
  Share2,
} from 'lucide-react';
import type {
  ReportSummary,
  SchoolClass,
  SchoolConfig,
  Student,
  StudentGrade,
  Subject,
  TeacherProfile,
} from '../types/rapor';
import { seedDemoSchoolData } from '../lib/raporService';

interface DashboardOverviewProps {
  schoolConfig: SchoolConfig;
  teacherProfile: TeacherProfile;
  isAdmin: boolean;
  classes: SchoolClass[];
  subjects: Subject[];
  students: Student[];
  grades: StudentGrade[];
  summaries: ReportSummary[];
  onNavigate: (tab: 'grades' | 'homeroom' | 'print' | 'master' | 'teachers') => void;
}

export function DashboardOverview({
  schoolConfig,
  teacherProfile,
  isAdmin,
  classes,
  subjects,
  students,
  grades,
  summaries,
  onNavigate,
}: DashboardOverviewProps) {
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedWa, setCopiedWa] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [seedError, setSeedError] = useState<string | null>(null);

  const serverUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const totalExpectedGrades = students.length * subjects.length;
  const filledGradesCount = grades.length;
  const completionPct =
    totalExpectedGrades > 0 ? Math.round((filledGradesCount / totalExpectedGrades) * 100) : 0;

  async function handleCopyUrl() {
    try {
      await navigator.clipboard.writeText(serverUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Fallback ignored
    }
  }

  async function handleCopyWhatsApp() {
    const msg = `Yth. Bapak/Ibu Guru ${schoolConfig.schoolName},\n\nSilakan buka tautan berikut dari browser laptop atau HP untuk mengisi nilai rapor ${schoolConfig.semester} Tahun Pelajaran ${schoolConfig.academicYear} (tanpa instalasi aplikasi):\n${serverUrl}\n\nMasuk menggunakan akun Google/Gmail masing-masing yang telah didaftarkan.`;
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedWa(true);
      setTimeout(() => setCopiedWa(false), 2500);
    } catch {
      // Fallback ignored
    }
  }

  async function handleSeedDemo() {
    setSeeding(true);
    setSeedError(null);
    try {
      await seedDemoSchoolData(teacherProfile.uid, teacherProfile.fullName, schoolConfig);
    } catch (err) {
      setSeedError(err instanceof Error ? err.message : 'Gagal memuat data contoh.');
    } finally {
      setSeeding(false);
    }
  }

  const roleDisplay = isAdmin
    ? 'Operator / Admin Sekolah'
    : teacherProfile.role === 'wali_kelas'
      ? 'Wali Kelas'
      : 'Guru Mata Pelajaran';

  return (
    <div className="space-y-8">
      {/* Header Summary */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {schoolConfig.schoolName} · Semester {schoolConfig.semester} · {schoolConfig.academicYear}
          </p>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            Selamat Datang, {teacherProfile.fullName}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Peran aktif: {roleDisplay} · Terhubung langsung ke server pusat online
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('grades')}
            className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Mulai Input Nilai
          </button>
          <button
            type="button"
            onClick={() => onNavigate('print')}
            className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Pratinjau Cetak Rapor
          </button>
        </div>
      </div>

      {/* 4-column KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Siswa Aktif</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums font-mono mt-1.5">
            {students.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">{classes.length} rombongan belajar</p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Mata Pelajaran</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums font-mono mt-1.5">
            {subjects.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">{schoolConfig.curriculumMode}</p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Nilai Terinput</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums font-mono mt-1.5">
            {filledGradesCount}
            <span className="text-sm font-normal text-slate-400"> / {totalExpectedGrades}</span>
          </p>
          <p className="text-xs text-teal-700 font-medium mt-1 tabular-nums">
            {completionPct}% kelengkapan nilai
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Catatan Wali Kelas</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums font-mono mt-1.5">
            {summaries.length}
            <span className="text-sm font-normal text-slate-400"> / {students.length}</span>
          </p>
          <p className="text-xs text-slate-500 mt-1">Absensi &amp; ekstrakurikuler</p>
        </div>
      </div>

      {/* Single URL Share Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Tautan Server Pusat untuk Semua Guru
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Bagikan satu URL ini kepada guru mata pelajaran dan wali kelas. Mereka cukup membuka
              tautan di browser laptop masing-masing tanpa perlu instalasi.
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('teachers')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0"
            >
              Kelola Akun Guru
              <ExternalLink className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
          <div className="flex-1 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono text-slate-800 truncate">
            {serverUrl}
          </div>
          <button
            type="button"
            onClick={() => void handleCopyUrl()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {copiedUrl ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copiedUrl ? 'Tautan Disalin' : 'Salin URL'}
          </button>
          <button
            type="button"
            onClick={() => void handleCopyWhatsApp()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {copiedWa ? <Check className="w-4 h-4 text-teal-700" /> : <Share2 className="w-4 h-4" />}
            {copiedWa ? 'Teks WA Disalin' : 'Salin Pesan WhatsApp'}
          </button>
        </div>
      </div>

      {/* Empty state / First-time setup action for Admin */}
      {classes.length === 0 && students.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
          <div className="w-11 h-11 rounded-lg bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center mx-auto">
            <Database className="w-5 h-5" />
          </div>
          <div className="max-w-lg mx-auto space-y-1.5">
            <h2 className="text-lg font-bold text-slate-900">Data Kelas &amp; Siswa Belum Diisi</h2>
            <p className="text-sm text-slate-600">
              {isAdmin
                ? 'Anda dapat langsung memuat contoh data SD (3 kelas, 8 mata pelajaran, dan 5 siswa) untuk menguji sistem bersama guru lain, atau menambahkan data sekolah secara manual.'
                : 'Operator sekolah sedang menyiapkan data kelas, mata pelajaran, dan daftar siswa.'}
            </p>
          </div>
          {seedError && (
            <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-4 py-2 max-w-md mx-auto">
              {seedError}
            </p>
          )}
          {isAdmin && (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {!schoolConfig.seededDemo && (
                <button
                  type="button"
                  disabled={seeding}
                  onClick={() => void handleSeedDemo()}
                  className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors"
                >
                  {seeding ? 'Memuat Data Contoh...' : 'Muat Data Contoh Sekolah'}
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('master')}
                className="px-5 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-sm font-medium rounded-lg transition-colors"
              >
                Input Kelas &amp; Siswa Manual
              </button>
            </div>
          )}
        </div>
      )}

      {/* Class Progress Table */}
      {classes.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Progres Pengisian Rapor per Kelas
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Data diperbarui secara langsung saat guru menyimpan nilai dari perangkat masing-masing
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-6">Kelas</th>
                  <th className="py-3 px-4">Fase</th>
                  <th className="py-3 px-4">Wali Kelas</th>
                  <th className="py-3 px-4 text-right">Siswa</th>
                  <th className="py-3 px-4 text-right">Nilai Mapel</th>
                  <th className="py-3 px-6 text-right">Catatan Wali</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {classes.map((cls) => {
                  const classStudents = students.filter((s) => s.classId === cls.id);
                  const classGrades = grades.filter((g) => g.classId === cls.id);
                  const classSummaries = summaries.filter((sum) => sum.classId === cls.id);
                  const targetGrades = classStudents.length * subjects.length;

                  return (
                    <tr key={cls.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-6 font-semibold text-slate-900">{cls.name}</td>
                      <td className="py-3.5 px-4 text-slate-600">{cls.phase}</td>
                      <td className="py-3.5 px-4 text-slate-700">
                        {cls.homeroomTeacherName || '-'}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-800">
                        {classStudents.length}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-800">
                        {classGrades.length} / {targetGrades}
                      </td>
                      <td className="py-3.5 px-6 text-right font-mono tabular-nums text-slate-800">
                        {classSummaries.length} / {classStudents.length}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
