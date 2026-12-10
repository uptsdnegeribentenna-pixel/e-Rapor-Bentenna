/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import {
  BookOpen,
  ClipboardCheck,
  Database,
  LayoutDashboard,
  LogOut,
  Menu,
  Printer,
  Settings,
  X,
} from 'lucide-react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FirebaseProvider, useFirebase } from './contexts/FirebaseContext';
import { LoginAndOnboarding } from './components/LoginAndOnboarding';
import { SchoolEmblem } from './components/SchoolEmblem';
import { DashboardOverview } from './components/DashboardOverview';
import { GradeInputView } from './components/GradeInputView';
import { HomeroomInputView } from './components/HomeroomInputView';
import { ReportPrintView } from './components/ReportPrintView';
import { MasterDataView } from './components/MasterDataView';
import { TeacherAccessView } from './components/TeacherAccessView';
import { LocalhostGatewayView } from './components/LocalhostGatewayView';
import type {
  AccessRequest,
  ReportSummary,
  SchoolClass,
  SchoolConfig,
  Student,
  StudentGrade,
  Subject,
  TeacherInvite,
  TeacherProfile,
} from './types/rapor';

type NavTab = 'overview' | 'grades' | 'homeroom' | 'print' | 'master' | 'teachers';

const DEFAULT_CONFIG: SchoolConfig = {
  schoolName: 'UPT SD Negeri Bentenna',
  npsn: '40300000',
  address: 'Jl. Pendidikan No. 1',
  district: 'Dinas Pendidikan',
  principalName: 'Kepala Sekolah',
  principalNip: '-',
  academicYear: '2026/2027',
  semester: 'Ganjil',
  reportDate: '19 Desember 2026',
  reportCity: 'Bentenan',
  curriculumMode: 'Kurikulum Merdeka',
  seededDemo: false,
  updatedBy: '',
};

function RaporWorkspace({ onBackToGateway }: { onBackToGateway: () => void }) {
  const {
    user,
    authReady,
    isAdmin,
    teacherProfile,
    profileLoading,
    schoolConfig,
    logout,
  } = useFirebase();

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [grades, setGrades] = useState<StudentGrade[]>([]);
  const [summaries, setSummaries] = useState<ReportSummary[]>([]);
  const [teachers, setTeachers] = useState<TeacherProfile[]>([]);
  const [invites, setInvites] = useState<TeacherInvite[]>([]);
  const [accessRequests, setAccessRequests] = useState<AccessRequest[]>([]);

  const isAuthorized = Boolean(user && (isAdmin || teacherProfile?.status === 'active'));
  const activeSemester = schoolConfig?.semester ?? 'Ganjil';

  useEffect(() => {
    if (!authReady || !user || !isAuthorized) return;

    const unsubClasses = onSnapshot(
      query(collection(db, 'classes'), where('status', '==', 'active'), limit(50)),
      (snap) => setClasses(snap.docs.map((d) => d.data() as SchoolClass)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'classes'),
    );

    const unsubSubjects = onSnapshot(
      query(collection(db, 'subjects'), where('status', '==', 'active'), limit(50)),
      (snap) => setSubjects(snap.docs.map((d) => d.data() as Subject)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'subjects'),
    );

    const unsubStudents = onSnapshot(
      query(collection(db, 'students'), where('status', '==', 'active'), limit(300)),
      (snap) => setStudents(snap.docs.map((d) => d.data() as Student)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'students'),
    );

    const unsubGrades = onSnapshot(
      query(collection(db, 'grades'), where('semester', '==', activeSemester), limit(1000)),
      (snap) => setGrades(snap.docs.map((d) => d.data() as StudentGrade)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'grades'),
    );

    const unsubSummaries = onSnapshot(
      query(collection(db, 'reportSummaries'), where('semester', '==', activeSemester), limit(300)),
      (snap) => setSummaries(snap.docs.map((d) => d.data() as ReportSummary)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'reportSummaries'),
    );

    const unsubTeachers = onSnapshot(
      query(collection(db, 'teachers'), where('status', '==', 'active'), limit(100)),
      (snap) => setTeachers(snap.docs.map((d) => d.data() as TeacherProfile)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'teachers'),
    );

    return () => {
      unsubClasses();
      unsubSubjects();
      unsubStudents();
      unsubGrades();
      unsubSummaries();
      unsubTeachers();
    };
  }, [authReady, user, isAuthorized, activeSemester]);

  useEffect(() => {
    if (!authReady || !user || !isAdmin) return;

    const unsubInvites = onSnapshot(
      query(collection(db, 'teacherInvites'), limit(100)),
      (snap) => setInvites(snap.docs.map((d) => d.data() as TeacherInvite)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'teacherInvites'),
    );

    const unsubRequests = onSnapshot(
      query(collection(db, 'accessRequests'), limit(100)),
      (snap) => setAccessRequests(snap.docs.map((d) => d.data() as AccessRequest)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'accessRequests'),
    );

    return () => {
      unsubInvites();
      unsubRequests();
    };
  }, [authReady, user, isAdmin]);

  if (!authReady || !user || profileLoading || !isAuthorized || !teacherProfile) {
    return <LoginAndOnboarding />;
  }

  const effectiveConfig = schoolConfig ?? DEFAULT_CONFIG;
  const pendingReqCount = accessRequests.filter((r) => r.status === 'pending').length;

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: typeof LayoutDashboard;
    adminOnly?: boolean;
  }> = [
    { id: 'overview', label: 'Beranda', icon: LayoutDashboard },
    { id: 'grades', label: 'Input Nilai', icon: BookOpen },
    { id: 'homeroom', label: 'Wali Kelas & Absensi', icon: ClipboardCheck },
    { id: 'print', label: 'Cetak Rapor', icon: Printer },
    { id: 'master', label: 'Data Master', icon: Database },
    { id: 'teachers', label: 'Guru & Sekolah', icon: Settings, adminOnly: true },
  ];

  const visibleNav = navItems.filter((item) => !item.adminOnly || isAdmin);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Mobile Top Bar (hidden on print) */}
      <header className="no-print lg:hidden bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-4 sticky top-0 z-30">
        <div className="flex items-center gap-2.5 text-slate-900 font-bold whitespace-nowrap shrink-0">
          <SchoolEmblem className="w-6 h-6 text-teal-700" />
          <span>RaporKita</span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          aria-label="Toggle Menu"
          className="p-2 rounded-lg border border-slate-200 text-slate-700"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </header>

      {/* Sidebar Navigation (hidden on print) */}
      <aside
        className={`no-print ${
          mobileMenuOpen ? 'block' : 'hidden'
        } lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 lg:sticky lg:top-0 lg:h-screen`}
      >
        <div className="hidden lg:flex items-center gap-3 px-6 py-5 border-b border-slate-200">
          <SchoolEmblem className="w-8 h-8 text-teal-700 shrink-0" />
          <div className="min-w-0">
            <p className="text-base font-extrabold text-slate-900 tracking-tight truncate">
              RaporKita
            </p>
            <p className="text-[11px] text-slate-500 truncate">{effectiveConfig.schoolName}</p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-teal-50 text-teal-900 font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 ${active ? 'text-teal-700' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                </span>
                {item.id === 'teachers' && pendingReqCount > 0 && (
                  <span className="text-xs font-mono font-bold text-amber-700">
                    {pendingReqCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 truncate">
              {teacherProfile.fullName}
            </p>
            <p className="text-xs text-slate-500 truncate">
              {isAdmin
                ? 'Operator Sekolah'
                : teacherProfile.role === 'wali_kelas'
                  ? 'Wali Kelas'
                  : 'Guru Mapel'}
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={onBackToGateway}
              className="w-full px-3 py-2 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors"
            >
              Portal e-Rapor Localhost
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar Akun
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 p-5 sm:p-8 lg:p-10 max-w-7xl w-full mx-auto">
        {activeTab === 'overview' && (
          <DashboardOverview
            schoolConfig={effectiveConfig}
            teacherProfile={teacherProfile}
            isAdmin={isAdmin}
            classes={classes}
            subjects={subjects}
            students={students}
            grades={grades}
            summaries={summaries}
            onNavigate={(tab) => setActiveTab(tab)}
          />
        )}

        {activeTab === 'grades' && (
          <GradeInputView
            schoolConfig={effectiveConfig}
            teacherProfile={teacherProfile}
            isAdmin={isAdmin}
            classes={classes}
            subjects={subjects}
            students={students}
            grades={grades}
          />
        )}

        {activeTab === 'homeroom' && (
          <HomeroomInputView
            schoolConfig={effectiveConfig}
            teacherProfile={teacherProfile}
            isAdmin={isAdmin}
            classes={classes}
            students={students}
            summaries={summaries}
          />
        )}

        {activeTab === 'print' && (
          <ReportPrintView
            schoolConfig={effectiveConfig}
            classes={classes}
            subjects={subjects}
            students={students}
            grades={grades}
            summaries={summaries}
          />
        )}

        {activeTab === 'master' && (
          <MasterDataView
            schoolConfig={effectiveConfig}
            teacherProfile={teacherProfile}
            isAdmin={isAdmin}
            classes={classes}
            subjects={subjects}
            students={students}
            teachers={teachers}
          />
        )}

        {activeTab === 'teachers' && isAdmin && (
          <TeacherAccessView
            adminUid={teacherProfile.uid}
            schoolConfig={effectiveConfig}
            classes={classes}
            subjects={subjects}
            teachers={teachers}
            invites={invites}
            accessRequests={accessRequests}
          />
        )}
      </main>
    </div>
  );
}

export default function App() {
  const [appMode, setAppMode] = useState<'gateway' | 'cloud'>('gateway');

  return (
    <ErrorBoundary>
      <FirebaseProvider>
        {appMode === 'gateway' ? (
          <LocalhostGatewayView onOpenCloudWorkspace={() => setAppMode('cloud')} />
        ) : (
          <>
            <div className="no-print bg-white border-b border-slate-200 px-4 py-2 flex justify-end">
              <button
                type="button"
                onClick={() => setAppMode('gateway')}
                className="text-xs font-semibold text-teal-700 hover:text-teal-800"
              >
                ← Kembali ke Portal e-Rapor Localhost
              </button>
            </div>
            <RaporWorkspace onBackToGateway={() => setAppMode('gateway')} />
          </>
        )}
      </FirebaseProvider>
    </ErrorBoundary>
  );
}
