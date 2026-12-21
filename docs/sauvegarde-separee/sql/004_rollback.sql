-- ============================================================================
-- NE PAS EXÉCUTER SANS ACCORD DU PROPRIÉTAIRE
-- Script PROPOSÉ, relu seulement. Jamais appliqué. À essayer d abord sur une COPIE
-- (branche Supabase ou projet de test), jamais directement en production.
-- ============================================================================
drop policy if exists docs_u_upd  on public.docs;
drop policy if exists docs_u_ins  on public.docs;
drop policy if exists docs_u_read on public.docs;
