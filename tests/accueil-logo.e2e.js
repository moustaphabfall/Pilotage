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
  await c.addInitScript(()=>{ if(navigator.storage){ navigator.storage.persisted=async()=>true; } });   /* hors sujet ici : pas d'alerte « stockage durable » par-dessus l'accueil */
  await c.addInitScript(([t,s,l])=>{ try{ localStorage.setItem('pilotage_theme',t); if(l){ localStorage.setItem('dim_lang',l); window.DIM_AR_ENABLED=true; } }catch(e){} if(t) document.addEventListener('DOMContentLoaded',()=>document.documentElement.setAttribute('data-theme',t)); window.__SESSION=s?{access_token:'x',user:{id:'u1',email:'a@b.c',user_metadata:{}}}:null; },[theme,session,lang]);
  await c.route('**/*',r=>{ const u=r.request().url(); if(/^(file|data|blob):/.test(u)) return r.continue(); const h=new URL(u).hostname; ext.push(h);
   if(/jsdelivr/.test(h)) return stub?r.fulfill({status:200,contentType:'application/javascript',body:STUB}):r.abort();
   if(/auth\/v1\/settings/.test(u)) return r.fulfill({status:200,contentType:'application/json',body:'{"external":{}}'});
   if(/googleapis|gstatic/.test(h)) return r.fulfill({status:200,contentType:'text/css',body:''});
   return r.fulfill({status:200,contentType:'application/json',body:'{}'}); });
  return {c,ext};
 }
 for(const [w,h] of [[360,740],[390,844],[600,900],[820,1100],[1024,768],[1180,820],[844,390]]){
  for(const mode of ['sombre','clair']){
   const {c,ext}=await ctx(w,h,{scheme:mode==='sombre'?'dark':'light',theme:mode==='sombre'?'sombre':''}); const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); const tg=w+'x'+h+' '+mode;
   await p.goto(URL_); await p.waitForSelector('#pgAuth .bh',{timeout:15000}).catch(()=>{}); await p.waitForTimeout(400);
   const v=await p.evaluate(()=>{ const q=s=>[...document.querySelectorAll(s)]; const bh=document.querySelector('#pgAuth .bh'); if(!bh) return null; const vis=e=>{ const r=e.getBoundingClientRect(), cs=getComputedStyle(e); return r.width>0&&r.height>0&&cs.visibility!=='hidden'; };
    const zones=q('#pgAuth header a, #pgAuth header button, #pgAuth .hero a, #pgAuth summary, #pgAuth .bh-plier button, #pgAuth input, #pgAuth select, #pgAuth form button, #pgAuth footer a').filter(vis).map(e=>{ const r=e.getBoundingClientRect(); return [(e.textContent||e.name||e.tagName).trim().slice(0,20),Math.round(r.width),Math.round(r.height)]; });
    const logos=q('#pgAuth header .bh-logo img').filter(vis);
    return {h1:q('#pgAuth h1').map(e=>e.textContent), h1g:getComputedStyle(q('#pgAuth h1')[0]).textAlign, h2s:q('#pgAuth h2').map(e=>parseFloat(getComputedStyle(e).fontSize)), txt:bh.textContent, zones, logos:logos.length, src:logos.length?logos[0].getAttribute('src'):'', bg:getComputedStyle(bh).backgroundColor, sw:document.getElementById('pgAuth').scrollWidth, cw:document.getElementById('pgAuth').clientWidth, font:getComputedStyle(bh).fontFamily, ouverts:q('#pgAuth details').filter(d=>d.open).length, title:document.title}; });
   ok(!!v,tg+' : l\'accueil s\'affiche'); if(!v){ await c.close(); continue; }
   ok(v.h1.length===1&&/Plateforme collaborative de suivi de chantier/.test(v.h1[0].replace(/\s+/g,' ')),tg+' : titre principal');
   ok(v.h2s.length>=7&&v.h2s.every(x=>x>=28),tg+' : grands titres de la maquette '+v.h2s);
   ok(!/\[[A-ZÉ]/.test(v.txt),tg+' : aucun champ « à compléter » affiché'); ok(!/\bTEST\b/.test(v.txt)&&v.title==='Been11',tg+' : titre « Been11 »');
   ok(v.zones.every(x=>x[1]>=44&&x[2]>=44),tg+' : zones tactiles >= 44 px '+JSON.stringify(v.zones.filter(x=>x[1]<44||x[2]<44)));
   ok(v.logos===1&&(mode==='sombre'?/sombre/:/clair/).test(v.src),tg+' : un seul logo, adapté au fond ('+v.logos+' '+v.src+')');
   ok(v.sw<=v.cw,tg+' : aucun défilement horizontal ('+v.sw+'/'+v.cw+')');
   ok(/Inter/.test(v.font)&&v.ouverts===0,tg+' : police locale, questions repliées');
   ok(mode==='sombre'?v.bg==='rgb(21, 16, 10)':v.bg==='rgb(255, 255, 255)',tg+' : fond '+v.bg);
   if(w===390){
    await p.click('#pgAuth .bh-burger'); ok(await p.evaluate(()=>!document.querySelector('#pgAuth .bh-menu').hidden),tg+' : le menu s\'ouvre');
    await p.click('#pgAuth .bh-menu [data-bh="ancre:faq"]'); await p.waitForTimeout(3000);  ok(await p.evaluate(()=>document.querySelector('#pgAuth .bh-menu').hidden&&Math.abs(document.getElementById('faq').getBoundingClientRect().top)<60),tg+' : le menu mène à la section et se referme');
    await p.click('#pgAuth [data-bh=deplier]'); ok(await p.evaluate(()=>[...document.querySelectorAll('#pgAuth details')].every(d=>d.open)),tg+' : Tout déplier');
    await p.click('#pgAuth [data-bh=replier]'); ok(await p.evaluate(()=>[...document.querySelectorAll('#pgAuth details')].every(d=>!d.open)),tg+' : Tout replier');
    await p.click('#pgAuth .card[data-metier=nettoyage]'); await p.waitForTimeout(900); ok(await p.evaluate(()=>document.getElementById('bh-metier').value==='nettoyage'&&document.getElementById('demo').getBoundingClientRect().top<200),tg+' : une carte mène au formulaire, métier choisi');
    /* formulaire : même action que « Demander un accès » */
    let env=null; await p.route(/functions\/v1\/acces/,r=>{ env=JSON.parse(r.request().postData()); r.fulfill({contentType:'application/json',body:'{"ok":true}'}); });
    await p.fill('#bh-prenom','Awa'); await p.fill('#bh-nom','Diop'); await p.fill('#bh-entreprise','Atelier test'); await p.fill('#bh-tel','0600000000'); await p.fill('#bh-email','awa@exemple.fr'); await p.click('#pgAuth form button[type=submit]'); await p.waitForTimeout(600);
    ok(!!env&&env.action==='demande'&&env.email==='awa@exemple.fr'&&env.telephone==='0600000000'&&env.nom==='Awa Diop · Atelier test'&&env.type==='nettoyage',tg+' : demande envoyée '+JSON.stringify(env));
    ok(await p.evaluate(()=>/a été envoyée/.test(document.querySelector('#pgAuth .bh-msg').textContent)&&document.getElementById('bh-email').value===''),tg+' : confirmation affichée, formulaire vidé');
    ok(!!env&&env.origine==='demo',tg+' : origine démo');
    /* essai gratuit : fenêtre à part, deux étapes */
    await p.click('#pgAuth header [data-bh=essai]'); ok(await p.evaluate(()=>!document.querySelector('#pgAuth .bh-essai').hidden&&!document.querySelector('#pgAuth .es-1').hidden&&document.querySelector('#pgAuth .es-2').hidden),tg+' : la fenêtre d\'essai s\'ouvre à l\'étape 1');
    await p.click('#pgAuth .es-choix[data-v=bureau_etudes]');
    ok(await p.evaluate(()=>[...document.querySelectorAll('#pgAuth .bh-essai button, #pgAuth .bh-essai input:not([type=hidden])')].filter(e=>e.offsetParent).every(e=>e.getBoundingClientRect().height>=44)),tg+' : essai, zones de 44 px');
    env=null; await p.fill('.bh-essai [name=prenom]','Awa'); await p.fill('.bh-essai [name=nom]','Diop'); await p.fill('.bh-essai [name=email]','awa@exemple.fr'); await p.click('.bh-essai .es-ok'); await p.waitForTimeout(600);
    ok(!!env&&env.action==='demande'&&env.origine==='essai'&&env.type==='bureau_etudes'&&env.prenom==='Awa'&&env.nom_famille==='Diop'&&env.nom==='Awa Diop',tg+' : demande d\'essai envoyée '+JSON.stringify(env));
    await p.click('.bh-essai .es-fermer'); ok(await p.evaluate(()=>document.querySelector('#pgAuth .bh-essai').hidden),tg+' : Fermer');
    /* Se connecter -> écran de connexion, puis retour */
    await p.click('#pgAuth .bh-burger'); await p.click('#pgAuth .bh-menu [data-bh=go]'); await p.waitForSelector('#pgEm',{timeout:5000}).catch(()=>{});
    ok(await p.evaluate(()=>!!document.getElementById('pgEm')&&!!document.getElementById('pgReq')&&!!document.getElementById('pgHome')),tg+' : « Se connecter » mène à la connexion');
    await p.click('#pgHome'); await p.waitForSelector('#pgAuth .bh',{timeout:3000}).catch(()=>{}); ok(await p.evaluate(()=>!!document.querySelector('#pgAuth .bh')),tg+' : Retour ramène à l\'accueil');
    await p.click('#pgAuth .bh-burger'); await p.click('#pgAuth .bh-menu [data-bh=go]'); await p.waitForSelector('#pgEm',{timeout:3000}).catch(()=>{}); await p.reload(); await p.waitForSelector('#pgEm',{timeout:8000}).catch(()=>{}); ok(await p.evaluate(()=>!!document.getElementById('pgEm')&&!document.querySelector('#pgAuth .bh')),tg+' : après le choix, un rechargement reste sur la connexion');
   }
   ok(errs.length===0,tg+' : aucune erreur de page '+errs.slice(0,2));
   const bad2=[...new Set(ext)].filter(h=>!EXT.has(h)); ok(bad2.length===0,tg+' : aucune requête externe nouvelle '+bad2);
   await c.close();
  }
 }
 /* images de l'accueil : présentes, légères, gardées hors ligne ; réduction des animations */
 for(const f of ['telephone','plateforme','poutre','nettoyage']){ const q='assets/accueil/'+f+'.webp'; ok(fs.existsSync(path.join(ROOT,q))&&fs.statSync(path.join(ROOT,q)).size<=250*1024&&sw.includes("'./"+q+"'"),'image '+f+' présente, légère, en cache'); }
 for(const f of ['fonts/inter-latin.woff2','fonts/inter-latin-ext.woff2']) ok(sw.includes("'./"+f+"'"),'police en cache '+f);
 { const {c}=await ctx(390,800); const p=await c.newPage(); await p.emulateMedia({reducedMotion:'reduce'}); await p.goto(URL_); await p.waitForSelector('#pgAuth .bh',{timeout:15000}).catch(()=>{}); await p.waitForTimeout(400);
   ok(await p.evaluate(()=>[...document.querySelectorAll('#pgAuth .bh *')].every(e=>getComputedStyle(e).animationName==='none')),'animations coupées avec « réduire les animations »');
   await p.evaluate(()=>document.querySelectorAll('#pgAuth img').forEach(i=>i.scrollIntoView())); await p.waitForTimeout(500);
   ok(await p.evaluate(()=>[...document.querySelectorAll('#pgAuth img')].filter(i=>i.getBoundingClientRect().width>0).every(i=>i.complete&&i.naturalWidth>0)),'toutes les images se chargent'); await c.close(); }
 /* saut de l'accueil : ?connexion=1 */
 { const {c}=await ctx(390,800); const p=await c.newPage(); await p.goto(URL_+'?connexion=1'); await p.waitForSelector('#pgEm',{timeout:15000}).catch(()=>{}); ok(await p.evaluate(()=>!!document.getElementById('pgEm')&&!document.querySelector('#pgAuth .bh')),'?connexion=1 saute l\'accueil'); await c.close(); }
 /* liens existants : invitation, retour de connexion */
 for(const q of ['?code=abc','#type=recovery&access_token=zzz']){ const {c}=await ctx(390,800); const p=await c.newPage(); await p.goto(URL_+q); await p.waitForTimeout(3500); ok(await p.evaluate(()=>!document.querySelector('#pgAuth .bh')),'lien « '+q+' » : pas d\'accueil'); await c.close(); }
 /* utilisateur connecté : pas d'accueil */
 { const {c}=await ctx(1180,800,{session:true}); const p=await c.newPage(); await p.goto(URL_); await p.waitForTimeout(4000); ok(await p.evaluate(()=>!document.querySelector('.bh')&&!document.getElementById('pgEm')),'utilisateur connecté : pas d\'accueil ni d\'écran de connexion'); await c.close(); }
 /* arabe : « Bientôt disponible » */
 { const {c}=await ctx(390,800,{lang:'ar'}); const p=await c.newPage(); await p.goto(URL_); await p.waitForSelector('#pgAuth .bh',{timeout:15000}).catch(()=>{}); const t=await p.evaluate(()=>(document.querySelector('#pgAuth .bh')||{innerText:''}).innerText); ok(/Bientôt disponible|قريب/.test(t)&&!/Essai gratuit/.test(t),'arabe : « Bientôt disponible »'); await c.close(); }
 /* logo de la barre latérale : sombre, en clair comme en sombre, sans connexion en ligne (mode local) */
 for(const [th,sch] of [['','light'],['sombre','dark']]){ const {c}=await ctx(1180,800,{scheme:sch,theme:th,stub:false}); const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.goto(URL_); await p.waitForTimeout(2500);
  const s=await p.evaluate(()=>{ const i=document.querySelector('nav.tab-menu .sb-logo img'); if(!i) return null; const r=i.getBoundingClientRect(), nb=getComputedStyle(document.getElementById('tabMenu')).backgroundColor; return {w:Math.round(r.width),h:Math.round(r.height),ok:i.naturalWidth>0,src:i.getAttribute('src'),bg:nb,alt:i.alt}; });
  ok(!!s&&s.ok&&s.h>=24&&s.src==='assets/logo-been11-sombre.svg'&&s.alt==='Been11','barre latérale ('+(th||'clair')+') : logo crème sur fond foncé '+JSON.stringify(s)); ok(!!s&&s.bg==='rgb(14, 14, 14)','barre latérale foncée ('+(s&&s.bg)+')'); ok(errs.length===0,'barre latérale : aucune erreur de page '+errs.slice(0,2)); await c.close(); }
 await b.close(); console.log(n+' tests, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
