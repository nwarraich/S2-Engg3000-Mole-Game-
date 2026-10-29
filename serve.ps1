# Serves the built game (dist\) at http://localhost:5173 using only what ships
# with Windows, so no Node.js or installing is needed. Images and sounds are
# loaded by path at runtime and aren't copied into dist\, so media\ and fx\
# are served straight from the repo folders.
param([int]$Port = 5173)

$Host.UI.RawUI.WindowTitle = 'WhackAMole_Server'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$dist = Join-Path $root 'dist'
$repoFolders = @('media', 'fx')

$types = @{
    '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'
    '.css' = 'text/css; charset=utf-8'; '.json' = 'application/json'
    '.svg' = 'image/svg+xml'; '.png' = 'image/png'; '.jpg' = 'image/jpeg'
    '.jpeg' = 'image/jpeg'; '.gif' = 'image/gif'; '.webp' = 'image/webp'
    '.ico' = 'image/x-icon'; '.wav' = 'audio/wav'; '.mp3' = 'audio/mpeg'
    '.ogg' = 'audio/ogg'; '.woff' = 'font/woff'; '.woff2' = 'font/woff2'
}

function Resolve-GameFile([string]$urlPath) {
    $rel = [Uri]::UnescapeDataString($urlPath.Split('?')[0]).TrimStart('/')
    if ($rel -eq '') { $rel = 'index.html' }
    if ($rel -match '\.\.') { return $null } # never serve outside the game folder
    $rel = $rel -replace '/', '\'

    $file = Join-Path $dist $rel
    if (Test-Path -LiteralPath $file -PathType Leaf) { return $file }

    if ($repoFolders -contains $rel.Split('\')[0]) {
        $file = Join-Path $root $rel
        if (Test-Path -LiteralPath $file -PathType Leaf) { return $file }
    }
    return $null
}

$listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $Port)
try {
    $listener.Start()
} catch {
    Write-Host "Port $Port is already in use - is the game already running?"
    Read-Host 'Press Enter to close'
    exit 1
}
Write-Host "Serving the game at http://localhost:$Port - close this window to stop."

while ($true) {
    $client = $listener.AcceptTcpClient()
    try {
        $stream = $client.GetStream()
        # Browsers sometimes open a connection early and send nothing; time it
        # out so it can't hold up the real requests behind it.
        $stream.ReadTimeout = 1000
        $reader = [System.IO.StreamReader]::new($stream, [System.Text.Encoding]::ASCII, $false, 8192, $true)

        $parts = "$($reader.ReadLine())".Split(' ')
        do { $line = $reader.ReadLine() } while ($line) # skip the headers

        $method = $parts[0]
        $file = $null
        if ($parts.Length -ge 2 -and ($method -eq 'GET' -or $method -eq 'HEAD')) {
            $file = Resolve-GameFile $parts[1]
        }

        if ($file) {
            $body = [System.IO.File]::ReadAllBytes($file)
            $type = $types[[System.IO.Path]::GetExtension($file).ToLower()]
            if (-not $type) { $type = 'application/octet-stream' }
            $status = '200 OK'
        } else {
            $body = [System.Text.Encoding]::UTF8.GetBytes('Not found')
            $type = 'text/plain'
            $status = '404 Not Found'
        }

        $head = "HTTP/1.1 $status`r`nContent-Type: $type`r`nContent-Length: $($body.Length)`r`nCache-Control: no-cache`r`nConnection: close`r`n`r`n"
        $headBytes = [System.Text.Encoding]::ASCII.GetBytes($head)
        $stream.Write($headBytes, 0, $headBytes.Length)
        if ($method -ne 'HEAD') { $stream.Write($body, 0, $body.Length) }
        $stream.Flush()
    } catch {
        # Timed-out or dropped connection - just move on to the next one.
    } finally {
        $client.Close()
    }
}
