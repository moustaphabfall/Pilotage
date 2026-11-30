# Installer les notifications push (rappels de démarches)

À faire une seule fois, dans cet ordre. Rien n'est déployé par le code : tout se fait ici.

## 1. Générer les clés VAPID
Sur un poste avec Node : `npx web-push generate-vapid-keys`. On obtient une clé publique et une clé privée. La privée ne doit jamais quitter les secrets du serveur.

## 2. Créer les 4 secrets de la fonction (Supabase, Edge Functions, Secrets)
- `VAPID_PUBLIC_KEY` : la clé publique
- `VAPID_PRIVATE_KEY` : la clé privée
- `VAPID_SUBJECT` : `mailto:` suivi d'une adresse de contact (par exemple `mailto:contact@been11.com`)
- `PUSH_CRON_SECRET` : une longue valeur aléatoire (sert à la planification quotidienne)

## 3. Appliquer la migration
Exécuter `supabase/migration-push.sql` dans l'éditeur SQL (crée `push_abonnements`, `push_journal`, leurs règles d'accès et les fonctions `push_abonner`, `push_desabonner`, `push_desabonner_tout`, `push_nettoyer`). Elle est sans danger si on la relance.

## 4. Déployer la fonction
Déployer `supabase/push-rappels.ts` sous le nom `push-rappels` (réglage par défaut : vérification du jeton activée).

## 5. Mettre la clé publique dans l'application
Dans `config.js`, renseigner `window.PILOTAGE_CONFIG.vapidPublic = '<clé publique>'` (la même que `VAPID_PUBLIC_KEY`). Tant que ce champ est vide, l'application n'affiche pas d'activation possible et les rappels internes continuent.

## 6. Version de l'application
`sw.js` charge maintenant `push-sw.js` (bloc délimité `PUSH-BEGIN` / `PUSH-END`) : publier les deux fichiers et monter la version du cache comme d'habitude pour que les appareils reprennent le nouveau service worker.

## 7. Planifier l'envoi quotidien (8 h, heure de Paris)
Le planificateur de la base travaille en UTC. 8 h à Paris tombe à 6 h UTC en été et à 7 h UTC en hiver : on programme donc les DEUX heures. La fonction n'envoie rien hors de 8 h – 19 h (Paris) et ne renvoie jamais la même notification (journal), donc un seul des deux passages envoie vraiment.

Extensions à activer au besoin : `pg_cron` et `pg_net` (Database, Extensions). Puis, dans l'éditeur SQL, en remplaçant `<ANON_KEY>` par la clé publique anon du projet (celle de `config.js`) et `<PUSH_CRON_SECRET>` par le secret de l'étape 2 :

```sql
select cron.schedule('push-rappels-6h-utc', '0 6 * * *', $$
  select net.http_post(
    url := 'https://mejwjoyumcuxvaqfooxq.supabase.co/functions/v1/push-rappels',
    headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer <ANON_KEY>','x-cron-secret','<PUSH_CRON_SECRET>'),
    body := '{"action":"run"}'::jsonb) $$);
select cron.schedule('push-rappels-7h-utc', '0 7 * * *', $$
  select net.http_post(
    url := 'https://mejwjoyumcuxvaqfooxq.supabase.co/functions/v1/push-rappels',
    headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer <ANON_KEY>','x-cron-secret','<PUSH_CRON_SECRET>'),
    body := '{"action":"run"}'::jsonb) $$);
```
Pour arrêter : `select cron.unschedule('push-rappels-6h-utc'); select cron.unschedule('push-rappels-7h-utc');`

## 8. Vérifier
- Essai à blanc (aucun envoi) par le super administrateur connecté : POST sur `/functions/v1/push-rappels` avec son jeton et `{"essai":true,"ignorerPlage":true}`. La réponse donne le nombre de notifications prévues.
- Envoi à la demande, même la nuit : même appel avec `{"ignorerPlage":true}` (le super administrateur seulement ; la planification ne peut pas ignorer la plage).
- Sur un appareil : onglet Démarches, bouton Notifications, Activer. iPhone / iPad : l'application doit d'abord être installée sur l'écran d'accueil (iOS 16.4 ou plus récent).

## Ce que la fonction lit et envoie
- Lecture : uniquement le petit document `pilotage/demarches-rappels` de chaque projet (table `docs`), écrit par l'application à chaque sauvegarde : démarches ouvertes avec échéance (id, titre court, échéance, statut, délai de rappel, responsable). Les démarches complètes restent dans l'état du projet, non lu par le serveur. Un projet dont personne n'a rouvert l'application depuis la mise à jour n'a pas encore ce document : aucune notification pour lui jusque-là.
- Destinataires : le responsable de la démarche (même e-mail, sinon même nom) et les rôles de gestion du projet (administrateur du projet, directeur et conducteur de travaux, ou toute personne à qui le droit de modifier les démarches est donné), à condition d'avoir accès à la rubrique et un appareil abonné. Jamais clients, agents, élèves, compagnons.
- Envoi : un message court (« Échéance proche : <nom court> (jj/mm/aaaa) » ou « En retard : … »), au plus une fois par échéance pour « proche » et une fois par jour pour « retard » (14 jours au plus), regroupé en un seul message à partir de 4 démarches.
- Les abonnements expirés (réponse 404 ou 410) sont supprimés. La désactivation dans l'application supprime l'abonnement ; la suppression du compte supprime tous ses abonnements.
