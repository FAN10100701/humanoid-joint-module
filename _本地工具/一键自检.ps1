# self-check.ps1 - one-click site consistency check (ASCII only)
# Checks: JS/external-JS syntax - relative links - search-index/sitemap sync - version chain -
#         quiz/ib/quest data sync - script tag balance - KaTeX loader single source - SITE_STATS -
#         localStorage key prefixes - og page count - 3D lib path - privacy - esc dedup -
#         path-data integrity (C9) - data-file links (C10) - quest refs (C11) -
#         learning-map integrity (C12) - interview-bank count copy spots (C13) -
#         sw cache ownership + XSS hotspots (C14)
# Usage: powershell -ExecutionPolicy Bypass -File "_local-tool-path\self-check.ps1"
#        (all checks resolve against -Root, never (Get-Location))
param([string]$Root = "")

if([string]::IsNullOrWhiteSpace($Root)){ $Root = (Get-Location).Path }
$root = (Resolve-Path $Root).Path
$fail = 0
function Check($name, $ok, $detail){
  $suffix = ""
  if($detail){ $suffix = "  (" + $detail + ")" }
  if($ok){ Write-Host ("PASS  " + $name + $suffix) }
  else   { Write-Host ("FAIL  " + $name + $suffix); $script:fail++ }
}

$pages = Get-ChildItem -Path $root -Recurse -File -Include *.html | Where-Object {
  $_.FullName -notmatch 'edge_prof|node_modules|\.git' -and $_.FullName -notmatch '\\_' -and
  -not ($_.Name -eq 'index.html' -and $_.Directory.Parent.FullName -eq $root)   # skip section-root redirect index.html
}
# pages that intentionally have no search-index entry (404 page + 05 redirect stubs + baidu verify file)
# NOTE: keep this file ASCII-safe (PS 5.1 reads BOM-less UTF-8 as ANSI/GBK, Chinese chars get mangled)
$indexablePages = $pages | Where-Object {
  $_.Name -ne '404.html' -and $_.FullName -notlike '*\13_HdriveV2*' -and $_.Name -notlike 'baidu_verify*'
}

# ---- 1) JS syntax ----
$synFail = 0
foreach($f in $pages){
  $content = [IO.File]::ReadAllText($f.FullName, [Text.Encoding]::UTF8)
  $pattern = '(?s)<script(?![^>]*\bsrc=)(?![^>]*type\s*=\s*["'']application/(?:ld\+json|json)["''])(?![^>]*type\s*=\s*["'']importmap["''])[^>]*>(.*?)</script>'
  $blocks = [regex]::Matches($content, $pattern)
  $tmp = Join-Path $env:TEMP ("js_selfcheck_" + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $tmp | Out-Null
  $i = 0
  foreach($b in $blocks){
    $i++
    $js = $b.Groups[1].Value
    if([string]::IsNullOrWhiteSpace($js)){ continue }
    $tf = Join-Path $tmp ("b" + $i + ".js")
    [IO.File]::WriteAllText($tf, $js, (New-Object System.Text.UTF8Encoding($false)))
    $out = & node --check $tf 2>&1
    if($LASTEXITCODE -ne 0){ $synFail++; Write-Host ("  JS-SYNTAX: " + $f.Name + " block " + $i) }
  }
  Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
}
Check ("JS syntax (pages=" + $pages.Count + ")") ($synFail -eq 0) ($synFail.ToString() + " failed blocks")  # V2.1.17: parenthesise the first arg - PowerShell arg parsing made the OK condition collapse to $pages.Count (always true), so the syntax check was a no-op

# ---- 1b) external JS files syntax (site.js etc.) ----
# 按 ES module 检查(复制到临时 .mjs,兼容 import 语法的 .js 文件)
# 2026-12-09: the local-tools folder name below was a raw CJK literal. This file has NO
# UTF-8 BOM, so PS 5.1 decodes it as GBK -> the regex turned into mojibake and the
# exclusion silently stopped working (verified: UTF-8 read matches, GBK read does not).
# The name is now assembled from char codes so it survives either decoding path.
$localToolsName = [string]::Join('', [char]0x672C, [char]0x5730, [char]0x5DE5, [char]0x5177)
$jsFail = 0
$jsFiles = Get-ChildItem -Path $root -Recurse -File -Include *.js | Where-Object {
  $_.FullName -notmatch 'edge_prof|node_modules|\.git' -and $_.FullName -notmatch ('\\_' + $localToolsName + '\\')
}
$jsTmp = Join-Path $env:TEMP ("js_mod_check_" + [guid]::NewGuid().ToString('N') + ".mjs")
foreach($j in $jsFiles){
  $content = [IO.File]::ReadAllText($j.FullName, [Text.Encoding]::UTF8)
  [IO.File]::WriteAllText($jsTmp, $content, (New-Object System.Text.UTF8Encoding($false)))
  $out = & node --check $jsTmp 2>&1
  if($LASTEXITCODE -ne 0){ $jsFail++; Write-Host ("  JS-FILE: " + $j.FullName.Substring($root.Length+1)) }
}
Remove-Item -Force $jsTmp -ErrorAction SilentlyContinue
Check "External JS syntax" ($jsFail -eq 0) ($jsFail.ToString() + " failed files")

# ---- 2) link audit ----
$broken = @()
foreach($f in $pages){
  $content = [IO.File]::ReadAllText($f.FullName, [Text.Encoding]::UTF8)
  $dir = $f.DirectoryName
  $ms = [regex]::Matches($content, '(?:href|src)="([^"#]+?)(?:#[^"]*)?"')
  foreach($m in $ms){
    $u = $m.Groups[1].Value
    if($u -match '^(https?:|mailto:|tel:|data:|javascript:|about:)' -or $u -eq '' -or $u -match '^\$\{' -or $u -match "^' \+ "){ continue }
    $u = ($u -split '\?')[0]
    $full = [IO.Path]::GetFullPath((Join-Path $dir $u))
    if(-not (Test-Path $full)){ $broken += ($f.Name + " -> " + $u) }
  }
}
Check "Relative links" ($broken.Count -eq 0) ($broken.Count.ToString() + " broken")
$broken | Select-Object -First 8 | ForEach-Object { Write-Host "   BROKEN: $_" }

# ---- 3) search index vs pages ----
$idxFile = Join-Path $root "_assets\search-index.js"
$idxContent = [IO.File]::ReadAllText($idxFile, [Text.Encoding]::UTF8)
$idxUrls = [regex]::Matches($idxContent, 'u:"([^"]+)"') | ForEach-Object { $_.Groups[1].Value }
$missingIdx = @()
foreach($u in $idxUrls){ if(-not (Test-Path (Join-Path $root ($u -replace '/','\')))){ $missingIdx += $u } }
$excluded = '\\_|edge_prof|node_modules|\.git'
$realPages = Get-ChildItem -Path $root -Recurse -File -Include *.html | Where-Object { $_.FullName -notmatch $excluded } | ForEach-Object {
  $rel = ($_.FullName.Substring($root.Length + 1)) -replace '\\','/'
  if($rel -eq 'index.html'){ "" } else { $rel }
}
$indexable = @()
foreach($p in $indexablePages){
  $rel = ($p.FullName.Substring($root.Length + 1)) -replace '\\','/'
  if($rel -eq 'index.html'){ $indexable += "" } else { $indexable += $rel }
}
$notIndexed = @()
foreach($rp in $indexable){ if($rp -ne "" -and -not ($idxUrls -contains $rp)){ $notIndexed += $rp } }
Check "Search index: entries exist" ($missingIdx.Count -eq 0) ($missingIdx.Count.ToString() + " missing targets")
Check "Search index: all pages indexed" ($notIndexed.Count -eq 0) ($notIndexed.Count.ToString() + " pages not in index")
$notIndexed | Select-Object -First 8 | ForEach-Object { Write-Host "   NOT-INDEXED: $_" }
Check "Index count" ($idxUrls.Count -eq $indexable.Count) (($idxUrls.Count.ToString() + " vs ") + $indexable.Count)

# ---- 4) sitemap ----
$sitemap = Join-Path $root "sitemap.xml"
if(Test-Path $sitemap){
  $sm = [IO.File]::ReadAllText($sitemap, [Text.Encoding]::UTF8)
  $smCount = [regex]::Matches($sm, '<loc>').Count
  Check "Sitemap count vs pages" ($smCount -eq $indexable.Count) ($smCount.ToString() + " vs " + $indexable.Count)
  if($sm -notmatch 'https://cyco\.top/'){ Check "Sitemap domain" $false "missing cyco.top" } else { Check "Sitemap domain" $true "cyco.top" }
}else{ Check "Sitemap exists" $false "sitemap.xml not found" }

# ---- 5) version consistency ----
$siteJs = [IO.File]::ReadAllText((Join-Path $root "_assets\site.js"), [Text.Encoding]::UTF8)
$ver = [regex]::Match($siteJs, 'S\.VERSION\s*=\s*"([^"]+)"').Groups[1].Value
$index = [IO.File]::ReadAllText((Join-Path $root "index.html"), [Text.Encoding]::UTF8)
$idxHas = $index -match [regex]::Escape($ver)
$changelog = [IO.File]::ReadAllText((Join-Path $root "CHANGELOG.md"), [Text.Encoding]::UTF8)
$clHas = $changelog -match [regex]::Escape(($ver -split '\(')[0])
Check "Version single-source" ($idxHas -and $clHas) ($ver + " in index=" + $idxHas + " changelog=" + $clHas)
# sw.js CACHE name must follow site version (e.g. V2.0.9 -> hrl-site-v2.0.9)
$swContent = [IO.File]::ReadAllText((Join-Path $root "sw.js"), [Text.Encoding]::UTF8)
$swCache = [regex]::Match($swContent, 'var\s+CACHE\s*=\s*"hrl-site-v([^"]+)"').Groups[1].Value
$verNum = ($ver -split '\(')[0] -replace '^V',''
Check "sw.js CACHE follows version" ($swCache -eq $verNum) ("cache=" + $swCache + " ver=" + $verNum)
# V2.1.14: README version line + sw.js header comment also follow site version
# (both drifted once in V2.1.13 era; no Chinese literals here - build from code points, PS5.1 GBK-safe)
$zuixinbanben = [string]::Join('', [char]0x6700, [char]0x65B0, [char]0x7248, [char]0x672C)
$banben = [string]::Join('', [char]0x7248, [char]0x672C)
$verShort = ($ver -split '\(')[0]
$readme = [IO.File]::ReadAllText((Join-Path $root "README.md"), [Text.Encoding]::UTF8)
$rmVer = [regex]::Match($readme, [regex]::Escape($zuixinbanben) + '\s*\*\*(V[^*]+)\*\*').Groups[1].Value
Check "README version follows site" ($rmVer -eq $verShort) ("readme=" + $rmVer + " ver=" + $verShort)
$swHead = [regex]::Match($swContent, [regex]::Escape($banben) + ':\s*(V[0-9][0-9.]*)').Groups[1].Value
Check "sw.js header follows version" ($swHead -eq $verShort) ("swhead=" + $swHead + " ver=" + $verShort)
# ---- 5b) V2.1.14 fog guard: a bare html:not([data-theme-early...]) selector (no descendant)
# whose block sets opacity would paint the WHOLE root translucent (the "fog" bug).
$root2 = $root   # V2.1.19 fix: was (Get-Location).Path, ignoring -Root when run from another CWD
$toolsDir2 = [string]::Join('', [char]0x672C, [char]0x5730, [char]0x5DE5, [char]0x5177)
$d3dir2 = '00_3D' + [string]::Join('', [char]0x89E3, [char]0x5256)
$scanFiles = Get-ChildItem -Path $root2 -Recurse -Include *.html,*.css,*.js -File | Where-Object {
  $p = $_.FullName
  ($p -notmatch '\\lib\\') -and ($_.Name -notmatch '\.min\.') -and
  ($p -notmatch ('\\' + $toolsDir2 + '\\')) -and ($p -notmatch '\\\.git\\') -and
  ($p -notmatch '\\\.zcode\\') -and ($p -notmatch ('\\' + $d3dir2 + '\\'))
}
$bareRe = 'html:not\(\[data-theme-early=(?:"dark"|dark|''dark'')\]\)\s*\{[^}]*opacity'
$bareHits = 0
foreach($bf in $scanFiles){
  $bt = [IO.File]::ReadAllText($bf.FullName, [Text.Encoding]::UTF8)
  $bareHits += [regex]::Matches($bt, $bareRe).Count
}
Check "Root fog guard (bare selector + opacity)" ($bareHits -eq 0) ("hits=" + $bareHits)

# ---- 6) quiz/glossary data sync (data files vs display pages) ----
# NOTE: no Chinese literals here - PS 5.1 reads BOM-less UTF-8 scripts as GBK and mangles them
$quizBank = [IO.File]::ReadAllText((Join-Path $root "_assets\quiz-bank.js"), [Text.Encoding]::UTF8)
$quizPage = $pages | Where-Object { $_.FullName -match '\\06_[^\\]*\\03_[^\\]*\.html$' } | Select-Object -First 1
$gh1 = 0
$qbCount = [regex]::Matches($quizBank, '\bq:"').Count
if($quizPage){
  $quizHtml = [IO.File]::ReadAllText($quizPage.FullName, [Text.Encoding]::UTF8)
  if($quizHtml -match 'data-runtime-quiz'){ $gh1 = $qbCount }   # V2.1.4 runtime-rendered page: single source
  else { $gh1 = [regex]::Matches($quizHtml, 'class="quiz-q"').Count }
}
Check "Quiz bank sync" (($qbCount -eq $gh1) -and ($gh1 -gt 0)) ($qbCount.ToString() + " vs " + $gh1)
$glossJs = [IO.File]::ReadAllText((Join-Path $root "_assets\glossary-tip.js"), [Text.Encoding]::UTF8)
$glossPage = $pages | Where-Object { $_.FullName -match '\\06_[^\\]*\\01_[^\\]*\.html$' } | Select-Object -First 1
$gh2 = 0
if($glossPage){ $glossHtml = [IO.File]::ReadAllText($glossPage.FullName, [Text.Encoding]::UTF8); $gh2 = [regex]::Matches($glossHtml, 'class="term-card"').Count }
$gjCount = [regex]::Matches($glossJs, '(?m)^\s*"[^"]+":\s*"').Count
Check "Glossary tips <= dict page" (($gjCount -le $gh2) -and ($gjCount -gt 0)) ($gjCount.ToString() + " vs " + $gh2)

# ---- 7) pageId vs page-meta / SITE_SECTIONS ----
$metaContent = [IO.File]::ReadAllText((Join-Path $root "_assets\page-meta.js"), [Text.Encoding]::UTF8)
$metaKeys = [regex]::Matches($metaContent, '"(\d\d-\d\d)":\s*\{') | ForEach-Object { $_.Groups[1].Value }
$pageIds = @()
foreach($p in $indexablePages){
  $c = [IO.File]::ReadAllText($p.FullName, [Text.Encoding]::UTF8)
  $m = [regex]::Match($c, 'pageId:\s*"(\d\d-\d\d)"')
  if($m.Success){ $pageIds += $m.Groups[1].Value }
}
$missingMeta = $pageIds | Where-Object { $_ -notin $metaKeys }
$orphanMeta = $metaKeys | Where-Object { $_ -notin $pageIds }
Check "pageId vs page-meta" (($missingMeta.Count -eq 0) -and ($orphanMeta.Count -eq 0)) (("meta=" + $metaKeys.Count) + " pages=" + $pageIds.Count)
$missingMeta | Select-Object -First 8 | ForEach-Object { Write-Host "   META-MISSING: $_" }
$orphanMeta | Select-Object -First 8 | ForEach-Object { Write-Host "   META-ORPHAN: $_" }
$secSecFile = Join-Path $root "_assets\site-sections.js"
if(Test-Path $secSecFile){ $secContent = [IO.File]::ReadAllText($secSecFile, [Text.Encoding]::UTF8) } else { $secContent = [IO.File]::ReadAllText((Join-Path $root "index.html"), [Text.Encoding]::UTF8) }
$secIds = [regex]::Matches($secContent, '"(\d\d-\d\d)"') | ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique
$secOnly = $secIds | Where-Object { $_ -notin $metaKeys }
Check "SITE_SECTIONS vs page-meta" ($secOnly.Count -eq 0) (("sections=" + $secIds.Count) + " meta=" + $metaKeys.Count)
$secOnly | Select-Object -First 8 | ForEach-Object { Write-Host "   SECTION-ONLY: $_" }

# ---- 8) interview/quest data files vs display pages (V2.0.9) ----
# item ids look like 'zkl-01' (contain a dash); subject ids like 'zkl' do not.
# NOTE: no Chinese literals in this .ps1 (PS 5.1 GBK pitfall) - match pages via $pages regex
$ibA = [IO.File]::ReadAllText((Join-Path $root "_assets\ib-data-a.js"), [Text.Encoding]::UTF8)
$ibB = [IO.File]::ReadAllText((Join-Path $root "_assets\ib-data-b.js"), [Text.Encoding]::UTF8)
$ibC = [IO.File]::ReadAllText((Join-Path $root "_assets\ib-data-c.js"), [Text.Encoding]::UTF8)
$ibD = [IO.File]::ReadAllText((Join-Path $root "_assets\ib-data-d.js"), [Text.Encoding]::UTF8)
# V2.1.7 fix: ib-data-c (added in V2.1.6) was missing from the count -> 117 vs 150 false FAIL
# V2.1.22 fix: ib-data-d (control/mechatronics basics pack) added the same way
$ibCount = ([regex]::Matches($ibA, "\{ id:'[a-z]+-\d+'") + [regex]::Matches($ibB, "\{ id:'[a-z]+-\d+'") + [regex]::Matches($ibC, "\{ id:'[a-z]+-\d+'") + [regex]::Matches($ibD, "\{ id:'[a-z]+-\d+'")).Count
$ibPage = $pages | Where-Object { $_.FullName -match '\\06_[^\\]*\\11_[^\\]*\.html$' } | Select-Object -First 1
$ibPageHas = $false
$ibDecl = "?"
if($ibPage){
  $ibHtml = [IO.File]::ReadAllText($ibPage.FullName, [Text.Encoding]::UTF8)
  $m = [regex]::Match($ibHtml, '(\d{2,3})\D{0,4}?\u9898')   # NNN + CJK char for "ti"
  if(-not $m.Success){ $m = [regex]::Match($ibHtml, '(\d{2,3})\s*\u9898') }   # V2.1.19: '\x9898' branch was dead (\x takes 2 hex digits) and the bare (\d{2,3}) fallback could grab ANY first number
  if($m.Success -and $m.Groups[1].Value){ $ibDecl = $m.Groups[1].Value }
  $ibPageHas = ($ibDecl -eq [string]$ibCount)
}
Check "Interview bank sync" $ibPageHas ("ib-items=" + $ibCount + " page-declared=" + $ibDecl)
$qst = [IO.File]::ReadAllText((Join-Path $root "_assets\quest-data.js"), [Text.Encoding]::UTF8)
$lvCount = [regex]::Matches($qst, "\{ id:'[A-Z][A-Z0-9]*',\s*w:").Count
$qPage = $pages | Where-Object { $_.FullName -match '\\06_[^\\]*\\12_[^\\]*\.html$' } | Select-Object -First 1
$qPageHas = $false
if($qPage){
  $qHtml = [IO.File]::ReadAllText($qPage.FullName, [Text.Encoding]::UTF8)
  # CJK char for "guan" after the count, e.g. 21 + guan
  $qPageHas = $qHtml -match (([string]$lvCount) + "\s*\u5173")
}
Check "Quest levels sync" $qPageHas ("levels=" + $lvCount + " page-mentions-match=" + $qPageHas)

# ---- 9) C1: <script> tag balance (V2.1.7: unclosed/residue script tag guard) ----
$tagFail = @()
foreach($f in $pages){
  $c = [IO.File]::ReadAllText($f.FullName, [Text.Encoding]::UTF8)
  $openTags = [regex]::Matches($c, '<script\b').Count
  # count escaped <\/script> too: document.write('<script...><\/script>') templates (importmap fallback)
  $closeTags = ([regex]::Matches($c, '</script>') + [regex]::Matches($c, '<\\/script>')).Count
  if($openTags -ne $closeTags){ $tagFail += ($f.Name + " open=" + $openTags + " close=" + $closeTags) }
}
Check "C1 script tag balance" ($tagFail.Count -eq 0) ($tagFail.Count.ToString() + " unbalanced files")
$tagFail | Select-Object -First 6 | ForEach-Object { Write-Host "   SCRIPT-TAG: $_" }

# ---- 10) C2: KaTeX loader single source (V2.1.7) ----
# The ONLY KaTeX CDN list must live in site.js (KatexLoader). Pages and other JS
# files must not embed their own katex CDN urls (drift guard: ai-assistant.js and
# quest page both regressed to npmmirror single-source once already).
$katexCdn = '(npmmirror\.com|cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)[^"''\s>]*katex'
$katexStray = @()
foreach($f in $pages){
  $c = [IO.File]::ReadAllText($f.FullName, [Text.Encoding]::UTF8)
  if($c -match $katexCdn){ $katexStray += $f.Name }
}
foreach($j in $jsFiles){
  if($j.Name -ieq 'site.js'){ continue }
  $c = [IO.File]::ReadAllText($j.FullName, [Text.Encoding]::UTF8)
  if($c -match $katexCdn){ $katexStray += $j.Name }
}
$katJsCnt = [regex]::Matches($siteJs, 'katex\.min\.js').Count
$katCssCnt = [regex]::Matches($siteJs, 'katex\.min\.css').Count
$katOk = (($siteJs -match 'KatexLoader') -and ($katJsCnt -ge 4) -and ($katCssCnt -ge 4) -and ($katexStray.Count -eq 0))
Check "C2 KaTeX loader single-source" $katOk ("site.js js=" + $katJsCnt + " css=" + $katCssCnt + " stray=" + $katexStray.Count)
$katexStray | Select-Object -First 6 | ForEach-Object { Write-Host "   KATEX-STRAY: $_" }

# ---- 11) C3: SITE_STATS vs real ib-data counts (V2.1.7) ----
$ibItemRe = "\{ id:'[a-z]+-\d+'"
$ibSubjRe = "\{ id:'[a-z]+', name:"
$ibTotal = ([regex]::Matches($ibA, $ibItemRe) + [regex]::Matches($ibB, $ibItemRe) + [regex]::Matches($ibC, $ibItemRe) + [regex]::Matches($ibD, $ibItemRe)).Count
$ibSubj = ([regex]::Matches($ibA, $ibSubjRe) + [regex]::Matches($ibB, $ibSubjRe) + [regex]::Matches($ibC, $ibSubjRe) + [regex]::Matches($ibD, $ibSubjRe)).Count
$statsM = [regex]::Match($siteJs, 'S\.STATS\s*=\s*\{[^}]*ibSubjects:\s*(\d+)[^}]*ibItems:\s*(\d+)')
$stOk = $statsM.Success -and ([int]$statsM.Groups[1].Value -eq $ibSubj) -and ([int]$statsM.Groups[2].Value -eq $ibTotal)
Check "C3 SITE_STATS vs ib-data" $stOk ("stats=" + $statsM.Groups[1].Value + "subj/" + $statsM.Groups[2].Value + "items real=" + $ibSubj + "subj/" + $ibTotal + "items")

# ---- 12) C4: localStorage key prefix whitelist (V2.1.7) ----
# Allowed: humanoid-* (site data) / site-* (chrome) / robot-* (3D pages) / __t (selftest probe)
$lsKeyRe = 'localStorage\.(getItem|setItem|removeItem)\(\s*["'']([^"'']+)["'']'
$badKeys = @()
foreach($j in $jsFiles){
  $c = [IO.File]::ReadAllText($j.FullName, [Text.Encoding]::UTF8)
  foreach($m in [regex]::Matches($c, $lsKeyRe)){
    $k = $m.Groups[2].Value
    if($k -notmatch '^(humanoid-|site-|robot-|__t)'){ $badKeys += ($j.Name + " -> " + $k) }
  }
}
foreach($f in $pages){
  $c = [IO.File]::ReadAllText($f.FullName, [Text.Encoding]::UTF8)
  foreach($m in [regex]::Matches($c, $lsKeyRe)){
    $k = $m.Groups[2].Value
    if($k -notmatch '^(humanoid-|site-|robot-|__t)'){ $badKeys += ($f.Name + " -> " + $k) }
  }
}
Check "C4 localStorage key prefixes" ($badKeys.Count -eq 0) ($badKeys.Count.ToString() + " off-prefix keys")
$badKeys | Select-Object -First 6 | ForEach-Object { Write-Host "   LS-KEY: $_" }

# ---- 13) C5: og:description page count in sync (V2.1.7) ----
# og number == statPages placeholder == SITE_SECTIONS ids + 1 (homepage)
$ogM = [regex]::Match($index, 'og:description" content="[^"]*?(?<!\d)(\d{2,3})(?!\d)')
$ogPages = if($ogM.Success){ [int]$ogM.Groups[1].Value } else { -1 }
$phM = [regex]::Match($index, 'id="statPages">(\d+)<')
$phPages = if($phM.Success){ [int]$phM.Groups[1].Value } else { -2 }
$c5ok = ($ogPages -eq $phPages) -and ($phPages -eq ($secIds.Count + 1))
Check "C5 og pages count sync" $c5ok ("og=" + $ogPages + " placeholder=" + $phPages + " sections+1=" + ($secIds.Count + 1))

# ---- 14) C6: 3D engine local lib path guard (V2.1.17, AUDIT A-35) ----
# dynamic import() resolves relative to the MODULE url (js/app.module.js), so LOC must be '../lib/'
# ('./lib/' would request js/lib/ -> 404, silently masked by the CDN fallback chain)
$d3dir3 = '00_3D' + [string]::Join('', [char]0x89E3, [char]0x5256)
$c6file = Join-Path $root (Join-Path $d3dir3 ("js" + [char]92 + "app.module.js"))
$c6ok = $false; $c6detail = "file missing"
if(Test-Path $c6file){
  $c6content = [IO.File]::ReadAllText($c6file, [Text.Encoding]::UTF8)
  $c6m = [regex]::Match($c6content, "var LOC='([^']+)'")
  if($c6m.Success){
    $c6ok = ($c6m.Groups[1].Value -eq '../lib/')
    $c6detail = "LOC='" + $c6m.Groups[1].Value + "' (expect ../lib)"
  } else { $c6detail = "LOC declaration not found" }
}
Check "C6 3D engine lib path" $c6ok $c6detail

# ---- 14b) C21: three.js single-copy guard (V2.2.37, AUDIT A-79) ----
# Root cause: index.html imported three from CDN while RoomEnvironment.js used a RELATIVE
# import to the local lib -> two different URLs = two full downloads (1.21MB each) + two
# unrelated module instances. Guard: (a) every LOCAL three reference must point at the min
# build, (b) index.html must not preload a CDN three alongside the local one.
$c21bad = @()
$libDir = Join-Path $root (Join-Path $d3dir3 ("lib" + [char]92 + "addons"))
if(Test-Path $libDir){
  Get-ChildItem -Path $libDir -Recurse -File -Filter *.js | ForEach-Object {
    $t = [IO.File]::ReadAllText($_.FullName, [Text.Encoding]::UTF8)
    # relative import to the NON-min build is the defect
    if($t -match "from\s+['""]\.\./\.\./three\.module\.js['""]"){
      $c21bad += ($_.Name + ": imports non-min three.module.js")
    }
  }
}
$localRefs = @(
  (Join-Path $root ("index.html")),
  (Join-Path $root (Join-Path $d3dir3 ("js" + [char]92 + "app.module.js"))),
  (Join-Path $root (Join-Path $d3dir3 ("lib" + [char]92 + "orbit-kit.js")))
)
foreach($f in $localRefs){
  if(-not (Test-Path $f)){ continue }
  $t = [IO.File]::ReadAllText($f, [Text.Encoding]::UTF8)
  # any LOCAL (non-http) reference to the non-min build
  foreach($mm in [regex]::Matches($t, "['""](?!https?:)([^'""]*?)three\.module\.js['""]")){
    $c21bad += ((Split-Path $f -Leaf) + ": local ref to non-min build -> " + $mm.Groups[1].Value)
  }
}
# index.html must not preload CDN three together with local (double download)
$idx = [IO.File]::ReadAllText((Join-Path $root "index.html"), [Text.Encoding]::UTF8)
$cdnPre = ([regex]::Matches($idx, 'modulepreload[^>]*https?://[^"]*three')).Count
if($cdnPre -gt 0){ $c21bad += "index.html: preloads CDN three (double download)" }
Check "C21 three single copy" ($c21bad.Count -eq 0) ($c21bad.Count.ToString() + " issues")
$c21bad | Select-Object -First 8 | ForEach-Object { Write-Host ("   THREE: " + $_) }

# ---- 14c) C22: role=button keyboard reachability (V2.2.37) ----
# Non-semantic elements carrying onclick are unreachable by keyboard unless they get
# role="button" + tabindex="0". The Enter/Space trigger itself lives in site.js
# (initRoleButtonKeys, delegated), so this only guards the static attributes.
$c22bad = @()
$c22n = 0
foreach($f in $indexablePages){
  $t = [IO.File]::ReadAllText($f.FullName, [Text.Encoding]::UTF8)
  foreach($mm in [regex]::Matches($t, '<(div|span|li|p|td|section)\b[^>]*\sonclick\s*=\s*"[^"]*"[^>]*>')){
    $tag = $mm.Value
    # skip matches that are actually inside a JS string literal (3D page builds these)
    if($tag -match '\+\s*' -or $tag -match 'html\s*\+=') { continue }
    $c22n++
    if($tag -notmatch '\brole\s*=' -or $tag -notmatch '\btabindex\s*='){
      $ln = ($t.Substring(0, $mm.Index) -split "`n").Count
      $c22bad += ((Split-Path $f.FullName -Leaf) + ":" + $ln + " onclick without role+tabindex")
    }
  }
}
Check "C22 role=button reachability" ($c22bad.Count -eq 0) ($c22n.ToString() + " onclick elements, " + $c22bad.Count.ToString() + " unreachable")
$c22bad | Select-Object -First 8 | ForEach-Object { Write-Host ("   A11Y: " + $_) }

# ---- 15) C7: privacy scan before deploy (V2.1.18) ----
# delegates to node script (cross-env reliable): API-key shapes / win user paths / private IPs / unknown emails / mobiles
# (path built from char codes: "_本地工具/检查隐私.js" — ASCII-safe for PS5.1 GBK)
$c7dir = Join-Path $root ("_" + [string]::Join('', [char]0x672C, [char]0x5730, [char]0x5DE5, [char]0x5177))
$c7js = Join-Path $c7dir ([string]::Join('', [char]0x68C0, [char]0x67E5, [char]0x9690, [char]0x79C1) + '.js')
$c7ok = $false; $c7detail = "script missing"
if(Test-Path $c7js){
  $c7out = & node $c7js 2>&1
  $c7ok = ($LASTEXITCODE -eq 0)
  $c7detail = ([string]($c7out | Select-Object -Last 1))
}
Check "C7 privacy scan" $c7ok $c7detail

# ---- 16) C8: dedup guard for esc/loadScript (V2.1.18, AUDIT A-22) ----
# quiz/quest pages must NOT re-declare function esc( / function loadScript( — they now reference Site.esc / Site.loadScript
$c8bad = @()
foreach($f in $pages){
  if($f.Name -notlike '11_*' -and $f.Name -notlike '12_*'){ continue }
  $c = [IO.File]::ReadAllText($f.FullName, [Text.Encoding]::UTF8)
  if($c -match 'function\s+esc\s*\('){ $c8bad += ($f.Name + " re-declares esc()") }
  if($c -match 'function\s+loadScript\s*\('){ $c8bad += ($f.Name + " re-declares loadScript()") }
}
Check "C8 esc/loadScript dedup" ($c8bad.Count -eq 0) ($c8bad.Count.ToString() + " re-declarations")
$c8bad | Select-Object -First 4 | ForEach-Object { Write-Output ("   DUP: " + $_) }



# ---- C9: path-data integrity (path layer) ----
$pdRoot = $root   # V2.1.19 fix: was (Get-Location).Path, ignoring -Root
$pdFile = Join-Path $pdRoot "_assets\path-data.js"
$pdOk = $false; $pdDetail = "file missing"
if(Test-Path $pdFile){
  $pdContent = [IO.File]::ReadAllText($pdFile, [Text.Encoding]::UTF8)
  $pdIds = @([regex]::Matches($pdContent, 'id:\s*"(\d\d-\d\d)"') | ForEach-Object { $_.Groups[1].Value })
  $pdSecContent = [IO.File]::ReadAllText((Join-Path $pdRoot "_assets\site-sections.js"), [Text.Encoding]::UTF8)
  $pdSecIds = [regex]::Matches($pdSecContent, '"(\d\d-\d\d)"') | ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique
  $pdMissing = @($pdIds | Where-Object { $_ -notin $pdSecIds })
  $pdDup = 0
  $pdChunks = [regex]::Split($pdContent, 'id:\s*"p-[a-z]+"') | Where-Object { $_ -match 'stages' }
  foreach($ck in $pdChunks){
    $idsIn = @([regex]::Matches($ck, 'id:\s*"(\d\d-\d\d)"') | ForEach-Object { $_.Groups[1].Value })
    if($idsIn.Count -ne ($idsIn | Sort-Object -Unique).Count){ $pdDup++ }
  }
  $pdOk = (($pdMissing.Count -eq 0) -and ($pdDup -eq 0) -and ($pdIds.Count -ge 30))
  $pdDetail = "ids=" + $pdIds.Count + " missing=" + $pdMissing.Count + " dupInPath=" + $pdDup
}
Check "C9 path-data integrity" $pdOk $pdDetail

# ---- C10: data-file link audit (V2.1.19) ----
# HTML link audit (#2) never sees links inside JS data files:
#   ib-data-a/b/c.js  item links[].u + subject rel[].u   (resolve relative to the 06_* hosting dir)
#   quiz-bank.js      link.u                             (same hosting dir)
#   quest-data.js     Q.*.link.u                         (same hosting dir)
#   path-data.js      pages[].u                          (site-root relative AND must equal a search-index u,
#                                                         the alignment path-data.js header promises)
$hostDir = $null
if($ibPage){ $hostDir = $ibPage.DirectoryName }
if(-not $hostDir){
  $d08 = Get-ChildItem -Path $root -Directory | Where-Object { $_.Name -like '06_*' } | Select-Object -First 1
  if($d08){ $hostDir = $d08.FullName }
}
$dataLinkMiss = @()
if($hostDir){
  foreach($df in @($ibA, $ibB, $ibC, $ibD, $quizBank, $qst)){
    foreach($m in [regex]::Matches($df, "u:\s*'([^']+)'")){
      $u = ($m.Groups[1].Value -split '\?')[0] -split '#'
      $u = $u[0]
      if($u -match '^(https?:|mailto:|javascript:|data:)' -or $u -eq ''){ continue }
      $full = [IO.Path]::GetFullPath((Join-Path $hostDir $u))
      if(-not (Test-Path $full)){ $dataLinkMiss += ("data:" + $u) }
    }
  }
  if($pdContent){
    foreach($m in [regex]::Matches($pdContent, 'u:\s*"([^"]+)"')){
      $u = ($m.Groups[1].Value -split '\?')[0]
      if(-not ($idxUrls -contains $u)){ $dataLinkMiss += ("path-not-in-index:" + $u) }
      elseif(-not (Test-Path (Join-Path $root ($u -replace '/','\')))){ $dataLinkMiss += ("path-missing:" + $u) }
    }
  }
} else { $dataLinkMiss += "06_* hosting dir not found" }
Check "C10 data-file links" (($dataLinkMiss.Count -eq 0) -and ($null -ne $hostDir)) ($dataLinkMiss.Count.ToString() + " broken/unaligned")
$dataLinkMiss | Select-Object -First 8 | ForEach-Object { Write-Host ("   DATALINK: " + $_) }

# ---- C11: quest-data reference integrity (V2.1.19) ----
# 'ref:xx-nn' must exist in ib item ids; 'qb:N' must match a quiz-bank entry id (1..60);
# 'q:qxxx' must exist in the Q object; every Q entry answer must be A-D with exactly 4 options.
$ibIdList = @()
foreach($m in [regex]::Matches(($ibA + $ibB + $ibC + $ibD), "\{ id:'([a-z]+-\d+)'")){ $ibIdList += $m.Groups[1].Value }
$qbIdList = @([regex]::Matches($quizBank, '\bid:(\d+)') | ForEach-Object { $_.Groups[1].Value })
$qKeyList = @([regex]::Matches($qst, "(?m)^\s*(q\d+):\{") | ForEach-Object { $_.Groups[1].Value })
$refBad = @(); $qbBad = @(); $qRefBad = @()
foreach($m in [regex]::Matches($qst, "'ref:([a-z]+-\d+)'")){
  if($ibIdList -notcontains $m.Groups[1].Value){ $refBad += $m.Groups[1].Value }
}
foreach($m in [regex]::Matches($qst, "'qb:(\d+)'")){
  if($qbIdList -notcontains $m.Groups[1].Value){ $qbBad += $m.Groups[1].Value }
}
foreach($m in [regex]::Matches($qst, "'q:(q\d+)'")){
  if($qKeyList -notcontains $m.Groups[1].Value){ $qRefBad += $m.Groups[1].Value }
}
$ansBad = 0; $optBad = 0
foreach($m in [regex]::Matches($qst, "a:'([A-E])'")){ if($m.Groups[1].Value -notin @('A','B','C','D')){ $ansBad++ } }
foreach($m in [regex]::Matches($qst, "o:\[(.*?)\]\s*,\s*a:'")){
  $optCnt = [regex]::Matches($m.Groups[1].Value, "'[^']*'").Count
  if($optCnt -ne 4){ $optBad++ }
}
$c11bad = $refBad.Count + $qbBad.Count + $qRefBad.Count + $ansBad + $optBad
Check "C11 quest refs" ($c11bad -eq 0) ("ref=" + $refBad.Count + " qb=" + $qbBad.Count + " q=" + $qRefBad.Count + " ans=" + $ansBad + " opts=" + $optBad)
$refBad + $qbBad + $qRefBad | Select-Object -First 8 | ForEach-Object { Write-Host ("   QUEST-REF: " + $_) }

# ---- C12: learning-map integrity (V2.1.19) ----
# 06_学习地图.html must: reference only existing files, cover every SITE_SECTIONS id,
# group every SITE_SECTIONS key; plus S.STATS.pages must equal sections+1 (V2.1.16 blank-page class).
$mapPage = $pages | Where-Object { $_.FullName -match '\\06_[^\\]*\\06_[^\\]*\.html$' } | Select-Object -First 1
$c12bad = @(); $mapNodeCnt = 0; $grpKeyCnt = 0
if($mapPage){
  $mapHtml = [IO.File]::ReadAllText($mapPage.FullName, [Text.Encoding]::UTF8)
  foreach($m in [regex]::Matches($mapHtml, 'id:\s*"(\d\d-\d\d)",\s*t:\s*"[^"]*",\s*u:\s*"([^"]+)"')){
    $mapNodeCnt++
    $mu = ($m.Groups[2].Value -split '\?')[0]
    if(-not (Test-Path ([IO.Path]::GetFullPath((Join-Path $mapPage.DirectoryName $mu))))){ $c12bad += ("map-missing:" + $m.Groups[1].Value) }
  }
  foreach($sid in ($secIds | Select-Object -Unique)){
    if(-not ($mapHtml -match ('id:\s*"' + $sid + '"'))){ $c12bad += ("map-no-node:" + $sid) }
  }
  $grpKeys = @([regex]::Matches($mapHtml, 'key:\s*"(\d\d)"') | ForEach-Object { $_.Groups[1].Value })
  $grpKeyCnt = $grpKeys.Count
  foreach($sk in ([regex]::Matches($secContent, 'key:\s*"(\d\d)"') | ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique)){
    if($grpKeys -notcontains $sk){ $c12bad += ("map-no-group:" + $sk) }
  }
} else { $c12bad += "map page not found" }
$statsPagesM = [regex]::Match($siteJs, 'S\.STATS\s*=\s*\{[^}]*pages:\s*(\d+)')
if($statsPagesM.Success -and ([int]$statsPagesM.Groups[1].Value -ne ($secIds.Count + 1))){ $c12bad += ("stats-pages:" + $statsPagesM.Groups[1].Value) }
Check "C12 learning-map integrity" ($c12bad.Count -eq 0) ("nodes=" + $mapNodeCnt + " groups=" + $grpKeyCnt + " bad=" + $c12bad.Count)
$c12bad | Select-Object -First 8 | ForEach-Object { Write-Host ("   MAP: " + $_) }

# ---- C13: interview-bank count copy spots (V2.1.19) ----
# "N 学科 M 题" lives in ~8 hand-written spots; C3 only guards site.js. Chinese literals stay
# ASCII-safe via regex \uXXXX escapes (PS 5.1 reads BOM-less UTF-8 sources as GBK).
#   \u5B66\u79D1=学科  \u9898=题  \u9053=道  \u4E2A=个  \u53EF\u5206=可分  \u56FE\u6587\u8BE6\u89E3=图文详解
#   \u4EBA\u5DE5\u7F16\u5199=人工编写  \u5237\u9898=刷题  \u542B\u5DE5\u7A0B\u5B9E\u8DF5\u9898=含工程实践题
$c13bad = @()
$c13spots = @(
  @("index-sec8",   $index,      '(\d{2,3})\s*\u5B66\u79D1\s*(\d{2,3})\s*\u9053', 2),
  @("index-tool",   $index,      '\u00B7\s*(\d{2,3})\s*\u5B66\u79D1\s*(\d{2,3})\s*\u9898\(\u542B\u5DE5\u7A0B\u5B9E\u8DF5\u9898', 2),
  @("11-title",     $ibHtml,     '<title>[^<]*\((\d{2,3})\s*\u5B66\u79D1\s*(\d{2,3})\s*\u9898\)</title>', 2),
  @("11-hero",      $ibHtml,     '(\d{2,3})\s*\u4E2A\s*\u5B66\u79D1\s*\u00B7\s*(\d{2,3})\s*\u9053', 2),
  @("11-tag",       $ibHtml,     '(\d{2,3})\s*\u5B66\u79D1</span>', 1, 'subj'),
  @("11-usage",     $ibHtml,     '(\d{2,3})\s*\u5B66\u79D1\s*\u53EF\u5206', 1, 'subj'),
  @("12-card",      $qHtml,      '(\d{2,3})\s*\u5B66\u79D1\s*(\d{2,3})\s*\u9898\u56FE\u6587\u8BE6\u89E3', 2),
  @("page-meta",    $metaContent, 'verified:"(\d{2,3})\s*\u9898\u4EBA\u5DE5\u7F16\u5199"', 1, 'total'),
  @("path-desc",    $pdContent,  '(\d{2,3})\s*\u5B66\u79D1\s*(\d{2,3})\s*\u9898\u5237\u9898', 2),
  @("readme",       $readme,     '(\d{2,3})\s*\u5B66\u79D1\s*(\d{2,3})\s*\u9898', 2)
)
foreach($sp in $c13spots){
  $m13 = [regex]::Match($sp[1], $sp[2])
  $c13ok = $m13.Success
  if($c13ok -and $sp[3] -eq 2){ $c13ok = (([int]$m13.Groups[1].Value -eq $ibSubj) -and ([int]$m13.Groups[2].Value -eq $ibTotal)) }
  if($c13ok -and $sp[3] -eq 1){
    # 5th element picks the expected value: 'subj' for subject-count copy, 'total' for item-count copy
    $expect = if($sp.Count -ge 5){ $sp[4] } else { 'total' }
    $ref = if($expect -eq 'subj'){ $ibSubj } else { $ibTotal }
    $c13ok = ([int]$m13.Groups[1].Value -eq $ref)
  }
  if(-not $c13ok){ $c13bad += $sp[0] }
}
Check "C13 ib count copy spots" ($c13bad.Count -eq 0) ($c13bad.Count.ToString() + " stale spots (real=" + $ibSubj + "subj/" + $ibTotal + "items)")
$c13bad | Select-Object -First 10 | ForEach-Object { Write-Host ("   STALE: " + $_) }

# ---- C14: SW cache ownership + XSS hotspot guards (V2.1.28, AUDIT A-57/A-58/A-59) ----
# A-57 dual-SW cache war: root sw.js may only purge hrl-site-* caches, the 3D sw.js only robot-3d-*
#      (both SWs share one CacheStorage; unprefixed purge = the other side loses its cache every release)
# A-58/A-59 reflected XSS hotspots: 404 jump msg must stay textContent; ai ctx must go through escHtml
$c14bad = @()
$c14root = Join-Path $root "sw.js"
$c14sw3d = Join-Path $root (Join-Path $d3dir3 "sw.js")
$c14f404 = Join-Path $root "404.html"
$c14d06 = "06_" + [string]::Join('', [char]0x5B66, [char]0x4E60, [char]0x5DE5, [char]0x5177)
$c14f13 = Join-Path $root (Join-Path $c14d06 ("13_AI" + [string]::Join('', [char]0x7B54, [char]0x7591, [char]0x52A9, [char]0x624B) + ".html"))
if(Test-Path $c14root){
  if(([IO.File]::ReadAllText($c14root, [Text.Encoding]::UTF8)) -notmatch 'indexOf\("hrl-site-"\)\s*===\s*0'){ $c14bad += "root sw.js missing hrl-site- ownership filter" }
} else { $c14bad += "root sw.js missing" }
if(Test-Path $c14sw3d){
  if(([IO.File]::ReadAllText($c14sw3d, [Text.Encoding]::UTF8)) -notmatch "indexOf\('robot-3d-'\)\s*===\s*0"){ $c14bad += "3D sw.js missing robot-3d- ownership filter" }
} else { $c14bad += "3D sw.js missing" }
if(Test-Path $c14f404){
  if(([IO.File]::ReadAllText($c14f404, [Text.Encoding]::UTF8)) -match 'msg\.innerHTML'){ $c14bad += "404.html msg.innerHTML regression" }
} else { $c14bad += "404.html missing" }
if(Test-Path $c14f13){
  if(([IO.File]::ReadAllText($c14f13, [Text.Encoding]::UTF8)) -notmatch 'escHtml\(ctxSubject\)'){ $c14bad += "13 AI page ctx not escaped" }
} else { $c14bad += "13 AI page missing" }
Check "C14 sw cache ownership + xss hotspots" ($c14bad.Count -eq 0) ($c14bad.Count.ToString() + " problems")
$c14bad | Select-Object -First 10 | ForEach-Object { Write-Host ("   BAD: " + $_) }

# ---- C15: shared JS files syntax (node --check, V2.1.29 batch-1/3/4) ----
# _assets modules load on every page; a syntax error kills all of them site-wide.
# node missing => SKIP (record as pass-with-note, CI without node stays green)
$c15bad = @(); $c15checked = 0
if (Get-Command node -ErrorAction SilentlyContinue) {
  $c15dir = Join-Path $root "_assets"
  if (Test-Path $c15dir) {
    Get-ChildItem -Path $c15dir -Filter "*.js" | ForEach-Object {
      $c15checked++
      $null = & node --check $_.FullName 2>&1
      if ($LASTEXITCODE -ne 0) { $c15bad += $_.Name }
    }
  }
  $null = & node --check (Join-Path $root "sw.js") 2>&1
  if ($LASTEXITCODE -ne 0) { $c15bad += "sw.js" }
  Check "C15 shared js syntax (node --check)" ($c15bad.Count -eq 0) ($c15checked.ToString() + " files checked")
  $c15bad | Select-Object -First 8 | ForEach-Object { Write-Host ("   SYNTAX: " + $_) }
} else {
  Check "C15 shared js syntax (node --check)" $true "node not found - skipped"
}

# ---- C16: sw.js PRECACHE targets must exist (V2.1.29 batch-2/4) ----
# A PRECACHE entry pointing to a missing file silently skips (tolerant install),
# so a renamed page/asset would lose its offline copy with zero noise.
$c16bad = @()
$c16sw = Join-Path $root "sw.js"
if (Test-Path $c16sw) {
  $c16txt = [IO.File]::ReadAllText($c16sw, [Text.Encoding]::UTF8)
  foreach ($m in [regex]::Matches($c16txt, '"\./([^"]+)"')) {
    $rel = $m.Groups[1].Value
    if (-not (Test-Path (Join-Path $root ($rel -replace "/", [IO.Path]::DirectorySeparatorChar)))) { $c16bad += $rel }
  }
  Check "C16 precache targets exist" ($c16bad.Count -eq 0) ((([regex]::Matches($c16txt, '"\./([^"]+)"')).Count).ToString() + " entries")
  $c16bad | Select-Object -First 8 | ForEach-Object { Write-Host ("   MISSING: " + $_) }
} else { $c16bad += "sw.js missing"; Check "C16 precache targets exist" $false "sw.js missing" }

# ---- C18: SVG in-figure text dual-theme WCAG contrast (user-reported regressions, V2.1.34b) ----
# Every <text>/<tspan> fill inside inline <svg> is checked against BOTH theme backgrounds
# (or the figure own dark canvas / opaque rect). fig-t-* classes are resolved to their palette
# values so the check validates what the browser actually renders. Exit 1 on any failure.
# Tool path resolved via filesystem enumeration: PS 5.1 mangles non-ASCII literals (hard rule 3).
$c18tool = Get-ChildItem -Path $root -Recurse -Filter "svg_text_contrast.js" -File | Select-Object -First 1
if ($c18tool) {
  $c18out = & node $c18tool.FullName 2>&1
  Check "C18 svg text dual-theme contrast" ($LASTEXITCODE -eq 0) (($c18out | Select-Object -Last 1).ToString())
  $c18out | Select-Object -First 6 | ForEach-Object { Write-Host ("   " + $_) }
} else {
  Check "C18 svg text dual-theme contrast" $false "tool not found"
}
# ---- C17: no HTML may sync-load a local library file > 500KB (A-20 regression guard, V2.1.34) ----
# A >500KB lib pulled via a plain <script src> blocks first paint for every visitor.
# Load such libs lazily (IntersectionObserver / dynamic import) instead.
# A-20 precedent: mermaid.min.js (2.5MB) was eager-loaded for one page's three diagrams.
$c17bad = @()
$c17n = 0
Get-ChildItem -Path $root -Recurse -Filter *.html -File | ForEach-Object {
  $c17rel = $_.FullName.Substring($root.Length + 1)
  $c17txt = [IO.File]::ReadAllText($_.FullName, [Text.Encoding]::UTF8)
  foreach ($m in [regex]::Matches($c17txt, '<script[^>]+src="([^"]+)"')) {
    $c17src = $m.Groups[1].Value
    if ($c17src -match '^(https?:)?//') { continue }
    $c17p = Join-Path $_.DirectoryName ($c17src -replace "/", [IO.Path]::DirectorySeparatorChar)
    if (-not (Test-Path $c17p)) { continue }
    $c17n++
    if ((Get-Item $c17p).Length -gt 512000) { $c17bad += ($c17rel + " -> " + $c17src) }
  }
}
Check "C17 no >500KB sync lib script" ($c17bad.Count -eq 0) ($c17n.ToString() + " local lib refs scanned")
$c17bad | Select-Object -First 8 | ForEach-Object { Write-Host ("   HEAVY: " + $_) }

# ---- C19: every sitemap page must carry description / og:title / canonical (2026-12-09) ----
# Before this guard only 5 of 122 pages had a meta description and 0 had canonical,
# so search engines and social cards got no summary. Pages listed in sitemap.xml are
# the indexable surface, so they are the ones that must be complete.
# Scope is sitemap-driven on purpose: it avoids hardcoding non-ASCII folder names here
# (this file must stay ASCII-only for PS 5.1).
$c19bad = @()
$c19n = 0
$sitemapPath = Join-Path $root 'sitemap.xml'
if (Test-Path $sitemapPath) {
  $smTxt = [IO.File]::ReadAllText($sitemapPath, [Text.Encoding]::UTF8)
  foreach ($m in [regex]::Matches($smTxt, '<loc>([^<]+)</loc>')) {
    $loc = $m.Groups[1].Value
    $rel = [uri]::UnescapeDataString($loc) -replace '^https?://[^/]+/', ''
    if ([string]::IsNullOrEmpty($rel)) { continue }
    $fp = Join-Path $root ($rel -replace '/', [IO.Path]::DirectorySeparatorChar)
    if (-not (Test-Path $fp)) { continue }
    $c19n++
    $t = [IO.File]::ReadAllText($fp, [Text.Encoding]::UTF8)
    $miss = @()
    if ($t -notmatch '<meta\s+name="description"\s+content="[^"]{10,}"') { $miss += 'description' }
    if ($t -notmatch '<meta\s+property="og:title"\s+content="[^"]+"') { $miss += 'og:title' }
    if ($t -notmatch '<link\s+rel="canonical"\s+href="[^"]+"') { $miss += 'canonical' }
    if ($miss.Count -gt 0) { $c19bad += ($rel + ' -> missing ' + ($miss -join ',')) }
  }
}
Check "C19 seo meta on sitemap pages" ($c19bad.Count -eq 0) ($c19n.ToString() + " pages checked, " + $c19bad.Count.ToString() + " incomplete")
$c19bad | Select-Object -First 10 | ForEach-Object { Write-Host ("   SEO: " + $_) }

# ---- C20: script encoding guard (A-94, 2026-12-09) ----
# Two real failures were found and fixed:
#  1) .bat files are parsed by cmd.exe using the OEM code page (936/GBK on zh-CN).
#     A no-BOM UTF-8 .bat with a CJK path literal cannot find its target .ps1.
#     Verified: same probe -> "MISSING" without chcp, "FOUND" with "chcp 65001".
#  2) A no-BOM UTF-8 .ps1 is decoded as GBK by PS 5.1, so a CJK literal inside a
#     -notmatch regex turned into mojibake and the exclusion silently stopped working.
# Rule: .bat must either contain "chcp 65001" or be pure ASCII;
#       no-BOM .ps1 must not contain CJK on non-comment lines.
$c20bad = @()
$c20n = 0
$allScripts = Get-ChildItem -Path $root -Recurse -File -Include *.ps1, *.bat | Where-Object {
  $_.FullName -notmatch 'node_modules'
}
foreach ($s in $allScripts) {
  $c20n++
  $bytes = [IO.File]::ReadAllBytes($s.FullName)
  $hasBom = ($bytes.Length -ge 3 -and $bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF)
  $txt = [Text.Encoding]::UTF8.GetString($bytes)
  $rel = $s.FullName.Substring($root.Length + 1)
  # count lines containing non-ASCII bytes
  $nonAscii = @($txt -split "`n" | Where-Object { $_ -match '[^\x00-\x7F]' })
  if ($s.Extension -eq '.bat') {
    if ($nonAscii.Count -gt 0 -and $txt -notmatch 'chcp\s+65001') {
      $c20bad += ($rel + ' -> .bat has CJK but no "chcp 65001"')
    }
  } elseif (-not $hasBom) {
    # no-BOM .ps1: CJK allowed only on comment lines
    $codeCjk = @($nonAscii | Where-Object { $_.TrimStart() -notmatch '^#' })
    if ($codeCjk.Count -gt 0) {
      $c20bad += ($rel + ' -> no-BOM .ps1 has CJK on ' + $codeCjk.Count.ToString() + ' code line(s)')
    }
  }
}
Check "C20 script encoding guard" ($c20bad.Count -eq 0) ($c20n.ToString() + " scripts scanned, " + $c20bad.Count.ToString() + " risky")
$c20bad | Select-Object -First 12 | ForEach-Object { Write-Host ("   ENC: " + $_) }

# ---- C23: BOM dependency guard (V2.2.37, closes the A-94 leftover) ----
# Context: 10 .ps1 files carry a UTF-8 BOM *and* CJK literals on code lines
# (e.g. the regex in release.ps1 line 20, the log filename in the local verify
# server). PS 5.1 reads BOM files as UTF-8, so they are correct today -- but the
# BOM is fragile: an editor "save as UTF-8 (no BOM)", a git filter, or a formatter
# can strip it silently, at which point the CJK literals turn into GBK mojibake and
# the script breaks in a way that looks unrelated to the file that changed.
# We do NOT strip these BOMs (that would break them right now). Instead we pin the
# exact set of files that are allowed to be BOM+CJK, so losing a BOM is reported
# here instead of surfacing as a mystery runtime failure.
# Pinned by BASENAME. Kept as [char]0xXXXX escapes because this file itself must stay
# ASCII-only (C20 enforces it): each CJK char is spelled out to avoid a self-violation.
$c23expected = @(
  'server.ps1',
  'check-js.ps1',
  ([string]::Join('', [char]0x44, [char]0x72, [char]0x61, [char]0x63, [char]0x6F, [char]0x8F6C, [char]0x6362, [char]0x670D, [char]0x52A1, [char]0x5668, [char]0x2E, [char]0x70, [char]0x73, [char]0x31)),  # DracoConvertServer.ps1
  'extract-scripts.ps1',
  ([string]::Join('', [char]0x58, [char]0x31, [char]0x5927, [char]0x96F6, [char]0x4EF6, [char]0x51CF, [char]0x9762, [char]0x2E, [char]0x70, [char]0x73, [char]0x31)),  # X1LargePartDecimate.ps1
  '_diag.ps1',
  ([string]::Join('', [char]0x53D1, [char]0x7248, [char]0x2E, [char]0x70, [char]0x73, [char]0x31)),  # release.ps1
  ([string]::Join('', [char]0x6279, [char]0x91CF, [char]0x538B, [char]0x7F29, [char]0x53, [char]0x54, [char]0x4C, [char]0x4E3A, [char]0x67, [char]0x7A, [char]0x2E, [char]0x70, [char]0x73, [char]0x31)),  # batchSTL2gz.ps1
  ([string]::Join('', [char]0x672C, [char]0x5730, [char]0x9A8C, [char]0x8BC1, [char]0x670D, [char]0x52A1, [char]0x5668, [char]0x2E, [char]0x70, [char]0x73, [char]0x31)),  # localVerifyServer.ps1
  ([string]::Join('', [char]0x6821, [char]0x9A8C, [char]0x58, [char]0x31, [char]0x6A21, [char]0x578B, [char]0x2E, [char]0x70, [char]0x73, [char]0x31))   # verifyX1Model.ps1
)
# Resolve to real relative paths by basename match against the scanned script list.
$c23bad = @()
$c23n = 0
foreach ($s in $allScripts) {
  if ($s.Extension -ne '.ps1') { continue }
  $bytes = [IO.File]::ReadAllBytes($s.FullName)
  $hasBom = ($bytes.Length -ge 3 -and $bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF)
  $txt = [Text.Encoding]::UTF8.GetString($bytes)
  $rel = $s.FullName.Substring($root.Length + 1)
  $lines = @($txt -split "`n")
  $codeCjk = @($lines | Where-Object { $_ -match '[^\x00-\x7F]' -and $_.TrimStart() -notmatch '^#' })
  if ($hasBom -and $codeCjk.Count -gt 0) {
    $c23n++
    # a BOM+CJK file is only acceptable while it is on the pinned list
    $base = [IO.Path]::GetFileName($s.FullName)
    if ($c23expected -notcontains $base) {
      $c23bad += ($rel + ' -> NEW BOM+CJK file (not on pinned list): convert CJK to ASCII or add it here')
    }
  } elseif ((-not $hasBom) -and $codeCjk.Count -eq 0) {
    # previously pinned file lost its BOM and still has no CJK -> fine, nothing to say
  }
}
# Also: a pinned file that LOST its BOM while keeping CJK code lines is caught by C20
# (no-BOM .ps1 must not have CJK code lines), so no duplicate check needed here.
Check "C23 BOM dependency pinned" ($c23bad.Count -eq 0) ($c23n.ToString() + " BOM+CJK files pinned, " + $c23bad.Count.ToString() + " unpinned")
$c23bad | Select-Object -First 8 | ForEach-Object { Write-Host ("   BOM: " + $_) }

# ---- C24: code-block highlight invariants (V2.2.37, closes first-round leftover 3) ----
# Round 1 shipped syntax highlighting with manual eyeballing only. This guards the
# invariants that make it safe: veto rules for diagrams/formulas, ratio-based
# box-drawing test, mermaid skip, and a copy path that excludes the button text.
# End-to-end behaviour is still covered by _blender-scripts/verify_code.py.
$c24tool = Join-Path $root ("_" + [string]::Join('', [char]0x672C, [char]0x5730, [char]0x5DE5, [char]0x5177) + [char]92 + [string]::Join('', [char]0x68C0, [char]0x67E5, [char]0x4EE3, [char]0x7801, [char]0x5757, [char]0x9AD8, [char]0x4EAE) + ".js")
if(Test-Path $c24tool){
  $c24out = & node $c24tool 2>&1
  Check "C24 code highlight invariants" ($LASTEXITCODE -eq 0) (($c24out | Select-Object -First 1).ToString())
  $c24out | Select-Object -First 8 | ForEach-Object { Write-Host ("   " + $_) }
} else {
  Check "C24 code highlight invariants" $false "tool not found"
}


# C25: initial load and motor study regression checks
$c25tool = Join-Path $PSScriptRoot ([string]::Join('', [char]0x6821, [char]0x9A8C, [char]0x9996, [char]0x5C4F, [char]0x4E0E, [char]0x5B9E, [char]0x9A8C) + ".js")
$c25out = & node $c25tool 2>&1
Check "C25 initial load and motor study" ($LASTEXITCODE -eq 0) ""
if ($LASTEXITCODE -ne 0) { $c25out | ForEach-Object { Write-Host $_ } }

Write-Host ""
if($fail -eq 0){ Write-Host "ALL CHECKS PASSED"; exit 0 }
Write-Host ("CHECKS FAILED: " + $fail)
exit 1
