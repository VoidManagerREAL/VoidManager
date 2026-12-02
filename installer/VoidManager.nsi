; VoidManager for Windows, NSIS edition: the same per-user install as VoidManager.iss (no admin rights), for
; building the installer without Windows (makensis runs on Linux too). Build it with
; scripts/build-installer-nsis.sh, which passes the version and where the release build is.
;
; It registers under Inno Setup's uninstall key for VoidManager's AppId, so a later VoidManager-Setup built by
; VoidManager.iss (the release workflow) upgrades this install in place rather than adding a second one.

Unicode true
SetCompressor /SOLID lzma
ManifestDPIAware true

!ifndef VERSION
  !error "Pass -DVERSION=x.y.z"
!endif
!ifndef APPEXE
  !define APPEXE "..\src-tauri\target\release\voidmanager.exe"
!endif
; LOADER: a MinGW build loads WebView2Loader.dll from beside the exe (an MSVC build links it in).
!ifndef OUTDIR
  !define OUTDIR "..\dist-installer"
!endif

!define APPID "{2FAE407B-5281-4AB4-9A94-2F35F5E1BCC2}"
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APPID}_is1"
!define WEBVIEW2KEY "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
!define WEBVIEW2URL "https://go.microsoft.com/fwlink/p/?LinkId=2124703"
; tauri-plugin-single-instance holds <identifier>-sim while VoidManager runs.
!define MUTEX "com.voidflare.voidmanager-sim"

Name "VoidManager"
OutFile "${OUTDIR}\VoidManager-Setup-${VERSION}.exe"
InstallDir "$LOCALAPPDATA\Programs\VoidManager"
InstallDirRegKey HKCU "${UNINSTKEY}" "Inno Setup: App Path"
RequestExecutionLevel user
BrandingText "VoidManager ${VERSION}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "VoidManager"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "CompanyName" "voidflare"
VIAddVersionKey "FileDescription" "VoidManager Setup"
VIAddVersionKey "LegalCopyright" "MIT License"

!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "FileFunc.nsh"
!include "x64.nsh"
!include "WinVer.nsh"
!include "StrFunc.nsh"
${UnStrLoc}

!define MUI_ICON "..\src-tauri\icons\icon.ico"
!define MUI_UNICON "..\src-tauri\icons\icon.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\VoidManager.exe"
!define MUI_FINISHPAGE_RUN_FUNCTION LaunchVoidManager
!define MUI_FINISHPAGE_SHOWREADME ""
!define MUI_FINISHPAGE_SHOWREADME_TEXT "$(DesktopIcon)"
!define MUI_FINISHPAGE_SHOWREADME_FUNCTION DesktopShortcut
!define MUI_FINISHPAGE_SHOWREADME_NOTCHECKED

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "German"
!insertmacro MUI_LANGUAGE "French"
!insertmacro MUI_LANGUAGE "Spanish"
!insertmacro MUI_LANGUAGE "Portuguese"
!insertmacro MUI_LANGUAGE "PortugueseBR"
!insertmacro MUI_LANGUAGE "Russian"
!insertmacro MUI_LANGUAGE "Polish"
!insertmacro MUI_LANGUAGE "Swedish"
!insertmacro MUI_LANGUAGE "Turkish"
!insertmacro MUI_LANGUAGE "Japanese"
!insertmacro MUI_LANGUAGE "Korean"
!insertmacro MUI_LANGUAGE "Thai"
!insertmacro MUI_LANGUAGE "Arabic"
!insertmacro MUI_LANGUAGE "Indonesian"
!insertmacro MUI_LANGUAGE "Vietnamese"
!insertmacro MUI_LANGUAGE "SimpChinese"
!insertmacro MUI_LANGUAGE "Bosnian"

; VoidManager's own lines, in English for every language (the wizard's own words are translated).
!macro Say NAME TEXT
  LangString ${NAME} ${LANG_ENGLISH} "${TEXT}"
  LangString ${NAME} ${LANG_GERMAN} "${TEXT}"
  LangString ${NAME} ${LANG_FRENCH} "${TEXT}"
  LangString ${NAME} ${LANG_SPANISH} "${TEXT}"
  LangString ${NAME} ${LANG_PORTUGUESE} "${TEXT}"
  LangString ${NAME} ${LANG_PORTUGUESEBR} "${TEXT}"
  LangString ${NAME} ${LANG_RUSSIAN} "${TEXT}"
  LangString ${NAME} ${LANG_POLISH} "${TEXT}"
  LangString ${NAME} ${LANG_SWEDISH} "${TEXT}"
  LangString ${NAME} ${LANG_TURKISH} "${TEXT}"
  LangString ${NAME} ${LANG_JAPANESE} "${TEXT}"
  LangString ${NAME} ${LANG_KOREAN} "${TEXT}"
  LangString ${NAME} ${LANG_THAI} "${TEXT}"
  LangString ${NAME} ${LANG_ARABIC} "${TEXT}"
  LangString ${NAME} ${LANG_INDONESIAN} "${TEXT}"
  LangString ${NAME} ${LANG_VIETNAMESE} "${TEXT}"
  LangString ${NAME} ${LANG_SIMPCHINESE} "${TEXT}"
  LangString ${NAME} ${LANG_BOSNIAN} "${TEXT}"
!macroend
!insertmacro Say DesktopIcon "Create a desktop shortcut"
!insertmacro Say WebView2Missing "VoidManager draws its window with the Microsoft Edge WebView2 Runtime, which is not installed.$\n$\nSetup will finish installing VoidManager. After installing WebView2, open VoidManager from the Start menu.$\n$\nDownload Microsoft's WebView2 installer in your browser now?"
!insertmacro Say StillRunning "VoidManager is running. Close it, then click OK."
!insertmacro Say NeedWindows "VoidManager needs 64-bit Windows 10 (1809) or newer."
!insertmacro Say DeleteData "Also delete your VoidManager accounts and settings?$\n$\nThey are in $LOCALAPPDATA\VoidManager. Your Roblox accounts themselves are not affected.$\n$\nYes: delete them (saved accounts, cookies, groups and settings). This cannot be undone.$\nNo: keep them, so they are there again if you reinstall VoidManager."
!insertmacro Say DeleteMoved "$\n$\nYou moved VoidManager's data (Settings, Data): that folder, with your saved accounts and cookies, is not deleted here. Delete it yourself."

Var Relaunch

Function .onInit
  ${IfNot} ${RunningX64}
  ${OrIfNot} ${AtLeastWin10}
    MessageBox MB_OK|MB_ICONSTOP "$(NeedWindows)" /SD IDOK
    Abort
  ${EndIf}
  ; VoidManager's self-updater passes /RELAUNCH with a silent install: start VoidManager again when done.
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/RELAUNCH" $1
  ${IfNot} ${Errors}
    StrCpy $Relaunch 1
  ${EndIf}
  Call WaitClosed
  Call HasWebView2
  Pop $0
  ${If} $0 == 0
    MessageBox MB_YESNO|MB_ICONQUESTION "$(WebView2Missing)" /SD IDNO IDNO +2
      ExecShell "open" "${WEBVIEW2URL}"
  ${EndIf}
FunctionEnd

; A running VoidManager holds its exe open: wait for it to close (or the user to cancel).
!macro WaitClosedBody
  loop:
    System::Call 'kernel32::OpenMutexW(i 0x00100000, i 0, w "${MUTEX}") p .r1'
    ${If} $1 P<> 0
      System::Call 'kernel32::CloseHandle(p r1)'
      MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION "$(StillRunning)" /SD IDCANCEL IDOK loop
      Abort
    ${EndIf}
!macroend
Function WaitClosed
  !insertmacro WaitClosedBody
FunctionEnd
Function un.WaitClosed
  !insertmacro WaitClosedBody
FunctionEnd

; 1 when the WebView2 runtime is installed (machine-wide, 32-bit view, or for this user).
Function HasWebView2
  SetRegView 32
  ReadRegStr $0 HKLM "${WEBVIEW2KEY}" "pv"
  SetRegView lastused
  ${If} $0 == ""
  ${OrIf} $0 == "0.0.0.0"
    ReadRegStr $0 HKCU "${WEBVIEW2KEY}" "pv"
  ${EndIf}
  ${If} $0 == ""
  ${OrIf} $0 == "0.0.0.0"
    Push 0
  ${Else}
    Push 1
  ${EndIf}
FunctionEnd

Function LaunchVoidManager
  Call HasWebView2
  Pop $0
  ${If} $0 == 1
    Exec '"$INSTDIR\VoidManager.exe"'
  ${EndIf}
FunctionEnd

Function DesktopShortcut
  CreateShortcut "$DESKTOP\VoidManager.lnk" "$INSTDIR\VoidManager.exe"
FunctionEnd

Section "VoidManager" SecMain
  SectionIn RO
  SetOutPath "$INSTDIR"
  File "/oname=VoidManager.exe" "${APPEXE}"
  ; VoidManager was called VoidManager: an install from then (same folder name before the rename) loses its old
  ; exe and shortcuts; its data in $LOCALAPPDATA\VoidManager stays and is used.
  Delete "$LOCALAPPDATA\Programs\VoidManager\VoidManager.exe"
  Delete "$LOCALAPPDATA\Programs\VoidManager\WebView2Loader.dll"
  Delete "$LOCALAPPDATA\Programs\VoidManager\uninstall.exe"
  RMDir "$LOCALAPPDATA\Programs\VoidManager"
  Delete "$SMPROGRAMS\VoidManager.lnk"
  Delete "$DESKTOP\VoidManager.lnk"
!ifdef LOADER
  File "/oname=WebView2Loader.dll" "${LOADER}"
!endif
  WriteUninstaller "$INSTDIR\uninstall.exe"
  CreateShortcut "$SMPROGRAMS\VoidManager.lnk" "$INSTDIR\VoidManager.exe"

  ; voidmanager:// links (a shared game or server) open VoidManager on Play with it filled in.
  WriteRegStr HKCU "Software\Classes\voidmanager" "" "URL:VoidManager link"
  WriteRegStr HKCU "Software\Classes\voidmanager" "URL Protocol" ""
  WriteRegStr HKCU "Software\Classes\voidmanager\DefaultIcon" "" '"$INSTDIR\VoidManager.exe",0'
  WriteRegStr HKCU "Software\Classes\voidmanager\shell\open\command" "" '"$INSTDIR\VoidManager.exe" "%1"'

  ; Apps & features, under Inno Setup's key for VoidManager's AppId (see the top of this file).
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayName" "VoidManager"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\VoidManager.exe"
  WriteRegStr HKCU "${UNINSTKEY}" "Publisher" "voidflare"
  WriteRegStr HKCU "${UNINSTKEY}" "InstallLocation" "$INSTDIR\"
  WriteRegStr HKCU "${UNINSTKEY}" "Inno Setup: App Path" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTKEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegStr HKCU "${UNINSTKEY}" "QuietUninstallString" '"$INSTDIR\uninstall.exe" /S'
  WriteRegDWORD HKCU "${UNINSTKEY}" "EstimatedSize" "$0"
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoRepair" 1

  ${If} ${Silent}
  ${AndIf} $Relaunch == 1
    Call LaunchVoidManager
  ${EndIf}
SectionEnd

; VoidManager opened Roblox's links (Settings, Default Roblox launcher): give them back to the program it
; took them from (VoidManagerBefore), else drop VoidManager's so Windows falls back to an all-users Roblox.
!macro RestoreLink SCHEME
  ReadRegStr $0 HKCU "Software\Classes\${SCHEME}\shell\open\command" ""
  ${UnStrLoc} $1 "$0" "$INSTDIR\VoidManager.exe" ">"
  ${If} $1 != ""
    ReadRegStr $2 HKCU "Software\Classes\${SCHEME}" "VoidManagerBefore"
    ${If} $2 != ""
      WriteRegStr HKCU "Software\Classes\${SCHEME}\shell\open\command" "" "$2"
    ${Else}
      DeleteRegKey HKCU "Software\Classes\${SCHEME}"
    ${EndIf}
  ${EndIf}
  DeleteRegValue HKCU "Software\Classes\${SCHEME}" "VoidManagerBefore"
!macroend


Function un.onInit
  Call un.WaitClosed
FunctionEnd

Section "Uninstall"
  !insertmacro RestoreLink "roblox-player"
  !insertmacro RestoreLink "roblox"
  Delete "$INSTDIR\VoidManager.exe"
  Delete "$INSTDIR\WebView2Loader.dll"
  Delete "$INSTDIR\uninstall.exe"
  RMDir "$INSTDIR"
  Delete "$SMPROGRAMS\VoidManager.lnk"
  Delete "$DESKTOP\VoidManager.lnk"
  DeleteRegKey HKCU "Software\Classes\voidmanager"
  DeleteRegKey HKCU "${UNINSTKEY}"

  ; Keep (No) is the default: a silent uninstall keeps the data too.
  ${If} ${FileExists} "$LOCALAPPDATA\VoidManager\*.*"
    StrCpy $3 "$(DeleteData)"
    ; Settings > Data moved the database (accounts, cookies) to a folder named in location.json:
    ; never deleted here, say so. Not when the database is here after all.
    ${If} ${FileExists} "$LOCALAPPDATA\VoidManager\location.json"
    ${AndIfNot} ${FileExists} "$LOCALAPPDATA\VoidManager\voidmanager.db"
      StrCpy $3 "$3$(DeleteMoved)"
    ${EndIf}
    MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "$3" /SD IDNO IDNO keep
      RMDir /r "$LOCALAPPDATA\VoidManager"
      ; The window position tauri-plugin-window-state keeps.
      RMDir /r "$APPDATA\com.voidflare.voidmanager"
    keep:
  ${EndIf}
SectionEnd
