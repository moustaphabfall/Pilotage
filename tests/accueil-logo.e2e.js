/* Test navigateur : logo, icône du site, manifeste et page d'accueil (visiteur non connecté, bouton de démo, écran de connexion, utilisateur connecté, 390/820/1180 px, clair/sombre, aucune requête externe nouvelle).
   La bibliothèque de connexion en ligne est remplacée par un faux client local : aucun réseau n'est utilisé. Lancer : node tests/accueil-logo.e2e.js */
const {chromium}=require('playwright'); const fs=require('fs'), path=require('path');
const ROOT=path.join(__dirname,'..'); const URL_='file://'+path.join(ROOT,'index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const R=f=>fs.readFileSync(path.join(ROOT,f),'utf8');
function png(f){ const b=fs.readFileSync(path.join(ROOT,f)); return {w:b.readUInt32BE(16),h:b.readUInt32BE(20),ct:b[25]}; }

/* ---------- 1. fichiers : icônes, manifeste, balises, cache hors ligne ---------- */
const man=JSON.parse(R('manifest.webmanifest')), ix=R('index.html'), sw=R('sw.js');
ok(man.theme_color==='#271D11'&&man.background_color==='#271D11','manifeste : couleurs des icônes (inchangées)');
for(const ic of man.icons){ const f=ic.src; ok(fs.existsSync(path.join(ROOT,f)),'icône existante '+f); const p=png(f); ok(ic.sizes===p.w+'x'+p.h,'taille annoncée = taille réelle '+f+' ('+p.w+'x'+p.h+')'); ok(p.ct===2,'icône sans transparence '+f); }
ok(man.icons.some(i=>i.sizes==='192x192'&&i.purpose==='any')&&man.icons.some(i=>i.sizes==='512x512'&&i.purpose==='any')&&man.icons.some(i=>i.sizes==='512x512'&&i.purpose==='maskable'),'manifeste : 192, 512 et 512 maskable');
{ const p=png('icons/apple-touch-icon.png'); ok(p.w===180&&p.h===180&&p.ct===2,'apple-touch-icon 180 sans transparence'); const f=png('icons/favicon-32.png'); ok(f.w===32&&f.h===32,'favicon PNG 32'); }
{ const b=fs.readFileSync(path.join(ROOT,'icons/favicon.ico')); const cnt=b.readUInt16LE(4); const sz=[]; for(let i=0;i<cnt;i++) sz.push(b[6+i*16]||256); ok(['16','32','48'].every(x=>sz.map(String).includes(x)),'favicon.ico contient 16, 32 et 48 ('+sz+')'); }
ok(/<link rel="icon" type="image\/svg\+xml" href="icons\/favicon\.svg/.test(ix)&&/rel="apple-touch-icon"[^>]*apple-touch-icon\.png/.test(ix)&&/<meta name="theme-color" content="#0E0E0E">/.test(ix),'index.html : balises icône, apple-touch-icon, theme-color');
ok(!/theme-color" content="#2B2F33"/.test(ix),'ancienne couleur de thème retirée');
ok(/<title>Been11<\/title>/.test(ix),'titre « Been11 »');
const shell=(sw.match(/const SHELL = \[([^\]]*)\]/)||[])[1]||'', libs=(sw.match(/const LIBS = \[([^\]]*)\]/)||[])[1]||'';
for(const f of ['icons/icon-192.png','icons/icon-512.png','icons/icon-maskable-512.png','icons/favicon.svg','icons/favicon.ico','icons/apple-touch-icon.png','accueil.js']) ok(shell.includes("'./"+f+"'"),'sw.js SHELL liste '+f);
for(const f of ['assets/logo-been11-sombre.svg','assets/logo-been11-clair.svg','assets/monogramme-b11-fonce.svg','assets/monogramme-b11-creme.svg']){ ok(libs.includes("'./"+f+"'"),'sw.js LIBS liste '+f); ok(fs.existsSync(path.join(ROOT,f))&&fs.statSync(path.join(ROOT,f)).size<12000,f+' présent et léger'); }
ok(!/icons\/logo\.svg/.test(sw)&&!fs.existsSync(path.join(ROOT,'icons/logo.svg')),'ancien logo retiré');
ok(!/pgl-bee/.test(R('supabase-adapter.js')),'ancienne marque retirée de l\'écran de connexion');
for(const f of ['assets/logo-been11-sombre.svg','assets/logo-been11-clair.svg']){ const s=R(f); ok(!/<rect/.test(s)&&/#E29502/.test(s),f+' : sans fond, orange de la charte'); }
ok(/'pilotage-v\d+'/.test(sw)&&!/pilotage-v585/.test(sw),'cache hors ligne renouvelé');

/* ---------- 2. navigateur ---------- */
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
 for(const [w,h] of [[390,800],[820,1100],[1180,820]]){
  for(const mode of ['sombre','clair']){
   const {c,ext}=await ctx(w,h,{scheme:mode==='sombre'?'dark':'light',theme:mode==='sombre'?'sombre':''}); const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); const tg=w+' px '+mode;
   await p.goto(URL_); await p.waitForSelector('#pgAuth .bh',{timeout:15000}).catch(()=>{});
   const v=await p.evaluate(()=>{ const q=s=>document.querySelector(s); const bh=q('#pgAuth .bh'); if(!bh) return null; const vis=e=>{ const r=e.getBoundingClientRect(), cs=getComputedStyle(e); return r.width>0&&r.height>0&&cs.display!=='none'&&cs.visibility!=='hidden'; };
    const btns=[...document.querySelectorAll('#pgAuth button, #pgAuth a')].filter(vis).map(e=>{ const r=e.getBoundingClientRect(); return [e.textContent.trim(),Math.round(r.width),Math.round(r.height)]; });
    const imgs=[...document.querySelectorAll('#pgAuth .bh-top img')].filter(vis);
    return {h1:[...document.querySelectorAll('#pgAuth h1')].map(e=>e.textContent), nh1:document.querySelectorAll('#pgAuth h1').length, h2:document.querySelectorAll('#pgAuth h2').length, h3:document.querySelectorAll('#pgAuth .bh-grid h3').length, txt:bh.innerText, btns, imgs:imgs.length, imgOk:imgs.every(i=>i.naturalWidth>0), lang:bh.getAttribute('lang'), bg:getComputedStyle(bh).backgroundColor, ink:getComputedStyle(bh).color, sw:document.getElementById('pgAuth').scrollWidth, cw:document.getElementById('pgAuth').clientWidth, font:getComputedStyle(bh).fontFamily, title:document.title}; });
   ok(!!v,tg+' : l\'accueil s\'affiche pour un visiteur non connecté'); if(!v){ await c.close(); continue; }
   ok(v.nh1===1&&/l.outil de centralisation de données pour bureaux d.études, entreprises générales et entreprises qui gravitent autour de la construction/.test(v.h1[0]),tg+' : accroche en titre principal');
   ok(v.h2>=2&&v.h3===6,tg+' : titres hiérarchisés, 6 blocs bénéfices ('+v.h3+')');
   ok(/Demander une démo gratuite/.test(v.txt)&&/Essai gratuit d.un mois/.test(v.txt)&&/Se connecter/.test(v.txt),tg+' : bouton de démo, mention d\'essai, lien de connexion');
   ok(!/\bTEST\b/.test(v.txt)&&v.title==='Been11',tg+' : aucun « TEST », titre « Been11 »');
   ok(v.btns.every(x=>x[1]>=44&&x[2]>=44),tg+' : zones tactiles >= 44 px '+JSON.stringify(v.btns.filter(x=>x[1]<44||x[2]<44)));
   ok(v.imgs===1&&v.imgOk,tg+' : un seul logo visible, chargé');
   ok(v.sw<=v.cw,tg+' : aucun défilement horizontal ('+v.sw+'/'+v.cw+')');
   ok(v.lang==='fr'&&/Baloo/.test(v.font),tg+' : langue et police de la charte');
   ok(mode==='sombre'?v.bg==='rgb(14, 14, 14)':v.bg==='rgb(255, 255, 255)',tg+' : fond noir en sombre, blanc en clair ('+v.bg+')');
   if(mode==='clair'&&w===390){ /* clair : logo foncé */ const src=await p.evaluate(()=>{ const i=[...document.querySelectorAll('#pgAuth .bh-top img')].find(e=>e.getBoundingClientRect().width>0); return i.getAttribute('src'); }); ok(/clair/.test(src),tg+' : logo foncé sur fond clair'); }
   if(mode==='sombre'&&w===390){ const src=await p.evaluate(()=>{ const i=[...document.querySelectorAll('#pgAuth .bh-top img')].find(e=>e.getBoundingClientRect().width>0); return i.getAttribute('src'); }); ok(/sombre/.test(src),tg+' : logo crème sur fond sombre'); }
   if(w===390&&mode==='sombre'){
    /* bouton de démo -> écran de connexion */
    await p.click('#pgAuth .bh-hero .bh-cta'); await p.waitForSelector('#pgEm',{timeout:5000}).catch(()=>{});
    const l=await p.evaluate(()=>({em:!!document.getElementById('pgEm'),pw:!!document.getElementById('pgPw'),home:!!document.querySelector('#pgAuth .bh'),h1:(document.querySelector('#pgAuth h1')||{}).textContent,req:!!document.getElementById('pgReq'),back:!!document.getElementById('pgHome'),logo:!!document.querySelector('#pgAuth .lgo img'),lg:[...document.querySelectorAll('#pgAuth .lgo img')].filter(i=>i.getBoundingClientRect().width>0).map(i=>i.naturalWidth>0)}));
    ok(l.em&&l.pw&&!l.home&&l.h1==='Connexion',tg+' : le bouton de démo mène à l\'écran de connexion');
    ok(l.req,tg+' : le parcours « Demander un accès » est toujours là'); ok(l.back&&l.logo&&l.lg.length===1&&l.lg[0],tg+' : bouton Retour et logo sur la connexion');
    await p.screenshot({path:process.env.SHOTS?process.env.SHOTS+'connexion-sombre-390.png':'/tmp/x.png'});
    await p.click('#pgHome'); await p.waitForSelector('#pgAuth .bh',{timeout:3000}).catch(()=>{}); ok(await p.evaluate(()=>!!document.querySelector('#pgAuth .bh')),tg+' : Retour ramène à l\'accueil');
    await p.click('#pgAuth .bh-top .bh-lien'); await p.waitForSelector('#pgEm',{timeout:3000}).catch(()=>{}); ok(await p.evaluate(()=>!!document.getElementById('pgEm')),tg+' : « Se connecter » mène aussi à la connexion');
    await p.reload(); await p.waitForSelector('#pgEm',{timeout:8000}).catch(()=>{}); ok(await p.evaluate(()=>!!document.getElementById('pgEm')&&!document.querySelector('#pgAuth .bh')),tg+' : après le choix, un rechargement reste sur la connexion');
   }
   if(process.env.SHOTS){ if(w!==390||mode!=='sombre'){} }
   ok(errs.length===0,tg+' : aucune erreur de page '+errs.slice(0,2));
   const bad2=[...new Set(ext)].filter(h=>!EXT.has(h)); ok(bad2.length===0,tg+' : aucune requête externe nouvelle '+bad2);
   await c.close();
  }
 }
 /* saut de l'accueil : ?connexion=1 */
 { const {c}=await ctx(390,800); const p=await c.newPage(); await p.goto(URL_+'?connexion=1'); await p.waitForSelector('#pgEm',{timeout:15000}).catch(()=>{}); ok(await p.evaluate(()=>!!document.getElementById('pgEm')&&!document.querySelector('#pgAuth .bh')),'?connexion=1 saute l\'accueil'); await c.close(); }
 /* liens existants : invitation, retour de connexion */
 for(const q of ['?code=abc','#type=recovery&access_token=zzz']){ const {c}=await ctx(390,800); const p=await c.newPage(); await p.goto(URL_+q); await p.waitForTimeout(3500); ok(await p.evaluate(()=>!document.querySelector('#pgAuth .bh')),'lien « '+q+' » : pas d\'accueil'); await c.close(); }
 /* utilisateur connecté : pas d'accueil */
 { const {c}=await ctx(1180,800,{session:true}); const p=await c.newPage(); await p.goto(URL_); await p.waitForTimeout(4000); ok(await p.evaluate(()=>!document.querySelector('.bh')&&!document.getElementById('pgEm')),'utilisateur connecté : pas d\'accueil ni d\'écran de connexion'); await c.close(); }
 /* arabe : « Bientôt disponible » */
 { const {c}=await ctx(390,800,{lang:'ar'}); const p=await c.newPage(); await p.goto(URL_); await p.waitForSelector('#pgAuth .bh',{timeout:15000}).catch(()=>{}); const t=await p.evaluate(()=>(document.querySelector('#pgAuth .bh')||{innerText:''}).innerText); ok(/Bientôt disponible|قريب/.test(t)&&!/démo gratuite/.test(t),'arabe : « Bientôt disponible »'); await c.close(); }
 /* logo de la barre latérale : sombre, en clair comme en sombre, sans connexion en ligne (mode local) */
 for(const [th,sch] of [['','light'],['sombre','dark']]){ const {c}=await ctx(1180,800,{scheme:sch,theme:th,stub:false}); const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.goto(URL_); await p.waitForTimeout(2500);
  const s=await p.evaluate(()=>{ const i=document.querySelector('nav.tab-menu .sb-logo img'); if(!i) return null; const r=i.getBoundingClientRect(), nb=getComputedStyle(document.getElementById('tabMenu')).backgroundColor; return {w:Math.round(r.width),h:Math.round(r.height),ok:i.naturalWidth>0,src:i.getAttribute('src'),bg:nb,alt:i.alt}; });
  ok(!!s&&s.ok&&s.h>=24&&s.src==='assets/logo-been11-sombre.svg'&&s.alt==='Been11','barre latérale ('+(th||'clair')+') : logo crème sur fond foncé '+JSON.stringify(s)); ok(!!s&&s.bg==='rgb(14, 14, 14)','barre latérale foncée ('+(s&&s.bg)+')'); ok(errs.length===0,'barre latérale : aucune erreur de page '+errs.slice(0,2)); await c.close(); }
 await b.close(); console.log(n+' tests, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
