import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import type {
  AccessRequest,
  SchoolConfig,
  TeacherInvite,
  TeacherProfile,
} from '../types/rapor';
import { clampText, VALIDATION_LIMITS } from '../lib/validation';

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  teacherProfile: TeacherProfile | null;
  profileLoading: boolean;
  pendingInvite: TeacherInvite | null;
  myAccessRequest: AccessRequest | null;
  schoolConfig: SchoolConfig | null;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  claimPendingInvite: (invite: TeacherInvite, customName?: string, customNip?: string) => Promise<void>;
  submitAccessRequest: (payload: {
    fullName: string;
    nip: string;
    requestedRole: 'wali_kelas' | 'guru_mapel';
    note: string;
  }) => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [teacherProfile, setTeacherProfile] = useState<TeacherProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [pendingInvite, setPendingInvite] = useState<TeacherInvite | null>(null);
  const [myAccessRequest, setMyAccessRequest] = useState<AccessRequest | null>(null);
  const [schoolConfig, setSchoolConfig] = useState<SchoolConfig | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setIsAdmin(false);
        setTeacherProfile(null);
        setPendingInvite(null);
        setMyAccessRequest(null);
        setSchoolConfig(null);
        setProfileLoading(false);
      }
    });
    return unsub;
  }, []);

  // Bootstrap admin & subscribe to teacher profile + invites + access request when signed in
  useEffect(() => {
    if (!authReady || !user) return;

    const uid = user.uid;
    const email = (user.email || '').toLowerCase();
    let cancelled = false;
    setProfileLoading(true);

    async function ensureBootstrappedAdmin() {
      if (email !== BOOTSTRAPPED_ADMIN_EMAIL || !user?.emailVerified) return;

      const adminRef = doc(db, 'admins', uid);
      try {
        const adminSnap = await getDoc(adminRef);
        if (!adminSnap.exists()) {
          await setDoc(adminRef, {
            uid,
            email: clampText(email, VALIDATION_LIMITS.EMAIL_MAX),
            createdAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `admins/${uid}`);
      }

      const teacherRef = doc(db, 'teachers', uid);
      try {
        const teacherSnap = await getDoc(teacherRef);
        if (!teacherSnap.exists()) {
          const batch = writeBatch(db);
          batch.set(teacherRef, {
            uid,
            fullName: clampText(user.displayName || 'Operator Sekolah', VALIDATION_LIMITS.NAME_MAX),
            nip: '-',
            role: 'admin',
            assignedClassIds: [],
            assignedSubjectIds: [],
            status: 'active',
            inviteId: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'teachers', uid, 'private', 'contact'), {
            uid,
            email: clampText(email, VALIDATION_LIMITS.EMAIL_MAX),
            phone: '',
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `teachers/${uid}`);
      }

      const configRef = doc(db, 'schoolConfig', 'main');
      try {
        const cfgSnap = await getDoc(configRef);
        if (!cfgSnap.exists()) {
          await setDoc(configRef, {
            schoolName: 'UPT SD Negeri Bentenna',
            npsn: '40300000',
            address: 'Jl. Pendidikan No. 1, Desa Bentenna',
            district: 'Dinas Pendidikan Kabupaten',
            principalName: 'Kepala Sekolah',
            principalNip: '-',
            academicYear: '2026/2027',
            semester: 'Ganjil',
            reportDate: '19 Desember 2026',
            reportCity: 'Bentenan',
            curriculumMode: 'Kurikulum Merdeka',
            seededDemo: false,
            updatedBy: uid,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'schoolConfig/main');
      }
    }

    void ensureBootstrappedAdmin().catch((err) => {
      if (!cancelled) {
        setAuthError(err instanceof Error ? err.message : 'Gagal inisialisasi akun admin.');
      }
    });

    const unsubAdmin = onSnapshot(
      doc(db, 'admins', uid),
      (snap) => {
        setIsAdmin(snap.exists() || (email === BOOTSTRAPPED_ADMIN_EMAIL && Boolean(user.emailVerified)));
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `admins/${uid}`);
      },
    );

    const unsubTeacher = onSnapshot(
      doc(db, 'teachers', uid),
      (snap) => {
        if (snap.exists()) {
          setTeacherProfile(snap.data() as TeacherProfile);
        } else {
          setTeacherProfile(null);
        }
        setProfileLoading(false);
      },
      (error) => {
        setProfileLoading(false);
        handleFirestoreError(error, OperationType.GET, `teachers/${uid}`);
      },
    );

    const inviteQuery = query(
      collection(db, 'teacherInvites'),
      where('email', '==', email),
      limit(5),
    );
    const unsubInvite = onSnapshot(
      inviteQuery,
      (snap) => {
        const found = snap.docs
          .map((d) => d.data() as TeacherInvite)
          .find((inv) => inv.status === 'pending');
        setPendingInvite(found ?? null);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'teacherInvites');
      },
    );

    const reqQuery = query(
      collection(db, 'accessRequests'),
      where('uid', '==', uid),
      limit(1),
    );
    const unsubRequest = onSnapshot(
      reqQuery,
      (snap) => {
        if (!snap.empty) {
          setMyAccessRequest(snap.docs[0].data() as AccessRequest);
        } else {
          setMyAccessRequest(null);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'accessRequests');
      },
    );

    return () => {
      cancelled = true;
      unsubAdmin();
      unsubTeacher();
      unsubInvite();
      unsubRequest();
    };
  }, [authReady, user]);

  // Subscribe to schoolConfig/main only once user is an active teacher or admin
  useEffect(() => {
    if (!authReady || !user) return;
    if (!isAdmin && teacherProfile?.status !== 'active') return;

    const unsubConfig = onSnapshot(
      doc(db, 'schoolConfig', 'main'),
      (snap) => {
        if (snap.exists()) {
          setSchoolConfig(snap.data() as SchoolConfig);
        } else {
          setSchoolConfig(null);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'schoolConfig/main');
      },
    );

    return unsubConfig;
  }, [authReady, user, isAdmin, teacherProfile?.status]);

  async function signInWithGoogle() {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Gagal masuk dengan akun Google.';
      if (raw.includes('auth/unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setAuthError(
          `UNAUTHORIZED_DOMAIN::${host}`,
        );
      } else {
        setAuthError(raw);
      }
    }
  }

  async function logout() {
    setAuthError(null);
    await signOut(auth);
  }

  async function claimPendingInvite(
    invite: TeacherInvite,
    customName?: string,
    customNip?: string,
  ) {
    if (!user || !user.emailVerified) {
      throw new Error('Email Google harus terverifikasi untuk mengaktifkan akun guru.');
    }
    const uid = user.uid;
    const email = clampText((user.email || invite.email).toLowerCase(), VALIDATION_LIMITS.EMAIL_MAX);
    const fullName = clampText(
      customName?.trim() || invite.fullName || user.displayName || 'Guru',
      VALIDATION_LIMITS.NAME_MAX,
    );
    const nip = clampText(customNip?.trim() || invite.nip || '-', VALIDATION_LIMITS.NIP_MAX);

    const batch = writeBatch(db);
    batch.set(doc(db, 'teachers', uid), {
      uid,
      fullName,
      nip,
      role: invite.role,
      assignedClassIds: invite.assignedClassIds.slice(0, VALIDATION_LIMITS.MAX_ASSIGNED_CLASSES),
      assignedSubjectIds: invite.assignedSubjectIds.slice(0, VALIDATION_LIMITS.MAX_ASSIGNED_SUBJECTS),
      status: 'active',
      inviteId: invite.inviteId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'teachers', uid, 'private', 'contact'), {
      uid,
      email,
      phone: '',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'teacherInvites', invite.inviteId), {
      status: 'claimed',
      updatedAt: serverTimestamp(),
    });
    if (invite.role === 'admin') {
      batch.set(doc(db, 'admins', uid), {
        uid,
        email,
        createdAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `teachers/${uid}`);
    }
  }

  async function submitAccessRequest(payload: {
    fullName: string;
    nip: string;
    requestedRole: 'wali_kelas' | 'guru_mapel';
    note: string;
  }) {
    if (!user || !user.email) return;
    const uid = user.uid;
    try {
      await setDoc(doc(db, 'accessRequests', uid), {
        uid,
        email: clampText(user.email.toLowerCase(), VALIDATION_LIMITS.EMAIL_MAX),
        fullName: clampText(payload.fullName || user.displayName || 'Guru', VALIDATION_LIMITS.NAME_MAX),
        nip: clampText(payload.nip || '-', VALIDATION_LIMITS.NIP_MAX),
        requestedRole: payload.requestedRole,
        note: clampText(payload.note, VALIDATION_LIMITS.NOTE_MAX),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `accessRequests/${uid}`);
    }
  }

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        teacherProfile,
        profileLoading,
        pendingInvite,
        myAccessRequest,
        schoolConfig,
        authError,
        signInWithGoogle,
        logout,
        claimPendingInvite,
        submitAccessRequest,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebase() {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase harus digunakan di dalam FirebaseProvider.');
  }
  return ctx;
}
