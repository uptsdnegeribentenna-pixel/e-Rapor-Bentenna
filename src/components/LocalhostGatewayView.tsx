import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Globe,
  KeyRound,
  Laptop,
  LogOut,
  PlusCircle,
  PowerOff,
  RefreshCw,
  Share2,
  ShieldCheck,
  Terminal,
  WifiOff,
} from 'lucide-react';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../firebase';
import { useFirebase } from '../contexts/FirebaseContext';
import {
  buildStandaloneWindowsLauncher,
  isValidPublicHttpsUrl,
  isValidSchoolSlug,
  normalizeSchoolSlug,
} from '../lib/gatewayLauncher';
import { clampText } from '../lib/validation';
import { SchoolEmblem } from './SchoolEmblem';

export interface GatewayStatusResponse {
  exists?: boolean;
  schoolSlug?: string | null;
  adminClaimed: boolean;
  envPasscodeActive: boolean;
  schoolName: string;
  localPort: number;
  activeUrl: string | null;
  online: boolean;
  hasLauncher: boolean;
  lastHeartbeatAt: string | null;
  updatedAt: string | null;
}

interface FirestoreGatewayDoc {
  schoolName?: string;
  localPort?: number;
  activeUrl?: string;
  ownerUid?: string;
  schoolId?: string;
}

interface OwnedSchoolPortal {
  schoolId: string;
  schoolName: string;
  localPort: number;
  activeUrl: string;
}

interface LocalhostGatewayViewProps {
  onOpenCloudWorkspace: () => void;
}

const DEFAULT_GATEWAY_STATUS: GatewayStatusResponse = {
  exists: true,
  schoolSlug: null,
  adminClaimed: false,
  envPasscodeActive: false,
  schoolName: 'UPT SD Negeri Bentenna',
  localPort: 8535,
  activeUrl: null,
  online: false,
  hasLauncher: false,
  lastHeartbeatAt: null,
  updatedAt: null,
};

function readInitialSchoolSlug(): string | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('sekolah');
  if (!raw) return null;
  const normalized = normalizeSchoolSlug(raw);
  return isValidSchoolSlug(normalized) ? normalized : null;
}

export function LocalhostGatewayView({ onOpenCloudWorkspace }: LocalhostGatewayViewProps) {
  const { user, authReady, isAdmin, authError, signInWithGoogle, logout } = useFirebase();

  const [activeSchoolSlug, setActiveSchoolSlug] = useState<string | null>(() =>
    readInitialSchoolSlug(),
  );
  const [viewMode, setViewMode] = useState<'portal' | 'admin' | 'register'>('portal');
  const [backendMode, setBackendMode] = useState<'detecting' | 'express' | 'firestore'>('detecting');
  const [status, setStatus] = useState<GatewayStatusResponse | null>(null);
  const [portalOwnerUid, setPortalOwnerUid] = useState<string | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Express-mode admin auth token held strictly in memory (never localStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [claimSchoolName, setClaimSchoolName] = useState('UPT SD Negeri Bentenna');
  const [claimPort, setClaimPort] = useState(8535);
  const [authLoading, setAuthLoading] = useState(false);
  const [authErr, setAuthErr] = useState<string | null>(null);

  // Admin settings form
  const [editSchoolName, setEditSchoolName] = useState('');
  const [editPort, setEditPort] = useState(8535);
  const [manualUrlInput, setManualUrlInput] = useState('');
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  // Multi-school registration form
  const [regSchoolName, setRegSchoolName] = useState('');
  const [regSlug, setRegSlug] = useState('');
  const [regSlugEdited, setRegSlugEdited] = useState(false);
  const [regPort, setRegPort] = useState(8535);
  const [regPin, setRegPin] = useState('');
  const [regError, setRegError] = useState<string | null>(null);
  const [regSubmitting, setRegSubmitting] = useState(false);
  const [ownedPortals, setOwnedPortals] = useState<OwnedSchoolPortal[]>([]);

  const [copiedPortalUrl, setCopiedPortalUrl] = useState(false);
  const [copiedWa, setCopiedWa] = useState(false);
  const [copiedManualCmd, setCopiedManualCmd] = useState(false);
  const [copiedHost, setCopiedHost] = useState(false);
  const [copiedSlugId, setCopiedSlugId] = useState<string | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const portalUrl = activeSchoolSlug ? `${origin}/?sekolah=${activeSchoolSlug}` : origin;

  const applyFirestoreSnapshot = useCallback(
    (raw: FirestoreGatewayDoc | undefined, exists: boolean, slug: string | null) => {
      if (slug && !exists) {
        setPortalOwnerUid(null);
        setStatus({
          exists: false,
          schoolSlug: slug,
          adminClaimed: false,
          envPasscodeActive: false,
          schoolName: '',
          localPort: 8535,
          activeUrl: null,
          online: false,
          hasLauncher: false,
          lastHeartbeatAt: null,
          updatedAt: null,
        });
        return;
      }

      const cleanUrl =
        raw?.activeUrl && isValidPublicHttpsUrl(raw.activeUrl) ? raw.activeUrl.trim() : null;
      const nextPort =
        typeof raw?.localPort === 'number' &&
        Number.isInteger(raw.localPort) &&
        raw.localPort >= 80 &&
        raw.localPort <= 65535
          ? raw.localPort
          : 8535;
      const nextSchool =
        typeof raw?.schoolName === 'string' && raw.schoolName.trim().length >= 2
          ? raw.schoolName.trim()
          : slug
            ? slug
            : 'UPT SD Negeri Bentenna';

      setPortalOwnerUid(typeof raw?.ownerUid === 'string' ? raw.ownerUid : null);
      setStatus({
        exists: true,
        schoolSlug: slug,
        adminClaimed: true,
        envPasscodeActive: false,
        schoolName: nextSchool,
        localPort: nextPort,
        activeUrl: cleanUrl,
        online: Boolean(cleanUrl),
        hasLauncher: true,
        lastHeartbeatAt: null,
        updatedAt: null,
      });
      setEditSchoolName(nextSchool);
      setEditPort(nextPort);
      setManualUrlInput(cleanUrl || '');
    },
    [],
  );

  const fetchStatus = useCallback(
    async (isManual = false) => {
      if (isManual) setRefreshing(true);
      const endpoint = activeSchoolSlug
        ? `/api/gateway/status?school=${encodeURIComponent(activeSchoolSlug)}`
        : '/api/gateway/status';

      try {
        const res = await fetch(endpoint);
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          const data = (await res.json()) as GatewayStatusResponse;
          setBackendMode('express');
          setStatus(data);
          if (data.exists !== false) {
            setEditSchoolName(data.schoolName || '');
            setEditPort(data.localPort || 8535);
            setManualUrlInput(data.activeUrl || '');
          }
          return;
        }

        // Static / Vercel hosting where Express /api/gateway/* does not exist
        setBackendMode('firestore');
        const targetRef = activeSchoolSlug
          ? doc(db, 'schoolPortals', activeSchoolSlug)
          : doc(db, 'gatewayPublic', 'main');
        const snap = await getDoc(targetRef);
        applyFirestoreSnapshot(
          snap.exists() ? (snap.data() as FirestoreGatewayDoc) : undefined,
          snap.exists(),
          activeSchoolSlug,
        );
      } catch {
        try {
          setBackendMode('firestore');
          const targetRef = activeSchoolSlug
            ? doc(db, 'schoolPortals', activeSchoolSlug)
            : doc(db, 'gatewayPublic', 'main');
          const snap = await getDoc(targetRef);
          applyFirestoreSnapshot(
            snap.exists() ? (snap.data() as FirestoreGatewayDoc) : undefined,
            snap.exists(),
            activeSchoolSlug,
          );
        } catch {
          setStatus((prev) => prev ?? DEFAULT_GATEWAY_STATUS);
        }
      } finally {
        setLoadingStatus(false);
        if (isManual) setRefreshing(false);
      }
    },
    [activeSchoolSlug, applyFirestoreSnapshot],
  );

  useEffect(() => {
    setLoadingStatus(true);
    void fetchStatus(false);
  }, [fetchStatus]);

  useEffect(() => {
    if (backendMode === 'express') {
      const timer = setInterval(() => {
        void fetchStatus(false);
      }, 20_000);
      return () => clearInterval(timer);
    }
    if (backendMode === 'firestore') {
      const targetRef = activeSchoolSlug
        ? doc(db, 'schoolPortals', activeSchoolSlug)
        : doc(db, 'gatewayPublic', 'main');
      const unsub = onSnapshot(
        targetRef,
        (snap) => {
          applyFirestoreSnapshot(
            snap.exists() ? (snap.data() as FirestoreGatewayDoc) : undefined,
            snap.exists(),
            activeSchoolSlug,
          );
        },
        () => {
          // Ignore transient listener error
        },
      );
      return unsub;
    }
    return undefined;
  }, [backendMode, activeSchoolSlug, fetchStatus, applyFirestoreSnapshot]);

  // Subscribe to portals owned by the signed-in Google user (Firestore mode)
  useEffect(() => {
    if (backendMode !== 'firestore' || !authReady || !user) {
      setOwnedPortals([]);
      return undefined;
    }
    const q = query(
      collection(db, 'schoolPortals'),
      where('ownerUid', '==', user.uid),
      limit(20),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => {
          const data = d.data() as FirestoreGatewayDoc;
          return {
            schoolId: data.schoolId || d.id,
            schoolName: data.schoolName || d.id,
            localPort: typeof data.localPort === 'number' ? data.localPort : 8535,
            activeUrl: data.activeUrl || '',
          };
        });
        setOwnedPortals(list);
      },
      () => {
        setOwnedPortals([]);
      },
    );
    return unsub;
  }, [backendMode, authReady, user]);

  function switchSchoolPortal(
    nextSlug: string | null,
    nextView: 'portal' | 'admin' | 'register' = 'portal',
  ) {
    setActiveSchoolSlug(nextSlug);
    setAdminToken(null);
    setPinInput('');
    setAuthErr(null);
    setActionErr(null);
    setActionMsg(null);
    setPortalOwnerUid(null);
    setViewMode(nextView);

    if (typeof window !== 'undefined') {
      const nextUrl = nextSlug
        ? `${window.location.pathname}?sekolah=${encodeURIComponent(nextSlug)}`
        : window.location.pathname;
      window.history.replaceState(null, '', nextUrl);
    }
  }

  async function handleCopyPortalUrl() {
    try {
      await navigator.clipboard.writeText(portalUrl);
      setCopiedPortalUrl(true);
      setTimeout(() => setCopiedPortalUrl(false), 2000);
    } catch {
      // Ignore clipboard error
    }
  }

  async function handleCopyWhatsApp() {
    const school = status?.schoolName || 'Sekolah';
    const text = `Yth. Bapak/Ibu Guru ${school},\n\nUntuk membuka dan menginput nilai e-Rapor dari rumah atau perangkat masing-masing (tanpa instalasi aplikasi), cukup klik satu tautan berikut:\n${portalUrl}\n\nKemudian klik tombol "Buka Aplikasi e-Rapor Sekarang" dan login menggunakan akun e-Rapor Anda seperti biasa.`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedWa(true);
      setTimeout(() => setCopiedWa(false), 2500);
    } catch {
      // Ignore
    }
  }

  async function parseApiResponse<T>(res: Response): Promise<{ data: T | null; rawText: string }> {
    const rawText = await res.text();
    try {
      return { data: JSON.parse(rawText) as T, rawText };
    } catch {
      return { data: null, rawText };
    }
  }

  async function handleClaimAdmin(e: React.FormEvent) {
    e.preventDefault();
    setAuthLoading(true);
    setAuthErr(null);
    try {
      const res = await fetch('/api/gateway/claim-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          passcode: pinInput,
          schoolName: claimSchoolName,
          localPort: claimPort,
        }),
      });
      const { data } = await parseApiResponse<{ sessionToken?: string; error?: string }>(res);
      if (!res.ok || !data?.sessionToken) {
        setAuthErr(
          data?.error || `Server merespons status ${res.status}. Muat ulang halaman lalu coba lagi.`,
        );
        void fetchStatus(false);
        return;
      }
      setAdminToken(data.sessionToken);
      setPinInput('');
      setEditSchoolName(claimSchoolName);
      setEditPort(claimPort);
      await fetchStatus(false);
    } catch (err) {
      const detail = err instanceof Error ? ` (${err.message})` : '';
      setAuthErr(`Tidak dapat terhubung ke server${detail}. Coba muat ulang halaman.`);
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleAdminLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthLoading(true);
    setAuthErr(null);
    try {
      const res = await fetch('/api/gateway/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          passcode: pinInput,
          ...(activeSchoolSlug ? { school: activeSchoolSlug } : {}),
        }),
      });
      const { data } = await parseApiResponse<{ sessionToken?: string; error?: string }>(res);
      if (!res.ok || !data?.sessionToken) {
        setAuthErr(
          data?.error || `Server merespons status ${res.status}. Muat ulang halaman lalu coba lagi.`,
        );
        void fetchStatus(false);
        return;
      }
      setAdminToken(data.sessionToken);
      setPinInput('');
    } catch (err) {
      const detail = err instanceof Error ? ` (${err.message})` : '';
      setAuthErr(`Tidak dapat terhubung ke server${detail}. Coba muat ulang halaman.`);
    } finally {
      setAuthLoading(false);
    }
  }

  async function writeFirestoreGateway(params: {
    schoolName: string;
    localPort: number;
    activeUrl: string;
  }) {
    if (!user) {
      throw new Error('Silakan masuk dengan akun Google Admin terlebih dahulu.');
    }
    const cleanSchool = clampText(params.schoolName, 140);
    if (cleanSchool.length < 2) {
      throw new Error('Nama sekolah minimal 2 karakter.');
    }
    const portNum = Math.round(Number(params.localPort));
    if (!Number.isInteger(portNum) || portNum < 80 || portNum > 65535) {
      throw new Error('Nomor port lokal harus antara 80 sampai 65535.');
    }
    const cleanUrl = params.activeUrl.trim().replace(/\/+$/, '');
    if (cleanUrl && !isValidPublicHttpsUrl(cleanUrl)) {
      throw new Error(
        'URL tunnel harus menggunakan HTTPS publik yang valid (contoh: https://nama-tunnel.trycloudflare.com).',
      );
    }

    if (activeSchoolSlug) {
      await updateDoc(doc(db, 'schoolPortals', activeSchoolSlug), {
        schoolName: cleanSchool,
        localPort: portNum,
        activeUrl: cleanUrl,
        updatedAt: serverTimestamp(),
      });
      return;
    }

    await setDoc(doc(db, 'gatewayPublic', 'main'), {
      schoolName: cleanSchool,
      localPort: portNum,
      activeUrl: cleanUrl,
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    });
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setBusyAction(true);
    setActionErr(null);
    setActionMsg(null);
    try {
      if (backendMode === 'firestore') {
        await writeFirestoreGateway({
          schoolName: editSchoolName,
          localPort: editPort,
          activeUrl: status?.activeUrl || '',
        });
        setActionMsg('Pengaturan nama sekolah dan port lokal berhasil disimpan ke cloud.');
        return;
      }

      if (!adminToken) return;
      const res = await fetch('/api/gateway/settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          schoolName: editSchoolName,
          localPort: Number(editPort),
          ...(activeSchoolSlug ? { school: activeSchoolSlug } : {}),
        }),
      });
      const { data } = await parseApiResponse<{ error?: string }>(res);
      if (!res.ok) {
        setActionErr(data?.error || `Gagal menyimpan pengaturan (status ${res.status}).`);
        return;
      }
      setActionMsg('Pengaturan nama sekolah dan port lokal berhasil disimpan.');
      await fetchStatus(false);
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setBusyAction(false);
    }
  }

  function triggerFileDownload(fileName: string, content: string, mimeType: string) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function handleDownloadLauncher(kind: 'bat' | 'ps1' = 'bat') {
    setBusyAction(true);
    setActionErr(null);
    setActionMsg(null);
    try {
      if (backendMode === 'firestore') {
        const port = status?.localPort ?? editPort;
        const generated = buildStandaloneWindowsLauncher(port, activeSchoolSlug);
        if (kind === 'ps1') {
          triggerFileDownload(generated.psName, generated.psContent, 'text/plain;charset=utf-8');
          setActionMsg(
            `Skrip ${generated.psName} diunduh. Klik kanan -> "Run with PowerShell", lalu tempel (Ctrl+V) URL yang muncul ke Langkah 03.`,
          );
        } else {
          triggerFileDownload(generated.batName, generated.batContent, 'application/x-bat');
          setActionMsg(
            `File ${generated.batName} diunduh. Jalankan di laptop admin, lalu tempel (Ctrl+V) alamat https://... yang muncul ke Langkah 03 di bawah.`,
          );
        }
        return;
      }

      if (!adminToken) return;
      const res = await fetch('/api/gateway/create-launcher', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(activeSchoolSlug ? { school: activeSchoolSlug } : {}),
      });
      const { data } = await parseApiResponse<{
        fileName?: string;
        content?: string;
        psFileName?: string;
        psContent?: string;
        error?: string;
      }>(res);
      if (!res.ok || !data?.content || !data?.fileName) {
        setActionErr(data?.error || `Gagal membuat file launcher (status ${res.status}).`);
        return;
      }

      if (kind === 'ps1' && data.psFileName && data.psContent) {
        triggerFileDownload(data.psFileName, data.psContent, 'text/plain;charset=utf-8');
        setActionMsg(
          `Skrip ${data.psFileName} berhasil diunduh. Klik kanan file tersebut lalu pilih "Run with PowerShell" di laptop admin.`,
        );
      } else {
        triggerFileDownload(data.fileName, data.content, 'application/x-bat');
        setActionMsg(
          `File ${data.fileName} berhasil diunduh. Jalankan file tersebut di laptop admin yang memiliki http://localhost:${status?.localPort ?? editPort}/`,
        );
      }
      await fetchStatus(false);
    } catch (err) {
      const detail = err instanceof Error ? ` (${err.message})` : '';
      setActionErr(`Gagal mengunduh file launcher${detail}.`);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleCopyManualCommand() {
    const port = status?.localPort ?? editPort;
    const cmd = `cloudflared tunnel --url http://localhost:${port} --http-host-header localhost:${port}`;
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedManualCmd(true);
      setTimeout(() => setCopiedManualCmd(false), 2200);
    } catch {
      // Ignore clipboard error
    }
  }

  async function handleManualUrl(nextUrl: string | null) {
    setBusyAction(true);
    setActionErr(null);
    setActionMsg(null);
    try {
      if (backendMode === 'firestore') {
        await writeFirestoreGateway({
          schoolName: editSchoolName || status?.schoolName || 'Sekolah',
          localPort: editPort || status?.localPort || 8535,
          activeUrl: nextUrl || '',
        });
        if (!nextUrl) {
          setManualUrlInput('');
          setActionMsg('Akses publik e-Rapor dimatikan (Offline).');
        } else {
          setActionMsg('URL koneksi e-Rapor berhasil disimpan dan langsung aktif untuk guru.');
        }
        return;
      }

      if (!adminToken) return;
      const res = await fetch('/api/gateway/manual-url', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          activeUrl: nextUrl,
          ...(activeSchoolSlug ? { school: activeSchoolSlug } : {}),
        }),
      });
      const { data } = await parseApiResponse<{ error?: string; activeUrl?: string | null }>(res);
      if (!res.ok) {
        setActionErr(data?.error || `Gagal memperbarui URL tunnel (status ${res.status}).`);
        return;
      }
      if (!nextUrl) {
        setManualUrlInput('');
        setActionMsg('Akses publik e-Rapor dimatikan (Offline).');
      } else {
        setActionMsg('URL koneksi e-Rapor berhasil diperbarui dan aktif untuk guru.');
      }
      await fetchStatus(false);
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Gagal memperbarui URL tunnel.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleRegisterSchool(e: React.FormEvent) {
    e.preventDefault();
    setRegSubmitting(true);
    setRegError(null);
    try {
      const cleanName = clampText(regSchoolName, 140);
      if (cleanName.length < 2) {
        setRegError('Nama sekolah minimal 2 karakter.');
        return;
      }
      const cleanSlug = normalizeSchoolSlug(regSlug);
      if (!isValidSchoolSlug(cleanSlug)) {
        setRegError(
          'Kode URL sekolah harus 3-48 karakter huruf kecil, angka, atau tanda hubung (contoh: 40301234 atau sdn-01-contoh).',
        );
        return;
      }
      const portNum = Math.round(Number(regPort));
      if (!Number.isInteger(portNum) || portNum < 80 || portNum > 65535) {
        setRegError('Nomor port lokal harus antara 80 sampai 65535.');
        return;
      }

      if (backendMode === 'firestore') {
        if (!user) {
          setRegError('Silakan masuk dengan akun Google sekolah terlebih dahulu.');
          return;
        }
        const docRef = doc(db, 'schoolPortals', cleanSlug);
        const existingSnap = await getDoc(docRef);
        if (existingSnap.exists()) {
          setRegError(
            `Kode "${cleanSlug}" sudah dipakai sekolah lain. Silakan tambahkan nama kota atau gunakan NPSN sekolah Anda.`,
          );
          return;
        }

        await setDoc(docRef, {
          schoolId: cleanSlug,
          schoolName: cleanName,
          localPort: portNum,
          activeUrl: '',
          ownerUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        setRegSchoolName('');
        setRegSlug('');
        setRegSlugEdited(false);
        switchSchoolPortal(cleanSlug, 'admin');
        setActionMsg(
          `Portal untuk ${cleanName} berhasil dibuat! Unduh file .bat di Langkah 02 untuk menghubungkan laptop server Anda.`,
        );
        return;
      }

      // Express mode multi-school registration
      const res = await fetch('/api/gateway/register-school', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolSlug: cleanSlug,
          schoolName: cleanName,
          localPort: portNum,
          passcode: regPin,
        }),
      });
      const { data } = await parseApiResponse<{
        ok?: boolean;
        schoolSlug?: string;
        sessionToken?: string;
        error?: string;
      }>(res);
      if (!res.ok || !data?.sessionToken || !data.schoolSlug) {
        setRegError(data?.error || `Gagal mendaftarkan sekolah (status ${res.status}).`);
        return;
      }
      setRegSchoolName('');
      setRegSlug('');
      setRegSlugEdited(false);
      setRegPin('');
      switchSchoolPortal(data.schoolSlug, 'admin');
      setAdminToken(data.sessionToken);
      setActionMsg(
        `Portal untuk ${cleanName} berhasil dibuat! Unduh file .bat di Langkah 02 untuk menghubungkan laptop server Anda.`,
      );
    } catch (err) {
      setRegError(err instanceof Error ? err.message : 'Gagal mendaftarkan portal sekolah.');
    } finally {
      setRegSubmitting(false);
    }
  }

  const safeActiveUrl =
    status?.activeUrl && status.activeUrl.startsWith('https://') ? status.activeUrl : null;

  const isPortalMissing = Boolean(activeSchoolSlug && status && status.exists === false);

  const isAdminAuthenticated =
    backendMode === 'firestore'
      ? activeSchoolSlug
        ? Boolean(user && !isPortalMissing && portalOwnerUid === user.uid)
        : Boolean(user && isAdmin)
      : Boolean(adminToken);

  const renderDomainWarning = () => {
    if (!authError) return null;
    if (authError.startsWith('UNAUTHORIZED_DOMAIN::')) {
      return (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-950 space-y-2.5">
          <p className="font-semibold">
            Domain ini belum diizinkan di Firebase Authentication
          </p>
          <p className="text-xs text-amber-900 leading-relaxed">
            Buka Firebase Console &rarr; <strong>Authentication</strong> &rarr;{' '}
            <strong>Settings</strong> &rarr; <strong>Authorized domains</strong> &rarr;{' '}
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
      );
    }
    return (
      <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800">
        {authError}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Strict 3-Zone Top Bar */}
      <header className="w-full bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setViewMode('portal')}
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            <SchoolEmblem className="w-7 h-7 text-teal-700" />
            <span>RaporKita</span>
          </button>

          <nav className="flex flex-wrap items-center gap-5 sm:gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => setViewMode('portal')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                viewMode === 'portal'
                  ? 'text-teal-800 font-semibold underline underline-offset-8 decoration-2'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Portal Guru
            </button>
            <button
              type="button"
              onClick={() => setViewMode('admin')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                viewMode === 'admin'
                  ? 'text-teal-800 font-semibold underline underline-offset-8 decoration-2'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Panel Admin
            </button>
            <button
              type="button"
              onClick={() => setViewMode('register')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                viewMode === 'register'
                  ? 'text-teal-800 font-semibold underline underline-offset-8 decoration-2'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Daftarkan Sekolah
            </button>
            <button
              type="button"
              onClick={onOpenCloudWorkspace}
              className="text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0 transition-colors"
            >
              Rapor Cloud
            </button>
          </nav>

          <button
            type="button"
            onClick={() => void handleCopyPortalUrl()}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {copiedPortalUrl ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copiedPortalUrl ? 'URL Disalin' : 'Salin URL'}
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 lg:py-14">
        {activeSchoolSlug && viewMode !== 'register' && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <span className="font-mono">
              Portal Sekolah: <strong className="text-slate-900">{activeSchoolSlug}</strong>
            </span>
            <button
              type="button"
              onClick={() => switchSchoolPortal(null, 'portal')}
              className="inline-flex items-center gap-1.5 text-teal-800 hover:text-teal-900 font-medium whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Kembali ke Portal Utama
            </button>
          </div>
        )}

        {viewMode === 'register' ? (
          /* MULTI-SCHOOL REGISTRATION VIEW */
          <div className="max-w-3xl mx-auto space-y-6">
            <div>
              <p className="text-xs font-medium text-slate-500">
                Portal Multi-Sekolah · Gratis Tanpa Instalasi di Laptop Guru
              </p>
              <h1 className="text-2xl font-bold text-slate-900 mt-1">
                Daftarkan Portal e-Rapor Sekolah Lain
              </h1>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                Sekolah lain dapat membuat satu alamat tetap khusus milik sekolahnya sendiri untuk
                menghubungkan e-Rapor lokal mereka ke semua guru tanpa mengganggu portal sekolah
                lain.
              </p>
            </div>

            {backendMode === 'detecting' ? (
              <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-500">
                Memeriksa koneksi server portal...
              </div>
            ) : backendMode === 'firestore' && !user ? (
              <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5 max-w-xl">
                <div className="flex items-start gap-3 pb-4 border-b border-slate-200">
                  <Building2 className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Masuk dengan Akun Google Sekolah Anda
                    </h2>
                    <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                      Akun Google ini hanya digunakan sebagai kunci admin agar tidak ada pihak lain
                      yang bisa mengubah URL e-Rapor sekolah Anda.
                    </p>
                  </div>
                </div>

                {renderDomainWarning()}

                <button
                  type="button"
                  disabled={!authReady}
                  onClick={() => void signInWithGoogle()}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors"
                >
                  Masuk dengan Akun Google Sekolah
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <>
                {backendMode === 'firestore' && user && (
                  <div className="bg-white border border-slate-200 rounded-xl p-4 sm:px-6 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-sm text-slate-700">
                      Masuk sebagai <strong className="text-slate-900">{user.email}</strong>
                    </div>
                    <button
                      type="button"
                      onClick={() => void logout()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-medium rounded-lg whitespace-nowrap"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Ganti Akun
                    </button>
                  </div>
                )}

                {backendMode === 'firestore' && ownedPortals.length > 0 && (
                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <div className="pb-3 border-b border-slate-200">
                      <h2 className="text-base font-bold text-slate-900">
                        Portal Sekolah yang Anda Kelola
                      </h2>
                    </div>

                    <div className="divide-y divide-slate-200">
                      {ownedPortals.map((item) => {
                        const itemUrl = `${origin}/?sekolah=${item.schoolId}`;
                        return (
                          <div
                            key={item.schoolId}
                            className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900 truncate">
                                {item.schoolName}
                              </p>
                              <p className="text-xs font-mono text-slate-500 truncate">
                                {itemUrl} · Port {item.localPort}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => switchSchoolPortal(item.schoolId, 'portal')}
                                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium rounded-md whitespace-nowrap"
                              >
                                Buka Portal
                              </button>
                              <button
                                type="button"
                                onClick={() => switchSchoolPortal(item.schoolId, 'admin')}
                                className="px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-md whitespace-nowrap"
                              >
                                Kelola Admin
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await navigator.clipboard.writeText(itemUrl);
                                  setCopiedSlugId(item.schoolId);
                                  setTimeout(() => setCopiedSlugId(null), 2000);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-medium rounded-md whitespace-nowrap"
                              >
                                {copiedSlugId === item.schoolId ? (
                                  <Check className="w-3.5 h-3.5 text-teal-700" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                                {copiedSlugId === item.schoolId ? 'Disalin' : 'Salin'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <form
                  onSubmit={handleRegisterSchool}
                  className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5"
                >
                  <div className="flex items-start gap-3 pb-4 border-b border-slate-200">
                    <PlusCircle className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        Buat Portal Sekolah Baru
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Setelah dibuat, Anda langsung mendapat URL tetap dan file{' '}
                        <code className="font-mono">.bat</code> khusus sekolah ini.
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      Nama Sekolah
                    </label>
                    <input
                      type="text"
                      required
                      value={regSchoolName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setRegSchoolName(val);
                        if (!regSlugEdited) {
                          setRegSlug(normalizeSchoolSlug(val));
                        }
                      }}
                      placeholder="Contoh: SD Negeri 01 Harapan"
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-600 mb-1.5">
                        Kode URL Sekolah / NPSN (huruf kecil, angka, tanda hubung)
                      </label>
                      <input
                        type="text"
                        required
                        value={regSlug}
                        onChange={(e) => {
                          setRegSlugEdited(true);
                          setRegSlug(normalizeSchoolSlug(e.target.value));
                        }}
                        placeholder="Contoh: 40301234 atau sdn-01-harapan"
                        className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                      />
                      <p className="text-[11px] font-mono text-slate-500 mt-1.5 truncate">
                        Pratinjau URL Tetap Guru: {origin}/?sekolah={regSlug || 'kode-sekolah'}
                      </p>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1.5">
                        Port e-Rapor Lokal
                      </label>
                      <input
                        type="number"
                        required
                        min={80}
                        max={65535}
                        value={regPort}
                        onChange={(e) => setRegPort(Number(e.target.value))}
                        className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-slate-500">Pilih cepat port:</span>
                    <button
                      type="button"
                      onClick={() => setRegPort(8535)}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md font-mono"
                    >
                      8535 (e-Rapor SD)
                    </button>
                    <button
                      type="button"
                      onClick={() => setRegPort(8154)}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md font-mono"
                    >
                      8154 (e-Rapor SMP/SMA)
                    </button>
                    <button
                      type="button"
                      onClick={() => setRegPort(5774)}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md font-mono"
                    >
                      5774 (Dapodik)
                    </button>
                  </div>

                  {backendMode === 'express' && (
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1.5">
                        Buat PIN Admin Sekolah (minimal 4 karakter)
                      </label>
                      <input
                        type="password"
                        required
                        minLength={4}
                        value={regPin}
                        onChange={(e) => setRegPin(e.target.value)}
                        placeholder="Masukkan PIN khusus admin sekolah ini..."
                        className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                      />
                    </div>
                  )}

                  {regError && (
                    <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5">
                      {regError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={regSubmitting}
                    className="w-full py-3 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors"
                  >
                    {regSubmitting ? 'Membuat Portal Sekolah...' : 'Buat Portal Sekolah Sekarang'}
                  </button>
                </form>
              </>
            )}
          </div>
        ) : isPortalMissing ? (
          /* MISSING SCHOOL PORTAL NOTICE */
          <div className="max-w-xl mx-auto bg-white border border-slate-200 rounded-xl p-8 space-y-5">
            <div className="space-y-2">
              <p className="text-xs font-mono text-amber-800">Kode: {activeSchoolSlug}</p>
              <h1 className="text-xl font-bold text-slate-900">
                Portal Sekolah Belum Terdaftar
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                Alamat <code className="font-mono text-slate-800">?sekolah={activeSchoolSlug}</code>{' '}
                belum didaftarkan oleh admin sekolahnya. Jika Anda adalah operator sekolah ini,
                silakan daftarkan sekarang agar link ini aktif.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  if (activeSchoolSlug) {
                    setRegSlug(activeSchoolSlug);
                    setRegSlugEdited(true);
                  }
                  setViewMode('register');
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg whitespace-nowrap"
              >
                Daftarkan Sekolah Ini
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => switchSchoolPortal(null, 'portal')}
                className="px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-sm font-medium rounded-lg whitespace-nowrap"
              >
                Kembali ke Portal Utama
              </button>
            </div>
          </div>
        ) : viewMode === 'portal' ? (
          <div className="space-y-10">
            {/* Hero Portal Split */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-8 flex flex-col justify-between space-y-6">
                <div className="space-y-4">
                  <p className="text-xs font-medium text-slate-500">
                    {status?.schoolName || 'UPT SD Negeri Bentenna'} · Pintu Masuk e-Rapor Online
                  </p>
                  <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight leading-[1.15] text-balance">
                    Akses e-Rapor Laptop Admin dari Mana Saja dalam Satu Klik
                  </h1>
                  <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
                    Guru dapat langsung membuka dan menginput nilai ke server e-Rapor laptop admin (
                    <span className="font-mono text-slate-800">
                      localhost:{status?.localPort ?? 8535}
                    </span>
                    ) dari rumah atau jaringan internet mana pun tanpa menginstal aplikasi.
                  </p>
                </div>

                {/* Live Server Status Box */}
                <div className="pt-4 border-t border-slate-200 space-y-5">
                  {loadingStatus ? (
                    <p className="text-sm text-slate-500">Memeriksa status server laptop admin...</p>
                  ) : safeActiveUrl && status?.online ? (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-2.5 text-sm font-semibold text-teal-800">
                          <CheckCircle2 className="w-5 h-5 text-teal-700 shrink-0" />
                          <span>Server e-Rapor Laptop Admin Aktif &amp; Siap Diakses</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void fetchStatus(true)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                          Cek Ulang
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <a
                          href={safeActiveUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2.5 px-6 py-3.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
                        >
                          Buka Aplikasi e-Rapor Sekarang
                          <ExternalLink className="w-4 h-4" />
                        </a>
                        <button
                          type="button"
                          onClick={() => void handleCopyWhatsApp()}
                          className="inline-flex items-center gap-2 px-4 py-3.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-sm font-medium rounded-lg transition-colors whitespace-nowrap"
                        >
                          {copiedWa ? (
                            <Check className="w-4 h-4 text-teal-700" />
                          ) : (
                            <Share2 className="w-4 h-4" />
                          )}
                          {copiedWa ? 'Pesan WA Disalin' : 'Bagikan ke Grup WA Guru'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-2.5 text-sm font-semibold text-amber-800">
                          <WifiOff className="w-5 h-5 text-amber-700 shrink-0" />
                          <span>
                            {safeActiveUrl
                              ? 'Server Laptop Admin Sedang Tidak Merespons'
                              : 'Laptop Admin Belum Mengaktifkan Penghubung Online'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void fetchStatus(true)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                          Segarkan
                        </button>
                      </div>

                      <p className="text-sm text-slate-600 leading-relaxed">
                        Pastikan laptop admin menyala, aplikasi e-Rapor di{' '}
                        <code className="font-mono text-slate-800">
                          http://localhost:{status?.localPort ?? 8535}/
                        </code>{' '}
                        sedang berjalan, dan file launcher <code className="font-mono">.bat</code>{' '}
                        sudah dijalankan.
                      </p>

                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setViewMode('admin')}
                          className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
                        >
                          Buka Panel Admin Laptop
                          <ArrowRight className="w-4 h-4" />
                        </button>
                        {safeActiveUrl && (
                          <a
                            href={safeActiveUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-sm font-medium rounded-lg whitespace-nowrap"
                          >
                            Coba Buka Tautan Terakhir
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: How it works for teachers */}
              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-7 flex flex-col justify-between">
                <div className="pb-4 border-b border-slate-200">
                  <p className="text-xs font-medium text-slate-500">Panduan untuk Guru</p>
                  <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                    3 Langkah Pengisian Nilai Online
                  </h2>
                </div>

                <div className="divide-y divide-slate-200 my-1">
                  <div className="py-4 flex items-start gap-3.5">
                    <Globe className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        01. Buka Satu Tautan Tetap Ini
                      </h3>
                      <p className="text-sm text-slate-600 mt-0.5">
                        Guru cukup menyimpan URL portal ini. Tidak perlu berganti link setiap kali
                        laptop admin dinyalakan ulang.
                      </p>
                    </div>
                  </div>
                  <div className="py-4 flex items-start gap-3.5">
                    <Laptop className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        02. Bebas Beda Jaringan Wi-Fi
                      </h3>
                      <p className="text-sm text-slate-600 mt-0.5">
                        Terhubung dari Wi-Fi rumah, tethering HP, atau jaringan sekolah mana saja
                        tanpa instalasi aplikasi e-Rapor di laptop guru.
                      </p>
                    </div>
                  </div>
                  <div className="py-4 flex items-start gap-3.5">
                    <ShieldCheck className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        03. Login Akun e-Rapor Seperti Biasa
                      </h3>
                      <p className="text-sm text-slate-600 mt-0.5">
                        Semua nilai langsung tersimpan ke database e-Rapor yang ada di laptop admin.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-3 text-xs text-slate-500">
                  <span className="font-mono truncate">URL Tetap: {portalUrl}</span>
                  <button
                    type="button"
                    onClick={() => setViewMode('register')}
                    className="text-teal-700 hover:text-teal-800 font-semibold whitespace-nowrap shrink-0"
                  >
                    Sekolah lain? Daftar →
                  </button>
                </div>
              </div>
            </section>
          </div>
        ) : (
          /* ADMIN PANEL VIEW */
          <div className="max-w-3xl mx-auto space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Pengaturan Laptop Admin · {status?.schoolName || 'Sekolah'} · Port Lokal{' '}
                  {status?.localPort ?? 8535}
                </p>
                <h1 className="text-2xl font-bold text-slate-900 mt-1">
                  Hubungkan e-Rapor Localhost ke Portal Online
                </h1>
              </div>

              {isAdminAuthenticated && (
                <button
                  type="button"
                  onClick={() => {
                    if (backendMode === 'firestore') {
                      void logout();
                    } else {
                      setAdminToken(null);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-medium rounded-lg whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Keluar Panel Admin
                </button>
              )}
            </div>

            {!isAdminAuthenticated ? (
              backendMode === 'detecting' ? (
                <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-500">
                  Memeriksa koneksi server portal...
                </div>
              ) : backendMode === 'firestore' ? (
                /* Static-hosting / Vercel Google Admin Auth Card */
                <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5 max-w-xl">
                  <div className="flex items-start gap-3 pb-4 border-b border-slate-200">
                    <KeyRound className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        Masuk Panel Admin Sekolah (Mode Cloud)
                      </h2>
                      <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                        {activeSchoolSlug
                          ? `Masuk menggunakan akun Google pendaftar portal "${status?.schoolName || activeSchoolSlug}" untuk mengatur port dan mengaktifkan tautan tunnel.`
                          : 'Portal ini aktif di hosting statis. Masuk menggunakan akun Google Admin Sekolah untuk menyimpan pengaturan port dan tautan tunnel aktif untuk guru.'}
                      </p>
                    </div>
                  </div>

                  {user &&
                    ((activeSchoolSlug && portalOwnerUid !== user.uid) ||
                      (!activeSchoolSlug && !isAdmin)) && (
                      <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800 space-y-2">
                        <p>
                          Akun <strong>{user.email}</strong> tidak terdaftar sebagai pemilik/admin
                          portal sekolah ini. Silakan keluar lalu masuk menggunakan akun Google admin
                          sekolah yang benar, atau daftarkan portal sekolah Anda sendiri.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => void logout()}
                            className="px-3 py-1.5 bg-white border border-rose-300 text-rose-800 text-xs font-semibold rounded-md"
                          >
                            Ganti Akun Google
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewMode('register')}
                            className="px-3 py-1.5 bg-slate-900 text-white text-xs font-semibold rounded-md"
                          >
                            Daftarkan Sekolah Anda
                          </button>
                        </div>
                      </div>
                    )}

                  {renderDomainWarning()}

                  {!user && (
                    <button
                      type="button"
                      disabled={!authReady}
                      onClick={() => void signInWithGoogle()}
                      className="w-full inline-flex items-center justify-center gap-2 py-3 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors"
                    >
                      Masuk dengan Akun Google Admin
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ) : !activeSchoolSlug &&
                status &&
                !status.adminClaimed &&
                !status.envPasscodeActive ? (
                /* Express First-run Admin PIN claim form */
                <form
                  onSubmit={handleClaimAdmin}
                  className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5"
                >
                  <div className="flex items-start gap-3 pb-4 border-b border-slate-200">
                    <KeyRound className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        Buat PIN Admin Sekolah (Penyiapan Pertama)
                      </h2>
                      <p className="text-sm text-slate-600 mt-0.5">
                        PIN ini menjaga agar hanya Operator/Admin sekolah yang dapat mengubah port
                        dan mengunduh script penghubung laptop admin.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1.5">
                        Nama Sekolah
                      </label>
                      <input
                        type="text"
                        required
                        value={claimSchoolName}
                        onChange={(e) => setClaimSchoolName(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1.5">
                        Port Aplikasi e-Rapor di Laptop Admin
                      </label>
                      <input
                        type="number"
                        required
                        min={80}
                        max={65535}
                        value={claimPort}
                        onChange={(e) => setClaimPort(Number(e.target.value))}
                        className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      Buat PIN / Kata Sandi Admin (minimal 4 karakter)
                    </label>
                    <input
                      type="password"
                      required
                      minLength={4}
                      value={pinInput}
                      onChange={(e) => setPinInput(e.target.value)}
                      placeholder="Masukkan PIN Admin baru..."
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                  </div>

                  {authErr && (
                    <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5">
                      {authErr}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full py-3 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors"
                  >
                    {authLoading ? 'Menyimpan...' : 'Simpan PIN Admin & Lanjutkan'}
                  </button>
                </form>
              ) : (
                /* Express Standard Admin PIN Login */
                <form
                  onSubmit={handleAdminLogin}
                  className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5 max-w-md"
                >
                  <div className="flex items-center gap-2.5">
                    <KeyRound className="w-5 h-5 text-teal-700" />
                    <h2 className="text-base font-bold text-slate-900">Masuk Panel Admin Laptop</h2>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      PIN / Kata Sandi Admin
                    </label>
                    <input
                      type="password"
                      required
                      value={pinInput}
                      onChange={(e) => setPinInput(e.target.value)}
                      placeholder="Masukkan PIN Admin..."
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                  </div>
                  {authErr && (
                    <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5">
                      {authErr}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full py-2.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors"
                  >
                    {authLoading ? 'Memeriksa...' : 'Buka Panel Admin'}
                  </button>
                </form>
              )
            ) : (
              /* Authenticated Admin Controls */
              <div className="space-y-6">
                {actionMsg && (
                  <div className="p-3.5 rounded-xl bg-teal-50 border border-teal-200 text-sm text-teal-900 flex items-center gap-2">
                    <Check className="w-4 h-4 text-teal-700 shrink-0" />
                    <span>{actionMsg}</span>
                  </div>
                )}

                {actionErr && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
                    {actionErr}
                  </div>
                )}

                {/* Step 1: Local Port & School Name */}
                <form
                  onSubmit={handleSaveSettings}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                >
                  <div className="pb-3 border-b border-slate-200">
                    <h2 className="text-base font-bold text-slate-900">
                      01. Alamat Aplikasi Lokal di Laptop Admin
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Sesuaikan nomor port dengan URL localhost di laptop Anda (contoh:{' '}
                      <code>http://localhost:8535/</code> berarti port <code>8535</code>)
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Nama Sekolah
                      </label>
                      <input
                        type="text"
                        required
                        value={editSchoolName}
                        onChange={(e) => setEditSchoolName(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Port Localhost
                      </label>
                      <input
                        type="number"
                        required
                        min={80}
                        max={65535}
                        value={editPort}
                        onChange={(e) => setEditPort(Number(e.target.value))}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-slate-500">Pilih cepat:</span>
                      <button
                        type="button"
                        onClick={() => setEditPort(8535)}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md font-mono"
                      >
                        8535 (e-Rapor SD)
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditPort(8154)}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md font-mono"
                      >
                        8154 (e-Rapor SMP/SMA)
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditPort(5774)}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md font-mono"
                      >
                        5774 (Dapodik)
                      </button>
                    </div>
                    <button
                      type="submit"
                      disabled={busyAction}
                      className="px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg"
                    >
                      Simpan Port &amp; Nama
                    </button>
                  </div>
                </form>

                {/* Step 2: 1-Click Windows Launcher Download */}
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div className="pb-3 border-b border-slate-200">
                    <h2 className="text-base font-bold text-slate-900">
                      02. Jalankan Penghubung Otomatis di Laptop Admin (Windows)
                    </h2>
                    <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                      Unduh file <code className="font-mono">.bat</code> di bawah ini dan simpan di
                      Desktop laptop admin. Setiap kali Anda ingin membuka akses e-Rapor agar guru
                      lain bisa menginput dari rumah, cukup klik dua kali file tersebut.
                    </p>
                  </div>

                  <ol className="list-decimal list-inside space-y-2 text-sm text-slate-700">
                    <li>
                      Pastikan aplikasi e-Rapor di{' '}
                      <code className="font-mono text-slate-900">
                        http://localhost:{status?.localPort ?? editPort}/
                      </code>{' '}
                      sedang aktif di laptop admin.
                    </li>
                    <li>
                      Klik tombol <strong>Buat &amp; Unduh Launcher (.bat)</strong> lalu jalankan
                      file tersebut di laptop admin (script otomatis mengunduh{' '}
                      <code className="font-mono">cloudflared</code> resmi dari Cloudflare tanpa
                      perlu akun).
                    </li>
                    <li>
                      {backendMode === 'firestore' ? (
                        <>
                          Alamat <code className="font-mono">https://...trycloudflare.com</code>{' '}
                          akan otomatis tersalin ke clipboard Windows. Tempel (<kbd>Ctrl+V</kbd>) di{' '}
                          <strong>Langkah 03</strong> lalu klik <strong>Simpan URL</strong>.
                        </>
                      ) : (
                        <>
                          Portal Guru di URL tetap{' '}
                          <code className="font-mono text-teal-800">{portalUrl}</code> akan otomatis
                          berstatus <strong>Online</strong> dalam beberapa detik.
                        </>
                      )}
                    </li>
                  </ol>

                  <div className="pt-2 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleDownloadLauncher('bat')}
                      className="inline-flex items-center gap-2 px-5 py-3 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Download className="w-4 h-4" />
                      Buat &amp; Unduh Launcher Windows (.bat)
                    </button>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleDownloadLauncher('ps1')}
                      className="inline-flex items-center gap-2 px-4 py-3 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 border border-slate-200 text-sm font-medium rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Terminal className="w-4 h-4 text-slate-500" />
                      Alternatif: Unduh Skrip (.ps1)
                    </button>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2.5 text-xs text-slate-600 leading-relaxed">
                    <p className="font-semibold text-slate-800">
                      Jika file .bat tidak berjalan atau muncul peringatan Windows:
                    </p>
                    <ul className="list-disc list-inside space-y-1.5">
                      <li>
                        <strong>Windows SmartScreen:</strong> Jika muncul layar biru{' '}
                        <em>&ldquo;Windows protected your PC&rdquo;</em>, klik{' '}
                        <strong>More info</strong> lalu pilih <strong>Run anyway</strong> (atau klik
                        kanan file <code className="font-mono">.bat</code> &rarr;{' '}
                        <strong>Properties</strong> &rarr; centang <strong>Unblock</strong> &rarr;{' '}
                        <strong>OK</strong>).
                      </li>
                      <li>
                        <strong>Jika tetap diblokir antivirus:</strong> Gunakan tombol{' '}
                        <strong>Alternatif: Unduh Skrip (.ps1)</strong>, lalu klik kanan file{' '}
                        <code className="font-mono">.ps1</code> dan pilih{' '}
                        <strong>Run with PowerShell</strong>.
                      </li>
                      <li>
                        <strong>Atau jalankan manual:</strong> Buka Command Prompt jika sudah
                        memasang <code className="font-mono">cloudflared</code>, jalankan perintah
                        berikut, lalu tempel alamat <code className="font-mono">https://...</code>{' '}
                        ke Langkah 03:
                      </li>
                    </ul>
                    <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-md px-3 py-2">
                      <code className="font-mono text-[11px] text-slate-800 truncate">
                        cloudflared tunnel --url http://localhost:{status?.localPort ?? editPort}{' '}
                        --http-host-header localhost:{status?.localPort ?? editPort}
                      </code>
                      <button
                        type="button"
                        onClick={() => void handleCopyManualCommand()}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded text-[11px] whitespace-nowrap shrink-0"
                      >
                        {copiedManualCmd ? (
                          <Check className="w-3.5 h-3.5 text-teal-700" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {copiedManualCmd ? 'Disalin' : 'Salin'}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Step 3: Manual URL or Disconnect */}
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div className="pb-3 border-b border-slate-200">
                    <h2 className="text-base font-bold text-slate-900">
                      03. Aktifkan URL Tunnel &amp; Status Koneksi
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {backendMode === 'firestore'
                        ? 'Tempel (Ctrl+V) URL tunnel dari jendela penghubung, lalu klik Simpan URL agar guru langsung terhubung.'
                        : 'Opsional: tempel URL tunnel secara manual (Ngrok / Cloudflare) atau matikan akses guru jika jam kerja sudah selesai.'}
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="url"
                      value={manualUrlInput}
                      onChange={(e) => setManualUrlInput(e.target.value)}
                      placeholder="https://contoh-tunnel.trycloudflare.com"
                      className="flex-1 px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                    />
                    <button
                      type="button"
                      disabled={busyAction || !manualUrlInput.trim()}
                      onClick={() => void handleManualUrl(manualUrlInput)}
                      className="px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg whitespace-nowrap shrink-0"
                    >
                      Simpan URL
                    </button>
                    {safeActiveUrl && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => void handleManualUrl(null)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-white hover:bg-rose-50 text-rose-700 border border-slate-200 text-sm font-medium rounded-lg whitespace-nowrap shrink-0"
                      >
                        <PowerOff className="w-4 h-4" />
                        Matikan Akses
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
