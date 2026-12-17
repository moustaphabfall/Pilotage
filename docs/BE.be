# .be — L'espace bureau d'études

> Fichier de référence de l'espace BE, au format Markdown.
> Il est lu à chaque fois qu'on travaille sur l'espace BE (développement, IA, maquettes).
> Toute décision sur l'espace BE se reporte ici d'abord.
> Mis à jour le 17/12/2026.

---

## 1. Le principe

Le bureau d'études part d'un **métier** et de ses **textes** (le .réglementation),
pour mener **trois types de missions** :

| Mission | On y fait | Sortie |
|---|---|---|
| **Conception** | des **calculs** (.calcul) | le dossier de conception (.conception) |
| **Suivi** | des **visites** (.visite) : suivi de la conception ou de l'exécution | les rapports de suivi |
| **Formation** | des **sessions de formation** (.formation) | supports et évaluations (cours, quiz, attestations) |

Parcours : **Métier → .réglementation → .mission → input → travail → sortie**

La **finance** (.finance) concerne la société, pas la mission : elle sera traitée plus tard.

Même logique que le reste de Been11 :
- **entrée** (comme le .pro) → **action** (l'utilisateur à la main, ou l'IA) → **sortie** (comme le .exe).

Lecture : chaque fichier de l'espace BE (input, .mission, .réglementation, .conception…) est un zip qui range et s'exporte,
avec **un Markdown par dossier** (`00-dossier.md`) et un `00-index.md` à la racine, comme le .pro.
Le moteur, en **mode manuel** comme en **mode assisté** (avec IA), lit le Markdown du dossier qui correspond à la demande.

---

## 0. Le .workspace et le .activité

Le **.workspace** (espace dédié à un type d'acteur : entreprise générale, bureau d'études, etc.).

Sa branche est le **.activité**, qui est l'un des deux :

| Dans le zip | L'utilisateur voit | Contenu |
|---|---|---|
| **.construction** | EG (entreprise générale) | des **projets de construction** (.pro) : un seul si le projet est grand, plusieurs s'ils sont petits |
| **.ingénierie** | BE (bureau d'études) | des **missions d'ingénierie** (conception, suivi, formation), avec les métiers et leur réglementation |

**Règle d'interface : l'écran traduit les zip.** Ce que l'utilisateur voit et clique correspond exactement aux fichiers : dans le workspace, l'interface du .workspace ; dans l'activité, l'interface du .activité (.construction ou .ingénierie) ; dans un projet, celle du .pro ; dans une mission, celle de la mission.

```
Test-BE.workspace          (espace dédié à un type d'acteur : entreprise générale, bureau d'études…)
├─ 00-index.json
├─ 00-index.md             la synthèse du workspace
└─ .activité               une branche du .workspace, deux possibles :
   │
   ├─ .construction        affiché « EG » (entreprise générale)
   │  ├─ 00-dossier.md
   │  ├─ Mosquee-KEBE.pro  des projets de construction :
   │  └─ Bureaux-R5.pro    un seul si le projet est grand, plusieurs s'ils sont petits
   │
   └─ .ingénierie          affiché « BE » (bureau d'études)
      ├─ 00-dossier.md
      ├─ metiers/          métiers et leur .réglementation
      └─ missions/         des missions d'ingénierie : conception, suivi, formation
```

**Choix à l'inscription** : l'utilisateur choisit son profil, entreprise générale, bureau d'études, ou les deux. S'il a les deux, il a les deux activités (.construction et .ingénierie).

L'espace BE décrit dans ce fichier est le contenu du **.ingénierie**.

## 1 bis. L'arborescence de l'espace BE

Le .be a son Markdown de synthèse (`00-index.md`), puis les métiers, puis les missions.
Un dossier par métier ; dans chaque métier, sa réglementation (un .réglementation, zip lui aussi) ;
dans la réglementation, un dossier par type de réglementation du métier ; dedans, chaque réglementation en Markdown.
Les missions, c'est là que l'utilisateur travaille et produit : il y met ses propres données (données de calcul, de visite, évaluations et notes de formation).

```
espace.be   (un zip : il range et s'exporte)
├─ 00-index.json
├─ 00-index.md                       la synthèse de l'espace BE (lue en premier)
├─ metiers/
│  ├─ 00-dossier.md                  la liste des métiers
│  ├─ ingenieur-structure/           un dossier par métier
│  │  ├─ 00-dossier.md
│  │  └─ ingenieur-structure.reglementation   (un zip aussi)
│  │     ├─ 00-index.md
│  │     ├─ eurocodes/               un dossier par type de réglementation
│  │     │  ├─ 00-dossier.md
│  │     │  ├─ nf-en-1990.md         chaque réglementation en Markdown
│  │     │  └─ nf-en-1992-1-1.md …
│  │     ├─ normes-application/      NF P94-261, NF P94-262, NF P94-500…
│  │     ├─ dtu/                     NF DTU 13.1, 13.2, 13.3, 21…
│  │     ├─ cctg-fascicules/         Fascicules 65, 68…
│  │     └─ anciens-reglements/      BAEL 91, CCBA 68
│  └─ ingenieur-infrastructure/
│     └─ ingenieur-infrastructure.reglementation
│        ├─ eurocodes-ponts/         NF EN 1991-2, 1992-2…
│        ├─ cctg-fascicules/         2, 25, 27, 65, 70, 71…
│        ├─ guides-techniques/       SETRA-LCPC, GTR, ICTAAL, ITSEOA…
│        └─ normes/                  NF P98-086, NF EN 1610…
└─ missions/                         là où l'utilisateur travaille et produit
   ├─ conception/
   │  ├─ input/                      conception archi + réglementation
   │  ├─ donnees-calcul/             ce que l'utilisateur saisit pour calculer
   │  └─ sortie/                     le .conception
   ├─ suivi/
   │  ├─ input/                      dossier de conception technique + réglementation
   │  ├─ donnees-visite/             ce que l'utilisateur relève en visite
   │  └─ sortie/                     les rapports de suivi
   └─ formation/
      ├─ input/                      supports (cours, enregistrements audio et vidéo) + réglementation
      ├─ donnees-formation/
      │  ├─ evaluations/             les évaluations qu'il donne (différentes des cours)
      │  └─ notes/                   les notes des participants
      └─ sortie/                     supports et évaluations, attestations
Chaque dossier a son 00-dossier.md.
```

## 2. Le dossier .mission

Il regroupe les trois types de missions.

```
.mission/
├─ conception/   les calculs (.calcul)
├─ suivi/        les visites (.visite)
└─ formation/    les sessions de formation (.formation)
```

---

## 3. Le dossier input (données d'entrée)

On les appelle simplement les **données d'entrée**.
Le contenu du dossier input **dépend de la mission**, et il contient **toujours la réglementation** du métier choisi.

| Mission | Données d'entrée | + toujours |
|---|---|---|
| **Conception** | une conception de type architectural (architecture, urbanisme… : plans, maquette IFC, notice) | .réglementation |
| **Suivi** | le dossier de conception technique | .réglementation |
| **Formation** | les supports de cours, d'enseignement, de formation | .réglementation |

```
input/                             (mission conception)
├─ 00-index.json
├─ conception-archi.conception     plans, IFC, notice
└─ metier.reglementation           les textes du métier choisi

input/                             (mission suivi)
├─ 00-index.json
├─ conception-technique.conception le dossier de conception technique
└─ metier.reglementation

input/                             (mission formation)
├─ 00-index.json
├─ supports/                       supports de cours et de formation
└─ metier.reglementation
```

Tout dépôt est lu à 100 % et rangé en .md + .json, avec le même moteur que le .pro
(marqueur de lecture, relecture si le fichier change, version + nota d'évolution).

---

## 4. Le déroulement (étapes)

Légende : **utilisateur** = l'ingénieur le fait ; **outil** = l'outil le fait en interne.

| N° | Étape | Qui | État | Avancement | Reste estimé |
|---|---|---|---|---|---|
| 0 | Je choisis mon métier (ex. ingénieur structure) | utilisateur | À compléter | 40 % | ≈ 1 j |
| 1 | Je crée la mission (dossier .mission : conception, suivi ou formation) | utilisateur | À compléter | 60 % | ≈ 1 j |
| 2 | Je dépose les données d'entrée (dossier input, selon la mission) | utilisateur | À compléter | 70 % | ≈ 1 j |
| 3 | Le .réglementation du métier est chargé | outil | À créer | 0 % | ≈ 4 j |

**Mission conception · .calcul → .conception**

| N° | Étape | Qui | État | Avancement | Reste estimé |
|---|---|---|---|---|---|
| 4 | Je fais les calculs (modules de dimensionnement) | utilisateur | À compléter | 60 % | ≈ 5 j |
| 5 | Contrôle de conformité contre les textes du métier | outil | À créer | 0 % | ≈ 4 j |
| 6 | Le .conception est assemblé | outil | À créer | 0 % | ≈ 5 j |

**Mission suivi · .visite → rapports de suivi**

| N° | Étape | Qui | État | Avancement | Reste estimé |
|---|---|---|---|---|---|
| 7 | Je fais la visite (suivi de la conception ou de l'exécution) | utilisateur | À compléter | 40 % | ≈ 3 j |
| 8 | Le rapport de suivi est produit (écarts, réserves, avis, photos) | outil | À créer | 0 % | ≈ 3 j |

**Mission formation · .formation → supports et évaluations**

| N° | Étape | Qui | État | Avancement | Reste estimé |
|---|---|---|---|---|---|
| 10 | Je prépare la session de formation (public, objectifs, textes à couvrir) | utilisateur | À créer | 0 % | ≈ 3 j |
| 11 | Les supports sont produits, chaque point relié à son texte | outil | À créer | 0 % | ≈ 4 j |
| 12 | Évaluation et attestation | utilisateur | À compléter | 30 % | ≈ 3 j |

**Pour les trois missions**

| N° | Étape | Qui | État | Avancement | Reste estimé |
|---|---|---|---|---|---|
| 9 | Je valide et j'exporte (PDF, Word ; diffusion au client) | utilisateur | À compléter | 50 % | ≈ 2 j |

---

## 5. Les fichiers de l'espace BE

| Fichier | Rôle | Équivalent en entreprise générale |
|---|---|---|
| **.be** | ce fichier : la référence de l'espace BE | — |
| **input** | les données d'entrée, selon la mission + toujours la .réglementation | .pro (l'entrée) |
| **.mission** | les missions : conception (calculs), suivi (visites), formation (sessions) | — |
| **.conception archi** | la conception reçue : architecturale, urbanistique… | — |
| **.réglementation** | les textes du métier | — |
| **.calcul** | mission conception : les notes de calcul | — |
| **.conception** | le dossier de conception technique (sortie de la conception, entrée du suivi) | .exe (la sortie) |
| **.visite** | mission suivi : visites et rapports de suivi | .suivi |
| **.formation** | mission formation : sessions, supports, évaluations | — |
| **.action** | ce que fait l'ingénieur, à la main ou avec l'IA | .action |
| **.finance** | la finance de la société (plus tard) | budget |

---

## 6. Le .réglementation

### Principes
- **Par métier** : chaque métier a sa liste de textes. On commence par **infrastructure** et **structure**.
- **Utilisé partout** : le .visite, le .calcul, le .formation et les notes citent les textes du .réglementation.
- **Rien de deviné** : chaque ligne dit sa source et la date de sa vérification. Ce qui n'est pas vérifié est marqué « à vérifier ».

### Contenu
```
BE.reglementation   (un zip : renommé .zip, il s'ouvre)
├─ 00-index.json            tous les textes, par métier, avec statut et date de vérification
├─ FORMAT.md
├─ 01-infrastructure/
│  ├─ ponts-ouvrages-art/   une fiche .md + .json par texte
│  ├─ routes-chaussees/
│  ├─ reseaux/
│  └─ divers/
├─ 02-structure/
│  ├─ fondations/
│  └─ structure/
└─ 03-veille/               évolutions (Eurocodes 2e génération, révisions)
```

### Infrastructure : les infrastructures publiques
Au sens des infrastructures de la société : ponts et ouvrages d'art, routes, réseaux, divers.

**Ponts et ouvrages d'art**

| Texte | Objet | Sert à | Statut |
|---|---|---|---|
| NF EN 1990 + annexe A2 | bases de calcul ; combinaisons pour les ponts | calcul | à vérifier |
| NF EN 1991-2 | charges de trafic sur les ponts | calcul | à vérifier |
| NF EN 1991-1-4 / 1-5 / 1-6 / 1-7 | vent, thermique, exécution, accidentel | calcul | à vérifier |
| NF EN 1992-2 | ponts en béton | calcul | à vérifier |
| NF EN 1993-2 · NF EN 1994-2 | ponts métalliques · mixtes | calcul | à vérifier |
| NF EN 1998-2 + arrêté « ponts à risque normal » | ponts en zone sismique | calcul | à vérifier |
| NF EN 1337 | appareils d'appui | calcul, exécution | à vérifier |
| CCTG Fascicule 65 | exécution des ouvrages de génie civil en béton | exécution | révision en cours (enquête publique 2026) |
| CCTG Fascicules 66 · 68 | ouvrages en acier · travaux géotechniques | exécution | à vérifier |
| NF EN 13670 · NF EN 206/CN | exécution béton · le béton | exécution | à vérifier |
| ITSEOA · IQOA (Cerema) | surveillance, entretien, cotation des ouvrages d'art | visite | en vigueur (fascicule 5 : 2023) |

**Routes et chaussées**

| Texte | Objet | Sert à | Statut |
|---|---|---|---|
| NF P98-086 | dimensionnement des chaussées | calcul | à vérifier |
| Guide SETRA-LCPC (1994) + catalogue (1998) | conception et dimensionnement des chaussées | calcul | à vérifier |
| GTR · NF P11-300 | remblais, couches de forme, classification des sols | calcul, exécution | à vérifier |
| CCTG Fascicule 2 | terrassements généraux | exécution | à vérifier |
| CCTG Fascicules 25 et 27 | corps de chaussées · enrobés | exécution | à vérifier |
| ICTAAL · ARP | géométrie des autoroutes et routes principales | conception | à vérifier |
| IISR | signalisation routière | conception, exécution | à vérifier |

**Réseaux**

| Texte | Objet | Sert à | Statut |
|---|---|---|---|
| CCTG Fascicule 70 | ouvrages d'assainissement | calcul, exécution | à vérifier |
| CCTG Fascicule 71 | adduction et distribution d'eau | exécution | à vérifier |
| NF EN 1610 · NF EN 805 | pose assainissement · réseaux d'eau potable | exécution | à vérifier |
| NF P98-331 | tranchées | exécution | à vérifier |
| DT-DICT · NF S70-003 | travaux à proximité des réseaux | visite, exécution | à vérifier |

**Divers** : voies ferrées, ports, aéroports, énergie, télécoms… — à compléter selon les priorités.

### Structure : fondations

| Texte | Objet | Sert à | Statut |
|---|---|---|---|
| NF EN 1997-1 / -2 | calcul géotechnique (Eurocode 7) | calcul | à vérifier |
| NF P94-261 | fondations superficielles | calcul | à vérifier |
| NF P94-262 | fondations profondes | calcul | révision en cours |
| NF P94-500 | missions géotechniques G1 à G5 | visite, calcul | à vérifier |
| NF DTU 13.1 · 13.2 · 13.3 | fondations superficielles · profondes · dallages | exécution | à vérifier |
| CCTG Fascicule 68 | travaux géotechniques | exécution | à vérifier |

### Structure : la structure en tant que telle

| Texte | Objet | Sert à | Statut |
|---|---|---|---|
| NF EN 1990 · NF EN 1991 | bases de calcul · actions | calcul | à vérifier |
| NF EN 1992-1-1 / 1-2 + AN | béton armé et précontraint · au feu | calcul | à vérifier |
| NF EN 1993 · 1994 · 1995 · 1996 | acier · mixte · bois · maçonnerie | calcul | à vérifier |
| NF EN 1998-1 + arrêté bâtiments | bâtiments en zone sismique | calcul | à vérifier |
| NF EN 13670 + NF DTU 21 | exécution des ouvrages en béton | exécution | à vérifier |
| NF EN 206/CN | le béton | exécution | à vérifier |
| NF EN 1090-2 | exécution des structures en acier | exécution | à vérifier |
| BAEL 91 · CCBA 68 | anciens règlements : ouvrages existants, certains pays | calcul (existant) | remplacé en France |

> À surveiller : 2e génération des Eurocodes. Le CEN met les dernières normes à disposition en 2026 ;
> la 1re génération sera retirée au plus tard en 2028. Chaque ligne devra dire quelle génération s'applique.

---

## 7. Le dossier de conception (.conception)

```
Mission-XXX.conception   (un zip : renommé .zip, il s'ouvre)
├─ 00-index.json            tout le dossier, chaque pièce reliée à ses sources
├─ FORMAT.md
├─ 01-note-hypotheses/      règlements appliqués, matériaux, charges, sol, classes d'exposition
├─ 02-descente-de-charges/
├─ 03-notes-de-calcul/      une note par élément (poutres, poteaux, fondations…)
├─ 04-plans/                coffrage, ferraillage
├─ 05-conformite/           chaque élément : texte appliqué, vérification, résultat
├─ 06-points-a-confirmer/   ce qui reste à vérifier, avec la page source
└─ 07-exports/              le dossier exporté (PDF, Word)
```

Chaque pièce cite ses sources : les données d'entrée, la visite, les calculs, et les textes du .réglementation.

---

## 8. Exemple : ingénieur structure

- **Réglementation** : Eurocodes 0, 1, 2, 7, 8 ; normes françaises des fondations ; DTU 13 et 21.
- **Conception** : descente de charges, poutres, poteaux, dalles, semelles ou pieux → note d'hypothèses, notes de calcul, plans de coffrage et de ferraillage, conformité.
- **Suivi** : contrôle de l'exécution par rapport au dossier de conception technique, désordres, photos.
- **Formation** : former une équipe à l'Eurocode 2 ou aux DTU 13 : supports, quiz, attestation.

---

## 9. Questions ouvertes

- Les autres métiers après l'ingénieur structure (VRD, géotechnicien, ingénieur ouvrages d'art…) ?
- Réglementation : France seulement pour commencer, ou aussi le Sénégal ?
- Infrastructure « divers » : quels domaines en priorité ?
- On garde les anciens règlements (BAEL, CCBA 68) pour les ouvrages existants ?
- Un .conception par mission, ou un par ouvrage de la mission ?
- Le nom .conception sert pour la conception archi reçue et pour le dossier de conception technique : on garde ce même nom partout ?

---

## Journal

- 17/12/2026 — activité choisie à l'inscription, dans le profil : EG, BE, ou les deux.
- 17/12/2026 — .workspace (espace dédié à un type d'acteur) → .activité : .construction (vu EG, projets) ou .ingénierie (vu BE, missions) ; l'écran traduit les zip.
- 17/12/2026 — formation : l'utilisateur donne des évaluations et des notes ; ses enregistrements audio et vidéo deviennent des supports.
- 17/12/2026 — arborescence : .be (synthèse) → métiers → .réglementation par métier → types de réglementation → réglementations en Markdown ; missions avec input, données utilisateur, sortie.
- 17/12/2026 — lecture : un Markdown par dossier, lu en mode manuel ou assisté (comme le .pro, v622).
- 17/12/2026 — création : métier, .mission (conception, suivi, formation), input selon la mission, .réglementation (infrastructure, structure).
