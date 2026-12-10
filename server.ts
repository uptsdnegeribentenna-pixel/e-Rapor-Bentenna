import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const STATE_FILE = path.resolve(process.cwd(), '.rapor-gateway.json');
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

interface GatewayState {
  schoolName: string;
  localPort: number;
  adminPinHash: string | null;
  bridgeTokenHash: string | null;
  activeUrl: string | null;
  lastHeartbeatAt: string | null;
  updatedAt: string | null;
}

const DEFAULT_STATE: GatewayState = {
  schoolName: 'UPT SD Negeri Bentenna',
  localPort: 8535,
  adminPinHash: null,
  bridgeTokenHash: null,
  activeUrl: null,
  lastHeartbeatAt: null,
  updatedAt: null,
};

function loadState(): GatewayState {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<GatewayState>;
      return {
        schoolName:
          typeof parsed.schoolName === 'string' && parsed.schoolName.trim()
            ? parsed.schoolName.trim().slice(0, 120)
            : DEFAULT_STATE.schoolName,
        localPort:
          typeof parsed.localPort === 'number' &&
          Number.isInteger(parsed.localPort) &&
          parsed.localPort >= 80 &&
          parsed.localPort <= 65535
            ? parsed.localPort
            : DEFAULT_STATE.localPort,
        adminPinHash: typeof parsed.adminPinHash === 'string' ? parsed.adminPinHash : null,
        bridgeTokenHash:
          typeof parsed.bridgeTokenHash === 'string' ? parsed.bridgeTokenHash : null,
        activeUrl: isValidPublicHttpsUrl(parsed.activeUrl) ? parsed.activeUrl : null,
        lastHeartbeatAt:
          typeof parsed.lastHeartbeatAt === 'string' ? parsed.lastHeartbeatAt : null,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
      };
    }
  } catch (err) {
    console.error('Failed to read gateway state file:', err);
  }
  return { ...DEFAULT_STATE };
}

function saveState(next: GatewayState): void {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(next, null, 2), { mode: 0o600 });
  } catch (err) {
    console.error('Failed to persist gateway state file:', err);
  }
}

let gatewayState: GatewayState = loadState();
const activeSessions = new Map<string, number>(); // tokenHash -> expiresAtMs
let cachedHealth: { url: string; online: boolean; checkedAt: number } | null = null;

function hashSecretScrypt(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifySecretScrypt(secret: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  const derived = crypto.scryptSync(secret, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function timingSafeHexEqual(aHex: string, bHex: string): boolean {
  if (aHex.length !== bHex.length) return false;
  return crypto.timingSafeEqual(Buffer.from(aHex, 'hex'), Buffer.from(bHex, 'hex'));
}

function isValidPublicHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (trimmed.length < 10 || trimmed.length > 220) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
      return false;
    }
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(':')) {
      return false;
    }
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function isEnvPasscodeConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
}

function verifyAdminPasscode(passcode: string): boolean {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass && envPass.length > 0) {
    const a = sha256Hex(passcode);
    const b = sha256Hex(envPass);
    return timingSafeHexEqual(a, b);
  }
  if (gatewayState.adminPinHash) {
    return verifySecretScrypt(passcode, gatewayState.adminPinHash);
  }
  return false;
}

function createAdminSession(): string {
  const rawToken = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(crypto.randomBytes(32))
    .digest('hex');
  const tokenHash = sha256Hex(rawToken);
  activeSessions.set(tokenHash, Date.now() + 12 * 60 * 60 * 1000);
  return rawToken;
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ error: 'Sesi admin diperlukan.' });
    return;
  }
  const tokenHash = sha256Hex(token);
  const expiresAt = activeSessions.get(tokenHash);
  if (!expiresAt || expiresAt < Date.now()) {
    activeSessions.delete(tokenHash);
    res.status(401).json({ error: 'Sesi admin telah kedaluwarsa. Silakan masuk kembali.' });
    return;
  }
  next();
}

async function checkTunnelHealth(url: string | null): Promise<boolean> {
  if (!url || !isValidPublicHttpsUrl(url)) return false;
  const now = Date.now();
  if (cachedHealth && cachedHealth.url === url && now - cachedHealth.checkedAt < 15_000) {
    return cachedHealth.online;
  }
  let online = false;
  try {
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(4000),
    });
    online = response.status >= 200 && response.status < 500;
  } catch {
    online = false;
  }
  cachedHealth = { url, online, checkedAt: now };
  return online;
}

function resolvePublicBaseUrl(req: Request): string {
  const rawHost = (req.get('x-forwarded-host') || req.get('host') || '').trim();
  const cleanHost = rawHost.split(',')[0]?.trim() || '';
  if (cleanHost && /^[a-z0-9.-]+(:\d+)?$/i.test(cleanHost) && !cleanHost.startsWith('localhost')) {
    const proto = req.headers['x-forwarded-proto'] === 'https' || req.protocol === 'https' ? 'https' : 'http';
    return `${proto}://${cleanHost}`;
  }
  const configured = process.env.APP_URL?.trim();
  if (configured && configured.startsWith('https://') && !configured.includes('MY_APP_URL')) {
    return configured.replace(/\/+$/, '');
  }
  return `http://localhost:${PORT}`;
}

const SERVER_RAPOR_PROXY_CSHARP = [
  `using System;`,
  `using System.IO;`,
  `using System.Net;`,
  `using System.Text;`,
  `using System.Threading;`,
  ``,
  `public class RaporHtmlProxy {`,
  `  public static volatile string TunnelBase = "";`,
  `  public static int UpstreamPort = 8535;`,
  `  private static HttpListener _listener;`,
  ``,
  `  public static void Start(int listenPort, int targetPort) {`,
  `    UpstreamPort = targetPort;`,
  `    ServicePointManager.DefaultConnectionLimit = 100;`,
  `    ServicePointManager.Expect100Continue = false;`,
  `    _listener = new HttpListener();`,
  `    _listener.Prefixes.Add("http://127.0.0.1:" + listenPort + "/");`,
  `    _listener.Start();`,
  `    Thread t = new Thread(AcceptLoop);`,
  `    t.IsBackground = true;`,
  `    t.Start();`,
  `  }`,
  ``,
  `  public static void Stop() {`,
  `    try { if (_listener != null) _listener.Stop(); } catch {}`,
  `  }`,
  ``,
  `  private static void AcceptLoop() {`,
  `    while (_listener != null && _listener.IsListening) {`,
  `      try {`,
  `        HttpListenerContext ctx = _listener.GetContext();`,
  `        ThreadPool.QueueUserWorkItem(delegate(object state) {`,
  `          Handle((HttpListenerContext)state);`,
  `        }, ctx);`,
  `      } catch {`,
  `        break;`,
  `      }`,
  `    }`,
  `  }`,
  ``,
  `  private static string RewriteText(string input) {`,
  `    string tb = TunnelBase;`,
  `    if (string.IsNullOrEmpty(tb)) return input;`,
  `    string portStr = UpstreamPort.ToString();`,
  `    string r = input;`,
  `    r = r.Replace("http://localhost:" + portStr, tb);`,
  `    r = r.Replace("https://localhost:" + portStr, tb);`,
  `    r = r.Replace("http://127.0.0.1:" + portStr, tb);`,
  `    r = r.Replace("https://127.0.0.1:" + portStr, tb);`,
  `    r = r.Replace("http:\\\\/\\\\/localhost:" + portStr, tb.Replace("/", "\\\\/"));`,
  `    r = r.Replace("https:\\\\/\\\\/localhost:" + portStr, tb.Replace("/", "\\\\/"));`,
  `    r = r.Replace("http:\\\\/\\\\/127.0.0.1:" + portStr, tb.Replace("/", "\\\\/"));`,
  `    if (tb.StartsWith("https://")) {`,
  `      string hostOnly = tb.Substring(8);`,
  `      r = r.Replace("//localhost:" + portStr, "//" + hostOnly);`,
  `      r = r.Replace("//127.0.0.1:" + portStr, "//" + hostOnly);`,
  `      r = r.Replace("http://" + hostOnly, tb);`,
  `      r = r.Replace("http:\\\\/\\\\/" + hostOnly, tb.Replace("/", "\\\\/"));`,
  `    }`,
  `    return r;`,
  `  }`,
  ``,
  `  private static void Handle(HttpListenerContext ctx) {`,
  `    HttpListenerRequest req = ctx.Request;`,
  `    HttpListenerResponse resp = ctx.Response;`,
  `    try {`,
  `      string upUrl = "http://127.0.0.1:" + UpstreamPort + req.RawUrl;`,
  `      HttpWebRequest upReq = (HttpWebRequest)WebRequest.Create(upUrl);`,
  `      upReq.Method = req.HttpMethod;`,
  `      upReq.AllowAutoRedirect = false;`,
  `      upReq.AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate;`,
  `      upReq.Host = "localhost:" + UpstreamPort;`,
  `      upReq.KeepAlive = true;`,
  `      upReq.Timeout = 60000;`,
  ``,
  `      foreach (string key in req.Headers.AllKeys) {`,
  `        if (string.IsNullOrEmpty(key)) continue;`,
  `        string lk = key.ToLowerInvariant();`,
  `        if (lk == "host" || lk == "connection" || lk == "content-length" || lk == "accept-encoding" || lk == "transfer-encoding" || lk == "expect") continue;`,
  `        string val = req.Headers[key];`,
  `        if (lk == "origin" || lk == "referer") {`,
  `          string tb = TunnelBase;`,
  `          if (!string.IsNullOrEmpty(tb)) val = val.Replace(tb, "http://localhost:" + UpstreamPort);`,
  `        }`,
  `        if (lk == "accept") { upReq.Accept = val; continue; }`,
  `        if (lk == "content-type") { upReq.ContentType = val; continue; }`,
  `        if (lk == "user-agent") { upReq.UserAgent = val; continue; }`,
  `        if (lk == "referer") { upReq.Referer = val; continue; }`,
  `        try { upReq.Headers[key] = val; } catch {}`,
  `      }`,
  ``,
  `      if (req.HasEntityBody) {`,
  `        using (Stream inStream = req.InputStream)`,
  `        using (Stream outStream = upReq.GetRequestStream()) {`,
  `          inStream.CopyTo(outStream);`,
  `        }`,
  `      }`,
  ``,
  `      HttpWebResponse upResp = null;`,
  `      try {`,
  `        upResp = (HttpWebResponse)upReq.GetResponse();`,
  `      } catch (WebException wex) {`,
  `        if (wex.Response is HttpWebResponse) {`,
  `          upResp = (HttpWebResponse)wex.Response;`,
  `        } else {`,
  `          resp.StatusCode = 502;`,
  `          byte[] msg = Encoding.UTF8.GetBytes("Tidak dapat terhubung ke e-Rapor lokal di port " + UpstreamPort);`,
  `          resp.ContentLength64 = msg.Length;`,
  `          resp.OutputStream.Write(msg, 0, msg.Length);`,
  `          resp.Close();`,
  `          return;`,
  `        }`,
  `      }`,
  ``,
  `      using (upResp) {`,
  `        resp.StatusCode = (int)upResp.StatusCode;`,
  `        string ctype = upResp.ContentType ?? "";`,
  `        string lctype = ctype.ToLowerInvariant();`,
  `        bool isText = lctype.Contains("text/html") || lctype.Contains("text/css") || lctype.Contains("javascript") || lctype.Contains("application/json");`,
  ``,
  `        foreach (string key in upResp.Headers.AllKeys) {`,
  `          if (string.IsNullOrEmpty(key)) continue;`,
  `          string lk = key.ToLowerInvariant();`,
  `          if (lk == "transfer-encoding" || lk == "content-length" || lk == "content-encoding" || lk == "connection" || lk == "keep-alive" || lk == "server") continue;`,
  `          if (lk == "set-cookie") {`,
  `            string[] cookies = upResp.Headers.GetValues(key);`,
  `            if (cookies != null) {`,
  `              foreach (string ck in cookies) {`,
  `                string cleanCk = ck.Replace("; Domain=localhost", "").Replace("; domain=localhost", "");`,
  `                resp.AddHeader("Set-Cookie", cleanCk);`,
  `              }`,
  `            }`,
  `            continue;`,
  `          }`,
  `          if (lk == "location") {`,
  `            resp.AddHeader("Location", RewriteText(upResp.Headers[key] ?? ""));`,
  `            continue;`,
  `          }`,
  `          try { resp.AddHeader(key, upResp.Headers[key]); } catch {}`,
  `        }`,
  ``,
  `        if (resp.StatusCode == 204 || resp.StatusCode == 304) {`,
  `          resp.Close();`,
  `          return;`,
  `        }`,
  ``,
  `        if (!string.IsNullOrEmpty(ctype)) resp.ContentType = ctype;`,
  ``,
  `        using (Stream rStream = upResp.GetResponseStream()) {`,
  `          if (rStream != null) {`,
  `            if (isText) {`,
  `              using (MemoryStream ms = new MemoryStream()) {`,
  `                rStream.CopyTo(ms);`,
  `                string body = Encoding.UTF8.GetString(ms.ToArray());`,
  `                string rewritten = RewriteText(body);`,
  `                byte[] outBytes = Encoding.UTF8.GetBytes(rewritten);`,
  `                resp.ContentLength64 = outBytes.Length;`,
  `                resp.OutputStream.Write(outBytes, 0, outBytes.Length);`,
  `              }`,
  `            } else {`,
  `              if (upResp.ContentLength >= 0) resp.ContentLength64 = upResp.ContentLength;`,
  `              rStream.CopyTo(resp.OutputStream);`,
  `            }`,
  `          }`,
  `        }`,
  `        resp.Close();`,
  `      }`,
  `    } catch {`,
  `      try { resp.StatusCode = 500; resp.Close(); } catch {}`,
  `    }`,
  `  }`,
  `}`,
].join('\r\n');

function buildWindowsPowerShellScript(params: {
  appBaseUrl: string;
  localPort: number;
  bridgeToken: string;
}): string {
  const safePort = Math.max(80, Math.min(65535, Math.round(params.localPort)));
  const safeBaseUrl = params.appBaseUrl.replace(/'/g, '');
  const safeToken = params.bridgeToken.replace(/[^a-f0-9]/gi, '');
  const registerEndpoint = `${safeBaseUrl}/api/gateway/register`;

  return [
    `$ErrorActionPreference = 'Stop'`,
    `$ProgressPreference = 'SilentlyContinue'`,
    `[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12`,
    `$Port = ${safePort}`,
    `$Token = '${safeToken}'`,
    `$Endpoint = '${registerEndpoint}'`,
    `$Proc = $null`,
    `$ProxyActive = $false`,
    `try {`,
    `  $BaseDir = if ($env:LOCALAPPDATA) { $env:LOCALAPPDATA } elseif ($env:USERPROFILE) { $env:USERPROFILE } else { $PSScriptRoot }`,
    `  if (-not $BaseDir) { $BaseDir = '.' }`,
    `  $WorkDir = Join-Path $BaseDir 'RaporBridge'`,
    `  if (-not (Test-Path $WorkDir)) { New-Item -ItemType Directory -Path $WorkDir -Force | Out-Null }`,
    `  $Exe = Join-Path $WorkDir 'cloudflared.exe'`,
    `  $SysCmd = Get-Command cloudflared -ErrorAction SilentlyContinue`,
    `  if ($SysCmd) { $Exe = $SysCmd.Source }`,
    `  if (-not (Test-Path $Exe)) {`,
    `    Write-Host 'Mengunduh Cloudflare Tunnel (hanya pertama kali, harap tunggu)...' -ForegroundColor Cyan`,
    `    $Arch = if ([Environment]::Is64BitOperatingSystem) { 'amd64' } else { '386' }`,
    `    $DlUrl = "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-$Arch.exe"`,
    `    Invoke-WebRequest -UseBasicParsing -Uri $DlUrl -OutFile $Exe`,
    `  }`,
    `  $TargetUrl = "http://localhost:" + $Port`,
    `  try {`,
    `    $ProxyCode = @'`,
    SERVER_RAPOR_PROXY_CSHARP,
    `'@`,
    `    if (-not ('RaporHtmlProxy' -as [type])) { Add-Type -TypeDefinition $ProxyCode -Language CSharp }`,
    `    $TcpTmp = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, 0)`,
    `    $TcpTmp.Start()`,
    `    $ProxyPort = ($TcpTmp.LocalEndpoint).Port`,
    `    $TcpTmp.Stop()`,
    `    [RaporHtmlProxy]::Start($ProxyPort, $Port)`,
    `    $ProxyActive = $true`,
    `    $TargetUrl = "http://127.0.0.1:" + $ProxyPort`,
    `  } catch {`,
    `    Write-Host 'Menjalankan mode sambungan langsung...' -ForegroundColor DarkGray`,
    `  }`,
    `  $LogOut = Join-Path $WorkDir 'tunnel-out.log'`,
    `  $LogErr = Join-Path $WorkDir 'tunnel-err.log'`,
    `  Remove-Item $LogOut, $LogErr -ErrorAction SilentlyContinue`,
    `  Write-Host ("Menghubungkan e-Rapor http://localhost:" + $Port + " ke Portal Guru...") -ForegroundColor Yellow`,
    `  $Proc = Start-Process -FilePath $Exe -ArgumentList @('tunnel','--no-autoupdate','--url',$TargetUrl) -RedirectStandardOutput $LogOut -RedirectStandardError $LogErr -NoNewWindow -PassThru`,
    `  $TunnelUrl = $null`,
    `  for ($i = 0; $i -lt 45; $i++) {`,
    `    Start-Sleep -Seconds 1`,
    `    if (Test-Path $LogErr) {`,
    `      $txt = Get-Content $LogErr -Raw -ErrorAction SilentlyContinue`,
    `      if ($txt -match 'https://[a-z0-9-]+\\.trycloudflare\\.com') { $TunnelUrl = $Matches[0]; break }`,
    `    }`,
    `    if (Test-Path $LogOut) {`,
    `      $txt2 = Get-Content $LogOut -Raw -ErrorAction SilentlyContinue`,
    `      if ($txt2 -match 'https://[a-z0-9-]+\\.trycloudflare\\.com') { $TunnelUrl = $Matches[0]; break }`,
    `    }`,
    `    if ($Proc.HasExited) { break }`,
    `  }`,
    `  if (-not $TunnelUrl) {`,
    `    Write-Host 'Gagal mendapatkan alamat tunnel. Pastikan koneksi internet laptop admin aktif dan tidak diblokir firewall.' -ForegroundColor Red`,
    `    if (Test-Path $LogErr) { Get-Content $LogErr -Tail 8 -ErrorAction SilentlyContinue | Write-Host -ForegroundColor DarkGray }`,
    `    if ($Proc -and -not $Proc.HasExited) { Stop-Process -Id $Proc.Id -Force }`,
    `    Read-Host 'Tekan Enter untuk keluar'`,
    `    exit 1`,
    `  }`,
    `  if ($ProxyActive) { [RaporHtmlProxy]::TunnelBase = $TunnelUrl }`,
    `  function Send-Heartbeat {`,
    `    $Body = @{ token = $Token; activeUrl = $TunnelUrl } | ConvertTo-Json -Compress`,
    `    Invoke-RestMethod -UseBasicParsing -Method Post -Uri $Endpoint -ContentType 'application/json' -Body $Body | Out-Null`,
    `  }`,
    `  try {`,
    `    Send-Heartbeat`,
    `  } catch {`,
    `    Write-Host ("Gagal mendaftarkan URL ke portal: " + $_.Exception.Message) -ForegroundColor Red`,
    `    Write-Host ("Salin URL tunnel ini secara manual ke Panel Admin Langkah 03: " + $TunnelUrl) -ForegroundColor Yellow`,
    `    Read-Host 'Tekan Enter untuk keluar'`,
    `    if ($Proc -and -not $Proc.HasExited) { Stop-Process -Id $Proc.Id -Force }`,
    `    exit 1`,
    `  }`,
    `  Write-Host ''`,
    `  Write-Host '============================================================' -ForegroundColor Green`,
    `  Write-Host '  BERHASIL! SERVER e-RAPOR SUDAH ONLINE UNTUK SEMUA GURU' -ForegroundColor Green`,
    `  Write-Host '============================================================' -ForegroundColor Green`,
    `  Write-Host ("Tautan Tunnel Aktif : " + $TunnelUrl)`,
    `  Write-Host ("Portal Tetap Guru   : ${safeBaseUrl}")`,
    `  Write-Host 'Jangan tutup jendela ini selama guru lain sedang menginput nilai.' -ForegroundColor Yellow`,
    `  while (-not $Proc.HasExited) {`,
    `    Start-Sleep -Seconds 45`,
    `    try { Send-Heartbeat } catch { Write-Host 'Menunggu koneksi ulang...' -ForegroundColor DarkYellow }`,
    `  }`,
    `} catch {`,
    `  Write-Host ''`,
    `  Write-Host ("[GAGAL] Terjadi kendala: " + $_.Exception.Message) -ForegroundColor Red`,
    `  if ($Proc -and -not $Proc.HasExited) { Stop-Process -Id $Proc.Id -Force -ErrorAction SilentlyContinue }`,
    `  Read-Host 'Tekan Enter untuk keluar'`,
    `  exit 1`,
    `} finally {`,
    `  if ($ProxyActive) { try { [RaporHtmlProxy]::Stop() } catch {} }`,
    `}`,
  ].join('\r\n');
}

function buildWindowsLauncherBat(params: {
  appBaseUrl: string;
  localPort: number;
  bridgeToken: string;
}): { batContent: string; psContent: string } {
  const safePort = Math.max(80, Math.min(65535, Math.round(params.localPort)));
  const psContent = buildWindowsPowerShellScript(params);

  const batContent = [
    '@echo off',
    'setlocal',
    'set "OLD_PATH="',
    'if defined PATH set "OLD_PATH=%PATH:"=%"',
    'set "PATH=%SystemRoot%\\System32;%SystemRoot%;%SystemRoot%\\System32\\WindowsPowerShell\\v1.0;C:\\Windows\\System32;C:\\Windows;C:\\Windows\\System32\\WindowsPowerShell\\v1.0;%OLD_PATH%"',
    'title Penghubung e-Rapor Online - Port ' + safePort,
    'echo Memulai penghubung aman e-Rapor ke Portal Guru...',
    'set "PS_EXE="',
    'if exist "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" set "PS_EXE=C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe"',
    'if exist "%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" set "PS_EXE=%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe"',
    'if exist "%SystemRoot%\\Sysnative\\WindowsPowerShell\\v1.0\\powershell.exe" set "PS_EXE=%SystemRoot%\\Sysnative\\WindowsPowerShell\\v1.0\\powershell.exe"',
    'if exist "%ProgramFiles%\\PowerShell\\7\\pwsh.exe" set "PS_EXE=%ProgramFiles%\\PowerShell\\7\\pwsh.exe"',
    'if "%PS_EXE%"=="" set "PS_EXE=powershell"',
    'set "BAT_SELF=%~f0"',
    'set "TMP_DIR=%TEMP%"',
    'if not defined TMP_DIR set "TMP_DIR=%~dp0"',
    'set "PS_FILE=%TMP_DIR%\\rapor_bridge_%RANDOM%.ps1"',
    '"%PS_EXE%" -NoProfile -ExecutionPolicy Bypass -Command "$m=\'###PS_\'+\'BODY###\'; $c=[IO.File]::ReadAllText($env:BAT_SELF); $p=($c -split $m,2)[1]; [IO.File]::WriteAllText($env:PS_FILE,$p,[Text.Encoding]::UTF8)"',
    'if not exist "%PS_FILE%" (',
    '  echo [GAGAL] Tidak dapat menyiapkan skrip penghubung di laptop ini.',
    '  echo Coba jalankan sebagai Administrator atau gunakan tombol Alternatif di Panel Admin.',
    '  pause',
    '  exit /b 1',
    ')',
    '"%PS_EXE%" -NoProfile -ExecutionPolicy Bypass -File "%PS_FILE%"',
    'set "RC=%ERRORLEVEL%"',
    'del "%PS_FILE%" >nul 2>&1',
    'if not "%RC%"=="0" (',
    '  echo.',
    '  echo Proses berhenti dengan kode %RC%.',
    ')',
    'pause',
    'exit /b %RC%',
    '###PS_BODY###',
    psContent,
    '',
  ].join('\r\n');

  return { batContent, psContent };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/gateway/status', async (_req: Request, res: Response) => {
    const online = await checkTunnelHealth(gatewayState.activeUrl);
    res.json({
      adminClaimed: Boolean(gatewayState.adminPinHash),
      envPasscodeActive: isEnvPasscodeConfigured(),
      schoolName: gatewayState.schoolName,
      localPort: gatewayState.localPort,
      activeUrl: gatewayState.activeUrl,
      online,
      hasLauncher: Boolean(gatewayState.bridgeTokenHash),
      lastHeartbeatAt: gatewayState.lastHeartbeatAt,
      updatedAt: gatewayState.updatedAt,
    });
  });

  app.post('/api/gateway/claim-admin', (req: Request, res: Response) => {
    if (isEnvPasscodeConfigured() || gatewayState.adminPinHash) {
      res.status(409).json({
        error: 'PIN Admin sudah ditetapkan sebelumnya. Gunakan halaman masuk Admin.',
      });
      return;
    }

    const body = req.body as {
      passcode?: unknown;
      schoolName?: unknown;
      localPort?: unknown;
    };
    const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';
    if (passcode.length < 4 || passcode.length > 64) {
      res.status(400).json({ error: 'PIN / Kata sandi admin harus 4 hingga 64 karakter.' });
      return;
    }

    const schoolName =
      typeof body.schoolName === 'string' && body.schoolName.trim().length >= 2
        ? body.schoolName.trim().slice(0, 120)
        : gatewayState.schoolName;

    const portNum = Number(body.localPort ?? gatewayState.localPort);
    const localPort =
      Number.isInteger(portNum) && portNum >= 80 && portNum <= 65535 ? portNum : 8535;

    gatewayState = {
      ...gatewayState,
      schoolName,
      localPort,
      adminPinHash: hashSecretScrypt(passcode),
      updatedAt: new Date().toISOString(),
    };
    saveState(gatewayState);

    const sessionToken = createAdminSession();
    res.json({ ok: true, sessionToken });
  });

  app.post('/api/gateway/login', (req: Request, res: Response) => {
    const body = req.body as { passcode?: unknown };
    const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';
    if (!passcode || !verifyAdminPasscode(passcode)) {
      res.status(401).json({ error: 'PIN / Kata sandi admin tidak sesuai.' });
      return;
    }
    const sessionToken = createAdminSession();
    res.json({ ok: true, sessionToken });
  });

  app.post('/api/gateway/settings', requireAdmin, (req: Request, res: Response) => {
    const body = req.body as { schoolName?: unknown; localPort?: unknown };
    const schoolName =
      typeof body.schoolName === 'string' && body.schoolName.trim().length >= 2
        ? body.schoolName.trim().slice(0, 120)
        : gatewayState.schoolName;
    const portNum = Number(body.localPort ?? gatewayState.localPort);
    if (!Number.isInteger(portNum) || portNum < 80 || portNum > 65535) {
      res.status(400).json({ error: 'Nomor port lokal harus antara 80 sampai 65535.' });
      return;
    }
    gatewayState = {
      ...gatewayState,
      schoolName,
      localPort: portNum,
      updatedAt: new Date().toISOString(),
    };
    saveState(gatewayState);
    res.json({
      ok: true,
      schoolName: gatewayState.schoolName,
      localPort: gatewayState.localPort,
    });
  });

  app.post('/api/gateway/manual-url', requireAdmin, async (req: Request, res: Response) => {
    const body = req.body as { activeUrl?: unknown };
    if (body.activeUrl === null || body.activeUrl === '') {
      gatewayState = {
        ...gatewayState,
        activeUrl: null,
        updatedAt: new Date().toISOString(),
      };
      cachedHealth = null;
      saveState(gatewayState);
      res.json({ ok: true, activeUrl: null, online: false });
      return;
    }

    if (!isValidPublicHttpsUrl(body.activeUrl)) {
      res.status(400).json({
        error:
          'URL tunnel harus menggunakan HTTPS publik yang valid (contoh: https://nama-tunnel.trycloudflare.com).',
      });
      return;
    }

    const cleanUrl = body.activeUrl.trim().replace(/\/+$/, '');
    gatewayState = {
      ...gatewayState,
      activeUrl: cleanUrl,
      lastHeartbeatAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    cachedHealth = null;
    saveState(gatewayState);
    const online = await checkTunnelHealth(cleanUrl);
    res.json({ ok: true, activeUrl: cleanUrl, online });
  });

  app.post('/api/gateway/create-launcher', requireAdmin, (req: Request, res: Response) => {
    const rawToken = crypto.randomBytes(32).toString('hex');
    gatewayState = {
      ...gatewayState,
      bridgeTokenHash: sha256Hex(rawToken),
      updatedAt: new Date().toISOString(),
    };
    saveState(gatewayState);

    const appBaseUrl = resolvePublicBaseUrl(req);
    const { batContent, psContent } = buildWindowsLauncherBat({
      appBaseUrl,
      localPort: gatewayState.localPort,
      bridgeToken: rawToken,
    });

    const manualCmd = `cloudflared tunnel --url http://localhost:${gatewayState.localPort} --http-host-header localhost:${gatewayState.localPort}`;

    res.json({
      ok: true,
      fileName: `Buka_Akses_eRapor_Port_${gatewayState.localPort}.bat`,
      content: batContent,
      psFileName: `Buka_Akses_eRapor_Port_${gatewayState.localPort}.ps1`,
      psContent,
      manualCmd,
    });
  });

  app.post('/api/gateway/register', (req: Request, res: Response) => {
    const body = req.body as { token?: unknown; activeUrl?: unknown };
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    if (!token || !gatewayState.bridgeTokenHash) {
      res.status(401).json({ error: 'Token bridge tidak valid.' });
      return;
    }
    if (!timingSafeHexEqual(sha256Hex(token), gatewayState.bridgeTokenHash)) {
      res.status(401).json({ error: 'Token bridge ditolak.' });
      return;
    }
    if (!isValidPublicHttpsUrl(body.activeUrl)) {
      res.status(400).json({ error: 'Alamat tunnel harus berupa HTTPS publik yang valid.' });
      return;
    }

    const cleanUrl = body.activeUrl.trim().replace(/\/+$/, '');
    gatewayState = {
      ...gatewayState,
      activeUrl: cleanUrl,
      lastHeartbeatAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    cachedHealth = null;
    saveState(gatewayState);
    res.json({ ok: true, activeUrl: cleanUrl });
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled Express error:', err);
    res.status(500).json({ error: 'Terjadi kesalahan internal pada server.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RaporKita Gateway server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
