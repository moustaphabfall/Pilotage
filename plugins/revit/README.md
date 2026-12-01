# Plugin Revit pour Bina

Ce plugin ajoute dans Revit un onglet **Bina** avec trois boutons.

| Panneau | Bouton | Ce qu'il fait | Modifie le modèle ? |
|---|---|---|---|
| Descente de charge | **Exporter vers Bina** | Écrit un fichier du modèle (niveaux, dalles, poutres, poteaux, semelles, voiles) à importer dans Descente de charge > Depuis un plugin. Format : `docs/plugin-echange.md`. | Non |
| Échange de paramètres | **Lire la vue pour Bina** | Écrit un fichier avec les éléments VISIBLES de la vue active et toutes leurs caractéristiques (instance, type, nomenclatures). Format : `docs/plugin-revit-elements.md`. | Non |
| Échange de paramètres | **Appliquer les résultats de Bina** | Lit un fichier de résultats produit par l'application et l'écrit dans des paramètres partagés réservés `Bina_…`. | Oui, seulement les paramètres `Bina_…`, après confirmation, en une transaction annulable |

Les deux premiers boutons **lisent** le modèle, ils ne le modifient jamais.

> État : le code est écrit mais **n'a pas encore été compilé ni essayé dans Revit**. Premier essai à faire par vous. Si la compilation signale une erreur, envoyez le message : la correction est en général d'une ligne.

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

## Installer pas à pas

Il faut Windows, Revit 2022 ou plus récent, et le « SDK .NET 8 » (gratuit, dotnet.microsoft.com).

1. Ouvrez une fenêtre PowerShell dans le dossier `plugins/revit`.
2. Compilez pour votre version de Revit (exemple 2025) :
   `dotnet build src/Bina.Revit.Addin -c Release -p:RevitVersion=2025`
   Les fichiers de l'API Revit sont téléchargés automatiquement depuis NuGet. Si vous préférez ceux de votre Revit :
   `dotnet build src/Bina.Revit.Addin -c Release -p:RevitVersion=2025 -p:RevitInstallDir="C:\Program Files\Autodesk\Revit 2025"`
   Revit 2022 à 2024 : .NET Framework 4.8 (dossier `net48`). Revit 2025 et plus : dossier `net8.0-windows`.
3. Installez :
   `.\installation\install.ps1 -Revit 2025 -Dossier src\Bina.Revit.Addin\bin\Release\net8.0-windows`
   (pour 2022 à 2024 : `...\Release\net48`).
4. Fermez Revit s'il était ouvert, puis rouvrez-le. Si Revit demande s'il faut charger le plugin, répondez « Toujours charger ».
5. Ouvrez votre maquette. Onglet **Bina**, bouton **Exporter vers Bina**. Choisissez où écrire le fichier.
6. Dans l'application : Descente de charge > Depuis un plugin > Choisir un fichier. Contrôlez le découpage et la maquette 3D, puis « Créer en bibliothèque ».

Pour désinstaller : supprimez `Bina.addin` et le dossier `Bina` dans `%AppData%\Autodesk\Revit\Addins\<version>`.

## Échange de paramètres Revit ⇄ Bina

### Revit vers Bina : « Lire la vue pour Bina »

1. Ouvrez un plan, une coupe, une élévation ou une vue 3D. Le plugin lit la **vue active** (rien d'autre : un autre modèle, une nomenclature ou une feuille est refusé avec un message).
2. Onglet **Bina**, bouton **Lire la vue pour Bina**, choisissez où écrire le fichier `…-elements-bina.json`.
3. Dans l'application : **Études > Depuis Revit > Choisir un fichier**. Écran en trois étapes : choisir les caractéristiques (le choix est enregistré et repris la fois suivante), choisir les éléments (recherche, filtres catégorie, niveau, bâtiment), valider puis importer.
4. Réimporter le même fichier ne crée aucun doublon : les ouvrages sont retrouvés par leur UniqueId Revit et mis à jour, avec l'avant et l'après montrés avant validation.

Ce qui est lu : pour chaque élément visible (catégories modèle seulement) : UniqueId, catégorie, famille, type, niveau, bâtiment, tous les paramètres d'instance et de type qui ont une valeur, et les colonnes affichées des nomenclatures du modèle qui comptent cet élément. Longueurs en m, surfaces en m², volumes en m³, angles en degrés, efforts en kN : le plugin convertit. Un champ vide n'est pas écrit. Une unité qu'il ne sait pas convertir est laissée de côté et signalée à la fin.

### Bina vers Revit : « Appliquer les résultats de Bina »

1. Dans l'application, quand des ouvrages importés de Revit ont des résultats de calcul : **Renvoyer les données de calcul à Revit** (barre de l'étude ou écran Depuis Revit). Choisissez les résultats et les ouvrages, validez : un fichier `…-resultats-bina.json` est produit.
2. Dans Revit : onglet **Bina**, bouton **Appliquer les résultats de Bina**, choisissez ce fichier.
3. Le plugin affiche **tout ce qui sera écrit, élément par élément**, et ce qui ne le sera pas (élément introuvable, verrouillé par un autre utilisateur). Rien n'est écrit sans votre clic sur « Écrire dans le modèle ».
4. L'écriture se fait en **une seule transaction** : un Ctrl+Z annule tout. Les paramètres partagés `Bina_…` sont créés au besoin (fichier de paramètres partagés propre au plugin dans `%AppData%\Bina`, le vôtre n'est pas touché) et liés aux catégories des éléments concernés.
5. Les paramètres d'origine de Revit ne sont **jamais** modifiés.

## Premier essai dans Revit : ce qu'il faut essayer

Ce code n'a pas pu être essayé dans Revit (seulement compilé et testé sans Revit). Dans l'ordre :

1. Compiler et installer (voir plus haut). Rouvrir Revit : l'onglet Bina doit montrer trois boutons dans deux panneaux. Envoyer le message de compilation s'il y a une erreur.
2. Ouvrir une maquette avec quelques poteaux, poutres, planchers. Ouvrir un **plan** et cliquer **Lire la vue pour Bina**. Contrôler : le fichier s'écrit, le compte d'éléments est plausible, rien n'est modifié dans Revit.
3. Refaire dans une vue **3D** et dans une **coupe** : seuls les éléments visibles doivent apparaître. Essayer depuis une nomenclature ou une feuille : un message doit refuser.
4. Dans l'application, **Études > Depuis Revit** : charger le fichier, cocher quelques caractéristiques (longueur, largeur, hauteur, matériau, niveau), importer. Vérifier que les valeurs et les unités sont justes (m, m², m³) et que le niveau, le bâtiment et le matériau sont bons.
5. Dans Revit, modifier une dimension d'un poteau, relire la vue, réimporter : l'application doit montrer l'ancienne et la nouvelle valeur, et ne créer aucun doublon.
6. Dans l'application, calculer un poteau ou une poutre importé, puis **Renvoyer les données de calcul à Revit** et produire le fichier.
7. Dans Revit, cliquer **Appliquer les résultats de Bina** : la fenêtre de confirmation doit lister les éléments et les valeurs. Annuler une première fois : rien ne change. Recommencer et confirmer : les paramètres `Bina_…` apparaissent dans les propriétés des éléments (groupe Données) et dans une nomenclature (Champs de nomenclature).
8. Essayer **Ctrl+Z** : tout doit disparaître en un coup.
9. Si la maquette est en travail partagé : un élément pris par un collègue doit apparaître dans « ne sera pas écrit ». Supprimer un élément dans Revit puis appliquer un ancien fichier : il doit être listé comme introuvable.
10. Vérifier qu'aucun paramètre d'origine de Revit (Repère, Commentaires, dimensions…) n'a changé.

## Tests (sans Revit)

`dotnet test tests/Bina.Revit.Core.Tests`

Ils vérifient l'écriture et la lecture des fichiers (point décimal, champs absents, noms uniques, lecteur JSON, contrôle, noms de paramètres réservés, plan d'écriture avec éléments introuvables ou verrouillés, texte de confirmation) et que les fichiers `exemple/exemple-revit.json` et `exemple/exemple-elements.json` sont identiques à ce que le plugin écrit. Les fichiers d'exemple sont aussi contrôlés par les tests de l'application (`node tests/descente.test.js`, `node tests/revit-echange.test.js`, `node tests/revit-echange.e2e.js`).

Ce qui n'est pas testé sans Revit : la lecture réelle des éléments, des paramètres et des nomenclatures, la conversion d'unités par l'API, la création des paramètres partagés, la transaction et le Ctrl+Z, le travail partagé, la fenêtre de confirmation. Le code a été compilé contre l'API de Revit 2023 et 2025.

## Limites connues du format version 1

- Pas de rotation pour dalles, semelles et poteaux : la section est celle de l'emprise englobante.
- Pas de contour libre pour les dalles (rectangles seulement).
- Pas de décalage vertical : un élément est posé sur la cote du niveau le plus proche.
- Pas de semelle filante ni de radier.
- Pas d'escalier exporté automatiquement (type possible via `Bina_Type`).

## Dossiers

- `src/Bina.Revit.Core` : écriture et lecture des fichiers, lecteur JSON, noms, contrôle, plan d'écriture des résultats. Aucune dépendance Revit.
- `src/Bina.Revit.Addin` : boutons du ruban, lecture du modèle et de la vue Revit, paramètres partagés, fenêtre de confirmation.
- `tests/Bina.Revit.Core.Tests` : tests.
- `exemple/exemple-revit.json`, `exemple/exemple-elements.json`, `exemple/exemple-resultats.json` : fichiers d'exemple conformes.
- `installation` : manifeste et script d'installation.
