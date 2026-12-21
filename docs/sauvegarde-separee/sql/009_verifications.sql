-- ============================================================================
-- NE PAS EXÉCUTER SANS ACCORD DU PROPRIÉTAIRE
-- Script PROPOSÉ, relu seulement. Jamais appliqué. À essayer d abord sur une COPIE
-- (branche Supabase ou projet de test), jamais directement en production.
-- ============================================================================
-- 009 — Vérifications (SELECT seulement, sans danger). À lancer avant/après chaque étape. N affichent PAS le contenu des données.
-- V1 : la copie 000 est complète
select (select count(*) from public.docs) as docs_prod, (select count(*) from sauv_20261221.docs) as docs_copie,
       (select count(*) from public.media) as media_prod, (select count(*) from sauv_20261221.media) as media_copie;
-- V2 : versions bien posées (aucune ligne sans version)
select count(*) filter (where version is null) as sans_version, min(version), max(version) from public.docs;
-- V3 : les règles en place sur docs
select policyname, cmd from pg_policies where schemaname='public' and tablename='docs' order by 1;
-- V4 : le déclencheur de version existe
select tgname from pg_trigger where tgrelid='public.docs'::regclass and not tgisinternal order by 1;
-- V5 : par projet : disposition, nombre de lignes v1 / communes / personnelles
select p.id, p.layout,
  count(d.*) filter (where d.path like 'pilotage/%') as v1,
  count(d.*) filter (where d.path like 'c/%') as communes,
  count(d.*) filter (where d.path like 'u/%') as personnelles
from public.projets p left join public.docs d on d.projet_id = p.id group by 1,2 order by 1;
-- V6 : la copie v2 d un projet est identique à l ancien (somme de contrôle sur les morceaux)
-- select md5(string_agg(data::text, '' order by substr(path,10))) from public.docs where projet_id='X' and path ~ '^pilotage/p[0-9]+$';
-- select md5(string_agg(data::text, '' order by substr(path,3)))  from public.docs where projet_id='X' and path ~ '^c/p[0-9]+$';
-- V7 : aucune écriture d un élève en dehors de sa ligne (après 005)
-- select count(*) from public.docs d join public.projet_membres m on m.projet_id=d.projet_id and m.fonction='Élève stagiaire' and m.user_id=d.updated_by where d.path not like 'u/%' and d.updated_at > now() - interval '1 day';
