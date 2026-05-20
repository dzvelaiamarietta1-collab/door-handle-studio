# Scrapes door-handle products from mihouse.ge category 340 (all pages).
# Each product also has its detail page fetched for a description.
# Output: scripts/_data/mihouse-raw.json

$ua    = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36"
$base  = "https://mihouse.ge/index.php?route=product/category&path=340"
$root  = "$PSScriptRoot\_data"
$null  = New-Item -ItemType Directory -Force -Path $root

function Decode-Html ([string]$s) {
    if (-not $s) { return "" }
    $s = $s -replace "&amp;", "&" -replace "&quot;", '"' -replace "&#039;", "'" -replace "&lt;", "<" -replace "&gt;", ">" -replace "&nbsp;", " "
    return $s.Trim()
}

# Parse one product card chunk (HTML between two consecutive product divs).
function Parse-Card ([string]$chunk) {
    $thumb = $null; $alt = $null; $detailUrl = $null; $title = $null; $price = $null; $id = $null

    # Tolerate extra whitespace inside the <a ...> open tag, varying href schemes.
    if ($chunk -match '(?s)<div class="product__img">\s*<a\s+href="([^"]+)"\s*>\s*<img\s+src="([^"]+)"\s+alt="([^"]*)"') {
        $detailUrl = Decode-Html $Matches[1]
        if ($detailUrl -and $detailUrl -notmatch '^https?://') {
            $detailUrl = "https://mihouse.ge" + ($(if ($detailUrl.StartsWith('/')) { $detailUrl } else { "/$detailUrl" }))
        }
        $thumb     = $Matches[2]
        $alt       = Decode-Html $Matches[3]
    }
    if ($chunk -match '<h1>([^<]+)</h1>') {
        $title = Decode-Html $Matches[1]
    }
    if (-not $title -and $alt) { $title = $alt }

    if ($chunk -match '<div class="current">\s*([^<]+)</div>') {
        $price = Decode-Html $Matches[1]
    }

    if ($detailUrl -and $detailUrl -match 'product_id=(\d+)') { $id = $Matches[1] }
    # cart.add('NNN') is a reliable id source for SEO-slug URLs
    if (-not $id -and $chunk -match "cart\.add\('(\d+)'") { $id = $Matches[1] }

    if (-not $thumb -or -not $title) { return $null }
    # The true original lives at image/catalog/... (no /cache/) without the -WxH suffix.
    $original = $thumb -replace "/image/cache/catalog/", "/image/catalog/" -replace "-\d+x\d+", ""

    return [pscustomobject]@{
        id        = $id
        title     = $title
        price     = $price
        thumb     = $thumb
        image     = $original
        detailUrl = $detailUrl
    }
}

function Fetch-Description ([string]$url) {
    if (-not $url) { return "" }
    try {
        $html = (Invoke-WebRequest -Uri $url -UserAgent $ua -UseBasicParsing -TimeoutSec 30).Content
        # mihouse.ge specs block — list of country/weight/brand/etc.
        if ($html -match '(?si)<div class="product_short_desc">\s*<ul>(.*?)</ul>') {
            $raw = $Matches[1]
            $items = ([regex]'(?si)<li>(.*?)</li>').Matches($raw) | ForEach-Object {
                $line = $_.Groups[1].Value -replace '<[^>]+>', ' ' -replace '\s+', ' '
                (Decode-Html $line).Trim()
            } | Where-Object { $_ -and $_ -notmatch '^[\s-]*$' }
            return ($items -join " | ")
        }
    } catch { return "" }
    return ""
}

$seen = @{}
$all  = New-Object System.Collections.ArrayList

$cacheDir = "$PSScriptRoot\_cache"
$null = New-Item -ItemType Directory -Force -Path $cacheDir

foreach ($page in 1..5) {
    $url = if ($page -eq 1) { $base } else { "$base&page=$page" }
    $cacheFile = "$cacheDir\page-$page.html"
    Write-Host "Page $page  ($url)"
    if (Test-Path $cacheFile) {
        $html = Get-Content $cacheFile -Raw
        Write-Host "  (from cache, $($html.Length) bytes)"
    } else {
        $html = $null
        for ($try = 1; $try -le 3; $try++) {
            try {
                $html = (Invoke-WebRequest -Uri $url -UserAgent $ua -UseBasicParsing -TimeoutSec 60).Content
                Set-Content -Path $cacheFile -Value $html -Encoding utf8
                Write-Host "  fetched ($($html.Length) bytes)"
                break
            } catch {
                Write-Host "  retry $try failed: $($_.Exception.Message)"
                Start-Sleep -Seconds 3
            }
        }
        if (-not $html) { Write-Host "  giving up on page $page"; break }
    }

    # Products live inside the Grid View section.
    $gridStart = $html.IndexOf('class="grid products products--grid"')
    if ($gridStart -lt 0) { Write-Host "  grid section not found"; break }
    $endMarker = $html.IndexOf('<!-- //Grid View', $gridStart)
    if ($endMarker -lt 0) { $endMarker = $html.IndexOf('<!-- List View', $gridStart) }
    if ($endMarker -lt 0) { $endMarker = $html.Length }

    $positions = ([regex]'<div class="product">').Matches($html) | ForEach-Object { $_.Index } | Where-Object { $_ -ge $gridStart -and $_ -lt $endMarker }
    if (-not $positions -or $positions.Count -eq 0) {
        Write-Host "  no products"; break
    }

    $cardsParsed = 0
    for ($i = 0; $i -lt $positions.Count; $i++) {
        $start = $positions[$i]
        if ($start -ge $endMarker) { continue }
        $end = if ($i + 1 -lt $positions.Count) { $positions[$i + 1] } else { $endMarker }
        $chunk = $html.Substring($start, [Math]::Min($end - $start, $endMarker - $start))
        $p = Parse-Card $chunk
        if ($p -and -not $seen.ContainsKey($p.id)) {
            $seen[$p.id] = $true
            [void]$all.Add($p)
            $cardsParsed++
        }
    }
    Write-Host "  parsed $cardsParsed unique products (total so far: $($all.Count))"

    # stop when the next-page link disappears
    if (-not ($html -match "page=$($page + 1)")) {
        Write-Host "  no further pages."; break
    }
}

Write-Host "`nFetching descriptions for $($all.Count) products..."
$idx = 0
foreach ($p in $all) {
    $idx++
    Write-Host ("  [{0,3}/{1}] {2}" -f $idx, $all.Count, $p.title.Substring(0, [Math]::Min(60, $p.title.Length)))
    $desc = Fetch-Description $p.detailUrl
    Add-Member -InputObject $p -NotePropertyName description -NotePropertyValue $desc -Force
    Start-Sleep -Milliseconds 250
}

$json = $all | ConvertTo-Json -Depth 4
$out  = Join-Path $root "mihouse-raw.json"
Set-Content -Path $out -Value $json -Encoding utf8
Write-Host "`nSaved $($all.Count) products -> $out"
