-- ============================================================================
-- NE PAS EXÉCUTER SANS ACCORD DU PROPRIÉTAIRE
-- Script PROPOSÉ, relu seulement. Jamais appliqué. À essayer d abord sur une COPIE
-- (branche Supabase ou projet de test), jamais directement en production.
-- ============================================================================
-- Remet les règles d origine relevées en production (pg_policies, 21/12/2026).
drop policy if exists docs_read   on public.docs;
drop policy if exists docs_write  on public.docs;
drop policy if exists docs_update on public.docs;
drop policy if exists docs_delete on public.docs;
create policy docs_read   on public.docs for select to public using (pg_proj_role(projet_id) is not null);
create policy docs_write  on public.docs for insert to public with check (pg_proj_role(projet_id) = any (array['admin','editeur']));
create policy docs_update on public.docs for update to public using (pg_proj_role(projet_id) = any (array['admin','editeur'])) with check (pg_proj_role(projet_id) = any (array['admin','editeur']));
create policy docs_delete on public.docs for delete to public using (pg_proj_role(projet_id) = any (array['admin','editeur']));
