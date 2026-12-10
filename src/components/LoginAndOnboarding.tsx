import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Globe,
  Layers,
  LogOut,
  Printer,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { SchoolEmblem } from './SchoolEmblem';

export function LoginAndOnboarding() {
  const {
    user,
    authReady,
    profileLoading,
    pendingInvite,
    myAccessRequest,
    authError,
    signInWithGoogle,
    logout,
    claimPendingInvite,
    submitAccessRequest,
  } = useFirebase();

  const [inviteName, setInviteName] = useState('');
  const [inviteNip, setInviteNip] = useState('');
  const [reqName, setReqName] = useState('');
  const [reqNip, setReqNip] = useState('');
  const [reqRole, setReqRole] = useState<'wali_kelas' | 'guru_mapel'>('guru_mapel');
  const [reqNote, setReqNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [copiedHost, setCopiedHost] = useState(false);

  if (!authReady || (user && profileLoading)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-2 border-teal-700 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-slate-600 font-medium">
            Menghubungkan ke server utama RaporKita...
          </p>
        </div>
      </div>
    );
  }

  // Signed in, pending invitation found
  if (user && pendingInvite) {
    const roleLabel =
      pendingInvite.role === 'admin'
        ? 'Operator / Admin Sekolah'
        : pendingInvite.role === 'wali_kelas'
          ? 'Wali Kelas'
          : 'Guru Mata Pelajaran';

    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-xl w-full bg-white border border-slate-200 rounded-xl p-8">
          <div className="flex items-center justify-between gap-4 pb-6 border-b border-slate-200">
            <div className="flex items-center gap-3 text-teal-800">
              <SchoolEmblem className="w-10 h-10 shrink-0" />
              <div>
                <p className="text-xs font-medium text-slate-500">Undangan Akses Guru</p>
                <h1 className="text-xl font-bold text-slate-900">Aktifkan Akun Rapor Anda</h1>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-lg border border-slate-200 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
          </div>

          <div className="py-6 space-y-5">
            <div className="bg-teal-50/70 border border-teal-200 rounded-lg p-4 space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-teal-900">
                <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
                <span>Akun Anda telah didaftarkan oleh Operator Sekolah</span>
              </div>
              <p className="text-xs text-teal-800">
                {user.email} · Peran: {roleLabel}
              </p>
            </div>

            <form
              className="space-y-4"
              onSubmit={async (e) => {
                e.preventDefault();
                setSubmitting(true);
                setLocalError(null);
                try {
                  await claimPendingInvite(
                    pendingInvite,
                    inviteName || pendingInvite.fullName || user.displayName || '',
                    inviteNip || pendingInvite.nip,
                  );
                } catch (err) {
                  setLocalError(err instanceof Error ? err.message : 'Gagal mengaktifkan akun.');
                } finally {
                  setSubmitting(false);
                }
              }}
            >
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Nama Lengkap & Gelar
                </label>
                <input
                  type="text"
                  defaultValue={pendingInvite.fullName || user.displayName || ''}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="Contoh: Siti Rahmawati, S.Pd."
                  required
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  NIP / NUPTK (isi &ldquo;-&rdquo; jika belum ada)
                </label>
                <input
                  type="text"
                  defaultValue={pendingInvite.nip || '-'}
                  onChange={(e) => setInviteNip(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
              </div>

              {localError && (
                <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5">
                  {localError}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors"
              >
                {submitting ? 'Mengaktifkan...' : 'Aktifkan Akun & Masuk ke Workspace'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // Signed in, no teacher profile yet and no pending invite -> Access Request
  if (user) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-xl w-full bg-white border border-slate-200 rounded-xl p-8">
          <div className="flex items-center justify-between gap-4 pb-6 border-b border-slate-200">
            <div className="flex items-center gap-3 text-teal-800">
              <SchoolEmblem className="w-10 h-10 shrink-0" />
              <div>
                <p className="text-xs font-medium text-slate-500">{user.email}</p>
                <h1 className="text-xl font-bold text-slate-900">Verifikasi Akses Guru</h1>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-lg border border-slate-200 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Ganti Akun
            </button>
          </div>

          {myAccessRequest && myAccessRequest.status === 'pending' ? (
            <div className="py-8 space-y-4">
              <div className="flex items-start gap-3 p-4 rounded-lg bg-amber-50 border border-amber-200">
                <Clock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold text-amber-950">
                    Permintaan Akses Sedang Menunggu Persetujuan
                  </h2>
                  <p className="text-sm text-amber-900 leading-relaxed">
                    Permintaan atas nama <strong>{myAccessRequest.fullName}</strong> telah dikirim ke
                    Operator Sekolah. Halaman ini akan otomatis masuk begitu Operator menyetujui akses Anda.
                  </p>
                </div>
              </div>
              <p className="text-xs text-slate-500">
                Tips: Hubungi Operator/Admin sekolah agar akun Gmail Anda ({user.email}) disetujui dan
                ditetapkan kelas/mata pelajarannya.
              </p>
            </div>
          ) : (
            <form
              className="py-6 space-y-4"
              onSubmit={async (e) => {
                e.preventDefault();
                setSubmitting(true);
                setLocalError(null);
                try {
                  await submitAccessRequest({
                    fullName: reqName || user.displayName || 'Guru',
                    nip: reqNip || '-',
                    requestedRole: reqRole,
                    note: reqNote,
                  });
                } catch (err) {
                  setLocalError(err instanceof Error ? err.message : 'Gagal mengirim permintaan.');
                } finally {
                  setSubmitting(false);
                }
              }}
            >
              <p className="text-sm text-slate-600 leading-relaxed">
                Akun Gmail Anda belum terdaftar pada server sekolah. Lengkapi data berikut untuk
                meminta akses input rapor dari Operator Sekolah.
              </p>

              {myAccessRequest?.status === 'rejected' && (
                <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800">
                  Permintaan sebelumnya ditolak oleh Operator. Anda dapat mengajukan ulang dengan keterangan yang jelas.
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Nama Lengkap & Gelar
                </label>
                <input
                  type="text"
                  defaultValue={user.displayName || ''}
                  onChange={(e) => setReqName(e.target.value)}
                  placeholder="Contoh: Budi Santoso, S.Pd."
                  required
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    NIP / NUPTK
                  </label>
                  <input
                    type="text"
                    value={reqNip}
                    onChange={(e) => setReqNip(e.target.value)}
                    placeholder="-"
                    className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Peran di Sekolah
                  </label>
                  <select
                    value={reqRole}
                    onChange={(e) => setReqRole(e.target.value as 'wali_kelas' | 'guru_mapel')}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                  >
                    <option value="guru_mapel">Guru Mata Pelajaran</option>
                    <option value="wali_kelas">Wali Kelas</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Keterangan Kelas / Mata Pelajaran yang Diampu
                </label>
                <input
                  type="text"
                  value={reqNote}
                  onChange={(e) => setReqNote(e.target.value)}
                  placeholder="Contoh: Wali Kelas IV-A atau Guru PJOK Kelas 1-6"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
              </div>

              {localError && (
                <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5">
                  {localError}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors"
              >
                {submitting ? 'Mengirim Permintaan...' : 'Kirim Permintaan Akses ke Operator'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  // Unauthenticated Landing / Login Portal (Full 1440px Desktop Presence)
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="w-full border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <div className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 flex items-center gap-2.5">
            <SchoolEmblem className="w-7 h-7 text-teal-700" />
            <span>RaporKita</span>
          </div>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#cara-kerja" className="hover:text-slate-900 whitespace-nowrap shrink-0">
              Cara Kerja Online
            </a>
            <a href="#peran-guru" className="hover:text-slate-900 whitespace-nowrap shrink-0">
              Peran Guru
            </a>
            <a href="#cetak-rapor" className="hover:text-slate-900 whitespace-nowrap shrink-0">
              Cetak Rapor A4
            </a>
          </nav>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Masuk dengan Google
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-12 lg:py-16 space-y-16">
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
            <p className="text-sm font-medium text-teal-800">
              Sistem Rapor Online Multi-Guru · Tanpa Instalasi Aplikasi
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight leading-[1.15] text-balance max-w-2xl">
              Kerjakan Rapor Sekolah Bersama dari Laptop Masing-Masing Guru
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-xl">
              Buka satu tautan URL dari browser laptop, tablet, atau ponsel. Semua nilai mata
              pelajaran, capaian kompetensi, absensi, dan catatan wali kelas langsung tersinkronisasi
              ke server pusat secara aman.
            </p>

            {authError &&
              (authError.startsWith('UNAUTHORIZED_DOMAIN::') ? (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-950 max-w-xl space-y-2.5">
                  <p className="font-semibold">
                    Domain aplikasi ini belum diizinkan di Firebase Authentication
                  </p>
                  <p className="text-xs text-amber-900 leading-relaxed">
                    Buka menu Firebase Console → <strong>Authentication</strong> →{' '}
                    <strong>Settings</strong> → <strong>Authorized domains</strong> →{' '}
                    <strong>Add domain</strong>, lalu tambahkan domain berikut:
                  </p>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 px-2.5 py-1.5 bg-white border border-amber-300 rounded-md text-xs font-mono text-slate-900 truncate">
                      {authError.replace('UNAUTHORIZED_DOMAIN::', '')}
                    </code>
                    <button
                      type="button"
                      onClick={async () => {
                        const host = authError.replace('UNAUTHORIZED_DOMAIN::', '');
                        await navigator.clipboard.writeText(host);
                        setCopiedHost(true);
                        setTimeout(() => setCopiedHost(false), 2000);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 text-white text-xs font-medium rounded-md whitespace-nowrap shrink-0"
                    >
                      {copiedHost ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedHost ? 'Disalin' : 'Salin Domain'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800 max-w-xl">
                  {authError}
                </div>
              ))}

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="inline-flex items-center gap-2.5 px-6 py-3.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors"
              >
                Masuk dengan Akun Google Sekolah
                <ArrowRight className="w-4 h-4" />
              </button>
              <span className="text-xs text-slate-500">
                Mendukung Kurikulum Merdeka &amp; Cetak PDF A4
              </span>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-7 flex flex-col justify-between">
            <div className="space-y-1 pb-5 border-b border-slate-200">
              <p className="text-xs font-medium text-slate-500">Arsitektur Server Terpusat</p>
              <h2 className="text-lg font-bold text-slate-900">
                Dari Localhost ke Akses URL Tunggal
              </h2>
            </div>

            <div className="divide-y divide-slate-200 my-2">
              <div className="py-4 flex items-start gap-3.5">
                <Globe className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Cukup Klik 1 Tautan URL</h3>
                  <p className="text-sm text-slate-600 mt-0.5">
                    Guru lain tidak perlu menginstal XAMPP, database lokal, atau aplikasi tambahan.
                  </p>
                </div>
              </div>
              <div className="py-4 flex items-start gap-3.5">
                <Users className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Input Bersamaan Tanpa Bentrok
                  </h3>
                  <p className="text-sm text-slate-600 mt-0.5">
                    Guru PJOK, Agama, Matematika, dan Wali Kelas bisa menginput nilai di saat yang sama.
                  </p>
                </div>
              </div>
              <div className="py-4 flex items-start gap-3.5">
                <ShieldCheck className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Hak Akses Terkendali</h3>
                  <p className="text-sm text-slate-600 mt-0.5">
                    Operator mengatur peran setiap guru sehingga data kelas dan nilai tetap aman.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="peran-guru" className="border-t border-slate-200 pt-12">
          <div className="mb-8">
            <h2 className="text-2xl font-bold text-slate-900">Pembagian Tugas di Satu Sistem</h2>
            <p className="text-sm text-slate-600 mt-1">
              Setiap akun guru terhubung langsung ke data siswa dan mata pelajaran yang sama.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
              <Layers className="w-5 h-5 text-teal-700" />
              <h3 className="text-base font-bold text-slate-900">Operator / Admin Sekolah</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Mengatur profil sekolah, semester aktif, data kelas, mata pelajaran, siswa, serta
                membagikan undangan akses kepada seluruh guru.
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
              <Users className="w-5 h-5 text-teal-700" />
              <h3 className="text-base font-bold text-slate-900">Guru Mata Pelajaran</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Menginput nilai akhir dan deskripsi capaian kompetensi pada mata pelajaran yang
                diampu dengan generator narasi otomatis.
              </p>
            </div>
            <div id="cetak-rapor" className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
              <Printer className="w-5 h-5 text-teal-700" />
              <h3 className="text-base font-bold text-slate-900">Wali Kelas</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Mengisi absensi, ekstrakurikuler, catatan perkembangan siswa, dan mencetak rapor A4
                lengkap setelah nilai seluruh guru masuk.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
