/* Banc de scans sur le flux intégré (dépôt d'un PDF scanné dans l'application) : résolution, rotation, bruit, plan à pièces en L.
   Mesure pour chaque cas : pièces trouvées, erreur moyenne de surface, échelle lue, temps. Les plans sont fabriqués (planvec-gen.js + planvec-scan.py).
   Lancer : node tests/plan-depot-scans.js  (écrit la synthèse en JSON sur la sortie) */
const http=require('http'),fs=require('fs'),path=require('path'),cp=require('child_process'),os=require('os');
const {chromium}=require('playwright'); const G=require('./planvec-gen.js');
const root=path.join(__dirname,'..'), tmp=fs.mkdtempSync(path.join(os.tmpdir(),'pds-'));
const CAS=[['quatre',200,0,0],['quatre',200,1,1],['quatre',200,1.5,2],['quatre',200,0,3],['quatre',300,0,1],['quatre',150,0,1],['quatre',100,0,1],['six',200,0,1]];
(async()=>{
 const files={}; CAS.forEach((c,i)=>{ const g=G.creerPdf(G.SCENES[c[0]],{echelle:50}); const v=path.join(tmp,'v'+i+'.pdf'); fs.writeFileSync(v,g.bytes); const s=path.join(tmp,'s'+i+'.pdf'); cp.execFileSync('python3',[path.join(__dirname,'planvec-scan.py'),v,s,String(c[1]),String(c[2]),String(c[3])]); files['/_s'+i+'.pdf']=s; c.truth=G.SCENES[c[0]].pieces.map(p=>p.surface||Math.abs(p.poly.reduce((s,q,k)=>{ const a=p.poly[(k+1)%p.poly.length]; return s+q[0]*a[1]-a[0]*q[1]; },0))/2); });
 const mime={'.js':'text/javascript','.html':'text/html','.gz':'application/gzip','.wasm':'application/wasm'};
 const srv=http.createServer((req,res)=>{ const u=decodeURIComponent(req.url.split('?')[0]); if(files[u]) return res.end(fs.readFileSync(files[u])); const f=path.join(root,u==='/'?'index.html':u); if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){ res.statusCode=404; return res.end(); } res.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream'); res.end(fs.readFileSync(f)); }).listen(0); const port=srv.address().port;
 const b=await chromium.launch({args:['--no-sandbox']}); const out=[];
 for(let i=0;i<CAS.length;i++){ const c=CAS[i]; const p=await b.newPage({viewport:{width:1280,height:800}}); await p.goto('http://localhost:'+port+'/index.html'); await p.waitForTimeout(1200);
  const t0=Date.now();
  await p.evaluate(async([u])=>{ const buf=await (await fetch(u)).arrayBuffer(); if(!state.niveaux.includes('R+0')) state.niveaux.push('R+0'); await planFromPdf(new File([buf],'scan.pdf',{type:'application/pdf'}),1); },['/_s'+i+'.pdf']); await p.waitForTimeout(600);
  await p.evaluate(()=>{ const sel=document.getElementById('pl-niv'); if(sel) sel.value='R+0'; savePlan(); showPage('plans'); });
  let r=null; try{ await p.waitForFunction(()=>window.PlanDepot&&PlanDepot.etat(planSel)&&PlanDepot.etat(planSel).etat!=='cours',null,{timeout:150000}); r=await p.evaluate(()=>{ const pl=planById(planSel); const Z=state.zonesChantier.filter(z=>z.poly&&z.poly.planId===pl.id); const A=z=>Math.abs(z.poly.vec.pts.reduce((s,q,k)=>{ const a=z.poly.vec.pts[(k+1)%z.poly.vec.pts.length]; return s+q[0]*a[1]-a[0]*q[1]; },0))/2; return {etat:PlanDepot.etat(pl.id).etat, recale:pl.vec&&pl.vec.recale, origine:pl.vec&&pl.vec.origine, ech:pl.vec&&pl.vec.echelle&&pl.vec.echelle.source, n:Z.length, surf:Z.map(A).map(v=>Math.round(v*10)/10), conf:Z.map(z=>z.validation.confiance)}; }); }catch(e){ r={etat:'delai'}; }
  const T=c.truth.slice().sort((a,b)=>a-b), S=(r.surf||[]).slice().sort((a,b)=>a-b); const err=(S.length===T.length)?Math.round(100*S.reduce((s,v,k)=>s+Math.abs(v-T[k])/T[k],0)/T.length*10)/10:null;
  out.push({plan:c[0],dpi:c[1],rotation_deg:c[2],bruit:c[3],pieces_attendues:T.length,pieces_trouvees:r.n,erreur_surface_moyenne_pct:err,recale:r.recale,echelle:r.ech,confiance:r.conf&&r.conf[0],duree_s:Math.round((Date.now()-t0)/100)/10}); await p.close(); }
 await b.close(); srv.close(); console.log(JSON.stringify(out,null,1)); fs.writeFileSync(process.env.SCANS_OUT||'/tmp/scans-depot.json',JSON.stringify(out,null,1));
})().catch(e=>{ console.log('ERR',e); process.exit(1); });
