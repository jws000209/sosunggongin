# 소성공인 시연 시작 (GitHub에서 받은 폴더에서 시연_시작.bat을 더블클릭하면 이 파일이 실행된다)
# 처음 한 번만 패키지 설치와 DB 만들기를 하고(수 분), 그 뒤에는 바로 켜진다.
#   실제 웹사이트  http://127.0.0.1:8000  (상권 보고서, 트렌드 랭킹, 촬영 가이드)
#   랜딩 v2 시안   http://127.0.0.1:8765  (가입 -> 보고서 -> 게시글 -> 릴스 흐름)
# 끄려면 새로 열린 검은 창 두 개를 닫는다.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$env:PYTHONIOENCODING = 'utf-8'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$web = Join-Path $root '웹사이트'
$landing = Join-Path $root 'HTML\랜딩_v2'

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
        & $vpy -X utf8 -m app.trends import-list
        if ($LASTEXITCODE -ne 0) { Fail '트렌드 영상 목록을 넣지 못했습니다.' }
    }
}

# 4) 서버 켜기
function Port-Open($port) { return [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) }
Step '[3/3] 서버를 켭니다.'
$env:SSG_UNLOCK_ALL = '1'   # 시연에서는 상세 보고서를 바로 보여 준다
if (Port-Open 8000) { Write-Host '8000번은 이미 켜져 있어 건너뜁니다.' }
else { Start-Process -FilePath $vpy -ArgumentList '-m', 'uvicorn', 'app.main:app', '--port', '8000' -WorkingDirectory $web | Out-Null }
if (Port-Open 8765) { Write-Host '8765번은 이미 켜져 있어 건너뜁니다.' }
else { Start-Process -FilePath $vpy -ArgumentList '-m', 'http.server', '8765' -WorkingDirectory $landing | Out-Null }

# 5) 준비될 때까지 기다린 뒤 브라우저 열기
$ok = $false
for ($i = 0; $i -lt 40; $i++) {
    try {
        $a = (Invoke-WebRequest 'http://127.0.0.1:8000/ranking' -UseBasicParsing -TimeoutSec 3).StatusCode
        $b = (Invoke-WebRequest 'http://127.0.0.1:8765/index.html' -UseBasicParsing -TimeoutSec 3).StatusCode
        if ($a -eq 200 -and $b -eq 200) { $ok = $true; break }
    } catch { }
    Start-Sleep -Seconds 1
}
if (-not $ok) { Fail '서버가 켜지지 않았습니다. 새로 열린 검은 창의 메시지를 확인하세요.' }
Write-Host "`n켜졌습니다.  랜딩 v2: http://127.0.0.1:8765/   실제 웹사이트: http://127.0.0.1:8000/" -ForegroundColor Green
if (-not $env:SSG_NO_BROWSER) {
    Start-Process 'http://127.0.0.1:8765/'
    Start-Process 'http://127.0.0.1:8000/report?dong=12210525&industry=I21201'
}
exit 0
