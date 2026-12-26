$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
$outputStream = [Console]::OpenStandardOutput()
try {
  $voices = $voice.GetInstalledVoices()
  while ($null -ne ($line = [Console]::ReadLine())) {
    $index = [int]$line.Substring(0,1)
    $buffer = New-Object System.IO.MemoryStream
    try {
      $voice.SelectVoice($voices[$index % $voices.Count].VoiceInfo.Name)
      $voice.Rate = @(0,1,-1,2)[$index]
      $voice.SetOutputToWaveStream($buffer)
      $voice.Speak([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($line.Substring(1))))
      $voice.SetOutputToNull()
      $bytes = $buffer.ToArray()
      $outputStream.Write([BitConverter]::GetBytes([int]$bytes.Length),0,4)
      $outputStream.Write($bytes,0,$bytes.Length)
      $outputStream.Flush()
    } finally { $buffer.Dispose() }
  }
} finally { $voice.Dispose() }
