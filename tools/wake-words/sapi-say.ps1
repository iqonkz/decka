# T45.3: phrases of the Windows voices as 16 kHz WAV files. One argument: a JSON file of
# [{ "voice": "<name>", "rate": -10..10, "text": "...", "out": "<wav>" }]. Measuring only; the product does not use it.
param([Parameter(Mandatory = $true)][string]$Jobs)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$format = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
$speaker = New-Object System.Speech.Synthesis.SpeechSynthesizer
foreach ($job in (Get-Content -Raw -Encoding UTF8 $Jobs | ConvertFrom-Json)) {
  $speaker.SelectVoice($job.voice)
  $speaker.Rate = [int]$job.rate
  $speaker.SetOutputToWaveFile($job.out, $format)
  $speaker.Speak($job.text)
  $speaker.SetOutputToNull()
}
