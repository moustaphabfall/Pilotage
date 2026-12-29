/* Test navigateur : Poutre continue — le volume 3D suit la section b×h (et celle de chaque travée), aucune armature dans le volume 3D,
   section propre par travée (liste repliée, Tout déplier / Tout replier, Fermer, coupe choisie par travée), calcul refusé si la section varie.
   Lancer : node tests/poutre-3d-section.e2e.js   (playwright et chromium requis) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 const ctx=await b.newContext({viewport:{width:1180,height:1100},serviceWorkers:'block',deviceScaleFactor:1}), p=await ctx.newPage(), errs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
 await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ localStorage.setItem('pilotage_user',JSON.stringify({id:'u-test',nom:'Testeur'})); localStorage.setItem('pj_mode','"exe"'); }catch(e){} });
 await p.route(/supabase|jsdelivr|googleapis/,r=>r.abort());
 await p.goto(URL_); await p.waitForTimeout(1500);
 await p.evaluate(()=>{ window.__dp=()=>{ const t=state.tasks[0]; return DIM_DATA.dimPC(t); };
  const L=window.L_typesStructure(); state.typesMission=[{id:'TM1',nom:'Élaboration des plans d’exécution – structures en béton armé'}]; state.missions=[{id:'M1',client:'Client Un',typeMissionId:'TM1',projet:'',ouvrages:[]}]; state.tasks=[{id:'B1',quoi:'Poutre B1',niveau:'RDC',etat:'afaire',pct:0,missionId:'M1',typeStructureId:L.find(x=>x.nom==='Poutres & éléments horizontaux').id}]; try{renderAll();}catch(e){} window.pjOpenLib(); try{ if(window.pilotageType&&window.pilotageType()==='bureau_etudes') window.beMissionOpen(state.missions[0]); const mid=window.pjDimLock&&window.pjDimLock(); if(mid){ state.tasks.forEach(t=>{ t.metierId=mid.id; }); persist(); renderAll(); } }catch(e){} });
 await p.waitForTimeout(700);
 const lg=p.locator('#pjDb tr[data-id="B1"] td[data-ted="tache"] .pjd-nm');
 const ouvrir=async()=>{ await lg.click(); await p.waitForTimeout(500); await lg.dblclick(); await p.waitForTimeout(800); };
 const refaire=async fn=>{ await p.evaluate(fn=>{ try{closeModal();}catch(e){} (new Function('dp',fn))(window.__dp()); },fn); await p.waitForTimeout(150); await ouvrir(); };
 await ouvrir();
 ok(await p.evaluate(()=>!!document.querySelector('#modalBody .pjBeamRoot svg.pcSvg')),'le schéma de la poutre est affiché (espace BE, type Poutres)');
 /* géométrie du volume 3D : une entrée par travée {h: hauteur de face, dx, dy, w} */
 const geo=()=>p.evaluate(()=>{ const sv=document.querySelector('#modalBody svg.pcSvg'); const pts=e=>e.getAttribute('points').trim().split(/\s+/).map(s=>s.split(',').map(Number));
  const tops=[...sv.querySelectorAll(':scope > polygon')].map(pts).filter(q=>q.length===4&&Math.abs(q[0][1]-q[1][1])<1e-6&&q[2][0]>q[1][0]);
  const fr=[...sv.querySelectorAll(':scope > rect[stroke-width="1.6"]')].map(r=>({x:+r.getAttribute('x'),w:+r.getAttribute('width'),h:+r.getAttribute('height')}));
  return fr.map((r,i)=>({h:r.h,w:r.w,dx:tops[i]?tops[i][2][0]-tops[i][1][0]:null,dy:tops[i]?tops[i][1][1]-tops[i][2][1]:null})); });
 const hdr=()=>p.evaluate(()=>document.querySelector('#modalBody svg.pcSvg').getAttribute('viewBox')+'|'+document.querySelector('#modalBody svg.pcSvg').getAttribute('height'));
 /* DEMANDE 1 : le rapport profondeur/hauteur suit b/h */
 const fill=async(k,v)=>{ const i=p.locator('#modalBody svg.pcSvg [data-pc-i="'+k+'"]'); await i.fill(String(v)); await i.dispatchEvent('change'); await p.waitForTimeout(250); };
 const cas=[[20,50],[50,20],[30,30],[15,100],[100,30]]; const prev=[]; let vb0=null;
 for(const [bb,hh] of cas){
  await fill('b_cm',bb); await fill('h_cm',hh); const g=(await geo())[0];
  const prof=g.dx/0.7, attendu=bb*(g.h/hh);
  ok(g.dx>0&&Math.abs(prof-attendu)<0.6,'b='+bb+' h='+hh+' : profondeur 3D ('+prof.toFixed(1)+') proportionnelle à b à l’échelle de h ('+attendu.toFixed(1)+')');
  ok(Math.abs(g.dy/g.dx-5/7)<0.05,'b='+bb+' h='+hh+' : projection oblique cohérente');
  ok(!prev.some(q=>Math.abs(q.dx-g.dx)<0.01&&Math.abs(q.h-g.h)<0.01),'b='+bb+' h='+hh+' : le dessin 3D change avec la section');
  prev.push(g);
 }
 const A=prev[0],Bq=prev[1]; ok(Bq.dx/Bq.h>A.dx/A.h,'plus large que haut → volume plus profond que haut (50×20 > 20×50)');
 ok(prev[3].dx/prev[3].h<0.2&&prev[4].dx/prev[4].h>1.5,'15×100 : étroit ; 100×30 : large');
 /* aucune armature dans le volume 3D, pour tous les matériaux ; la coupe n'en dessine plus non plus (retrait demandé par le propriétaire) */
 for(const m of ['beton_arme','acier','bois','beton_precontraint','aluminium','maconnerie']){
  await refaire('dp.materiau="'+m+'";dp.b_cm=25;dp.h_cm=50;');
  const r=await p.evaluate(()=>{ const sv=document.querySelector('#modalBody svg.pcSvg'); const rb=[...sv.querySelectorAll(':scope > line,:scope > path')].filter(e=>/pcm-rebar/.test(e.getAttribute('style')||'')).length;
   const coupe=[...sv.querySelectorAll(':scope > circle')].filter(e=>/pcm-rebar/.test(e.getAttribute('style')||'')).length; return {rb,coupe,boxes:sv.querySelectorAll(':scope > rect[stroke-width="1.6"]').length}; });
  ok(r.rb===0,m+' : aucun trait d’armature (barre, câble) dans le volume 3D ('+r.rb+')'); ok(r.boxes===1,m+' : volume 3D dessiné');
  ok(r.coupe===0,m+' : plus d\u2019armature dans la coupe cotée ('+r.coupe+')');
  ok(await p.evaluate(()=>!/c = [\d,.]+ cm/.test(document.querySelector('#modalBody svg.pcSvg').textContent)),m+' : plus de cote d\u2019enrobage dans la coupe');
 }
 await refaire('dp.materiau="beton_arme";dp.b_cm=20;dp.h_cm=50;');
 /* rétro-compatibilité : aucune clé ajoutée, aucun message de blocage */
 ok(await p.evaluate(()=>{ const t=window.__dp().travees[0]; return t.sectionPropre===undefined&&t.b_cm===undefined&&t.h_cm===undefined; }),'par défaut : la travée n’a aucune section propre (elle hérite)');
 ok(await p.evaluate(()=>!/Section variable/.test(document.getElementById('modalBody').textContent)),'par défaut : pas de message « Section variable »');
 /* DEMANDE 2 : deux travées, liste repliée par défaut */
 await p.click('#modalBody svg.pcSvg [data-pc-act="addSpan"][data-pc-side="right"]'); await p.waitForTimeout(300);
 ok(await p.evaluate(()=>window.__dp().travees.length===2),'une travée ajoutée');
 await p.evaluate(()=>{ const h=[...document.querySelectorAll('#modalBody .dimFoldH')].find(x=>/G[ée]om[ée]trie/i.test(x.textContent)); const a=h&&h.querySelector('.dimArw'); if(a&&a.getAttribute('aria-pressed')==='false') a.click(); }); await p.waitForTimeout(250);
 const st=()=>p.evaluate(()=>({hd:document.querySelectorAll('#modalBody .pcSecHd').length,bodies:document.querySelectorAll('#modalBody .pcSecBody').length,sel:(document.querySelector('#modalBody .pcSecTx')||{}).textContent||''}));
 let s=await st(); ok(s.hd===2&&s.bodies===0,'« Section de la travée n » : une ligne par travée, tout replié par défaut');
 ok(/Coupe · travée 1\/2/.test(s.sel)&&/section commune/.test(s.sel),'la coupe affiche la travée 1 (section commune) : '+s.sel);
 await p.click('#modalBody [data-pc-act="secAll"][data-pc-open="1"]'); await p.waitForTimeout(200); s=await st(); ok(s.bodies===2,'Tout déplier');
 await p.click('#modalBody [data-pc-act="secAll"][data-pc-open="0"]'); await p.waitForTimeout(200); s=await st(); ok(s.bodies===0,'Tout replier');
 /* ouvrir la travée 2, section propre 30 × 80 */
 await p.click('#modalBody .pcSecHd[data-pc-idx="1"]'); await p.waitForTimeout(200); s=await st(); ok(s.bodies===1,'une travée dépliée');
 ok(/travée 2\/2/.test(s.sel),'ouvrir la travée 2 la montre dans la coupe');
 ok(await p.evaluate(()=>{ const c=document.querySelector('#modalBody .pcSecBody input[type=checkbox]'); const bi=document.querySelector('#modalBody .pcSecBody input[data-pc-i="travees.1.b_cm"]'); return !c.checked&&bi.disabled; }),'section propre décochée : champs b, h désactivés (valeur héritée affichée)');
 await p.check('#modalBody .pcSecBody input[type=checkbox]'); await p.waitForTimeout(250);
 ok(await p.evaluate(()=>{ const t=window.__dp().travees[1]; return t.sectionPropre===true&&t.b_cm===20&&t.h_cm===50; }),'cocher : section propre initialisée à la section globale');
 const fi=async(k,v)=>{ const i=p.locator('#modalBody .pcSecBody input[data-pc-i="'+k+'"]'); await i.fill(String(v)); await i.dispatchEvent('change'); await p.waitForTimeout(250); };
 await fi('travees.1.b_cm',30); await fi('travees.1.h_cm',80);
 ok(await p.evaluate(()=>{ const d=window.__dp(); return d.b_cm===20&&d.h_cm===50&&d.travees[1].b_cm===30&&d.travees[1].h_cm===80&&d.travees[0].b_cm===undefined; }),'la section de la travée 2 change, la section globale et la travée 1 non');
 let g2=await geo();
 ok(g2.length===2&&g2[1].h>g2[0].h+5,'3D : la travée 2 (h=80) est plus haute que la travée 1 (h=50) ('+g2.map(q=>q.h.toFixed(1))+')');
 ok(Math.abs(g2[1].dx/0.7-30*(g2[1].h/80))<0.6&&Math.abs(g2[0].dx/0.7-20*(g2[0].h/50))<0.6,'3D : la profondeur de chaque travée suit SA largeur b');
 ok(await p.evaluate(()=>{ const sv=document.querySelector('#modalBody svg.pcSvg'); const ends=[...sv.querySelectorAll(':scope > polygon')].filter(e=>{ const q=e.getAttribute('points').trim().split(/\s+/).map(s=>s.split(',').map(Number)); return q.length===4&&Math.abs(q[0][0]-q[1][0])>0&&Math.abs(q[0][1]-q[1][1])>1e-6&&Math.abs(q[1][0]-q[2][0])<1e-6; }); return ends.length===2; }),'3D : une tranche au raccord entre deux sections différentes (et au bout)');
 s=await st(); ok(/travée 2\/2/.test(s.sel)&&/section propre/.test(s.sel),'la coupe suit la travée 2 (section propre) : '+s.sel);
 ok(await p.evaluate(()=>{ const sv=document.querySelector('#modalBody svg.pcSvg'); return sv.querySelector('[data-pc-i="travees.1.b_cm"]').value==='30'&&sv.querySelector('[data-pc-i="travees.1.h_cm"]').value==='80'; }),'la coupe cotée affiche et édite la section de la travée 2');
 await p.click('#modalBody svg.pcSvg [data-pc-act="secPrev"]'); await p.waitForTimeout(250);
 ok(await p.evaluate(()=>{ const sv=document.querySelector('#modalBody svg.pcSvg'); return sv.querySelector('[data-pc-i="b_cm"]').value==='20'&&/travée 1\/2/.test(sv.querySelector('.pcSecTx').textContent); }),'flèche ‹ : la coupe revient à la travée 1 (section globale)');
 await p.click('#modalBody svg.pcSvg [data-pc-act="secNext"]'); await p.waitForTimeout(250);
 ok(await p.evaluate(()=>/travée 2\/2/.test(document.querySelector('#modalBody svg.pcSvg .pcSecTx').textContent)),'flèche › : travée 2');
 /* calcul : refus clair, rien d’approché en silence */
 ok(await p.evaluate(()=>{ const bx=document.querySelector('#modalBody .dimErrBox'); return !!bx&&/Section variable : calcul pas encore pris en compte/.test(bx.textContent); }),'message visible « Section variable : calcul pas encore pris en compte »');
 const refus=await p.evaluate(async()=>{ const dp=window.__dp(); dp.charges=[{type:'G',forme:'repartie',repere:'global',nu_gauche_m:0,valeur_gauche:20}]; try{ await window.pjDimensionnerSelection(['B1']); }catch(e){ return 'exc:'+e.message; } return {res:!!dp.resultats,statut:dp.statut||null}; });
 ok(refus&&refus.res===false,'le calcul « Dimensionner » est refusé quand la section varie ('+JSON.stringify(refus)+')'); await p.waitForTimeout(500);
 /* section propre identique à la globale : pas de blocage ; calcul possible */
 await p.evaluate(()=>{ try{closeModal();}catch(e){} }); await p.waitForTimeout(200);
 await p.evaluate(()=>{ const d=window.__dp(); d.travees[1].b_cm=20; d.travees[1].h_cm=50; });
 ok(await p.evaluate(()=>{ const d=window.__dp(); return d.travees[1].sectionPropre===true; }),'(préparation) section propre égale à la globale');
 const calc=await p.evaluate(async()=>{ const d=window.__dp(); try{ await window.pjDimensionnerSelection(['B1']); }catch(e){ return 'exc:'+e.message; } return {res:!!d.resultats,statut:d.statut||null}; });
 ok(calc&&calc.res===true,'sections propres identiques à la globale : calcul accepté ('+JSON.stringify(calc)+')'); await p.waitForTimeout(800);
 /* mode déformée (assistant, étape 6) : le dessin ne casse pas */
 await p.evaluate(()=>{ try{closeModal();}catch(e){} }); await p.waitForTimeout(200); await ouvrir(); await p.evaluate(()=>{ const h=[...document.querySelectorAll('#modalBody .dimFoldH')].find(x=>/G[ée]om[ée]trie/i.test(x.textContent)); const a=h&&h.querySelector('.dimArw'); if(a&&a.getAttribute('aria-pressed')==='false') a.click(); }); await p.waitForTimeout(250);
 const dfm=await p.evaluate(()=>{ const ok=!!window.__dp().resultats; window._dimView.B1={view:'wizard',step:6}; const b=document.querySelector('#modalBody [data-pc-act="secAll"]'); if(b) b.click(); return ok; });
 await p.waitForTimeout(500);
 ok(dfm&&await p.evaluate(()=>{ const sv=document.querySelector('#modalBody svg.pcSvg'); return !!sv&&/Déformée/.test(sv.textContent); }),'mode déformée : dessin affiché (étape 6)');
 await p.evaluate(()=>{ try{closeModal();}catch(e){} window._dimView.B1={view:'form',step:1}; });
 /* édition verrouillée après calcul */
 await ouvrir();
 ok(await p.evaluate(()=>!!document.querySelector('#modalBody svg.pcSvg')),'fiche calculée : schéma affiché');
 /* mises en page et cibles tactiles */
 await p.evaluate(()=>{ try{closeModal();}catch(e){} const d=window.__dp(); d.resultats=null; delete d.statut; d.travees[1].b_cm=30; d.travees[1].h_cm=80; d._uiSecOpen={0:true,1:true}; });
 await p.waitForTimeout(150);
 for(const [w,h] of [[1180,900],[1024,800],[820,1000],[600,900],[390,844],[360,800],[844,390]]){
  await p.setViewportSize({width:w,height:h}); await p.waitForTimeout(250); if(!(await p.evaluate(()=>!!document.querySelector('#modalBody svg.pcSvg')))) await ouvrir(); await p.waitForTimeout(500);
  const L=w+'×'+h+' : ';
  const r=await p.evaluate(()=>{ const q=s=>[...document.querySelectorAll(s)];
   const small=q('#modalBody .pcSecHd,#modalBody .pcSecClose,#modalBody .pcSecBtns button,#modalBody .pcSecShow,#modalBody .pcSecBody input[type=number]').filter(e=>{ const r=e.getBoundingClientRect(); return r.height<43.5; }).length;
   const nav=q('#modalBody svg.pcSvg .pcSecNav').map(e=>{ const r=e.getBoundingClientRect(), px=parseFloat(e.style.getPropertyValue('--pt-x'))||0, py=parseFloat(e.style.getPropertyValue('--pt-y'))||0; return Math.min(r.width+2*px,r.height+2*py); });
   return {small,nav,sw:document.documentElement.scrollWidth,iw:window.innerWidth,eye:/👁/.test(document.getElementById('modalBody').innerHTML),nSec:q('#modalBody .pcSecItem').length,
    ico:q('#modalBody .pcSecNav').every(e=>{ const c=getComputedStyle(e); return c.backgroundColor==='rgba(0, 0, 0, 0)'&&parseFloat(c.borderTopWidth)===0; })}; });
  ok(r.nSec===2,L+'liste des sections par travée présente'); ok(r.small===0,L+'zones tactiles de la liste ≥ 44 px ('+r.small+' trop petites)');
  ok(r.nav.length===2&&r.nav.every(x=>x>=43.5),L+'flèches de coupe : zone tactile ≥ 44 px ('+r.nav.map(x=>x.toFixed(0))+')');
  ok(r.sw<=r.iw+1,L+'pas de défilement horizontal'); ok(!r.eye,L+'aucune icône œil'); ok(r.ico,L+'flèches sans cadre ni fond');
  if(process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/sec-'+w+'.png'});
 }
 ok(errs.length===0,'aucune erreur JavaScript : '+errs.slice(0,2).join(' | '));
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
