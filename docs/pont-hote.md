# Hôtes et pont de messages (page Bina ⇄ plugin)

## Principe

Bina n'est plus lié à Revit. Un **hôte** est un logiciel qui fournit des ouvrages et peut recevoir des résultats (Revit aujourd'hui, d'autres plus tard). L'application tient un **registre d'hôtes** : chaque hôte déclare son identifiant, son nom (variable partout dans l'interface : « Importer depuis Revit », « Renvoyer le dimensionnement à Revit »), un badge simple d'une lettre (pas de logo de marque) et ses capacités (`vues`, `elements`, `resultats`). Ajouter un hôte : `RevitEchange.enregistrerHote({id, nom, badge, capacites})`.

Où : onglet **Missions**, mission de dimensionnement, liste « Ouvrages à dimensionner » : bouton **Importer depuis {hôte}** ; quand des ouvrages importés ont des résultats, des cases à cocher et le bouton **Renvoyer le dimensionnement à {hôte}**. Les ouvrages importés portent le badge de l'hôte.

## Deux voies, un seul format

- **Avec pont** : l'application tourne dans la fenêtre Bina du plugin (WebView2). Elle parle au plugin par messages JSON. Rien à exporter à la main.
- **Sans pont** (navigateur normal) : l'application retombe sur les fichiers `bina-revit-elements` et `bina-revit-resultats` (voir `docs/plugin-revit-elements.md`). Les boutons de fichier du plugin restent disponibles.

Les deux voies transportent exactement les mêmes documents.

## Détection

La page est dans une fenêtre hôte si `window.chrome.webview.postMessage` existe **et** si le plugin a annoncé `window.binaHote = { id, nom, protocole, version_plugin }` (script injecté à la création du document, seulement pour l'origine configurée). Si plusieurs hôtes sont joignables, la page hôte annonce `window.binaHotes = [ {id, nom}, … ]` : l'application les liste tous et demande de choisir. Sinon, l'hôte par défaut (Revit) est proposé, sans pont.

## Messages (protocole 1.0)

Page vers plugin (objet JSON posté avec `chrome.webview.postMessage`) : `{ "id": 12, "type": "…", … }`, `id` entier unique par demande.

| type | Champs | Réponse (`data`) |
|---|---|---|
| `hote.info` | | `{ hote, nom, protocole, version_outil, version_plugin, document }` |
| `vues.liste` | | `{ vues: [ { id, nom, type, niveau?, ouverte, active } ] }`. `id` = UniqueId de la vue ; `type` = `plan`, `coupe`, `elevation`, `3d`, `autre` ; les vues ouvertes et la vue active sont signalées. |
| `elements.lire` | `vues`: liste d'`id` (50 au plus) | Un document `bina-revit-elements` 1.0 (union des éléments visibles des vues, sans doublon d'`uid`). Notes du plugin dans `avertissements` (texte). |
| `resultats.appliquer` | `document`: texte JSON d'un fichier `bina-revit-resultats` | `{ annule, ecrits, elements, problemes: [texte] }` |

Plugin vers page (`PostWebMessageAsJson`) : `{ "id": 12, "ok": true, "data": … }` ou `{ "id": 12, "ok": false, "erreur": "…" }`. Une demande reçoit toujours une réponse. Délai côté page : 2 minutes (lecture des vues : 5 minutes ; application des résultats : 30 minutes, le temps de confirmer dans l'hôte).

## Sécurité

- Le plugin n'écoute que l'origine configurée (`%AppData%\Bina\config.json` : `{ "url": "https://…" }`, adresse https, ou http en local ; par défaut `https://been11.com/`). Toute autre navigation est refusée et ouverte dans le navigateur du poste. Les messages venant d'une autre origine sont ignorés.
- Lecture : seulement les éléments des vues demandées. Rien n'est envoyé à l'IA.
- Écriture (`resultats.appliquer`) : mêmes garanties que le fichier. Noms réservés `Bina_` seulement, jamais un paramètre d'origine de l'hôte ; éléments retrouvés par UniqueId, introuvables ou verrouillés listés ; **fenêtre de confirmation obligatoire dans l'hôte** ; **une seule transaction annulable (Ctrl+Z)**.
- La page ne peut pas écrire sans que l'utilisateur ait confirmé dans l'hôte, même si la page est compromise : la confirmation est affichée par le plugin, pas par la page.

## Ce que le pont exige côté Revit

- **WebView2 Runtime** de Microsoft installé sur le poste (déjà présent sur Windows 11 et avec Microsoft 365 ; sinon installation gratuite). Sans lui, le bouton Bina affiche un message et les boutons « fichier » restent utilisables.
- Les fichiers `Microsoft.Web.WebView2.Core.dll`, `Microsoft.Web.WebView2.WinForms.dll` et `WebView2Loader.dll` livrés à côté du plugin (le script d'installation copie tout le dossier de compilation).
- Un accès Internet vers l'adresse de l'application (ou une adresse locale configurée).
- Revit 2022 ou plus récent (Windows).
