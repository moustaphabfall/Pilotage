/* Test navigateur : Bibliothèque du projet, double-clic (double appui sur tactile) sur la ligne d'un PLAN = ouverture dans l'espace Plan, sur ce plan précis
   (bon niveau, bon plan dans le sélecteur). Clic simple inchangé, document qui n'est pas un plan inchangé, plan introuvable ou illisible = message dans une
   fenêtre du site (jamais alert/confirm) et on reste dans la bibliothèque, défilement de la bibliothèque conservé au retour, cibles de ligne >= 44 px sur tactile,
   0 erreur de page, aux largeurs 360, 390, 820, 1180 et iPhone paysage 844x390.
   Lancer : node tests/bib-dblclic.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const SETUP=()=>{ try{ localStorage.setItem('planRender','vec'); localStorage.setItem('pj_mode','"etude"'); }catch(e){} };
async function ajoutePlan(p,nom){
  await p.evaluate(nm=>{ var c=document.createElement('canvas'); c.width=800; c.height=600; var g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,800,600); g.strokeStyle='#000'; g.lineWidth=4; g.strokeRect(60,60,300,200); openPlanForm(c.toDataURL('image/png'),800,600,nm); savePlan(); },nom);
  await p.waitForTimeout(400);
  for(let i=0;i<4;i++){ await p.evaluate(()=>{ [...document.querySelectorAll('button')].filter(x=>/^(Plus tard|Fermer|Annuler|×)$/.test(x.innerText.trim())&&x.offsetParent).forEach(x=>x.click()); }); await p.waitForTimeout(120); }
}
async function prep(p){
  await p.addInitScript(SETUP); await p.goto(URL_); await p.waitForTimeout(1500);
  await ajoutePlan(p,'Plan archi RDC'); await ajoutePlan(p,'Plan archi R1');
  await p.evaluate(()=>{
    ['R+0','R+1'].forEach(v=>{ if(!state.niveaux.includes(v)) state.niveaux.push(v); });
    const A=state.plans.find(x=>x.nom==='Plan archi RDC'), B=state.plans.find(x=>x.nom==='Plan archi R1'); A.niveau='R+0'; B.niveau='R+1'; A.lot=B.lot='Architecture';
    state.ged=(state.ged||[]).filter(g=>!/^G/.test(g.id)||g.planId===A.id||g.planId===B.id); state.ged.forEach(g=>{ const q=state.plans.find(x=>x.id===g.planId); if(q) g.niveau=q.niveau; });
    state.documents=state.documents||[]; for(let i=0;i<40;i++) state.documents.push({id:'DX'+i,nom:'Note '+i,docType:'Note de calcul',niveau:'R+0',discipline:'Architecture',indice:'0',etat:'aemettre'});
    persist(); window.pjOpenLib();
  });
  await p.waitForTimeout(800);
}
const etat=p=>p.evaluate(()=>({esp:document.body.classList.contains('plan-esp-on'),lib:document.getElementById('pjDb').classList.contains('on'),sel:typeof planSel!=='undefined'?planSel:'',niv:typeof travauxNiveauActif!=='undefined'?travauxNiveauActif:'',btn:([...document.querySelectorAll('.psl-btn span')].find(x=>x.offsetParent!==null)||{}).textContent||'',annot:!!document.getElementById('gedAn'),ov:(document.getElementById('miniPromptOverlay')||{style:{}}).style.display==='flex',ovTxt:(document.getElementById('miniPromptMsg')||{}).textContent||'',modal:!!(document.getElementById('overlay')&&document.getElementById('overlay').classList.contains('open'))}));
const scrollLib=p=>p.evaluate(()=>{ const e=document.querySelector('#pjDb .pjd-scroll'); return (e?e.scrollTop:-1)+document.getElementById('pjDb').scrollTop*1000; });
const cel=(p,pref)=>p.evaluate(pr=>{ const tr=document.querySelector('#pjDb tr[data-did^="'+pr+'"]'); const sc=document.querySelector('#pjDb .pjd-scroll'); { const cr=sc.getBoundingClientRect(), rr=tr.getBoundingClientRect(); sc.scrollTop+=rr.top-(cr.top+cr.height*0.35); const db=document.getElementById('pjDb'), r2=tr.getBoundingClientRect(); if(r2.top<70||r2.bottom>innerHeight-70) db.scrollTop+=r2.top-innerHeight*0.4; } const td=[...tr.children].slice(1).find(c=>![...c.attributes].some(a=>/^data-/.test(a.name))&&!c.querySelector('button,input,a,select')&&c.getBoundingClientRect().left<innerWidth-60); const r=td.getBoundingClientRect(); const x=Math.min(r.left+r.width/2,(r.left+Math.min(innerWidth,r.right))/2); return {x,y:r.top+r.height/2,h:Math.round(r.height)}; },pref);
/* double clic (souris) ou double appui (deux appuis rapides) selon la largeur */
async function dbl(p,pt,tactile){ if(tactile){ await p.mouse.click(pt.x,pt.y); await p.waitForTimeout(90); await p.mouse.click(pt.x,pt.y); } else await p.mouse.dblclick(pt.x,pt.y); }
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 const SIZES=[[360,740],[390,780],[820,1100],[1180,820],[844,390]];
 for(const [w,h] of SIZES){
  const tag=w+'x'+h, tactile=w<900;
  const p=await b.newPage({viewport:{width:w,height:h}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  let dialogs=0; p.on('dialog',d=>{ dialogs++; d.dismiss().catch(()=>{}); });
  await prep(p);
  const ids=await p.evaluate(()=>({A:state.plans.find(x=>x.nom==='Plan archi RDC').id,B:state.plans.find(x=>x.nom==='Plan archi R1').id}));
  ok(await p.evaluate(()=>!!document.querySelector('#pjDb tr[data-did="G'+state.plans.find(x=>x.nom==='Plan archi R1').id+'"]')),'ligne du plan R1 présente ('+tag+')');
  /* cible tactile : hauteur de ligne */
  const ptB=await cel(p,'G'+ids.B); if(tactile||w>=900) ok(ptB.h>=44||!tactile,'ligne de plan haute d’au moins 44 px sur tactile ('+tag+') : '+ptB.h);
  const rowH=await p.evaluate(()=>document.querySelector('#pjDb tr[data-did^="G"]').getBoundingClientRect().height); if(tactile) ok(rowH>=43.5,'hauteur de ligne >= 44 px ('+tag+') : '+rowH);
  /* 1) clic simple sur un plan : on ne quitte pas la bibliothèque */
  const sc0=await scrollLib(p); await p.mouse.click(ptB.x,ptB.y); await p.waitForTimeout(700);
  let e=await etat(p);
  ok(!e.esp&&e.lib,'clic simple sur un plan : la bibliothèque reste ouverte, pas d’espace Plan ('+tag+')');
  ok(tactile?e.annot:!e.annot,'clic simple inchangé : '+(tactile?'ouvre le plan à annoter (tactile)':'sélectionne seulement (bureau)')+' ('+tag+')');
  if(e.annot){ await p.evaluate(()=>{ const a=document.getElementById('gedAn'); const c=a&&a.querySelector('[data-x],.ga-x,button[aria-label*="Fermer"]'); if(c) c.click(); else if(a) a.remove(); }); await p.waitForTimeout(300); }
  /* 2) double clic sur le plan du niveau R+1 : espace Plan sur ce plan */
  const ptB2=await cel(p,'G'+ids.B); const yAvant=await scrollLib(p);
  await dbl(p,ptB2,tactile); await p.waitForTimeout(1500); e=await etat(p);
  ok(e.esp,'double clic sur le plan R1 : l’espace Plan s’ouvre ('+tag+')');
  ok(e.sel===ids.B,'le plan courant est bien Plan archi R1 ('+tag+') : '+e.sel);
  ok(e.niv==='R+1','le niveau courant est R+1 ('+tag+') : '+e.niv);
  ok(/R\+1/.test(e.btn)&&/Plan archi R1/.test(e.btn),'le sélecteur de plans affiche R+1 › Plan archi R1 ('+tag+') : '+e.btn);
  ok(await p.evaluate(()=>!!document.querySelector('#planPixiHost canvas')),'le plan est dessiné dans l’espace graphique ('+tag+')');
  ok(!e.ov&&dialogs===0,'aucun message ni alert du navigateur à l’ouverture ('+tag+')');
  /* retour : bibliothèque, même défilement */
  await p.evaluate(()=>planEspaceFermer()); await p.waitForTimeout(1000); e=await etat(p);
  ok(!e.esp&&e.lib,'retour : la bibliothèque est de nouveau affichée ('+tag+')');
  const yApres=await scrollLib(p); ok(Math.abs(yApres-yAvant)<=2,'retour : défilement de la bibliothèque conservé ('+tag+') : '+yAvant+' → '+yApres);
  /* 3) double clic sur l'autre plan (niveau R+0) : on change bien de plan */
  const ptA=await cel(p,'G'+ids.A); await dbl(p,ptA,tactile); await p.waitForTimeout(1500); e=await etat(p);
  ok(e.esp&&e.sel===ids.A&&e.niv==='R+0'&&/Plan archi RDC/.test(e.btn),'double clic sur le plan RDC : bon plan et bon niveau ('+tag+') : '+e.sel+' '+e.niv+' '+e.btn);
  await p.evaluate(()=>planEspaceFermer()); await p.waitForTimeout(800);
  /* 4) document qui n'est pas un plan : comportement inchangé (pas d'espace Plan) */
  const ptN=await cel(p,'DX3'); await dbl(p,ptN,tactile); await p.waitForTimeout(1200); e=await etat(p);
  ok(!e.esp,'double clic sur un document non plan : pas d’espace Plan ('+tag+')');
  const fiche=await p.evaluate(()=>{ const f=document.getElementById('fdPage'); return !!(f&&f.getBoundingClientRect().width>0&&f.querySelector('.fdBody')); });
  ok(fiche||e.modal,'document non plan : sa fiche s’ouvre comme avant ('+tag+')');
  await p.evaluate(()=>{ try{ closeModal(); }catch(_){} const b=document.querySelector('#fdPage [data-fd-act="back"]'); if(b) b.click(); }); await p.waitForTimeout(500);
  ok(await p.evaluate(()=>{ const f=document.getElementById('fdPage'); return !(f&&f.getBoundingClientRect().width>0); }),'la fiche du document se referme avec Retour ('+tag+')');
  if(!(await etat(p)).lib){ await p.evaluate(()=>{ window.pjOpenLib(); }); await p.waitForTimeout(600); }
  /* 5) plan illisible puis introuvable : message dans une fenêtre du site, on reste dans la bibliothèque */
  await p.evaluate(id=>{ const pl=state.plans.find(x=>x.id===id); window.__srcSave=pl.src; pl.src=''; delete pl.vec; },ids.A);
  await p.evaluate(()=>{ try{ window.pjDbRefresh(); }catch(_){} }); await p.waitForTimeout(500);
  const ptA2=await cel(p,'G'+ids.A); await dbl(p,ptA2,tactile); await p.waitForTimeout(900); e=await etat(p);
  ok(e.ov&&/lisible/.test(e.ovTxt),'plan illisible : message clair dans une fenêtre du site ('+tag+') : '+e.ovTxt);
  ok(!e.esp&&e.lib&&dialogs===0,'plan illisible : on reste dans la bibliothèque, sans alert du navigateur ('+tag+')');
  await p.evaluate(()=>{ document.getElementById('miniPromptOverlay').style.display='none'; });
  await p.evaluate(id=>{ state.plans=state.plans.filter(x=>x.id!==id); state.gedMasques=(state.gedMasques||[]).filter(x=>x!==id); },ids.A);
  await p.evaluate(()=>{ try{ window.pjDbRefresh(); }catch(_){} }); await p.waitForTimeout(500);
  const rowA=await p.evaluate(id=>!!document.querySelector('#pjDb tr[data-did="G'+id+'"]'),ids.A);
  if(rowA){ const ptA3=await cel(p,'G'+ids.A); await dbl(p,ptA3,tactile); await p.waitForTimeout(900); e=await etat(p);
    ok(e.ov&&/introuvable|lisible/.test(e.ovTxt)&&!e.esp&&e.lib,'plan introuvable : message clair, on reste dans la bibliothèque ('+tag+') : '+e.ovTxt); }
  else ok(true,'plan supprimé : la ligne disparaît aussi ('+tag+')');
  /* page : pas de défilement horizontal de la page */
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'pas de défilement horizontal de la page ('+tag+')');
  ok(errs.length===0,'0 erreur de page ('+tag+') : '+errs.join(' | '));
  await p.close();
 }
 await b.close();
 console.log(n+' contrôles, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
