param(
    [int]$Port = 8085,
    [string]$WebRoot = "$PSScriptRoot\web"
)

$listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $Port)
$listener.Start()
Write-Output "Static server listening on http://localhost:$Port/"

$mimeTypes = @{
    ".html" = "text/html; charset=utf-8"
    ".css"  = "text/css; charset=utf-8"
    ".js"   = "application/javascript; charset=utf-8"
    ".json" = "application/json; charset=utf-8"
    ".png"  = "image/png"
    ".svg"  = "image/svg+xml"
    ".ico"  = "image/x-icon"
    ".chart"= "text/plain; charset=utf-8"
    ".mid"  = "audio/midi"
    ".midi" = "audio/midi"
}

try {
    while ($true) {
        $client = $listener.AcceptTcpClient()
        $stream = $client.GetStream()
        $reader = [System.IO.StreamReader]::new($stream, [System.Text.Encoding]::UTF8)
        $writer = [System.IO.BinaryWriter]::new($stream)
        
        $requestLine = $reader.ReadLine()
        if (-not [string]::IsNullOrWhiteSpace($requestLine)) {
            $parts = $requestLine.Split(" ")
            if ($parts.Length -ge 2) {
                $urlPath = $parts[1].Split("?")[0].TrimStart('/')
                if ([string]::IsNullOrWhiteSpace($urlPath)) { $urlPath = "index.html" }
                
                $cleanRelPath = $urlPath.Replace('/', [System.IO.Path]::DirectorySeparatorChar)
                $localFilePath = Join-Path $WebRoot $cleanRelPath
                
                if (Test-Path $localFilePath -PathType Leaf) {
                    $ext = [System.IO.Path]::GetExtension($localFilePath).ToLower()
                    $mime = if ($mimeTypes.ContainsKey($ext)) { $mimeTypes[$ext] } else { "application/octet-stream" }
                    $bytes = [System.IO.File]::ReadAllBytes($localFilePath)
                    
                    $header = "HTTP/1.1 200 OK`r`nContent-Type: $mime`r`nContent-Length: $($bytes.Length)`r`nAccess-Control-Allow-Origin: *`r`nConnection: close`r`n`r`n"
                    $headerBytes = [System.Text.Encoding]::UTF8.GetBytes($header)
                    $writer.Write($headerBytes)
                    $writer.Write($bytes)
                } else {
                    $msg = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
                    $header = "HTTP/1.1 404 Not Found`r`nContent-Type: text/plain; charset=utf-8`r`nContent-Length: $($msg.Length)`r`nConnection: close`r`n`r`n"
                    $headerBytes = [System.Text.Encoding]::UTF8.GetBytes($header)
                    $writer.Write($headerBytes)
                    $writer.Write($msg)
                }
            }
        }
        $writer.Flush()
        $client.Close()
    }
} finally {
    $listener.Stop()
}
