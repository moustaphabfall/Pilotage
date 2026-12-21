-- ============================================================================
-- NE PAS EXÉCUTER SANS ACCORD DU PROPRIÉTAIRE
-- Script PROPOSÉ, relu seulement. Jamais appliqué. À essayer d abord sur une COPIE
-- (branche Supabase ou projet de test), jamais directement en production.
-- ============================================================================
-- 004 — Règles d accès (RLS) pour la disposition v2 : AJOUT SEULEMENT (les anciennes règles restent)
-- But      : permettre le nouveau chemin « u/<utilisateur>/... » (ligne propre à chacun) et « c/... » (données communes).
--            Propriétaire seul peut écrire dans u/<lui>/ ; lecture de u/<x>/ : x lui-même, ou enseignant/éditeur non élève, ou admin.
-- IMPORTANT : tant que les anciennes règles docs_write/docs_update existent, tout éditeur peut encore écrire n importe quel chemin.
--             La vraie séparation n arrive qu avec 005 (resserrage), une fois TOUS les clients passés en v2.
-- Risque   : faible (règles additives). Annuler : 004_rollback.sql
create policy docs_u_read on public.docs for select to authenticated
using (
  path like 'u/%' and (
    public.pg_chemin_proprietaire(path) = auth.uid()
    or (public.pg_proj_role(projet_id) in ('admin','editeur') and not public.pg_est_eleve(projet_id))
  )
);
create policy docs_u_ins on public.docs for insert to authenticated
with check (
  path like 'u/%' and public.pg_chemin_proprietaire(path) = auth.uid()
  and public.pg_proj_role(projet_id) in ('admin','editeur')
);
create policy docs_u_upd on public.docs for update to authenticated
using      (path like 'u/%' and public.pg_chemin_proprietaire(path) = auth.uid() and public.pg_proj_role(projet_id) in ('admin','editeur'))
with check (path like 'u/%' and public.pg_chemin_proprietaire(path) = auth.uid() and public.pg_proj_role(projet_id) in ('admin','editeur'));
-- les chemins c/... (communs) sont déjà couverts par docs_read / docs_write / docs_update existantes (admin + éditeur).
