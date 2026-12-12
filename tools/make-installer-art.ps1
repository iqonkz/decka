# Creates agent/src-tauri/installer/sidebar.bmp (164x314 drawn at 3x) and header.bmp (150x57 at 3x; the installer stretches them, so high DPI stays sharp) for the NSIS installer:
# the Aisana wallpaper look (near-black middle, blue and violet edges, pink at the bottom right), the moon of the PC icon (T57.2: master aisana-moon-1024.png, no tile) and the name.
Add-Type -AssemblyName System.Drawing
$root = Split-Path -Parent $PSScriptRoot
$out = Join-Path $root "agent\src-tauri\installer"
$icon = [System.Drawing.Image]::FromFile((Join-Path $root "docs\assets\aisana-moon-1024.png"))

function Glow($g, $cx, $cy, $r, $html, $alpha) {
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $path.AddEllipse($cx - $r, $cy - $r, 2 * $r, 2 * $r)
  $b = New-Object System.Drawing.Drawing2D.PathGradientBrush($path)
  $c = [System.Drawing.ColorTranslator]::FromHtml($html)
  $b.CenterColor = [System.Drawing.Color]::FromArgb($alpha, $c)
  $b.SurroundColors = @([System.Drawing.Color]::FromArgb(0, $c))
  $g.FillPath($b, $path)
}
function Moon($g, $x, $y, $s) {
  $g.DrawImage($icon, $x, $y, $s, $s) # the moon without a tile; its face is opaque
}
$S = 3
function Canvas($w, $h) {
  $bmp = New-Object System.Drawing.Bitmap(($w * $S), ($h * $S), [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.ScaleTransform($S, $S); $g.SmoothingMode = "AntiAlias"; $g.InterpolationMode = "HighQualityBicubic"; $g.TextRenderingHint = "AntiAliasGridFit"
  $g.Clear([System.Drawing.ColorTranslator]::FromHtml("#06070c"))
  return @($bmp, $g)
}

# Sidebar 164x314. The glows sit on the edges; the middle stays near-black, as on the wallpaper.
$bmp, $g = Canvas 164 314
Glow $g 0 0 115 "#3f5cff" 215
Glow $g -8 175 105 "#2fb4ff" 170
Glow $g 10 318 125 "#6a40ff" 215
Glow $g 168 0 105 "#c43cff" 170
Glow $g 176 190 90 "#d94ee6" 130
Glow $g 164 310 125 "#ff4fa6" 220
Moon $g 27 45 110
$f = New-Object System.Drawing.Font("Segoe UI", 20, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$sf = New-Object System.Drawing.StringFormat; $sf.Alignment = "Center"
$g.DrawString("Aisana", $f, [System.Drawing.Brushes]::White, (New-Object System.Drawing.RectangleF(0, 156, 164, 30)), $sf)
$f2 = New-Object System.Drawing.Font("Segoe UI", 11, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
$ink = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(220, 255, 255, 255))
# The line of the site's og.png. One picture serves both installer languages.
$g.DrawString("Voice assistant for your PC", $f2, $ink, (New-Object System.Drawing.RectangleF(0, 188, 164, 18)), $sf)
$g.DrawString("and phone control deck", $f2, $ink, (New-Object System.Drawing.RectangleF(0, 203, 164, 18)), $sf)
$bmp.Save((Join-Path $out "sidebar.bmp"), [System.Drawing.Imaging.ImageFormat]::Bmp); $g.Dispose(); $bmp.Dispose()

# Header 150x57
$bmp, $g = Canvas 150 57
Glow $g 0 0 70 "#3f5cff" 215
Glow $g 0 57 60 "#2fb4ff" 160
Glow $g 150 0 55 "#c43cff" 170
Glow $g 152 60 60 "#ff4fa6" 215
Moon $g 96 8 41
$bmp.Save((Join-Path $out "header.bmp"), [System.Drawing.Imaging.ImageFormat]::Bmp); $g.Dispose(); $bmp.Dispose()
Write-Host "installer art written to $out"
