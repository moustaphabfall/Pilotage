-- ============================================================================
-- NE PAS EXÉCUTER SANS ACCORD DU PROPRIÉTAIRE
-- Script PROPOSÉ, relu seulement. Jamais appliqué. À essayer d abord sur une COPIE
-- (branche Supabase ou projet de test), jamais directement en production.
-- ============================================================================
-- 000 — Copie de sécurité AVANT toute modification
-- But      : garder une copie complète des données de sauvegarde (373 lignes docs, ~16 Mo, au 21/12/2026).
-- Risque   : très faible (création de tables nouvelles seulement). Prend un peu de place (~16 Mo + media).
-- Annuler  : 000_rollback.sql (supprime seulement les copies).
-- Remarque : en plus, faire une sauvegarde complète du projet depuis le tableau de bord Supabase (Database > Backups)
--            ou un pg_dump, et la télécharger HORS de Supabase.
create schema if not exists sauv_20261221;
create table sauv_20261221.docs  as table public.docs;
create table sauv_20261221.media as table public.media;
create table sauv_20261221.projets as table public.projets;
create table sauv_20261221.projet_membres as table public.projet_membres;
-- les policies et fonctions sont versionnées dans les scripts 00x_rollback.sql ; pas besoin de les copier ici.
revoke all on schema sauv_20261221 from anon, authenticated;   -- personne d autre ne lit cette copie
