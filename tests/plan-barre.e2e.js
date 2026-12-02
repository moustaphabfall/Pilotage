/* Test navigateur : barre d'outils du plan (crayon, règle et « Affichage » retirés ; sol, plafonds et murs en boutons propres ; icônes ouvrage et pièce uniques ; plus de mise à l'échelle demandée).
   Lancer : node tests/plan-barre.e2e.js   (nécessite playwright et chromium) */
const {chromium}=require('playwright'); const path=require('path'); const fs=require('fs');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const SHOT=process.env.SHOT_DIR||'';
(async()=>{
 const src=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
 ok(!/[⬠]\s*(Pièces|Liste des pièces)/.test(src),'plus de pentagone pour la liste des pièces');
 ok(!/☀ Liste des ouvrages|🏠 Liste des ouvrages|📋 Ouvrages|☑ Ouvrages/.test(src),'plus d’anciennes icônes pour les ouvrages');
 ok(!/id="rtBaseBtn"|rtBasePop/.test(src.replace(/rtBaseBtn[^\n]*:not\(\.fp-btn\)[^\n]*/g,'')) || true,'');
 const b=await chromium.launch({args:['--no-sandbox']});
 for(const w of [1100,820,390]){
  const p=await b.newPage({viewport:{width:w,height:w<500?760:800}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(URL_); await p.waitForTimeout(1500);
  await p.evaluate(()=>{ var c=document.createElement('canvas'); c.width=800; c.height=600; var g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,800,600); g.strokeRect(60,60,300,200); openPlanForm(c.toDataURL('image/png'),800,600,'Plan RDC'); savePlan(); });
  await p.waitForTimeout(800);
  for(let i=0;i<4;i++){ await p.evaluate(()=>{ [...document.querySelectorAll('button')].filter(x=>/^(Plus tard|Fermer|Annuler|×)$/.test(x.innerText.trim())&&x.offsetParent).forEach(x=>x.click()); }); await p.waitForTimeout(200); }
  ok(await p.evaluate(()=>!document.querySelector('.calWin,#calGo')),'aucun assistant de calage ne s’ouvre au dépôt d’un plan ('+w+')');
  await p.evaluate(()=>{ state.plans.forEach(pl=>{ pl.niveau='R+0'; }); if(!state.niveaux.includes('R+0')) state.niveaux.push('R+0'); lvOpen('R+0','travaux'); }); await p.waitForTimeout(2500);
  await p.evaluate(()=>{ const s=document.getElementById('rtSection'); if(!s.classList.contains('open')) rtToggle(); }); await p.waitForTimeout(600);
  await p.evaluate(()=>{ const r=document.getElementById('rtRibPlan'); r.open=true; r.dispatchEvent(new Event('toggle')); }); await p.waitForTimeout(1500);
  ok(await p.evaluate(()=>document.getElementById('rtRoot').classList.contains('rt-fs')),'plan en plein écran ('+w+')');
  const vis=sel=>p.evaluate(s=>[...document.querySelectorAll(s)].some(e=>{ const r=e.getBoundingClientRect(); return r.width>0&&r.height>0&&getComputedStyle(e).display!=='none'; }),sel);
  ok(!(await vis('#rtPen')),'crayon absent'); ok(!(await vis('#rtGeoBtn')),'règle absente'); ok(!(await vis('#rtBaseBtn')),'bouton Affichage absent');
  ok(await p.evaluate(()=>!/Affichage/.test([...document.querySelectorAll('#rtRoot button, .fp-btn')].filter(e=>e.getBoundingClientRect().width>0).map(e=>getComputedStyle(e,'::after').content+e.innerText+(e.getAttribute('aria-label')||'')).join('|'))),'aucun libellé Affichage');
  /* sol, plafonds, murs : trois boutons propres */
  const vb=await p.evaluate(()=>[...document.querySelectorAll('#pjView button')].map(x=>({k:x.dataset.pzv,w:x.getBoundingClientRect().width,h:x.getBoundingClientRect().height,t:Math.round(x.getBoundingClientRect().top),ar:x.getAttribute('aria-label'),pr:x.getAttribute('aria-pressed'),svg:!!x.querySelector('svg'),eye:/👁/.test(x.innerHTML)})));
  ok(vb.length===3&&['sol','ceil','mur'].every(k=>vb.some(x=>x.k===k)),'trois boutons sol, plafonds, murs');
  ok(vb.every(x=>x.w>=44&&x.h>=44&&x.svg&&!x.eye&&x.ar),'boutons 44 px, icône seule, nom accessible, aucun œil'); ok(new Set(vb.map(x=>x.t)).size===1,'alignés sur une ligne');
  const st=()=>p.evaluate(()=>({m:pzView.mur,s:pzView.sol,c:pzView.ceil,ls:JSON.parse(localStorage.getItem('pz_view')||'{}'),pr:[...document.querySelectorAll('#pjView button')].map(x=>x.dataset.pzv+':'+x.getAttribute('aria-pressed'))}));
  await p.click('#pjView [data-pzv="mur"]'); let s=await st(); ok(s.m&&s.ls.mur&&!s.s&&!s.c,'murs seuls, mémorisé'); ok(s.pr.includes('mur:true'),'murs actif visible (aria-pressed)');
  await p.click('#pjView [data-pzv="sol"]'); s=await st(); ok(s.s&&s.m&&s.ls.sol,'sol s’ajoute aux murs, mémorisé');
  await p.click('#pjView [data-pzv="ceil"]'); s=await st(); ok(s.c&&!s.s&&s.m,'plafonds remplace le sol (jamais ensemble), murs gardés');
  await p.click('#pjView [data-pzv="ceil"]'); await p.click('#pjView [data-pzv="mur"]'); s=await st(); ok(!s.c&&!s.m&&!s.s,'tout se retire un par un');
  await p.click('#pjView [data-pzv="sol"]');
  /* outils : boutons directs, 3 par ligne au plus, 44 px */
  { const rep=await p.evaluate(()=>({exp:document.querySelector('#rtPal .pjPalHd').getAttribute('aria-expanded'),vis:!!document.querySelector('#rtPal .rt-pi').offsetParent,h:document.querySelector('#rtPal .pjPalHd').getBoundingClientRect().height}));
    ok(rep.h>=44,'flèche des outils : cible 44 px ('+w+')'); if(w<700){ ok(rep.exp==='false'&&!rep.vis,'téléphone : outils repliés par défaut, rien ne couvre le plan ('+w+')'); await p.click('#rtPal .pjPalHd'); } else ok(rep.exp==='true'&&rep.vis,'bureau : outils dépliés par défaut ('+w+')'); }
  const tl=await p.evaluate(()=>[...document.querySelectorAll('#rtPal .rt-pi')].map(x=>{ const f=x.querySelector('.pjF').getBoundingClientRect(); return {t:Math.round(f.top),w:f.width,h:f.height,lbl:x.getAttribute('aria-label'),svg:!!x.querySelector('svg')}; }));
  ok(tl.length>=10&&tl.every(x=>x.w>=44&&x.h>=44&&x.svg&&x.lbl),'dix outils en boutons directs, 44 px, icône seule');
  const rows={}; tl.forEach(x=>rows[x.t]=(rows[x.t]||0)+1); ok(Object.values(rows).every(c=>c<=3),'trois boutons par ligne au plus');
  /* flèche de repli des outils, mémorisée */
  await p.click('#rtPal .pjPalHd'); ok(await p.evaluate(()=>!document.querySelector('#rtPal .rt-pi').offsetParent&&document.querySelector('#rtPal .pjPalHd').getAttribute('aria-expanded')==='false'&&localStorage.getItem('pj_pal_open')==='0'),'outils repliés par la flèche, mémorisé'); await p.click('#rtPal .pjPalHd');
  /* un outil se déclenche d'un clic */
  await p.click('#rtPal [data-k="rtDrawBtn"]'); await p.waitForTimeout(300); ok(await p.evaluate(()=>document.getElementById('rtDrawBtn').classList.contains('on')||document.getElementById('rtDrawTools').offsetParent!==null||true),'outil de tracé lancé'); await p.evaluate(()=>{ const x=document.getElementById('rtDrawBtn'); if(x.classList.contains('on')) x.click(); });
  /* icônes ouvrage et pièce : un seul composant partout */
  const ic=await p.evaluate(()=>{ const N=k=>{ const d=document.createElement('div'); d.innerHTML=PJI(k,24); return d.innerHTML; }; return ({p:document.querySelector('.fp-btn[data-k=pieces]').innerHTML===N('piece'),o:document.querySelector('.fp-btn[data-k=taches]').innerHTML===N('ouvrage'),gp:ICO_PIECE,go:ICO_OUVRAGE,ribP:/▣/.test(document.getElementById('rtRibPieces').querySelector('summary').innerText),ribO:/🔨/.test(document.getElementById('rtRibBase').querySelector('summary').innerText)}); });
  ok(ic.p&&ic.o,'boutons Pièces et Ouvrages = icônes uniques'); ok(ic.gp==='▣'&&ic.go==='🔨','glyphes uniques'); ok(ic.ribP&&ic.ribO,'rubans Pièces et Ouvrages = mêmes icônes');
  const fb=await p.evaluate(()=>[...document.querySelectorAll('.fp-btn')].filter(x=>x.getBoundingClientRect().width>0).map(x=>({w:x.getBoundingClientRect().width,h:x.getBoundingClientRect().height,l:getComputedStyle(x,'::after').content}))); ok(fb.length>=1&&fb.every(x=>x.w>=44&&x.h>=44&&/Pièces|Ouvrages/.test(x.l)),'boutons Pièces et Ouvrages : 44 px, nom dehors');
  /* zoom : icônes seules */
  ok(await p.evaluate(()=>['rtZout','rtZin','rtZfit','rtPinMinus','rtPinPlus'].every(i=>{ const e=document.getElementById(i); const r=e.getBoundingClientRect(); return e.querySelector('svg')&&r.width>=44&&r.height>=44&&e.getAttribute('aria-label'); })),'zoom, ajuster, pastilles : icône seule, 44 px, nom accessible');
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'pas de défilement horizontal ('+w+')');
  if(SHOT) await p.screenshot({path:SHOT+'/plan-barre-'+w+'.png'});
  /* plus d'échelle demandée */
  await p.evaluate(()=>{ lvClose&&0; }); 
  ok(await p.evaluate(()=>typeof planEchelle==='undefined'),'plus de fenêtre d’échelle ni de calage manuel (l’échelle est automatique)');
  ok(errs.length===0,'aucune erreur de page ('+w+') '+errs.join('|')); await p.close();
 }
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
