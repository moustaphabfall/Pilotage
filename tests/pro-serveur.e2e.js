/* Fichier .pro, étape 2 (points 3 à 5) : envoi sur le serveur, synchronisation, interrupteur « Stockage en ligne », téléchargement.
   Lancer : node tests/pro-serveur.e2e.js   (playwright et chromium requis) */
const {chromium}=require('playwright'); const S=require('./_faux-serveur.js');
let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } else console.log('ok : '+m); };
const att=ms=>new Promise(r=>setTimeout(r,ms));
async function jusque(f,ms){ const t0=Date.now(); while(Date.now()-t0<ms){ try{ if(await f()) return true; }catch(e){} await att(250); } return false; }
(async()=>{
 const {srv,url}=await S.serveur(); const b=await chromium.launch({args:['--no-sandbox']});
 const base=S.creerBase();
 /* 1. premier appareil : créé puis envoyé */
 const A=await S.ouvrirClient(b,base,url,'A'); const p=A.page;
 ok(await jusque(()=>!!base.docs.get('pro/ref'),25000),'le .pro est envoyé sur le serveur (fiche de référence)');
 const ref=base.docs.get('pro/ref').data;
 ok(base.media&&base.media.has(ref.id),'le fichier .pro est rangé sur le serveur');
 ok(await p.evaluate(async()=>{ const r=await BeenPro.obtenir('P1'); return !!(r.serveur&&r.serveur.id); }),'l’appareil sait que sa version est sur le serveur');
 const nb=base.media.size; await p.evaluate(()=>BeenPro.synchroniser()); await att(500);
 ok(base.media.size===nb,'rien n’est renvoyé quand rien n’a changé');
 /* 2. interrupteur dans le profil */
 await p.click('#pgFabBtn'); ok(await jusque(()=>p.evaluate(()=>!!document.getElementById('pvProEl')),5000),'interrupteur « Stockage en ligne » dans le profil');
 ok(await p.evaluate(()=>document.getElementById('pvProEl').getAttribute('aria-checked')==='true'),'activé par défaut');
 await p.click('#pvProEl'); await att(300);
 ok(await p.evaluate(()=>!BeenPro.enLigne()&&document.getElementById('pvProEl').getAttribute('aria-checked')==='false'),'désactivé au clic');
 await p.evaluate(async()=>{ const r=await BeenPro.obtenir('P1'); r.maj_le=new Date(Date.now()+60000).toISOString(); await new Promise((ok,ko)=>{ const q=indexedDB.open('been11-pro',1); q.onsuccess=()=>{ const t=q.result.transaction('pro','readwrite'); t.objectStore('pro').put(r,r.id); t.oncomplete=ok; t.onerror=ko; }; }); });
 const avant=base.docs.get('pro/ref').data.maj_le; await p.evaluate(()=>BeenPro.synchroniser()); await att(500);
 ok(base.docs.get('pro/ref').data.maj_le===avant,'désactivé : la nouvelle version reste sur l’appareil');
 await p.click('#pvProEl');
 ok(await jusque(()=>base.docs.get('pro/ref').data.maj_le!==avant,8000),'réactivé : la nouvelle version part sur le serveur');
 /* 3. bouton « Exporter » à droite du sélecteur de projet (vue globale) */
 await p.keyboard.press('Escape'); await p.evaluate(()=>{ try{ window.pgProfView&&window.pgProfView(false); }catch(_){ } });
 const vg=await jusque(()=>p.evaluate(()=>!!document.getElementById('vgScopeT')),3000);
 if(!vg){ await p.evaluate(()=>{ const h=document.createElement('h2'); h.id='vgScopeT'; h.innerHTML='<button type="button" id="vgProjBtn"><span>BA test</span></button>'; document.body.appendChild(h); }); }
 ok(await jusque(()=>p.evaluate(()=>{ const b=document.querySelector('#vgScopeT > .pro-exp'); return !!b; }),5000),'bouton « Exporter » à côté du sélecteur de projet'+(vg?'':' (titre simulé)'));
 const [dl]=await Promise.all([p.waitForEvent('download',{timeout:8000}),p.click('#vgScopeT > .pro-exp')]);
 ok(dl.suggestedFilename()==='BA test.pro','téléchargé : '+dl.suggestedFilename());
 await p.evaluate(()=>{ const h=document.getElementById('vgScopeT'); h.innerHTML='<button type="button" id="vgProjBtn"><span>BA test</span></button>'; });
 ok(await jusque(()=>p.evaluate(()=>document.querySelectorAll('#vgScopeT > .pro-exp').length===1),3000),'le bouton revient une seule fois quand le titre est redessiné');
 ok(!A.m.erreurs.length,'aucune erreur de page '+A.m.erreurs.slice(0,2).join('|'));
 await A.ctx.close();
 /* 4. autre appareil (stockage vide) : reprend la version du serveur au lieu d'en créer une */
 const B2=await S.ouvrirClient(b,base,url,'B');
 ok(await jusque(()=>B2.page.evaluate(async()=>{ const r=await BeenPro.obtenir('P1'); return !!r; }),20000),'autre appareil : .pro présent');
 ok(await B2.page.evaluate(async(m)=>(await BeenPro.obtenir('P1')).maj_le===m, base.docs.get('pro/ref').data.maj_le),'autre appareil : c’est la version du serveur');
 await B2.ctx.close(); await b.close(); srv.close();
 console.log((n-bad)+'/'+n+' vérifications réussies'); process.exit(bad?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
