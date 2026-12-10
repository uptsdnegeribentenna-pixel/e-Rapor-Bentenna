export function isValidPublicHttpsUrl(raw: unknown): raw is string {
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
    return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host);
  } catch {
    return false;
  }
}

export function buildStandaloneWindowsLauncher(localPort: number): {
  batName: string;
  batContent: string;
  psName: string;
  psContent: string;
} {
  const safePort = Math.max(80, Math.min(65535, Math.round(localPort)));

  const psContent = [
    `$ErrorActionPreference = 'Stop'`,
    `$ProgressPreference = 'SilentlyContinue'`,
    `[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12`,
    `$Port = ${safePort}`,
    `$Proc = $null`,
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
    `  $LogOut = Join-Path $WorkDir 'tunnel-out.log'`,
    `  $LogErr = Join-Path $WorkDir 'tunnel-err.log'`,
    `  Remove-Item $LogOut, $LogErr -ErrorAction SilentlyContinue`,
    `  Write-Host ("Membuka jalur online untuk e-Rapor http://localhost:" + $Port + " ...") -ForegroundColor Yellow`,
    `  $Proc = Start-Process -FilePath $Exe -ArgumentList @('tunnel','--no-autoupdate','--url',("http://localhost:" + $Port),'--http-host-header',("localhost:" + $Port)) -RedirectStandardOutput $LogOut -RedirectStandardError $LogErr -NoNewWindow -PassThru`,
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
    `    Write-Host 'Gagal mendapatkan alamat tunnel. Pastikan koneksi internet laptop admin aktif.' -ForegroundColor Red`,
    `    if (Test-Path $LogErr) { Get-Content $LogErr -Tail 8 -ErrorAction SilentlyContinue | Write-Host -ForegroundColor DarkGray }`,
    `    if ($Proc -and -not $Proc.HasExited) { Stop-Process -Id $Proc.Id -Force }`,
    `    Read-Host 'Tekan Enter untuk keluar'`,
    `    exit 1`,
    `  }`,
    `  try { Set-Clipboard -Value $TunnelUrl } catch {}`,
    `  Write-Host ''`,
    `  Write-Host '============================================================' -ForegroundColor Green`,
    `  Write-Host '  BERHASIL! JALUR TUNNEL e-RAPOR SUDAH SIAP' -ForegroundColor Green`,
    `  Write-Host '============================================================' -ForegroundColor Green`,
    `  Write-Host ("Alamat Tunnel (sudah disalin ke Clipboard): " + $TunnelUrl) -ForegroundColor Cyan`,
    `  Write-Host 'Tempel (Ctrl+V) alamat tersebut di Panel Admin Langkah 03 lalu klik Simpan URL.' -ForegroundColor Yellow`,
    `  Write-Host 'Jangan tutup jendela ini selama guru lain sedang menginput nilai.' -ForegroundColor Yellow`,
    `  Wait-Process -Id $Proc.Id`,
    `} catch {`,
    `  Write-Host ''`,
    `  Write-Host ("[GAGAL] Terjadi kendala: " + $_.Exception.Message) -ForegroundColor Red`,
    `  if ($Proc -and -not $Proc.HasExited) { Stop-Process -Id $Proc.Id -Force -ErrorAction SilentlyContinue }`,
    `  Read-Host 'Tekan Enter untuk keluar'`,
    `  exit 1`,
    `}`,
  ].join('\r\n');

  const batContent = [
    '@echo off',
    'setlocal',
    'set "OLD_PATH="',
    'if defined PATH set "OLD_PATH=%PATH:"=%"',
    'set "PATH=%SystemRoot%\\System32;%SystemRoot%;%SystemRoot%\\System32\\WindowsPowerShell\\v1.0;C:\\Windows\\System32;C:\\Windows;C:\\Windows\\System32\\WindowsPowerShell\\v1.0;%OLD_PATH%"',
    'title Penghubung e-Rapor Online - Port ' + safePort,
    'echo Memulai penghubung e-Rapor ke Portal Guru...',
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

  return {
    batName: `Buka_Akses_eRapor_Port_${safePort}.bat`,
    batContent,
    psName: `Buka_Akses_eRapor_Port_${safePort}.ps1`,
    psContent,
  };
}
