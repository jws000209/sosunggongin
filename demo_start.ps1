# 소성공인 시연 시작 (GitHub에서 받은 폴더에서 시연_시작.bat을 더블클릭하면 이 파일이 실행된다)
# 처음 한 번만 패키지 설치와 DB 만들기를 하고(수 분), 그 뒤에는 바로 켜진다.
#   메인 http://127.0.0.1:8000  (랜딩 v2 화면 + 릴스 제작기를 서버 한 개가 함께 낸다)
#     가입 -> 상권 보고서 -> 게시글 -> 릴스 제작기(트렌드 랭킹 -> 촬영 가이드 -> 촬영 -> 만든 영상)
#   폰 촬영 서버 8001번(Cloudflare 임시 주소)도 함께 켠다. cloudflared가 없으면 winget으로 설치한다.
# 끄려면 새로 열린 검은 창을 모두 닫는다.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$env:PYTHONIOENCODING = 'utf-8'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$web = Join-Path $root '웹사이트'

function Fail($msg) { Write-Host "`n[오류] $msg" -ForegroundColor Red; exit 1 }
function Step($msg) { Write-Host $msg -ForegroundColor Cyan }

# 1) Python 찾기 (Microsoft Store 안내용 가짜 python.exe는 제외)
$py = $null
foreach ($cand in @(@('py', '-3'), @('python'))) {
    if (-not (Get-Command $cand[0] -ErrorAction SilentlyContinue)) { continue }
    try {
        $extra = @(); if ($cand.Length -gt 1) { $extra = $cand[1..($cand.Length - 1)] }
        $v = & $cand[0] @extra -c "import sys; print(sys.version_info[0]*100+sys.version_info[1])" 2>$null
        if ($LASTEXITCODE -eq 0 -and [int]$v -ge 311) { $py = $cand; break }
    } catch { }
}
if (-not $py) { Fail "Python 3.11 이상이 없습니다. https://www.python.org/downloads/ 에서 설치하고, 설치 화면의 'Add python.exe to PATH'를 체크한 뒤 다시 실행하세요." }
$pyExe = $py[0]; $pyArgs = @(); if ($py.Length -gt 1) { $pyArgs = $py[1..($py.Length - 1)] }

Set-Location $web
$vpy = Join-Path $web '.venv\Scripts\python.exe'

# 2) 패키지 설치 (처음 한 번)
if (-not (Test-Path $vpy)) {
    Step '[1/3] 처음 한 번만: 패키지를 설치합니다. 인터넷이 필요하고 몇 분 걸립니다.'
    & $pyExe @pyArgs -m venv .venv
    if ($LASTEXITCODE -ne 0) { Fail '가상환경을 만들지 못했습니다.' }
    & $vpy -m pip install --upgrade pip --quiet
    & $vpy -m pip install -r requirements.txt
    if ($LASTEXITCODE -ne 0) { Fail '패키지 설치에 실패했습니다. 인터넷 연결을 확인하고 다시 실행하세요.' }
}

# 3) DB 만들기 (처음 한 번): 저장소의 광주 5개 구 시드(점포 76,445곳)로 만든다
# 외부 DB(Supabase 등)에 연결된 경우에는 건너뛴다. 로더는 분석 표를 지우고 다시 넣으므로 외부 DB에 돌리면 안 된다.
$dbKind = (& $vpy -X utf8 -c "from app import config; print('sqlite' if config.DATABASE_URL.startswith('sqlite') else 'remote')" 2>$null)
if ($dbKind -eq 'remote') {
    Step '[2/3] 외부 DB(Supabase 등)에 연결되어 있어 DB 만들기를 건너뜁니다.'
} else {
    $needDb = -not (Test-Path (Join-Path $web 'data\sosung.db'))
    if (-not $needDb) {   # 파일은 있는데 보고서에 필요한 표가 비어 있으면(예전 DB) 다시 만든다
        try {
            $n = (& $vpy -X utf8 -c "import sqlite3; c = sqlite3.connect(r'data\sosung.db'); print(c.execute('select count(*) from store_road').fetchone()[0])" 2>$null)
            if ($LASTEXITCODE -ne 0 -or -not $n -or [int]$n -le 0) { $needDb = $true }
        } catch { $needDb = $true }
    }
    if ($needDb) {
        Step '[2/3] 점포 76,445곳으로 DB를 만듭니다. 약 10초 걸립니다.'
        & $vpy -X utf8 -m app.loader
        if ($LASTEXITCODE -ne 0) { Fail 'DB를 만들지 못했습니다. 위 메시지를 확인하세요.' }
        & $vpy -X utf8 -m app.verify
    }
    # DB가 이미 있어도 매번 확인해서, 새로 받은 영상(우리가 만든 3개 등)이 있으면 넣는다. 이미 있는 영상은 건드리지 않는다.
    & $vpy -X utf8 -m app.trends import-list
    if ($LASTEXITCODE -ne 0) { Fail '트렌드 영상 목록을 넣지 못했습니다.' }
}

# 4) 서버 켜기
function Port-Open($port) { return [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) }
Step '[3/3] 서버를 켭니다.'
$env:SSG_UNLOCK_ALL = '1'   # 시연에서는 상세 보고서를 바로 보여 준다
if (Port-Open 8000) { Write-Host '8000번은 이미 켜져 있어 건너뜁니다.' }
else { Start-Process -FilePath $vpy -ArgumentList '-m', 'uvicorn', 'app.main:app', '--port', '8000' -WorkingDirectory $web | Out-Null }

# 4-2) 폰 촬영 서버(8001번 + Cloudflare 임시 주소). 가이드 화면의 QR이 이 주소를 따라간다.
#      cloudflared가 없으면 winget으로 설치한다. 설치나 실행이 안 돼도 시연은 계속하고(폰 촬영만 빠진다) 안내만 한다.
function Find-Cloudflared {
    $c = Get-Command cloudflared -ErrorAction SilentlyContinue
    if ($c) { return $c.Source }
    foreach ($p in @("${env:ProgramFiles(x86)}\cloudflared\cloudflared.exe", "$env:ProgramFiles\cloudflared\cloudflared.exe")) {
        if (Test-Path $p) { return $p }
    }
    return $null
}
$phoneOn = $false
if (Port-Open 8001) { Write-Host '8001번(폰 서버)은 이미 켜져 있어 건너뜁니다.'; $phoneOn = $true }
else {
    if (-not (Find-Cloudflared)) {
        if (Get-Command winget -ErrorAction SilentlyContinue) {
            Step 'cloudflared가 없어 설치합니다(폰 촬영용 바깥 주소). 승인 창이 뜨면 허용해 주세요.'
            try { & winget install --id Cloudflare.cloudflared -e --source winget --accept-package-agreements --accept-source-agreements } catch { }
            # 방금 설치한 프로그램을 이 창에서도 찾을 수 있게 PATH를 다시 읽는다
            $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
        }
    }
    if (Find-Cloudflared) {
        Remove-Item (Join-Path $web 'data\phone_url.txt') -ErrorAction SilentlyContinue   # 강제로 껐을 때 남은 옛 주소 제거
        Start-Process -FilePath $vpy -ArgumentList 'scripts\phone_server.py' -WorkingDirectory $web | Out-Null
        $phoneOn = $true
    } else {
        Write-Host '[안내] cloudflared를 설치하지 못해 폰 촬영 서버는 켜지 않았습니다. 터미널에서 winget install --id Cloudflare.cloudflared 후 다시 실행하세요.' -ForegroundColor Yellow
    }
}

# 5) 준비될 때까지 기다린 뒤 브라우저 열기
$ok = $false
for ($i = 0; $i -lt 40; $i++) {
    try {
        $a = (Invoke-WebRequest 'http://127.0.0.1:8000/ranking' -UseBasicParsing -TimeoutSec 3).StatusCode
        $b = (Invoke-WebRequest 'http://127.0.0.1:8000/index.html' -UseBasicParsing -TimeoutSec 3).StatusCode
        if ($a -eq 200 -and $b -eq 200) { $ok = $true; break }
    } catch { }
    Start-Sleep -Seconds 1
}
if (-not $ok) { Fail '서버가 켜지지 않았습니다. 새로 열린 검은 창의 메시지를 확인하세요.' }
Write-Host "`n켜졌습니다.  http://127.0.0.1:8000/" -ForegroundColor Green
if ($phoneOn) {
    $urlFile = Join-Path $web 'data\phone_url.txt'
    for ($try = 0; $try -lt 3 -and -not (Test-Path $urlFile); $try++) {
        if ($try -gt 0 -and -not (Port-Open 8001)) {   # 폰 서버가 도중에 꺼졌으면 다시 켠다
            Write-Host '폰 촬영 서버를 다시 켭니다.' -ForegroundColor Yellow
            Start-Process -FilePath $vpy -ArgumentList 'scripts\phone_server.py' -WorkingDirectory $web | Out-Null
        }
        for ($i = 0; $i -lt 20 -and -not (Test-Path $urlFile); $i++) { Start-Sleep -Seconds 1 }
    }
    if (Test-Path $urlFile) {
        $pwFile = Join-Path $web 'data\phone_password.txt'
        Write-Host ("폰 촬영: " + (Get-Content $urlFile -Raw).Trim() + "  (가이드 화면의 QR로 접속)") -ForegroundColor Green
        if (Test-Path $pwFile) { Write-Host ("접속 암호: " + (Get-Content $pwFile -Raw).Trim()) -ForegroundColor Green }
    } else { Write-Host '폰 촬영 주소를 아직 못 받았습니다. 인터넷 연결을 확인하세요. (나머지 시연은 그대로 됩니다)' -ForegroundColor Yellow }
}
if (-not $env:SSG_NO_BROWSER) {
    Start-Process 'http://127.0.0.1:8000/'
}
exit 0
