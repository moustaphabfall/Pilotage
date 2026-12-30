/* S45 · Contrat d'événements et moteur factice de l'indicateur de synchronisation.
   Module PUR : aucun réseau, aucun DOM, aucune écriture. Utilisable dans le navigateur (window.SyncEtats) et sous Node.
   La liste des 19 états est PROVISOIRE [hypothèse] : à confirmer avec la maquette du propriétaire (voir rapport phase 6). */
(function(root,f){ var m=f(); if(typeof module==='object'&&module.exports) module.exports=m; else root.SyncEtats=m; })(this,function(){
  'use strict';

  /* niveau : ok (vert) · pending (ambre) · ko (rouge) · off (gris) — mêmes quatre niveaux que l'ancienne pastille */
  var ETATS=[
    {cle:'init',            niveau:'off',     texte:'Initialisation…'},
    {cle:'a-jour',          niveau:'ok',      texte:'Synchronisé'},
    {cle:'envoi',           niveau:'pending', texte:'Envoi en cours…'},
    {cle:'attente',         niveau:'pending', texte:'Modifications en attente d’envoi'},
    {cle:'reception',       niveau:'pending', texte:'Mise à jour reçue…'},
    {cle:'hors-ligne',      niveau:'ko',      texte:'Hors connexion : modifications gardées sur l’appareil'},
    {cle:'reconnexion',     niveau:'pending', texte:'Reconnexion…'},
    {cle:'lent',            niveau:'pending', texte:'Connexion lente'},
    {cle:'erreur-envoi',    niveau:'ko',      texte:'Envoi impossible : nouvel essai automatique'},
    {cle:'conflit',         niveau:'ko',      texte:'Conflit : une personne a modifié la même donnée'},
    {cle:'pause',           niveau:'ko',      texte:'Synchronisation en pause'},
    {cle:'chargement-incomplet', niveau:'ko', texte:'Chargement en ligne incomplet'},
    {cle:'stockage-plein',  niveau:'ko',      texte:'Stockage local plein'},
    {cle:'session-expiree', niveau:'ko',      texte:'Session expirée : reconnectez-vous'},
    {cle:'droits-refuses',  niveau:'ko',      texte:'Droits insuffisants pour enregistrer'},
    {cle:'lecture-seule',   niveau:'off',     texte:'Lecture seule'},
    {cle:'restauration',    niveau:'pending', texte:'Restauration en cours…'},
    {cle:'copie-secours',   niveau:'ok',      texte:'Copie de secours créée'},
    {cle:'desactive',       niveau:'off',     texte:'Synchronisation désactivée'}
  ];
  var PAR_CLE={}; ETATS.forEach(function(e,i){ e.rang=i+1; PAR_CLE[e.cle]=e; });

  /* Contrat d'événements : { type, ...détails }. Chaque type mène à un état, sauf « effacer » qui revient à l'état de base. */
  var VERS={
    'charge-debut':'init', 'charge-ok':'a-jour', 'charge-incomplet':'chargement-incomplet',
    'modif-locale':'attente', 'envoi-debut':'envoi', 'envoi-ok':'a-jour', 'envoi-echec':'erreur-envoi',
    'distant-recu':'reception', 'distant-applique':'a-jour',
    'reseau-perdu':'hors-ligne', 'reseau-retour':'reconnexion', 'reseau-lent':'lent',
    'conflit':'conflit', 'conflit-resolu':'a-jour',
    'pause':'pause', 'reprise':'reconnexion',
    'stockage-plein':'stockage-plein', 'session-expiree':'session-expiree', 'droits-refuses':'droits-refuses',
    'lecture-seule':'lecture-seule', 'restauration-debut':'restauration', 'restauration-fin':'a-jour',
    'copie-secours':'copie-secours', 'desactiver':'desactive', 'activer':'init'
  };
  var TYPES=Object.keys(VERS);

  function initial(){ return {etat:'init', niveau:'off', texte:ETATS[0].texte, detail:'', charge:null, compteurAttente:0, journal:[]}; }

  /* réduction pure : renvoie un NOUVEL objet, ne modifie jamais l'ancien */
  function reduire(s,ev,optJournalMax){
    var max=optJournalMax||50;
    if(!ev||!VERS.hasOwnProperty(ev.type)) return s;   /* événement inconnu : ignoré, jamais d'exception */
    /* un état « verrouillant » ne se lève que par son événement de sortie */
    if(s.etat==='desactive'&&ev.type!=='activer') return s;
    if(s.etat==='pause'&&ev.type!=='reprise'&&ev.type!=='desactiver') return s;
    if(s.etat==='lecture-seule'&&ev.type!=='activer'&&ev.type!=='desactiver') return s;
    var cle=VERS[ev.type], e=PAR_CLE[cle];
    var n=s.compteurAttente;
    if(ev.type==='modif-locale') n=n+1; else if(ev.type==='envoi-ok'||ev.type==='conflit-resolu'||ev.type==='restauration-fin') n=0;
    /* un envoi réussi alors que d'autres saisies sont arrivées entre-temps reste « en attente » */
    if(ev.type==='envoi-ok'&&ev.reste>0){ cle='attente'; e=PAR_CLE[cle]; n=ev.reste; }
    var j=s.journal.concat([{type:ev.type,etat:cle,detail:ev.detail||''}]); if(j.length>max) j=j.slice(j.length-max);
    return {etat:cle, niveau:e.niveau, texte:e.texte, detail:ev.detail||'', charge:ev.charge||null, compteurAttente:n, journal:j};
  }

  /* moteur factice : rejoue une suite d'événements sans réseau et rend la trace complète */
  function rejouer(evenements,optJournalMax){
    var s=initial(), trace=[s.etat];
    (evenements||[]).forEach(function(ev){ s=reduire(s,ev,optJournalMax); trace.push(s.etat); });
    return {etatFinal:s, trace:trace};
  }

  /* chemin d'événements le plus court qui atteint chaque état depuis l'initial (sert aux tests et à la galerie des 19 états) */
  function scenarioPour(cle){
    var T={'init':[],'a-jour':[{type:'charge-ok'}],'envoi':[{type:'charge-ok'},{type:'modif-locale'},{type:'envoi-debut'}],
      'attente':[{type:'charge-ok'},{type:'modif-locale'}],'reception':[{type:'charge-ok'},{type:'distant-recu'}],
      'hors-ligne':[{type:'charge-ok'},{type:'reseau-perdu'}],'reconnexion':[{type:'charge-ok'},{type:'reseau-perdu'},{type:'reseau-retour'}],
      'lent':[{type:'charge-ok'},{type:'reseau-lent'}],'erreur-envoi':[{type:'charge-ok'},{type:'modif-locale'},{type:'envoi-debut'},{type:'envoi-echec',detail:'503'}],
      'conflit':[{type:'charge-ok'},{type:'modif-locale'},{type:'conflit'}],'pause':[{type:'charge-ok'},{type:'pause'}],
      'chargement-incomplet':[{type:'charge-incomplet'}],'stockage-plein':[{type:'charge-ok'},{type:'stockage-plein'}],
      'session-expiree':[{type:'charge-ok'},{type:'session-expiree'}],'droits-refuses':[{type:'charge-ok'},{type:'droits-refuses'}],
      'lecture-seule':[{type:'charge-ok'},{type:'lecture-seule'}],'restauration':[{type:'charge-ok'},{type:'restauration-debut'}],
      'copie-secours':[{type:'charge-ok'},{type:'copie-secours'}],'desactive':[{type:'desactiver'}]};
    return T[cle]||null;
  }

  return {ETATS:ETATS, TYPES:TYPES, etat:function(c){ return PAR_CLE[c]||null; }, initial:initial, reduire:reduire, rejouer:rejouer, scenarioPour:scenarioPour};
});
