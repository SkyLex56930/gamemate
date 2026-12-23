; Upgrade in the existing default location so older launchers keep finding the EXE.
; Never redirect an explicit custom installation, or replace a separate HUSHBACK copy.
!macro NSIS_HOOK_PREINSTALL
  ${If} $INSTDIR == "$LOCALAPPDATA\HUSHBACK Launcher"
  ${AndIfNot} ${FileExists} "$INSTDIR\launcher.exe"
  ${AndIf} ${FileExists} "$LOCALAPPDATA\launcher\launcher.exe"
    StrCpy $INSTDIR "$LOCALAPPDATA\launcher"
    SetOutPath "$INSTDIR"
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ; Only retire the stale uninstall entry when it refers to the same uninstaller.
  ${If} $INSTDIR == "$LOCALAPPDATA\launcher"
    Push $0
    ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\launcher" "UninstallString"
    ${If} $0 == '"$INSTDIR\uninstall.exe"'
      DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\launcher"
    ${EndIf}
    Pop $0
    ClearErrors
  ${EndIf}
!macroend
