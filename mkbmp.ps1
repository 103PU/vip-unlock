Add-Type -AssemblyName System.Drawing
$srcImg = New-Object System.Drawing.Bitmap('C:\Users\Administrator\vipbuild\icon.png')
$bmp32 = New-Object System.Drawing.Bitmap($srcImg, 32, 32)
$rect = New-Object System.Drawing.Rectangle(0,0,32,32)
$data = $bmp32.LockBits($rect,[System.Drawing.Imaging.ImageLockMode]::ReadOnly,[System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$size = 32*32*4
$bits = New-Object byte[] $size
[System.Runtime.InteropServices.Marshal]::Copy($data.Scan0, $bits, 0, $size)
$bmp32.UnlockBits($data)
# BMP bottom-up: flip
$flipped = New-Object byte[] $size
for ($y = 0; $y -lt 32; $y++) { for ($x = 0; $x -lt 128; $x++) { $flipped[$y*128+$x] = $bits[(31-$y)*128+$x] } }
$hdr = New-Object byte[] 40
[BitConverter]::GetBytes([int]40).CopyTo($hdr,0)
[BitConverter]::GetBytes([int]32).CopyTo($hdr,4)
[BitConverter]::GetBytes([int]64).CopyTo($hdr,8)
[BitConverter]::GetBytes([int]1).CopyTo($hdr,12)
[BitConverter]::GetBytes([int]32).CopyTo($hdr,14)
$mask = New-Object byte[] 128
$out = $hdr + $flipped + $mask
[IO.File]::WriteAllBytes('C:\Users\Administrator\vipbuild\icon32.bmp',$out)
Write-Output ("bmp total " + $out.Length + " nonzero=" + (($bits | Where-Object {$_ -ne 0}).Count))

