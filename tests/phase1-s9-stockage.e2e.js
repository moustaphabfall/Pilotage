/* Phase 1 · S9 : persist(), estimate(), alerte de stockage (texte court, adapté à l'appareil, boutons « Compris » et « Fermer »),
   jamais avant la connexion. Vérifié à 360 et 390 px. Lancer : node tests/phase1-s9-stockage.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0,bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const UA={ios:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',android:'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36',autre:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'};
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 for(const [w,h] of [[390,844],[360,740]]){
  const c=await b.newContext({viewport:{width:w,height:h},userAgent:UA.android}); const p=await c.newPage(); await p.route(/^https?:/,r=>r.abort()); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); const T=w+' px : ';
  await p.goto(URL_); await p.waitForTimeout(2000);
  const txt=()=>p.evaluate(()=>{ const d=document.getElementById('pgStockAlerte'); return d?d.querySelector('#pgStockTxt').textContent:null; });
  /* 0. accueil (non connecté) : aucune alerte, aucune fenêtre ; connecté : l'alerte arrive */
  await p.evaluate(async()=>{ window.PILOTAGE_PROJET=undefined; window.PILOTAGE_USER=undefined; const S=navigator.storage; S.persisted=async()=>false; S.persist=async()=>false; S.estimate=async()=>({usage:10,quota:100}); await pgStockage.mesurer(); await new Promise(r=>setTimeout(r,2200)); });
  ok(await txt()===null&&await p.evaluate(()=>getComputedStyle(document.getElementById('miniPromptOverlay')).display==='none'),T+'accueil (non connecté) : aucune alerte, aucune fenêtre');
  await p.evaluate(()=>{ window.PILOTAGE_PROJET={id:'P1',nom:'x'}; window.PILOTAGE_USER={id:'u1',nom:'U'}; }); await p.waitForTimeout(2600);
  let t=await txt(); ok(t&&/s’il manque de place/.test(t)&&/Installer l’application/.test(t)&&/Been11/.test(t),T+'connecté : texte Android court et sans mot technique : '+(t||'').slice(0,90));
  ok(!/persist|quota|stockage durable|navigateur n’a pas/i.test(t||''),T+'aucun mot technique');
  ok(await p.evaluate(()=>{ const z=document.getElementById('pgStockTxt'), b=z.querySelector('b'); return !!b&&/peut effacer vos saisies/.test(b.textContent)&&!!z.querySelector('br')&&/^Pour l’éviter/.test(z.querySelector('br').nextSibling.textContent); }),T+'première phrase en gras, « Pour l’éviter » à la ligne');
  const g=await p.evaluate(()=>{ const d=document.getElementById('pgStockAlerte'), r=d.getBoundingClientRect(), bs=[...d.querySelectorAll('button')]; return {dansEcran:r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight,pasDeDefilement:document.documentElement.scrollWidth<=innerWidth,boutons:bs.map(x=>[x.textContent,Math.round(x.getBoundingClientRect().height),Math.round(x.getBoundingClientRect().width)]),phrases:(d.querySelector('#pgStockTxt').textContent.match(/[.!?](\s|$)/g)||[]).length}; });
  ok(g.dansEcran&&g.pasDeDefilement,T+'carte entièrement dans l’écran, sans défilement horizontal'); ok(g.boutons.length===2&&g.boutons.every(x=>x[1]>=44&&x[2]>=44)&&g.boutons[0][0]==='Compris'&&g.boutons[1][0]==='Fermer',T+'boutons « Compris » et « Fermer » ≥ 44 px '+JSON.stringify(g.boutons)); ok(g.phrases<=3,T+'trois phrases au plus ('+g.phrases+')');
  /* la carte ne bloque pas la page : un champ au milieu reste atteignable */
  ok(await p.evaluate(()=>{ const i=document.createElement('input'); i.style.cssText='position:fixed;left:20px;top:200px;width:200px;height:44px;z-index:99000'; document.body.appendChild(i); return document.elementFromPoint(60,222)===i; }),T+'la carte ne recouvre pas la page (champ atteignable)');
  /* Compris : ferme la carte ; elle REVIENT à chaque reconnexion (réouverture de l'application) tant que le stockage durable est refusé */
  await p.click('#pgStockOk'); ok(await txt()===null,T+'« Compris » ferme la carte');
  await p.evaluate(()=>{ pgStockage.alerter('persistance-refusee'); }); await p.waitForTimeout(300); ok(await txt()===null,T+'même session : pas de répétition dans les 10 minutes');
  await p.reload(); await p.waitForTimeout(2200); await p.evaluate(async()=>{ window.PILOTAGE_PROJET={id:'P1',nom:'x'}; window.PILOTAGE_USER={id:'u1',nom:'U'}; const S=navigator.storage; S.persisted=async()=>false; S.persist=async()=>false; S.estimate=async()=>({usage:10,quota:100}); await pgStockage.mesurer(); }); await p.waitForTimeout(2600);
  ok(!!(await txt()),T+'après reconnexion (nouvelle ouverture) : l’alerte revient');
  await p.evaluate(()=>{ pgStockage.alerter('presque-plein'); }); await p.waitForTimeout(200); t=await txt(); ok(t&&/presque pleine/.test(t),T+'mémoire presque pleine : texte simple'); await p.click('#pgStockFer'); ok(await txt()===null,T+'« Fermer » ferme');
  /* stockage plein simulé : écriture locale refusée */
  await p.evaluate(()=>{ const o=Storage.prototype.setItem; Storage.prototype.setItem=function(k,v){ if(k==='pilotage_state') throw new DOMException('quota','QuotaExceededError'); return o.call(this,k,v); }; state.tasks=[{id:'T1',quoi:'x',niveau:'RDC'}]; persist(); window.__o=o; }); await p.waitForTimeout(800); await p.evaluate(()=>{ Storage.prototype.setItem=window.__o; });
  t=await txt(); ok(t&&/mémoire de cet appareil est pleine/.test(t),T+'stockage plein simulé : alerte '+(t||'').slice(0,60));
  /* retour de persist() consigné */
  const ls=await p.evaluate(()=>JSON.parse(localStorage.getItem(pgStockage.CLE)||'null')); ok(ls&&ls.persistRetour==='refuse'&&ls.persistant===false&&ls.quota===100,T+'retour de persist() consigné avec estimate');
  ok(errs.length===0,T+'aucune erreur de page '+errs.slice(0,2)); await c.close(); }
 /* texte selon l'appareil */
 for(const [k,re] of [['ios',/Partager.*Sur l’écran d’accueil/],['android',/Installer l’application/],['autre',/icône d’installation/]]){
  const c=await b.newContext({viewport:{width:390,height:844},userAgent:UA[k]}); const p=await c.newPage(); await p.route(/^https?:/,r=>r.abort()); await p.goto(URL_); await p.waitForTimeout(1800);
  const t=await p.evaluate(()=>pgStockage.texte('persistance-refusee')); ok(re.test(t),'appareil '+k+' : '+t.slice(0,80)); await c.close(); }
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
