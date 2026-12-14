/* SERVEUR EN LIGNE : c'est le SEUL endroit où se trouvent l'adresse du serveur et la clé publique. Pour changer de serveur, modifier uniquement `url` et `anonKey` ci-dessous (aucune autre valeur n'est écrite dans index.html). La version en ligne est la seule source de vérité. */
/* À renseigner : Supabase → Project Settings → API (URL du projet + clé « anon / publishable »). La clé anon est publique par conception ; l'accès est protégé par les règles RLS de supabase/schema.sql. */
window.PILOTAGE_CONFIG = {
  url: 'https://mejwjoyumcuxvaqfooxq.supabase.co',      // ex. https://xxxxxxxx.supabase.co
  anonKey: 'sb_publishable_vj5RIBOrB4SgMGf00bOmyg_B4rvR4aZ'   // ex. eyJhbGciOi... ou sb_publishable_...
};
/* Hébergements proposés : chaque fournisseur est actif s'il est configuré. backend:'supabase'|'sharepoint' force un choix ; sans backend, l'application propose la liste.
   Microsoft 365 / SharePoint : enregistrer UNE FOIS l'application chez Microsoft (Entra ID → Inscriptions d'applications → « Application monopage », URI de redirection = l'adresse de l'application), puis coller l'ID de l'application ici. */
window.PILOTAGE_CONFIG.msClientId = '8c2f5e1a-445b-41dd-800c-60957f3d4add';      // ex. 00000000-0000-0000-0000-000000000000
// window.PILOTAGE_CONFIG.backend = 'supabase';
window.PILOTAGE_CONFIG.inactiviteMin = 30;   // déconnexion automatique après N minutes sans activité (5 minimum)
/* Notifications push : clé PUBLIQUE VAPID (celle qui accompagne la clé privée enregistrée dans les secrets du serveur). Vide = notifications push non proposées. */
window.PILOTAGE_CONFIG.vapidPublic = '';
/* Fonctionnalités : le module Démarches administratives est masqué par défaut (mettre true pour le réactiver ; les données déjà saisies sont conservées). */
window.PILOTAGE_CONFIG.fonctions = { demarches: false };
/* Vérification de l'appareil par e-mail à la reconnexion : désactivée sur demande du propriétaire (mettre true pour la réactiver : un lien est alors envoyé à chaque nouvel appareil ou appareil oublié). */
window.PILOTAGE_CONFIG.verifAppareil = false;
