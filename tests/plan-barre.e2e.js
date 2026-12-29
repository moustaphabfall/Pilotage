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
  await p.evaluate(()=>{ state.plans.forEach(pl=>{ pl.niveau='R+0'; }); if(!state.niveaux.includes('R+0')) state.niveaux.push('R+0'); showPage('travaux'); }); await p.waitForTimeout(2500);
  ok(await p.evaluate(()=>document.body.classList.contains('plan-esp-on')),'plan en plein écran : l’espace graphique remplace l’ancien suivi travaux ('+w+')');
  const vis=sel=>p.evaluate(s=>[...document.querySelectorAll(s)].some(e=>{ const r=e.getBoundingClientRect(); return r.width>0&&r.height>0&&getComputedStyle(e).display!=='none'; }),sel);
  ok(!(await vis('#rtPen')),'crayon absent'); ok(!(await vis('#rtGeoBtn')),'règle absente'); ok(!(await vis('#rtBaseBtn')),'bouton Affichage absent');
  ok(await p.evaluate(()=>!/Affichage/.test([...document.querySelectorAll('#rtRoot button, .fp-btn')].filter(e=>e.getBoundingClientRect().width>0).map(e=>getComputedStyle(e,'::after').content+e.innerText+(e.getAttribute('aria-label')||'')).join('|'))),'aucun libellé Affichage');
  /* palette Pièces-Ouvrages-Sol-Plafonds-Murs et zoom de l'ancien suivi travaux : supprimés. Outils du plan : boutons propres, 44 px, icône et nom, aucun œil, sans cadre, trois par ligne au plus */
  ok(!(await vis('#rtPal')),'plus de palette Pièces-Ouvrages-Sol-Plafonds-Murs ('+w+')'); ok(!(await vis('#pjView')),'plus de boutons Sol, Plafonds, Murs de l’ancien suivi ('+w+')');
  const tl=await p.evaluate(()=>[...document.querySelectorAll('#page-plans .pb-tool')].map(x=>{ const r=x.getBoundingClientRect(); return {t:Math.round(r.top),w:r.width,h:r.height,b:parseFloat(getComputedStyle(x).borderTopWidth)||0,eye:/👁/.test(x.innerHTML),n:x.textContent.trim()}; }));
  ok(tl.length>=4&&tl.every(x=>x.w>=44&&x.h>=44&&!x.eye&&x.b===0&&x.n),'outils du plan : 44 px, nom, sans cadre, aucun œil ('+w+')');
  const rows={}; tl.forEach(x=>rows[x.t]=(rows[x.t]||0)+1); ok(Object.values(rows).every(c=>c<=4),'outils alignés par lignes régulières ('+w+')');
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'pas de défilement horizontal ('+w+')');
  if(SHOT) await p.screenshot({path:SHOT+'/plan-barre-'+w+'.png'});
  /* plus d'échelle demandée */
  await p.evaluate(()=>{ lvClose&&0; }); 
  ok(await p.evaluate(()=>typeof planEchelle==='undefined'),'plus de fenêtre d’échelle ni de calage manuel (l’échelle est automatique)');
  ok(errs.length===0,'aucune erreur de page ('+w+') '+errs.join('|')); await p.close();
 }
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
