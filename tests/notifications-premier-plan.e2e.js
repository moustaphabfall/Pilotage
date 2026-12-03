/* Test navigateur : les messages (toasts, alertes) s'affichent AU PREMIER PLAN, au-dessus de toutes les fenêtres : fiche, moteur de calcul plein écran,
   fenêtre modale du navigateur (couche supérieure), plein écran. Vérifié avec elementFromPoint.
   Lancer : node tests/notifications-premier-plan.e2e.js ; CAPT=dossier pour les captures */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); const CAPT=process.env.CAPT||''; let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const MSG='Fichier trop volumineux (15 Mo maximum).';
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 for(const w of [1920,390]){
  const ctx=await b.newContext({viewport:{width:w,height:w>800?1040:844},hasTouch:w<900,isMobile:w<900}); const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(URL_); await p.waitForTimeout(1300);
  const dessus=(sel)=>p.evaluate(s=>{ const e=document.querySelector(s); if(!e) return 'absent'; const r=e.getBoundingClientRect(); const t=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2); return !!(t&&(t===e||e.contains(t))); },sel);
  const ferme=()=>p.evaluate(()=>{ document.querySelectorAll('#notifLayer .nf-x').forEach(x=>x.click()); const o=document.getElementById('miniPromptOverlay'); if(o) o.style.display='none'; });
  const verif=async(ctxt)=>{
   await p.evaluate(m=>window.clipToast(m),MSG); await p.waitForTimeout(250);
   ok(await dessus('#notifLayer .nf')===true,w+' '+ctxt+' : le message (toast) est au sommet');
   ok(await p.evaluate(()=>{ const x=document.querySelector('#notifLayer .nf-err'); return !!x&&x.getAttribute('role')==='alert'; }),w+' '+ctxt+' : une erreur est annoncée (role=alert)');
   const bx=await p.evaluate(()=>{ const x=document.querySelector('#notifLayer .nf-x'); const r=x.getBoundingClientRect(); return [r.width,r.height]; }); ok(bx[0]>=44&&bx[1]>=44,w+' '+ctxt+' : bouton de fermeture ≥ 44 px');
   if(CAPT) await p.screenshot({path:CAPT+'/NOTIF-'+w+'-'+ctxt.replace(/\W+/g,'_')+'-toast.png'});
   await ferme();
   await p.evaluate(m=>window.miniAlert(m),MSG); await p.waitForTimeout(250);
   ok(await dessus('#miniPromptOkBtn')===true,w+' '+ctxt+' : la fenêtre d’alerte est au sommet');
   if(CAPT) await p.screenshot({path:CAPT+'/NOTIF-'+w+'-'+ctxt.replace(/\W+/g,'_')+'-alerte.png'});
   await ferme(); await p.waitForTimeout(200);
  };
  await verif('page');
  /* une erreur ne disparaît pas toute seule ; un succès discret, si */
  await p.evaluate(m=>{ window.clipToast(m); window.clipToast('Enregistré'); },MSG); await p.waitForTimeout(4600);
  ok(await p.evaluate(()=>[...document.querySelectorAll('#notifLayer .nf')].map(x=>x.className)).then(c=>c.some(x=>/nf-err/.test(x))&&!c.some(x=>/nf-ok/.test(x))),w+' : l’erreur reste, le succès disparaît seul'); await ferme();
  /* messages en français simple : les erreurs techniques sont traduites, les messages déjà clairs sont gardés */
  ok(await p.evaluate(()=>window.notifSimple('TypeError: Failed to fetch')).then(t=>/connexion/i.test(t)&&!/TypeError|fetch/.test(t)),w+' : erreur réseau brute traduite en français simple');
  ok(await p.evaluate(()=>window.notifSimple('Cannot read properties of undefined')).then(t=>!/undefined/.test(t)),w+' : erreur technique remplacée');
  ok(await p.evaluate(m=>window.notifSimple(m),MSG)===MSG,w+' : un message déjà clair reste tel quel');
  /* plusieurs messages : empilés sans se recouvrir */
  await p.evaluate(()=>{ window.clipToast('Première erreur impossible'); window.clipToast('Deuxième erreur impossible'); }); await p.waitForTimeout(250);
  ok(await p.evaluate(()=>{ const a=[...document.querySelectorAll('#notifLayer .nf')].map(x=>x.getBoundingClientRect()); return a.length===2&&(a[0].bottom<=a[1].top+1||a[1].bottom<=a[0].top+1); }),w+' : plusieurs messages empilés'); await ferme();
  /* fiche de dimensionnement plein écran */
  await p.evaluate(()=>{ const ts=window.L_typesStructure().find(x=>/Poutres/.test(x.nom)); state.tasks=[{id:'Z1',quoi:'Poutre test',niveau:'RDC',typeStructureId:ts.id,etat:'afaire',pct:0}]; window.ficheOuvrir('Z1',{espace:'BE'}); }); await p.waitForTimeout(1500);
  ok(await p.evaluate(()=>!!document.querySelector('#modalBody > [class*="Root"]')),w+' : moteur de calcul ouvert'); await verif('moteur');
  /* plein écran (visionneuses, moteur de calcul) : l'élément plein écran est lui-même dans la couche supérieure du navigateur */
  await p.evaluate(()=>{ const d=document.createElement('div'); d.id='tstFs'; d.style.cssText='position:fixed;inset:0;background:#123;color:#fff;z-index:1'; d.innerHTML='<button id="tstFsB" style="position:fixed;left:0;top:0;width:60px;height:60px">fs</button>Visionneuse'; document.body.appendChild(d); d.querySelector('#tstFsB').onclick=()=>d.requestFullscreen().catch(()=>{}); });
  await p.click('#tstFsB'); await p.waitForTimeout(400);
  const fs=await p.evaluate(()=>!!document.fullscreenElement);
  if(fs) await verif('plein ecran'); else console.log('(plein écran non disponible dans ce navigateur : cas ignoré)');
  await p.evaluate(()=>{ try{ document.exitFullscreen(); }catch(_){ } const d=document.getElementById('tstFs'); if(d) d.remove(); });
  ok(errs.length===0,w+' : aucune erreur de page '+errs.join('|')); await ctx.close();
 }
 await b.close(); console.log(n+' tests, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
