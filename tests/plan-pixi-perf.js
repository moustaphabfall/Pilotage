/* Mesure de performance honnête du moteur Plan PixiJS : 20 000 et 50 000 traits synthétiques, et un jeu réel facultatif (PDF vectoriel lu par pdf.js).
   Le chromium d'essai utilise un rendu logiciel (SwiftShader) : les chiffres sont PESSIMISTES par rapport à un vrai GPU.
   Lancer : node tests/plan-pixi-perf.js [chemin/segments.json]   (segments.json = [{page,w,h,segs:[[x1,y1,x2,y2]..]}..]) */
const {chromium}=require('playwright'); const path=require('path'); const fs=require('fs');
const URL_='file://'+path.join(__dirname,'banc','plan-pixi-banc.html');
function synth(N){ let s=12345; const r=()=>{ s=(s*1664525+1013904223)%4294967296; return s/4294967296; }; const o=[]; for(let i=0;i<N;i++){ const x=r()*200,y=r()*120,a=r()*6.28,l=r()*1.5; o.push([x,y,x+Math.cos(a)*l,y+Math.sin(a)*l,i%3?'murs':'cotes']); } return o; }
const sets=[{nom:'20 000 traits',segs:synth(20000),mpp:0.1,w:2000,h:1200},{nom:'50 000 traits',segs:synth(50000),mpp:0.1,w:2000,h:1200}];
if(process.argv[2]&&fs.existsSync(process.argv[2])){ const J=JSON.parse(fs.readFileSync(process.argv[2],'utf8')); const pg=J[0]; sets.push({nom:'plan réel, feuille 1 ('+pg.segs.length+' traits)',segs:pg.segs,mpp:0.01,w:Math.round(pg.w),h:Math.round(pg.h)}); }
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']}); const out=[];
 for(const S of sets){
  const p=await b.newPage({viewport:{width:1280,height:800}}); await p.goto(URL_);
  const t0=Date.now(); const st=await p.evaluate(o=>boot(o),{segs:S.segs,mpp:S.mpp,w:S.w,h:S.h}); const tOpen=Date.now()-t0;
  const res=await p.evaluate(async()=>{
    window.__js=[]; const frame=(fn)=>{ const t=performance.now(); fn(); V.renderNow(); window.__js.push(performance.now()-t); V.syncGPU(); return performance.now()-t; };
    const stat=a=>{ const js=window.__js.slice(-a.length); window.__js=[]; const mj=js.reduce((s,x)=>s+x,0)/js.length; a=a.slice().sort((x,y)=>x-y); const m=a.reduce((s,x)=>s+x,0)/a.length; return {ms:+m.toFixed(1),fps:+(1000/m).toFixed(1),p95:+a[Math.floor(a.length*0.95)].toFixed(1),msJS:+mj.toFixed(1)}; };
    const R={}; V.fit(); V.renderNow(); V.syncGPU(); const fitCam=V.getCamera();
    /* dézoom : vue d'ensemble, déplacement continu (tuiles déjà construites) */
    for(let i=0;i<3;i++) frame(()=>V.setCamera(fitCam)); let a=[]; for(let i=0;i<60;i++) a.push(frame(()=>V.setCamera({x:fitCam.x+i*0.2,y:fitCam.y,k:fitCam.k}))); R.dezoom=stat(a);
    /* premier affichage du dézoom (construction des géométries) */
    /* zoom serré : k x 25 au centre, déplacement */
    const c=V.screenToWorld(640,400); V.setCamera({k:fitCam.k*25,x:c[0]-640/(fitCam.k*25),y:c[1]-400/(fitCam.k*25)}); V.renderNow(); const z0=V.getCamera(); a=[]; for(let i=0;i<60;i++) a.push(frame(()=>V.setCamera({x:z0.x+i*0.05,y:z0.y+i*0.03,k:z0.k}))); R.zoomSerre=stat(a);
    /* pendant le déplacement : glisser de 6 px par image à mi-zoom */
    V.setCamera({k:fitCam.k*4,x:c[0]-640/(fitCam.k*4),y:c[1]-400/(fitCam.k*4)}); V.renderNow(); const m0=V.getCamera(); a=[]; for(let i=0;i<120;i++) a.push(frame(()=>V.setCamera({x:m0.x+i*6/m0.k,y:m0.y+i*2/m0.k,k:m0.k}))); R.deplacement=stat(a);
    /* zoom animé : traverse plusieurs niveaux de détail (reconstructions comprises) */
    V.setCamera(fitCam); V.renderNow(); a=[]; for(let i=0;i<70;i++) a.push(frame(()=>{ const cc=V.getCamera(); const z=1.05; const w=V.screenToWorld(640,400); const k=cc.k*z; V.setCamera({k,x:w[0]-640/k,y:w[1]-400/k}); })); R.zoomAnime=stat(a); R.zoomAnimePire=+Math.max(...a).toFixed(1);
    R.stats=V.stats(); return R; });
  const _s=st;
  out.push({nom:S.nom,ouverture_totale_ms:tOpen,chargement_donnees_ms:st.tLoad,premier_affichage_JS_ms:st.tFirst,...res}); await p.close();
 }
 await b.close(); console.log(JSON.stringify(out,null,1)); fs.writeFileSync(process.env.PERF_OUT||'/tmp/perf-pixi.json',JSON.stringify(out,null,1));
})();
