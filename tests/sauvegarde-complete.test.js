/* S17 : aller-retour 100 % des clés et des fichiers. Lancer : node tests/sauvegarde-complete.test.js (aucun réseau) */
const S=require('../lib/sauvegarde-complete.js'); let n=0,bad=0; const ok=(c,m)=>{n++; if(!c){bad++;console.error('ECHEC : '+m);} else console.log('ok : '+m);};
const crypto=require('crypto');
const fichiers={}; const ajout=(id,oct)=>{ fichiers[id]=oct; return {id,name:id+'.bin',type:'application/octet-stream',size:oct.length}; };
const etat={}; for(let i=0;i<56;i++) etat['cle'+i]=i%3?{a:i,liste:[i,'x',null,true],o:{z:1,a:2}}:'valeur '+i;
etat.tasks=[{id:'T1',quoi:'Dalle',photos:[]}]; etat.ged=[{id:'G1',fichier:ajout('f1',crypto.randomBytes(5000))},{id:'G2',fichier:ajout('f2',crypto.randomBytes(1))},{id:'G3',fichier:ajout('m:gros',crypto.randomBytes(200000))}];
etat.doublon=[{fichier:{id:'f1',name:'f1.bin',type:'',size:5000}}]; etat.integre={data:'data:text/plain;base64,QQ==',name:'a.txt',size:1};
const lecteur=async id=>fichiers[id]?{ok:true,blob:async()=>new Blob([fichiers[id]])}:{ok:false};
(async()=>{
 const L=S.collecterRenvois(etat); ok(L.length===3,'3 pièces distinctes repérées (doublon compté une fois, fichier intégré exclu)');
 const a=await S.construire(etat,lecteur,{date:'2026-12-30T00:00:00Z'}); ok(a.compteurs.pieces===3&&a.compteurs.manquantes===0,'3 pièces incluses, 0 manquante');
 ok(/^Sauvegarde complète/.test(S.message(a)),'message « complète » seulement quand tout est inclus');
 const rel=JSON.parse(JSON.stringify(a)); const v=await S.verifier(rel); ok(v.ok,'archive relue vérifiée (compteurs, somme état, somme pièces)');
 const magasin={}, deposer=async(b,m)=>{ const id='nouveau-'+Object.keys(magasin).length; magasin[id]=Buffer.from(await b.arrayBuffer()); return {id}; };
 const r=await S.restaurer(rel,deposer); ok(r.ok&&r.deposees===3,'restauration : 3 pièces déposées dans un magasin vierge');
 const inv={}; Object.keys(r.table).forEach(k=>inv[r.table[k]]=k);
 ok(Object.keys(r.etat).length===Object.keys(etat).length,'100 % des clés ('+Object.keys(etat).length+') présentes après restauration');
 ok(S.sommeEtat(S.reecrire(r.etat,inv))===S.sommeEtat(etat),'état identique à l’original (somme égale) une fois les identifiants remis');
 ok(Object.keys(r.table).every(k=>Buffer.compare(magasin[r.table[k]],fichiers[k])===0),'100 % des fichiers identiques octet pour octet');
 ok(r.etat.ged[0].fichier.id==='nouveau-0'&&r.etat.doublon[0].fichier.id==='nouveau-0','renvois réécrits partout, y compris le doublon');
 ok(JSON.stringify(etat).includes('"f1"'),'état d’origine non modifié par la restauration');
 /* défauts */
 const manque=await S.construire(etat,async id=>id==='f2'?{ok:false}:lecteur(id)); ok(manque.compteurs.manquantes===1&&manque.manquantes[0].raison==='illisible','pièce illisible : listée, pas omise');
 ok(/INCOMPLÈTE/.test(S.message(manque))&&/f2/.test(S.message(manque)),'message « INCOMPLÈTE » avec le nom du fichier manquant');
 ok((await S.verifier(JSON.parse(JSON.stringify(manque)))).ok,'archive incomplète reste cohérente (vérifiable)');
 const lim=await S.construire(etat,lecteur,{limiteOctets:1000}); ok(lim.manquantes.some(m=>m.raison==='limite'),'au-delà de la limite : signalé « limite »');
 const tr=JSON.parse(JSON.stringify(a)); tr.etat.cle1='modifié'; ok(!(await S.verifier(tr)).ok,'état modifié : détecté');
 const tp=JSON.parse(JSON.stringify(a)); tp.pieces[0].b64=tp.pieces[0].b64.slice(0,-8); ok(!(await S.verifier(tp)).ok,'pièce tronquée : détectée');
 const re=await S.restaurer(tp,deposer); ok(!re.ok&&!re.etat,'restauration refusée si archive altérée (rien déposé)');
 ok(!(await S.verifier({format:'autre'})).ok&&!(await S.verifier(null)).ok,'fichier étranger ou nul refusé');
 const echec=await S.restaurer(rel,async()=>{ throw new Error('x'); }); ok(!echec.ok&&echec.echecs.length===3,'dépôt en échec : 3 échecs signalés, pas de succès affiché');
 console.log(n-bad+'/'+n+' ok'); process.exit(bad?1:0); })();
