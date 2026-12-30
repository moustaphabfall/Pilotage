/* Test navigateur : stockage durable refusé, aucune fenêtre ne doit bloquer les champs de connexion. Lancer : node tests/connexion-sans-alerte.e2e.js */
const {chromium}=require('playwright'); const F=require('./_faux-serveur.js'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const STUB=`window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:null}}),refreshSession:async()=>({data:{session:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})}})};`;
(async()=>{ const b=await chromium.launch({args:['--no-sandbox']}); const s=await F.serveur();
 for(const [w,h] of [[390,844],[690,756],[1180,820]]){ const c=await b.newContext({viewport:{width:w,height:h},serviceWorkers:'block'}); const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.addInitScript(()=>{ if(navigator.storage){ navigator.storage.persisted=async()=>false; navigator.storage.persist=async()=>false; } });
  await p.route('**/*',r=>{const u=r.request().url(); if(u.startsWith(s.url))return r.continue(); if(/jsdelivr/.test(u))return r.fulfill({contentType:'application/javascript',body:STUB}); if(/auth\/v1\/settings/.test(u))return r.fulfill({contentType:'application/json',body:'{"external":{}}'}); return r.abort();});
  await p.goto(s.url); await p.waitForSelector('#pgAuth .bh'); await p.click('#pgAuth .bh-burger'); await p.click('#pgAuth .bh-menu [data-bh=go]'); await p.waitForSelector('#pgEm'); await p.waitForTimeout(8000);
  const tg=w+'x'+h;
  for(const id of ['pgEm','pgPw']) ok(await p.evaluate(id=>{ const e=document.getElementById(id), r=e.getBoundingClientRect(); return document.elementFromPoint(r.x+20,r.y+r.height/2)===e; },id),tg+' : champ '+id+' accessible');
  await p.click('#pgEm',{timeout:3000}).catch(()=>{}); await p.keyboard.type('a@b.fr'); ok(await p.inputValue('#pgEm')==='a@b.fr',tg+' : saisie possible'); ok(!errs.length,tg+' : aucune erreur '+errs.slice(0,2)); await c.close(); }
 console.log(n+' tests, '+bad+' échec(s)'); await b.close(); s.srv.close(); process.exit(bad?1:0); })();
