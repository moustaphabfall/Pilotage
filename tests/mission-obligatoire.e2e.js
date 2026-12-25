/* Mission à renseigner (menu Ingénierie) : plus de « Mission ? », mention « Mission à renseigner » sous le client,
   rappel au clic (Renseigner maintenant / Plus tard / Fermer, projet jamais bloqué, une fois par projet et par session),
   rappel au démarrage pour le projet courant, création sans mission autorisée (choix facultatif), projets munis d'une mission inchangés.
   Lancer : node tests/mission-obligatoire.e2e.js   (SHOTS=dossier pour les captures) */
const {chromium}=require('playwright'); const S=require('./_faux-serveur.js');
let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } else console.log('ok : '+m); };
const att=ms=>new Promise(r=>setTimeout(r,ms));
async function jusque(f,ms){ const t0=Date.now(); while(Date.now()-t0<ms){ try{ if(await f()) return true; }catch(e){} await att(250); } return false; }
const SHOTS=process.env.SHOTS||'';
const base0=()=>{ const base=S.creerBase(); base.projets=[{id:'P1',nom:'TEST',type:'bureau_etudes'},{id:'P4',nom:'BA',type:'bureau_etudes'},{id:'P5',nom:'ZED',type:'bureau_etudes'},{id:'P6',nom:'QQ',type:'bureau_etudes'},{id:'P7',nom:'JO',type:'entreprise_generale'}]; base.users.A.md={missions:{P5:['conception']},clients:{P5:'I2B'}}; return base; };
const tout=async p=>{ for(let i=0;i<5;i++){ const k=await p.evaluate(()=>{ const x=document.querySelector('#pjBar .pj-cl[aria-expanded="false"]'); if(x) x.click(); return !!x; }); if(!k) break; await att(250); } };
/* le changement de projet de l'adaptateur écrit pg_projet puis recharge : on garde la trace des ouvertures demandées */
const SPY=c=>c.addInitScript(()=>{ try{ const o=Storage.prototype.setItem; Storage.prototype.setItem=function(k,v){ if(k==='pg_projet'&&this===window.localStorage){ const l=JSON.parse(sessionStorage.getItem('swlog')||'[]'); l.push(v); o.call(sessionStorage,'swlog',JSON.stringify(l)); } return o.call(this,k,v); }; setInterval(()=>{ const m=(window.__majProfil||[]).slice(-1)[0]; if(m) sessionStorage.setItem('majlog',JSON.stringify(m)); },50); }catch(_){} });
const sw=p=>p.evaluate(()=>JSON.parse(sessionStorage.getItem('swlog')||'[]').filter(x=>x!=='P1'));
const ouvre=async(p,id)=>jusque(async()=>(await sw(p)).includes(id),20000);
(async()=>{
 const {srv,url}=await S.serveur(); const b=await chromium.launch({args:['--no-sandbox']});
 for(const [w,h] of [[360,800],[390,844],[600,900],[820,900],[1024,800],[1180,900],[844,390]]){
  const ctx=await b.newContext({viewport:{width:w,height:h},serviceWorkers:'block'}); await SPY(ctx); const A=await S.ouvrirClient(b,base0(),url,'A',{ctx}); const p=A.page; const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
  const menu=async()=>{ if(w<900){ await att(800); await p.evaluate(()=>{ const m=document.getElementById('tabMenu'); if(m&&!m.classList.contains('open')) toggleTabMenu(); }); await att(700); } };
  /* 1. démarrage : le projet courant (TEST) n'a pas de mission → rappel une fois */
  ok(await jusque(()=>p.evaluate(()=>!!document.querySelector('#pjPop[data-rappel="P1"]')),30000),w+' : rappel au démarrage pour le projet courant sans mission');
  { const o=await p.evaluate(()=>{ const d=document.getElementById('pjPop'), r=d.getBoundingClientRect(); return {t:d.innerText,lat:r.left>=0&&r.right<=innerWidth,bas:r.bottom<=innerHeight,h:[...d.querySelectorAll('button')].map(x=>x.getBoundingClientRect().height),sw:document.documentElement.scrollWidth}; });
    ok(/Mission non renseignée/i.test(o.t)&&/Cette mission n’est pas encore renseignée\./i.test(o.t)&&/Renseigner maintenant/i.test(o.t)&&/Plus tard/i.test(o.t)&&/Fermer/i.test(o.t),w+' : titre, phrase et boutons du rappel');
    ok(o.h.length===3&&o.h.every(x=>x>=43.5),w+' : cibles ≥ 44 px '+o.h); ok(o.lat&&o.sw<=w,w+' : rappel dans l’écran, sans débordement ('+o.sw+')'); ok(o.bas||h<500,w+' : rappel visible en hauteur'); }
  await p.click('#pjPop [data-rfermer]'); ok(!await p.$('#pjPop'),w+' : Fermer ferme le rappel'); await att(2500); ok(!await p.$('#pjPop'),w+' : le rappel du démarrage ne revient pas');
  ok(!(await sw(p)).length,w+' : aucune bascule de projet');
  /* 2. menu */
  await menu();
  await tout(p); await att(500); await menu();
  const t=await p.evaluate(()=>document.getElementById('pjBar').innerText);
  ok(!/Mission \?/.test(t)&&!await p.$('#pjBar .pj-mt'),w+' : plus de « Mission ? » ni de pastille');
  ok(/Mission à renseigner/.test(t),w+' : mention « Mission à renseigner »');
  ok(await p.evaluate(()=>['P1','P4','P6'].every(id=>{ const e=document.querySelector('#pjBar [data-pj="'+id+'"]'); return e&&e.dataset.nomis==='1'&&e.closest('.pj-grp').querySelector('.pj-met.pj-miss'); })&&!document.querySelector('#pjBar [data-pj="P5"][data-nomis]')),w+' : projets sans mission marqués ; ZED (mission) non');
  { const c=await p.evaluate(()=>{ const m=document.querySelector('#pjBar .pj-met.pj-miss'); const cs=getComputedStyle(m); return {fs:parseFloat(cs.fontSize),st:cs.fontStyle,sw:document.documentElement.scrollWidth,h:document.querySelector('#pjBar [data-pj="P4"]').getBoundingClientRect().height}; });
    ok(c.fs>=12&&c.st==='normal',w+' : mention lisible, texte simple ('+c.fs+'px '+c.st+')'); ok(c.sw<=w,w+' : menu sans débordement'); }
  if(SHOTS&&(w===390||w===1180)) await p.screenshot({path:SHOTS+'/mission-obligatoire-menu-'+w+'.png'});
  /* 3. clic sur un projet sans mission : rappel, projet non ouvert */
  await p.click('#pjBar [data-pj="P4"]'); await att(500);
  ok(!!await p.$('#pjPop[data-rappel="P4"]'),w+' : clic sur BA (sans mission) → rappel'); ok(!(await sw(p)).length,w+' : BA n’est pas ouvert tant qu’on n’a pas répondu');
  if(SHOTS&&(w===390||w===1180)) await p.screenshot({path:SHOTS+'/mission-obligatoire-fenetre-'+w+'.png'});
  await p.click('#pjPop [data-rfermer]'); await att(800); ok(!(await sw(p)).length&&!await p.$('#pjPop'),w+' : Fermer → BA reste fermé');
  /* 4. Renseigner maintenant → fenêtre client › projet › mission ; valider sans choix refusé ; puis le projet s'ouvre */
  await menu(); await p.click('#pjBar [data-pj="P6"]'); await att(400);
  await p.click('#pjPop [data-rnow]'); await att(400);
  { const o=await p.evaluate(()=>({t:[...document.querySelectorAll('#pjPop .pp-t')].map(x=>x.textContent).join('>'),ro:document.querySelector('#pjPop [data-mcli]').readOnly||document.querySelector('#pjPop [data-mcli]').placeholder,f:!!document.querySelector('#pjPop [data-mfermer]'),r:document.getElementById('pjPop').getBoundingClientRect().right,l:document.getElementById('pjPop').getBoundingClientRect().left}));
    ok(/Client>Projet>Mission/.test(o.t.replace(/Mission non renseignée>/,''))&&o.f,w+' : « Renseigner maintenant » → fenêtre Client › Projet › Mission avec Fermer ('+o.t+')'); ok(o.r<=w&&o.l>=0,w+' : fenêtre dans l’écran'); }
  await p.click('#pjPop [data-mok]'); await att(300); ok(!!await p.$('#pjPop')&&await p.evaluate(()=>!document.querySelector('#pjPop [data-merr]').hidden),w+' : valider sans mission → message, fenêtre gardée'); ok(!(await sw(p)).length,w+' : QQ toujours fermé');
  await p.click('#pjPop [data-mv="conception"]'); await p.click('#pjPop [data-mok]');
  ok(await ouvre(p,'P6'),w+' : mission choisie et validée → QQ s’ouvre');
  ok(await jusque(()=>p.evaluate(()=>/"P6":\["conception"\]/.test(sessionStorage.getItem('majlog')||'')),8000),w+' : mission enregistrée dans le profil (comme avant)');
  await A.ctx.close();
 }
 /* « Plus tard » : le projet s'ouvre, et le rappel ne revient pas pour ce projet dans la session */
 { const ctx=await b.newContext({viewport:{width:1180,height:900},serviceWorkers:'block'}); await SPY(ctx); const A=await S.ouvrirClient(b,base0(),url,'A',{ctx}); const p=A.page;
   await jusque(()=>p.evaluate(()=>!!document.querySelector('#pjPop[data-rappel="P1"]')),30000); await p.click('#pjPop [data-rlater]'); await att(500);
   ok(!await p.$('#pjPop')&&!(await sw(p)).length,'Plus tard sur le projet courant : fenêtre fermée, projet ouvert (déjà courant)');
   await tout(p); await p.click('#pjBar [data-pj="P4"]'); await att(400); ok(!!await p.$('#pjPop[data-rappel="P4"]'),'rappel pour BA');
   await p.click('#pjPop [data-rlater]');
   ok(await ouvre(p,'P4'),'« Plus tard » ouvre BA quand même (projet non bloqué)');
   await jusque(()=>p.evaluate(()=>!!document.querySelector('#pjBar .pj-cl')),30000); await att(2500); ok(!await p.$('#pjPop'),'rappel non répété à l’ouverture du projet (une fois par projet et par session)');
   await tout(p); await p.evaluate(()=>sessionStorage.removeItem('swlog')); await p.click('#pjBar [data-pj="P4"]'); ok(await ouvre(p,'P4')&&!await p.$('#pjPop'),'second clic sur BA dans la session : s’ouvre sans nouveau rappel');
   /* projet avec mission : s'ouvre directement, sans fenêtre */
   await jusque(()=>p.evaluate(()=>!!document.querySelector('#pjBar .pj-cl')),30000); await att(1500); await tout(p); await p.evaluate(()=>sessionStorage.removeItem('swlog'));
   await p.click('#pjBar [data-pj="P5"]'); await att(300); ok(!await p.$('#pjPop'),'ZED (avec mission) : aucune fenêtre'); ok(await ouvre(p,'P5'),'ZED (avec mission) s’ouvre directement');
   await jusque(()=>p.evaluate(()=>!!document.querySelector('#pjBar .pj-cl')),30000); await tout(p); ok(await p.evaluate(()=>/Conception/.test(document.getElementById('pjBar').innerText)&&!!document.querySelector('#pjBar [data-pj="P5"]')&&!document.querySelector('#pjBar [data-pj="P5"][data-nomis]')),'ZED reste rangé sous « Conception »');
   await A.ctx.close(); }
 /* profil obligatoire : passe avant, aucun rappel tant que le profil est incomplet */
 { const base=base0(); base.users.C={id:'uc',nom:'Awa',profilVide:true}; const ctx=await b.newContext({viewport:{width:1180,height:900},serviceWorkers:'block'}); const C=await S.ouvrirClient(b,base,url,'C',{ctx}); const p=C.page;
   ok(await jusque(()=>p.evaluate(()=>!!document.querySelector('#pgAuth input[name="societe"]')),25000),'profil incomplet : écran du profil'); await att(3000);
   ok(!await p.$('#pjPop'),'profil incomplet : pas de rappel de mission'); await C.ctx.close(); }
 /* création : choix de mission facultatif, jamais bloquant */
 { const ctx=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}); await SPY(ctx); await ctx.addInitScript(()=>{ try{ if(!sessionStorage.getItem('pj_mis_rappel')) sessionStorage.setItem('pj_mis_rappel','{"P1":1}'); }catch(_){} }); const A=await S.ouvrirClient(b,base0(),url,'A',{ctx}); const p=A.page;
   ok(await jusque(()=>p.evaluate(()=>!!window.PILOTAGE_PROJET&&!!window.pgOpen&&!!window.PILOTAGE_USER),30000),'création : application prête');
   await att(5000); await p.evaluate(()=>{ { const o=window.PILOTAGE_ADM; window.PILOTAGE_ADM=async q=>q&&q.action==='p_projet_create'?{}:o(q); } window.PILOTAGE_SET_TYPE=async()=>{}; window.PILOTAGE_PROJET.global=true; window.pgOpen('settings'); }); await att(2000);
   ok(await jusque(()=>p.evaluate(()=>!!document.getElementById('pgNewP')),10000),'création : bouton « Nouveau workspace/mission »');
   await p.click('#pgNewP'); await att(300);
   const f1=await p.evaluate(()=>{ const fs=document.querySelector('[data-pjmis]'); return {h:fs.hidden,leg:fs.querySelector('legend').textContent,n:fs.querySelectorAll('input').length}; });
   ok(f1.h===true,'création : mission cachée pour une entreprise générale'); 
   await p.selectOption('select[name=ty]','bureau_etudes'); await att(200);
   const f2=await p.evaluate(()=>{ const fs=document.querySelector('[data-pjmis]'); return {h:fs.hidden,leg:fs.querySelector('legend').textContent,t:fs.innerText,hs:[...fs.querySelectorAll('label')].map(x=>x.getBoundingClientRect().height)}; });
   ok(f2.h===false&&/facultatif/.test(f2.leg)&&/Conception/.test(f2.t)&&/Inspection \/ suivi/.test(f2.t)&&!/Formation/.test(f2.t),'création : bureau d’études → choix Conception / Inspection / suivi, facultatif ('+f2.leg+')'); ok(f2.hs.every(x=>x>=43.5),'création : cibles ≥ 44 px');
   if(SHOTS) await p.screenshot({path:SHOTS+'/mission-obligatoire-creation-390.png'});
   await p.fill('input[name=id]','NOUV1'); await p.fill('input[name=nom]','Nouveau 1'); await p.click('div[role=dialog] form button[type=submit]'); await att(800);
   ok(!await p.evaluate(()=>/Choisissez au moins/.test(document.body.innerText)),'création sans mission autorisée (aucun blocage)');
   ok(await p.evaluate(()=>!document.querySelector('#pjPop[data-rappel]')&&/"NOUV1":1/.test(sessionStorage.getItem('pj_mis_rappel')||'')),'création sans mission : pas de rappel supplémentaire à l’ouverture');
   await A.ctx.close(); }
 { const ctx=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}); await SPY(ctx); await ctx.addInitScript(()=>{ try{ if(!sessionStorage.getItem('pj_mis_rappel')) sessionStorage.setItem('pj_mis_rappel','{"P1":1}'); }catch(_){} }); const A=await S.ouvrirClient(b,base0(),url,'A',{ctx}); const p=A.page;
   await jusque(()=>p.evaluate(()=>!!window.PILOTAGE_PROJET&&!!window.pgOpen&&!!window.PILOTAGE_USER),30000);
   await att(5000); await p.evaluate(()=>{ { const o=window.PILOTAGE_ADM; window.PILOTAGE_ADM=async q=>q&&q.action==='p_projet_create'?{}:o(q); } window.PILOTAGE_SET_TYPE=async()=>{}; window.PILOTAGE_PROJET.global=true; window.pgOpen('settings'); }); await att(2000); await jusque(()=>p.evaluate(()=>!!document.getElementById('pgNewP')),10000);
   await p.click('#pgNewP'); await att(300); await p.selectOption('select[name=ty]','bureau_etudes'); await p.check('[data-pjmv="suivi"]');
   await p.fill('input[name=id]','NOUV2'); await p.fill('input[name=nom]','Nouveau 2'); await p.click('div[role=dialog] form button[type=submit]'); await att(800);
   ok(await p.evaluate(()=>/"NOUV2":\["suivi"\]/.test(sessionStorage.getItem('majlog')||'')),'création avec mission : la mission choisie est enregistrée'); await A.ctx.close(); }
 await b.close(); srv.close(); console.log(n-bad+'/'+n+' vérifications réussies'); process.exit(bad?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
