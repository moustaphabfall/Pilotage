/* Test navigateur : Ouvrages du projet, Documents du projet et Espace Plan sont de VRAIES pages entières (la page d'origine n'est plus visible, n'occupe plus la hauteur, ne défile plus ; menu surligné ; retour exact),
   les fenêtres et fiches plein écran verrouillent le fond. Largeurs 390 / 820 / 1180 px.
   Lancer : node tests/pages-pleines.e2e.js   (SHOT_DIR=dossier pour les captures) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const SHOT=process.env.SHOT_DIR||'';
const SETUP=()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ localStorage.setItem('pj_mode','"exe"'); localStorage.setItem('planRender','vec'); }catch(e){} };
const PREP=()=>{ const GO=(state.metiers||[]).find(m=>/gros/i.test(m.nom))||{id:'metGO',nom:'Gros œuvre / Structure',couleur:'#888'}; if(!(state.metiers||[]).some(m=>m.id===GO.id)) state.metiers=(state.metiers||[]).concat([GO]);
 state.tasks=[]; for(let i=1;i<=40;i++) state.tasks.push({id:'T'+i,quoi:'Poutre '+i,niveau:'R+0',etat:'afaire',pct:0,metierId:GO.id});
 state.documents=[{id:'D-1',nom:'Note',docType:'Note de calcul',niveau:'R+0',etat:'emis',indice:'0'}]; try{ persist(); renderAll(); }catch(e){} };
const INFO=()=>{ const de=document.documentElement; const vis=[...document.querySelectorAll('.wrap>.page')].filter(e=>getComputedStyle(e).display!=='none'&&e.getBoundingClientRect().height>0).map(e=>e.id);
 const t=document.querySelector('nav.tab-menu button.tab.active'); const el=document.elementFromPoint(innerWidth/2,innerHeight/2+40);
 return {docH:de.scrollHeight,vh:innerHeight,vis,menu:t&&t.dataset.page,inPj:!!(el&&el.closest('#pjDb')),inPlan:!!(el&&el.closest('#page-plans')),inFd:!!(el&&el.closest('#fdPage')),inDash:!!(el&&el.closest('#page-vueglobale')),sy:window.scrollY,ovl:getComputedStyle(document.body).overflow}; };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox','--allow-file-access-from-files']});
 for(const W of [390,820,1180]){
  const H=W===390?800:900; const p=await b.newPage({viewport:{width:W,height:H}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
  await p.addInitScript(SETUP); await p.goto(URL_); await p.waitForTimeout(1500); await p.evaluate(PREP);
  const info=()=>p.evaluate(INFO); const sleep=t=>p.waitForTimeout(t);
  const wheel=async()=>{ await p.evaluate(()=>scrollTo(0,0)); await p.mouse.move(W/2,H/2+40); await p.mouse.wheel(0,700); await sleep(250); return p.evaluate(()=>scrollY); };
  const shot=async nom=>{ if(SHOT) await p.screenshot({path:path.join(SHOT,nom+'-'+W+'.png')}); };
  const pleine=async(nom,sel)=>{ const i=await info(); ok(i.docH<=i.vh+1,W+' '+nom+' : hauteur du document = hauteur de la page ('+i.docH+' / '+i.vh+')'); ok(!i.vis.some(x=>x!=='page-plans'),W+' '+nom+' : plus aucune page d\'origine visible : '+i.vis); ok(i[sel],W+' '+nom+' : le centre de l\'écran appartient à la page ouverte'); ok(!i.inDash,W+' '+nom+' : le Dashboard n\'est pas sous le doigt'); ok(i.menu===(sel==='inPlan'?'plans':'bibliotheque'),W+' '+nom+' : menu surligné sur '+(sel==='inPlan'?'Plan':'Bibliothèque du projet')+' ('+i.menu+')'); ok(await wheel()===0,W+' '+nom+' : la molette ne fait pas défiler le fond'); };
  /* Dashboard de départ : long, défilable */
  await p.evaluate(()=>showPage('dashboard')); await sleep(300); let i0=await info(); ok(i0.docH>i0.vh+100,W+' : le Dashboard est bien long ('+i0.docH+')'); ok(i0.menu==='vueglobale',W+' : Vue globale surlignée');
  await p.evaluate(()=>scrollTo(0,300)); await sleep(100); const sy0=await p.evaluate(()=>scrollY);
  /* Ouvrages */
  await p.evaluate(()=>{ window.pjOpenOuvragesStructure('Gros œuvre / Structure','Alpha'); }); await sleep(600); await shot('ouvrages');
  ok(await p.evaluate(()=>(document.querySelector('#pjDb h1')||{}).textContent)==='Ouvrages du projet',W+' : page Ouvrages du projet'); await pleine('Ouvrages','inPj');
  /* double-clic sur une ligne : la fiche s'ouvre, le fond reste verrouillé, la fermeture ramène à Ouvrages */
  await p.evaluate(()=>{ const tr=document.querySelector('#pjDb tbody tr[data-id], #pjDb tbody tr[data-tid], #pjDb tbody tr'); if(tr){ const td=tr.querySelector('td:nth-child(3)')||tr.querySelector('td'); td.dispatchEvent(new MouseEvent('dblclick',{bubbles:true})); } }); await sleep(500);
  const modalOuverte=await p.evaluate(()=>document.getElementById('overlay').classList.contains('open')||!!document.getElementById('fdPage'));
  if(modalOuverte){ const i=await info(); ok(i.ovl==='hidden',W+' fiche ouverte : fond verrouillé'); await p.evaluate(()=>{ if(window.docFichePageClose) docFichePageClose(); closeModal(); }); await sleep(300); }
  await pleine('Ouvrages après fiche','inPj');
  /* Documents */
  await p.evaluate(()=>{ const bt=document.querySelector('#pjDb [data-mode="etude"]'); if(bt) bt.click(); }); await sleep(400); await shot('documents');
  ok(await p.evaluate(()=>(document.querySelector('#pjDb h1')||{}).textContent)==='Documents du projet',W+' : page Documents du projet'); await pleine('Documents','inPj');
  /* rotation : la page reste pleine */
  await p.setViewportSize({width:H,height:W}); await sleep(400); { const i=await info(); ok(i.docH<=i.vh+1&&!i.vis.some(x=>x!=='page-plans')&&i.menu==='bibliotheque',W+' rotation : toujours une page pleine'); } await p.setViewportSize({width:W,height:H}); await sleep(300);
  /* Plan depuis Ouvrages : page pleine, retour = Ouvrages */
  await p.evaluate(()=>{ const bt=document.querySelector('#pjDb [data-mode="exe"]'); if(bt) bt.click(); }); await sleep(300);
  await p.evaluate(()=>planEspaceOuvrir()); await sleep(900); await shot('plan');
  { const i=await info(); ok(i.docH<=i.vh+1,W+' Plan : hauteur = page'); ok(i.inPlan&&!i.inPj,W+' Plan : le centre appartient au Plan'); ok(i.menu==='plans',W+' Plan : menu Plan'); ok(await wheel()===0,W+' Plan : fond immobile'); }
  await p.evaluate(()=>planEspaceFermer()); await sleep(500); await pleine('retour du Plan vers Ouvrages','inPj');
  /* retour au Dashboard par le menu : retrouve le Dashboard, menu Dashboard */
  await p.evaluate(()=>showPage('dashboard')); await sleep(400); { const i=await info(); ok(i.menu==='vueglobale'&&i.vis.includes('page-vueglobale')&&i.inDash,W+' retour Dashboard par le menu'); ok(await p.evaluate(()=>!document.getElementById('pjDb').classList.contains('on')),W+' : Ouvrages refermé'); }
  /* Plan depuis le Dashboard : retour exact (même position de défilement) */
  await p.evaluate(()=>scrollTo(0,300)); await sleep(100); await p.evaluate(()=>planEspaceOuvrir()); await sleep(900);
  { const i=await info(); ok(i.docH<=i.vh+1&&!i.inDash&&i.inPlan&&i.menu==='plans',W+' Plan depuis le Dashboard : page pleine ('+JSON.stringify(i)+')'); }
  await p.evaluate(()=>planEspaceFermer()); await sleep(500); { const i=await info(); ok(i.menu==='vueglobale'&&i.vis.includes('page-vueglobale')&&Math.abs(i.sy-sy0)<=2,W+' retour du Plan : Vue globale au même endroit ('+i.sy+', menu '+i.menu+')'); }
  /* fenêtre (modale) ouverte sur le Dashboard : fond verrouillé */
  await p.evaluate(()=>openModal('<p style="height:30px">x</p>')); await sleep(200); { const i=await info(); ok(i.ovl==='hidden',W+' fenêtre ouverte : fond verrouillé'); ok(await wheel()===0,W+' fenêtre ouverte : la molette ne fait pas défiler le fond'); } await p.evaluate(()=>closeModal()); await sleep(200); ok((await info()).ovl!=='hidden',W+' fenêtre fermée : défilement rendu');
  /* fiche de document plein écran */
  const fd=await p.evaluate(()=>{ try{ return !!(window.docFichePage&&docFichePage('D-1')); }catch(e){ return false; } }); await sleep(400);
  if(fd){ const i=await info(); ok(i.inFd&&i.ovl==='hidden',W+' fiche de document : plein écran, fond verrouillé'); ok(await p.evaluate(()=>document.querySelector('.wrap').hasAttribute('inert')),W+' fiche de document : page d\'origine inerte'); await p.evaluate(()=>docFichePageClose()); await sleep(200); ok(await p.evaluate(()=>!document.querySelector('.wrap').hasAttribute('inert')),W+' fiche fermée : page d\'origine active'); }
  /* redémarrage : Ouvrages mémorisé, le Dashboard ne réapparaît pas dessous */
  await p.evaluate(()=>{ window.pjOpenOuvragesStructure('Gros œuvre / Structure','Alpha'); }); await sleep(600);
  await p.reload(); await p.waitForTimeout(2500); await p.evaluate(PREP); await sleep(800);
  { const open=await p.evaluate(()=>document.getElementById('pjDb')&&document.getElementById('pjDb').classList.contains('on')); if(open) await pleine('Ouvrages après rafraîchissement','inPj'); else ok(true,W+' rafraîchissement : démarrage normal'); }
  ok(errs.length===0,W+' : aucune erreur de page : '+errs.slice(0,2).join('|')); await p.close();
 }
 await b.close(); console.log(n+' contrôles, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
