/* Test navigateur : composant « Espace de travail » (workspaceMount) : volets redimensionnables, repliables, masquables, ancrables, flottants,
   disposition mémorisée, retour à la disposition d'origine, tiroirs sur téléphone, clavier.
   Lancer : node tests/espace-travail.e2e.js ; CAPT=dossier pour les captures */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); const CAPT=process.env.CAPT||''; let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const MONTE=()=>{ window.__wsC=document.createElement('div'); window.__wsC.id='wsTest'; window.__wsC.style.cssText='position:fixed;left:0;top:0;right:0;bottom:0;z-index:99990;background:#fff'; document.body.appendChild(window.__wsC);
 window.__ws=window.workspaceMount(window.__wsC,{id:'test',centre:'<div id="wsCentre" style="height:100%;background:#eef">Zone graphique</div>',gauche:[{id:'p1',titre:'Commandes',icone:'⚙',contenu:'<button id="wsB1">Calculer</button>',largeur:240}],droite:[{id:'p2',titre:'Propriétés',contenu:'<input id="wsI2">',largeur:280},{id:'p3',titre:'Calques',contenu:'<p>Liste</p>',largeur:280,replie:true}]}); };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 for(const w of [1920,1180,820,390]){
  const tac=w<900; const ctx=await b.newContext({viewport:{width:w,height:w>800?900:844},hasTouch:tac,isMobile:tac}); const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(URL_); await p.waitForTimeout(1200); await p.evaluate(MONTE); await p.waitForTimeout(150);
  const box=s=>p.evaluate(s=>{ const e=document.querySelector(s); if(!e||e.hidden) return null; const r=e.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height,vis:getComputedStyle(e).display!=='none'}; },s);
  if(!tac){
   const g=await box('#wsTest .ws-g'), c=await box('#wsTest .ws-c'), d=await box('#wsTest .ws-d');
   ok(g&&Math.abs(g.w-240)<2&&d&&Math.abs(d.w-280)<2,w+' : volets de la largeur demandée ('+(g&&g.w)+', '+(d&&d.w)+')');
   ok(c&&Math.abs(c.w-(w-240-280-12))<3,w+' : la zone centrale occupe tout l’espace restant ('+(c&&c.w)+')');
   /* redimensionnement à la souris */
   const h=await box('#wsTest .ws-hg'); await p.mouse.move(h.x+3,h.y+200); await p.mouse.down(); await p.mouse.move(h.x+103,h.y+200,{steps:4}); await p.mouse.up(); await p.waitForTimeout(100);
   const g2=await box('#wsTest .ws-g'); ok(g2.w>=335&&g2.w<=345,w+' : volet de gauche élargi à la souris ('+g2.w+')');
   /* clavier */
   await p.focus('#wsTest .ws-hg'); await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(80); const g3=await box('#wsTest .ws-g'); ok(g3.w<g2.w,w+' : redimensionnement au clavier (flèche)');
   /* repli : « Calques » est replié, « Propriétés » se replie ; la colonne devient un rail */
   ok(await p.evaluate(()=>document.querySelector('#wsTest [data-ws="p3"] .ws-pc').offsetParent===null),w+' : panneau replié au départ (corps caché)');
   await p.click('#wsTest [data-ws="p2"] .ws-pb'); await p.waitForTimeout(100);
   ok(await p.evaluate(()=>document.querySelector('#wsTest .ws-d').classList.contains('ws-rail')),w+' : tous les panneaux repliés : la colonne devient un rail');
   ok(await p.evaluate(()=>document.querySelector('#wsTest [data-ws="p2"] .ws-pb').getAttribute('aria-expanded')==='false'),w+' : aria-expanded à jour');
   await p.click('#wsTest [data-ws="p2"] .ws-pb'); await p.waitForTimeout(100);
   /* masquer, ancrer, flotter */
   await p.evaluate(()=>window.__ws.masquer('p3')); ok(await p.evaluate(()=>document.querySelector('#wsTest [data-ws="p3"]').hidden),w+' : panneau masqué');
   await p.evaluate(()=>{ window.__ws.afficher('p3'); window.__ws.ancrer('p3','gauche'); }); ok(await p.evaluate(()=>!!document.querySelector('#wsTest .ws-g [data-ws="p3"]')),w+' : panneau ancré à gauche');
   await p.evaluate(()=>window.__ws.flotter('p3',300,200)); const f=await box('#wsTest [data-ws="p3"]'); ok(f&&Math.abs(f.x-300)<2&&Math.abs(f.y-200)<2,w+' : panneau flottant à sa place');
   await p.mouse.move(f.x+60,f.y+12); await p.mouse.down(); await p.mouse.move(f.x+160,f.y+92,{steps:4}); await p.mouse.up(); const f2=await box('#wsTest [data-ws="p3"]'); ok(f2.x>f.x+80&&f2.y>f.y+60,w+' : panneau flottant déplaçable');
   /* mémorisation : même disposition après remontage ; réinitialiser rétablit l'origine */
   const dispo=await p.evaluate(()=>window.__ws.exporterDisposition());
   await p.evaluate(()=>{ window.__ws.detruire(); window.__wsC.remove(); }); await p.evaluate(MONTE); await p.waitForTimeout(100);
   const d2=await p.evaluate(()=>window.__ws.exporterDisposition()); ok(JSON.stringify(d2.panneaux.p1)===JSON.stringify(dispo.panneaux.p1)&&d2.panneaux.p3.ancre==='flottant','disposition mémorisée après remontage ('+w+')');
   await p.evaluate(()=>window.__ws.reinitialiser()); const d3=await p.evaluate(()=>window.__ws.exporterDisposition()); ok(d3.panneaux.p1.largeur===240&&d3.panneaux.p3.ancre==='droite'&&d3.panneaux.p3.replie===true,w+' : retour à la disposition par défaut');
   if(CAPT) await p.screenshot({path:CAPT+'/WS-'+w+'.png'});
  } else {
   /* téléphone et tablette tactile : volets en tiroirs, zones tactiles 44 px, pas de défilement horizontal */
   const tg=await box('#wsTest .ws-tgg'); ok(tg&&tg.w>=44&&tg.h>=44,w+' : bouton de tiroir ≥ 44 px');
   const g0=await box('#wsTest .ws-g'); ok(g0&&g0.x+g0.w<=2,w+' : tiroir de gauche fermé (hors écran)');
   await p.tap('#wsTest .ws-tgg'); await p.waitForTimeout(300); const g1=await box('#wsTest .ws-g'); ok(g1&&g1.x>=-2,w+' : tiroir de gauche ouvert');
   if(CAPT) await p.screenshot({path:CAPT+'/WS-'+w+'-tiroir.png'});
   const pb=await box('#wsTest .ws-g .ws-pb'); ok(pb&&pb.h>=44,w+' : titre de panneau ≥ 44 px');
   await p.touchscreen.tap(w-8,500); await p.waitForTimeout(300); const g4=await box('#wsTest .ws-g'); ok(g4&&g4.x+g4.w<=2,w+' : un appui sur la zone centrale referme le tiroir');
   ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),w+' : pas de défilement horizontal');
  }
  ok(errs.length===0,w+' : aucune erreur de page '+errs.join('|')); await ctx.close();
 }
 await b.close(); console.log(n+' tests, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
