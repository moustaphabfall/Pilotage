/* Test navigateur : pages de l'accueil (une par fonction : Plans et maquettes, Devis, Planning), captures de l'outil, rubriques repliées, Tout déplier / Tout replier, 390/820/1180 px, clair/sombre, réduction des animations.
   Aucun réseau. Lancer : node tests/accueil-pages.e2e.js ; CAPT=dossier pour enregistrer les captures */
const {chromium}=require('playwright'); const path=require('path'); const fs=require('fs');
const URL_='file://'+path.join(__dirname,'..','index.html'); const CAPT=process.env.CAPT||''; let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const STUB=`(function(){ const S=window.__SESSION||null; const chain=()=>new Proxy(function(){},{get:(t,k)=>k==='then'?(res)=>res({data:[],error:null}):chain(),apply:()=>chain()});
 window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:S}}),refreshSession:async()=>({data:{session:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({}),signInWithPassword:async()=>({error:{message:'Invalid login credentials'}}),resetPasswordForEmail:async()=>({error:null}),signInWithOtp:async()=>({error:null})},from:chain,rpc:chain,channel:()=>chain(),removeChannel:()=>{}})}; })();`;
const EXT=new Set(['cdn.jsdelivr.net','fonts.googleapis.com','fonts.gstatic.com','mejwjoyumcuxvaqfooxq.supabase.co']);  /* déjà présents avant l'accueil : la bibliothèque de connexion et la police arabe */
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function ctx(w,h,{scheme='dark',theme='',session=false,stub=true,lang=''}={}){
  const c=await b.newContext({viewport:{width:w,height:h},colorScheme:scheme,serviceWorkers:'block'}); const ext=[];
  await c.addInitScript(([t,s,l])=>{ try{ localStorage.setItem('pilotage_theme',t); if(l){ localStorage.setItem('dim_lang',l); window.DIM_AR_ENABLED=true; } }catch(e){} if(t) document.addEventListener('DOMContentLoaded',()=>document.documentElement.setAttribute('data-theme',t)); window.__SESSION=s?{access_token:'x',user:{id:'u1',email:'a@b.c',user_metadata:{}}}:null; },[theme,session,lang]);
  await c.route('**/*',r=>{ const u=r.request().url(); if(/^(file|data|blob):/.test(u)) return r.continue(); const h=new URL(u).hostname; ext.push(h);
   if(/jsdelivr/.test(h)) return stub?r.fulfill({status:200,contentType:'application/javascript',body:STUB}):r.abort();
   if(/auth\/v1\/settings/.test(u)) return r.fulfill({status:200,contentType:'application/json',body:'{"external":{}}'});
   if(/googleapis|gstatic/.test(h)) return r.fulfill({status:200,contentType:'text/css',body:''});
   return r.fulfill({status:200,contentType:'application/json',body:'{}'}); });
  return {c,ext};
 }

 const PAGES=[['plans',/Créez vos zones/,/Déposez/],['devis',/prestations de devis/,/CCTP/],['planning',/planning/i,/Dépendances/]];
 for(const [w,h] of [[390,800],[820,1100],[1180,820]]){
  for(const mode of ['sombre','clair']){
   const {c,ext}=await ctx(w,h,{scheme:mode==='sombre'?'dark':'light',theme:mode==='sombre'?'sombre':''}); const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); const tg=w+' px '+mode;
   await p.goto(URL_); await p.waitForSelector('#pgAuth .bh',{timeout:15000}).catch(()=>{}); await p.waitForTimeout(500);
   const v0=await p.evaluate(()=>{ const bh=document.querySelector('#pgAuth .bh'); const vis=e=>{ const r=e.getBoundingClientRect(); return r.width>0&&r.height>0; }; return {acc:vis(bh.querySelector('[data-v=accueil]')), autres:[...bh.querySelectorAll('.bh-vue:not([data-v=accueil])')].some(vis), txt:bh.querySelector('[data-v=accueil]').innerText}; });
   ok(v0.acc&&!v0.autres,tg+' : seul l\'accueil est visible au départ');
   ok(/Entreprise générale/.test(v0.txt)&&/Bureau d.études/.test(v0.txt)&&/nettoyage/i.test(v0.txt)&&/bureaux d.études, les entreprises générales et les entreprises de nettoyage/.test(v0.txt),tg+' : les trois espaces');
   ok(/prestations correspondantes du devis et aux tâches correspondantes du planning/.test(v0.txt),tg+' : lien ouvrages, devis, planning');
   if(CAPT){ fs.mkdirSync(CAPT,{recursive:true}); await p.screenshot({path:path.join(CAPT,'accueil-'+mode+'-'+w+'.png'),fullPage:true}); }
   for(const [id,titre,det] of PAGES){
    await p.click('#pgAuth .bh [data-bh="vue:'+id+'"]'); await p.waitForTimeout(500); await p.evaluate(id=>{ document.querySelectorAll('[data-v='+id+'] .bh-fig img').forEach(i=>i.scrollIntoView()); window.scrollTo(0,0); },id); await p.waitForTimeout(800);
    const r=await p.evaluate(id=>{ const bh=document.querySelector('#pgAuth .bh'); const v=bh.querySelector('[data-v='+id+']'); const vis=e=>{ const r=e.getBoundingClientRect(); return r.width>0&&r.height>0; };
      const img=v.querySelector('.bh-fig img'); const nfig=[...v.querySelectorAll('.bh-fig img')].filter(i=>i.complete&&i.naturalWidth>0).length; const ds=[...v.querySelectorAll('details')];
      const btns=[...v.querySelectorAll('button')].filter(vis).map(b=>{ const r=b.getBoundingClientRect(); return [b.textContent.trim().slice(0,20),Math.round(r.width),Math.round(r.height)]; });
      const sums=[...v.querySelectorAll('summary')].map(s=>Math.round(s.getBoundingClientRect().height));
      return {vis:vis(v), accueilCache:!vis(bh.querySelector('[data-v=accueil]')), txt:v.innerText, imgOk:!!img&&[...v.querySelectorAll('.bh-fig img')].every(i=>i.complete&&i.naturalWidth>0), nfig:nfig, nd:ds.length, ouverts:ds.filter(d=>d.open).length, btns, sums, sw:document.getElementById('pgAuth').scrollWidth, cw:document.getElementById('pgAuth').clientWidth, h1:document.querySelectorAll('#pgAuth h1').length}; },id);
    ok(r.vis&&r.accueilCache,tg+' '+id+' : la page s\'affiche, l\'accueil se masque');
    ok(titre.test(r.txt)&&det.test(r.txt),tg+' '+id+' : textes de la page');
    ok(r.imgOk&&r.nfig>=1,tg+' '+id+' : capture(s) de l\'outil chargée(s) ('+r.nfig+')');
    ok(r.nd===3&&r.ouverts===0,tg+' '+id+' : rubriques repliées par défaut ('+r.ouverts+'/'+r.nd+')');
    ok(r.btns.every(x=>x[1]>=44&&x[2]>=44)&&r.sums.every(x=>x>=44),tg+' '+id+' : zones tactiles >= 44 px '+JSON.stringify(r.btns.filter(x=>x[1]<44||x[2]<44)));
    ok(r.sw<=r.cw,tg+' '+id+' : aucun défilement horizontal ('+r.sw+'/'+r.cw+')');
    ok(!/\bTEST\b|\.html|\.md\b|source/i.test(r.txt.replace(/Confidentialité/g,'')),tg+' '+id+' : aucun texte de source');
    await p.click('#pgAuth .bh [data-v='+id+'] [data-bh=deplier]'); ok(await p.evaluate(id=>[...document.querySelectorAll('[data-v='+id+'] details')].every(d=>d.open),id),tg+' '+id+' : Tout déplier');
    await p.click('#pgAuth .bh [data-v='+id+'] [data-bh=replier]'); ok(await p.evaluate(id=>[...document.querySelectorAll('[data-v='+id+'] details')].every(d=>!d.open),id),tg+' '+id+' : Tout replier');
    if(CAPT) await p.screenshot({path:path.join(CAPT,id+'-'+mode+'-'+w+'.png'),fullPage:true});
    await p.click('#pgAuth .bh [data-v='+id+'] .bh-retour'); await p.waitForTimeout(300);
    ok(await p.evaluate(()=>{ const e=document.querySelector('#pgAuth .bh [data-v=accueil]'); return e.getBoundingClientRect().height>0; }),tg+' '+id+' : le bouton de retour ramène à l\'accueil');
   }
   ok(errs.length===0,tg+' : aucune erreur de page '+errs.slice(0,2));
   const bad2=[...new Set(ext)].filter(h=>!EXT.has(h)); ok(bad2.length===0,tg+' : aucune requête externe nouvelle '+bad2);
   await c.close();
  }
 }
 /* paysage téléphone et téléphone : le bouton de démo se voit sans défiler */
 for(const [w,h] of [[844,390],[390,844],[360,780]]){ const {c}=await ctx(w,h); const p=await c.newPage(); await p.goto(URL_); await p.waitForSelector('#pgAuth .bh',{timeout:15000}).catch(()=>{}); await p.waitForTimeout(600);
   const r=await p.evaluate(()=>{ const b=document.querySelector('#pgAuth .bh-hero .bh-cta').getBoundingClientRect(); return {bas:Math.round(b.bottom),h:innerHeight}; }); ok(r.bas<=r.h,w+'x'+h+' : le bouton de démo est visible sans défiler ('+r.bas+'/'+r.h+')'); await c.close(); }
 /* réduction des animations : plus aucune animation sur l'accueil */
 { const {c}=await ctx(390,800); const p=await c.newPage(); await p.emulateMedia({reducedMotion:'reduce'}); await p.goto(URL_); await p.waitForSelector('#pgAuth .bh',{timeout:15000}).catch(()=>{}); await p.waitForTimeout(400);
   ok(await p.evaluate(()=>[...document.querySelectorAll('#pgAuth .bh-gantt i, #pgAuth .bh-vue')].every(e=>getComputedStyle(e).animationName==='none')),'animations coupées avec « réduire les animations »');
   const p2=await c.newPage(); await p2.goto(URL_); await p2.waitForSelector('#pgAuth .bh',{timeout:15000}).catch(()=>{}); await p2.waitForTimeout(400);
   ok(await p2.evaluate(()=>getComputedStyle(document.querySelector('#pgAuth .bh-gantt i')).animationName!=='none'),'animations actives sinon'); await c.close(); }
 await b.close(); console.log(n+' tests, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
