; FLARE EDIT installer hooks (bundle.windows.nsis.installerHooks).
;
; No desktop shortcut: FLARE EDIT is reached from the Start Menu (FLAMESONE → FLARE EDIT) and its
; install folder. Tauri's template offers a "Create desktop shortcut" box on the finish page and
; creates one on every silent/passive install (which includes updates) — both are switched off here.
; A FLARE EDIT shortcut that was already on the desktop before this install (the user's own) is left
; alone, and no other file on the desktop is touched.

Var FeDesktopLnkBefore

; Remove the finish page's "Create desktop shortcut" checkbox.
!macro NSIS_HOOK_PREFINISHPAGE
  !undef MUI_FINISHPAGE_SHOWREADME
  !undef MUI_FINISHPAGE_SHOWREADME_TEXT
  !undef MUI_FINISHPAGE_SHOWREADME_FUNCTION
!macroend

!macro NSIS_HOOK_PREINSTALL
  StrCpy $FeDesktopLnkBefore 0
  IfFileExists "$DESKTOP\${PRODUCTNAME}.lnk" 0 +2
    StrCpy $FeDesktopLnkBefore 1
!macroend

; Silent/passive installs (updates) call CreateOrUpdateDesktopShortcut just before this hook:
; undo it unless that shortcut was already there.
!macro NSIS_HOOK_POSTINSTALL
  ${If} $FeDesktopLnkBefore = 0
    !insertmacro IsShortcutTarget "$DESKTOP\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    Pop $0
    ${If} $0 = 1
      Delete "$DESKTOP\${PRODUCTNAME}.lnk"
    ${EndIf}
  ${EndIf}
!macroend
