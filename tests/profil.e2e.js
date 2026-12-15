/* Test navigateur : « Mon profil » (prénom, nom, mail, société obligatoire) et signature de l'utilisateur.
   Stockage local seul ; faux client en ligne : aucun réseau. Lancer : node tests/profil.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const STUB=`(function(){ const chain=()=>new Proxy(function(){},{get:(t,k)=>k==='then'?(res)=>res({data:[],error:null}):chain(),apply:()=>chain()});
 window.supabase={createClient:()=>({auth:{getSession:()=>new Promise(()=>{}),refreshSession:async()=>({data:{session:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({}),signInWithPassword:async()=>({error:{message:'x'}}),resetPasswordForEmail:async()=>({error:null}),signInWithOtp:async()=>({error:null})},from:chain,rpc:chain,channel:()=>chain(),removeChannel:()=>{}})}; })();`;
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']}); const T0=Date.now();
 async function page(w,h,init){
  const c=await b.newContext({viewport:{width:w,height:h},serviceWorkers:'block'}); c.setDefaultTimeout(6000);
  if(init) await c.addInitScript(init);
  await c.route('**/*',r=>{ const u=r.request().url(); if(/^(file|data|blob):/.test(u)) return r.continue(); const h2=new URL(u).hostname;
   if(/jsdelivr/.test(h2)) return r.fulfill({status:200,contentType:'application/javascript',body:STUB});
   if(/googleapis|gstatic/.test(h2)) return r.fulfill({status:200,contentType:'text/css',body:''});
   return r.fulfill({status:200,contentType:'application/json',body:'{}'}); });
  const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.goto(URL_); await p.waitForFunction(()=>typeof window.pilotageSignature==='function',null,{timeout:15000}); await p.addStyleTag({content:'#pgAuth:not([data-mp]){display:none !important}'}); return {c,p,errs};
 }
 /* 1. ancien profil : nom existant « Ibrahim Diop » + mail de connexion, aucune fiche enregistrée */
 { const {c,p,errs}=await page(390,800,()=>{ try{ localStorage.setItem('pilotage_user',JSON.stringify({id:'u1',nom:'Ibrahim Diop'})); }catch(e){} });
  await p.evaluate(()=>{ window.PILOTAGE_USER_EMAIL='ibrahim@exemple.sn'; });
  let r=await p.evaluate(()=>window.pilotageProfilLire()); ok(r.prenom==='Ibrahim'&&r.nom==='Diop'&&r.mail==='ibrahim@exemple.sn'&&r.societe==='','rétro-compatibilité : profil existant repris (prénom, nom, mail), société vide '+JSON.stringify(r));
  /* signature avec société vide : renvoyée, message non bloquant */
  let s=await p.evaluate(()=>window.pilotageSignature()); ok(s.prenom==='Ibrahim'&&s.nom==='Diop'&&s.mail==='ibrahim@exemple.sn'&&s.societe===''&&!isNaN(Date.parse(s.date))&&Object.keys(s).sort().join()==='date,mail,nom,prenom,societe','signature vide : cinq champs, rien ne casse '+JSON.stringify(s));
  ok(await p.evaluate(()=>!!document.querySelector('#mpToast[role=status]')),'société vide : message d\'invitation affiché');
  ok(await p.evaluate(()=>{ const t=document.querySelector('#mpToast'); return [...t.querySelectorAll('button')].every(b=>b.getBoundingClientRect().height>=44); }),'invitation : boutons >= 44 px');
  ok(await p.evaluate(()=>{ window.pilotageSignature(); return document.querySelectorAll('#mpToast').length===1; }),'invitation : pas de répétition');
  await p.click('#mpToast [data-a=ouvrir]'); await p.waitForSelector('#mpOv');
  ok(await p.evaluate(()=>!document.getElementById('mpToast')&&document.getElementById('mpD2').open&&!document.getElementById('mpD1').open),'l\'invitation ouvre la fenêtre sur « Ma société »');
  ok(await p.evaluate(()=>document.getElementById('mpPre').value==='Ibrahim'&&document.getElementById('mpMail').value==='ibrahim@exemple.sn'),'champs pré-remplis depuis l\'existant');
  /* société obligatoire */
  await p.click('#mpOv [data-a=enr]'); ok(await p.evaluate(()=>/obligatoire/.test(document.getElementById('mpMsg').textContent)&&document.getElementById('mpMsg').classList.contains('ko')),'société vide : enregistrement refusé avec message');
  ok(await p.evaluate(()=>window.localStorage.getItem('pilotage_profil')===null),'rien d\'enregistré tant que la société est vide');
  await p.click('#mpOv [data-a=ouvrirTout]'); await p.fill('#mpSoc','Électricité Sahel'); await p.fill('#mpMail','pas-un-mail'); await p.click('#mpOv [data-a=enr]');
  ok(await p.evaluate(()=>/valide/.test(document.getElementById('mpMsg').textContent)),'mail invalide refusé');
  await p.fill('#mpMail','ibrahim@exemple.sn'); await p.click('#mpOv [data-a=enr]');
  ok(await p.evaluate(()=>/Profil enregistré/.test(document.getElementById('mpMsg').textContent)),'profil enregistré');
  s=await p.evaluate(()=>window.pilotageSignature()); ok(s.societe==='Électricité Sahel'&&s.prenom==='Ibrahim'&&s.nom==='Diop','signature renvoyée avec la société '+JSON.stringify(s));
  ok(await p.evaluate(()=>!document.getElementById('mpToast')),'plus d\'invitation une fois la société renseignée');
  await p.click('#mpOv .mpH [data-a=fermer]'); ok(await p.evaluate(()=>!document.getElementById('mpOv')),'bouton Fermer');
  ok(await p.evaluate(()=>JSON.parse(localStorage.getItem('pilotage_profil')).local.societe==='Électricité Sahel'),'profil écrit dans le stockage local de l\'appareil (aucun envoi en ligne)');
  /* fiche enregistrée dans un ancien format (champs manquants) ou abîmée : rien ne casse */
  await p.evaluate(()=>{ localStorage.setItem('pilotage_profil',JSON.stringify({u1:{societe:'X'}, local:{societe:'Ancienne'}})); });
  r=await p.evaluate(()=>window.pilotageProfilLire()); ok(r.societe==='Ancienne'&&r.prenom==='Ibrahim','fiche partielle complétée par l\'existant');
  await p.evaluate(()=>{ localStorage.setItem('pilotage_profil','{pas du json'); });
  r=await p.evaluate(()=>window.pilotageProfilLire()); ok(r.societe===''&&r.prenom==='Ibrahim','fiche abîmée : repli sans erreur');
  ok(errs.length===0,'aucune erreur de page '+errs.slice(0,2)); await c.close(); }
 /* 2. tailles : fenêtre, cibles >= 44 px, pas de défilement horizontal, replié par défaut, Tout déplier / Tout replier */
 for(const [w,h] of [[360,740],[390,844],[600,900],[820,1100],[1024,768],[1180,820],[844,390]]){
  const {c,p,errs}=await page(w,h); const tg=w+'x'+h;
  await p.evaluate(()=>window.pilotageProfilOuvrir()); await p.waitForSelector('#mpOv');
  ok(await p.evaluate(()=>[...document.querySelectorAll('#mpOv details')].every(d=>!d.open)),tg+' : tout replié par défaut');
  const m=await p.evaluate(()=>{ const bs=[...document.querySelectorAll('#mpOv button, #mpOv summary')].filter(e=>e.getBoundingClientRect().width>0); return {small:bs.filter(e=>e.getBoundingClientRect().height<43.5||e.getBoundingClientRect().width<43.5).map(e=>e.textContent.trim()), sw:document.documentElement.scrollWidth, cw:document.documentElement.clientWidth, eye:/👁|eye/i.test(document.getElementById('mpOv').innerHTML)}; });
  ok(m.small.length===0,tg+' : cibles tactiles >= 44 px '+m.small); ok(m.sw<=m.cw,tg+' : pas de défilement horizontal'); ok(!m.eye,tg+' : pas d\'icône œil');
  await p.click('#mpOv [data-a=ouvrirTout]'); ok(await p.evaluate(()=>[...document.querySelectorAll('#mpOv details')].every(d=>d.open)),tg+' : Tout déplier');
  const box=await p.evaluate(()=>{ const r=document.querySelector('#mpOv .mpBox').getBoundingClientRect(); return [r.left>=0,r.right<=innerWidth+0.5]; }); ok(box[0]&&box[1],tg+' : fenêtre dans l\'écran');
  const yy=()=>p.evaluate(()=>{ const bx=document.querySelector('#mpOv .mpBox'), bs=document.querySelectorAll('#mpOv .mpBar'); return Math.round(bs[bs.length-1].getBoundingClientRect().top-bx.getBoundingClientRect().top+bx.scrollTop); }); const y0=await yy(); await p.fill('#mpPre','A'); await p.fill('#mpNom','B'); await p.fill('#mpMail','a@b.co'); await p.fill('#mpSoc','Test'); await p.click('#mpOv [data-a=enr]');
  const y1=await yy(); ok(y0===y1,tg+' : le message ne décale pas la mise en page '+y0+'/'+y1);
  await p.click('#mpOv [data-a=fermerTout]'); ok(await p.evaluate(()=>[...document.querySelectorAll('#mpOv details')].every(d=>!d.open)),tg+' : Tout replier');
  await p.click('#mpOv [data-a=ouvrirTout]'); await p.click('#mpD1 [data-a=sec]'); ok(await p.evaluate(()=>!document.getElementById('mpD1').open&&document.getElementById('mpD2').open),tg+' : Fermer sur chaque section');
  await p.keyboard.press('Escape'); ok(await p.evaluate(()=>!document.getElementById('mpOv')),tg+' : Échap ferme');
  ok(errs.length===0,tg+' : aucune erreur de page '+errs.slice(0,2)); await c.close(); }
 /* 3. ligne « Mon profil » dans la fenêtre du profil + anglais + arabe */
 { const {c,p,errs}=await page(390,800);
  await p.waitForTimeout(2500); await p.evaluate(()=>{ const v=document.createElement('div'); v.id='sbProfView'; v.innerHTML='<button id="pvData">Données</button>'; document.body.appendChild(v); });
  
  await p.waitForSelector('#pvMonProfil',{timeout:4000}); ok(await p.evaluate(()=>document.querySelector('#pvMonProfil').nextElementSibling.id==='pvData'),'ligne « Mon profil » ajoutée dans le profil');
  await p.evaluate(()=>{ localStorage.setItem('dim_lang','en'); }); await p.reload(); await p.waitForFunction(()=>typeof window.pilotageProfilOuvrir==='function');
  await p.evaluate(()=>window.pilotageProfilOuvrir()); ok(await p.evaluate(()=>/My company/.test(document.getElementById('mpOv').textContent)&&/Expand all/.test(document.getElementById('mpOv').textContent)&&/Close/.test(document.getElementById('mpOv').textContent)),'anglais traduit');
  await p.evaluate(()=>{ localStorage.setItem('dim_lang','ar'); window.DIM_AR_ENABLED=true; });
  const ar=await p.evaluate(()=>{ window.dimSetLang&&window.dimSetLang('ar'); window.pilotageProfilOuvrir(); return document.getElementById('mpOv').textContent; }); ok(/Bientôt disponible/.test(ar)||/Mon profil/.test(ar),'arabe : fenêtre sans erreur'); 
  ok(errs.length===0,'aucune erreur de page '+errs.slice(0,2)); await c.close(); }

 /* 4. écran bloquant (profil incomplet) : premier lancement, profil incomplet, profil complet, utilisateur existant */
 { const AD=require('fs').readFileSync(path.join(__dirname,'..','supabase-adapter.js'),'utf8');
  ok(/await profilGate\(\);[^\n]*\n\s*close\(\);/.test(AD),'la connexion attend le profil avant d\'ouvrir l\'application');
  const gateOn=async p=>{ await p.evaluate(()=>{ window.__g=0; window.pilotageProfilGate().then(()=>{ window.__g=1; }); }); await p.waitForTimeout(150); };
  const done=p=>p.evaluate(()=>window.__g===1), vis=p=>p.evaluate(()=>!!document.querySelector('#pgAuth[data-mp] form'));
  /* a. premier lancement : rien du tout */
  { const {c,p,errs}=await page(390,800,()=>{ window.__noUser=1; }); await gateOn(p);
   ok(await vis(p)&&!(await done(p)),'premier lancement : écran bloquant affiché');
   ok(await p.evaluate(()=>['mpgPre','mpgNom','mpgMail','mpgSoc'].every(i=>document.getElementById(i)&&document.getElementById(i).value==='')&&!document.querySelector('#pgAuth [data-a=fermer]')&&/Enregistrer/.test(document.querySelector('#pgAuth button').textContent)),'4 champs vides, bouton Enregistrer, aucun bouton pour quitter');
   await p.keyboard.press('Escape'); ok(await vis(p),'Échap ne ferme pas l\'écran');
   await p.click('#pgAuth button[type=submit]'); ok(await vis(p)&&await p.evaluate(()=>document.getElementById('mpgErr').textContent.length>0&&document.getElementById('mpgPre').getAttribute('aria-invalid')==='true'),'envoi à vide refusé avec message');
   await p.fill('#mpgPre','Awa'); await p.fill('#mpgNom','Ba'); await p.fill('#mpgMail','awa@exemple.sn'); await p.click('#pgAuth button[type=submit]'); ok(await vis(p),'société manquante : l\'écran reste');
   await p.fill('#mpgSoc','Bâti Sahel'); await p.click('#pgAuth button[type=submit]'); await p.waitForTimeout(100);
   ok(!(await vis(p))&&await done(p),'profil complet enregistré : l\'écran disparaît et l\'application continue');
   const s=await p.evaluate(()=>window.pilotageSignature()); ok(s.prenom==='Awa'&&s.nom==='Ba'&&s.societe==='Bâti Sahel'&&s.mail==='awa@exemple.sn','signature issue du profil saisi');
   await p.evaluate(()=>{ window.__g=0; window.pilotageProfilGate().then(()=>{ window.__g=1; }); }); await p.waitForTimeout(100); ok(!(await vis(p))&&await done(p),'profil complet : l\'écran n\'apparaît plus');
   ok(errs.length===0,'gate a : aucune erreur '+errs.slice(0,2)); await c.close(); }
  /* b. profil incomplet : champs déjà remplis conservés, seul le manquant est demandé */
  { const {c,p}=await page(390,800); await p.evaluate(()=>localStorage.setItem('pilotage_profil',JSON.stringify({local:{prenom:'Moussa',nom:'Fall',mail:'m@f.sn',societe:''}}))); await gateOn(p);
   ok(await vis(p)&&await p.evaluate(()=>document.getElementById('mpgPre').value==='Moussa'&&document.getElementById('mpgMail').value==='m@f.sn'&&document.activeElement.id==='mpgSoc'),'profil incomplet : écran, champs repris, curseur sur la société');
   await p.fill('#mpgSoc','Fall SARL'); await p.click('#pgAuth button[type=submit]'); await p.waitForTimeout(100); ok(await done(p),'profil incomplet complété'); await c.close(); }
  /* c. profil complet : jamais d'écran */
  { const {c,p}=await page(390,800); await p.evaluate(()=>localStorage.setItem('pilotage_profil',JSON.stringify({local:{prenom:'A',nom:'B',mail:'a@b.co',societe:'S'}}))); await gateOn(p);
   ok(!(await vis(p))&&await done(p),'profil complet : aucun écran'); await c.close(); }
  /* d. utilisateur existant (nom du compte + mail de connexion, société vide) : une seule fois, pré-rempli */
  { const {c,p}=await page(390,800,()=>{ try{ localStorage.setItem('pilotage_user',JSON.stringify({id:'u1',nom:'Ibrahim Diop'})); }catch(e){} }); await p.evaluate(()=>{ window.PILOTAGE_USER_EMAIL='ibrahim@exemple.sn'; }); await gateOn(p);
   ok(await vis(p)&&await p.evaluate(()=>document.getElementById('mpgPre').value==='Ibrahim'&&document.getElementById('mpgNom').value==='Diop'&&document.getElementById('mpgMail').value==='ibrahim@exemple.sn'&&document.getElementById('mpgSoc').value===''&&document.activeElement.id==='mpgSoc'),'utilisateur existant : pré-rempli depuis l\'existant, société demandée');
   await p.fill('#mpgSoc','Électricité Sahel'); await p.click('#pgAuth button[type=submit]'); await p.waitForTimeout(100); ok(await done(p),'utilisateur existant : enregistré');
   await p.evaluate(()=>{ window.__g=0; window.pilotageProfilGate().then(()=>{ window.__g=1; }); }); await p.waitForTimeout(100); ok(!(await vis(p))&&await done(p),'utilisateur existant : plus jamais demandé ensuite'); await c.close(); }
  /* e. tailles de l'écran bloquant */
  for(const [w,h] of [[360,740],[390,844],[600,900],[820,1100],[1024,768],[1180,820],[844,390]]){ const {c,p}=await page(w,h); await gateOn(p);
   const m=await p.evaluate(()=>{ const bs=[...document.querySelectorAll('#pgAuth button, #pgAuth input')]; return {small:bs.filter(e=>e.getBoundingClientRect().height<43.5).length, sw:document.documentElement.scrollWidth, cw:document.documentElement.clientWidth, z:+getComputedStyle(document.getElementById('pgAuth')).zIndex}; });
   ok(m.small===0&&m.sw<=m.cw,w+'x'+h+' : écran bloquant, cibles >= 44 px, pas de défilement horizontal'); await c.close(); }
 }
 await b.close(); console.log((bad?'ÉCHEC':'OK')+' : '+(n-bad)+'/'+n+' vérifications'); process.exit(bad?1:0);
})();
