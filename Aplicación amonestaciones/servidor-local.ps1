# Servidor local para probar la aplicacion en esta computadora sin publicarla.
# Uso: doble clic en "Probar en esta computadora.cmd"

param([int]$Puerto = 8123)

$Raiz = $PSScriptRoot
if (-not $Raiz) { $Raiz = (Get-Location).Path }

$tipos = @{
  '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8';
  '.css'='text/css; charset=utf-8'; '.json'='application/json; charset=utf-8';
  '.webmanifest'='application/manifest+json; charset=utf-8'; '.svg'='image/svg+xml';
  '.png'='image/png'; '.ico'='image/x-icon'; '.md'='text/markdown; charset=utf-8'
}

$oyente = New-Object System.Net.HttpListener
$oyente.Prefixes.Add("http://localhost:$Puerto/")
try {
  $oyente.Start()
} catch {
  Write-Host "No se pudo abrir el puerto $Puerto. Cierre la otra ventana del servidor o use otro puerto." -ForegroundColor Red
  Read-Host "Enter para salir"
  exit 1
}

Write-Host ""
Write-Host "  Aplicacion disponible en:  http://localhost:$Puerto/" -ForegroundColor Green
Write-Host "  Deje esta ventana abierta mientras la usa. Ctrl+C para cerrar." -ForegroundColor DarkGray
Write-Host ""
Start-Process "http://localhost:$Puerto/"

while ($oyente.IsListening) {
  try {
    $ctx = $oyente.GetContext()
    $ruta = [System.Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath)
    if ($ruta -eq '/') { $ruta = '/index.html' }
    $archivo = Join-Path $Raiz ($ruta.TrimStart('/') -replace '/', '\')

    if (Test-Path -LiteralPath $archivo -PathType Leaf) {
      $ext = [System.IO.Path]::GetExtension($archivo).ToLower()
      $ctx.Response.ContentType = $(if ($tipos.ContainsKey($ext)) { $tipos[$ext] } else { 'application/octet-stream' })
      $bytes = [System.IO.File]::ReadAllBytes($archivo)
      $ctx.Response.Headers.Add('Cache-Control','no-store')
      $ctx.Response.ContentLength64 = $bytes.Length
      $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
    } else {
      $ctx.Response.StatusCode = 404
      $b = [System.Text.Encoding]::UTF8.GetBytes("404 $ruta")
      $ctx.Response.OutputStream.Write($b, 0, $b.Length)
    }
    $ctx.Response.OutputStream.Close()
  } catch {
    Write-Host ("error: " + $_.Exception.Message) -ForegroundColor DarkYellow
  }
}
