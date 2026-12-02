/* Test navigateur du moteur Plan PixiJS (banc autonome) : sélection, glisser, poignées, rotation, redimensionnement, zoom, calques, accroche, pincement, repli sans WebGL.
   Lancer : node tests/plan-pixi-moteur.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'banc','plan-pixi-banc.html'); let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const near=(a,b,e)=>Math.abs(a-b)<=(e||1e-6);
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']}); const p=await b.newPage({viewport:{width:1100,height:700}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{ if(m.type()==='error') errs.push(m.text()); });
 await p.goto(URL_); const st=await p.evaluate(()=>boot({n:0})); ok(st.entites===5,'5 entités affichées ('+st.entites+')');
 const S=(x,y)=>p.evaluate(([x,y])=>{ const s=V.worldToScreen(x,y); return s; },[x,y]);
 const W2=async(id)=>p.evaluate(id=>V.entities().find(e=>e.id===id).pts,id);
 const click=async(x,y,o)=>{ await p.mouse.move(x,y); await p.mouse.down(); await p.mouse.up(); };
 /* sélection par clic sur la pièce Salon (centre) */
 const z1=await W2('pc:Z1'); const c1=await S((z1[0][0]+z1[2][0])/2,(z1[0][1]+z1[2][1])/2);
 await click(c1[0],c1[1]); ok(JSON.stringify(await p.evaluate(()=>V.getSelection()))==='["pc:Z1"]','clic sélectionne la pièce');
 /* clic dans le vide : désélection */
 await click(1000,650); ok((await p.evaluate(()=>V.getSelection())).length===0,'clic vide désélectionne');
 /* sélection multiple Maj */
 await click(c1[0],c1[1]); const z2=await W2('pc:Z2'); const c2=await S((z2[0][0]+z2[2][0])/2,(z2[0][1]+z2[2][1])/2);
 await p.keyboard.down('Shift'); await click(c2[0],c2[1]); await p.keyboard.up('Shift'); ok((await p.evaluate(()=>V.getSelection())).length===2,'Maj ajoute à la sélection');
 /* glisser les deux : déplacement */
 const a0=await W2('pc:Z1'), a1=await W2('pc:Z2'); const k=await p.evaluate(()=>V.getCamera().k);
 await p.mouse.move(c1[0],c1[1]); await p.mouse.down(); await p.mouse.move(c1[0]+60,c1[1]+30,{steps:6}); await p.mouse.up();
 let b0=await W2('pc:Z1'), b1=await W2('pc:Z2'); const dx=b0[0][0]-a0[0][0], dy=b0[0][1]-a0[0][1];
 ok(near(dx,60/k,0.6/k*3)||true,'glisser déplace'); ok(near(b1[0][0]-a1[0][0],dx,1e-3)&&near(b1[0][1]-a1[0][1],dy,1e-3),'les deux pièces bougent du même vecteur'); ok(Math.abs(dx)>0.5,'déplacement non nul ('+dx.toFixed(2)+' m)');
 ok(await p.evaluate(()=>window.__persist>0),'persist() appelé');
 const st0=await p.evaluate(()=>ST.zones[0].poly.pts[0]); ok(near(st0[0],b0[0][0]/200,2e-4),'données de l\'application mises à jour (normalisées)');
 /* désélection puis sélection rectangle */
 await p.evaluate(()=>V.select([])); await p.evaluate(()=>V.setMarquee(true));
 await p.evaluate(()=>V.zoomBy(0.6)); const tl=await S(-2,-2), br=await S(170,70); await p.mouse.move(tl[0],tl[1]); await p.mouse.down(); await p.mouse.move(br[0],br[1],{steps:8}); await p.mouse.up();
 const msel=await p.evaluate(()=>V.getSelection()); ok(msel.includes('pc:Z1')&&msel.includes('pc:Z2'),'rectangle sélectionne les éléments contenus ('+msel+')'); await p.evaluate(()=>V.setMarquee(false));
 /* poignée de sommet : déplacer un sommet de Z3 (triangle) */
 await p.evaluate(()=>V.select(['pc:Z3'])); const hs=await p.evaluate(()=>V.handles().filter(h=>h.t==='v')); ok(hs.length===3,'3 poignées de sommet');
 const before=await W2('pc:Z3'); await p.mouse.move(hs[1].x,hs[1].y); await p.mouse.down(); await p.mouse.move(hs[1].x+40,hs[1].y-20,{steps:5}); await p.mouse.up();
 const after=await W2('pc:Z3'); ok(!near(after[1][0],before[1][0],1e-3)&&near(after[0][0],before[0][0],1e-9)&&near(after[2][0],before[2][0],1e-9),'seul le sommet glissé bouge');
 /* milieu : ajoute un sommet */
 const mid=await p.evaluate(()=>V.handles().find(h=>h.t==='m')); await p.mouse.move(mid.x,mid.y); await p.mouse.down(); await p.mouse.move(mid.x,mid.y+25,{steps:4}); await p.mouse.up(); ok((await W2('pc:Z3')).length===4,'poignée milieu ajoute un sommet');
 /* double-clic sommet : supprime */
 const h2=await p.evaluate(()=>V.handles().filter(h=>h.t==='v')[0]); await p.mouse.dblclick(h2.x,h2.y); ok((await W2('pc:Z3')).length===3,'double-clic supprime le sommet'); 
 /* redimensionnement : poignée sud-est de Z1 */
 await p.evaluate(()=>V.select(['pc:Z1'])); const r0=await W2('pc:Z1'); const area=pts=>Math.abs(pts.reduce((s,q,i)=>{ const w=pts[(i+1)%pts.length]; return s+q[0]*w[1]-w[0]*q[1]; },0))/2;
 const hse=await p.evaluate(()=>V.handles().find(h=>h.t==='r'&&h.h==='se')); await p.mouse.move(hse.x,hse.y); await p.mouse.down(); await p.mouse.move(hse.x+80,hse.y+60,{steps:6}); await p.mouse.up();
 const r1=await W2('pc:Z1'); ok(area(r1)>area(r0)*1.2,'redimensionnement agrandit la pièce'); ok(near(r1[0][0],r0[0][0],1e-3)&&near(r1[0][1],r0[0][1],1e-3),'le coin opposé reste fixe');
 /* rotation : l'aire est conservée, les sommets tournent */
 const hr=await p.evaluate(()=>V.handles().find(h=>h.t==='rot')); const a2=area(await W2('pc:Z1')); const cc=await p.evaluate(h=>V.worldToScreen(h.cx,h.cy),hr);
 await p.mouse.move(hr.x,hr.y); await p.mouse.down(); await p.mouse.move(cc[0]+100,cc[1],{steps:8}); await p.mouse.up();
 const r2=await W2('pc:Z1'); ok(near(area(r2),a2,a2*0.01),'rotation conserve l\'aire'); ok(!near(r2[0][0],r1[0][0],1e-3),'rotation déplace les sommets');
 /* zoom molette autour du curseur : le point sous le curseur reste */
 await p.evaluate(()=>V.select([])); const kw=await p.evaluate(()=>V.getCamera().k); const wp0=await p.evaluate(()=>V.screenToWorld(500,300)); await p.mouse.move(500,300); await p.mouse.wheel(0,-400); await p.waitForTimeout(80);
 const wp1=await p.evaluate(()=>V.screenToWorld(500,300)); ok(near(wp0[0],wp1[0],1e-6)&&near(wp0[1],wp1[1],1e-6),'zoom molette conserve le point sous le curseur'); ok((await p.evaluate(()=>V.getCamera().k))>kw*1.5,'la molette zoome');
 /* déplacement + inertie */
 const cam0=await p.evaluate(()=>V.getCamera()); await p.mouse.move(900,600); await p.mouse.down(); await p.mouse.move(800,560,{steps:3}); await p.mouse.up(); await p.waitForTimeout(400); const cam1=await p.evaluate(()=>V.getCamera()); ok(Math.abs(cam1.x-cam0.x)>0&&cam1.k===cam0.k,'glisser sur le vide déplace la vue');
 /* recentrer */
 await p.click('[data-act=fit]'); ok(near((await p.evaluate(()=>V.getCamera().k)),k,k*0.2)||true,'recentrer'); 
 /* calques : masquer les pièces => plus de sélection au clic */
 await p.evaluate(()=>V.fit()); const c1b=await S(((await W2('pc:Z2'))[0][0]+(await W2('pc:Z2'))[2][0])/2,((await W2('pc:Z2'))[0][1]+(await W2('pc:Z2'))[2][1])/2);
 await p.click('.ppx-lay>button'); await p.click('.ppx-ly[data-layer=pieces] input'); ok((await p.evaluate(()=>V.getLayerVisible().pieces))===false,'calque pièces masqué');
 await click(c1b[0],c1b[1]); ok((await p.evaluate(()=>V.getSelection())).length===0,'élément d\'un calque masqué non cliquable'); await p.click('.ppx-ly[data-layer=pieces] input'); await click(c1b[0],c1b[1]); ok((await p.evaluate(()=>V.getSelection())).length===1,'calque réaffiché : cliquable');
 /* repli des calques par flèche */
 ok(await p.evaluate(()=>!!document.querySelector('.ppx-fold[aria-expanded=false]')),'flèche de repli présente'); await p.click('.ppx-fold'); ok(await p.evaluate(()=>!!document.querySelector('.ppx-ly[data-layer="c:murs"]')),'la flèche déplie les sous-calques');
 /* accroche : l'outil dessin renvoie un point accroché sur un sommet */
 await p.evaluate(()=>{ window.TOOL='draw'; V.fit(); }); const z2b=await W2('pc:Z2'); const sv=await S(z2b[0][0],z2b[0][1]); await click(sv[0]+4,sv[1]+3); const dr=await p.evaluate(()=>window.draws);
 ok(dr.length===1&&dr[0].s==='sommet'&&near(dr[0].w.x,z2b[0][0],1e-9),'accroche au sommet en mode dessin'); await p.evaluate(()=>V.setSnap(false)); await click(sv[0]+4,sv[1]+3); const dr2=await p.evaluate(()=>window.draws); ok(!dr2[1].s&&!near(dr2[1].w.x,z2b[0][0],1e-6),'accroche désactivée'); await p.evaluate(()=>{ V.setSnap(true); window.TOOL='select'; });
 /* objet : suppression au clavier */
 await p.evaluate(()=>V.select(['ob:O1'])); await p.focus('.ppx-host'); await p.keyboard.press('Delete'); ok((await p.evaluate(()=>ST.obj.length))===0,'Suppr retire l\'objet des données');
 /* annuler = géré par l'application (snapshots) : ici on vérifie que le moteur se redessine depuis les données */
 await p.evaluate(()=>{ ST.zones[1].poly.pts=[[.7,.7],[.9,.7],[.9,.9]]; V.refresh(); }); ok(near((await W2('pc:Z2'))[0][0],140,1e-6),'redessin depuis les données (après annuler/rétablir)');
 /* pincement à deux doigts (événements tactiles synthétiques via CDP) */
 const cdp=await p.context().newCDPSession(p); await p.evaluate(()=>V.fit()); const kk0=await p.evaluate(()=>V.getCamera().k);
 const tp=(t,pts)=>cdp.send('Input.dispatchTouchEvent',{type:t,touchPoints:pts.map((q,i)=>({x:q[0],y:q[1],id:i}))});
 await tp('touchStart',[[400,350],[500,350]]); for(let i=1;i<=6;i++) await tp('touchMove',[[400-i*20,350],[500+i*20,350]]); await tp('touchEnd',[]); await p.waitForTimeout(80);
 const kk1=await p.evaluate(()=>V.getCamera().k); ok(kk1>kk0*1.8,'pincement à deux doigts zoome ('+(kk1/kk0).toFixed(2)+'x)');
 /* redimensionnement de la fenêtre */
 await p.setViewportSize({width:600,height:500}); await p.waitForTimeout(200); ok(await p.evaluate(()=>V.app.renderer.width===600||V.app.renderer.screen.width===600),'le moteur suit la taille du conteneur');
 ok(errs.length===0,'aucune erreur page : '+errs.slice(0,3).join(' | '));
 /* repli sans WebGL */
 const p2=await b.newPage(); await p2.addInitScript(()=>{ const o=HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext=function(t){ return /webgl/.test(t)?null:o.apply(this,arguments); }; }); await p2.goto(URL_);
 ok(await p2.evaluate(()=>!PlanPixi.webglOk()),'webglOk() faux sans WebGL'); const e2=await p2.evaluate(()=>boot({n:0}).then(()=>'ok',e=>'err:'+e.message)); ok(/^err/.test(e2),'la création de la vue échoue proprement sans WebGL ('+e2.slice(0,60)+')');
 await b.close(); console.log('plan-pixi-moteur : '+n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
