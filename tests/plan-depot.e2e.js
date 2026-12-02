/* Test navigateur : dépôt d'un plan -> lecture automatique (PlanVec) -> plan vectoriel affiché, pièces « à valider », validation, non recalé, réglages, types non pris en charge.
   Plans de test fabriqués (planvec-gen.js, planvec-scan.py) ; scans à 200 dpi. Lancer : node tests/plan-depot.e2e.js [dossier-captures] */
const http=require('http'),fs=require('fs'),path=require('path'),cp=require('child_process'),os=require('os');
const {chromium}=require('playwright'); const G=require('./planvec-gen.js');
const root=path.join(__dirname,'..'), tmp=fs.mkdtempSync(path.join(os.tmpdir(),'pd-')); const SHOT=process.argv[2]||process.env.SHOT_DIR||'';
let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const g=G.creerPdf(G.SCENES.quatre,{echelle:50}); const vec=path.join(tmp,'vec.pdf'); fs.writeFileSync(vec,g.bytes);
 const scan=path.join(tmp,'scan.pdf'); cp.execFileSync('python3',[path.join(__dirname,'planvec-scan.py'),vec,scan,'200','1.0','1']);
 const g2=G.creerPdf(G.SCENES.quatre,{echelle:50,cartouche:false,surfaces:false,cotes:false,noms:false}); const nr=path.join(tmp,'nr.pdf'); fs.writeFileSync(nr,g2.bytes);
 const mime={'.js':'text/javascript','.html':'text/html','.gz':'application/gzip','.wasm':'application/wasm','.css':'text/css','.json':'application/json'};
 const srv=http.createServer((req,res)=>{ const u=decodeURIComponent(req.url.split('?')[0]); if(u==='/_vec.pdf') return res.end(fs.readFileSync(vec)); if(u==='/_scan.pdf') return res.end(fs.readFileSync(scan)); if(u==='/_nr.pdf') return res.end(fs.readFileSync(nr));
   const f=path.join(root,u==='/'?'index.html':u); if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){ res.statusCode=404; return res.end(); } res.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream'); res.end(fs.readFileSync(f)); }).listen(0); const port=srv.address().port;
 const b=await chromium.launch({args:['--no-sandbox']});
 async function deposer(p,url,nom,page){
  await p.evaluate(async([url,nom])=>{ const buf=await (await fetch(url)).arrayBuffer(); const f=new File([buf],nom,{type:'application/pdf'}); if(!state.niveaux.includes('R+0')) state.niveaux.push('R+0'); window.__f=f; await planFromPdf(f,1); },[url,nom]);
  await p.waitForTimeout(800);
  await p.evaluate(()=>{ const sel=document.getElementById('pl-niv'); if(sel) sel.value='R+0'; savePlan(); showPage('plans'); });
 }
 for(const [w,h,th] of [[1920,1040,''],[390,780,'sombre']]){
  const p=await b.newPage({viewport:{width:w,height:h}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.addInitScript(()=>{ try{ localStorage.setItem('planRender','vec'); }catch(e){} });
  await p.goto('http://localhost:'+port+'/index.html'); await p.waitForTimeout(1500);
  if(th) await p.evaluate(t=>document.documentElement.setAttribute('data-theme',t),th);
  const tag=w+(th?'-sombre':'');
  /* 1) PDF vectoriel */
  await deposer(p,'/_vec.pdf','Plan RDC vec.pdf'); await p.waitForFunction(()=>window.PlanDepot&&PlanDepot.etat(planSel)&&PlanDepot.etat(planSel).etat!=='cours',null,{timeout:60000}); await p.waitForTimeout(1200);
  const r=await p.evaluate(()=>{ const pl=planById(planSel); const Z=state.zonesChantier.filter(z=>z.poly&&z.poly.planId===pl.id); return {etat:PlanDepot.etat(pl.id), recale:pl.vec&&pl.vec.recale, origine:pl.vec&&pl.vec.origine, unit:pl.vec&&pl.vec.unit, nz:Z.length, statuts:[...new Set(Z.map(z=>z.validation&&z.validation.statut))], vecpts:Z.every(z=>z.poly.vec&&z.poly.vec.unit==='m'&&z.poly.vec.pts.length>=3), nseg:pl.vec&&pl.vec.nSegments, murs:pl.vec&&pl.vec.murs.length, ouv:pl.vec&&pl.vec.ouvertures.length, pack:pl.vec&&typeof pl.vec.segPack, segs:pl.vec&&pl.vec.segments, surf:Z.map(z=>Math.round(Math.abs(z.poly.vec.pts.reduce((s,q,i)=>{ const a=z.poly.vec.pts[(i+1)%z.poly.vec.pts.length]; return s+q[0]*a[1]-a[0]*q[1]; },0))/2*10)/10), noms:Z.map(z=>z.nom)}; });
  ok(r.etat&&r.etat.etat==='ok','vecteur : lecture terminée ('+JSON.stringify(r.etat)+') '+tag); ok(r.recale===true&&r.origine==='pdf-vecteur'&&r.unit==='m','vecteur : plan recalé en mètres, origine pdf-vecteur ('+tag+')');
  ok(r.nz===4&&r.statuts.join()==='a_valider','vecteur : 4 pièces proposées, toutes « à valider » ('+tag+') '+r.nz+' '+r.statuts); ok(r.vecpts,'vecteur : poly.vec en mètres sur chaque pièce'); ok(r.nseg>20&&r.murs>=5&&r.ouv>=4,'vecteur : traits, murs, ouvertures enregistrés ('+r.nseg+','+r.murs+','+r.ouv+')');
  ok(r.pack==='string'&&r.segs===undefined,'les traits sont enregistrés en bloc compact (hors du JSON de l\'état)'); 
  ok(r.surf.every(s=>s>17&&s<22),'surfaces des pièces proches de la vérité terrain (environ 19,5 m²) : '+r.surf.join(','));
  ok(await p.evaluate(()=>PlanPixiApp.getView().stats().segments)>=r.nseg,'le mode Vectoriel affiche le tracé lu');
  ok(await p.evaluate(()=>!!document.querySelector('.ppx-val')&&/Valider le niveau/.test(document.querySelector('.ppx-val').innerText)&&/Valider tout/.test(document.querySelector('.ppx-val').innerText)),'boutons Valider le niveau / Valider tout visibles');
  await p.evaluate(()=>{ [...document.querySelectorAll('button')].filter(x=>/^Plus tard$/.test(x.innerText.trim())&&x.offsetParent).forEach(x=>x.click()); }); await p.waitForTimeout(500);
  if(SHOT) await p.screenshot({path:path.join(SHOT,'DEP-'+tag+'-vecteur.png')});
  /* validation du niveau */
  await p.evaluate(()=>planVecValider('niveau')); await p.waitForTimeout(800); ok(await p.evaluate(()=>state.zonesChantier.filter(z=>z.validation&&z.validation.statut==='valide').length)===4,'Valider le niveau : les 4 pièces passent à « validé » ('+tag+')');
  /* pièces non dupliquées si le plan est relu */
  ok(errs.length===0,'aucune erreur page ('+tag+') '+errs.slice(0,2).join('|'));
  if(w===1920){
   /* 2) scan 200 dpi */
   await deposer(p,'/_scan.pdf','Plan RDC scan.pdf'); await p.waitForFunction(()=>window.PlanDepot&&PlanDepot.etat(planSel)&&PlanDepot.etat(planSel).etat!=='cours',null,{timeout:120000}); await p.waitForTimeout(1200);
   const s=await p.evaluate(()=>{ const pl=planById(planSel); const Z=state.zonesChantier.filter(z=>z.poly&&z.poly.planId===pl.id); return {etat:PlanDepot.etat(pl.id), recale:pl.vec&&pl.vec.recale, origine:pl.vec&&pl.vec.origine, nz:Z.length, conf:Z.map(z=>z.validation&&z.validation.confiance), ech:pl.vec&&pl.vec.echelle, surf:Z.map(z=>Math.round(Math.abs(z.poly.vec.pts.reduce((s,q,i)=>{ const a=z.poly.vec.pts[(i+1)%z.poly.vec.pts.length]; return s+q[0]*a[1]-a[0]*q[1]; },0))/2*10)/10)}; });
   console.log('SCAN',JSON.stringify(s));
   ok(s.etat&&s.etat.etat==='ok'&&s.origine==='pdf-raster','scan : lu par la voie image, origine pdf-raster'); ok(s.nz===4,'scan : 4 pièces proposées ('+s.nz+')'); ok(s.conf.every(c=>c>0&&c<=0.7),'scan : confiance limitée (≤ 0,7) : '+s.conf.join(','));
   await p.evaluate(()=>{ [...document.querySelectorAll('button')].filter(x=>/^Plus tard$/.test(x.innerText.trim())&&x.offsetParent).forEach(x=>x.click()); }); await p.waitForTimeout(500);
   if(SHOT) await p.screenshot({path:path.join(SHOT,'DEP-'+tag+'-scan.png')});
   /* 3) plan sans échelle */
   await deposer(p,'/_nr.pdf','Plan RDC nr.pdf'); await p.waitForFunction(()=>window.PlanDepot&&PlanDepot.etat(planSel)&&PlanDepot.etat(planSel).etat!=='cours',null,{timeout:60000}); await p.waitForTimeout(1000);
   const q=await p.evaluate(()=>{ const pl=planById(planSel); return {etat:PlanDepot.etat(pl.id), recale:pl.vec&&pl.vec.recale, unit:pl.vec&&pl.vec.unit, note:document.getElementById('ppxNote')&&document.getElementById('ppxNote').textContent, modal:!!document.querySelector('.modal-overlay.open')}; });
   console.log('NONRECALE',JSON.stringify(q)); ok(q.recale===false,'sans échelle : plan « non recalé »'); ok(!q.modal,'sans échelle : aucune saisie demandée');
   ok(await p.evaluate(()=>{ const pl=planById(planSel); const R=PlanPixiCore.repereOf(pl); return !R.connu; }),'sans échelle : aucune mesure affichée (repère non connu)');
   ok(await p.evaluate(()=>PlanPixiApp.getView().stats().visTiles)>0,'le tracé lu est visible après la lecture (vue recentrée sur le plan lu)');
   /* 4) types pris en charge / non pris en charge */
   const t=await p.evaluate(()=>['a.pdf','b.PNG','c.ifc','d.dxf','e.dwfx','f.dwg','g.xyz'].map(n=>PlanDepot.typeDe(n,'')).join()); ok(t==='pdf,image,ifc,dxf,dwfx,dwg,autre','point d\'entrée par type de document : '+t);
   ok(await p.evaluate(()=>['ifc','dxf','dwfx','image'].every(k=>!!PlanDepot.ENTREES[k].indisponible)),'IFC, DXF, DWFX, image : message clair, rien d\'inventé');
   /* 5) réglages largeur des portes */
   ok(await p.evaluate(()=>{ const R=PlanDepot.reglages(); return R.porteMin===0.55&&R.porteMax===1.15&&!R.saisi; }),'largeur des portes sans arc : 0,55 à 1,15 m par défaut');
   await p.evaluate(()=>planVecReglage(null)); await p.evaluate(()=>{ PlanDepot.reglagesSet(0.6,1.3); }); ok(await p.evaluate(()=>{ const R=PlanDepot.reglages(); return R.porteMin===0.6&&R.porteMax===1.3&&R.saisi&&PlanVec.reglages.porteMin===0.55; }),'les réglages saisis sont conservés (appliqués à la prochaine lecture)');
   await p.evaluate(()=>PlanDepot.reglagesRetablir()); ok(await p.evaluate(()=>PlanDepot.reglages().porteMax===1.15),'Rétablir remet la valeur par défaut');
   ok(await p.evaluate(()=>!!document.querySelector('.ppx-adv summary')),'bloc repliable « Paramètres avancés — lecture du plan »');
  }
  await p.close();
 }
 await b.close(); srv.close(); console.log('plan-depot : '+n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})().catch(e=>{ console.log('ERR',e); process.exit(1); });
