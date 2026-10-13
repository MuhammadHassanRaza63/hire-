$ErrorActionPreference = "Continue"
$root = (Get-Location).Path
$exclude = @('node_modules', '.next', '.venv', '.git', '__pycache__', 'media', 'staticfiles')
$patterns = @('voice screen', 'voice-screen', 'voicescreen', 'voice_screen')

$files = Get-ChildItem -Path $root -Recurse -File -Force | Where-Object {
    $rel = $_.FullName.Substring($root.Length).TrimStart('\')
    $parts = $rel -split '\\'
    -not ($parts | Where-Object { $exclude -contains $_ })
}

$hits = 0
foreach ($f in $files) {
    $text = $null
    try { $text = Get-Content -LiteralPath $f.FullName -Raw -ErrorAction Stop } catch { continue }
    if ([string]::IsNullOrEmpty($text)) { continue }
    $lower = $text.ToLower()
    foreach ($p in $patterns) {
        if ($lower.Contains($p)) {
            $rel = $f.FullName.Substring($root.Length).TrimStart('\')
            $lines = ($text -split "`n")
            for ($i = 0; $i -lt $lines.Count; $i++) {
                if ($lines[$i].ToLower().Contains($p)) {
                    Write-Output ("{0}:{1}: {2}" -f $rel, ($i + 1), $lines[$i].Trim())
                    $hits++
                }
            }
        }
    }
}
Write-Output ("---- total hits: {0}" -f $hits)
