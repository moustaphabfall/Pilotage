# Plugin Revit pour Bina

Le plugin ajoute dans Revit un onglet **Bina**.

| Panneau | Bouton | Ce qu'il fait | Modifie le modèle ? |
|---|---|---|---|
| Bina | **État de la connexion Bina** | Montre si la passerelle locale tourne : port, adresse autorisée, jeton, dernière demande. | Non |
| Bina | **Bina** | Ouvre l'application Bina dans une fenêtre de Revit (WebView2), reliée au plugin par un pont de messages. L'application liste les vues, lit les ouvrages des vues choisies, et peut écrire les résultats de calcul. Plus rien à exporter à la main. Détail : `docs/pont-hote.md`. | Seulement les paramètres `Bina_…`, après confirmation dans Revit, en une transaction annulable |
| Par fichier (secours) | **Exporter vers Bina** | Écrit un fichier du modèle pour la descente de charge (Descente de charge > Depuis un plugin). Format : `docs/plugin-echange.md`. | Non |
| Par fichier (secours) | **Lire la vue pour Bina** | Écrit un fichier avec les éléments visibles de la vue active et toutes leurs caractéristiques. Format : `docs/plugin-revit-elements.md`. | Non |
| Par fichier (secours) | **Appliquer un fichier de résultats** | Lit un fichier de résultats produit par l'application et l'écrit dans des paramètres partagés réservés `Bina_…`. | Oui, seulement `Bina_…`, après confirmation, annulable |

Les boutons « fichier » servent quand la fenêtre Bina n'est pas utilisable (pas de WebView2, pas d'Internet) : l'application, ouverte dans un navigateur normal, retombe sur ces fichiers.

> État : le code est écrit et **compile** (contre l'API de Revit 2023, 2024, 2025 et 2026) mais **n'a pas été essayé dans Revit**, ni l'installateur sous Windows. Premier essai à faire par vous. Si la compilation ou l'essai signale une erreur, envoyez le message.

## La passerelle : comment l'application trouve Revit

Au démarrage de Revit, le plugin lance un petit service **sur cet ordinateur seulement** (adresse 127.0.0.1, ports 47800 à 47819). L'application Bina, ouverte n'importe où (fenêtre du plugin, une autre fenêtre web, un navigateur), le trouve toute seule : « Revit est connecté : voici vos vues ouvertes ». Rien à exporter, rien à configurer.

- **Comment savoir qu'elle marche** : dans Revit, onglet Bina, bouton **État de la connexion Bina** : « ACTIVE », le port, l'adresse de l'application autorisée, la dernière demande. Dans un navigateur de cet ordinateur, l'adresse `http://127.0.0.1:47800/ping` doit répondre « Passerelle Bina active » (essayez 47801, 47802… s'il y a plusieurs Revit).
- **Si l'application dit « Revit n'est pas détecté »** : vérifier que Revit est ouvert avec le plugin Bina (onglet Bina présent), cliquer **Rechercher Revit**, ouvrir **Pourquoi ?** pour la cause probable. Si l'état de la connexion dit « ARRÊTÉE », lire la raison (souvent un pare-feu ou un antivirus ; fermer et rouvrir Revit). Le navigateur peut demander « autoriser l'accès aux appareils du réseau local » : accepter.
- **Adresse de l'application** : par défaut `https://been11.com` (et `www`). Pour une autre adresse, créer `%AppData%\Bina\config.json` avec `{ "url": "https://…", "origines": ["https://autre.example"] }` puis rouvrir Revit. Seules ces adresses peuvent parler au plugin.
- **Écriture** : la page ne peut jamais écrire seule. Revit affiche lui-même la liste de ce qui sera écrit et demande confirmation.
- Second chemin : le bouton **Bina** ouvre l'application dans une fenêtre de Revit (WebView2 Runtime de Microsoft requis, déjà là sur Windows 11 et avec Microsoft 365, sinon gratuit). Les fichiers `Microsoft.Web.WebView2.*.dll` et `WebView2Loader.dll` doivent être à côté du plugin (le script d'installation copie tout le dossier).
- Secours : les boutons « par fichier ».

## Ce qui est exporté

| Dans Revit | Dans le fichier |
|---|---|
| Informations du projet (nom) | projet |
| Nom du bâtiment (Informations du projet) ou paramètre texte `Bina_Batiment` sur l'élément | bâtiment |
| Niveaux | niveaux (cote, hauteur jusqu'au niveau suivant) |
| Planchers | dalle (emprise rectangulaire englobante) |
| Poutres droites | poutre |
| Poteaux structurels | poteau (section rectangulaire, ou ronde si le nom de la famille contient rond, circ ou round) |
| Fondations isolées | semelle (pieu si le nom contient pieu ou pile) |
| Murs porteurs droits | voile |

Pour forcer le type d'un élément (par exemple mur de soutènement), créez un paramètre texte `Bina_Type` et écrivez le type voulu : `dalle`, `poutre`, `poteau`, `voile`, `semelle`, `pieu`, `mur_soutenement`, `escalier`.

**Charges** : seulement si vous les avez saisies. Créez des paramètres de type *Nombre* nommés `Bina_G_kN`, `Bina_Q_kN`, `Bina_g_kN_m2`, `Bina_q_kN_m2`, `Bina_g_kN_m`, `Bina_q_kN_m` et remplissez-les en kN. Un paramètre vide n'écrit rien.

**Matériau** : lu dans le nom du matériau structurel (par exemple « Béton C25/30 »). Rien de reconnu, rien d'écrit.

**Jamais écrit** : sol, efforts calculés, valeurs par défaut. Ce qui n'est pas dans le modèle reste absent.

**Noms** : repère (Mark) si rempli, sinon un nom comme « P3 - RDC ». Les noms sont rendus uniques dans tout le projet (le deuxième « P1 » devient « P1 (2) »).

À la fin, une fenêtre liste ce qui n'a pas pu être exporté ou est approché (poutres courbes, dalles non rectangulaires, fondations filantes, petits décalages de niveau).

## Installer chez un utilisateur (le pack)

Un seul fichier : **Installer-Bina-<version>.exe**. Double-clic, aucun droit administrateur, fermer Revit avant.

1. L'installateur cherche les Revit présents (2023 et suivants), installe le **chargeur** et une première version du plugin pour chacun, écrit `Bina.addin`, vérifie le composant Microsoft WebView2 (sinon il propose la page de téléchargement), et supprime l'ancienne installation manuelle s'il y en a une.
2. L'utilisateur ouvre Revit : l'onglet **Bina** est là. Bouton **Bina** : l'application s'ouvre dans Revit, avec son compte, depuis la version en ligne.
3. Ensuite, **les mises à jour se font toutes seules** (voir `docs/revit-mise-a-jour.md`) : au démarrage, en tâche de fond, sans fenêtre. La nouvelle version est utilisée au démarrage suivant. Si elle ne démarre pas, la précédente revient toute seule.
4. Bouton **À propos / mise à jour** (onglet Bina) : version utilisée, dernière version annoncée, dernier contrôle, message honnête, bouton « Vérifier maintenant », interrupteur des mises à jour automatiques, journal.
5. Désinstaller : « Applications » de Windows (Bina pour Revit) ou `%AppData%\Bina\Desinstaller-Bina.exe`. Les fichiers `config.json` et `Bina_Parametres_Partages.txt` sont gardés (vos projets Revit dépendent du second).

Pour **fabriquer** le pack et préparer la publication : `publication/construire.sh` (voir `docs/revit-mise-a-jour.md`).

### Installation de développement (sans pack)

Il faut Windows, Revit 2023 ou plus récent, et le SDK .NET 8. Dans `plugins/revit` :
`dotnet build src/Bina.Revit.Addin -c Release -p:RevitVersion=2025` (2023 et 2024 : .NET Framework 4.8, dossier `net48` ; 2025 et plus : `net8.0-windows`), puis `.\installation\install.ps1 -Revit 2025 -Dossier src\Bina.Revit.Addin\bin\Release\net8.0-windows`. Ce chemin charge le cœur directement, sans chargeur ni mise à jour : ne pas l'utiliser en même temps que le pack. Les fichiers de l'API Revit viennent de NuGet (option `-p:RevitInstallDir="C:\\Program Files\\Autodesk\\Revit 2025"` pour ceux de votre Revit).

## Échange de paramètres Revit ⇄ Bina

### Revit vers Bina : « Importer depuis Revit »

1. Dans Revit, onglet **Bina**, bouton **Bina** : la fenêtre s'ouvre sur l'application.
2. Dans Bina : **Missions**, ouvrez une mission de dimensionnement, bouton **Importer depuis Revit** dans la liste « Ouvrages à dimensionner ». Quatre écrans, chacun avec « Valider » : (1) les vues de Revit (ouvertes d'abord) à cocher ; (2) les paramètres présents dans les ouvrages de ces vues (le choix est enregistré et repris la fois suivante) ; (3) les ouvrages (recherche, filtres catégorie, niveau, bâtiment) ; (4) la validation : nouveaux, mis à jour avec l'avant et l'après, inchangés. Rien n'est écrit avant « J'accepte ».
3. Les ouvrages importés portent le badge **R**. Réimporter ne crée aucun doublon : ils sont retrouvés par l'UniqueId Revit.
4. Sans fenêtre Bina (navigateur normal) : même parcours, mais l'étape 1 demande le fichier écrit par **Lire la vue pour Bina**.

Ce qui est lu : pour chaque élément visible (catégories modèle seulement) : UniqueId, catégorie, famille, type, niveau, bâtiment, tous les paramètres d'instance et de type qui ont une valeur, et les colonnes affichées des nomenclatures qui comptent cet élément. Longueurs en m, surfaces en m², volumes en m³, angles en degrés, efforts en kN. Un champ vide n'est pas écrit. Une unité non convertible est laissée de côté et signalée.

### Bina vers Revit : « Renvoyer le dimensionnement à Revit »

1. Dans la mission, après le calcul, cochez les ouvrages à renvoyer (cases à gauche de la liste), puis **Renvoyer le dimensionnement à Revit** : choisissez les résultats (le choix est enregistré), validez.
2. Avec la fenêtre Bina : l'envoi est direct. **Revit affiche alors la liste de tout ce qui sera écrit, élément par élément, et demande confirmation.** Sans fenêtre Bina : l'application produit un fichier ; dans Revit, **Appliquer un fichier de résultats**.
3. Écriture en **une seule transaction** : un Ctrl+Z annule tout. Les paramètres partagés `Bina_…` sont créés au besoin (fichier de paramètres partagés propre au plugin dans `%AppData%\Bina`, le vôtre n'est pas touché), liés aux catégories concernées. Élément introuvable ou verrouillé (travail partagé) : listé, jamais ignoré en silence.
4. Les paramètres d'origine de Revit ne sont **jamais** modifiés.

## Premier essai dans Revit : ce qu'il faut essayer

Dans l'ordre :

1. Compiler et installer (voir plus haut), rouvrir Revit. Onglet Bina : « Bina », « État de la connexion Bina » et trois boutons « fichier ».
2. Cliquer **État de la connexion Bina**. Attendu : « ACTIVE », un port entre 47800 et 47819, l'adresse de l'application dans la liste, « aucune » demande. Si c'est « ARRÊTÉE », noter la raison et me l'envoyer.
3. Dans un navigateur de l'ordinateur, ouvrir `http://127.0.0.1:<port>/ping` : doit afficher « Passerelle Bina active sur cet ordinateur. ».
4. Ouvrir l'application **n'importe où** (navigateur, ou votre fenêtre Bina actuelle), Missions > mission de dimensionnement > **Importer depuis Revit**. Attendu, sans fichier : « Revit est connecté : voici vos vues ouvertes », vues ouvertes d'abord, vue active cochée. Revenir à l'état de la connexion : « Dernière demande : vues.liste ».
5. Fermer Revit : l'application dit « Revit n'est pas détecté… » avec le gros bouton **Rechercher Revit** ; rouvrir Revit et cliquer le bouton : connecté.
6. Cocher un plan et la 3D, **Valider** : les paramètres listés (identité, cotes, matériau, nomenclatures). Cocher longueur, largeur, hauteur, matériau, niveau, valider, choisir les ouvrages, valider.
7. **Nom du projet** : si le nom du projet Revit n'est pas celui de la mission, l'application demande « Quel est le vrai nom du projet ? ». Choisir, valider, accepter. Vérifier valeurs, unités, niveau, bâtiment, badge R, et que l'écran **Ouvrages du projet** (filtre Projet de la mission) affiche les ouvrages importés.
8. Dans Revit, changer une dimension d'un poteau, réimporter : ancienne et nouvelle valeur montrées, pas de doublon, la question du nom ne revient pas.
9. Deux Revit ouverts en même temps : l'application liste les deux (version et maquette) pour choisir.
10. Calculer un poteau ou une poutre importé, cocher les ouvrages dans la mission, **Renvoyer le dimensionnement à Revit**, choisir les résultats, « Envoyer à Revit ». **Revit affiche la confirmation** avec tous les éléments et valeurs. Annuler une première fois : « Annulé dans Revit ». Recommencer et confirmer : paramètres `Bina_…` présents (propriétés, groupe Données) et dans une nomenclature.
11. Ctrl+Z : tout disparaît en un coup. Aucun paramètre d'origine n'a changé.
12. Travail partagé : un élément pris par un collègue est listé comme non écrit ; un élément supprimé est listé comme introuvable.
13. Secours : **Lire la vue pour Bina** puis, dans l'application, « Plus d'options » > « Utiliser un fichier » ; **Appliquer un fichier de résultats**.
14. Adresse d'application différente : l'application dit que Revit « n'accepte pas l'adresse » (ligne Pourquoi ?) ; ajouter l'adresse dans `config.json`, rouvrir Revit.

## Tests (sans Revit)

`dotnet test tests/Bina.Revit.Core.Tests` (fichiers, pont, passerelle) et `dotnet test tests/Bina.Revit.Maj.Tests` (mise à jour en ligne : manifeste, signature, empreintes, choix de version, retour arrière, extraction sûre, et un vrai petit serveur local qui simule : mise à jour réussie, empreinte fausse, signature fausse, serveur absent ou en erreur, chargeur trop ancien, année sans version puis ajoutée, redirection ou origine étrangère refusée, plantage après mise à jour).

Ils vérifient l'écriture et la lecture des fichiers (point décimal, champs absents, noms uniques, lecteur JSON, contrôle, noms de paramètres réservés, plan d'écriture avec éléments introuvables ou verrouillés, texte de confirmation) et que les fichiers `exemple/exemple-revit.json` et `exemple/exemple-elements.json` sont identiques à ce que le plugin écrit. Les fichiers d'exemple sont aussi contrôlés par les tests de l'application (`node tests/descente.test.js`, `node tests/revit-echange.test.js`, `node tests/revit-echange.e2e.js`). Le pont est décrit dans `docs/pont-hote.md`.

Ce qui n'est pas testé sans Revit : la fenêtre WebView2 réelle et le pont (la page est testée avec un faux plugin qui répond comme lui), la liste réelle des vues, la lecture des éléments, paramètres et nomenclatures, la conversion d'unités par l'API, la création des paramètres partagés, la transaction et le Ctrl+Z, le travail partagé, la fenêtre de confirmation. La passerelle locale (service d'écoute, origine, jeton, en-têtes de pré-vérification, refus d'une mauvaise adresse, écoute limitée à la boucle locale) est testée sans Revit avec de vrais échanges réseau. Le plugin complet (fenêtre WebView2 comprise) a été compilé contre l'API de Revit 2023 (.NET Framework 4.8) et 2025 (.NET 8) ; la partie sans Revit est couverte par `dotnet test` (messages du pont, adresses autorisées, fichiers).

## Limites connues du format version 1

- Pas de rotation pour dalles, semelles et poteaux : la section est celle de l'emprise englobante.
- Pas de contour libre pour les dalles (rectangles seulement).
- Pas de décalage vertical : un élément est posé sur la cote du niveau le plus proche.
- Pas de semelle filante ni de radier.
- Pas d'escalier exporté automatiquement (type possible via `Bina_Type`).

## Dossiers

- `src/Bina.Revit.Core` : écriture et lecture des fichiers, lecteur JSON, noms, contrôle, plan d'écriture des résultats. Aucune dépendance Revit.
- `src/Bina.Revit.Loader` : le **chargeur** (petit, rarement modifié) : choisit et charge le cœur, copie d'ombre, contrôle en ligne, bouton À propos. Une DLL par année de Revit.
- `src/Bina.Revit.Maj` : logique de mise à jour sans Revit (manifeste, signature, empreintes, versions, retour arrière), compilée dans le chargeur.
- `publication` : outil de publication (clés, paquets, signature) et `construire.sh`.
- `src/Bina.Revit.Addin` : le **cœur** (téléchargé en ligne) : boutons du ruban, fenêtre Bina (WebView2) et pont, liste des vues, lecture du modèle, paramètres partagés, fenêtre de confirmation.
- `tests/Bina.Revit.Core.Tests` : tests.
- `exemple/exemple-revit.json`, `exemple/exemple-elements.json`, `exemple/exemple-resultats.json` : fichiers d'exemple conformes.
- `installation` : `Bina.nsi` (pack .exe), modèle `Bina.addin` et `install.ps1` (développement).
