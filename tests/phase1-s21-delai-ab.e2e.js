/* Phase 1 · S21 : mesure de référence du délai A→B (un appareil A modifie, un appareil B voit la modification).
   Faux serveur en mémoire (aucune écriture Supabase). Relevé : médiane, p90, maximum sur 20 essais par scénario. Aucun seuil : c'est une MESURE, pas un test de réussite.
   Scénarios : 1 = avec signal temps réel simulé ; 2 = sans signal (B ne découvre la modification que par sa veille périodique).
   Le délai mesuré inclut les temporisations de l'application ; le serveur simulé répond instantanément, donc les délais réels (réseau) seront plus longs.
   Lancer : node tests/phase1-s21-delai-ab.e2e.js [essais]   (résultats : tests/phase1-s21-resultats.json) */
const {chromium}=require('playwright'); const S=require('./_faux-serveur.js'); const fs=require('fs'), path=require('path');
const ESSAIS=+process.argv[2]||20, MAX_MS=90000;
const att=ms=>new Promise(r=>setTimeout(r,ms));
const stat=a=>{ const s=[...a].sort((x,y)=>x-y), q=p=>s[Math.min(s.length-1,Math.ceil(p*s.length)-1)]; return {n:s.length,mediane_ms:q(0.5),p90_ms:q(0.9),max_ms:s[s.length-1],min_ms:s[0]}; };
(async()=>{
 const {srv,url}=await S.serveur(); const b=await chromium.launch({args:['--no-sandbox']}); const out={date:new Date().toISOString(),version:'v634 + phase 1',essais:ESSAIS,scenarios:{}};
 for(const [nom,rt] of [['1 : avec signal temps réel simulé',true],['2 : sans signal (veille périodique seule)',false]]){
  const base=S.creerBase(); const diffOrig=base.diffuser; if(!rt) base.diffuser=()=>{};
  const A=await S.ouvrirClient(b,base,url,'A'), B=await S.ouvrirClient(b,base,url,'B'); await att(9000);
  const prets=async c=>c.page.evaluate(()=>typeof state!=='undefined'&&Array.isArray(state.tasks)&&state.tasks.length>0&&typeof persist==='function');
  if(!(await prets(A))||!(await prets(B))){ out.scenarios[nom]={erreur:'clients non prêts'}; continue; }
  const delais=[], echecs=[];
  for(let i=1;i<=ESSAIS;i++){
   const val=1000+i;   /* valeur unique à chaque essai */
   const attente=B.page.evaluate(([v,max])=>new Promise(res=>{ const t0=performance.timeOrigin+performance.now(); const iv=setInterval(()=>{ try{ const t=state.tasks.find(x=>x.id==='T-0'); if(t&&t.pct===v){ clearInterval(iv); res({ok:true,t:performance.timeOrigin+performance.now()}); } else if(performance.timeOrigin+performance.now()-t0>max){ clearInterval(iv); res({ok:false}); } }catch(e){} },25); }),[val,MAX_MS]);
   await att(300);
   const t0=await A.page.evaluate(v=>{ const t0=performance.timeOrigin+performance.now(); const t=state.tasks.find(x=>x.id==='T-0'); t.pct=v; persist(); return t0; },val);
   const r=await attente; if(r.ok) delais.push(Math.round(r.t-t0)); else echecs.push(i);
   await att(1500);
  }
  out.scenarios[nom]=Object.assign(delais.length?stat(delais):{n:0},{echecs:echecs,delais_ms:delais,erreursA:A.m.erreurs.length,erreursB:B.m.erreurs.length});
  console.log(nom+' → '+JSON.stringify(out.scenarios[nom]).slice(0,300));
  await A.ctx.close(); await B.ctx.close(); base.diffuser=diffOrig;
 }
 fs.writeFileSync(path.join(__dirname,'phase1-s21-resultats.json'),JSON.stringify(out,null,1)); await b.close(); srv.close(); process.exit(0);
})().catch(e=>{ console.error(e); process.exit(1); });
