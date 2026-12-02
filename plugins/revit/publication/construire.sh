#!/usr/bin/env bash
# Chaîne de publication du plugin Bina pour Revit. À lancer sur VOTRE poste (jamais chez l'utilisateur).
#   ./construire.sh cle                    crée la paire de clés (une seule fois), écrit la partie publique dans le chargeur
#   ./construire.sh [version-du-coeur]     compile, signe, fabrique le dossier à héberger et l'installateur
# Variables : BINA_ANNEES="2023 2024 2025 2026"  BINA_CLE_PRIVEE=~/.config/bina/cle-privee.pem  BINA_SORTIE=<dossier>  BINA_SANS_TESTS=1  BINA_NOTES="texte"
# La clé privée reste HORS du dépôt. Rien n'est envoyé nulle part : le résultat est dans le dossier dist/ (ignoré par git).
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"; RACINE="$(cd "$ICI/.." && pwd)"
ANNEES="${BINA_ANNEES:-2023 2024 2025 2026}"
CLE="${BINA_CLE_PRIVEE:-$HOME/.config/bina/cle-privee.pem}"
SORTIE="${BINA_SORTIE:-$RACINE/dist}"
SOURCE_CLE="$RACINE/src/Bina.Revit.Maj/CleManifeste.cs"
OUTIL=(dotnet run --project "$ICI/Bina.Revit.Publication" -c Release --)

if [ "${1:-}" = "cle" ]; then "${OUTIL[@]}" cle --privee "$CLE" --source "$SOURCE_CLE"; exit 0; fi

VERSION_COEUR="${1:-$(sed -n 's:.*<Version>\(.*\)</Version>.*:\1:p' "$RACINE/src/Bina.Revit.Addin/Bina.Revit.Addin.csproj" | head -1)}"
VERSION_CHARGEUR="$(sed -n 's:.*<Version>\(.*\)</Version>.*:\1:p' "$RACINE/src/Bina.Revit.Loader/Bina.Revit.Loader.csproj" | head -1)"
CONST_CHARGEUR="$(sed -n 's:.*VersionChargeur = "\(.*\)";.*:\1:p' "$RACINE/src/Bina.Revit.Maj/Reglages.cs")"
[ "$VERSION_CHARGEUR" = "$CONST_CHARGEUR" ] || { echo "ERREUR : version du chargeur ($VERSION_CHARGEUR) différente de Reglages.VersionChargeur ($CONST_CHARGEUR)."; exit 1; }
[ -f "$CLE" ] || { echo "ERREUR : clé privée absente ($CLE). Lancez d'abord : $0 cle"; exit 1; }
! grep -q 'Modulus = ""' "$SOURCE_CLE" || { echo "ERREUR : le chargeur ne contient pas de clé publique (lancez : $0 cle)."; exit 1; }

if [ -z "${BINA_SANS_TESTS:-}" ]; then
  dotnet test "$RACINE/tests/Bina.Revit.Maj.Tests" -c Release --nologo -v q
  dotnet test "$RACINE/tests/Bina.Revit.Core.Tests" -c Release --nologo -v q
fi

B="$SORTIE/construction"; rm -rf "$SORTIE"; mkdir -p "$B"
for A in $ANNEES; do
  echo "=== Revit $A"
  dotnet build "$RACINE/src/Bina.Revit.Addin" -c Release -p:RevitVersion="$A" -p:EnableWindowsTargeting=true -o "$B/coeur/$A" --nologo -v q
  dotnet build "$RACINE/src/Bina.Revit.Loader" -c Release -p:RevitVersion="$A" -o "$B/chargeur/$A" --nologo -v q
  find "$B/coeur/$A" \( -name '*.pdb' -o -name '*.deps.json' \) -delete
done

"${OUTIL[@]}" publier --version "$VERSION_COEUR" --chargeur-minimum "$VERSION_CHARGEUR" --privee "$CLE" --source "$SOURCE_CLE" \
  --entrees "$B/coeur" --sortie "$SORTIE/site" --notes "${BINA_NOTES:-}"

P="$SORTIE/pack"; mkdir -p "$P/chargeur" "$P/coeur/$VERSION_COEUR"
: > "$P/annees.nsh"; : > "$P/annees-desinstall.nsh"
for A in $ANNEES; do
  mkdir -p "$P/chargeur/$A"; cp "$B/chargeur/$A/Bina.Revit.Loader.dll" "$P/chargeur/$A/"
  cp -r "$B/coeur/$A" "$P/coeur/$VERSION_COEUR/$A"
  echo "!insertmacro BinaAnnee $A" >> "$P/annees.nsh"; echo "!insertmacro BinaAnneeSupprimer $A" >> "$P/annees-desinstall.nsh"
done
command -v makensis >/dev/null || { echo "ERREUR : makensis absent (apt install nsis)."; exit 1; }
makensis -V2 -DPACK="$P" -DSORTIE="$SORTIE/Installer-Bina-$VERSION_COEUR.exe" -DVERSION_PACK="$VERSION_COEUR" -DVERSION_CHARGEUR="$VERSION_CHARGEUR" -DVERSION_COEUR="$VERSION_COEUR" "$RACINE/installation/Bina.nsi"

echo; echo "Prêt dans $SORTIE :"
echo "  site/revit/        à héberger (manifeste.json, manifeste.json.sig, versions/$VERSION_COEUR/*.zip) : RIEN n'a été envoyé."
echo "  Installer-Bina-$VERSION_COEUR.exe   le pack à donner aux utilisateurs."
( cd "$SORTIE" && sha256sum "Installer-Bina-$VERSION_COEUR.exe" )
