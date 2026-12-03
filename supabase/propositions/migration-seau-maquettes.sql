-- PROPOSITION — NON EXÉCUTÉE. Ne rien lancer sans l'accord du propriétaire.
-- Seau de stockage « maquettes » pour les gros fichiers (maquettes IFC / DWFX, documents lourds) à la place de la table « media ».
--
-- Pourquoi : dans la table « media », un fichier de 100 Mo occupe environ 133 Mo de base (base64) ; la base gratuite est de 500 Mo pour TOUTES les données du projet.
-- Un seau de stockage garde le fichier en binaire (100 Mo = 100 Mo), dans le quota de stockage (1 Go en offre gratuite), pas dans celui de la base.
-- Limite à connaître : en offre gratuite, un objet du seau ne peut pas dépasser 50 Mo. Le code découpe déjà chaque fichier en morceaux de 8 Mo : un fichier de 100 Mo passe donc.
-- (Chiffres relevés dans des extraits de la documentation Supabase, voir le rapport ; non vérifiés sur les pages officielles, inaccessibles depuis la session de développement.)
--
-- Activation côté application, après exécution de ce script : fonctions.stockageSeau = true dans config.js (désactivé par défaut). Aucun fichier existant n'est déplacé : les anciens fichiers restent lus dans la table.

insert into storage.buckets (id, name, public, file_size_limit)
values ('maquettes', 'maquettes', false, 52428800)   -- 50 Mo par objet (plafond de l'offre gratuite) ; à relever sur une offre payante
on conflict (id) do nothing;

-- Chemins écrits par l'application : <identifiant du projet>/c_<empreinte>_<taille>_<n> (morceaux) et <identifiant du projet>/m_<empreinte> (manifeste).
-- Mêmes rôles que la table « docs » (voir schema.sql : fonction public.pg_role()). À durcir si le modèle de droits du projet (appartenance au projet) doit aussi s'appliquer ici.
create policy maquettes_lecture on storage.objects for select
  using (bucket_id = 'maquettes' and public.pg_role() is not null);
create policy maquettes_ecriture on storage.objects for insert
  with check (bucket_id = 'maquettes' and public.pg_role() in ('admin', 'editeur'));
create policy maquettes_maj on storage.objects for update
  using (bucket_id = 'maquettes' and public.pg_role() in ('admin', 'editeur'))
  with check (bucket_id = 'maquettes' and public.pg_role() in ('admin', 'editeur'));
create policy maquettes_suppression on storage.objects for delete
  using (bucket_id = 'maquettes' and public.pg_role() in ('admin', 'editeur'));
