# Strips backgrounds from scripts/_data/originals/* using remove.bg API,
# writes transparent PNGs to public/handles/<id>.png, and regenerates data/handles.ts.
#
# Usage:
#   $env:REMOVE_BG_KEY = "your-key"
#   powershell -File scripts/remove-bg.ps1
#
# Optional: -Limit N to process only the first N originals (useful while iterating).

param(
    [int]$Limit = 0
)

$key = $env:REMOVE_BG_KEY
if (-not $key) {
    Write-Host "Set `$env:REMOVE_BG_KEY first." -ForegroundColor Red
    exit 1
}

$root      = Split-Path $PSScriptRoot -Parent
$originals = "$PSScriptRoot\_data\originals"
$outPub    = "$root\public\handles"
$dataFile  = "$root\data\handles.ts"
$null      = New-Item -ItemType Directory -Force -Path $outPub

$json   = Get-Content "$PSScriptRoot\_data\mihouse-raw.json" -Raw | ConvertFrom-Json
$prods  = if ($Limit -gt 0) { $json | Select-Object -First $Limit } else { $json }

$succeeded = New-Object System.Collections.ArrayList
$idx = 0

foreach ($p in $prods) {
    $idx++
    $src = Get-ChildItem $originals -Filter "$($p.id).*" -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $src) {
        Write-Host ("[{0,3}/{1}] no original for {2}" -f $idx, $prods.Count, $p.id) -ForegroundColor Yellow
        continue
    }

    $dst = "$outPub\$($p.id).png"
    if (Test-Path $dst) {
        Write-Host ("[{0,3}/{1}] cached  {2}" -f $idx, $prods.Count, $p.id)
        [void]$succeeded.Add($p)
        continue
    }

    Write-Host ("[{0,3}/{1}] removing bg for {2}" -f $idx, $prods.Count, $p.id) -NoNewline
    $b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($src.FullName))
    $body = @{
        image_file_b64 = $b64
        size           = "preview"
        format         = "png"
        type           = "product"
        channels       = "rgba"
    } | ConvertTo-Json -Compress
    $headers = @{ "X-Api-Key" = $key; "Accept" = "image/png" }

    $done = $false
    $hardStop = $false
    foreach ($attempt in 1..5) {
        try {
            $resp = Invoke-WebRequest -Method Post -Uri "https://api.remove.bg/v1.0/removebg" `
                    -Headers $headers -ContentType "application/json" -Body $body `
                    -UseBasicParsing -TimeoutSec 120
            [System.IO.File]::WriteAllBytes($dst, $resp.Content)
            $kb = [int]($resp.Content.Length / 1024)
            Write-Host "  -> ${kb}KB"
            [void]$succeeded.Add($p)
            $done = $true
            break
        } catch {
            $statusCode = $null
            if ($_.Exception.Response) { $statusCode = $_.Exception.Response.StatusCode.value__ }
            $msg = $_.ErrorDetails.Message
            if (-not $msg) { $msg = $_.Exception.Message }
            if ($statusCode -eq 429) {
                $wait = [Math]::Min(60, 5 * $attempt)
                Write-Host "  429 rate-limited, waiting ${wait}s (attempt $attempt/5)" -NoNewline
                Start-Sleep -Seconds $wait
            } elseif ($statusCode -eq 402) {
                Write-Host "  402 quota exhausted - stopping." -ForegroundColor Red
                $hardStop = $true
                break
            } else {
                Write-Host "  FAILED ($statusCode): $msg" -ForegroundColor Red
                break
            }
        }
    }
    if ($hardStop) { break }
    if (-not $done) { Write-Host "  gave up after retries" -ForegroundColor Yellow }
    Start-Sleep -Seconds 3
}

# --- regenerate data/handles.ts ---
Write-Host "`nWriting $dataFile with $($succeeded.Count) products..."

function Js-Escape ([string]$s) {
    if (-not $s) { return "" }
    return ($s -replace '\\', '\\' -replace "'", "\'" -replace "`r`n", " " -replace "`n", " ")
}

$lines = @(
    "export type Handle = {",
    "  id: string;",
    "  name: string;",
    "  description: string;",
    "  price: string;",
    "  src: string;",
    "};",
    "",
    "export const HANDLES: Handle[] = ["
)
foreach ($p in $succeeded) {
    $lines += "  {"
    $lines += "    id: '$($p.id)',"
    $lines += "    name: '$(Js-Escape $p.title)',"
    $lines += "    description: '$(Js-Escape $p.description)',"
    $lines += "    price: '$(Js-Escape $p.price)',"
    $lines += "    src: '/handles/$($p.id).png',"
    $lines += "  },"
}
$lines += "];"
$lines += ""

Set-Content -Path $dataFile -Value ($lines -join "`n") -Encoding utf8
Write-Host "Wrote $dataFile"
