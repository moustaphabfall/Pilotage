/* Test navigateur : le bouton « Créer des pièces, des ouvrages et lier à un devis » (et sa version anglaise « Create rooms, works and link to a quote ») est supprimé de la page Documents du projet
   (barre Créer, barre de sélection, fiche d'un document) ; un plan déposé n'entraîne plus aucune création automatique de pièce ni d'ouvrage ; les pièces et ouvrages se créent à la main.
   Lancer : node tests/creer-lier.e2e.js   (nécessite playwright et chromium) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 for(const w of [1180,820,390]){
  const p=await b.newPage({viewport:{width:w,height:w<500?780:820}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.addInitScript(()=>{ try{ localStorage.setItem('pj_mode','"etude"'); }catch(e){} });
  await p.goto(URL_); await p.waitForTimeout(1500);
  await p.evaluate(()=>{ var c=document.createElement('canvas'); c.width=800; c.height=600; var g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,800,600); g.strokeStyle='#000'; g.lineWidth=4; g.strokeRect(60,60,300,200); openPlanForm(c.toDataURL('image/png'),800,600,'Plan RDC'); savePlan(); });
  await p.waitForTimeout(800);
  for(let i=0;i<4;i++){ await p.evaluate(()=>{ [...document.querySelectorAll('button')].filter(x=>/^(Plus tard|Fermer|Annuler|×)$/.test(x.innerText.trim())&&x.offsetParent).forEach(x=>x.click()); }); await p.waitForTimeout(150); }
  ok(await p.evaluate(()=>!(document.getElementById('pdPage')||document.querySelector('.dbBox'))),'plan déposé : aucune fenêtre « traiter maintenant ou plus tard » ('+w+')');
  ok(await p.evaluate(()=>(state.zonesChantier||[]).filter(z=>z.poly).length===0&&(state.tasks||[]).length===0),'plan déposé : aucune pièce ni ouvrage créé automatiquement ('+w+')');
  ok(await p.evaluate(()=>(state.plans||[]).length===1),'le plan déposé reste dans le projet ('+w+')');
  await p.evaluate(()=>{ window.pjOpenLib(); }); await p.waitForTimeout(900);
  const d=await p.evaluate(()=>{ const e=document.getElementById('pjDb'); return {txt:e?e.innerText:'', btn:!!(e&&e.querySelector('[data-dact="creerlier"],[data-dtrait],.pjd-clb,.pjd-clw')), h1:e&&e.querySelector('h1')&&e.querySelector('h1').innerText}; });
  ok(/Documents du projet/.test(d.h1||''),'page Documents du projet ouverte ('+w+')');
  ok(!d.btn&&!/Créer des pièces, des ouvrages et lier à un devis|Create rooms, works and link to a quote/.test(d.txt),'plus de bouton Créer des pièces, des ouvrages et lier à un devis dans la barre Créer ('+w+')');
  ok(!(await p.evaluate(()=>/Create rooms|link to a quote/.test(document.body.innerText))),'aucun libellé anglais restant dans la barre ('+w+')');
  ok(await p.evaluate(()=>!!document.querySelector('#pjDb [data-dact="add"]')),'le bouton Document (dépôt) reste présent ('+w+')');
  ok(await p.evaluate(()=>!document.querySelector('#pjDb [data-act="depots"]')),'plus de bouton Dépôts en cours (traitement automatique supprimé) ('+w+')');
  /* sélection d'un document : plus de bouton de création automatique dans la barre de sélection */
  await p.evaluate(()=>{ const c=document.querySelector('#pjDb tbody .pjd-ck'); if(c){ c.click(); } }); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>!document.querySelector('#pjDb .pjd-selbar .pjd-clb,#pjDb .pjd-selbar .pjd-clw')),'barre de sélection : plus de bouton de création automatique ('+w+')');
  /* fiche d'un document : plus de commande « Créer et lier » */
  const gid=await p.evaluate(()=>{ const g=(state.ged||[])[0]; return g&&g.id; });
  if(gid){ await p.evaluate(g=>{ if(window.fdOpen) window.fdOpen(g); else if(window.ficheDocOuvrir) window.ficheDocOuvrir(g); },gid); await p.waitForTimeout(600); }
  ok(await p.evaluate(()=>!/Créer et lier/.test(document.body.innerText)),'fiche de document : plus de « Créer et lier » ('+w+')');
  const r=await p.evaluate(async()=>{ const pl=state.plans[0]; const o=await window.planTraiter(pl.id,{creerOuvrages:true}); return {nP:o.nPieces,nO:o.nOuvrages,z:(state.zonesChantier||[]).filter(z=>z.poly).length,t:(state.tasks||[]).length}; });
  ok(r.nP===0&&r.nO===0&&r.z===0&&r.t===0,'traiter un plan ne crée plus rien ('+JSON.stringify(r)+') ('+w+')');
  ok(errs.length===0,'0 erreur de page ('+w+') '+errs.slice(0,2).join(' / ')); await p.close();
 }
 await b.close(); console.log(bad? bad+' ÉCHEC(S) sur '+n : 'OK : '+n+' vérifications'); process.exit(bad?1:0);
})();
