; FLARE EDIT installer hooks (bundle.windows.nsis.installerHooks).
;
; Desktop shortcut: every install and update leaves a "FLARE EDIT" shortcut on the desktop that
; points at the installed app and uses its icon (official logo on black). The Start Menu entry
; (FLAMESONE → FLARE EDIT) is kept as before.

; Licence page (bundle.licenseFile = windows/EULA.rtf, generated from the website's EULA): an
; unticked "I accept the License Agreement." checkbox must be ticked before Next is enabled; Cancel
; quits. These defines are read by MUI_PAGE_LICENSE, which Tauri's template inserts after this file.
; The page is skipped for passive/silent runs (updates), so unchanged terms aren't asked again.
!define MUI_LICENSEPAGE_CHECKBOX
!define MUI_LICENSEPAGE_CHECKBOX_TEXT "I accept the License Agreement."
!define MUI_LICENSEPAGE_TEXT_TOP "Scroll to read the agreement. Full EULA: https://flareedit.com/legal/eula"
!define MUI_LICENSEPAGE_TEXT_BOTTOM "You must accept the License Agreement to install FLARE EDIT. Click Cancel if you do not accept."

; The finish page's optional "Create desktop shortcut" box is replaced by always creating it.
!macro NSIS_HOOK_PREFINISHPAGE
  !undef MUI_FINISHPAGE_SHOWREADME
  !undef MUI_FINISHPAGE_SHOWREADME_TEXT
  !undef MUI_FINISHPAGE_SHOWREADME_FUNCTION
!macroend

!macro NSIS_HOOK_POSTINSTALL
  SetShellVarContext current
  CreateShortcut "$DESKTOP\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe" "" "$INSTDIR\${MAINBINARYNAME}.exe" 0
  !insertmacro SetLnkAppUserModelId "$DESKTOP\${PRODUCTNAME}.lnk"
!macroend
