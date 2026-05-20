# Downloads original product images listed in scripts/_data/mihouse-raw.json
# Output: scripts/_data/originals/<id>.<ext>

$ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36"
$json = Get-Content "$PSScriptRoot\_data\mihouse-raw.json" -Raw | ConvertFrom-Json
$out  = "$PSScriptRoot\_data\originals"
$null = New-Item -ItemType Directory -Force -Path $out

$idx = 0
foreach ($p in $json) {
    $idx++
    $ext = if ($p.image -match '\.(\w{3,4})(?:\?|$)') { $Matches[1].ToLower() } else { "png" }
    $file = "$out\$($p.id).$ext"
    if (Test-Path $file) {
        Write-Host ("[{0,3}/{1}] cached  {2}" -f $idx, $json.Count, $p.id)
        continue
    }
    $ok = $false
    for ($try = 1; $try -le 3; $try++) {
        try {
            Invoke-WebRequest -Uri $p.image -OutFile $file -UserAgent $ua -UseBasicParsing -TimeoutSec 60
            $ok = $true; break
        } catch {
            # Some originals don't exist; fall back to the cached thumb URL.
            try {
                Invoke-WebRequest -Uri $p.thumb -OutFile $file -UserAgent $ua -UseBasicParsing -TimeoutSec 60
                $ok = $true; break
            } catch {
                Write-Host ("  retry {0} for {1}: {2}" -f $try, $p.id, $_.Exception.Message)
                Start-Sleep -Seconds 2
            }
        }
    }
    if ($ok) {
        $size = (Get-Item $file).Length
        Write-Host ("[{0,3}/{1}] saved   {2}  ({3} bytes)" -f $idx, $json.Count, $p.id, $size)
    } else {
        Write-Host ("[{0,3}/{1}] FAILED  {2}" -f $idx, $json.Count, $p.id)
    }
}

$saved = (Get-ChildItem $out -File).Count
Write-Host "`nDone. $saved images in $out"
