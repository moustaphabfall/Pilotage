# Annexe technique

## A. Relevé du serveur (lecture seule, 21/12/2026)
- `public.docs` : `path text, data jsonb, updated_by uuid, updated_at timestamptz, projet_id text` ; clé primaire `(projet_id, path)` ; 373 lignes, 12 projets, 16 Mo, max 80 Ko/ligne, max 157 lignes/projet. Déclencheurs : `pg_docs_stamp` (`updated_by`, `updated_at`) et `trg_docs_updated_by`. **Aucune colonne de version, aucun verrou applicatif.** `docs` est dans la publication `supabase_realtime`.
- Règles `docs` (RLS) : `docs_read` = tout membre (`pg_proj_role(projet_id) is not null`) ; `docs_write/update/delete` = rôle `admin` ou `editeur` du projet, **sur n'importe quel `path`**. Rôles : `admin`, `editeur`, `lecteur` ; élèves = `fonction = 'Élève stagiaire'` (4 éditeurs + 2 lecteurs au relevé).
- `media(projet_id, id, data, created_by, created_at)` : clé `(projet_id, id)`, id = empreinte SHA-256 ; écriture admin/éditeur (insert uniquement), lecture membre.
- Fonctions existantes réutilisées : `pg_proj_role`, `pg_voit_projet`, `appareil_valider(p_dev)`. À adapter : `projet_dupliquer` (copie tout `docs`), `projet_supprimer`, `pj_admin_stats`.
- Pas d'extension supplémentaire nécessaire (uniquement SQL/plpgsql).

## B. Client actuel (v626)
- `protEng` (index.html ~2020-2203) : état = JSON découpé en morceaux `pilotage/p0..pN`, `pilotage/meta` écrit en dernier (`n, ts, size, sum, v`) ; `E.push` : lit `meta`, compare `ts`, archive, annonce `prochain`, écrit les morceaux par 3, écrit `meta`, rétablit si échec. Le contrôle `m2.ts !== m.ts` est un « lire puis écrire » **non atomique**.
- `sbPush/sbPull` (~7933-7990) : verrou entre onglets (`navigator.locks`), relecture `meta` 
  après écriture (`SB_VERIF_MS`) pour détecter un écrasement.
- `supabase-adapter.js` (~520-610) : `supaStore.db.doc(path).get/set/delete` (upsert sur `projet_id,path`), `mark()` lit `pilotage/meta`, `startWatch()` : lecture du `ts` toutes les 30 s (jamais plus d'une fois par 8 s, onglet visible) + canal `postgres_changes` filtré sur `path=eq.pilotage/meta`.
- `pilotageDistant` (~8339), `protGerer` (~8276), `protAdopterCloud` (~8313) : reprise, fusion `fusion3`, copies de secours.

## C. Cible : détail
**Chemins** : `u/<uuid>/p0..pN` + `u/<uuid>/meta` ; `c/<domaine>/p0..pN` + `c/<domaine>/meta` ; `c/priv/…` (privé enseignant). Phase 1 simple : un seul domaine `c/`.
**Version** : `docs.version bigint` (+1 par déclencheur, y compris pour un ancien client). `meta.data` = `{n, ts, size, sum, v:3}`.
**Écriture** : `rpc('docs_cas', {p_projet, p_ecritures:[{path, attendu, data}…]})` ; ≤ 200 lignes par appel ; lignes verrouillées dans l'ordre alphabétique (pas d'interblocage) ; réponse `{ok:true, versions}` ou `{ok:false, conflit, version}`. SECURITY INVOKER : RLS s'applique ligne par ligne ; une violation annule toute la transaction.
**Taille d'un appel** : seuls les morceaux modifiés sont envoyés (comme aujourd'hui) ; un morceau ≈ 70 Ko → un appel typique < 300 Ko. À vérifier sur la copie : limite de taille de requête de l'API.
**Veille** : `rpc('docs_versions', {p_projet})` → une ligne par `meta` (≈ 21 lignes pour 20 élèves). Temps réel : `postgres_changes` sur `docs` filtré `projet_id=eq.X` ; **attention** : chaque écriture de morceau diffuse la ligne entière (≈ 44 Ko) à tous les abonnés avec contrôle RLS par abonné → à tester en charge ; alternative prévue : *Broadcast* (signal léger émis par le client après un `docs_cas` réussi) + interrogation toutes les 30 s ; la table peut alors sortir de la publication realtime.
**Lecture d'un enseignant** : `select path,data from docs where projet_id=X and path like 'u/%' ` seulement pour les lignes dont la version a changé.
**Suppression** : pierre tombale `{"_suppr":true}` ; purge planifiée (> 30 jours) par fonction dédiée (à écrire à l'étape 7).
**Partition** (`lib/lignes-separees.js`, à écrire) : règle déclarative par clé de `state` (ex. `evalSessions[*].copies[eleveId=moi]` → ma ligne ; `evalPrive` → `c/priv`). Une donnée sans propriétaire clair reste dans le commun. Le propriétaire d'un enregistrement est identifié par son `auteur`/`eleveId` dans les données. **D4** à valider sur un état réel (non lu ici, données privées).
**Hors ligne** : file d'envoi existante ; chaque entrée garde la `versions` lue ; reprise = `docs_cas` ; en cas de conflit → `fusion3(base, local, cloud)` puis nouvel essai (max 6, attente croissante) ; au-delà : copie de secours + message (cas rare, même utilisateur).
**Copies de secours** : une par ligne logique, 5 conservées, inchangé.
**Historique serveur** (`pilotage/hist/…`) : conservé tel quel pour le commun ; pour `u/…` : archive par ligne, limitée (décision à prendre au moment de l'étape 2).

## D. Sécurité
Les scripts `004` (ajout) puis `005` (resserrage) : tant que `005` n'est pas appliqué, **la séparation n'est qu'une convention du client** ; elle devient une garantie du serveur à l'étape 6. Les fonctions SECURITY DEFINER (`pg_est_eleve`, `migrer_projet_v2`) fixent `search_path`; `docs_cas` est INVOKER. `revoke … from public, anon` sur toutes les nouvelles fonctions.

## E. Points à vérifier sur la copie avant de relire en production
1. Le déclencheur de version et `INSERT … ON CONFLICT DO UPDATE` : `version` doit valoir 1 à la création, +1 aux mises à jour (test fourni en V2).
2. `select … for update` sous RLS : un élève qui n'a pas le droit de voir une ligne obtient « non trouvée » (version 0) puis l'`INSERT` est refusé par RLS : comportement voulu, à tester.
3. Taille maximale d'un appel RPC et latence avec 25 clients.
4. Coût/quotas Realtime (événements) avec 21 abonnés par projet.
5. `projet_dupliquer` : ne copier que `c/…` (+ éventuellement `pilotage/…` en v1).

## F. Fichiers de ce dossier
- `sql/000…006` + `_rollback`, `sql/009_verifications.sql` : **non appliqués**.
- `prototype/` : `faux-serveur-cas.js`, `magasin-separe.js`, `test-ecritures-simultanees.js` — `node docs/sauvegarde-separee/prototype/test-ecritures-simultanees.js` (12/12). Aucun changement à `index.html`.
