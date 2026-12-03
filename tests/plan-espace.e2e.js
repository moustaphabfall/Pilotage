/* Test navigateur : Espace Plan (sélecteur niveau › lot › plan, ouvrages associés, état vide, plein écran avec Retour), suppression de l'onglet Études
   (menu, anciens liens), commande « Plan » des rubans, Conception dans Paramètres, plan non lu toujours affiché.
   Lancer : node tests/plan-espace.e2e.js   (SHOT_DIR=dossier pour les captures) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const SHOT=process.env.SHOT_DIR||'';
const SETUP=()=>{ try{ localStorage.setItem('planRender','vec'); localStorage.setItem('pj_mode','"exe"'); }catch(e){} };
async function prep(p){
  await p.addInitScript(SETUP); await p.goto(URL_); await p.waitForTimeout(1500);
  await p.evaluate(()=>{
    const mk=(nom)=>{ var c=document.createElement('canvas'); c.width=800; c.height=600; var g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,800,600); g.strokeStyle='#000'; g.lineWidth=4; g.strokeRect(60,60,300,200); g.strokeRect(360,60,300,200); openPlanForm(c.toDataURL('image/png'),800,600,nom); savePlan(); };
    mk('Plan archi RDC'); mk('Plan élec RDC'); mk('Plan archi R+1'); mk('Plan scan non lu');
  });
  await p.waitForTimeout(500);
  for(let i=0;i<4;i++){ await p.evaluate(()=>{ [...document.querySelectorAll('button')].filter(x=>/^(Plus tard|Fermer|Annuler|×)$/.test(x.innerText.trim())&&x.offsetParent).forEach(x=>x.click()); }); await p.waitForTimeout(150); }
  await p.evaluate(()=>{
    ['R+0','R+1','R+2'].forEach(v=>{ if(!state.niveaux.includes(v)) state.niveaux.push(v); });
    const P=['Plan archi RDC','Plan élec RDC','Plan archi R+1','Plan scan non lu'].map(nm=>state.plans.find(x=>x.nom===nm)), set=(i,niv,lot,typeDoc)=>{ P[i].niveau=niv; P[i].lot=lot; P[i].typeDoc=typeDoc; P[i].echelle={mpp:0.025}; };
    set(0,'R+0','Architecture','Plan de repérage'); set(1,'R+0','Électricité','Plan de terminaux'); set(2,'R+1','Architecture','Plan de repérage'); set(3,'R+1','Plomberie','Plan de repérage');
    P[0].vec={unit:'m',recale:true,vectoriel:true,segments:[[0,0,10,0],[10,0,10,6],[10,6,0,6],[0,6,0,0]],page:{largeur:20,hauteur:15},date:'2026-01-01',nSegments:4};
    state.zonesChantier=[{id:'ZP1',nom:'Salon',niveau:'R+0',poly:{planId:P[0].id,pts:[[.1,.1],[.45,.1],[.45,.43],[.1,.43]]}}];
    const T=(id,quoi,lot,ex)=>Object.assign({id,quoi,niveau:'R+0',etat:'afaire',pct:0,lotId:lot},ex||{});
    state.tasks=[T('TO1','Prise 1','LOT-A',{pos:{planId:P[0].id,x:.2,y:.2}}),T('TO2','Prise 2','LOT-A',{pos:{planId:P[0].id,x:.6,y:.3}}),T('TO3','Peinture salon','LOT-B',{zoneChantierId:'ZP1'}),T('TO4','Sur autre plan','LOT-A',{niveau:'R+0',pos:{planId:P[1].id,x:.3,y:.3}})];
    state.reperage=state.reperage||{}; state.reperage.entreprises=[{id:'LOT-A',nom:'Électricité'},{id:'LOT-B',nom:'Peinture'}];
    state.repPlanParNiv={}; planSel=P[0].id; persist();
  });
}
const rect=(p,sel)=>p.evaluate(s=>{ const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); return {l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height}; },sel);
const inter=(a,b)=>a&&b&&a.l<b.r-1&&b.l<a.r-1&&a.t<b.b-1&&b.t<a.b-1;
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 for(const [w,h,th] of [[1180,820,''],[820,1100,''],[390,780,''],[1180,820,'sombre'],[390,780,'sombre']]){
  const tag=w+(th?'-'+th:'');
  const p=await b.newPage({viewport:{width:w,height:h}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await prep(p); if(th) await p.evaluate(t=>document.documentElement.setAttribute('data-theme',t),th);
  /* --- onglet Études supprimé du menu et anciens liens --- */
  const tabs=await p.evaluate(()=>[...document.querySelectorAll('.tab')].filter(t=>t.offsetParent!==null&&getComputedStyle(t).display!=='none').map(t=>t.textContent));
  ok(!tabs.some(t=>/Études/.test(t)),'« Études » absent du menu ('+tag+') : '+tabs.join('|'));
  await p.evaluate(()=>{ showPage('plans'); }); await p.waitForTimeout(1500);
  ok(await p.evaluate(()=>document.getElementById('page-plans').classList.contains('active')&&document.body.classList.contains('plan-esp-on')),'showPage(plans) ouvre l’Espace Plan plein écran ('+tag+')');
  const pg=await rect(p,'#page-plans'); ok(pg&&pg.w>=w-2&&pg.h>=h-2,'Espace Plan en plein écran ('+tag+')');
  ok(await p.evaluate(()=>document.querySelectorAll('.pes-back').length===1),'un seul bouton Retour ('+tag+')');
  ok(await p.evaluate(()=>!document.querySelector('.et-toggle')&&!/Conception/.test(document.getElementById('page-plans').innerText)),'plus de bascule Exé | Conception ('+tag+')');
  ok(await p.evaluate(()=>!!document.querySelector('#planPixiHost canvas')),'canvas du plan ('+tag+')');
  /* --- ouvrages associés (positionnés sur le plan + rattachés à une pièce du plan) --- */
  const cnt=await p.evaluate(()=>{ const s=document.querySelector('#plOuvBar summary'); return s?s.textContent:''; }); ok(/Ouvrages associés \(3\)/.test(cnt),'compteur : 3 ouvrages associés ('+cnt+') ('+tag+')');
  ok(await p.evaluate(()=>PlanPixiApp.getView().entities().filter(e=>e.type==='ouvrage').length)===3,'3 ouvrages dessinés sur le plan, pas celui d’un autre plan ('+tag+')');
  await p.evaluate(()=>{ document.querySelector('#plOuvBar summary').click(); }); await p.waitForTimeout(200);
  ok(await p.evaluate(()=>document.querySelectorAll('#plOuvBar .plo-l').length)===3,'une commande par lot + « Tous les lots » ('+tag+')');
  await p.evaluate(()=>{ const bt=[...document.querySelectorAll('#plOuvBar .plo-l')].find(x=>/Électricité/.test(x.textContent)); bt.click(); }); await p.waitForTimeout(400);
  ok(await p.evaluate(()=>{ const v=PlanPixiApp.getView(); return v.getLayerVisible()['ouv:LOT-A']===false; }),'masquer le lot Électricité ('+tag+')');
  await p.evaluate(()=>{ const bt=[...document.querySelectorAll('#plOuvBar .plo-l')].find(x=>/Électricité/.test(x.textContent)); bt.click(); }); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>PlanPixiApp.getView().getLayerVisible()['ouv:LOT-A']!==false),'ré-afficher le lot ('+tag+')');
  await p.evaluate(()=>{ const d=document.querySelector('#plOuvBar'); if(d&&d.open) d.querySelector('summary').click(); });
  /* --- sélecteur --- */
  await p.evaluate(()=>{ document.querySelector('[data-psl=pg] .psl-btn').click(); }); await p.waitForTimeout(300);
  const dd=await p.evaluate(()=>({niv:[...document.querySelectorAll('.psl-niv')].map(x=>x.textContent.replace(/\s+/g,' ')),lots:[...document.querySelectorAll('.psl-lot')].map(x=>x.textContent),pl:[...document.querySelectorAll('.psl-pl')].map(x=>x.textContent.replace(/\s+/g,' '))}));
  ok(dd.niv.length>=3&&dd.niv.some(x=>/R\+0/.test(x))&&dd.niv.some(x=>/R\+2/.test(x)),'les niveaux sont dans la liste ('+dd.niv.join(' / ')+') ('+tag+')');
  ok(dd.lots.includes('Architecture')&&dd.lots.includes('Électricité'),'plans groupés par lot ('+tag+')');
  ok(dd.pl.some(x=>/Plan archi RDC/.test(x)&&/3 ouvrages/.test(x)&&/traité/.test(x)),'plan : type, nombre d’ouvrages, état traité ('+dd.pl.find(x=>/archi RDC/.test(x))+') ('+tag+')');
  ok(dd.pl.some(x=>/Plan scan non lu/.test(x)&&/sans lecture/.test(x)),'plan non lu listé avec son état ('+tag+')');
  if(SHOT && w===390 || SHOT && w===1180) await p.screenshot({path:path.join(SHOT,'ESP-selecteur-'+tag+'.png')});
  await p.fill('#pslQ','élec'); await p.waitForTimeout(250);
  ok(await p.evaluate(()=>[...document.querySelectorAll('.psl-pl')].every(x=>/élec/i.test(x.textContent))&&document.querySelectorAll('.psl-pl').length>=1),'la recherche filtre la liste ('+tag+')');
  await p.evaluate(()=>{ [...document.querySelectorAll('.psl-pl')].find(x=>/élec/i.test(x.textContent)).click(); }); await p.waitForTimeout(900);
  ok(await p.evaluate(()=>planById(planSel).nom==='Plan élec RDC'&&state.repPlanParNiv['R+0']===planSel),'choisir un plan l’affiche et le retient pour le niveau ('+tag+')');
  ok(await p.evaluate(()=>/\(1\)/.test(document.querySelector('#plOuvBar').textContent)),'ouvrages associés du nouveau plan ('+tag+')');
  /* niveau : retient le dernier plan du niveau */
  await p.evaluate(()=>{ document.querySelector('[data-psl=pg] .psl-btn').click(); }); await p.waitForTimeout(200);
  await p.evaluate(()=>{ [...document.querySelectorAll('.psl-niv')].find(x=>/R\+1/.test(x.textContent)).click(); }); await p.waitForTimeout(700);
  ok(await p.evaluate(()=>planById(planSel).niveau==='R+1'),'choisir un niveau ouvre un de ses plans ('+tag+')');
  /* --- plan non lu : affiché (PDF/image simple), message court, jamais d'état vide --- */
  await p.evaluate(()=>{ const q=state.plans.find(x=>x.nom==='Plan scan non lu'); planSelChoose(q.id,'pg'); }); await p.waitForTimeout(1200);
  ok(await p.evaluate(()=>!document.getElementById('planVide')),'plan non lu : pas d’état vide ('+tag+')');
  ok(await p.evaluate(()=>/Plan affiché sans lecture automatique/.test(document.getElementById('ppxNote').textContent)&&!!document.querySelector('#planPixiHost canvas')),'plan non lu : affiché avec le message court ('+tag+')');
  ok(await p.evaluate(()=>[...document.querySelectorAll('#page-plans button')].some(x=>/Relire le plan/.test(x.textContent))),'plan non lu : « Relire le plan » proposé ('+tag+')');
  if(SHOT && (w===390||w===1180)) await p.screenshot({path:path.join(SHOT,'ESP-plan-non-lu-'+tag+'.png')});
  /* lecture automatique tentée puis en échec (aucune source PDF exploitable) : le plan reste listé et ouvrable */
  await p.evaluate(async()=>{ const q=state.plans.find(x=>x.nom==='Plan scan non lu'); window.__tr=await planTraiter(q.id,{}); renderPlans(); }); await p.waitForTimeout(1200);
  ok(await p.evaluate(()=>window.__tr&&window.__tr.ok===false),'lecture automatique en échec ('+tag+')');
  ok(await p.evaluate(()=>{ planSelOpen='pg'; planSelRedraw(false); const r=[...document.querySelectorAll('.psl-pl')].some(x=>/Plan scan non lu/.test(x.textContent)); planSelOpen=''; planSelRedraw(false); return r; }),'après échec de lecture : le plan est toujours listé ('+tag+')');
  ok(await p.evaluate(()=>!document.getElementById('planVide')&&!!document.querySelector('#planPixiHost canvas')&&/sans lecture automatique/.test(document.getElementById('ppxNote').textContent)),'après échec de lecture : plan ouvert en affichage simple, message court ('+tag+')');
  /* --- état vide --- */
  await p.evaluate(()=>{ planSelNiveau('pg','R+2'); }); await p.waitForTimeout(800);
  const vt=await p.evaluate(()=>{ const v=document.getElementById('planVide'); return v?v.innerText.replace(/\s+/g,' ').trim():null; });
  ok(vt&&/Aucun plan pour ce niveau et ce lot/.test(vt)&&/Déposer un document/.test(vt),'état vide : message et commande ('+vt+') ('+tag+')');
  ok(!/Études|onglet Travaux|Dépôt/.test(vt||''),'état vide : aucune mention de l’ancien onglet ('+tag+')');
  const rp=await rect(p,'#planVide p'), rb=await rect(p,'#planVide button'); ok(rp&&rb&&!inter(rp,rb)&&rb.h>=43,'état vide : texte et bouton sans chevauchement ('+tag+')');
  if(SHOT && (w===390||w===1180||w===820)) await p.screenshot({path:path.join(SHOT,'ESP-vide-'+tag+'.png')});
  let called=await p.evaluate(()=>{ window.__dd=null; window.depotDocument=function(o){ window.__dd=o; }; document.querySelector('#planVide button').click(); const r=window.__dd; delete window.depotDocument; return r; });
  ok(called&&called.niveau==='R+2','« Déposer un document » appelle window.depotDocument ('+tag+')');
  /* --- Retour --- */
  await p.evaluate(()=>{ document.querySelector('.pes-back').click(); }); await p.waitForTimeout(500);
  ok(await p.evaluate(()=>!document.getElementById('page-plans').classList.contains('active')&&!document.body.classList.contains('plan-esp-on')),'Retour ferme l’Espace Plan ('+tag+')');
  ok(errs.length===0,'aucune erreur de page ('+tag+') '+errs.join(' | '));
  await p.close();
 }
 /* --- commande « Plan » des rubans, double-clic, Conception dans Paramètres, Travaux (sélecteur + vide) --- */
 {
  const p=await b.newPage({viewport:{width:1280,height:900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await prep(p); await p.waitForTimeout(300);
  await p.evaluate(()=>{ window.pjOpenOuvragesStructure('Gros œuvre / Structure',''); }); await p.waitForTimeout(700);
  ok(await p.evaluate(()=>document.querySelectorAll('#pjDb [data-pplan]').length)>=1,'commande « Plan » dans le ruban Ouvrages du projet');
  await p.evaluate(()=>{ document.querySelector('#pjDb [data-pplan]').click(); }); await p.waitForTimeout(1200);
  ok(await p.evaluate(()=>document.body.classList.contains('plan-esp-on')),'la commande Plan ouvre l’Espace Plan plein écran');
  await p.evaluate(()=>{ document.querySelector('.pes-back').click(); }); await p.waitForTimeout(400);
  ok(await p.evaluate(()=>document.getElementById('pjDb').classList.contains('on')),'Retour revient à la page d’origine (Ouvrages du projet)');
  await p.evaluate(()=>{ const bt=document.querySelector('#pjDb [data-mode="etude"]'); if(bt) bt.click(); }); await p.waitForTimeout(500);
  ok(await p.evaluate(()=>document.querySelectorAll('#pjDb [data-pplan]').length)>=1,'commande « Plan » dans le ruban Documents du projet');
  if(SHOT) await p.screenshot({path:path.join(SHOT,'ESP-ruban-documents.png')});
  /* double-clic sur un document de type plan */
  await p.evaluate(()=>{ try{ gedSyncPlans(); pjDbRefresh(); }catch(e){} }); await p.waitForTimeout(500);
  const dbl=await p.evaluate(()=>{ const r=(state.ged||[]).find(g=>g.planId); if(!r) return null; const tr=document.querySelector('#pjDb tr[data-did="'+r.id+'"]'); if(!tr) return {id:r.id,tr:false}; return {id:r.id,tr:true,plan:r.planId}; });
  if(dbl&&dbl.tr){ await p.evaluate(id=>{ const tr=document.querySelector('#pjDb tr[data-did="'+id+'"]'); const td=[...tr.querySelectorAll('td')].find(x=>!x.classList.contains('pjd-g')&&!x.matches('[data-dsel],[data-ded],[data-dlink],[data-dind],[data-dfile]'))||tr; td.dispatchEvent(new MouseEvent('dblclick',{bubbles:true})); },dbl.id); await p.waitForTimeout(1000);
    ok(await p.evaluate(()=>document.body.classList.contains('plan-esp-on')),'double-clic sur un plan : ouvre l’Espace Plan'); ok(await p.evaluate(pl=>planSel===pl,dbl.plan),'… sur ce plan');
    await p.evaluate(()=>{ document.querySelector('.pes-back').click(); }); await p.waitForTimeout(300);
  } else ok(false,'une ligne de document de type plan est visible ('+JSON.stringify(dbl)+')');
  /* Paramètres : Règles de conception */
  await p.evaluate(()=>{ projParamEdit(); paOpen('conc'); }); await p.waitForTimeout(500);
  const rc=await p.evaluate(()=>{ const w=document.getElementById('prmConception'); return w?{t:w.innerText.length,open:w.querySelectorAll('details[open]').length,fam:w.querySelectorAll('details.rc-fam').length}:null; });
  ok(rc&&rc.fam>0&&rc.open===0,'Paramètres › Règles de conception : familles repliées par défaut ('+JSON.stringify(rc)+')');
  const nb0=await p.evaluate(()=>(state.familleTypes.find(f=>!f.estBase&&f.id)||{}).id);
  await p.evaluate(id=>{ const ft=state.familleTypes.find(f=>f.id===id); ft.reglesConception=ft.reglesConception||[]; ft.reglesConception.push({id:'rcx',texte:'Règle test conservée',exemple:'',date:'2026-01-01'}); conceptionRefresh(); },nb0);
  ok(await p.evaluate(()=>{ const w=document.getElementById('prmConception'); return !!w&&/règle/.test(w.innerText); }),'les règles de conception existantes restent accessibles');
  await p.evaluate(()=>closeModal());
  /* anciens liens : pg_lastFiche / lv_mode / etudesTab */
  await p.evaluate(()=>{ localStorage.setItem('lv_mode','plans'); });
  ok(await p.evaluate(()=>lvMode()==='travaux'),'ancien réglage lv_mode=plans redirigé vers Travaux');
  await p.evaluate(()=>{ etudesTab(); }); await p.waitForTimeout(800);
  ok(await p.evaluate(()=>document.body.classList.contains('plan-esp-on')),'etudesTab() ouvre l’Espace Plan'); await p.evaluate(()=>{ document.querySelector('.pes-back').click(); });
  /* Travaux : sélecteur + état vide sans chevauchement */
  await p.evaluate(()=>{ showPage('travaux'); const sc=document.getElementById('rtSection'); if(!sc.classList.contains('open')) rtToggle(); travauxNiveauActif='R+2'; rtRender(); }); await p.waitForTimeout(900);
  const nv=await p.evaluate(()=>{ const m=document.getElementById('rtNoPlan'); return m&&!m.hidden?m.innerText.replace(/\s+/g,' ').trim():null; });
  ok(nv&&/Aucun plan pour ce niveau et ce lot/.test(nv)&&!/Études|onglet Travaux/.test(nv),'Travaux : état vide simple ('+nv+')');
  const r1=await rect(p,'#rtNoPlan p'), r2=await rect(p,'#rtNoPlan button'); ok(r1&&r2&&!inter(r1,r2),'Travaux : état vide sans chevauchement');
  ok(await p.evaluate(()=>!!document.querySelector('#tvPslHost .psl-btn')),'Travaux : sélecteur de plan dans la barre du haut');
  if(SHOT) await p.screenshot({path:path.join(SHOT,'ESP-travaux-vide.png')});
  await p.evaluate(()=>{ travauxNiveauActif='R+0'; rtRender(); }); await p.waitForTimeout(600);
  const bz=await p.evaluate(()=>['rtZout','rtZin','rtZfit'].map(i=>{ const e=document.getElementById(i); if(!e) return null; const c=getComputedStyle(e); return [parseFloat(c.borderTopWidth)||0, c.backgroundColor]; }));
  ok(bz.every(x=>x&&x[0]===0),'Travaux : boutons de zoom sans cadre ('+JSON.stringify(bz)+')');
  if(SHOT) await p.screenshot({path:path.join(SHOT,'ESP-travaux-plan.png')});
  /* plein écran Travaux : icônes seules (zoom, Outils), état vide et plan, claire et sombre */
  for(const [vw,vh,th] of [[1180,820,''],[820,1100,''],[390,780,''],[1180,820,'sombre'],[390,780,'sombre']]){
    await p.setViewportSize({width:vw,height:vh}); await p.evaluate(t=>{ if(t) document.documentElement.setAttribute('data-theme',t); else document.documentElement.removeAttribute('data-theme'); travauxNiveauActif='R+2'; const b=document.getElementById('rtFsBtn'); if(!document.getElementById('rtRoot').classList.contains('rt-fs')) b.click(); rtRender(); },th); await p.waitForTimeout(900);
    const fr=await p.evaluate(()=>{ const q=s=>document.querySelector(s); const bw=e=>e?parseFloat(getComputedStyle(e).borderTopWidth)||0:null; return {noplan:!!q('#rtNoPlan:not([hidden])'), pal:bw(q('#rtPal .pjF')), hd:bw(q('#rtPal .pjPalHd')), z:bw(q('#rtZin')), fs:document.body.classList.contains('plan-fs-on')}; });
    ok(fr.fs&&fr.noplan,'Travaux plein écran, état vide ('+vw+th+')'); ok((fr.pal===0||fr.pal===null)&&(fr.hd===0||fr.hd===null)&&fr.z===0,'Outils et zoom sans cadre ('+JSON.stringify(fr)+') ('+vw+th+')');
    const a1=await rect(p,'#rtNoPlan p'), a2=await rect(p,'#rtNoPlan button'); ok(a1&&a2&&!inter(a1,a2),'plein écran : état vide sans chevauchement ('+vw+th+')');
    if(SHOT) await p.screenshot({path:path.join(SHOT,'ESP-travaux-fs-vide-'+vw+(th?'-'+th:'')+'.png')});
    await p.evaluate(()=>{ travauxNiveauActif='R+0'; rtRender(); }); await p.waitForTimeout(700);
    if(SHOT) await p.screenshot({path:path.join(SHOT,'ESP-travaux-fs-plan-'+vw+(th?'-'+th:'')+'.png')});
  }
  ok(errs.length===0,'aucune erreur de page (ruban/Paramètres/Travaux) '+errs.join(' | '));
  await p.close();
 }
 await b.close(); console.log('plan-espace : '+n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
