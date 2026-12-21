-- ============================================================================
-- NE PAS EXÉCUTER SANS ACCORD DU PROPRIÉTAIRE
-- Script PROPOSÉ, relu seulement. Jamais appliqué. À essayer d abord sur une COPIE
-- (branche Supabase ou projet de test), jamais directement en production.
-- ============================================================================
drop trigger if exists docs_bump_version_t on public.docs;
drop function if exists public.docs_bump_version();
drop index if exists public.docs_projet_path_idx;
alter table public.projets drop column if exists layout;
alter table public.docs drop column if exists version;
