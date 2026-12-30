/* Phase 3 · T1 (banc local, faux serveur en memoire, aucun reseau reel) : A modifie un champ, B doit le voir.
   Mesure le delai A -> B sur N essais, avec l'interrupteur pilotage_rt2 desactive (v634) puis active. Compte aussi les ecritures de meta et les relectures de B.
   Lancer : node tests/realtime-phase3-t1.e2e.js [N_actif] [N_inactif]   (playwright et chromium requis ; un test a la fois) */
const {chromium}=require('playwright'); const S=require('./_faux-serveur.js');
const att=ms=>new Promise(r=>setTimeout(r,ms));
const pct=(a,p)=>{ const s=a.slice().sort((x,y)=>x-y); return s.length?s[Math.min(s.length-1,Math.ceil(p*s.length)-1)]:NaN; };
async function serie(b,url,actif,N){
 const base=S.creerBase(); const W=await S.ouvrirClient(b,base,url,'A'); await att(7000); await W.ctx.close();
 const mk=async(qui)=>{ const ctx=await b.newContext({viewport:{width:1100,height:800},serviceWorkers:'block'}); if(actif) await ctx.addInitScript(()=>{ try{ localStorage.setItem('pilotage_rt2','1'); }catch(e){} }); return S.ouvrirClient(b,base,url,qui,{ctx}); };
 const A=await mk('A'), B=await mk('B'); await att(8000);
 const d=[], ech=[]; let perdus=0;
 for(let i=0;i<N;i++){
  const v='T1-'+(actif?'on':'off')+'-'+i, w0=base.nbMeta();
  const t0=Date.now(); await A.page.evaluate(v=>{ state.tasks[0].quoi=v; persist(); },v);
  let vu=false; while(Date.now()-t0<45000){ if(await B.page.evaluate(v=>state.tasks[0].quoi===v,v)){ vu=true; break; } await att(100); }
  if(vu) d.push(Date.now()-t0); else perdus++;
  await att(4000); ech.push(base.nbMeta()-w0);
 }
 const etA=await A.page.evaluate(()=>window.sbSyncEtat()), etB=await B.page.evaluate(()=>window.sbSyncEtat());
 const fin=await B.page.evaluate(()=>state.tasks[0].quoi);
 await A.ctx.close(); await B.ctx.close();
 return {actif,N,d,perdus,p50:pct(d,.5),p95:pct(d,.95),max:Math.max.apply(null,d),ecrituresMetaParModif:ech,pauseA:etA.pause,pauseB:etB.pause,navs:[A.m.navs,B.m.navs],erreurs:A.m.erreurs.concat(B.m.erreurs).slice(0,2)};
}
(async()=>{
 const Na=+process.argv[2]||12, Ni=+process.argv[3]||3;
 const {srv,url}=await S.serveur(); const b=await chromium.launch({args:['--no-sandbox']});
 const res=[]; res.push(await serie(b,url,true,Na)); res.push(await serie(b,url,false,Ni));
 for(const r of res) console.log((r.actif?'INTERRUPTEUR ACTIF   ':'INTERRUPTEUR INACTIF ')+JSON.stringify({N:r.N,perdus:r.perdus,p50_ms:r.p50,p95_ms:r.p95,max_ms:r.max,ecrituresMetaParModif:r.ecrituresMetaParModif.join(','),pause:[r.pauseA,r.pauseB],rechargements:r.navs,erreurs:r.erreurs}));
 await b.close(); srv.close();
})();
