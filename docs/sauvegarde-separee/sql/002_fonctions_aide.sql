-- ============================================================================
-- NE PAS EXÉCUTER SANS ACCORD DU PROPRIÉTAIRE
-- Script PROPOSÉ, relu seulement. Jamais appliqué. À essayer d abord sur une COPIE
-- (branche Supabase ou projet de test), jamais directement en production.
-- ============================================================================
-- 002 — Fonctions d aide pour les règles d accès (lecture seule, sans effet tant qu aucune règle ne les utilise)
-- But      : pg_est_eleve(projet) : vrai si l utilisateur courant est membre avec la fonction « Élève stagiaire ».
--            pg_chemin_proprietaire(path) : extrait l identifiant utilisateur d un chemin « u/<uuid>/... ».
-- Risque   : nul (fonctions seules). SECURITY DEFINER + search_path fixé, comme pg_proj_role.
-- Annuler  : 002_rollback.sql
create or replace function public.pg_est_eleve(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select m.fonction = 'Élève stagiaire' from public.projet_membres m
                   where m.projet_id = p and m.user_id = auth.uid() and m.actif), false)
$$;

create or replace function public.pg_chemin_proprietaire(p_path text) returns uuid
language sql immutable set search_path = public as $$
  select case when p_path ~ '^u/[0-9a-f-]{36}/' then split_part(p_path, '/', 2)::uuid end
$$;
