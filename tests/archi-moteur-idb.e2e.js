/* Moteur de vérification : stockage IndexedDB réel (Chromium), sur une page minimale. Aucun réseau, serveur = double en mémoire.
   Lancer : node tests/archi-moteur-idb.e2e.js   (playwright et chromium requis) */
const {chromium}=require('playwright'); const fs=require('fs'),path=require('path');
const h=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const i=h.indexOf('<script id="verifJs">'),j=h.indexOf('</script>',i); const code=h.slice(i+'<script id="verifJs">'.length,j);
let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; process.exitCode=1; console.error('ECHEC : '+m); } };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']}); const p=await b.newPage();
 await p.route('**/*',r=>r.request().url().startsWith('https://essai.local/')?r.fulfill({contentType:'text/html',body:'<html><body>essai</body></html>'}):r.abort());
 await p.goto('https://essai.local/'); await p.addScriptTag({content:code});
 const r1=await p.evaluate(async()=>{ const V=PilotageVerif; const srv=V.connecteurMemoire(); const st=V.stockageIndexedDB({nom:'t-'+Math.random()});
  const m=V.creerMoteur({connecteur:srv,stockage:st,auteur:'A',appareil:'A'}); await m.demarrer(); srv.enLigne=false;
  await m.apresValidation({ajouts:[{id:'a',champs:{x:1}},{id:'b',champs:{x:2}}]}); await m.apresValidation({modifs:[{id:'a',champs:{x:3}}]});
  const file=(await m.file()).map(o=>o.id+':'+o.ligne.champs.x); const repli=m.repli;
  const st2=V.stockageIndexedDB({nom:st._nom}); return {file,repli,nom:null}; });
 ok(!r1.repli&&r1.file.join()==='a:1,b:2,a:3','IndexedDB réel : file persistante en ordre ('+r1.file+')');
 /* persistance : rouvrir la même base après « redémarrage » et rejouer la file une fois */
 const r2=await p.evaluate(async()=>{ const V=PilotageVerif; const nom='persist-'+Math.random(); const srv=V.connecteurMemoire();
  let m=V.creerMoteur({connecteur:srv,stockage:V.stockageIndexedDB({nom}),auteur:'A',appareil:'A'}); await m.demarrer(); srv.enLigne=false; await m.apresValidation({ajouts:[{id:'a',champs:{x:1}}]});
  m=V.creerMoteur({connecteur:srv,stockage:V.stockageIndexedDB({nom}),auteur:'A',appareil:'A'}); await m.demarrer(); const avant=(await m.file()).length, ecran=(await m.lignesEcran()).length;
  srv.enLigne=true; await m.chargement(); await m.chargement(); return {avant,ecran,apres:(await m.file()).length,srv:srv.lignes.size,ecr:srv.stats.ecritures,depart:m.depart}; });
 ok(r2.avant===1&&r2.ecran===1&&r2.apres===0&&r2.srv===1&&r2.ecr===1,'IndexedDB réel : file et saisie retrouvées après redémarrage, rejouées une seule fois '+JSON.stringify(r2));
 const r3=await p.evaluate(async()=>{ const V=PilotageVerif; const srv=V.connecteurMemoire(); const m=V.creerMoteur({connecteur:srv,stockage:V.stockageIndexedDB({idb:null}),auteur:'A',appareil:'A'}); const o=window.indexedDB; await m.demarrer(); return {repli:m.repli,al:m.alertes.map(a=>a.code)}; });
 ok(r3.repli&&r3.al.includes('stockage-local-indisponible'),'IndexedDB absent : repli et alerte');
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)');
})().catch(e=>{ console.error(e); process.exitCode=1; });
