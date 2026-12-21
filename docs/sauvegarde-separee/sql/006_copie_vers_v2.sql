-- ============================================================================
-- NE PAS EXÉCUTER SANS ACCORD DU PROPRIÉTAIRE
-- Script PROPOSÉ, relu seulement. Jamais appliqué. À essayer d abord sur une COPIE
-- (branche Supabase ou projet de test), jamais directement en production.
-- ============================================================================
-- 006 — Copie (pas déplacement) des données d un projet vers la disposition v2, projet par projet
-- But      : pour UN projet, copie pilotage/p0..pN et pilotage/meta vers c/p0..cN et c/meta (contenu identique, version 1).
--            L ancien contenu reste en place (lecture/écriture v1 inchangées). Le découpage « ce qui appartient à chaque élève » est
--            fait par le NOUVEAU CLIENT lors de sa première sauvegarde (il connaît la forme des données), pas par SQL.
-- Risque   : faible, et réversible : n ajoute que des lignes c/…  Idempotent (on conflict do nothing).
-- Annuler  : 006_rollback.sql (supprime les lignes c/ du projet ; ne touche pas à pilotage/…).
-- Usage    : select public.migrer_projet_v2('MON_PROJET');   -- sur la copie d abord
create or replace function public.migrer_projet_v2(p_projet text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if public.pg_proj_role(p_projet) is distinct from 'admin' then raise exception 'Droit administrateur requis'; end if;
  insert into public.docs(projet_id, path, data)
    select projet_id, 'c/' || substr(path, 10), data from public.docs
    where projet_id = p_projet and path ~ '^pilotage/(p[0-9]+|meta)$'
    on conflict (projet_id, path) do nothing;
  get diagnostics n = row_count;
  return jsonb_build_object('copiees', n);
end $$;
revoke all on function public.migrer_projet_v2(text) from public, anon;
grant execute on function public.migrer_projet_v2(text) to authenticated;

-- Bascule du projet (ÉTAPE 5 du plan, pas avant) :  update public.projets set layout = 'v2' where id = '...';
-- Retour : update public.projets set layout = 'v1' where id = '...';   (les lignes pilotage/… n ont pas bougé : c est l ancien état, à resynchroniser par la double écriture)
