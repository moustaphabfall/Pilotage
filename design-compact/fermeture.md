# Fermeture au clic extérieur : audit de l'application Bina

Base : v576. Gestionnaire commun : `Ferme` (bloc `<script id="fermetureJs">` à la fin de `index.html`). Test : `tests/fermeture-clic.e2e.js`.

## Le gestionnaire commun

Une règle = une ligne : état ouvert (sélecteur), déclencheur, action de fermeture, règle mère (imbrication), groupe exclusif, rôle.

- Ferme au pointerdown extérieur (souris) ou au toucher bref extérieur (tactile, iPhone compris : un glissement de plus de 12 px est un défilement, il ne ferme rien).
- Ferme à Échap (l'élément le plus haut, une seule couche par appui, focus rendu au déclencheur).
- Ferme à Tab quand le focus sort de l'élément (menus, listes), sans voler le focus.
- Ferme au changement de page et à l'ouverture d'un autre élément du même groupe exclusif.
- Imbrication : un clic dans un élément enfant (règle `parent`) ne ferme pas le parent. Échap ferme l'enfant d'abord.
- Ne touche jamais : une fenêtre modale (elle se ferme par son propre bouton), un clic dans l'élément ou son déclencheur, un glisser commencé dans l'élément, une saisie en cours (Échap pendant une composition IME ignoré). Aucun minuteur : rien ne se ferme tout seul.
- Accessibilité : `aria-expanded` sur le déclencheur (vrai seulement pour le déclencheur réellement utilisé), `aria-haspopup`, rôle et nom sur la surface, focus visible (contour 2,5 px) sur les déclencheurs et les lignes de la liste de missions.

Pourquoi les anciens gestionnaires échouaient sur iPhone : ils écoutaient `click` ou `mousedown` sur le document. Safari iOS n'envoie pas ces événements quand on touche une zone sans bouton ni lien. `pointerdown` en phase de capture est toujours envoyé.

## Tableau

Colonnes « avant » : clic extérieur / Échap / Tab / tactile. OK = se ferme, non = reste ouvert, ? = clic seul (fiable souris, non fiable sur iPhone). Après : tout OK pour les lignes A et B.

### A. Branchés sur le gestionnaire (17)

| # | Élément | S'ouvre par | Avant | Après |
|---|---|---|---|---|
| 1 | Choix de la mission (ruban, liste `details`) | clic sur « Mission » | non / non / non / non (le défaut signalé). La liste restait ouverte, et même mémorisée ouverte après un choix | OK partout. Se referme aussi après le choix d'une mission |
| 2 | Menu latéral (téléphone et tablette) | bouton ☰ | OK (pointerdown) / OK / non / OK | OK partout |
| 3 | Menu de dessin du plan (`#pbFly`) | bouton Dessin | ? / non / non / ? | OK partout |
| 4 | Menu Données (`#dataMenu`) | bouton Données | ? / non / non / ? | OK partout |
| 5 | Menu de l'icône du projet (`.pt-m`) | icône ronde en haut | ? / non / non / ? ; après fermeture extérieure il fallait cliquer deux fois | OK partout, un seul clic |
| 6 | Résultats de la recherche globale (`#gsRes`) | saisie dans la recherche | ? / vide la saisie seulement / non / ? | OK partout |
| 7 | Liste des métiers de la vue (`.tv-tb-dd`) | clic dans la zone métiers | ? / non / non / ? | OK partout |
| 8 | Fenêtre du profil (`#pgProf`) | pastille ronde ou ligne du menu | ? / OK / non / ? | OK partout |
| 9 | Filtres de colonne de l'administration (`#pgPop` : utilisateur, lots, types) | clic sur l'en-tête de colonne | mousedown seul (non sur iPhone) / non / non / non | OK partout |
| 10 | Fenêtre Données du projet (`#dtWin`) | bouton Données du panneau projet | OK / non / non / OK | OK partout |
| 11 | Choix du niveau (`#lvNivMenu`) | bouton du niveau dans la vue de niveau | ? / non / non / ? | OK partout |
| 12 | Filtre des statuts des demandes (`#stMselPop`) | bouton loupe | ? / non / non / ? | OK partout |
| 13 | Menu d'état de la bande (`#pjBm`) | pastille d'état | OK / non / non / OK | OK partout |
| 14 | Menus et filtres du ruban (`#pjPop`, une vingtaine : Propriétés, Vue, Niveau, Bâtiment, Lot, Corps d'état, État, Métier, Chronologie, Spécifier, Insérer, etc.) | boutons du ruban, en-têtes de colonnes | OK / OK / non / OK | OK partout (ajout du Tab) |
| 15 | Menu des pièces (`.cpjMenu`) | bouton de choix de pièce | ? / OK / non / ? | OK partout |
| 16 | Menu d'un ouvrage sur le plan (`#pinMenu`) | clic sur une épingle | ? / OK / non / ? | OK partout |
| 17 | Liste de suggestions (`.lotpop`) | saisie dans un champ lot | OK / OK / non / OK | OK partout (Tab ferme la liste) |

### B. Déjà corrects, gardés tels quels (6)

Ils ferment au pointerdown extérieur et à Échap (écouteur propre). Rien changé, car leur logique est complète. Le Tab n'est pas traité (la liste reste jusqu'au prochain clic).

| # | Élément | S'ouvre par |
|---|---|---|
| 18 | Menu de graduation / échelle des charges (`#pcgPop`) | bouton du schéma de charges |
| 19 | Bulle du diagramme (`#dgfPop`) | clic sur le diagramme |
| 20 | Type d'appui d'une poutre (`#pcApPop`, feuille sur téléphone) | pastille d'appui du schéma |
| 21 | Type d'appui / charge d'une dalle (`#dlApPop`) | pastille d'appui ou « Ajouter une charge » |
| 22 | Palette de commandes du plan (`#cmdPal`) | frappe au clavier sur le plan ou bouton ⌕ |
| 23 | Barre latérale du bureau (se replie au clic dans la page) | bouton ☰ |

### C. Fenêtres modales ou volontaires : jamais fermées au clic extérieur (17)

Décision : elles ont leur propre bouton ✕ ou leur fond. Les fermer au clic extérieur ferait perdre du travail (saisie, assistants, calculs). Le gestionnaire les reconnaît et ne les touche pas.

| # | Élément | Fermeture |
|---|---|---|
| 24 | Fenêtre modale générale (`#overlay`, fiches, modules de dimensionnement) | bouton ×, Échap |
| 25 | Boîtes miniPrompt, miniConfirm, miniAlert | boutons |
| 26 | Fenêtre du projet (bouton rond en bas à gauche, `#pfWin`) | bouton rond |
| 27 | Assistant chantier (`#chatBox`) | ✕ |
| 28 | Assistant de la fiche (`#ficheIaBox`) | bouton rond |
| 29 | Fenêtre de niveau (`#nbWin`) | ✕, Échap |
| 30 | Fenêtre de vue de niveau (`#lvWin`, plein écran sur téléphone) | ✕, Échap |
| 31 | Fenêtre flottante du plan (`#fpWin`) | ✕ |
| 32 | Fenêtres d'aide et d'accès (`#otWin`, `#paWin`, `#dwWin`) | ✕, Échap |
| 33 | Palette des ouvrages (`#brushPal`) | fond (`brush-bg`) ou ✕ : ferme déjà au clic sur le fond |
| 34 | Feuilles d'appui sur téléphone (`#pcApBd`, `#dlApBd`) | fond ou ✕ (déjà fermées par #20 et #21) |
| 35 | Lecteur IFC / DWFX (`ifcOv`, `ifcDlg`, dont ses listes de niveaux) | ✕ ; ses listes sont des `select` natifs |
| 36 | Sélecteur d'étape liée (`#pjLk`) | ✕ |
| 37 | Reporting, export, palette (`.tf-card`, `.rp-card`) | ✕ |
| 38 | Feuilles du tableau de bord (`.chxSheet`) | fond et bouton |
| 39 | Feuille d'avancement (`#avSheet`) | fond et bouton |
| 40 | Fenêtre de validation (`.dbOv`, `.dgp-ov`, `.ch-ov`) | boutons « J'accepte / Je modifie / Je décris ma méthode » |

### D. Sections pliables par flèche (famille, une soixantaine d'éléments `details`)

`pl-rib`, `tv-rib`, `pdb-rib`, `pcEls`, `pcElsSub`, `pcDimBox`, `ncJson`, `cnS`, `sitSub`, etc. Ce sont des sections en flux, pas des surcouches : la règle permanente demande qu'elles restent ouvertes ou fermées par leur flèche, avec mémoire. Elles ne se ferment donc pas au clic extérieur, volontairement. (41)

### E. Infobulles non cliquables (3)

`.be-tip`, `#apcxTip`, `#dgfBub` / `#dgpBub` : `pointer-events:none`, affichées au survol ou pendant un geste, retirées au retrait du geste. Rien à fermer au clic. (42, 43, 44)

## Bilan

- 44 éléments ou familles audités.
- 17 branchés sur le gestionnaire : 1 réellement cassé (le choix de mission), 12 peu fiables ou sans effet sur iPhone (écoute de click ou mousedown), 11 sans Échap, 17 sans Tab.
- 6 déjà corrects, gardés.
- 21 volontairement non concernés (fenêtres modales ou volontaires, sections pliables, infobulles).

## Ce qui n'est pas prouvé par le test navigateur

Le test ouvre vraiment : liste de missions du ruban, menus du ruban, menu latéral, menu de l'icône du projet. Pour les autres lignes de A (Données, recherche, dessin du plan, niveau, filtre de colonne, état, fenêtre Données, profil, menu d'ouvrage) l'état ouvert est simulé dans la page (la règle est testée, pas le bouton d'ouverture, qui demande un contexte profond : plan chargé, session). Les lignes de B ne sont pas retestées.
