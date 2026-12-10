import { useState } from 'react';
import { Check, Copy, Save, UserPlus } from 'lucide-react';
import type {
  AccessRequest,
  CurriculumMode,
  SchoolClass,
  SchoolConfig,
  SemesterType,
  Subject,
  TeacherInvite,
  TeacherProfile,
  TeacherRole,
} from '../types/rapor';
import {
  approveAccessRequest,
  createTeacherInvite,
  rejectAccessRequest,
  saveSchoolConfig,
  updateTeacherAssignments,
} from '../lib/raporService';

interface TeacherAccessViewProps {
  adminUid: string;
  schoolConfig: SchoolConfig;
  classes: SchoolClass[];
  subjects: Subject[];
  teachers: TeacherProfile[];
  invites: TeacherInvite[];
  accessRequests: AccessRequest[];
}

export function TeacherAccessView({
  adminUid,
  schoolConfig,
  classes,
  subjects,
  teachers,
  invites,
  accessRequests,
}: TeacherAccessViewProps) {
  const [tab, setTab] = useState<'teachers' | 'requests' | 'school'>('teachers');
  const [copiedLink, setCopiedLink] = useState(false);

  // Invite form
  const [invEmail, setInvEmail] = useState('');
  const [invName, setInvName] = useState('');
  const [invNip, setInvNip] = useState('-');
  const [invRole, setInvRole] = useState<TeacherRole>('guru_mapel');
  const [invClassIds, setInvClassIds] = useState<string[]>([]);
  const [invSubjectIds, setInvSubjectIds] = useState<string[]>([]);

  // Edit teacher modal
  const [editingTeacher, setEditingTeacher] = useState<TeacherProfile | null>(null);

  // Approve request modal
  const [approvingReq, setApprovingReq] = useState<AccessRequest | null>(null);
  const [approveRole, setApproveRole] = useState<TeacherRole>('guru_mapel');
  const [approveClasses, setApproveClasses] = useState<string[]>([]);
  const [approveSubjects, setApproveSubjects] = useState<string[]>([]);

  // School settings form
  const [cfgForm, setCfgForm] = useState<SchoolConfig>(schoolConfig);

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const pendingRequests = accessRequests.filter((r) => r.status === 'pending');
  const serverUrl = typeof window !== 'undefined' ? window.location.origin : '';

  function toggleSelection(list: string[], id: string): string[] {
    return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  }

  async function handleCopyUrl() {
    try {
      await navigator.clipboard.writeText(serverUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore
    }
  }

  async function handleInviteSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!invEmail.trim() || !invName.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      await createTeacherInvite(
        {
          email: invEmail,
          fullName: invName,
          nip: invNip || '-',
          role: invRole,
          assignedClassIds: invClassIds,
          assignedSubjectIds: invSubjectIds,
        },
        adminUid,
      );
      setInvEmail('');
      setInvName('');
      setInvNip('-');
      setInvClassIds([]);
      setInvSubjectIds([]);
      setNotice('Undangan guru berhasil dibuat. Guru dapat langsung masuk lewat URL aplikasi.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat undangan guru.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveSchoolConfig(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      await saveSchoolConfig(cfgForm, adminUid);
      setNotice('Profil sekolah dan pengaturan tahun pelajaran berhasil disimpan.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan sekolah.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">Administrasi Server Pusat</p>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            Manajemen Guru &amp; Pengaturan Sekolah
          </h1>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setTab('teachers')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'teachers' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Guru &amp; Undangan ({teachers.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('requests')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'requests' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Permintaan Akses ({pendingRequests.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setCfgForm(schoolConfig);
              setTab('school');
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'school' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Profil Sekolah
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-teal-50 border border-teal-200 text-sm text-teal-900 flex items-center gap-2">
          <Check className="w-4 h-4 text-teal-700 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
          {errorMsg}
        </div>
      )}

      {/* TAB 1: TEACHERS & INVITES */}
      {tab === 'teachers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Invite Form */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-teal-700" />
                <h2 className="text-base font-bold text-slate-900">Undang Guru via Gmail</h2>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedLink ? 'Tersalin' : 'Salin URL'}
              </button>
            </div>

            <form onSubmit={handleInviteSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Alamat Gmail Guru
                </label>
                <input
                  type="email"
                  required
                  value={invEmail}
                  onChange={(e) => setInvEmail(e.target.value)}
                  placeholder="namaguru@gmail.com"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Nama Lengkap
                  </label>
                  <input
                    type="text"
                    required
                    value={invName}
                    onChange={(e) => setInvName(e.target.value)}
                    placeholder="Siti Aminah, S.Pd."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">NIP</label>
                  <input
                    type="text"
                    value={invNip}
                    onChange={(e) => setInvNip(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Peran</label>
                <select
                  value={invRole}
                  onChange={(e) => setInvRole(e.target.value as TeacherRole)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="guru_mapel">Guru Mata Pelajaran</option>
                  <option value="wali_kelas">Wali Kelas</option>
                  <option value="admin">Operator / Admin Sekolah</option>
                </select>
              </div>

              {classes.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Kelas yang Diampu (khusus Wali Kelas)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {classes.map((c) => {
                      const active = invClassIds.includes(c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setInvClassIds(toggleSelection(invClassIds, c.id))}
                          className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                            active
                              ? 'bg-teal-700 text-white border-teal-700'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {c.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {subjects.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Mata Pelajaran yang Diampu
                  </label>
                  <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                    {subjects.map((s) => {
                      const active = invSubjectIds.includes(s.id);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setInvSubjectIds(toggleSelection(invSubjectIds, s.id))}
                          className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                            active
                              ? 'bg-teal-700 text-white border-teal-700'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {s.code}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors"
              >
                {saving ? 'Menyimpan Undangan...' : 'Daftarkan & Buat Undangan Guru'}
              </button>
            </form>
          </div>

          {/* Active Teachers + Invites */}
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200">
                <h2 className="text-sm font-bold text-slate-900">Guru Aktif Terhubung</h2>
              </div>
              <div className="divide-y divide-slate-200">
                {teachers.map((t) => (
                  <div key={t.uid} className="p-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{t.fullName}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {t.role === 'admin'
                          ? 'Operator Sekolah'
                          : t.role === 'wali_kelas'
                            ? 'Wali Kelas'
                            : 'Guru Mapel'}{' '}
                        · NIP {t.nip} · {t.assignedClassIds.length} kelas ·{' '}
                        {t.assignedSubjectIds.length} mapel
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingTeacher(t)}
                      className="text-xs font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0"
                    >
                      Atur Akses
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {invites.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200">
                  <h2 className="text-sm font-bold text-slate-900">Daftar Undangan Guru</h2>
                </div>
                <div className="divide-y divide-slate-200 text-sm">
                  {invites.map((inv) => (
                    <div key={inv.inviteId} className="p-4 flex items-center justify-between gap-4">
                      <div>
                        <p className="font-semibold text-slate-900">{inv.fullName}</p>
                        <p className="text-xs font-mono text-slate-500">{inv.email}</p>
                      </div>
                      <span
                        className={`text-xs font-semibold ${
                          inv.status === 'claimed' ? 'text-teal-700' : 'text-amber-700'
                        }`}
                      >
                        {inv.status === 'claimed' ? 'Sudah Bergabung' : 'Menunggu Login'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ACCESS REQUESTS */}
      {tab === 'requests' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-bold text-slate-900">
              Permintaan Akses dari Guru yang Membuka URL
            </h2>
          </div>
          <div className="divide-y divide-slate-200">
            {accessRequests.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                Belum ada permintaan akses masuk.
              </p>
            ) : (
              accessRequests.map((req) => (
                <div
                  key={req.uid}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-slate-900">{req.fullName}</p>
                    <p className="text-xs font-mono text-slate-600">
                      {req.email} · NIP {req.nip}
                    </p>
                    <p className="text-xs text-slate-600">
                      Peran diminta:{' '}
                      {req.requestedRole === 'wali_kelas' ? 'Wali Kelas' : 'Guru Mata Pelajaran'}
                      {req.note ? ` · "${req.note}"` : ''}
                    </p>
                  </div>

                  {req.status === 'pending' ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setApprovingReq(req);
                          setApproveRole(req.requestedRole);
                          setApproveClasses([]);
                          setApproveSubjects([]);
                        }}
                        className="px-3.5 py-1.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg"
                      >
                        Setujui &amp; Atur Kelas
                      </button>
                      <button
                        type="button"
                        onClick={() => void rejectAccessRequest(req.uid)}
                        className="px-3.5 py-1.5 bg-white hover:bg-rose-50 text-rose-700 border border-slate-200 text-xs font-medium rounded-lg"
                      >
                        Tolak
                      </button>
                    </div>
                  ) : (
                    <span
                      className={`text-xs font-semibold ${
                        req.status === 'approved' ? 'text-teal-700' : 'text-rose-700'
                      }`}
                    >
                      {req.status === 'approved' ? 'Disetujui' : 'Ditolak'}
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SCHOOL PROFILE */}
      {tab === 'school' && (
        <form
          onSubmit={handleSaveSchoolConfig}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 max-w-3xl"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Nama Sekolah</label>
              <input
                type="text"
                required
                value={cfgForm.schoolName}
                onChange={(e) => setCfgForm({ ...cfgForm, schoolName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">NPSN</label>
              <input
                type="text"
                required
                value={cfgForm.npsn}
                onChange={(e) => setCfgForm({ ...cfgForm, npsn: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Dinas / Wilayah
              </label>
              <input
                type="text"
                required
                value={cfgForm.district}
                onChange={(e) => setCfgForm({ ...cfgForm, district: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Alamat Sekolah
              </label>
              <input
                type="text"
                required
                value={cfgForm.address}
                onChange={(e) => setCfgForm({ ...cfgForm, address: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Nama Kepala Sekolah
              </label>
              <input
                type="text"
                required
                value={cfgForm.principalName}
                onChange={(e) => setCfgForm({ ...cfgForm, principalName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                NIP Kepala Sekolah
              </label>
              <input
                type="text"
                required
                value={cfgForm.principalNip}
                onChange={(e) => setCfgForm({ ...cfgForm, principalNip: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Tahun Pelajaran (YYYY/YYYY)
              </label>
              <input
                type="text"
                required
                pattern="^[0-9]{4}/[0-9]{4}$"
                value={cfgForm.academicYear}
                onChange={(e) => setCfgForm({ ...cfgForm, academicYear: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Semester Aktif
              </label>
              <select
                value={cfgForm.semester}
                onChange={(e) =>
                  setCfgForm({ ...cfgForm, semester: e.target.value as SemesterType })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Kurikulum</label>
              <select
                value={cfgForm.curriculumMode}
                onChange={(e) =>
                  setCfgForm({ ...cfgForm, curriculumMode: e.target.value as CurriculumMode })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Kurikulum Merdeka">Kurikulum Merdeka</option>
                <option value="Kurikulum 2013">Kurikulum 2013</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Kota / Tempat Cetak Rapor
              </label>
              <input
                type="text"
                required
                value={cfgForm.reportCity}
                onChange={(e) => setCfgForm({ ...cfgForm, reportCity: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Tanggal Pembagian Rapor
              </label>
              <input
                type="text"
                required
                value={cfgForm.reportDate}
                onChange={(e) => setCfgForm({ ...cfgForm, reportDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Menyimpan...' : 'Simpan Pengaturan Sekolah'}
            </button>
          </div>
        </form>
      )}

      {/* MODAL: Edit Teacher Assignments */}
      {editingTeacher && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">
              Atur Hak Akses: {editingTeacher.fullName}
            </h2>
            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Peran</label>
                <select
                  value={editingTeacher.role}
                  onChange={(e) =>
                    setEditingTeacher({
                      ...editingTeacher,
                      role: e.target.value as TeacherRole,
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="guru_mapel">Guru Mata Pelajaran</option>
                  <option value="wali_kelas">Wali Kelas</option>
                  <option value="admin">Operator / Admin Sekolah</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Kelas Diampu
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {classes.map((c) => {
                    const active = editingTeacher.assignedClassIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() =>
                          setEditingTeacher({
                            ...editingTeacher,
                            assignedClassIds: toggleSelection(
                              editingTeacher.assignedClassIds,
                              c.id,
                            ),
                          })
                        }
                        className={`px-2.5 py-1 text-xs rounded-md border ${
                          active
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Mata Pelajaran Diampu
                </label>
                <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                  {subjects.map((s) => {
                    const active = editingTeacher.assignedSubjectIds.includes(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() =>
                          setEditingTeacher({
                            ...editingTeacher,
                            assignedSubjectIds: toggleSelection(
                              editingTeacher.assignedSubjectIds,
                              s.id,
                            ),
                          })
                        }
                        className={`px-2.5 py-1 text-xs rounded-md border ${
                          active
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        {s.code}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3">
              <button
                type="button"
                onClick={() => setEditingTeacher(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  setSaving(true);
                  try {
                    await updateTeacherAssignments(editingTeacher.uid, editingTeacher);
                    setEditingTeacher(null);
                  } finally {
                    setSaving(false);
                  }
                }}
                className="px-4 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
              >
                {saving ? 'Menyimpan...' : 'Simpan Akses'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Approve Request */}
      {approvingReq && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">
              Setujui Akses: {approvingReq.fullName}
            </h2>
            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Peran</label>
                <select
                  value={approveRole}
                  onChange={(e) => setApproveRole(e.target.value as TeacherRole)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="guru_mapel">Guru Mata Pelajaran</option>
                  <option value="wali_kelas">Wali Kelas</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Kelas Diampu
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {classes.map((c) => {
                    const active = approveClasses.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setApproveClasses(toggleSelection(approveClasses, c.id))}
                        className={`px-2.5 py-1 text-xs rounded-md border ${
                          active
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Mata Pelajaran Diampu
                </label>
                <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                  {subjects.map((s) => {
                    const active = approveSubjects.includes(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() =>
                          setApproveSubjects(toggleSelection(approveSubjects, s.id))
                        }
                        className={`px-2.5 py-1 text-xs rounded-md border ${
                          active
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        {s.code}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3">
              <button
                type="button"
                onClick={() => setApprovingReq(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  setSaving(true);
                  try {
                    await approveAccessRequest(
                      approvingReq,
                      approveRole,
                      approveClasses,
                      approveSubjects,
                    );
                    setApprovingReq(null);
                  } finally {
                    setSaving(false);
                  }
                }}
                className="px-4 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
              >
                {saving ? 'Menyetujui...' : 'Aktifkan Guru'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
