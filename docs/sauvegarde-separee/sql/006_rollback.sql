-- ============================================================================
-- NE PAS EXÉCUTER SANS ACCORD DU PROPRIÉTAIRE
-- Script PROPOSÉ, relu seulement. Jamais appliqué. À essayer d abord sur une COPIE
-- (branche Supabase ou projet de test), jamais directement en production.
-- ============================================================================
-- Retour arrière de 006 pour un projet : remplacer MON_PROJET. N efface jamais pilotage/… ni u/… (garde les copies des élèves).
-- delete from public.docs where projet_id = 'MON_PROJET' and path ~ '^c/(p[0-9]+|meta)$';
drop function if exists public.migrer_projet_v2(text);
