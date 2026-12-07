; NSIS hooks of the Decka installer (Tauri "installerHooks").
;
; Windows Firewall: the phone has to reach the agent over Wi-Fi. A rule for the program (any port) on private AND public
; networks is added, because a Wi-Fi hotspot (of the PC or of another phone) is a "public" network for Windows. The change needs
; administrator rights, so Windows asks once (UAC); if it is refused, the installation goes on and the hint in the Phone tab
; shows the same command later.

; T37.5: the language of the installer is remembered after a silent install (`/S`) too; until now only the pages saved
; it, and the first update from the program asked for a language.
!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr HKCU "${MANUPRODUCTKEY}" "Installer Language" $LANGUAGE
  ; T48.3a: 0.80.0 installs as Aisana and would ask for the language once more.
  WriteRegStr HKCU "${MANUKEY}\Aisana" "Installer Language" $LANGUAGE
  ExecShellWait "runas" "$SYSDIR\cmd.exe" '/c netsh advfirewall firewall delete rule name="Decka" & netsh advfirewall firewall add rule name="Decka" dir=in action=allow program="$INSTDIR\${MAINBINARYNAME}.exe" enable=yes profile=private,public' SW_HIDE
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  ExecShellWait "runas" "$SYSDIR\cmd.exe" '/c netsh advfirewall firewall delete rule name="Decka"' SW_HIDE
!macroend
