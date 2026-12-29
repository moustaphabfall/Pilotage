/* Test navigateur : captures de la page d'accueil (fichiers, texte alternatif, poids), visionneuse, mise en page 390/820/1180 px, palette noir / jaune / blanc et contrastes (accueil et connexion), aucune requête externe nouvelle.
   La bibliothèque de connexion en ligne est remplacée par un faux client local. Lancer : node tests/accueil-captures.e2e.js */
const {chromium}=require('playwright'); const fs=require('fs'), path=require('path');
const ROOT=path.join(__dirname,'..'); const URL_='file://'+path.join(ROOT,'index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const NOMS=['espace-graphique','planning','fiche-de-calcul','fiche-ouvrage'];
for(const f of NOMS.concat(['outil-devis'])) for(const e of ['webp','png']){ const p=path.join(ROOT,'assets/accueil',f+'.'+e); ok(fs.existsSync(p)&&fs.statSync(p).size<=250*1024&&fs.statSync(p).size>5000,'capture '+f+'.'+e+' présente et <= 250 Ko'); }
{ const b=fs.readFileSync(path.join(ROOT,'assets/accueil/planning.png')); ok(b.readUInt32BE(16)<=1600,'largeur <= 1600 px'); }
const sw=fs.readFileSync(path.join(ROOT,'sw.js'),'utf8'); for(const f of NOMS) ok(sw.includes('./assets/accueil/'+f+'.webp'),'sw.js : '+f+' en cache');
const STUB=`(function(){ const chain=()=>new Proxy(function(){},{get:(t,k)=>k==='then'?(res)=>res({data:[],error:null}):chain(),apply:()=>chain()});
 window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:null}}),refreshSession:async()=>({data:{session:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({}),signInWithPassword:async()=>({error:{message:'Invalid login credentials'}}),resetPasswordForEmail:async()=>({error:null}),signInWithOtp:async()=>({error:null})},from:chain,rpc:chain,channel:()=>chain(),removeChannel:()=>{}})}; })();`;
const EXT=new Set(['cdn.jsdelivr.net','fonts.googleapis.com','fonts.gstatic.com','mejwjoyumcuxvaqfooxq.supabase.co']);
const LUM=c=>{ const a=c.match(/[\d.]+/g).map(Number).slice(0,3).map(v=>{ v/=255; return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4); }); return .2126*a[0]+.7152*a[1]+.0722*a[2]; };
const CR=(a,b)=>{ const x=LUM(a), y=LUM(b); return (Math.max(x,y)+.05)/(Math.min(x,y)+.05); };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function ctx(w,h,mode){ const c=await b.newContext({viewport:{width:w,height:h},colorScheme:mode==='sombre'?'dark':'light',serviceWorkers:'block'}); const ext=[];
  await c.addInitScript(t=>{ try{ localStorage.setItem('pilotage_theme',t); }catch(e){} if(t) document.addEventListener('DOMContentLoaded',()=>document.documentElement.setAttribute('data-theme',t)); },mode==='sombre'?'sombre':'');
  await c.route('**/*',r=>{ const u=r.request().url(); if(/^(file|data|blob):/.test(u)) return r.continue(); const h=new URL(u).hostname; ext.push(h);
   if(/jsdelivr/.test(h)) return r.fulfill({status:200,contentType:'application/javascript',body:STUB}); if(/auth\/v1\/settings/.test(u)) return r.fulfill({status:200,contentType:'application/json',body:'{"external":{}}'});
   if(/googleapis|gstatic/.test(h)) return r.fulfill({status:200,contentType:'text/css',body:''}); return r.fulfill({status:200,contentType:'application/json',body:'{}'}); });
  return {c,ext}; }
 for(const [w,h] of [[390,800],[820,1100],[1180,820]]) for(const mode of ['sombre','clair']){
  const {c,ext}=await ctx(w,h,mode); const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); const tg=w+' px '+mode;
  await p.goto(URL_); await p.waitForSelector('#pgAuth .bh',{timeout:15000}).catch(()=>{});
  const v=await p.evaluate(()=>{ const q=s=>[...document.querySelectorAll(s)]; const bh=document.querySelector('#pgAuth .bh'); const cs=e=>getComputedStyle(e);
   const vis=e=>{ const r=e.getBoundingClientRect(); return r.width>0&&r.height>0; }; const figs=q('#pgAuth .bh-fig').filter(vis); const imgs=q('#pgAuth .bh-fig img').filter(vis); const cta=document.querySelector('#pgAuth .bh-hero .bh-cta'); const h1b=document.querySelector('#pgAuth h1 b'); const card=document.querySelector('#pgAuth .bh-grid li');
   const esp=document.querySelector('#pgAuth .bh-esp').getBoundingClientRect(), fe=document.querySelector('#pgAuth .bh-figbe .bh-fig').getBoundingClientRect(); const rows=[{below:fe.top>=esp.bottom-1}];
   return {nfig:figs.length, alts:imgs.map(i=>i.alt), lazy:imgs.slice(1).every(i=>i.loading==='lazy'), heroEager:imgs[0].loading==='eager'&&imgs[0].getAttribute('width')==='1600'&&imgs[0].getAttribute('height')==='1000', nzoom:q('[data-bh-zoom]').filter(vis).length, zsz:q('[data-bh-zoom]').filter(vis).map(z=>{ const r=z.getBoundingClientRect(); return [Math.round(r.width),Math.round(r.height)]; }), cap:figs.every(f=>f.querySelector('figcaption').textContent.trim().length>5),
    sw:document.getElementById('pgAuth').scrollWidth, cw:document.getElementById('pgAuth').clientWidth, bg:cs(bh).backgroundColor, ink:cs(bh).color, soft:cs(document.querySelector('#pgAuth .bh-sub')).color, ctaBg:cs(cta).backgroundColor, ctaInk:cs(cta).color, cardBg:cs(card).backgroundColor, h1b:cs(h1b).color, rows, h3:q('#pgAuth .bh-grid h3').length}; });
  ok(v.nfig===2&&v.nzoom===2,tg+' : deux captures cliquables sur l\'accueil (espace graphique en tête, bureau d\'études sous les espaces) : '+v.nfig); ok(v.alts.every(a=>a.trim().length>40),tg+' : textes alternatifs en français non vides'); ok(v.lazy&&v.cap&&v.heroEager,tg+' : capture de tête chargée tout de suite avec sa taille déclarée, l\'autre paresseuse, légendes');
  ok(v.zsz.every(z=>z[0]>=44&&z[1]>=44),tg+' : zones cliquables >= 44 px'); ok(v.sw<=v.cw,tg+' : pas de défilement horizontal ('+v.sw+'/'+v.cw+')'); ok(v.h3===3,tg+' : trois pages dans la bibliothèque de projet');
  ok(v.rows.every(r=>r.below),tg+' : la capture du bureau d\'études est sous les trois espaces');
  /* palette noir / jaune / blanc et contrastes */
  const fond=mode==='sombre'?'rgb(14, 14, 14)':'rgb(255, 255, 255)'; ok(v.bg===fond,tg+' : fond '+v.bg); ok(v.ctaBg==='rgb(255, 196, 0)'&&v.ctaInk==='rgb(14, 14, 14)',tg+' : bouton jaune, texte noir ('+v.ctaBg+' / '+v.ctaInk+')');
  ok(CR(v.ink,v.bg)>=4.5&&CR(v.soft,v.bg)>=4.5,tg+' : contraste du texte >= 4,5 ('+CR(v.ink,v.bg).toFixed(1)+' / '+CR(v.soft,v.bg).toFixed(1)+')'); ok(CR(v.ctaInk,v.ctaBg)>=4.5,tg+' : contraste du bouton'); ok(CR(v.h1b,v.bg)>=4.5,tg+' : contraste du mot Been11 ('+v.h1b+')');
  if(mode==='sombre') ok(v.ink==='rgb(255, 255, 255)'&&v.cardBg==='rgb(24, 24, 24)',tg+' : texte blanc, cartes noires un peu plus claires'); else ok(v.ink==='rgb(14, 14, 14)'&&v.h1b==='rgb(14, 14, 14)',tg+' : texte noir, aucun texte jaune clair sur blanc');
  /* images réellement chargées après défilement */
  await p.evaluate(()=>{ document.querySelectorAll('#pgAuth [data-v=accueil] .bh-fig img').forEach(i=>i.scrollIntoView()); }); await p.waitForTimeout(700);
  ok(await p.evaluate(()=>[...document.querySelectorAll('#pgAuth [data-v=accueil] .bh-fig img')].every(i=>i.complete&&i.naturalWidth>0)),tg+' : images chargées');
  /* visionneuse */
  if(mode==='clair'||w===390){
   const z=p.locator('#pgAuth [data-bh-zoom]').first(); await z.scrollIntoViewIfNeeded(); await z.click(); await p.waitForSelector('#bhVis',{timeout:3000}).catch(()=>{});
   const o=await p.evaluate(()=>{ const d=document.getElementById('bhVis'); if(!d) return null; const x=d.querySelector('.bh-x').getBoundingClientRect(), i=d.querySelector('img').getBoundingClientRect(); return {role:d.getAttribute('role'),x:[Math.round(x.width),Math.round(x.height)],iw:i.width,ih:i.height,fit:i.right<=innerWidth+1&&i.bottom<=innerHeight+1,sw:document.documentElement.scrollWidth<=innerWidth+1}; });
   ok(!!o&&o.role==='dialog'&&o.x[0]>=44&&o.x[1]>=44&&o.fit&&o.iw>100,tg+' : visionneuse ouverte, bouton >= 44 px, image dans l\'écran '+JSON.stringify(o));
   await p.keyboard.press('Escape'); await p.waitForTimeout(150); ok(await p.evaluate(()=>!document.getElementById('bhVis')),tg+' : Échap ferme');
   await z.click(); await p.waitForSelector('#bhVis'); await p.mouse.click(4,Math.round(h/2)); await p.waitForTimeout(150); ok(await p.evaluate(()=>!document.getElementById('bhVis')),tg+' : clic extérieur ferme');
   await z.click(); await p.waitForSelector('#bhVis'); await p.click('#bhVis .bh-x'); await p.waitForTimeout(150); ok(await p.evaluate(()=>!document.getElementById('bhVis')),tg+' : bouton fermer');
  }
  /* pages de fonction : captures cliquables, mise en page, visionneuse (aucune capture de la v588 n'est perdue : espace graphique, planning, fiche d'ouvrage ; la fiche de calcul est sur l'accueil) */
  for(const [id,nfig] of [['plans',1],['devis',2],['planning',1]]){
   await p.evaluate(()=>window.scrollTo(0,0)); await p.click('#pgAuth .bh [data-bh="vue:'+id+'"]'); await p.waitForTimeout(500);
   await p.evaluate(id=>{ document.querySelectorAll('[data-v='+id+'] .bh-fig img').forEach(i=>i.scrollIntoView()); },id); await p.waitForTimeout(700);
   const g=await p.evaluate(id=>{ const V=document.querySelector('[data-v='+id+']'); const imgs=[...V.querySelectorAll('.bh-fig img')]; const z=[...V.querySelectorAll('[data-bh-zoom]')].map(e=>{ const r=e.getBoundingClientRect(); return [Math.round(r.width),Math.round(r.height)]; });
     const t=V.querySelector('.bh-deux > div').getBoundingClientRect(), f=V.querySelector('.bh-figs').getBoundingClientRect();
     return {n:imgs.length, alts:imgs.map(i=>i.alt), lazy:imgs.every(i=>i.loading==='lazy'), ok:imgs.every(i=>i.complete&&i.naturalWidth>0), cap:[...V.querySelectorAll('.bh-fig figcaption')].every(c=>c.textContent.trim().length>5), z, side:Math.abs(t.top-f.top)<f.height/2&&t.left!==f.left, below:f.top>=t.bottom-1, sw:document.getElementById('pgAuth').scrollWidth, cw:document.getElementById('pgAuth').clientWidth}; },id);
   ok(g.n===nfig&&g.z.length===nfig,tg+' '+id+' : '+nfig+' capture(s) cliquable(s) ('+g.n+')'); ok(g.alts.every(a=>a.trim().length>40)&&g.lazy&&g.cap,tg+' '+id+' : textes alternatifs, chargement paresseux, légendes'); ok(g.ok,tg+' '+id+' : images chargées');
   ok(g.z.every(x=>x[0]>=44&&x[1]>=44),tg+' '+id+' : zones cliquables >= 44 px'); ok(g.sw<=g.cw,tg+' '+id+' : pas de défilement horizontal ('+g.sw+'/'+g.cw+')');
   if(w>=820) ok(g.side,tg+' '+id+' : texte et capture côte à côte'); else ok(g.below,tg+' '+id+' : une colonne (capture sous le texte)');
   if(mode==='clair'||w===390){
    const z=p.locator('#pgAuth [data-v='+id+'] [data-bh-zoom]').first(); await z.scrollIntoViewIfNeeded(); await z.click(); await p.waitForSelector('#bhVis',{timeout:3000}).catch(()=>{});
    const o=await p.evaluate(()=>{ const d=document.getElementById('bhVis'); if(!d) return null; const x=d.querySelector('.bh-x').getBoundingClientRect(), i=d.querySelector('img').getBoundingClientRect(); return {role:d.getAttribute('role'),x:[Math.round(x.width),Math.round(x.height)],iw:i.width,fit:i.right<=innerWidth+1&&i.bottom<=innerHeight+1}; });
    ok(!!o&&o.role==='dialog'&&o.x[0]>=44&&o.x[1]>=44&&o.fit&&o.iw>100,tg+' '+id+' : visionneuse ouverte, bouton >= 44 px, image dans l\'écran '+JSON.stringify(o));
    await p.keyboard.press('Escape'); await p.waitForTimeout(150); ok(await p.evaluate(()=>!document.getElementById('bhVis')),tg+' '+id+' : Échap ferme');
   }
   await p.evaluate(()=>window.scrollTo(0,0)); await p.click('#pgAuth [data-v='+id+'] .bh-retour'); await p.waitForTimeout(250);
  }
  /* écran de connexion : mêmes couleurs */
  if(w===390){
   await p.evaluate(()=>window.scrollTo(0,0)); await p.click('#pgAuth .bh-hero .bh-cta'); await p.waitForSelector('#pgEm',{timeout:5000}).catch(()=>{});
   const l=await p.evaluate(()=>{ const cs=e=>getComputedStyle(e); const pg=document.getElementById('pgAuth'), f=pg.querySelector('form')||pg.querySelector('.box'), btn=pg.querySelector('button:not(.lk):not(.eye):not(.l)'), em=document.getElementById('pgEm'); const line0=cs(em).borderTopColor; em.focus(); return {line0,outl:cs(em).outlineColor+' '+cs(em).outlineStyle,pg:cs(pg).backgroundColor,card:cs(f).backgroundColor,ink:cs(f).color,btn:btn&&cs(btn).backgroundColor,btnInk:btn&&cs(btn).color,foc:cs(em).boxShadow,line:line0}; });
   ok(l.pg==='rgb(14, 14, 14)',tg+' : connexion, fond de page noir ('+l.pg+')'); ok(l.card===(mode==='sombre'?'rgb(24, 24, 24)':'rgb(255, 255, 255)'),tg+' : connexion, carte '+l.card);
   ok(CR(l.ink,l.card)>=4.5,tg+' : connexion, contraste du texte ('+CR(l.ink,l.card).toFixed(1)+')'); ok(l.btn==='rgb(255, 196, 0)'&&CR(l.btnInk,l.btn)>=4.5,tg+' : connexion, bouton jaune texte noir ('+l.btn+')'); ok(/rgb\(242, 169, 0\)/.test(l.foc),tg+' : connexion, focus jaune visible ('+l.foc+')');
   ok(/solid/.test(l.outl)&&CR(l.outl.match(/rgb\([^)]*\)/)[0],l.card)>=3,tg+' : connexion, contour de focus >= 3:1 ('+l.outl+')'); ok(CR(l.line,l.card)>=3,tg+' : connexion, bordure des champs >= 3:1 ('+l.line+')');
  }
  ok(errs.length===0,tg+' : aucune erreur de page '+errs.slice(0,2)); const bad2=[...new Set(ext)].filter(h=>!EXT.has(h)); ok(bad2.length===0,tg+' : aucune requête externe nouvelle '+bad2);
  await c.close();
 }
 await b.close(); console.log(n+' tests, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
