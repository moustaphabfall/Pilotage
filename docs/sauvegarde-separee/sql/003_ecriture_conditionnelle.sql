-- ============================================================================
-- NE PAS EXÉCUTER SANS ACCORD DU PROPRIÉTAIRE
-- Script PROPOSÉ, relu seulement. Jamais appliqué. À essayer d abord sur une COPIE
-- (branche Supabase ou projet de test), jamais directement en production.
-- ============================================================================
-- 003 — Écriture conditionnelle ATOMIQUE (compare-and-set) : « écris seulement si la version en base est celle que j attendais »
-- But      : remplacer « lire meta puis écrire » (non atomique) par un seul appel serveur qui, dans UNE transaction,
--            vérifie les versions attendues puis écrit TOUTES les lignes (morceaux + meta), ou n écrit RIEN.
-- Sécurité : SECURITY INVOKER (par défaut) : les règles RLS de l utilisateur s appliquent à chaque ligne. Aucun contournement.
-- Risque   : faible. Fonctions NOUVELLES, appelées seulement par le nouveau client. Rien n existant n est modifié.
-- Annuler  : 003_rollback.sql
--
-- p_ecritures : tableau JSON [{ "path": "u/<uid>/p0", "attendu": 3, "data": {...}, "suppr": false }, ...]
--   attendu = version lue par le client ; 0 = « la ligne ne doit pas exister encore ».
-- Retour    : {"ok":true,"versions":{"<path>":<nouvelle version>}}  ou  {"ok":false,"conflit":"<path>","version":<version en base>}
create or replace function public.docs_cas(p_projet text, p_ecritures jsonb)
returns jsonb language plpgsql set search_path = public as $$
declare
  e jsonb; v bigint; res jsonb := '{}'::jsonb; nv bigint; n int;
begin
  if jsonb_typeof(p_ecritures) <> 'array' or jsonb_array_length(p_ecritures) = 0 or jsonb_array_length(p_ecritures) > 200 then
    raise exception 'ecritures invalides';
  end if;
  -- 1) verrouille les lignes visées dans un ordre fixe (évite les blocages croisés) puis vérifie les versions
  for e in select x from jsonb_array_elements(p_ecritures) x order by x->>'path' loop
    select d.version into v from public.docs d where d.projet_id = p_projet and d.path = e->>'path' for update;
    if not found then v := 0; end if;
    if v <> coalesce((e->>'attendu')::bigint, -1) then
      return jsonb_build_object('ok', false, 'conflit', e->>'path', 'version', v);
    end if;
  end loop;
  -- 2) écrit tout (une erreur de règle d accès annule toute la transaction : rien d à moitié écrit)
  for e in select x from jsonb_array_elements(p_ecritures) x order by x->>'path' loop
    if coalesce((e->>'suppr')::boolean, false) then
      -- suppression = pierre tombale (garde la trace, la veille la voit) ; ménage plus tard
      insert into public.docs(projet_id, path, data) values (p_projet, e->>'path', '{"_suppr":true}'::jsonb)
        on conflict (projet_id, path) do update set data = '{"_suppr":true}'::jsonb
        returning version into nv;
    else
      insert into public.docs(projet_id, path, data) values (p_projet, e->>'path', e->'data')
        on conflict (projet_id, path) do update set data = excluded.data
        returning version into nv;
    end if;
    res := res || jsonb_build_object(e->>'path', nv);
  end loop;
  return jsonb_build_object('ok', true, 'versions', res);
end $$;
revoke all on function public.docs_cas(text, jsonb) from public, anon;
grant execute on function public.docs_cas(text, jsonb) to authenticated;

-- Liste légère des versions d un projet (pour la veille toutes les 30 s : quelques octets par ligne, sans le contenu)
create or replace function public.docs_versions(p_projet text, p_prefixe text default '')
returns table(path text, version bigint, updated_at timestamptz, updated_by uuid)
language sql stable set search_path = public as $$
  select d.path, d.version, d.updated_at, d.updated_by from public.docs d
  where d.projet_id = p_projet and d.path like p_prefixe || '%' and d.path ~ '(^|/)meta$'
$$;
revoke all on function public.docs_versions(text, text) from public, anon;
grant execute on function public.docs_versions(text, text) to authenticated;
