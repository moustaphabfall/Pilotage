-- ============================================================================
-- NE PAS EXÉCUTER SANS ACCORD DU PROPRIÉTAIRE
-- Script PROPOSÉ, relu seulement. Jamais appliqué. À essayer d abord sur une COPIE
-- (branche Supabase ou projet de test), jamais directement en production.
-- ============================================================================
-- 001 — Numéro de version par ligne + disposition (layout) par projet
-- But      : chaque ligne de public.docs reçoit un numéro de version qui monte de 1 à CHAQUE modification
--            (même faite par un ancien client : le déclencheur s en charge). Base du « écris si la version attendue est toujours la bonne ».
--            projets.layout = 'v1' (organisation actuelle) ou 'v2' (lignes séparées) : bascule PROJET PAR PROJET.
-- Risque   : faible. Colonnes avec valeur par défaut (pas de réécriture lourde pour 373 lignes). Un déclencheur de plus sur docs
--            (ajoute ~0,1 ms par écriture). Les anciens clients continuent de fonctionner sans changement.
-- Annuler  : 001_rollback.sql
alter table public.docs add column if not exists version bigint not null default 1;
alter table public.projets add column if not exists layout text not null default 'v1' check (layout in ('v1','v2'));

create or replace function public.docs_bump_version() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' then new.version := old.version + 1; else new.version := 1; end if;
  return new;
end $$;

drop trigger if exists docs_bump_version_t on public.docs;
create trigger docs_bump_version_t before insert or update on public.docs
  for each row execute function public.docs_bump_version();

-- index pour lister vite « toutes les lignes de version d un projet » (veille toutes les 30 s)
create index if not exists docs_projet_path_idx on public.docs (projet_id, path text_pattern_ops);
