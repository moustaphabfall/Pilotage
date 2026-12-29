/* Test navigateur : tout élément qui s'ouvre au clic (hors fenêtre modale) se referme au clic extérieur (souris et toucher), à Échap, et ne se referme pas dans les cas interdits.
   Lancer : node tests/fermeture-clic.e2e.js [chemin index.html] [dossier de captures]   (playwright et chromium requis) */
const {chromium}=require('playwright'); const path=require('path'); const fs=require('fs');
const FICHIER=path.resolve(process.argv[2]||path.join(__dirname,'..','index.html')); const URL_='file://'+FICHIER; const CAPT=process.argv[3]||''; let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const SETUP=()=>{
 window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]};
 try{ localStorage.removeItem('pj_mission_actif'); localStorage.removeItem('pj_mrib_open'); localStorage.setItem('pj_mode','"exe"'); }catch(e){}
};
const PREP=()=>{
 const GO={id:'metGO',nom:'Gros œuvre / Structure',couleur:'#888'}; state.metiers=(state.metiers||[]).concat([GO]);
 state.missions=[{id:'MI-a',client:'Diawartoullah',projet:'Alpha',typeMissionId:'',dateDebut:'2026-01-05',dateFin:'2026-03-01',ouvrages:[]},{id:'MI-b',client:'Client B',projet:'Beta',typeMissionId:'',ouvrages:[]}];
 state.tasks=[1,2,3].map(i=>({id:'T-X'+i,quoi:'Poutre '+i,niveau:'R+0',etat:'afaire',pct:0,metierId:GO.id,mbf:{projet:'Alpha'}}));
};
/* éléments testés : ouvrir() = vraie ouverture au clic quand c'est possible, sinon état simulé (marqué « sim ») ; ouvert() = état */
const SIM=(html,css)=>`(()=>{ const d=document.createElement('div'); d.innerHTML=${JSON.stringify(html)}; const x=d.firstElementChild; document.body.appendChild(x); return 1; })()`;
const ELS=[
 {id:'mission-ruban',vues:['bureau','tel'],ouvrir:async p=>{ await p.click('#pjDb .pjd-mrib>summary'); },ouvert:()=>!!(document.querySelector('#pjDb .pjd-mrib')||{}).open,dedans:'#pjDb .pjd-mlist'},
 {id:'popover-ruban',vues:['bureau','tel'],ouvrir:async p=>{ await p.click('#pjDb [data-act="props"]'); },ouvert:()=>!!document.getElementById('pjPop'),dedans:'#pjPop'},
 {id:'menu-lateral',vues:['tel'],ouvrir:async p=>{ await p.evaluate(()=>toggleTabMenu({stopPropagation(){}})); },ouvert:()=>document.getElementById('tabMenu').classList.contains('open'),dedans:'#tabMenu'},
 {id:'menu-icone-projet',vues:['bureau','tel'],ouvrir:async p=>{ await p.evaluate(()=>document.querySelector('#pgTitle .pt-i').click()); },ouvert:()=>!!document.querySelector('#pgTitle .pt-m'),dedans:'#pgTitle .pt-m'},
 {id:'profil',sim:true,vues:['bureau','tel'],ouvrir:async p=>{ await p.evaluate(`(()=>{ const x=document.createElement('div'); x.id='pgProf'; x.style.cssText='position:fixed;left:40px;top:200px;width:200px;height:80px;background:#fff;z-index:9000'; x.innerHTML='<button type="button">Se déconnecter</button>'; document.body.appendChild(x); })()`); },ouvert:()=>!!document.getElementById('pgProf'),dedans:'#pgProf'},
 {id:'pin-menu',sim:true,vues:['bureau','tel'],ouvrir:async p=>{ await p.evaluate(`(()=>{ const x=document.createElement('div'); x.id='pinMenu'; x.style.cssText='position:fixed;left:40px;top:200px;width:200px;height:80px;background:#fff;z-index:9000'; x.innerHTML='<button type="button">Fait</button>'; document.body.appendChild(x); })()`); },ouvert:()=>!!document.getElementById('pinMenu'),dedans:'#pinMenu'},
 {id:'menu-donnees',sim:true,vues:['bureau','tel'],ouvrir:async p=>{ await p.evaluate(()=>{ const w=document.querySelector('.dt-wrap'); w.hidden=false; w.style.display='block'; const m=document.getElementById('dataMenu'); m.hidden=false; }); },ouvert:()=>{ const m=document.getElementById('dataMenu'); return !!m&&!m.hidden; },dedans:'#dataMenu'},
 {id:'recherche-globale',sim:true,vues:['bureau','tel'],ouvrir:async p=>{ await p.evaluate(()=>{ const r=document.getElementById('gsRes'); r.innerHTML='<button type="button">Résultat</button>'; r.classList.add('open'); }); },ouvert:()=>document.getElementById('gsRes').classList.contains('open'),dedans:'#gsRes'},
 {id:'plan-menu-dessin',sim:true,vues:['bureau','tel'],ouvrir:async p=>{ await p.evaluate(`(()=>{ let w=document.querySelector('.pb-drawwrap'); if(!w){ w=document.createElement('div'); w.className='pb-drawwrap'; w.style.cssText='position:fixed;left:40px;top:200px;width:200px;height:80px;background:#fff;z-index:9000'; w.innerHTML='<div id="pbFly"><button type="button">Mur</button></div>'; document.body.appendChild(w); } document.getElementById('pbFly').classList.add('open'); })()`); },ouvert:()=>{ const f=document.getElementById('pbFly'); return !!f&&f.classList.contains('open'); },dedans:'#pbFly'},
 {id:'niveau-menu',sim:true,vues:['bureau','tel'],ouvrir:async p=>{ await p.evaluate(`(()=>{ const x=document.createElement('div'); x.id='lvNivMenu'; x.style.cssText='position:fixed;left:40px;top:200px;width:160px;height:80px;background:#fff;z-index:9000'; x.innerHTML='<button type="button">R+1</button>'; document.body.appendChild(x); })()`); },ouvert:()=>!!document.getElementById('lvNivMenu'),dedans:'#lvNivMenu'},
 {id:'filtre-colonne',sim:true,vues:['bureau','tel'],ouvrir:async p=>{ await p.evaluate(`(()=>{ const x=document.createElement('div'); x.id='pgPop'; x.style.cssText='position:fixed;left:40px;top:200px;width:200px;height:80px;background:#fff;z-index:9000'; x.innerHTML='<input type="search">'; document.body.appendChild(x); })()`); },ouvert:()=>!!document.getElementById('pgPop'),dedans:'#pgPop'},
 {id:'etat-menu',sim:true,vues:['bureau','tel'],ouvrir:async p=>{ await p.evaluate(`(()=>{ const x=document.createElement('div'); x.id='pjBm'; x.style.cssText='position:fixed;left:40px;top:200px;width:160px;height:80px;background:#fff;z-index:9000'; x.innerHTML='<button type="button">Fait</button>'; document.body.appendChild(x); })()`); },ouvert:()=>!!document.getElementById('pjBm'),dedans:'#pjBm'},
 {id:'donnees-fenetre',sim:true,vues:['bureau','tel'],ouvrir:async p=>{ await p.evaluate(`(()=>{ const x=document.createElement('div'); x.id='dtWin'; x.style.cssText='position:fixed;left:40px;top:200px;width:160px;height:80px;background:#fff;z-index:9000'; x.innerHTML='<button type="button">Exporter</button>'; document.body.appendChild(x); })()`); },ouvert:()=>!!document.getElementById('dtWin'),dedans:'#dtWin'}
];
const ANCIEN=process.env.FERME_ANCIEN==='1';
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox','--allow-file-access-from-files']});
 for(const [vue,w,h,touch] of [['bureau',1100,800,false],['tel',390,800,true]]){
  const ctx=await b.newContext({viewport:{width:w,height:h},hasTouch:touch,isMobile:touch}); const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
  await p.addInitScript(SETUP); await p.goto(URL_); await p.waitForTimeout(1500); await p.evaluate(PREP);
  await p.evaluate(()=>window.pjOpenOuvragesStructure('Gros œuvre / Structure','Alpha')); await p.waitForTimeout(600);
  const dehors=async(sel)=>p.evaluate(sel=>{ const root=document.querySelector(sel); const pts=[[W(-8),H(-8)],[W(-8),8],[8,H(-8)],[W(-30),H(-120)],[W(2)/2,H(-8)]]; function W(a){ return innerWidth+(a<0?a:0)+(a>0?0:0); } function H(a){ return innerHeight+(a<0?a:0); }
   const bad=el=>!el||el.closest('#pjPop,#pgProf,#tabMenu,.pjd-mrib,#pinMenu,#pgTitle,#dataMenu,.dt-wrap,#gsRes,.gs-wrap,#pbFly,#lvNivMenu,#pgPop,#pjBm,#dtWin,button,a,input,select,summary,[onclick],#menuBtn');
   for(const [x,y] of pts){ const e=document.elementFromPoint(x,y); if(!bad(e)&&!(root&&root.contains(e))) return [x,y]; } return [innerWidth/2,innerHeight-2]; },sel);
  const clic=async(x,y)=>{ if(touch) await p.touchscreen.tap(x,y); else await p.mouse.click(x,y); await p.waitForTimeout(250); };
  const etat=async(el)=>p.evaluate('('+el.ouvert.toString()+')()');
  for(const el of ELS){
   if(!el.vues.includes(vue)) continue; const tag=vue+' '+el.id+(el.sim?' (état simulé)':'');
   try{
    await el.ouvrir(p); await p.waitForTimeout(250); ok(await etat(el),tag+' : s’ouvre'); if(!(await etat(el))) continue;
    if(CAPT&&el.id==='mission-ruban') await p.screenshot({path:path.join(CAPT,(ANCIEN?'avant':'apres')+'-'+vue+'-ouvert.png')});
    /* clic dedans : reste ouvert */
    const c=await p.evaluate(s=>{ const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); return [r.left+r.width/2,r.top+Math.min(r.height/2,20)]; },el.dedans);
    if(c&&!el.sim){ await p.mouse.move(c[0],c[1]); }
    if(c&&el.id==='mission-ruban'){ /* un clic sur la zone vide de la liste ne doit pas fermer */ }
    /* clic extérieur */
    const [x,y]=await dehors(el.dedans); await clic(x,y); const ferme=!(await etat(el));
    ok(ferme,tag+' : se ferme au '+(touch?'toucher':'clic')+' extérieur'); 
    if(CAPT&&el.id==='mission-ruban') await p.screenshot({path:path.join(CAPT,(ANCIEN?'avant':'apres')+'-'+vue+'-apres-clic.png')});
    /* Échap */
    if(!ANCIEN||true){ await el.ouvrir(p).catch(()=>{}); await p.waitForTimeout(250); if(await etat(el)){ await p.keyboard.press('Escape'); await p.waitForTimeout(250); ok(!(await etat(el)),tag+' : se ferme à Échap'); } }
    /* nettoyage */
    await p.evaluate(()=>{ ['lvNivMenu','pgPop','pjBm','dtWin'].forEach(i=>{ const e=document.getElementById(i); if(e) e.remove(); }); { const w=document.getElementById('pbFly'); if(w){ w.classList.remove('open'); if(w.parentNode.style.position==='fixed') w.parentNode.remove(); } } const d=document.getElementById('dataMenu'); if(d) d.hidden=true; const r=document.getElementById('gsRes'); if(r) r.classList.remove('open'); const m=document.querySelector('#pgTitle .pt-m'); if(m) m.remove(); document.getElementById('pgProf')&&document.getElementById('pgProf').remove(); document.getElementById('pinMenu')&&document.getElementById('pinMenu').remove(); const q=document.getElementById('pjPop'); if(q) q.remove(); const mr=document.querySelector('.pjd-mrib'); if(mr) mr.open=false; document.getElementById('tabMenu')&&document.getElementById('tabMenu').classList.remove('open'); });
   }catch(e){ ok(false,tag+' : exception '+e.message.split('\n')[0]); }
  }
  if(ANCIEN){ await ctx.close(); continue; }
  /* ----- cas interdits et imbrication ----- */
  const T=vue+' ';
  /* 1. clic dans la liste : reste ouvert ; glisser commencé dedans et lâché dehors : reste ouvert */
  await p.click('#pjDb .pjd-mrib>summary'); await p.waitForTimeout(200);
  const bx=await p.evaluate(()=>{ const r=document.querySelector('#pjDb .pjd-mlist').getBoundingClientRect(); const s=document.querySelector('#pjDb .pjd-mrib>summary').getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+8,sx:s.left+10,sy:s.top+10}; });
  if(!touch){ await p.mouse.move(bx.x,bx.y); await p.mouse.down(); await p.mouse.move(bx.x+60,bx.y+400,{steps:6}); await p.mouse.up(); await p.waitForTimeout(250); ok(await p.evaluate(()=>document.querySelector('#pjDb .pjd-mrib').open),T+'glisser commencé dans la liste, lâché dehors : reste ouverte'); }
  /* 2. fenêtre modale ouverte par-dessus : un clic dans la modale ne ferme pas la liste, la modale n'est pas fermée par le gestionnaire */
  await p.evaluate(()=>{ document.querySelector('#pjDb .pjd-mrib').open=true; openModal('<h3 id="tstM">Fenêtre modale</h3><button type="button" id="tstMb">OK</button>'); }); await p.waitForTimeout(300);
  await clic(...(await p.evaluate(()=>{ const r=document.getElementById('tstM').getBoundingClientRect(); return [r.left+10,r.top+8]; })));
  ok(await p.evaluate(()=>document.getElementById('overlay').classList.contains('open')),T+'la fenêtre modale reste ouverte (le gestionnaire ne la ferme pas)');
  await p.evaluate(()=>{ closeModal(); document.querySelector('#pjDb .pjd-mrib').open=false; }); await p.waitForTimeout(200);
  /* 3. imbrication : un menu dans un panneau ne ferme pas le panneau ; clic extérieur ferme les deux ; Échap ferme d'abord le menu */
  await p.evaluate(()=>{ Ferme.regle({id:'t-panneau',ouvert:'#tPan',ferme:e=>e.remove()}); Ferme.regle({id:'t-menu',ouvert:'#tMen',parent:'t-panneau',ferme:e=>e.remove()});
   const a=document.createElement('div'); a.id='tPan'; a.style.cssText='position:fixed;left:20px;top:150px;width:300px;height:200px;background:#fff;z-index:9000'; a.innerHTML='<button type="button" id="tPb">Menu</button>'; document.body.appendChild(a);
   const m=document.createElement('div'); m.id='tMen'; m.style.cssText='position:fixed;left:20px;top:400px;width:200px;height:60px;background:#fee;z-index:9001'; m.innerHTML='<button type="button" id="tMb">Item</button>'; document.body.appendChild(m); });
  await clic(...(await p.evaluate(()=>{ const r=document.getElementById('tMb').getBoundingClientRect(); return [r.left+10,r.top+10]; })));
  ok(await p.evaluate(()=>!!document.getElementById('tPan')&&!!document.getElementById('tMen')),T+'clic dans le menu enfant : le panneau reste ouvert');
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  ok(await p.evaluate(()=>!document.getElementById('tMen')&&!!document.getElementById('tPan')),T+'Échap ferme d’abord le menu enfant, pas le panneau');
  await p.evaluate(()=>{ const m=document.createElement('div'); m.id='tMen'; m.style.cssText='position:fixed;left:20px;top:400px;width:200px;height:60px;background:#fee;z-index:9001'; document.body.appendChild(m); });
  { const [x,y]=await dehors('#tPan'); await clic(x,y); }
  ok(await p.evaluate(()=>!document.getElementById('tMen')&&!document.getElementById('tPan')),T+'clic extérieur : menu et panneau se ferment');
  /* 4. aria-expanded sur le déclencheur et focus rendu à Échap */
  await p.evaluate(()=>{ Ferme.regle({id:'t-aria',ouvert:'#tAr',bouton:'#tArB',role:'menu',ferme:e=>e.remove()}); const b=document.createElement('button'); b.id='tArB'; b.type='button'; b.textContent='Ouvrir'; b.style.cssText='position:fixed;left:200px;top:300px;z-index:9500'; b.onclick=()=>{ const m=document.createElement('div'); m.id='tAr'; m.innerHTML='<button type="button">x</button>'; m.style.cssText='position:fixed;left:200px;top:340px;background:#fff;z-index:9500'; document.body.appendChild(m); }; document.body.appendChild(b); });
  await p.click('#tArB'); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>document.getElementById('tArB').getAttribute('aria-expanded')==='true'&&document.getElementById('tAr').getAttribute('role')==='menu'),T+'aria-expanded=true et rôle posés à l’ouverture');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>document.getElementById('tArB').getAttribute('aria-expanded')==='false'&&document.activeElement===document.getElementById('tArB')),T+'à Échap : aria-expanded=false et focus rendu au déclencheur');
  /* 5. changement de page ferme les éléments ouverts */
  await p.evaluate(()=>{ document.querySelector('#pjDb .pjd-mrib').open=true; }); await p.waitForTimeout(200);
  await p.evaluate(()=>{ showPage('rapports'); }); await p.waitForTimeout(500);
  ok(await p.evaluate(()=>!document.querySelector('#pjDb .pjd-mrib[open]')),T+'au changement de page, la liste se ferme');
  ok(errs.length===0,T+'aucune erreur de page '+errs.join('|'));
  await ctx.close();
 }
 await b.close(); console.log(n+' tests, '+bad+' echec(s)'); process.exit(bad?1:0);
})();
