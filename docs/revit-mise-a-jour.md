# Plugin Revit : installation par pack et mise à jour en ligne

Besoin : installer le plugin **une fois** chez un utilisateur, puis ne plus jamais toucher à son ordinateur, même quand Revit change d'année ou quand le plugin évolue.

## En trois idées

1. **Le plugin Revit reste mince.** Il lit le contexte Revit, ouvre la passerelle locale et la fenêtre Bina. Toute l'application (écrans, calculs, comptes) vient **du site en ligne** : quand le propriétaire met l'application à jour, l'utilisateur la voit tout de suite, sans plugin à changer. Le plugin ne change que si Revit change ou si la lecture du modèle évolue.
2. **Deux pièces.** Le **chargeur** (petit, installé une fois, presque jamais modifié) et le **cœur** (le vrai plugin, une version par année de Revit, mis à jour en ligne).
3. **La mise à jour est silencieuse et sûre** : téléchargée en tâche de fond, vérifiée, activée au démarrage suivant de Revit, annulée toute seule si elle ne démarre pas.

## Ce qui est installé chez l'utilisateur

| Où | Quoi |
|---|---|
| `%AppData%\Autodesk\Revit\Addins\<année>\Bina.addin` | Dit à Revit de lancer le chargeur (un fichier par année détectée) |
| `%AppData%\Bina\chargeur\<année>\<version>\Bina.Revit.Loader.dll` | Le chargeur |
| `%AppData%\Bina\versions\<version>\<année>\` | Les versions du cœur téléchargées (les 3 plus récentes + celles en service) |
| `%LocalAppData%\Bina\ombre\…` | Copies de travail que Revit charge (pour ne jamais verrouiller `versions`), nettoyées après 2 jours |
| `%AppData%\Bina\etat-<année>.json` | Mémoire : version active, précédente, en attente, versions écartées, dernier contrôle |
| `%AppData%\Bina\journal-maj.txt` | Journal lisible (aucun nom d'utilisateur, de machine ni de projet) |
| `%AppData%\Bina\maj.json` | `{"actif": false}` désactive les mises à jour automatiques (aussi : variable `BINA_MAJ_AUTO=0`) |

Pas de droits administrateur : tout est dans le profil de l'utilisateur.

## Ce que fait le chargeur à chaque démarrage de Revit

1. Il lit l'année de Revit et choisit la version du cœur : celle « en attente » devient active, sinon la dernière active, sinon la plus récente installée.
2. Il en fait une **copie d'ombre** et la charge. Revit verrouille les fichiers chargés : c'est pourquoi une mise à jour n'est jamais appliquée à chaud, toujours au démarrage suivant.
3. Si le chargement échoue : la version est écartée sur le champ et la précédente prend sa place. Si Revit se ferme sans jamais être « au repos » deux démarrages de suite avec une nouvelle version (plantage), elle est écartée au 3e démarrage : **retour arrière automatique**, et cette version n'est plus jamais retéléchargée.
4. Quand Revit est au repos, la version à l'essai est confirmée.
5. 15 secondes après le démarrage, **en tâche de fond** (jamais bloquant, aucune fenêtre), il contrôle le serveur.
6. Aucune version pour cette année de Revit : le bouton **À propos** le dit clairement (« Aucune version du plugin Bina n'est installée pour Revit 20xx »), Revit démarre normalement.

## Le contrôle en ligne

Il lit `manifeste.json` et `manifeste.json.sig` à l'adresse épinglée (`Reglages.ManifesteParDefaut`). Il refuse tout si l'une de ces règles n'est pas tenue :

- **HTTPS uniquement**, même hôte et même port que le manifeste ; redirections refusées ; adresse avec identifiants refusée.
- **Signature** RSA 3072 bits (SHA-256) du manifeste, vérifiée avec la clé publique **intégrée au chargeur**. Sans clé intégrée, rien n'est jamais téléchargé.
- **Empreinte SHA-256** du paquet égale à celle du manifeste signé.
- Paquet : pas de chemin sortant du dossier, pas de `.exe`, `.bat`, `.ps1`…, taille et nombre de fichiers limités, `Bina.Revit.Addin.dll` obligatoire. Décompressé dans un dossier temporaire, déplacé en une fois.
- Une version plus ancienne que celle installée est ignorée ; une version déjà écartée n'est pas retéléchargée.
- **Aucune donnée personnelle** n'est envoyée : le serveur reçoit seulement des demandes de fichiers (le manifeste, le paquet). Pas d'identifiant, pas de nom, pas de télémétrie.
- **Hors connexion** : le délai est court (8 s manifeste, 90 s paquet), le message est « Pas de connexion… le plugin installé continue de fonctionner ».

### Format du manifeste (version 1)

```json
{ "schema": 1, "version": "0.5.0", "chargeur_minimum": "1.0.0", "notes": "…",
  "annees": { "2025": { "url": "versions/0.5.0/coeur-0.5.0-revit2025.zip", "sha256": "…", "taille": 431514 } } }
```

`chargeur_minimum` : si le chargeur de l'utilisateur est plus ancien, il ne télécharge rien et dit « il faut réinstaller le pack une fois ».

## Nouvelle année de Revit (par exemple 2027)

1. Compiler le cœur pour 2027 (`BINA_ANNEES="2023 2024 2025 2026 2027" publication/construire.sh`).
2. Héberger : le manifeste liste maintenant 2027. Les ordinateurs déjà équipés téléchargent le cœur 2027 **sans réinstaller**, **à condition que le chargeur sache se charger dans Revit 2027**.
3. Ce point dépend de la façon dont chaque année de Revit lie son API :
   - Revit 2025 et suivants (.NET 8) : une DLL compilée contre l'API 2025 devrait fonctionner dans 2026 et 2027 (règle .NET : une version plus récente satisfait une référence plus ancienne). **Non vérifié dans Revit.**
   - Revit 2023 et 2024 (.NET Framework) : une DLL par année, compilée contre l'API de son année. Ces années sont closes (2024 est la dernière en .NET Framework).
   - Si le chargeur ne se charge pas dans une nouvelle année, il faut un nouveau pack (nouvel installateur) une fois. Le bouton À propos et le journal le disent.
4. Le pack ne sait installer que les années pour lesquelles il contient un chargeur. Une année non prise en charge n'est pas touchée.

## Chaîne de publication (sur votre poste)

```
publication/construire.sh cle        # une seule fois : crée la paire de clés
publication/construire.sh            # compile, teste, signe, prépare le site et l'installateur
```

- **Clé privée** : créée **hors du dépôt** (par défaut `~/.config/bina/cle-privee.pem`, variable `BINA_CLE_PRIVEE`), jamais écrasée, jamais committée (`*.pem` et `cle-privee*` sont ignorés par git). **À sauvegarder en lieu sûr** : la perdre oblige à réinstaller le chargeur partout (la clé publique y est gravée).
- **Clé publique** : écrite dans `src/Bina.Revit.Maj/CleManifeste.cs` (publique, à committer **avant** de fabriquer le premier pack). Le script refuse de signer si la clé privée ne correspond pas à celle du chargeur.
- Sortie dans `plugins/revit/dist/` (ignoré par git) :
  - `site/revit/manifeste.json`, `manifeste.json.sig`, `versions/<version>/coeur-<version>-revit<année>.zip` : **à héberger** (rien n'est envoyé par le script) ;
  - `Installer-Bina-<version>.exe` : le pack à donner aux utilisateurs.
- Pour publier une nouvelle version : augmenter `<Version>` dans `Bina.Revit.Addin.csproj`, relancer le script, héberger `site/revit/` (déposer d'abord les `.zip`, **puis** le manifeste). Pour retirer une version défectueuse : publier une version plus haute qui la corrige.
- Fabrication de l'installateur : NSIS (`makensis`, `apt install nsis`). Vérifié : l'exécutable se fabrique sous Linux (fichier PE32 Nullsoft, environ 0,5 Mo). **Il n'a pas été lancé sous Windows.**

## Hébergement : deux options, rien n'est déployé

L'adresse du manifeste est **gravée dans le chargeur** (`https://been11.com/revit/manifeste.json` pour l'instant, à confirmer). La changer plus tard oblige à réinstaller le pack : **à décider avant le premier pack**.

| | A. Dossier `revit/` du site Bina (been11.com) | B. Stockage Supabase (bucket public) |
|---|---|---|
| Avantages | Adresse à vous, déjà en HTTPS, rien de nouveau à gérer | Les gros fichiers restent hors du dépôt du site ; publier sans redéployer le site ; versions faciles à supprimer |
| Risques | Chaque version ajoute des Mo à l'historique du dépôt du site ; une erreur dans le dossier se voit en production avec le site ; le dépôt est public (les DLL aussi) | Adresse en `supabase.co` (à moins d'un domaine personnalisé, option payante) donc origine différente du site ; dépend d'un second service ; bucket à configurer en lecture publique, écriture réservée |
| Mon avis | Plus simple pour démarrer | Plus propre dans la durée, **avec un domaine personnalisé** |

Dans les deux cas, la sécurité ne repose **pas** sur l'hébergement : un hébergeur piraté ne peut pas faire exécuter autre chose que ce qui est signé avec votre clé privée.

## Signature de code : à connaître honnêtement

La **signature du manifeste** protège contre un faux serveur ou un paquet altéré. Elle **ne remplace pas** un certificat de signature de code (Authenticode) :

- Des DLL et un installateur **sans certificat** peuvent être ralentis ou bloqués : SmartScreen (« Windows a protégé votre ordinateur »), l'antivirus, et surtout les **postes d'entreprise** (AppLocker, Windows Defender Application Control, stratégies qui n'autorisent que les éditeurs signés). Revit lui-même peut demander « Toujours charger » pour un plugin non signé.
- Pour les clients à poste verrouillé, il faudrait : un **certificat de signature de code** (OV, ou EV pour une réputation immédiate auprès de SmartScreen ; coût annuel), signer l'installateur, le chargeur et le cœur (`signtool`), et fournir l'empreinte de l'éditeur aux services informatiques pour autorisation.
- Tant qu'il n'y a pas de certificat : le pack fonctionne sur un poste libre (ordinateur personnel, petite structure). Sur un poste d'entreprise, prévoir une autorisation.

## Ce qui n'a pas pu être testé (sans Revit ni Windows)

- Le chargement réel du cœur par le chargeur dans Revit (.NET Framework et .NET 8), l'ouverture de l'onglet, le bouton À propos, la fenêtre WebView2 depuis la copie d'ombre.
- L'installateur sous Windows (détection de Revit, écriture de `Bina.addin`, désinstallation, composant WebView2, SmartScreen).
- Le passage à une année de Revit plus récente avec un chargeur plus ancien.

Testé et vert sans Revit : tout le choix de version, le retour arrière, la signature, les empreintes, l'origine épinglée, l'extraction sûre, et la simulation d'un serveur local (voir `plugins/revit/README.md`). Le chargeur et le cœur compilent pour Revit 2023, 2024, 2025 et 2026.
