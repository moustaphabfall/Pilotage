# Liste de contrôle avant la démonstration

À cocher la veille, puis une dernière fois 15 minutes avant.

**L'application**
- [ ] La version publiée contient le dossier `demo/` (plans, jeu, PDF). Ouvrir l'adresse d'un plan pour vérifier qu'il s'affiche.
- [ ] Connexion en super administrateur dans le projet TEST (ou le projet prévu pour la démonstration).
- [ ] Le projet est vide de chantiers de démonstration, ou on accepte de les voir déjà là. Dans le doute : « Retirer le jeu de démonstration » puis « Charger ».
- [ ] « Charger le jeu de démonstration » fait : le message dit combien de chantiers, d'ouvrages, de pièces et de plans ont été ajoutés.
- [ ] Les 7 chantiers « Démo · … » apparaissent. Un plan s'ouvre avec ses pièces.
- [ ] L'agent IA répond (fonction serveur déployée). Sinon, préparer l'exemple et le dire d'avance.
- [ ] Onglet Finance > « Situations de travaux » : les devis « Démo » sont là, avec des situations « À vérifier » prêtes. Si la démonstration a déjà validé une situation, « Retirer » puis « Charger » remet l'état de départ.
- [ ] Profil autorisé à valider les situations et à émettre les factures.

**Mode 7 projets (bascule réelle d'un chantier à l'autre)**
- [ ] Fait la veille (de 1 à 3 minutes) : bloc « Jeu de démonstration » > « Créer les 7 chantiers de démonstration (7 projets) ».
- [ ] Le sélecteur de chantier liste les 7 projets « Démo · … ». « Tous les chantiers » affiche 7 cartes avec un avancement chacune (sinon « Actualiser »).
- [ ] Pas de projet nommé `DEMO-C1` à `DEMO-C7` sans « Démo · » dans le nom (il bloquerait l'opération).
- [ ] Après la démonstration : « Retirer les 7 chantiers de démonstration » (deux confirmations).

**Les appareils**
- [ ] Téléphone et tablette connectés, même compte, batterie pleine.
- [ ] Une photo de chantier prête dans la galerie du téléphone (pour l'exemple « prendre une photo »).
- [ ] Le téléphone a du réseau dans la salle (sinon partager la connexion).

**Les fichiers à portée de main**
- [ ] `demo/pdf/c1-residence-les-tilleuls.pdf` (lecture de plans par l'agent).
- [ ] `demo/echange/c1-residence-les-tilleuls.json` (import plugin).
- [ ] `demo/neutre/devis-situations-neutres.json` (les données d'origine des devis, si on veut les montrer).

**Le client**
- [ ] Savoir combien de chantiers il suit, ses corps d'état, et s'il émet les situations lui-même.
- [ ] Prévoir sa question « et mes vraies données ? » : le jeu est fictif et se retire en un clic.

**Après la démonstration**
- [ ] « Retirer le jeu de démonstration » si le projet doit être rendu propre.
