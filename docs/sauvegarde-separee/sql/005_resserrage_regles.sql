-- ============================================================================
-- NE PAS EXÉCUTER SANS ACCORD DU PROPRIÉTAIRE
-- Script PROPOSÉ, relu seulement. Jamais appliqué. À essayer d abord sur une COPIE
-- (branche Supabase ou projet de test), jamais directement en production.
-- ============================================================================
-- 005 — RESSERRAGE : chacun n écrit que ses lignes (À FAIRE SEULEMENT quand tous les clients sont en v2)
-- But      : (1) plus personne ne peut écrire dans la ligne d un autre (u/<autre>/…) ;
--            (2) les élèves n écrivent plus que dans u/<eux>/ (pas dans c/… ni pilotage/…) ;
--            (3) les élèves ne lisent plus les lignes des autres élèves ni la ligne privée de l enseignant.
-- Risque   : ÉLEVÉ si fait trop tôt : un ancien client (PWA en cache) recevrait des refus d écriture. Voir PLAN.md étape 6.
-- Annuler  : 005_rollback.sql (remet EXACTEMENT les règles relevées en production le 21/12/2026).
drop policy if exists docs_read   on public.docs;
drop policy if exists docs_write  on public.docs;
drop policy if exists docs_update on public.docs;
drop policy if exists docs_delete on public.docs;

-- lecture : toute ligne NON personnelle pour tout membre, sauf les élèves qui ne lisent pas c/priv/… (privé enseignant)
create policy docs_read on public.docs for select to public
using (
  pg_proj_role(projet_id) is not null
  and path not like 'u/%'
  and not (path like 'c/priv/%' and pg_est_eleve(projet_id))
);
-- écriture des données communes : admin + éditeurs NON élèves ; jamais dans u/…
create policy docs_write on public.docs for insert to public
with check (pg_proj_role(projet_id) in ('admin','editeur') and path not like 'u/%' and not pg_est_eleve(projet_id));
create policy docs_update on public.docs for update to public
using      (pg_proj_role(projet_id) in ('admin','editeur') and path not like 'u/%' and not pg_est_eleve(projet_id))
with check (pg_proj_role(projet_id) in ('admin','editeur') and path not like 'u/%' and not pg_est_eleve(projet_id));
-- suppression : réservée aux admin/éditeurs non élèves, sur les données communes (les lignes u/ passent par pierre tombale)
create policy docs_delete on public.docs for delete to public
using (pg_proj_role(projet_id) in ('admin','editeur') and path not like 'u/%' and not pg_est_eleve(projet_id));
-- (les politiques docs_u_* du script 004 restent : propriétaire seul pour u/<lui>/.)
