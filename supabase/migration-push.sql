-- Notifications push (rappels de démarches administratives). À exécuter UNE FOIS dans l'éditeur SQL Supabase, avant de déployer la fonction « push-rappels ».
-- Principe : un abonnement = un appareil d'un utilisateur. Le navigateur n'écrit JAMAIS directement dans la table : il passe par les fonctions
-- push_abonner / push_desabonner (chacune ne touche que les lignes de l'utilisateur connecté). La lecture est limitée à ses propres lignes.
-- Le journal d'envoi n'a aucune règle d'accès : seule la clé de service (fonction serveur) y écrit, ce qui évite tout doublon.
-- Suppression du compte : les abonnements disparaissent avec lui (on delete cascade).

create table if not exists public.push_abonnements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  projet_id text not null default '',
  endpoint text not null unique check (endpoint like 'https://%' and length(endpoint) <= 1000),
  p256dh text not null check (length(p256dh) between 20 and 200),
  auth text not null check (length(auth) between 8 and 100),
  appareil text not null default '' check (length(appareil) <= 60),
  types text[] not null default array['echeance','retard'] check (types <@ array['echeance','retard']),
  actif boolean not null default true,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now(),
  dernier_envoi timestamptz
);
create index if not exists push_abonnements_user on public.push_abonnements(user_id);

create table if not exists public.push_journal (
  cle text primary key,
  projet_id text not null,
  demarche_id text not null,
  type text not null check (type in ('bientot','retard')),
  user_id uuid not null,
  envoye_le timestamptz not null default now()
);
create index if not exists push_journal_date on public.push_journal(envoye_le);

alter table public.push_abonnements enable row level security;
alter table public.push_journal enable row level security;

drop policy if exists push_abo_lire on public.push_abonnements;
create policy push_abo_lire on public.push_abonnements for select using (user_id = auth.uid());
drop policy if exists push_abo_supprimer on public.push_abonnements;
create policy push_abo_supprimer on public.push_abonnements for delete using (user_id = auth.uid());
-- aucune règle d'insertion ni de mise à jour : tout passe par les fonctions ci-dessous
revoke insert, update on public.push_abonnements from anon, authenticated;
revoke all on public.push_journal from anon, authenticated;

-- Activer / modifier les types d'un appareil (le même appareil repris par un autre compte lui est réattribué)
create or replace function public.push_abonner(p_projet text, p_endpoint text, p_p256dh text, p_auth text, p_appareil text, p_types text[], p_actif boolean default true)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t text[];
begin
  if uid is null then raise exception 'Non connecté'; end if;
  if p_projet is not null and p_projet <> '' and not exists (select 1 from public.projet_membres m where m.projet_id = p_projet and m.user_id = uid and m.actif) then
    raise exception 'Projet non autorisé';
  end if;
  select coalesce(array_agg(distinct x), array[]::text[]) into t from unnest(coalesce(p_types, array[]::text[])) x where x in ('echeance','retard');
  insert into public.push_abonnements(user_id, projet_id, endpoint, p256dh, auth, appareil, types, actif)
  values (uid, coalesce(p_projet,''), p_endpoint, p_p256dh, p_auth, left(coalesce(p_appareil,''), 60), t, coalesce(p_actif, true))
  on conflict (endpoint) do update set user_id = uid, projet_id = excluded.projet_id, p256dh = excluded.p256dh, auth = excluded.auth,
    appareil = excluded.appareil, types = excluded.types, actif = excluded.actif, maj_le = now();
end $$;

-- Désactivation en un clic : l'abonnement est supprimé
create or replace function public.push_desabonner(p_endpoint text)
returns void language sql security definer set search_path = public as $$
  delete from public.push_abonnements where endpoint = p_endpoint and user_id = auth.uid();
$$;

-- Désinscription complète de l'utilisateur (tous ses appareils)
create or replace function public.push_desabonner_tout()
returns void language sql security definer set search_path = public as $$
  delete from public.push_abonnements where user_id = auth.uid();
$$;

-- Ménage du journal (à lancer de temps en temps ; la fonction serveur le fait aussi)
create or replace function public.push_nettoyer() returns void language sql security definer set search_path = public as $$
  delete from public.push_journal where envoye_le < now() - interval '60 days';
$$;
revoke all on function public.push_nettoyer() from anon, authenticated;

grant execute on function public.push_abonner(text, text, text, text, text, text[], boolean) to authenticated;
grant execute on function public.push_desabonner(text) to authenticated;
grant execute on function public.push_desabonner_tout() to authenticated;
