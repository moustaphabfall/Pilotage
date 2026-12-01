# Hôtes et pont de messages (page Bina ⇄ plugin)

## Principe

Bina n'est plus lié à Revit. Un **hôte** est un logiciel qui fournit des ouvrages et peut recevoir des résultats (Revit aujourd'hui, d'autres plus tard). L'application tient un **registre d'hôtes** : chaque hôte déclare son identifiant, son nom (variable partout dans l'interface : « Importer depuis Revit », « Renvoyer le dimensionnement à Revit »), un badge simple d'une lettre (pas de logo de marque) et ses capacités (`vues`, `elements`, `resultats`). Ajouter un hôte : `RevitEchange.enregistrerHote({id, nom, badge, capacites})`.

Où : onglet **Missions**, mission de dimensionnement, liste « Ouvrages à dimensionner » : bouton **Importer depuis {hôte}** ; quand des ouvrages importés ont des résultats, des cases à cocher et le bouton **Renvoyer le dimensionnement à {hôte}**. Les ouvrages importés portent le badge de l'hôte.

## Trois chemins, un seul format

1. **Passerelle locale** (chemin principal). Au démarrage de Revit, le plugin lance un petit service d'écoute sur `127.0.0.1` seulement (jamais le réseau). L'application, où qu'elle tourne (fenêtre du plugin, une autre fenêtre web, un navigateur), le trouve toute seule.
2. **Pont de la fenêtre Bina** du plugin (WebView2), second chemin. Mêmes messages.
3. **Fichier** (`bina-revit-elements`, `bina-revit-resultats`), secours : les boutons « par fichier » du plugin et « Utiliser un fichier » de l'application.

Les trois transportent exactement les mêmes documents.

## Passerelle locale

- **Ports** : le plugin prend le premier port libre entre **47800 et 47819**. Plusieurs Revit ouverts = plusieurs ports. L'application interroge les 20 ports (`GET /ping`, 1,2 s au plus) et liste tous les hôtes trouvés (nom, version, maquette) pour en choisir un.
- **`GET /ping`** : avec une origine autorisée, rend `{ bina, passerelle, hote, nom, protocole, version_outil, version_plugin, document, processus, port, jeton }`. Sans en-tête `Origin` (adresse tapée dans un navigateur) : un simple message « Passerelle Bina active », sans jeton. Origine refusée : 403.
- **`POST /pont`** : corps = un message du tableau ci-dessous, en-tête `Authorization: Bearer <jeton>` (le jeton du ping). Réponse : l'enveloppe `{ id, ok, data | erreur }`. Jeton absent ou faux : 401 ; l'application refait un ping (le plugin a peut-être redémarré) et réessaie une fois.
- **`OPTIONS`** : réponse de pré-vérification (CORS) avec `Access-Control-Allow-Origin` (l'origine exacte), `Access-Control-Allow-Headers: Content-Type, Authorization`, `Access-Control-Allow-Private-Network: true` (page https qui appelle une adresse locale), `Vary: Origin`.
- **Sécurité** : écoute `127.0.0.1` uniquement (vérifié par test : pas de réponse sur l'adresse réseau de la machine) ; l'en-tête `Origin` doit être EXACTEMENT une adresse autorisée (par défaut `https://been11.com` et `https://www.been11.com`, plus l'adresse et la liste `origines` de `%AppData%\Bina\config.json`) ; l'en-tête `Host` doit être `127.0.0.1:<port>` ou `localhost:<port>` (refus d'un site tiers dont le nom pointerait vers l'ordinateur) ; jeton aléatoire de 48 signes à chaque lancement de Revit, comparé en temps constant, écrit avec le port dans `%AppData%\Bina\passerelle-<processus>.json` (supprimé à la fermeture de Revit) ; messages de 64 Mo au plus ; **la confirmation d'écriture est affichée par Revit, jamais par la page**.
- **Limite honnête du jeton** : la page l'obtient par le ping, donc il protège surtout contre les requêtes qui n'ont pas la bonne origine ; la vraie barrière est l'origine, le nom d'hôte et la confirmation dans Revit.
- Le navigateur peut demander « autoriser l'accès aux appareils du réseau local » à la première utilisation (nouveaux Chrome et Edge) : il faut accepter.
- Le bouton **« État de la connexion Bina »** de Revit montre : service actif ou arrêté (et pourquoi), port, adresses autorisées, jeton, nombre et type de la dernière demande.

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
