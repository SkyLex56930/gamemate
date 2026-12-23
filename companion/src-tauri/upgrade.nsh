; Upgrade in the existing default location so older launchers keep finding the EXE.
; Never redirect an explicit custom installation, or replace a separate HUSHBACK copy.
!macro NSIS_HOOK_PREINSTALL
  ${If} $INSTDIR == "$LOCALAPPDATA\HUSHBACK Companion"
  ${AndIfNot} ${FileExists} "$INSTDIR\companion.exe"
  ${AndIf} ${FileExists} "$LOCALAPPDATA\GameMate Companion\companion.exe"
    StrCpy $INSTDIR "$LOCALAPPDATA\GameMate Companion"
    SetOutPath "$INSTDIR"
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ; Only retire the stale uninstall entry when it refers to the same uninstaller.
  ${If} $INSTDIR == "$LOCALAPPDATA\GameMate Companion"
    Push $0
    ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\GameMate Companion" "UninstallString"
    ${If} $0 == '"$INSTDIR\uninstall.exe"'
      DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\GameMate Companion"
    ${EndIf}
    Pop $0
    ClearErrors
  ${EndIf}
!macroend
