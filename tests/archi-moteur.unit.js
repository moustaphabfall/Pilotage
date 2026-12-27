/* Moteur de vérification (noyau sans interface) : écran / navigateur / serveur. Lancer : node tests/archi-moteur.unit.js
   Lit <script id="verifJs"> de index.html, sans navigateur. Aucun réseau : serveur et stockage sont des doubles en mémoire. */
const fs=require('fs'),path=require('path');
const h=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
function bloc(id){ const i=h.indexOf('<script id="'+id+'">'),j=h.indexOf('</script>',i); return h.slice(i+('<script id="'+id+'">').length,j); }
global.window=globalThis; new Function(bloc('verifJs'))();
const V=window.PilotageVerif;
let bad=0,n=0; const ok=(c,m)=>{ n++; if(!c){ bad++; process.exitCode=1; console.log('ECHEC : '+m); } };
let tcpt=0; const maintenant=()=>new Date(Date.UTC(2026,0,1,0,0,++tcpt)).toISOString();
async function appareil(srv,nom,extra){ extra=extra||{}; const j=[]; const alertes=[];
 const m=V.creerMoteur(Object.assign({connecteur:srv,stockage:extra.stockage||V.stockageMemoire(),auteur:nom,appareil:nom,maintenant,journal:e=>j.push(e),surAlerte:a=>alertes.push(a),genId:(()=>{let i=0;return()=>nom+'-'+(++i);})()},extra.cfg||{}));
 await m.demarrer(); m.j=j; m.alertes_=alertes; return m; }
const liste=async m=>(await m.lignesEcran()).sort((a,b)=>a.id<b.id?-1:1);
(async()=>{
 /* 0. interface du connecteur */
 { const s=V.connecteurMemoire(); ok(V.INTERFACE_CONNECTEUR.every(k=>typeof s[k]==='function'),'0 : le connecteur mémoire offre toute l’interface'); }
 /* 1. comparaison pure : ajout, modification, suppression, doublon */
 { const nav=[{id:'a',champs:{x:1},etat:'modifiee',version:3,seq:3,statut:'synchro',base:{x:1}},{id:'b',champs:{x:2},etat:'modifiee',version:1,seq:1,statut:'synchro',base:{x:2}}];
  const c=V.comparer({ecran:[{id:'a',champs:{x:9}},{id:'n',champs:{x:5}}],navigateur:nav});
  ok(c.versNavigateur.ajoutees.length===1&&c.versNavigateur.ajoutees[0].id==='n','1 ajout écran→navigateur');
  ok(c.versNavigateur.modifiees.length===1&&c.versNavigateur.modifiees[0].id==='a','1 modification simple');
  ok(c.versNavigateur.supprimees.length===1&&c.versNavigateur.supprimees[0].id==='b','1 suppression (ligne absente de l’écran)');
  ok(c.versNavigateur.ajoutees[0].proposition&&c.propositions.includes('ajout-copie')&&c.propositions.includes('suppression-retiree')&&c.propositions.includes('modification-plus-recente'),'1 règles signalées comme propositions non validées');
  const d=V.comparer({navigateur:[{id:'p',champs:{nom:'Dupont'},version:0,statut:'attente'}],serveur:[{id:'q',champs:{nom:' dupont '},version:1,seq:1,etat:'nouvelle'}],depart:0});
  ok(d.doublons.length===1&&d.doublons[0].length===2,'1 doublon repéré (signalé seulement)');
  ok(d.versServeur.ajoutees.length===1&&d.depuisServeur.ajoutees.length===1,'1 doublon : aucune fusion ni suppression automatique');
  ok(JSON.stringify(nav).includes('"x":1'),'1 comparaison pure : entrées non modifiées'); }
 /* 2. ajout / modification / suppression de bout en bout, un appareil */
 { const srv=V.connecteurMemoire(); const A=await appareil(srv,'A');
  let r=await A.apresValidation({ajouts:[{id:'t1',champs:{titre:'un'}}]});
  ok(r.localConfirme&&r.envoye&&srv.lignes.get('t1').version===1,'2 ajout : écrit en local puis envoyé (version 1)');
  r=await A.apresValidation({modifs:[{id:'t1',champs:{titre:'deux'}}]});
  ok(srv.lignes.get('t1').version===2&&srv.lignes.get('t1').champs.titre==='deux','2 modification : version 2 sur le serveur');
  r=await A.apresValidation({modifs:[{id:'t1',champs:{titre:'deux'}}]}); ok(!r.envoye&&srv.stats.ecritures===2,'2 aucun changement : aucune écriture');
  r=await A.apresValidation({suppressions:['t1']});
  ok(srv.lignes.get('t1').etat==='supprimee'&&srv.lignes.has('t1')&&(await liste(A)).length===0,'2 suppression sans effacement (ligne gardée côté serveur, retirée de l’écran)');
  ok(srv.lignes.get('t1').champs.titre==='deux','2 suppression : contenu conservé'); }
 /* 3. deux appareils, lignes différentes : combinaison sans question ; même ligne : conflit */
 { const srv=V.connecteurMemoire(); const A=await appareil(srv,'A'), B=await appareil(srv,'B');
  await A.apresValidation({ajouts:[{id:'x',champs:{v:'x0'}},{id:'y',champs:{v:'y0'}}]}); await B.chargement();
  ok((await liste(B)).length===2,'3 deux appareils : B reçoit les lignes de A au chargement');
  await A.apresValidation({modifs:[{id:'x',champs:{v:'x-A'}}]}); srv.enLigne=true;
  await B.apresValidation({modifs:[{id:'y',champs:{v:'y-B'}}]}); await B.chargement(); await A.chargement();
  const la=await liste(A), lb=await liste(B);
  ok(JSON.stringify(la.map(r=>r.champs.v))===JSON.stringify(['x-A','y-B'])&&JSON.stringify(lb.map(r=>r.champs.v))===JSON.stringify(['x-A','y-B']),'3 données différentes : combinées sans conflit');
  /* même ligne modifiée des deux côtés : B hors ligne puis A */
  srv.enLigne=false; await B.apresValidation({modifs:[{id:'x',champs:{v:'x-B'}}]}); srv.enLigne=true;
  await A.apresValidation({modifs:[{id:'x',champs:{v:'x-A2'}}]});
  const r=await B.chargement();
  ok(r.conflits.length===1&&r.conflits[0].id==='x'&&r.conflits[0].champsEnConflit.includes('v'),'3 conflit : détecté, même champ des deux côtés');
  ok(srv.lignes.get('x').champs.v==='x-A2','3 conflit : le serveur n’est pas écrasé par B');
  const lx=(await B.lignesEcran()).find(r=>r.id==='x'); ok(lx.statut==='conflit'&&lx.champs.v==='x-B','3 saisie en conflit conservée localement, marquée « en conflit »');
  ok(B.conflitsEnAttente.size===1,'3 le moteur attend la décision (aucun choix automatique)');
  /* envoi tenté : jamais par-dessus le conflit */
  await B.synchroniser(); ok(srv.lignes.get('x').champs.v==='x-A2','3 conflit non décidé : rien n’est envoyé');
  const rs=await B.resoudre('x',{choix:'fusion'}); ok(rs.ok===false&&rs.raison==='fusion-impossible','3 fusion refusée si un champ est en conflit sans valeur choisie');
  const rs2=await B.resoudre('x',{choix:'fusion',champs:{v:'x-A2+B'}}); ok(rs2.ok&&srv.lignes.get('x').champs.v==='x-A2+B'&&srv.lignes.get('x').version>=3,'3 fusion décidée par l’appelant : envoyée avec la bonne version'); }
 /* 4. decider(conflit) : garder la version serveur, saisie écartée conservée ; garder la sienne ; fusion champ par champ */
 { const srv=V.connecteurMemoire(); const A=await appareil(srv,'A');
  let appels=0; const B=await appareil(srv,'B',{cfg:{decider:async c=>{ appels++; if(c.id==='k1') return {choix:'serveur'}; if(c.id==='k2') return {choix:'local'}; if(c.id==='k3') return c.fusionProposee?{choix:'fusion'}:null; return null; }}});
  await A.apresValidation({ajouts:[{id:'k1',champs:{a:1,b:1}},{id:'k2',champs:{a:1,b:1}},{id:'k3',champs:{a:1,b:1}}]}); await B.chargement();
  srv.enLigne=false;
  await B.apresValidation({modifs:[{id:'k1',champs:{a:'B',b:1}},{id:'k2',champs:{a:'B',b:1}},{id:'k3',champs:{a:'B',b:1}}]}); srv.enLigne=true;
  await A.apresValidation({modifs:[{id:'k1',champs:{a:'A',b:1}},{id:'k2',champs:{a:'A',b:1}},{id:'k3',champs:{a:1,b:'A'}}]});
  const r=await B.chargement(); ok(appels===3&&r.conflits.length===3,'4 decider appelé une fois par conflit');
  ok(srv.lignes.get('k1').champs.a==='A'&&(await B.lignesEcran()).find(x=>x.id==='k1').champs.a==='A','4 garder la version serveur');
  ok((await B.lignesEcran()).find(x=>x.id==='k1').saisieEcartee.champs.a==='B','4 la saisie écartée est conservée, pas jetée');
  ok(srv.lignes.get('k2').champs.a==='B','4 garder sa version : envoyée sur la version à jour');
  ok(JSON.stringify(srv.lignes.get('k3').champs)===JSON.stringify({a:'B',b:'A'}),'4 fusion champ par champ');
  /* decider qui ne répond pas : conflit conservé */
  const srv2=V.connecteurMemoire(); const A2=await appareil(srv2,'A'); const B2=await appareil(srv2,'B',{cfg:{decider:async()=>{ throw new Error('annulé'); }}});
  await A2.apresValidation({ajouts:[{id:'z',champs:{a:1}}]}); await B2.chargement(); srv2.enLigne=false; await B2.apresValidation({modifs:[{id:'z',champs:{a:'B'}}]}); srv2.enLigne=true; await A2.apresValidation({modifs:[{id:'z',champs:{a:'A'}}]});
  await B2.chargement(); ok(B2.conflitsEnAttente.has('z')&&(await B2.lignesEcran()).find(x=>x.id==='z').statut==='conflit','4 decider en échec : conflit et saisie conservés'); }
 /* 5. suppression contre modification = conflit (défaut prudent 6.25) */
 { const srv=V.connecteurMemoire(); const A=await appareil(srv,'A'), B=await appareil(srv,'B'); await A.apresValidation({ajouts:[{id:'s',champs:{a:1}}]}); await B.chargement();
  srv.enLigne=false; await B.apresValidation({suppressions:['s']}); srv.enLigne=true; await A.apresValidation({modifs:[{id:'s',champs:{a:2}}]});
  const r=await B.chargement(); ok(r.conflits.length===1&&r.conflits[0].raison==='suppression-contre-modification'&&srv.lignes.get('s').etat==='modifiee','5 suppression contre modification : conflit, rien n’est supprimé'); }
 /* 6. hors ligne puis reconnexion : file rejouée une fois, ordre respecté */
 { const srv=V.connecteurMemoire(); const A=await appareil(srv,'A'); srv.enLigne=false; const ordre=[]; const o=srv.ecrire.bind(srv); srv.ecrire=(l,v,i)=>{ ordre.push(l.id+':'+l.champs.n); return o(l,v,i); };
  await A.apresValidation({ajouts:[{id:'h1',champs:{n:1}}]}); await A.apresValidation({ajouts:[{id:'h2',champs:{n:1}}]}); await A.apresValidation({modifs:[{id:'h1',champs:{n:2}}]});
  ok((await A.file()).length===3&&srv.lignes.size===0,'6 hors ligne : 3 opérations en file, rien sur le serveur');
  ok((await A.lignesEcran()).length===2,'6 hors ligne : la saisie est bien en local');
  ordre.length=0; srv.enLigne=true; const r=await A.chargement();
  ok(ordre.join(',')==='h1:1,h2:1,h1:2','6 reconnexion : ordre respecté ('+ordre.join(',')+')');
  ok((await A.file()).length===0&&srv.lignes.get('h1').champs.n===2&&srv.lignes.get('h1').version===2,'6 file vidée, h1 en version 2');
  const avant=srv.stats.ecritures; await A.chargement(); await A.surRetourReseau(); ok(srv.stats.ecritures===avant,'6 file rejouée une seule fois'); }
 /* 7. idempotence : même opération deux fois, rien de dupliqué */
 { const srv=V.connecteurMemoire(); const l={id:'i',champs:{a:1},auteur:'A'};
  const r1=await srv.ecrire(l,0,'op-X'), r2=await srv.ecrire(l,0,'op-X'); ok(r1.ok&&r2.ok&&r2.ligne.version===1&&srv.lignes.size===1&&srv.stats.ecritures===1&&srv.seq===1,'7 même identifiant d’opération rejoué : une seule écriture');
  const d1=await srv.supprimer('i',1,'op-D'), d2=await srv.supprimer('i',1,'op-D'); ok(d1.ok&&d2.ok&&srv.lignes.get('i').version===2,'7 suppression rejouée : une seule fois');
  /* réponse perdue : le moteur renvoie la même opération */
  const s2=V.connecteurMemoire(); const A=await appareil(s2,'A'); const o=s2.ecrire.bind(s2); let perdu=true; s2.ecrire=async(l,v,i)=>{ const r=await o(l,v,i); if(perdu){ perdu=false; const e=new Error('reseau'); e.code='reseau'; throw e; } return r; };
  await A.apresValidation({ajouts:[{id:'q',champs:{a:1}}]}); ok((await A.file()).length===1&&s2.lignes.get('q').version===1,'7 réponse perdue : l’opération reste en file');
  await A.synchroniser(); ok((await A.file()).length===0&&s2.lignes.get('q').version===1&&s2.stats.ecritures===1,'7 rejouée après réponse perdue : pas de doublon, pas de conflit avec soi-même'); }
 /* 8. écriture refusée par version périmée */
 { const srv=V.connecteurMemoire(); await srv.ecrire({id:'v',champs:{a:1},auteur:'X'},0,'o1'); await srv.ecrire({id:'v',champs:{a:2},auteur:'X'},1,'o2');
  const r=await srv.ecrire({id:'v',champs:{a:3},auteur:'Y'},1,'o3'); ok(r.ok===false&&r.refuse==='version'&&r.courante.version===2&&srv.lignes.get('v').champs.a===2,'8 connecteur : écriture sur version périmée refusée, rien d’écrasé');
  const r0=await srv.ecrire({id:'v',champs:{a:3},auteur:'Y'},0,'o4'); ok(r0.refuse==='version','8 création sur une ligne existante refusée');
  /* via le moteur : le serveur a bougé sans que l'appareil le sache */
  const A=await appareil(srv,'A'); await A.chargement(); srv.enLigne=false; await A.apresValidation({modifs:[{id:'v',champs:{a:'A'}}]}); srv.enLigne=true;
  await srv.ecrire({id:'v',champs:{a:'ext'},auteur:'Z'},2,'o5'); const o=srv.lirePlusRecentQue.bind(srv); srv.lirePlusRecentQue=async()=>({lignes:[],seq:srv.seq}); /* lecture aveugle : le refus doit suffire */
  const f=await A.synchroniser(); srv.lirePlusRecentQue=o; ok(f.conflits.length===1&&srv.lignes.get('v').champs.a==='ext','8 moteur : refus de version → conflit, rien d’écrasé'); }
 /* 9. IndexedDB indisponible / pleine : repli et alerte, rien de perdu */
 { const srv=V.connecteurMemoire(); const A=await appareil(srv,'A',{stockage:V.stockageMemoire({indisponible:true})});
  ok(A.repli&&A.alertes.some(a=>a.code==='stockage-local-indisponible'),'9 IndexedDB indisponible : repli mémoire + alerte');
  const r=await A.apresValidation({ajouts:[{id:'m',champs:{a:1}}]}); ok(r.ok&&(await A.lignesEcran()).length===1&&srv.lignes.has('m'),'9 la modification reste à l’écran et part en ligne');
  const pl=V.stockageMemoire(); const B=await appareil(srv,'B',{stockage:pl}); pl.o.pleine=true; const r2=await B.apresValidation({ajouts:[{id:'p',champs:{a:1}}]});
  ok(B.repli&&r2.alertes.some(a=>a.code==='stockage-local-indisponible')&&(await B.lignesEcran()).some(x=>x.id==='p')&&srv.lignes.has('p'),'9 stockage plein en cours de route : alerte, modification gardée'); }
 /* 10. chargement : ne lit que les lignes plus récentes que le point de départ */
 { const srv=V.connecteurMemoire(); const A=await appareil(srv,'A'), B=await appareil(srv,'B'); const ajouts=[]; for(let i=0;i<50;i++) ajouts.push({id:'r'+i,champs:{i}}); await A.apresValidation({ajouts});
  srv.stats.lecturesLignes=0; let r=await B.chargement(); ok(r.lues===50&&srv.stats.lecturesLignes===50,'10 premier chargement : 50 lignes lues');
  srv.stats.lecturesLignes=0; r=await B.chargement(); ok(r.lues===0&&srv.stats.lecturesLignes===0,'10 second chargement : 0 ligne lue');
  await A.apresValidation({modifs:[{id:'r3',champs:{i:'x'}}]}); srv.stats.lecturesLignes=0; r=await B.chargement(); ok(r.lues===1&&srv.stats.lecturesLignes===1,'10 une ligne modifiée : une seule lecture');
  ok(B.depart===srv.seq,'10 point de départ avancé'); }
 /* 11. abonnement : changement distant + point de départ prudent */
 { const srv=V.connecteurMemoire(); const A=await appareil(srv,'A'), B=await appareil(srv,'B'); await B.chargement(); B.sAbonner();
  await A.apresValidation({ajouts:[{id:'w',champs:{a:1}}]}); await new Promise(r=>setTimeout(r,20)); ok((await B.lignesEcran()).some(x=>x.id==='w')&&B.depart===1,'11 changement distant intégré, point de départ avancé');
  B.seDesabonner(); await srv.ecrire({id:'g1',champs:{},auteur:'Z'},0,'g1'); await srv.ecrire({id:'g2',champs:{},auteur:'Z'},0,'g2');
  await B.surChangementDistant([srv.lignes.get('g2')]); ok(B.depart===1,'11 trou de séquence : point de départ non avancé (rattrapé au chargement)');
  await B.chargement(); ok(B.depart===3&&(await B.lignesEcran()).length===3,'11 le chargement rattrape le trou');
  }
 /* 12. envoi regroupé (option) et durée de file */
 { const srv=V.connecteurMemoire(); let tache=null; const A=await appareil(srv,'A',{cfg:{options:{envoi:'regroupe'},planifier:f=>{ tache=f; return 1; }}});
  await A.apresValidation({ajouts:[{id:'g',champs:{a:1}}]}); ok(srv.lignes.size===0&&tache,'12 regroupé : rien n’est envoyé avant le délai');
  await A.apresValidation({modifs:[{id:'g',champs:{a:2}}]}); tache(); await new Promise(r=>setTimeout(r,20)); ok(srv.lignes.get('g').version===2,'12 regroupé : tout part au délai, dans l’ordre');
  const s2=V.connecteurMemoire(); s2.enLigne=false; let t=0; const B=await appareil(s2,'B',{cfg:{options:{dureeFileMs:5000},maintenant:()=>new Date(Date.UTC(2026,0,1,0,0,0)+t).toISOString()}});
  await B.apresValidation({ajouts:[{id:'o',champs:{a:1}}]}); t=10000; s2.enLigne=true; await B.synchroniser();
  const f=await B.file(); ok(f.length===1&&f[0].statut==='perimee'&&s2.lignes.size===0&&B.alertes.some(a=>a.code==='operation-perimee'),'12 file dépassée : opération marquée périmée et gardée, jamais jetée'); }
 /* 13. droits */
 { const srv=V.connecteurMemoire({droits:(a)=>a==='lire'}); const A=await appareil(srv,'A'); const r=await A.apresValidation({ajouts:[{id:'d',champs:{a:1}}]});
  ok(srv.lignes.size===0&&r.alertes.some(a=>a.code==='droits-refuses')&&(await A.file()).length===1&&(await A.lignesEcran()).length===1,'13 droits refusés : alerte, saisie conservée en local et en file'); }
 /* 14. journal sans donnée personnelle */
 { const srv=V.connecteurMemoire(); const A=await appareil(srv,'Marie Dupont'); await A.apresValidation({ajouts:[{id:'j',champs:{nom:'SECRET-CLIENT',tel:'0601020304'}}]});
  const s=JSON.stringify(A.j); ok(A.j.length>0&&!/SECRET|0601|Marie|Dupont/.test(s),'14 journal : ni champs, ni nom, ni téléphone'); }
 /* 15. fichiers + options exposées */
 { const srv=V.connecteurMemoire(); await srv.ecrireFichiers([{id:'img1',contenu:'AAA'}]); const f=await srv.lireFichiers(['img1','nope']); ok(f.length===1&&f[0].contenu==='AAA','15 fichiers : écrire/lire');
  const A=await appareil(srv,'A'); ok(A.decisionsOuvertes().length>=8&&A.options.dureeFileMs===null&&A.options.envoi==='immediat'&&A.options.doublons==='signaler','15 décisions ouvertes exposées avec défaut prudent'); }
 /* 16. 10 000 lignes en moins de 2 s */
 { const N=10000, nav=[],srvl=[],ec=[]; for(let i=0;i<N;i++){ const ch={nom:'ligne '+i,q:i%7,t:'x'.repeat(30)}; nav.push({id:'r'+i,champs:ch,version:1,seq:i+1,etat:'nouvelle',statut:'synchro',base:ch}); srvl.push({id:'r'+i,champs:ch,version:1,seq:i+1,etat:'nouvelle'}); ec.push({id:'r'+i,champs:i%100===0?Object.assign({},ch,{q:99}):ch}); }
  for(let i=0;i<300;i++){ srvl[i*3]={id:'r'+i*3,champs:{nom:'srv'},version:2,seq:N+i+1,etat:'modifiee'}; }
  const t0=Date.now(); const c=V.comparer({ecran:ec,navigateur:nav,serveur:srvl,depart:N}); const ms=Date.now()-t0;
  ok(ms<2000,'16 comparaison de 10 000 lignes en '+ms+' ms (<2000)'); ok(c.versNavigateur.modifiees.length===100&&c.depuisServeur.modifiees.length===300,'16 résultat exact sur 10 000 lignes'); console.log('  (10 000 lignes : '+ms+' ms)'); }
 console.log(n+' vérifications, '+bad+' échec(s)');
})().catch(e=>{ console.log('ERREUR',e); process.exitCode=1; });
