# Échange de paramètres Revit ⇄ Bina (formats versionnés 1.0)

Deux fichiers JSON, distincts de la descente de charge (`docs/plugin-echange.md`, qui reste inchangée) :

- **`bina-revit-elements`** : de Revit vers Bina. Les éléments de la vue Revit ouverte (plan, coupe, élévation ou 3D) et toutes leurs caractéristiques. Lecture seule.
- **`bina-revit-resultats`** : de Bina vers Revit. Les résultats de calcul, à écrire dans des paramètres partagés réservés (préfixe `Bina_`).

Le contrôle est fait par le même code côté application (module `RevitEchange`, tests `tests/revit-echange.test.js`) et côté plugin (projet `Bina.Revit.Core`, tests `dotnet test`).

## Règles communes

- UTF-8, extension `.json`, 60 Mo au plus. Nombres avec point décimal.
- Unités fixes, converties par le plugin : `m`, `m2`, `m3`, `deg`, `kN`, `kN/m`, `kN/m2`, `kN.m`, `kg/m3`, `MPa`. Une unité que le plugin ne sait pas convertir n'est pas écrite : la caractéristique est laissée de côté et signalée.
- Un champ vide n'existe pas dans le fichier. Rien n'est inventé, aucune valeur par défaut.
- Chaque élément est identifié par son `UniqueId` Revit (`uid`).
- Version `majeure.mineure`. Même majeure, mineure plus récente : lu avec un avertissement. Majeure différente : refus avec un message clair.

## Fichier d'éléments (Revit vers Bina)

```json
{
  "format": "bina-revit-elements", "version": "1.0",
  "source": { "outil": "Revit", "version_outil": "2025", "version_plugin": "0.2.0" },
  "date_export": "2026-12-01T10:00:00Z",
  "projet": { "nom": "Exemple Revit" },
  "vue": { "nom": "RDC", "type": "plan" },
  "elements": [
    { "uid": "…UniqueId…", "id_revit": 1001, "nom": "P1", "categorie": "Poteaux porteurs",
      "famille": "Poteau béton rectangulaire", "type": "30 x 30", "niveau": "RDC", "batiment": "Bâtiment A",
      "parametres": [
        { "nom": "b", "groupe": "Cotes", "portee": "type", "genre": "longueur", "valeur": 0.3, "unite": "m" },
        { "nom": "Repère", "groupe": "Liste des poteaux", "portee": "nomenclature", "genre": "texte", "valeur": "P1" }
      ] }
  ]
}
```

| Champ | Obligatoire | Description |
|---|---|---|
| `projet.nom` | oui | Nom du projet (Informations du projet, sinon titre du document). |
| `vue` | non | Nom et type (`plan`, `coupe`, `elevation`, `3d`) de la vue lue. |
| `elements[].uid` | oui | `UniqueId` Revit, unique dans le fichier. |
| `elements[].categorie` | oui | Catégorie Revit (nom affiché). |
| `id_revit`, `nom`, `famille`, `type`, `niveau`, `batiment` | non | Seulement s'ils sont connus. Bâtiment : paramètre texte `Bina_Batiment` de l'élément, sinon nom du bâtiment des Informations du projet. |
| `parametres[].nom` | oui | Nom du paramètre ou intitulé de colonne de la nomenclature. |
| `parametres[].groupe` | non | Groupe de paramètres Revit ; pour une nomenclature, le nom de la nomenclature. |
| `parametres[].portee` | oui | `instance`, `type` ou `nomenclature`. Un même nom peut exister en instance et en type. |
| `parametres[].genre` | oui | `longueur`, `surface`, `volume`, `angle`, `force`, `nombre`, `entier`, `texte`, `oui_non`. |
| `parametres[].valeur` | oui | Nombre, texte ou booléen selon le genre. Jamais vide. |
| `parametres[].unite` | non | Voir plus haut. |

Nomenclatures : pour chaque nomenclature du modèle qui compte un élément de la vue, le plugin relit les paramètres de cet élément pour les colonnes affichées. Les colonnes calculées et les totaux ne sont pas lus.

Une même caractéristique est identifiée par `portée | groupe | nom`. Cette clé sert au profil d'import enregistré dans l'application.

Limites : 20 000 éléments, 600 caractéristiques par élément, textes de 500 signes.

### Ce que fait l'application du fichier

0. Où : onglet Missions, mission de dimensionnement, bouton **Importer depuis {hôte}** (voir `docs/pont-hote.md`). Avec le pont, l'application demande elle-même la liste des vues puis les éléments ; sans pont, elle lit ce fichier.
1. Parcours en quatre étapes, une par écran, chacune avec « Valider » : choisir les vues ; puis : choisir les paramètres présents dans les ouvrages de ces vues (liste cochable, recherche, groupes ; le choix est **enregistré** comme profil d'import par hôte et repris à l'importation suivante) ; choisir les ouvrages (recherche, filtres catégorie, niveau, bâtiment, tout cocher ou décocher) ; valider puis importer.
2. Rien n'est écrit avant « J'accepte ». La fenêtre de validation montre les nouveaux ouvrages, les mises à jour avec **avant et après**, les inchangés.
3. Chaque élément devient un ouvrage de l'étude et un ouvrage de la mission (badge de l'hôte), rattaché à son bâtiment, son niveau et au type d'ouvrage déduit de la catégorie (poteau, poutre, dalle, semelle, pieu, voile). Les caractéristiques choisies et l'`UniqueId` sont conservés avec l'ouvrage.
3b. **Nom du projet** : celui lu dans l'hôte et celui de la mission sont comparés (casse, accents, espaces, tirets ignorés). Identiques : rien à demander. Différents ou vides : l'application demande « Quel est le vrai nom du projet ? » (le nom de la mission par défaut, celui de l'hôte, ou un autre nom). Le choix donne son nom à la mission ET aux ouvrages importés, qui sont aussi liés à la mission : le filtre « Projet » de l'écran Ouvrages du projet les affiche. La paire de noms est mémorisée (alias) : la question ne revient pas. Des ouvrages déjà importés sous un autre nom se rattachent par le bouton « Rattacher les ouvrages importés à ce projet » (liste de la mission, ou note de l'écran Ouvrages du projet).
4. **Réimportation** : un ouvrage dont l'`UniqueId` existe déjà (importé ici, ou venu de la descente de charge) est mis à jour, jamais dupliqué. Les données de calcul d'un ouvrage déjà calculé ne sont pas touchées.
5. À la création de la fiche de calcul, largeur, hauteur, longueur ou épaisseur lues dans Revit (si choisies) remplacent les valeurs par défaut.
6. Aucune donnée de ce flux n'est envoyée à l'IA.

Pont direct : voir `docs/pont-hote.md`. Le champ facultatif racine `avertissements` (liste de textes) transporte les notes du plugin (unités non converties, éléments ignorés) ; l'application les montre.

## Fichier de résultats (Bina vers Revit)

```json
{
  "format": "bina-revit-resultats", "version": "1.0",
  "source": { "outil": "Bina", "version_app": "" },
  "date_export": "2026-12-01T10:00:00Z",
  "projet": { "nom": "Exemple Revit" },
  "lignes": [
    { "uid": "…UniqueId…", "ouvrage": "P1", "parametre": "Bina_As_requise_cm2", "valeur": 11.07, "unite": "cm2" }
  ]
}
```

| Champ | Obligatoire | Description |
|---|---|---|
| `lignes[].uid` | oui | `UniqueId` Revit de l'élément. |
| `lignes[].parametre` | oui | Nom réservé : `Bina_` puis lettres, chiffres et `_` (64 signes au plus). Tout autre nom est refusé. |
| `lignes[].valeur` | oui | Nombre ou texte (255 signes au plus). Un même paramètre doit avoir le même genre sur tous les éléments. |
| `lignes[].unite` | non | Pour information (le paramètre Revit est un nombre sans unité). |
| `lignes[].ouvrage` | non | Nom de l'ouvrage dans Bina, pour la lisibilité. |

Un couple (`uid`, `parametre`) n'apparaît qu'une fois.

Résultats proposés par l'application (seulement s'ils sont calculés) : poutre (armatures inférieures et supérieures maximales), poteau (armatures nécessaires et retenues, élancement), dalle (armatures en travée sens x et y, sur appui), semelle (largeur, longueur, hauteur, armatures sens x et y). Le choix des résultats est enregistré.

### Ce que fait le plugin (bouton « Appliquer un fichier de résultats », ou message `resultats.appliquer` du pont)

1. Lit et contrôle le fichier. Refuse tout nom qui ne commence pas par `Bina_`.
2. Cherche chaque élément par son `UniqueId`. Introuvable ou verrouillé par un autre utilisateur (travail partagé) : listé, jamais ignoré en silence.
3. Montre une fenêtre avec tout ce qui sera écrit, élément par élément, et ce qui ne le sera pas. **Confirmation obligatoire.**
4. En **une seule transaction annulable** (Ctrl+Z) : crée si besoin les paramètres partagés `Bina_…` (fichier de paramètres partagés propre au plugin, `%AppData%\Bina` ; celui de l'utilisateur n'est jamais modifié), les lie aux catégories des éléments concernés, puis écrit les valeurs.
5. Ne modifie jamais un paramètre d'origine de Revit : seul un paramètre partagé dont le nom commence par `Bina_` peut être écrit.
6. Rapport final : valeurs écrites, éléments ou paramètres non écrits et pourquoi.


## Rapprochement avec les propriétés de dimensionnement

À l'étape « Paramètres » de l'import, un bloc par type d'ouvrage reconnu (poteau, poutre, dalle, voile, semelle, pieu) propose de rapprocher les paramètres lus des propriétés de dimensionnement du type : par nom usuel (sans accent ni casse), par unité (conversion en cm, mm, kPa, kN/m3…) et par portée (instance avant type avant nomenclature). Chaque propriété est en « Automatique » (proposition), « Aucune » ou liée à un paramètre choisi. Le choix est enregistré avec le projet et réutilisé.

Règles : rien n'est inventé (un paramètre sans unité, hors limites ou non reconnu laisse la propriété « à renseigner ») ; une valeur saisie par l'utilisateur n'est jamais remplacée ; les paramètres rapprochés sont gardés avec l'ouvrage même s'ils ne sont pas cochés. Les appuis ne sont repris que si Revit fournit une condition d'appui nommée (appui bas, appui haut) ; sinon ils restent à renseigner.
