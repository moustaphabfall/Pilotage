# Parcours de démonstration : un client, sept chantiers (environ 19 minutes)

Pour quelqu'un qui suit sept chantiers, qui fait des démarches administratives, des demandes et des situations. Le fil rouge : **« un seul outil pour tous mes chantiers, de la lecture des plans à la facture »**. Les données sont fictives (jeu « Démo »). Avant de commencer : `AVANT-LA-DEMO.md`.

Légende : ce qu'on dit, ce qu'on montre, résultat attendu, piège.

## 1. Le décor (1 min)
- On dit : « Voici sept chantiers de types différents, tous fictifs. Un en gros œuvre, un en second œuvre, un presque terminé. »
- On montre : la liste des projets « Démo · … » (sept vrais projets dans le sélecteur).
- Résultat attendu : le client reconnaît sa propre situation (plusieurs chantiers, plusieurs étapes).
- Piège : ne pas détailler tout de suite. Rester sur l'idée « tout au même endroit ».

## 2. Passer d'un chantier à l'autre, voir l'avancement de tous (2 min)
Prérequis : le mode « 7 projets » a été chargé (voir `README.md`). Chaque chantier est alors un vrai projet « Démo · … ».
- On montre : le sélecteur « Changer de chantier » (icône du chantier en haut). On passe de la résidence au parking en une touche : chaque projet s'ouvre avec ses propres plans, ouvrages, avancements, devis et situations. La page ouverte est gardée d'un chantier à l'autre quand elle existe.
- Puis : la page « Tous les chantiers » : sept cartes avec l'avancement global, par corps d'état, par niveau et par lot, les réserves, les demandes. On trie par avancement : le chantier presque terminé et celui qui démarre se voient tout de suite.
- Les exports : « Exporter l'état de tous les chantiers » (par corps d'état, par niveau, global) en CSV ou PDF, et « Exporter ce chantier » sur chaque carte.
- Résultat attendu : le client voit que le gros œuvre est fini à l'hôtel et à peine commencé au parking, sans ouvrir un seul dossier.
- Pièges : (a) si les cartes n'affichent pas toutes un avancement, toucher « Actualiser » (puis « Calculer tous les résumés » réservé au super administrateur, qui ne concerne que les projets visibles) ; (b) le chargement des sept projets prend de une à trois minutes : le faire avant la démonstration, jamais devant le client.

## 3. Lecture des plans par l'agent IA (3 min)
- On montre : « Lire le plan avec l'agent IA ». On dépose `pdf/c1-residence-les-tilleuls.pdf` (plusieurs pages). La barre d'avancement montre les lots de pages lus.
- Puis : les pièces apparaissent sur le plan, avec leurs noms, les compartiments coupe-feu, les portes, fenêtres, machines. Tout est marqué « non vérifié ». On accepte une pièce, on en renomme une (« J'accepte », « Je modifie »).
- Résultat attendu : le client comprend que l'agent propose et que lui valide.
- Piège : si l'agent n'est pas connecté, charger « Exemple » et le dire. Un plan sans cote lisible : l'échelle n'est jamais devinée, l'application demande de la calibrer. Les plans du jeu ont des cotes imprimées exprès.

## 4. Pièces, pastilles, descente de charge (2 min)
- On montre : le plan « C1 · RDC · Architecture » avec ses pièces et ses pourcentages. Puis « Descente de charge » > « Depuis un plugin » > fichier `echange/c1-...json` : arbre Projet > Bâtiment > Niveau > Ouvrage, maquette 3D à l'échelle, « Créer en bibliothèque ».
- Résultat attendu : les ouvrages de structure sont créés, rien n'est recréé si on recommence.
- Piège : dans le projet où le jeu est déjà chargé, les ouvrages existent déjà : le message « rien de nouveau à créer » est normal. Pour voir la création, utiliser un autre fichier ou un projet vide.

## 5. Dimensionnement et note de calcul (2 min)
- On montre : un poteau du chantier C1 (par exemple `C1-RDC-P01`), son module prêt à calculer, « Calculer », puis la note de calcul.
- Résultat attendu : un résultat et une note au même modèle pour tous les ouvrages.
- Piège : les charges et le sol sont des exemples fictifs. Le dire avant qu'on le demande.

## 6. LA SITUATION : de « je pointe » à « la facture part » (5 min, le moment fort)
Ce qu'on veut faire sentir : **une situation en quelques minutes, sans ressaisie**. Chemin : onglet « Finance », ruban « Situations de travaux ».
1. On choisit un chantier avancé (C5 ou C2). Dans « Devis à pointer », la carte du devis Gros œuvre montre sa barre d'avancement. On touche « Suivre et lier » : chaque ligne du devis est liée à ses ouvrages (par exemple « Poteaux en béton armé » aux poteaux du plan).
2. On va dans Travaux et on pointe deux ou trois ouvrages terminés (état « Fait »). On revient : **le pourcentage de la ligne a avancé tout seul**.
3. On touche « Reprendre la situation » (la situation « À vérifier » est déjà prête). « Actualiser depuis le pointage » reprend les derniers pointages. On montre les colonnes : pointage, pourcentage retenu, précédent, cumul, période, montants. On ajuste un pourcentage si le chef de chantier le décide (jamais en dessous du précédent).
4. « Valider la situation » : elle se verrouille. « Émettre la facture » : la facture part directement, avec ses montants.
5. En bas de l'écran « Toutes les situations » : on filtre par chantier ou par statut. On voit les situations déjà émises de chaque chantier avec leur facture : l'historique est là, pour les sept chantiers.
- Résultat attendu : le client voit le lien devis, ouvrages, situation, facture, et le gain : plus de ressaisie.
- Données prêtes : par chantier, huit devis liés aux ouvrages (lignes et prix fictifs), des pointages à des niveaux variés, pour les deux devis les plus avancés une ou deux situations émises avec leur facture et une situation « À vérifier » prête à valider. Les chantiers peu avancés (C4, C7) n'ont des situations que sur le gros œuvre.
- Pièges : (a) valider une situation est définitif (elle se verrouille) : pour la montrer plusieurs fois, « Retirer » puis « Charger » le jeu de démonstration remet tout à l'état de départ ; (b) la TVA et la retenue de garantie du jeu sont des valeurs d'exemple ; dire que dans l'application elles restent vides tant qu'on ne les saisit pas ; (c) seuls les responsables autorisés émettent la facture : se connecter avec le bon profil.

## 7. Sur place, avec le téléphone ou la tablette (2 min)
- On montre, sur le téléphone : ouvrir un plan, toucher un ouvrage (porte, fenêtre, machine), le pointer, prendre une photo, faire une demande.
- Résultat attendu : tout se fait au doigt, sans défilement de côté, boutons assez grands.
- Piège : prévoir le réseau. Les captures à 390 et 820 px sont dans `captures/` si le réseau lâche.

## 8. Exports et démarches administratives (2 min)
- On montre : « Exporter l'état de tous les chantiers » (page « Tous les chantiers ») par corps d'état, par niveau ou global, en CSV ou PDF ; et « Exporter (données ou reporting) » pour les données d'un projet.
- Démarches : le mode un seul projet charge des démarches fictives (autorisation, déclaration, prolongation, levée de réserves, dossier de sécurité) avec des statuts variés. **Le mode « 7 projets » ne charge pas les démarches** : le module est masqué par un réglage en cours de livraison. Ne pas en parler si la démonstration est faite en 7 projets, sauf pour dire que c'est en préparation.
- Piège : ne pas promettre ce qui n'est pas visible à l'écran du jour de la démonstration.

## Les avantages à retenir (sans chiffres)
- Un seul endroit pour tous les chantiers, au lieu d'un dossier par chantier.
- Les plans deviennent des pièces et des ouvrages sans tout ressaisir.
- Chaque ouvrage garde son plan, sa position, ses données de calcul et son avancement.
- Moins de ressaisie entre le terrain, le calcul et la facturation.
- Chacun valide ce que l'IA propose : rien n'est pris pour vrai sans accord.

## Si on manque de temps
Couper dans cet ordre : 8, puis 4, puis 5. Ne jamais couper le 6. Si la situation est montrée en direct, prévoir de recharger le jeu avant la démonstration suivante.
