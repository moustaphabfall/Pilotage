/* Menu Ingénierie : liste des clients (sans les mentions « Missions » / « Client »), clic = déplie ses missions,
   « + » = fenêtre de mission avec client prérempli, Formation accessible, persistance.
   Lancer : node tests/menu-clients.e2e.js   (SHOTS=dossier pour les captures) */
const {chromium}=require('playwright'); const S=require('./_faux-serveur.js');
let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } else console.log('ok : '+m); };
const att=ms=>new Promise(r=>setTimeout(r,ms));
async function jusque(f,ms){ const t0=Date.now(); while(Date.now()-t0<ms){ try{ if(await f()) return true; }catch(e){} await att(250); } return false; }
const SHOTS=process.env.SHOTS||'';
const T=()=>document.getElementById('pjBar').innerText;
const NORAPPEL=c=>c.addInitScript(()=>{ try{ sessionStorage.setItem('pj_mis_rappel','{"P1":1,"P4":1,"P5":1}'); }catch(_){} });
(async()=>{
 const {srv,url}=await S.serveur(); const b=await chromium.launch({args:['--no-sandbox']});
 for(const [w,h] of [[360,800],[390,844],[600,900],[820,900],[1024,800],[1180,900],[844,390]]){
  const base=S.creerBase(); base.projets=[{id:'P1',nom:'TEST',type:'bureau_etudes'},{id:'P4',nom:'BA',type:'bureau_etudes'},{id:'P5',nom:'ZED',type:'bureau_etudes'}];
  const ctx=await b.newContext({viewport:{width:w,height:h},serviceWorkers:'block'}); await NORAPPEL(ctx); const A=await S.ouvrirClient(b,base,url,'A',{ctx}); const p=A.page; const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
  ok(await jusque(()=>p.evaluate(()=>!!document.querySelector('#pjBar .pj-cl')),25000),w+' : menu affiché');
  const menu=async()=>{ if(w<900){ await att(800); await p.evaluate(()=>{ const m=document.getElementById('tabMenu'); if(m&&!m.classList.contains('open')) toggleTabMenu(); }); await att(700); } };
  await menu();
  const t=await p.evaluate(T);
  ok(!/^\s*client\s*$/im.test(t)&&!/client\s+(I2B|Moustapha)/i.test(t)&&!/\bMISSIONS\b/.test(t),w+' : plus de mention « Missions » ni « Client »');
  const noms=await p.evaluate(()=>[...document.querySelectorAll('#pjBar .pj-cl .pj-nm')].map(x=>x.textContent));
  ok(noms.includes('I2B')&&noms.includes('Moustapha Fall')&&noms.includes('Client à renseigner'),w+' : clients listés '+noms);
  ok(await p.evaluate(()=>[...document.querySelectorAll('#pjBar .pj-cl')].filter(x=>x.getAttribute('aria-expanded')==='false').length>=1),w+' : replié par défaut (hors client courant)');
  /* clic sur I2B : déplie ses missions */
  ok(!await p.$('#pjBar [data-pj="P4"]'),w+' : projet BA masqué tant que I2B est replié');
  await p.click('#pjBar .pj-cl[data-clitg="I2B"]'); await att(300);
  ok(!!await p.$('#pjBar [data-pj="P4"]')&&await p.evaluate(()=>/Mission à renseigner/.test(document.querySelector('#pjBar .pj-clb').innerText)),w+' : clic déplie, BA sous « Mission à renseigner »');
  ok(await p.evaluate(()=>document.querySelectorAll('#pjBar .pj-for').length>=1),w+' : 🎓 Formation accessible');
  /* + */
  const g=await p.evaluate(()=>{ const r=document.querySelector('#pjBar .pj-pl[data-cliadd="I2B"]').getBoundingClientRect(), c=document.querySelector('#pjBar .pj-cl').getBoundingClientRect(); return {w:r.width,h:r.height,ch:c.height,sw:document.documentElement.scrollWidth}; });
  ok(g.w>=43.5&&g.h>=43.5&&g.ch>=43.5,w+' : « + » et ligne client ≥ 44 px '+JSON.stringify(g));
  ok(g.sw<=w,w+' : pas de débordement horizontal ('+g.sw+')');
  await p.click('#pjBar .pj-pl[data-cliadd="I2B"]'); await att(300);
  ok(await p.inputValue('#pjPop [data-mcli]')==='I2B'&&!!await p.$('#pjPop [data-mfermer]'),w+' : « + » ouvre la fenêtre, client prérempli, Fermer');
  { const o=await p.evaluate(()=>({t:[...document.querySelectorAll('#pjPop .pp-t')].map(x=>x.textContent),ro:document.querySelector('#pjPop [data-mcli]').readOnly,pj:(document.querySelector('#pjPop [data-mproj],#pjPop [data-mprojt]')||{}).textContent||'',r:document.getElementById('pjPop').getBoundingClientRect().right})); 
    ok(o.t.join('>')==='Client>Projet>Mission'&&o.ro&&/BA/.test(o.pj),w+' : ordre Client › Projet › Mission, client en lecture seule ('+o.t+' / '+o.pj+')'); ok(o.r<=w,w+' : fenêtre dans l’écran'); }
  if(SHOTS&&(w===390||w===1180)) await p.screenshot({path:SHOTS+'/menu-clients-'+w+'-fenetre.png'});
  await p.click('#pjPop [data-mfermer]'); ok(!await p.$('#pjPop'),w+' : Fermer ferme');
  await menu(); await p.click('#pjBar .pj-pl[data-cliadd="I2B"]'); await att(300);
  ok(await p.evaluate(()=>document.querySelectorAll('#pjPop [data-mv]').length===2),w+' : toutes les missions proposées (aucune encore ajoutée)'); ok(await p.evaluate(()=>/Inspection \/ suivi/.test(document.getElementById('pjPop').innerText)),w+' : libellé « Inspection / suivi »');
  await p.click('#pjPop [data-mv="suivi"]'); await p.click('#pjPop [data-mok]'); await att(1800);
  await menu();
  const s=await p.evaluate(()=>{ const m=[...document.querySelectorAll('#pjBar .pj-met')].map(x=>x.textContent); return {m,ba:(document.querySelector('#pjBar [data-pj="P4"] + .pj-mt, #pjBar [data-pj="P4"] .pj-mt')||{}).textContent,u:JSON.stringify((window.__majProfil||[]).slice(-1)[0])}; });
  ok(/"P4":\["suivi"\]/.test(s.u)&&/I2B/.test(s.u),w+' : mission ajoutée enregistrée ('+s.u+')');
  ok(await p.evaluate(()=>{ const c=document.querySelector('#pjBar .pj-cl[data-clitg="I2B"]'); const b=c.closest('.pj-clr').nextElementSibling; return !!b&&/Inspection \/ suivi/.test(b.innerText)&&/Formation/.test(b.innerText)&&b.innerText.trim().split('\n').pop().includes('Formation')&&b.querySelector('[data-pj="P4"]'); }),w+' : visible sous « Suivi » du bon client');
  if(SHOTS&&(w===390||w===1180)){ await p.click('#pjBar .pj-cl[data-clitg="Moustapha Fall"]').catch(()=>{}); await att(300); await p.screenshot({path:SHOTS+'/menu-clients-'+w+'.png'}); }
  ok(await p.evaluate(()=>{ const b=document.querySelector('#pjBar .pj-cl[data-clitg="I2B"]').closest('.pj-clr').nextElementSibling; return !!b.querySelector('[data-pj="P4"]')&&!b.querySelector('.pj-mt'); }),w+' : aucune étiquette de mission sur les projets sous leur groupe');
  ok(await p.evaluate(()=>!document.querySelector('#pjBar .pj-mt')&&!/Mission \?/.test(document.getElementById('pjBar').innerText)&&[...document.querySelectorAll('#pjBar [data-nomis]')].every(x=>x.closest('.pj-grp').querySelector('.pj-met.pj-miss'))),w+' : plus de « Mission ? » ni de pastille pointillée ; mention seulement pour les projets sans mission');
  /* persistance */
  await p.reload(); ok(await jusque(()=>p.evaluate(()=>!!document.querySelector('#pjBar .pj-cl')),25000),w+' : rechargé');
  await menu(); await att(500);
  ok(await p.evaluate(()=>document.querySelector('#pjBar .pj-cl[data-clitg="I2B"]').getAttribute('aria-expanded')==='true'&&!!document.querySelector('#pjBar [data-pj="P4"]')),w+' : après rechargement, client resté déplié (mémorisé)');
  ok(errs.length===0,w+' : aucune erreur de page '+errs.join(' | '));
  await A.ctx.close();
 }
 /* missions déjà enregistrées dans le profil : rangées sous le bon client, Formation en dernier */
 { const base=S.creerBase(); base.projets=[{id:'P1',nom:'TEST',type:'bureau_etudes'},{id:'P4',nom:'BA',type:'bureau_etudes'}]; base.users.A.md={missions:{P4:['conception','suivi']},clients:{P4:'I2B'}};
   const ctx2=await b.newContext({serviceWorkers:'block'}); await NORAPPEL(ctx2); const A=await S.ouvrirClient(b,base,url,'A',{ctx:ctx2}); const p=A.page;
   ok(await jusque(()=>p.evaluate(()=>!!document.querySelector('#pjBar .pj-cl')),25000),'profil enregistré : menu affiché');
   await p.click('#pjBar .pj-cl[data-clitg="I2B"]'); await att(300);
   const mm=await p.evaluate(()=>{ const b=document.querySelector('#pjBar .pj-cl[data-clitg="I2B"]').closest('.pj-clr').nextElementSibling; if(b.querySelector('.pj-mt')) return 'etiquette'; return [...b.querySelectorAll('.pj-met')].map(x=>x.textContent).join('|')+' / '+b.innerText.trim().split('\n').pop(); });
   ok(mm==='Conception|Inspection / suivi / 🎓 Formation','missions du profil sous le client, Formation en dernier ('+mm+')'); await A.ctx.close(); }
 await b.close(); srv.close(); console.log(n-bad+'/'+n+' vérifications réussies'); process.exit(bad?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
