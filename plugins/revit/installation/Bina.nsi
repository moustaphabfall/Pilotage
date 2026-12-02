; Pack d'installation Bina pour Revit : UN fichier .exe, double-clic, SANS droits administrateur (tout est dans le profil de l'utilisateur).
; Fabriqué par publication/construire.sh, qui prépare le dossier ${PACK} (chargeurs, cœurs de départ, annees.nsh) et définit VERSION_PACK, VERSION_CHARGEUR, VERSION_COEUR.
Unicode true
!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "FileFunc.nsh"

!ifndef PACK
  !error "PACK non défini : lancez publication/construire.sh"
!endif
!ifndef SORTIE
  !define SORTIE "Installer-Bina.exe"
!endif

Name "Bina pour Revit"
OutFile "${SORTIE}"
RequestExecutionLevel user
InstallDir "$APPDATA\Bina"
BrandingText "Bina - plugin Revit ${VERSION_PACK}"
ShowInstDetails show
ShowUninstDetails show
SetCompressor /SOLID lzma

!define WEBVIEW2_CLE "{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
!define DESINSTALL_CLE "Software\Microsoft\Windows\CurrentVersion\Uninstall\BinaRevit"

!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Installer Bina dans Revit"
!define MUI_WELCOMEPAGE_TEXT "Ce programme installe le plugin Bina pour vos versions de Revit (2023 et suivantes).$\r$\n$\r$\nAucun droit administrateur n'est nécessaire.$\r$\n$\r$\nFermez Revit avant de continuer. Ensuite, le plugin se met à jour tout seul, sans réinstaller."
!define MUI_FINISHPAGE_TITLE "Bina est installé"
!define MUI_FINISHPAGE_TEXT "Ouvrez Revit : l'onglet Bina apparaît.$\r$\n$\r$\nSi l'onglet n'apparaît pas, ouvrez le fichier journal-maj.txt dans le dossier %AppData%\Bina et envoyez-le nous."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "French"

Var Trouvees

; Écrit Bina.addin pour une année, qui pointe vers le chargeur installé.
!macro EcrireAddin ANNEE
  CreateDirectory "$APPDATA\Autodesk\Revit\Addins\${ANNEE}"
  Delete "$APPDATA\Autodesk\Revit\Addins\${ANNEE}\Bina.addin"
  FileOpen $0 "$APPDATA\Autodesk\Revit\Addins\${ANNEE}\Bina.addin" w
  FileWrite $0 '<?xml version="1.0" encoding="utf-8"?>$\r$\n'
  FileWrite $0 '<RevitAddIns>$\r$\n'
  FileWrite $0 '  <AddIn Type="Application">$\r$\n'
  FileWrite $0 '    <Name>Bina</Name>$\r$\n'
  FileWrite $0 '    <Assembly>$APPDATA\Bina\chargeur\${ANNEE}\${VERSION_CHARGEUR}\Bina.Revit.Loader.dll</Assembly>$\r$\n'
  FileWrite $0 '    <AddInId>6b0f4f3e-2c1a-4d7e-9a55-3f1c7d2b8e41</AddInId>$\r$\n'
  FileWrite $0 '    <FullClassName>Bina.Revit.Loader.ChargeurApp</FullClassName>$\r$\n'
  FileWrite $0 '    <VendorId>BINA</VendorId>$\r$\n'
  FileWrite $0 '    <VendorDescription>Bina</VendorDescription>$\r$\n'
  FileWrite $0 '  </AddIn>$\r$\n'
  FileWrite $0 '</RevitAddIns>$\r$\n'
  FileClose $0
!macroend

; Installe pour une année si cette version de Revit est présente sur l'ordinateur.
!macro BinaAnnee ANNEE
  ${If} ${FileExists} "$PROGRAMFILES64\Autodesk\Revit ${ANNEE}\Revit.exe"
  ${OrIf} ${FileExists} "$APPDATA\Autodesk\Revit\Addins\${ANNEE}\*.*"
    DetailPrint "Revit ${ANNEE} détecté : installation."
    ; ancienne installation manuelle (dossier Bina à côté du .addin) : supprimée pour éviter un double chargement
    RMDir /r "$APPDATA\Autodesk\Revit\Addins\${ANNEE}\Bina"
    SetOutPath "$APPDATA\Bina\chargeur\${ANNEE}\${VERSION_CHARGEUR}"
    SetOverwrite try
    File "${PACK}\chargeur\${ANNEE}\Bina.Revit.Loader.dll"
    SetOutPath "$APPDATA\Bina\versions\${VERSION_COEUR}\${ANNEE}"
    File /r "${PACK}\coeur\${VERSION_COEUR}\${ANNEE}\*.*"
    !insertmacro EcrireAddin ${ANNEE}
    IntOp $Trouvees $Trouvees + 1
  ${Else}
    DetailPrint "Revit ${ANNEE} non trouvé : ignoré."
  ${EndIf}
!macroend

!macro BinaAnneeSupprimer ANNEE
  Delete "$APPDATA\Autodesk\Revit\Addins\${ANNEE}\Bina.addin"
  RMDir /r "$APPDATA\Bina\chargeur\${ANNEE}"
  Delete "$APPDATA\Bina\etat-${ANNEE}.json"
  Delete "$APPDATA\Bina\etat-${ANNEE}.json.tmp"
!macroend

Function VerifierWebView2
  ReadRegStr $1 HKLM "SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\${WEBVIEW2_CLE}" "pv"
  ${If} $1 == ""
    ReadRegStr $1 HKCU "Software\Microsoft\EdgeUpdate\Clients\${WEBVIEW2_CLE}" "pv"
  ${EndIf}
  ${If} $1 == ""
  ${OrIf} $1 == "0.0.0.0"
    DetailPrint "WebView2 (composant Microsoft) : NON TROUVÉ."
    MessageBox MB_YESNO|MB_ICONINFORMATION "Bina s'ouvre dans une fenêtre qui a besoin du composant gratuit Microsoft « WebView2 », qui n'est pas installé sur cet ordinateur.$\r$\n$\r$\nVoulez-vous ouvrir la page de téléchargement de Microsoft ? (Bina est installé quand même ; sans ce composant, l'application s'ouvre dans votre navigateur.)" /SD IDNO IDNO +2
    ExecShell "open" "https://go.microsoft.com/fwlink/p/?LinkId=2124703"
  ${Else}
    DetailPrint "WebView2 (composant Microsoft) : présent (version $1)."
  ${EndIf}
FunctionEnd

Section "Installer"
  StrCpy $Trouvees 0
  !include "${PACK}\annees.nsh"
  ${If} $Trouvees == 0
    MessageBox MB_OK|MB_ICONEXCLAMATION "Aucune version de Revit prise en charge n'a été trouvée sur cet ordinateur (Revit 2023 ou plus récent).$\r$\n$\r$\nSi Revit est installé, ouvrez-le une fois puis relancez cette installation." /SD IDOK
    Abort "Aucune version de Revit trouvée."
  ${EndIf}
  Call VerifierWebView2
  SetOutPath "$APPDATA\Bina"
  WriteUninstaller "$APPDATA\Bina\Desinstaller-Bina.exe"
  ; Pas de mise à jour automatique par défaut : on met à jour en relançant simplement cet installateur (le réglage reste modifiable depuis le bouton « À propos / mise à jour » dans Revit).
  IfFileExists "$APPDATA\Bina\maj.json" +6 0
    FileOpen $1 "$APPDATA\Bina\maj.json" w
    FileWrite $1 '{$\r$\n  "actif": false$\r$\n}$\r$\n'
    FileClose $1
  WriteRegStr HKCU "${DESINSTALL_CLE}" "DisplayName" "Bina pour Revit"
  WriteRegStr HKCU "${DESINSTALL_CLE}" "DisplayVersion" "${VERSION_PACK}"
  WriteRegStr HKCU "${DESINSTALL_CLE}" "Publisher" "Bina"
  WriteRegStr HKCU "${DESINSTALL_CLE}" "UninstallString" '"$APPDATA\Bina\Desinstaller-Bina.exe"'
  WriteRegDWORD HKCU "${DESINSTALL_CLE}" "NoModify" 1
  WriteRegDWORD HKCU "${DESINSTALL_CLE}" "NoRepair" 1
  DetailPrint "Terminé : $Trouvees version(s) de Revit équipée(s). Ouvrez Revit."
SectionEnd

Section "Uninstall"
  !include "${PACK}\annees-desinstall.nsh"
  ; Gardés volontairement : config.json (adresse de l'application) et Bina_Parametres_Partages.txt (les paramètres Bina_ déjà créés dans vos projets Revit en dépendent).
  RMDir /r "$APPDATA\Bina\versions"
  RMDir /r "$LOCALAPPDATA\Bina\ombre"
  Delete "$APPDATA\Bina\etat-*.json"
  Delete "$APPDATA\Bina\maj.json"
  Delete "$APPDATA\Bina\journal-maj.txt"
  Delete "$APPDATA\Bina\journal-maj.txt.ancien"
  RMDir "$APPDATA\Bina\chargeur"
  DeleteRegKey HKCU "${DESINSTALL_CLE}"
  Delete "$APPDATA\Bina\Desinstaller-Bina.exe"
  RMDir "$APPDATA\Bina"
SectionEnd
