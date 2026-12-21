# Plan : des sauvegardes vraiment séparées entre utilisateurs

> **Statut : PLAN À RELIRE. Rien n'a été exécuté sur le serveur.** Les scripts du dossier `sql/` sont des propositions (marqués « NE PAS EXÉCUTER SANS ACCORD DU PROPRIÉTAIRE »). Détails techniques : [ANNEXE-TECHNIQUE.md](ANNEXE-TECHNIQUE.md).
> Base de départ : production v626 (branche `main`), projet Supabase `mejwjoyumcuxvaqfooxq`, relevé en lecture seule le 21/12/2026.

---

## 1. Où on en est, en mots simples

Imaginez **un seul cahier** posé sur la table. Le projet entier y est écrit (tâches, missions, évaluations, copies des élèves…). Le cahier est découpé en feuilles (`pilotage/p0, p1, …`) et une feuille d'index (`pilotage/meta`) dit « version du cahier = telle heure ».

- L'enseignant, chaque élève, chaque appareil, chaque onglet **écrivent dans ce même cahier**.
- Avant d'écrire, chacun regarde l'index (« personne n'a changé le cahier ? »), puis écrit. **Entre les deux, un autre peut écrire** : le serveur n'a pas de verrou, **la dernière écriture gagne**.
- Résultat : quand deux personnes enregistrent presque en même temps, l'une écrase l'autre, ou l'application affiche « Un autre appareil a enregistré… », y compris chez l'élève, qui n'a rien fait de mal.

La v626 a mis des pansements efficaces côté application (fusion à trois, copies de secours, anti-faux-écho). Ils **réduisent les dégâts**, mais le cahier reste unique : tant que tout le monde écrit au même endroit, il y aura des collisions. Mesure faite avec le prototype de ce dossier : **20 élèves qui enregistrent ensemble dans la ligne partagée actuelle → 19 sur 20 écrasés en silence** (modèle simplifié, mais le principe est là).

Chiffres réels du serveur (comptages seulement, aucun contenu lu) : 373 lignes de sauvegarde, 12 projets, ~44 Ko par ligne en moyenne (max 80 Ko), 16 Mo au total, 157 lignes pour le plus gros projet. C'est **petit** : une migration est rapide et sans risque de volume.

Deux constats de sécurité au passage (à votre décision, voir §7) :
1. Aujourd'hui **tout membre d'un projet, élève compris, peut lire ET modifier toutes les lignes** du projet (règles `docs_read`, `docs_write`, `docs_update`). Un élève pourrait techniquement lire les copies des autres ou les corrections de l'enseignant.
2. Le serveur ne peut pas empêcher un écrasement : seule l'application s'en charge.

## 2. Ce qu'on veut (vos exigences)

1. Chaque utilisateur **charge et enregistre par son propre chemin**, sur sa propre ligne.
2. Un utilisateur **ne peut jamais empêcher ni écraser** le chargement ou la sauvegarde d'un autre.
3. Plusieurs utilisateurs en même temps : **aucune instabilité**.

## 3. L'architecture cible (variante recommandée « A+ »)

**Principe : un cahier par personne + un cahier commun, et l'écran les assemble.**

| Qui écrit | Où | Contenu |
|---|---|---|
| Chaque utilisateur (élève ou enseignant) | `u/<son identifiant>/p0…pN` + `u/<son identifiant>/meta` | **Ses** données : ses copies, ses réponses, ses notes personnelles, ses réglages |
| L'enseignant / éditeurs (pas les élèves) | `c/p0…pN` + `c/meta` (et `c/priv/…` pour le privé enseignant) | Les données **communes** du projet : tâches, missions, évaluations publiées, corrections |

- **Chaque ligne a son numéro de version** (qui monte de 1 à chaque modification).
- **Écriture « conditionnelle et atomique »** : une seule demande au serveur dit « écris ces morceaux **si** la version en base est celle que j'ai lue ; sinon n'écris **rien** ». Le serveur fait la vérification et l'écriture dans la **même transaction** : plus de « lire puis écrire » en deux temps, donc plus de trou entre les deux. Fini aussi l'« annonce avant les morceaux » et le « rétablissement en cas d'échec » du moteur actuel : tout est écrit d'un coup ou rien.
- **Qui écrit où** (règles du serveur, RLS) : chacun n'écrit que `u/<lui>/…`. Les données communes sont réservées à l'admin et aux éditeurs qui ne sont pas élèves. L'élève ne peut donc **plus du tout** toucher à la ligne d'un autre, ni au commun.
- **Qui lit quoi** : chacun lit sa ligne ; l'enseignant et les éditeurs lisent les lignes des élèves ; un élève ne lit pas celles des autres ni `c/priv/`. Tout le monde lit le commun (sauf le privé).
- **À l'affichage** : l'application charge le commun + sa ligne (+ les lignes des élèves pour un enseignant) et **assemble** l'état, comme aujourd'hui elle charge un état unique. Le reste de l'application ne voit pas la différence.
- **Qui met à jour qui** : la veille (toutes les 30 s + signal temps réel) regarde la liste légère des versions (`docs_versions`, quelques octets par ligne, sans le contenu) et ne recharge que les lignes dont la version a changé. 21 personnes = 21 petites lignes de suivi.
- **Suppressions** : on n'efface pas, on pose une « pierre tombale » (`{"_suppr":true}`, version +1) ; la veille la voit, un ménage périodique l'enlève. Évite qu'un appareil hors ligne « ressuscite » ce qui a été supprimé.
- **Gros fichiers (`media`)** : **rien à changer sur le principe**. Ils sont déjà « adressés par leur empreinte » (même contenu = même identifiant, on n'écrase jamais, `ignoreDuplicates`) : deux envois simultanés ne se gênent pas. Le manifeste d'un gros fichier sera écrit dans la ligne de son auteur. Ménage des fichiers orphelins : chantier à part, en dernier.
- **Hors ligne et reprise** : chaque appareil garde sa copie locale et la liste de ce qui reste à envoyer (déjà le cas). Au retour du réseau, il envoie sa ligne avec la version qu'il avait lue. Si rien n'a bougé : accepté. Si le même utilisateur a écrit depuis un autre appareil : conflit **détecté par le serveur**, fusion à trois (déjà dans l'application), nouvel essai automatique. Une coupure pendant l'envoi ne laisse **jamais** un état à moitié écrit (tout ou rien).
- **Même utilisateur sur 2 appareils** : c'est le seul cas où deux écritures visent encore la même ligne. Il est géré par le point précédent (détection + fusion), sans message pour les autres.

### Ce qui reste partagé (à dire franchement)
Les **données communes** peuvent être modifiées par plusieurs enseignants/éditeurs. Pour elles, on garde « écriture conditionnelle + fusion à trois + nouvel essai », avec une différence majeure : le conflit est détecté **par le serveur** (fiable) et le commun est découpé par domaine (une ligne par domaine : tâches, missions, évaluations…), donc deux éditeurs qui touchent des domaines différents ne se gênent plus. **Un élève, lui, n'est jamais dans ce cas.** Décision D3 : accepter cela, ou imposer un seul rédacteur du commun.

## 4. Trois variantes comparées

| | **A+ : lignes par utilisateur dans la table `docs`** (recommandée) | B : nouvelle table `docs_user` (+ table commune) | C : journal d'opérations par utilisateur |
|---|---|---|---|
| Idée | Mêmes tables, nouveaux chemins `u/…` et `c/…`, colonne `version`, fonction `docs_cas` | Tables séparées : `docs_user(projet, user, path, version, data)` et `docs_commun` | Chacun ajoute des « opérations » (ajout, modif, suppression) ; l'état = somme des opérations |
| Conflits entre utilisateurs | Supprimés (lignes séparées) | Supprimés | Supprimés (aucune ligne modifiée, on ajoute seulement) |
| Travail serveur | **Faible** : 2 colonnes, 1 déclencheur, 2 fonctions, quelques règles | Moyen : 2 tables, règles, temps réel, copie, adaptation de `projet_dupliquer/supprimer`, `pj_admin_stats` | Élevé : table de journal, compactage, ordre global |
| Travail client | **Moyen** : couche de stockage (`protEng`, adaptateur) ; le reste de l'application inchangé | Moyen (identique à A+) | **Très élevé** : tout le modèle de données à réécrire en opérations |
| Réutilise l'existant | **Oui** : sauvegardes, historique, duplication/suppression de projet, temps réel, règles de rôles | Partiellement | Non |
| Retour arrière | Facile (colonnes/règles ajoutées, anciennes lignes conservées) | Moyen | Difficile |
| Risque principal | Règles d'accès à resserrer au bon moment | Deux systèmes à faire cohabiter plus longtemps | Complexité, bugs de rejeu, taille du journal |
| Durée estimée | **≈ 12 à 16 jours** | ≈ 18 à 24 jours | ≈ 35 à 50 jours |

**Recommandation : variante A+.** Elle donne exactement ce que vous demandez (une ligne par utilisateur, écriture conditionnelle atomique, règles par utilisateur) en changeant le moins possible, en gardant tout l'outillage existant, et en restant réversible à chaque étape. La variante B n'apporte rien de plus pour votre besoin et coûte plus cher ; la C est la plus « pure » mais disproportionnée ici.

## 5. Ce qui change dans l'application, et ce qui ne change pas

**Change** (détail en annexe) :
- `protEng` (moteur de sauvegarde, index.html ~2020-2200) : lire/écrire « une ligne logique » (morceaux + meta) au lieu d'un état unique ; écriture via `docs_cas` ; suppression du mécanisme « annonce `prochain` + rétablissement » (devenu inutile).
- `supabase-adapter.js` : ajout de `cas(ecritures)` et `versions()` (appels `rpc`), `mark()` lit la liste des versions ; le canal temps réel écoute `projet_id=eq.<projet>` et sert de simple « signal » ; l'appel `appareil_valider` ne bouge pas.
- Une fonction **partitionner / assembler** (nouveau fichier `lib/lignes-separees.js`) : décide ce qui va dans la ligne de l'utilisateur et ce qui va au commun, et recompose l'état.
- `sbPush` / `sbPull` : enregistrer ma ligne (+ le commun si je suis éditeur), charger commun + lignes visibles.
- `pilotageDistant` : ne recharge que les lignes dont la version a changé ; l'anti-écho compare les versions de **sa** ligne.
- `protGerer` / `protAdopterCloud` : le message « Un autre appareil a enregistré… » n'apparaît plus que pour le **même utilisateur** sur un autre appareil, ou deux éditeurs sur le commun ; **jamais pour un élève à cause d'un autre élève**.
- Copies de secours locales : une par ligne (la mienne, le commun) ; le format actuel des 5 copies est conservé.

**Ne change pas** : l'interface, le modèle de données de l'application (`state`), les `media` (gros fichiers), l'authentification, `appareil_valider`, les projets, les rôles, l'historique serveur (adapté ligne par ligne), la fusion à trois `fusion3`.

## 6. Plan de migration par étapes (chacune réversible)

Règle d'or : **on n'exécute rien en production avant d'avoir tout rejoué sur une copie.** Chaque étape a son script, son retour arrière, sa vérification. On avance seulement si les critères « continuer » sont verts, sinon on applique le retour arrière.

| # | Étape | Qui / quoi | Critère pour continuer | Retour arrière |
|---|---|---|---|---|
| **0** | **Préparer la copie** : sauvegarde complète (tableau de bord + `000`), créer une **branche Supabase** (ou un projet de test) et y rejouer les scripts | Je prépare ; vous validez la sauvegarde téléchargée hors Supabase | Copie = production (comptages égaux, vérif V1) | Supprimer la branche de test |
| **1** | **Serveur, partie invisible** : `001` (colonne `version` + déclencheur), `002` (fonctions d'aide), `003` (`docs_cas`, `docs_versions`), `004` (règles additives pour `u/…`) — **sur la copie d'abord**, puis en production | Aucun changement pour les clients actuels (v626 continue de marcher) | Tests de non-régression v626 sur la copie verts ; V2-V4 | `004`…`001` `_rollback.sql` (ordre inverse) |
| **2** | **Client compatible, mode ombre** (v627) : le nouveau client écrit **en double** (ancien emplacement `pilotage/…` qui reste la référence + nouvelles lignes), et compare au chargement. Aucun utilisateur ne voit de différence | Livraison à un projet de **test** puis à 1 projet pilote | 7 jours sans écart entre ancien et nouveau ; aucune erreur serveur | Retour à v626 (les anciennes lignes sont à jour grâce à la double écriture) |
| **3** | **Copie des données** d'un projet vers `c/…` (`006`), projet par projet, le pilote d'abord | Admin du projet | V6 (sommes de contrôle identiques) | `006_rollback` |
| **4** | **Bascule du projet pilote en v2** (`projets.layout='v2'`) : lecture/écriture sur les nouvelles lignes ; l'ancien emplacement continue d'être alimenté (double écriture) | Un projet, quelques élèves volontaires, test de charge (§8) | 7 jours stables, 0 « Un autre appareil… » parasite, 0 perte | `layout='v1'` : repasse sur l'ancien emplacement, intact |
| **5** | **Généralisation** projet par projet, avec message « mettez à jour l'application » pour les PWA en cache (voir ci-dessous) | Tous les projets | Idem étape 4 par projet | `layout='v1'` par projet |
| **6** | **Resserrage des règles** `005` : plus personne n'écrit chez un autre ; élèves limités à leur ligne et lecture réduite | Seulement quand **tous les clients** actifs sont en v2 (contrôle sur `appareils`/`pj_activite`) | V7 : aucun refus anormal pendant 3 jours | `005_rollback.sql` (règles d'origine, textuellement) |
| **7** | **Arrêt de la double écriture**, puis **ménage** (anciennes lignes `pilotage/…` archivées 30 jours, pierres tombales purgées) | — | 30 jours sans retour arrière | Restaurer depuis la copie `000` |

**Ordre des déploiements** : serveur d'abord (étapes 1, compatibles avec l'ancien client), puis client en mode ombre, puis bascule. Jamais l'inverse.

**Anciennes versions installées (PWA en cache)** : l'ancien client ne connaît pas `u/…`. Tant qu'un projet est en `v1` il continue normalement. À la bascule d'un projet : (a) l'application a déjà un numéro de version (VER) et un service worker : le nouveau client affiche « Mise à jour nécessaire » et se recharge ; (b) côté serveur, un projet en `v2` refuse l'écriture sur `pilotage/…` par un ancien client (règle `005` ou un contrôle `layout`) pour qu'il ne puisse pas écrire dans l'ancien emplacement sans que personne ne le lise ; l'ancien client reçoit une erreur claire plutôt qu'un écrasement silencieux. Les données qu'il avait en attente restent dans sa copie locale et sont reprises par la nouvelle version (copies de secours).

**Projets existants à adapter** : `projet_dupliquer` (copie aussi `u/…` : à limiter au commun), `projet_supprimer` (déjà générique), `pj_admin_stats` (compte déjà toutes les lignes). Ce sont de petites retouches de fonctions, à prévoir à l'étape 1.

## 7. Décisions que vous devez prendre

| # | Question | Ma suggestion |
|---|---|---|
| **D1** | Variante A+ (recommandée), B ou C ? | **A+** |
| **D2** | Faut-il **fermer la lecture** : un élève ne lit plus les copies des autres ni les corrections de l'enseignant (`c/priv/`) ? (Aujourd'hui il le pourrait techniquement.) | **Oui** (confidentialité), mais à faire à l'étape 6 |
| **D3** | Données communes : plusieurs éditeurs peuvent les modifier (avec fusion automatique) ou **un seul rédacteur** (l'enseignant) ? | Plusieurs éditeurs, fusion automatique |
| **D4** | Quelles données appartiennent à **chaque élève** ? Ma proposition : ses copies/réponses d'évaluation, ses notes personnelles, ses réglages. Le reste = commun. À valider avec un exemple réel. | Valider sur le projet pilote |
| **D5** | Projet pilote : lequel (idéalement une session avec peu d'élèves) ? Y a-t-il un projet de test ? | À vous de choisir |
| **D6** | Branche Supabase de test : accord pour en créer une (coût Supabase éventuel) ou projet de test séparé ? | Branche, supprimée ensuite |
| **D7** | Rôle « lecteur » élève (2 comptes aujourd'hui, ne peuvent pas écrire) : doivent-ils pouvoir enregistrer leur ligne ? | Oui, dans leur ligne seulement |
| **D8** | Délai de conservation des anciennes lignes `pilotage/…` après bascule (étape 7) | 30 jours |
| **D9** | Calendrier : éviter les périodes d'évaluation en cours ; fenêtre de bascule hors cours | À fixer avec vous |

## 8. Plan de tests

Jeu de tests automatiques (faux serveur, sans réseau) puis réels sur la copie, puis sur le projet pilote.

1. **Deux onglets, même navigateur** : écriture alternée, aucun message parasite, versions cohérentes.
2. **Deux appareils, même utilisateur** : modification simultanée → conflit détecté, fusion, rien perdu.
3. **Enseignant + 20 élèves en même temps** (script de charge, 5 enregistrements chacun) : 0 conflit, 0 perte, assemblage correct. *(Déjà démontré sur le faux serveur : `prototype/test-ecritures-simultanees.js`, 12/12.)*
4. **Hors ligne puis retour** : 10 min de saisie hors ligne, retour réseau, envoi, pas de doublon ni d'écrasement.
5. **Coupure réseau pendant l'écriture** : l'ancienne version reste intacte (tout ou rien) ; reprise automatique.
6. **Gros fichiers** (3 Mo, 30 Mo, 100 Mo IFC) envoyés par deux utilisateurs en même temps, dont le même fichier.
7. **Droits** : un élève ne peut écrire ni dans la ligne d'un autre, ni dans le commun ; ne peut pas lire les lignes des autres (après étape 6) ; un lecteur n'écrit que sa ligne.
8. **Compatibilité** : v626 sur projet `v1` inchangé ; v626 sur projet `v2` reçoit un message clair et ne détruit rien.
9. **Retours arrière** : jouer chaque `_rollback.sql` sur la copie et vérifier l'état d'origine (V1-V5).
10. **Charge réelle** : 25 sessions simultanées pendant 10 min sur la copie ; surveiller latence, erreurs, nombre d'événements temps réel.

## 9. Estimation (jours de travail, une personne)

| Étape | Jours |
|---|---|
| 0 Copie, sauvegarde, branche de test | 1 |
| 1 Serveur (scripts relus, rejoués, vérifiés) + adaptation `projet_dupliquer` | 2 |
| 2 Client mode ombre (couche lignes, partition/assemblage, veille) | 5 |
| 3-4 Copie + pilote + tests de charge + corrections | 3 |
| 5 Généralisation, message de mise à jour, suivi | 1,5 |
| 6 Resserrage des règles + tests de droits | 1 |
| 7 Ménage, documentation | 0,5 |
| **Total** | **≈ 14 jours** (+ 7 jours de surveillance calendaire par palier) |
