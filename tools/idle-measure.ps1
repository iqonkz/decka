# Samples the process tree of a test agent (T37.4, docs/TESTING.md 4): CPU, memory, files changed in its folders, TCP
# connections to other computers.
#   powershell -File tools/idle-measure.ps1 -Root <pid of the agent> -Profile <folder of the test copy> -Out idle.csv
param([int]$Root, [string]$Profile, [int]$Seconds = 1800, [int]$Every = 10, [string]$Out)
$ErrorActionPreference = 'SilentlyContinue'
$cores = [Environment]::ProcessorCount
$before = @{}
$files = @{}
Get-ChildItem -LiteralPath $Profile -Recurse -Force -File | ForEach-Object { $files[$_.FullName] = "$($_.Length)|$($_.LastWriteTimeUtc.Ticks)" }
$clock = [Diagnostics.Stopwatch]::StartNew()
$last = 0.0
"t,processes,cpuPct,privateMB,workingMB,ioWriteOps,ioWriteKB,helpers,remote,changed" | Set-Content -Encoding utf8 $Out
$names = @{}
while ($clock.Elapsed.TotalSeconds -lt $Seconds) {
  Start-Sleep -Seconds $Every
  $all = Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId, Name, KernelModeTime, UserModeTime, PrivatePageCount, WorkingSetSize, WriteOperationCount, WriteTransferCount, CreationDate
  $tree = @{}
  $queue = New-Object System.Collections.Queue
  $queue.Enqueue($Root)
  while ($queue.Count) {
    $id = $queue.Dequeue()
    foreach ($p in $all) {
      if ($p.ProcessId -eq $id) { $tree[$p.ProcessId] = $p }
      if ($p.ParentProcessId -eq $id -and -not $tree.ContainsKey($p.ProcessId) -and $p.ProcessId -ne $id) { $queue.Enqueue($p.ProcessId) }
    }
  }
  $now = $clock.Elapsed.TotalSeconds
  $cpu = 0.0; $private = 0.0; $working = 0.0; $ops = 0; $bytes = 0.0; $per = @{}
  foreach ($p in $tree.Values) {
    $time = ($p.KernelModeTime + $p.UserModeTime) / 1e7
    $key = "$($p.ProcessId)"
    if ($before.ContainsKey($key)) {
      $d = $time - $before[$key][0]; $cpu += $d
      $ops += $p.WriteOperationCount - $before[$key][1]
      $bytes += $p.WriteTransferCount - $before[$key][2]
      $per[$p.Name] += $d
    }
    $before[$key] = @($time, $p.WriteOperationCount, $p.WriteTransferCount)
    $private += $p.PrivatePageCount / 1MB
    $working += $p.WorkingSetSize / 1MB
  }
  $span = $now - $last; $last = $now
  $helpers = @($tree.Values | Where-Object { $_.Name -match 'llama|whisper|piper|tts' }).Count
  $ids = @($tree.Keys)
  $remote = @(Get-NetTCPConnection -State Established | Where-Object { $ids -contains [int]$_.OwningProcess -and $_.RemoteAddress -notmatch '^(127\.|::1|0\.)' } | ForEach-Object { "$($tree[[uint32]$_.OwningProcess].Name):$($_.RemoteAddress):$($_.RemotePort)" })
  $changed = @()
  $seen = @{}
  Get-ChildItem -LiteralPath $Profile -Recurse -Force -File | ForEach-Object {
    $sig = "$($_.Length)|$($_.LastWriteTimeUtc.Ticks)"
    if ($files[$_.FullName] -ne $sig) { $changed += $_.FullName.Substring($Profile.Length + 1) }
    $files[$_.FullName] = $sig
  }
  $line = '{0},{1},{2:F3},{3:F0},{4:F0},{5},{6:F1},{7},"{8}","{9}"' -f [int]$now, $tree.Count, (100 * $cpu / $span / $cores), $private, $working, $ops, ($bytes / 1KB), $helpers, ($remote -join ';'), ($changed -join ';')
  Add-Content -Encoding utf8 $Out $line
  foreach ($k in $per.Keys) { $names[$k] += $per[$k] }
  ($names.GetEnumerator() | ForEach-Object { "$($_.Key)=$([math]::Round($_.Value,2))s" }) -join ' ' | Set-Content -Encoding utf8 "$Out.cpu"
}
