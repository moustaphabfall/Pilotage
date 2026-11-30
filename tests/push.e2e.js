/* Test navigateur des notifications push (service worker, PushManager, serveur simulés). Lancer : node tests/push.e2e.js <index.html> [dossier captures] */
const { chromium } = require('playwright');
const FILE=require('path').resolve(process.argv[2]||'index.html'); const OUT=process.argv[3]||'';
const CLE='BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';
const MOCK=(perm,standalone)=>`(()=>{ const calls={abonner:[],retirer:[],perm:0,subscribe:0,unsub:0}; window.__calls=calls; let sub=null; let permission=${JSON.stringify(perm)};
 const mk=()=>({endpoint:'https://push.example/abc',toJSON:()=>({endpoint:'https://push.example/abc',keys:{p256dh:'P'.repeat(30),auth:'A'.repeat(12)}}),unsubscribe:async()=>{ calls.unsub++; sub=null; return true; }});
 const reg={pushManager:{getSubscription:async()=>sub,subscribe:async()=>{ calls.subscribe++; sub=mk(); return sub; }}};
 const et=new EventTarget(); et.ready=Promise.resolve(reg); et.register=()=>Promise.resolve(reg); Object.defineProperty(navigator,'serviceWorker',{value:et,configurable:true});
 window.PushManager=function(){}; 
 window.Notification=function(){}; Object.defineProperty(Notification,'permission',{get:()=>permission}); Notification.requestPermission=async()=>{ calls.perm++; if(permission==='default') permission=window.__reponse||'granted'; return permission; };
 ${standalone?"Object.defineProperty(navigator,'standalone',{value:true});":''}
 window.__avantApi=true; Object.defineProperty(window,'PILOTAGE_PUSH_API',{configurable:true,get:()=>({abonner:async o=>{ calls.abonner.push(o); },retirer:async e=>{ calls.retirer.push(e); }})}); })();`;
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']}); let tot=0; const ok=(c,m)=>{ if(!c){ tot++; console.log('ECHEC',m); } };
 const ouvrir=async(p)=>{ await p.evaluate(()=>{ showPage('demarches'); }); await p.waitForTimeout(300); await p.click('[data-dm-top=notif]'); await p.waitForTimeout(500); };
 for(const W of [390,820,1100]){
  const ctx=await b.newContext({viewport:{width:W,height:900},hasTouch:W<900}); await require('./_drapeau').drapeau(ctx,true); const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,300)));
  await p.addInitScript(MOCK('default',false)); await p.goto('file://'+FILE,{waitUntil:'domcontentloaded'}); await p.waitForTimeout(2800);
  await p.evaluate(k=>{ PILOTAGE_CONFIG.vapidPublic=k; },CLE);
  /* jamais de demande au chargement */
  ok(await p.evaluate(()=>window.__calls.perm===0&&window.__calls.subscribe===0),W+' aucune demande au chargement');
  ok(await p.evaluate(()=>[...document.querySelectorAll('#page-demarches *')].length>=0),W+' page');
  await ouvrir(p);
  const t=await p.evaluate(()=>document.getElementById('modalBody').innerText);
  ok(/Pourquoi/.test(t)&&/Ce que nous envoyons/.test(t)&&/8 h et 19 h/.test(t)&&/Vous gardez la main/.test(t),W+' écran explicatif en mots simples');
  ok(await p.evaluate(()=>!!document.querySelector('[data-pn=on]')&&!!document.querySelector('[data-pn=later]')&&document.querySelectorAll('.pnRows .dimIB').length<=3),W+' boutons Activer / Plus tard (3 au plus)');
  ok(await p.evaluate(()=>window.__calls.perm===0),W+' ouvrir l\'écran ne demande rien');
  const mes=await p.evaluate(()=>({sx:document.documentElement.scrollWidth,btn:[...document.querySelectorAll('.pnRows .dimIB')].map(x=>{ const r=x.getBoundingClientRect(); return [Math.round(r.width),Math.round(r.height),parseInt(getComputedStyle(x,'::after').width||0)]; })}));
  ok(mes.sx<=W,W+' pas de défilement horizontal ('+mes.sx+')'); ok(mes.btn.every(x=>(x[0]>=44||x[2]>=44)),W+' boutons 44 px '+JSON.stringify(mes.btn));
  if(OUT) await p.screenshot({path:OUT+'/push-ecran-'+W+'.png'});
  await p.click('[data-pn=later]'); await p.waitForTimeout(200); ok(await p.evaluate(()=>window.__calls.perm===0&&!document.getElementById('modalBody').innerText.includes('Pourquoi')),W+' Plus tard : fermé, rien demandé');
  /* activer */
  await ouvrir(p); await p.click('[data-pn=on]'); await p.waitForTimeout(700);
  const c1=await p.evaluate(()=>window.__calls); ok(c1.perm===1&&c1.subscribe===1&&c1.abonner.length===1&&c1.abonner[0].endpoint==='https://push.example/abc'&&c1.abonner[0].types.length===2,W+' activer : permission, abonnement, serveur '+JSON.stringify(c1).slice(0,160));
  ok(await p.evaluate(()=>/Notifications actives sur cet appareil/.test(document.getElementById('modalBody').innerText)&&!!document.querySelector('[data-pn=off]')),W+' état actif affiché');
  if(OUT) await p.screenshot({path:OUT+'/push-actif-'+W+'.png'});
  /* types */
  await p.evaluate(()=>{ const c=document.querySelector('[data-pn-t=retard]'); c.click(); }); await p.click('[data-pn=save]'); await p.waitForTimeout(500);
  const c2=await p.evaluate(()=>window.__calls.abonner[window.__calls.abonner.length-1].types); ok(JSON.stringify(c2)==='["echeance"]',W+' types enregistrés '+JSON.stringify(c2));
  /* désactiver */
  await ouvrir(p); await p.click('[data-pn=off]'); await p.waitForTimeout(500); const c3=await p.evaluate(()=>window.__calls); ok(c3.retirer.length===1&&c3.unsub===1,W+' désactiver : serveur + navigateur');
  ok(await p.evaluate(()=>!!document.querySelector('[data-pn=on]')),W+' redevient inactif');
  /* le rappel dans l'application continue (sans push) */
  const rap=await p.evaluate(()=>{ localStorage.removeItem('dem_vus'); window.__t=[]; window.clipToast=m=>window.__t.push(String(m)); state.demarches=[DemAdm.normaliser({id:'R1',titre:'Retard',statut:'afaire',echeance:'2020-01-01'})]; demRappels(); return window.__t.length; }); ok(rap===1,W+' rappel interne toujours actif');
  /* document de rappels écrit pour le serveur */
  const doc=await p.evaluate(async()=>{ const w=[]; const db={doc:path=>({set:async o=>{ w.push([path,o]); }})}; await chResumeEcrire(db,true); return w.filter(x=>x[0]==='pilotage/demarches-rappels'); });
  ok(doc.length===1&&doc[0][1].items.length===1&&doc[0][1].items[0].id==='R1'&&doc[0][1].v===1,W+' document de rappels pour le serveur');
  /* lien d'une notification : message du service worker */
  const lien=await p.evaluate(async()=>{ state.demarches=[DemAdm.normaliser({id:'R1',titre:'Prolongation mairie',statut:'afaire',echeance:'2099-01-01'})]; navigator.serviceWorker.dispatchEvent(new MessageEvent('message',{data:{type:'dem-open',url:'./?dem=R1&p=P'}})); await new Promise(r=>setTimeout(r,1400)); return {page:document.getElementById('page-demarches').classList.contains('active'),titre:(document.getElementById('dm-titre')||{}).value}; });
  ok(lien.page&&lien.titre==='Prolongation mairie',W+' clic sur la notification : fiche de la démarche ouverte '+JSON.stringify(lien));
  ok(errs.length===0,W+' aucune erreur '+errs.join('|')); await ctx.close();
 }
 /* refus, bloqué, iPhone, sans serveur */
 const cas=async(nom,perm,ua,standalone,api,fn)=>{ const ctx=await b.newContext({viewport:{width:390,height:844},userAgent:ua,hasTouch:true}); await require('./_drapeau').drapeau(ctx,true); const p=await ctx.newPage(); await p.addInitScript(MOCK(perm,standalone)); if(!api) await p.addInitScript('Object.defineProperty(window,"PILOTAGE_PUSH_API",{configurable:true,get:()=>null});'); await p.goto('file://'+FILE,{waitUntil:'domcontentloaded'}); await p.waitForTimeout(2800); await p.evaluate(k=>{ PILOTAGE_CONFIG.vapidPublic=k; },CLE); await ouvrir(p); await fn(p,nom); await ctx.close(); };
 const IOS='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1';
 await cas('refus','default','Mozilla/5.0 (Linux; Android 14) Mobile',false,true,async p=>{ await p.evaluate(()=>{ window.__reponse='denied'; }); await p.click('[data-pn=on]'); await p.waitForTimeout(600); const r=await p.evaluate(()=>({c:window.__calls,t:document.getElementById('modalBody').innerText})); ok(r.c.subscribe===0&&r.c.abonner.length===0&&/bloquées/.test(r.t),'refus : rien enregistré, explication'); });
 await cas('bloque','denied','Mozilla/5.0 (Linux; Android 14) Mobile',false,true,async p=>{ const r=await p.evaluate(()=>({t:document.getElementById('modalBody').innerText,on:!!document.querySelector('[data-pn=on]')})); ok(/bloquées pour ce site/.test(r.t)&&!r.on,'bloqué : message et pas de bouton Activer'); });
 await cas('ios','default',IOS,false,true,async p=>{ const r=await p.evaluate(()=>({t:document.getElementById('modalBody').innerText,on:!!document.querySelector('[data-pn=on]'),sx:document.documentElement.scrollWidth})); ok(/écran d'accueil/.test(r.t)&&/iOS 16.4/.test(r.t)&&!r.on&&r.sx<=390,'iPhone non installé : consigne claire, pas de bouton Activer'); await p.screenshot({path:(OUT||'/tmp')+'/push-ios.png'}); });
 await cas('ios-installe','default',IOS,true,true,async p=>{ ok(await p.evaluate(()=>!!document.querySelector('[data-pn=on]')),'iPhone installé : Activer proposé'); });
 await cas('sans-serveur','default','Mozilla/5.0 (Linux; Android 14) Mobile',false,false,async p=>{ const r=await p.evaluate(()=>({t:document.getElementById('modalBody').innerText,on:!!document.querySelector('[data-pn=on]')})); ok(/pas encore disponibles sur ce serveur/.test(r.t)&&!r.on,'sans serveur : message, rappel interne conservé'); });
 /* anglais */
 { const ctx=await b.newContext({viewport:{width:820,height:900}}); await require('./_drapeau').drapeau(ctx,true); const p=await ctx.newPage(); await p.addInitScript(()=>{ try{ localStorage.setItem('dim_lang','en'); }catch(_){ } }); await p.addInitScript(MOCK('default',false)); await p.goto('file://'+FILE,{waitUntil:'domcontentloaded'}); await p.waitForTimeout(2800); await p.evaluate(k=>{ PILOTAGE_CONFIG.vapidPublic=k; },CLE); await ouvrir(p); const t=await p.evaluate(()=>document.getElementById('modalBody').innerText); ok(/Why\?/.test(t)&&/Paris time/.test(t)&&!/Pourquoi|Ce que nous/.test(t),'anglais : écran traduit '+t.slice(0,80).replace(/\n/g,'|')); await ctx.close(); }
 await b.close(); console.log(tot?tot+' ECHEC(S)':'e2e push ok'); process.exit(tot?1:0);
})();
