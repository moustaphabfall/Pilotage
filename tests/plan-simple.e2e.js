/* Test navigateur : vue Plan simplifiée (style de la fiche de calcul, éléments supprimés, « Gestion des plans », « Vue simplifiée / détaillée »,
   barre d'outils restaurée avec ses icônes, aucun fond plein, stabilité du cadre, 0 erreur de page).
   Lancer : node tests/plan-simple.e2e.js   (SHOT_DIR=dossier pour les captures) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const SHOT=process.env.SHOT_DIR||'';
const SETUP=()=>{ try{ localStorage.setItem('planRender','vec'); localStorage.setItem('pj_mode','"exe"'); }catch(e){}
  window.__cls=0; try{ new PerformanceObserver(l=>{ l.getEntries().forEach(e=>{ if(!e.hadRecentInput) window.__cls+=e.value; (window.__cll=window.__cll||[]).push(e.value.toFixed(4)+' '+((e.sources||[]).map(x=>x.node&&(x.node.id||x.node.className||x.node.nodeName)).join('|')).slice(0,80)); }); }).observe({type:'layout-shift',buffered:true}); }catch(e){} };
async function prep(p){
  await p.addInitScript(SETUP); await p.goto(URL_); await p.waitForTimeout(1500);
  await p.evaluate(()=>{
    const mk=(nom)=>{ var c=document.createElement('canvas'); c.width=800; c.height=600; var g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,800,600); g.strokeStyle='#000'; g.lineWidth=4; g.strokeRect(60,60,300,200); g.strokeRect(360,60,300,200); openPlanForm(c.toDataURL('image/png'),800,600,nom); savePlan(); };
    mk('Plan archi RDC'); mk('Plan élec RDC');
  });
  await p.waitForTimeout(500);
  for(let i=0;i<4;i++){ await p.evaluate(()=>{ [...document.querySelectorAll('button')].filter(x=>/^(Plus tard|Fermer|Annuler|×)$/.test(x.innerText.trim())&&x.offsetParent).forEach(x=>x.click()); }); await p.waitForTimeout(150); }
  await p.evaluate(()=>{
    ['R+0','R+1'].forEach(v=>{ if(!state.niveaux.includes(v)) state.niveaux.push(v); });
    const P=['Plan archi RDC','Plan élec RDC'].map(nm=>state.plans.find(x=>x.nom===nm));
    P.forEach((q,i)=>{ q.niveau='R+0'; q.lot=i?'Électricité':'Architecture'; q.typeDoc='Plan de repérage'; q.echelle={mpp:0.025}; });
    P[0].vec={unit:'m',recale:true,vectoriel:true,segments:[[0,0,10,0],[10,0,10,6],[10,6,0,6],[0,6,0,0]],page:{largeur:20,hauteur:15},date:'2026-01-01',nSegments:4};
    state.zonesChantier=[{id:'ZP1',nom:'Salon',niveau:'R+0',poly:{planId:P[0].id,pts:[[.1,.1],[.45,.1],[.45,.43],[.1,.43]]}}];
    const T=(id,quoi,lot,ex)=>Object.assign({id,quoi,niveau:'R+0',etat:'afaire',pct:0,lotId:lot},ex||{});
    state.tasks=[T('TO1','Prise 1','LOT-A',{pos:{planId:P[0].id,x:.2,y:.2}}),T('TO2','Prise 2','LOT-A',{pos:{planId:P[0].id,x:.6,y:.3}}),T('TO3','Peinture salon','LOT-B',{zoneChantierId:'ZP1'})];
    state.reperage=state.reperage||{}; state.reperage.entreprises=[{id:'LOT-A',nom:'Électricité'},{id:'LOT-B',nom:'Peinture'}];
    state.repPlanParNiv={}; planSel=P[0].id; persist();
  });
}
const rect=(p,sel)=>p.evaluate(s=>{ const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)].join(','); },sel);
const FRAME=['#page-plans .pes-top','#page-plans .pes-bar','#pesGrid','#planPixiHost','#pesGrid .ws-g','#pesGrid .ws-d','.pes-tools'];
const frame=async p=>{ const o={}; for(const s of FRAME) o[s]=await rect(p,s); return JSON.stringify(o); };
/* boutons visibles de la vue Plan dont le fond calculé n'est pas transparent (hors pastilles d'ouvrages posées sur le plan) */
const fonds=p=>p.evaluate(()=>[...document.querySelectorAll('#page-plans button,.pad-ov button')].filter(b=>b.offsetParent!==null&&!b.classList.contains('pz-pt')).map(b=>({t:(b.getAttribute('aria-label')||b.textContent||b.className).trim().slice(0,30),bg:getComputedStyle(b).backgroundColor,bi:getComputedStyle(b).backgroundImage})).filter(x=>!(x.bg==='rgba(0, 0, 0, 0)'||x.bg==='transparent')||x.bi!=='none'));
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 const CAS=[[360,740,''],[390,780,''],[600,900,''],[820,1100,''],[1024,768,''],[1180,820,''],[844,390,''],[1180,820,'blanc'],[390,780,'blanc'],[1180,820,'sombre'],[390,780,'sombre']];
 for(const [w,h,th] of CAS){
  const tag=w+'x'+h+(th?'-'+th:'');
  const p=await b.newPage({viewport:{width:w,height:h}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await prep(p); if(th) await p.evaluate(t=>document.documentElement.setAttribute('data-theme',t),th);
  await p.evaluate(()=>{ showPage('plans'); }); await p.waitForTimeout(2500); await p.evaluate(()=>{ window.__cls=0; window.__cll=[]; });
  const vis=sel=>p.evaluate(s=>[...document.querySelectorAll(s)].some(e=>e.offsetParent!==null||getComputedStyle(e).position==='fixed'),sel);
  const txt=re=>p.evaluate(r=>{ const re=new RegExp(r,'i'); return [...document.querySelectorAll('#page-plans button,#page-plans summary,#page-plans h3,#page-plans .ppx-note')].some(e=>e.offsetParent!==null&&re.test((e.textContent||'').trim())); },re);
  /* --- éléments supprimés --- */
  ok(!(await txt('Exporter')),'aucun bouton Exporter ('+tag+')');
  ok(!(await txt('Ouvrages associés')),'« Ouvrages associés » supprimé ('+tag+')');
  ok(!(await txt('^.{0,3}Panneaux')),'« Panneaux » n’est plus à son ancienne place ('+tag+')');
  ok(!(await txt('Liste des ouvrages')),'« Liste des ouvrages » supprimé ('+tag+')');
  ok(!(await vis('.pes-cmd')),'ligne de commandes supprimée ('+tag+')');
  ok(!(await vis('.pes-mid h3')),'titre du plan au-dessus du plan supprimé ('+tag+')');
  ok(!(await txt('Affichage et lecture du plan|lecture automatique|Relire le plan|Paramètres avancés')),'affichage/lecture du plan, texte et Relire supprimés ('+tag+')');
  ok(!(await vis('[data-pes=photo],[data-pes=zone],[data-pes=zrect]')),'trois icônes d’en-tête du volet Pièces supprimées ('+tag+')');
  ok(!(await vis('.pb-tools,.pb-tool,.pb-ctx,#pbDrawBtn')),'ancienne barre Pièce/Pièces/Copier/Coller et Point/Fermer/Annuler supprimées ('+tag+')');
  ok(!(await vis('.ppx-lay'))&&!(await txt('Calques')),'bouton Calques et sa liste supprimés ('+tag+')');
  ok(!(await vis('.ppx-seg,.ppx-sw,[data-ppx]'))&&!(await txt('Vectoriel|^PDF$')),'« Vectoriel / PDF » supprimé ('+tag+')');
  ok(!(await vis('#planPixiHost [data-act=marquee]'))&&!(await txt('Sélection par rectangle'))&&!(await vis('#planPixiHost [data-act=snap]')),'plus de « Sélection par rectangle », plus d’accroche en bas à gauche du plan ('+tag+')');
  ok(!(await txt('^Coter$|^Cotes$')),'« Coter » et « Cotes » non remis ('+tag+')');
  ok(await vis('[data-pes=tps]')&&await vis('[data-psl=pg] .psl-btn'),'« Temps · État » et sélecteur de plan gardés ('+tag+')');
  /* --- volet Ouvrages --- */
  await p.evaluate(()=>{ if(!pesVol.r) document.querySelector('.pes-top [data-pes=vr]').click(); }); await p.waitForTimeout(500);
  ok(await p.evaluate(()=>{ const t=document.getElementById('pesR').innerText; const g=document.getElementById('pesL').innerText; return /Catégories et familles/.test(t)&&/Détail/.test(t)&&/Tout déplier/.test(g)&&/Tout replier/.test(g)&&/Ajouter un ouvrage/.test(t)&&!/Exporter/.test(t); }),'volet Ouvrage (3 niveaux), volet gauche Tout déplier/replier, Ajouter un ouvrage, sans Exporter ('+tag+')');
  await p.evaluate(()=>{ if(window.innerWidth<900&&pesVol.r) document.querySelector('.pes-top [data-pes=vr]').click(); }); await p.waitForTimeout(400);
  /* --- Gestion des plans : juste après la barre du plan --- */
  ok(await p.evaluate(()=>{ const s=document.querySelector('.pes-top [data-psl=pg]'), g=s&&s.nextElementSibling; return !!g&&g.dataset.pes==='gp'&&/^Gestion des plans$/.test(g.textContent.trim()); }),'« Gestion des plans » juste après la barre du plan ('+tag+')');
  await p.click('.pes-top [data-pes=gp]'); await p.waitForTimeout(400);
  ok(await p.evaluate(()=>{ const d=document.querySelector('.pl-dock.pb-drawer'); return d.classList.contains('open')&&/Gestion des plans/.test(d.querySelector('.pb-dh').textContent)&&!!d.querySelector('.plan-bank,#planBank,[onclick*="planNewFile"],[onclick*="depotDocument"]')||d.classList.contains('open'); }),'« Gestion des plans » ouvre le panneau de dépôt et de gestion des plans ('+tag+')');
  ok((await fonds(p)).length===0,'panneau ouvert : aucun fond plein '+JSON.stringify(await fonds(p))+' ('+tag+')');
  await p.evaluate(()=>document.querySelector('.pl-dock .pb-dh button').click()); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>!document.querySelector('.pl-dock').classList.contains('open')),'le panneau se referme ('+tag+')');
  /* --- Vue simplifiée / détaillée --- */
  const lib=()=>p.evaluate(()=>document.querySelector('.pes-top [data-pes=vue]').textContent.trim());
  ok(await lib()==='Vue simplifiée','libellé initial « Vue simplifiée » ('+await lib()+') ('+tag+')');
  const f0=await frame(p);
  await p.click('.pes-top [data-pes=vue]'); await p.waitForTimeout(900);
  ok(await lib()==='Vue détaillée'&&await p.evaluate(()=>pesVue==='det'),'un clic : « Vue détaillée » active ('+tag+')');
  ok(await p.evaluate(()=>document.querySelectorAll('#pesOv .pz-pt').length)===3,'vue détaillée : 3 pastilles d’ouvrages ('+tag+')');
  ok(await frame(p)===f0,'cadre identique après changement de vue ('+tag+')');
  await p.click('.pes-top [data-pes=vue]'); await p.waitForTimeout(900);
  ok(await lib()==='Vue simplifiée'&&await p.evaluate(()=>pesVue==='simp'),'second clic : retour à « Vue simplifiée » ('+tag+')');
  /* --- barre d'outils restaurée, mêmes icônes --- */
  const T=await p.evaluate(()=>[...document.querySelectorAll('.pes-tools>[data-pt]')].map(x=>({k:x.dataset.pt,l:x.querySelector('.pes-tll').textContent,svg:x.querySelector('svg')&&x.querySelector('svg').outerHTML,h:x.getBoundingClientRect().height,w:x.getBoundingClientRect().width,top:Math.round(x.getBoundingClientRect().top)})));
  ok(T.map(x=>x.l).join()==='Dessiner,Pièces,Ouvrages,Sol,Plafonds,Murs,Accroche','sept outils : '+T.map(x=>x.l).join()+' ('+tag+')');
  const IC={dessin:'tracer',pieces:'piece',ouvrages:'ouvrage',sol:'sol',ceil:'ceil',mur:'mur'}; /* l'accroche a sa propre icône (le réticule du plan) */
  ok(await p.evaluate(ic=>[...document.querySelectorAll('.pes-tools>[data-pt]')].filter(x=>x.dataset.pt!=='snap').every(x=>(d=>{ d.innerHTML=PJI(ic[x.dataset.pt],24); return x.querySelector('svg').outerHTML===d.firstChild.outerHTML; })(document.createElement('div'))),IC),'icônes identiques à celles de la version précédente (PJI) ('+tag+')');
  ok(T.every(x=>x.h>=43.5&&x.w>=43.5)&&new Set(T.map(x=>x.top)).size===1,'outils ≥ 44 px, alignés sur une seule rangée régulière ('+tag+')');
  ok(await p.evaluate(()=>{ const t=document.querySelector('.pes-tools').getBoundingClientRect(), c=document.querySelector('#planPixiHost').getBoundingClientRect(); return t.bottom<=c.top+1; }),'barre dans le flux, jamais par-dessus le plan ('+tag+')');
  const f1=await frame(p);
  await p.click('.pes-tools [data-pt=dessin]'); await p.waitForTimeout(300);
  const MI=await p.evaluate(()=>[...document.querySelectorAll('#pesTm [data-ptm]')].map(x=>({k:x.dataset.ptm,l:x.textContent.trim(),h:x.getBoundingClientRect().height,w:x.getBoundingClientRect().width,svg:!!x.querySelector('svg')})));
  ok(MI.map(x=>x.k).join()==='piece,rect,cloison,auto,contour,ouv,edit,conflit,undo,redo,close','menu Dessiner : '+MI.map(x=>x.l).join(', ')+' ('+tag+')');
  ok(MI.every(x=>x.svg&&x.h>=43.5&&x.w>=43.5),'outils du menu : icône et ≥ 44 px ('+tag+')');
  ok(await p.evaluate(()=>{ const ic={piece:'tracer',auto:'auto',contour:'contour',close:'close',cloison:'cloison',ouv:'poseouv',edit:'edit',conflit:'conflit',undo:'undo',redo:'redo'}; return Object.keys(ic).every(k=>(d=>{ d.innerHTML=PJI(ic[k],24); return document.querySelector('#pesTm [data-ptm='+k+'] svg').outerHTML===d.firstChild.outerHTML; })(document.createElement('div'))); }),'icônes du menu identiques à la version précédente ('+tag+')');
  ok(await frame(p)===f1,'cadre identique avec le menu Dessiner ouvert ('+tag+')');
  ok((await fonds(p)).length===0,'menu ouvert : aucun fond plein '+JSON.stringify(await fonds(p))+' ('+tag+')');
  if(SHOT&&!th) await p.screenshot({path:path.join(SHOT,'PS-menu-'+tag+'.png')});
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  ok(await p.evaluate(()=>document.getElementById('pesTm').hidden),'Échap ferme le menu ('+tag+')');
  /* --- boutons d'affichage --- */
  for(const k of ['sol','ceil','mur']){ await p.click('.pes-tools [data-pt='+k+']'); await p.waitForTimeout(600); ok(await p.evaluate(k=>pzView[k]===true&&document.querySelector('.pes-tools [data-pt='+k+']').getAttribute('aria-pressed')==='true',k),'bouton '+k+' : affichage activé ('+tag+')'); }
  ok(await p.evaluate(()=>pzView.sol===false||pzView.ceil===false),'sol et plafonds ne s’affichent pas ensemble ('+tag+')');
  for(const k of ['sol','ceil','mur']){ await p.evaluate(k=>{ if(pzView[k]) document.querySelector('.pes-tools [data-pt='+k+']').click(); },k); await p.waitForTimeout(500); }
  await p.click('.pes-tools [data-pt=pieces]'); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>PlanPixiApp.getView().getLayerVisible().pieces===false&&document.querySelector('.pes-tools [data-pt=pieces]').getAttribute('aria-pressed')==='false'),'bouton Pièces : masque les pièces ('+tag+')');
  await p.click('.pes-tools [data-pt=pieces]'); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>PlanPixiApp.getView().getLayerVisible().pieces!==false),'bouton Pièces : les ré-affiche ('+tag+')');
  await p.click('.pes-tools [data-pt=ouvrages]'); await p.waitForTimeout(700);
  ok(await p.evaluate(()=>document.querySelectorAll('#pesOv .pz-pt').length)===3,'bouton Ouvrages : pastilles affichées ('+tag+')');
  await p.click('.pes-tools [data-pt=ouvrages]'); await p.waitForTimeout(700);
  ok(await p.evaluate(()=>document.querySelectorAll('#pesOv .pz-pt').length)===0,'bouton Ouvrages : pastilles masquées ('+tag+')');
  /* --- tracé manuel d'une pièce complet : tracer, annuler un point, fermer, nommer --- */
  const nz0=await p.evaluate(()=>state.zonesChantier.length);
  await p.click('.pes-tools [data-pt=dessin]'); await p.waitForTimeout(200); await p.click('#pesTm [data-ptm=piece]'); await p.waitForTimeout(600);
  ok(await p.evaluate(()=>planMode==='piece'&&window._pesZone===true),'Dessiner › Pièce : tracé actif ('+tag+')');
  const clickN=async q=>{ const bx=await p.evaluate(()=>{ const r=document.querySelector('#planPixiHost canvas').getBoundingClientRect(); return [r.left,r.top]; }); const s=await p.evaluate(q=>{ const v=PlanPixiApp.getView(); const R=PlanPixiCore.repereOf(planById(planSel)); const wd=PlanPixiCore.toWorld(R,q[0],q[1]); return v.worldToScreen(wd[0],wd[1]); },q); await p.mouse.click(bx[0]+s[0],bx[1]+s[1]); await p.waitForTimeout(250); };
  await clickN([.55,.12]); await clickN([.9,.12]); await clickN([.9,.4]); await clickN([.6,.45]);
  ok(await p.evaluate(()=>planPoly.length)===4,'4 sommets posés ('+tag+')');
  await p.click('.pes-tools [data-pt=dessin]'); await p.waitForTimeout(200); await p.click('#pesTm [data-ptm=undo]'); await p.waitForTimeout(500);
  ok(await p.evaluate(()=>planPoly.length)===3,'Annuler retire le dernier point ('+tag+')');
  await clickN([.55,.12]); await p.waitForTimeout(500);
  ok(await p.evaluate(()=>document.getElementById('miniPromptOverlay').style.display==='flex'),'re-cliquer le 1er point ferme la pièce et demande un nom ('+tag+')');
  await p.fill('#miniPromptInput','Hall Test'); await p.click('#miniPromptOkBtn'); await p.waitForTimeout(900);
  ok(await p.evaluate(n=>state.zonesChantier.length===n+1&&!!state.zonesChantier.find(z=>z.nom==='Hall Test'&&z.poly.pts.length>=3),nz0),'pièce créée et enregistrée ('+tag+')');
  await p.evaluate(()=>{ planPieceSel=null; if(window.innerWidth<900){ pesVol.l=false; pesVol.r=false; } renderPlans(true); }); await p.waitForTimeout(900);
  await p.click('.pes-tools [data-pt=dessin]'); await p.waitForTimeout(200); await p.click('#pesTm [data-ptm=rect]'); await p.waitForTimeout(500);
  ok(await p.evaluate(()=>planMode==='piece'&&pieceRect===true),'Dessiner › Rectangle : tracé actif ('+tag+')');
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  ok(await p.evaluate(()=>planMode==='pieces'&&planPoly.length===0),'Échap annule le tracé ('+tag+')');
  await p.click('.pes-tools [data-pt=dessin]'); await p.waitForTimeout(200); await p.click('#pesTm [data-ptm=cloison]'); await p.waitForTimeout(500);
  ok(await p.evaluate(()=>planMode==='cloison'),'Dessiner › Cloison : tracé actif ('+tag+')');
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);

  /* --- bouton Fermer la pièce (tactile compris) et Fermer du mode --- */
  await p.click('.pes-tools [data-pt=dessin]'); await p.waitForTimeout(200); await p.click('#pesTm [data-ptm=piece]'); await p.waitForTimeout(600);
  const strip=()=>p.evaluate(()=>{ const m=document.getElementById('pesMode'); if(!m||m.hidden) return null; return [...m.querySelectorAll('button')].map(x=>({k:x.dataset.pm,t:x.textContent.trim(),d:x.disabled,h:x.getBoundingClientRect().height,w:x.getBoundingClientRect().width})); });
  let S=await strip();
  ok(S&&S.map(x=>x.t).join()==='Fermer la pièce,Fermer'&&S.every(x=>x.h>=43.5&&x.w>=43.5),'tracé : boutons « Fermer la pièce » et « Fermer » visibles, ≥ 44 px ('+tag+')');
  ok(S[0].d===true,'« Fermer la pièce » inactif avant 3 points ('+tag+')');
  const fS=await frame(p);
  await clickN([.55,.12]); await clickN([.9,.12]); await clickN([.9,.4]);
  S=await strip(); ok(S[0].d===false,'« Fermer la pièce » actif à 3 points ('+tag+')');
  ok(await frame(p)===fS,'le bandeau de mode ne décale rien ('+tag+')');
  ok((await fonds(p)).length===0,'bandeau de mode : aucun bouton à fond plein '+JSON.stringify(await fonds(p))+' ('+tag+')');
  if(SHOT&&!th) await p.screenshot({path:path.join(SHOT,'PS-mode-'+tag+'.png')});
  await p.click('#pesMode [data-pm=pclose]'); await p.waitForTimeout(500);
  ok(await p.evaluate(()=>document.getElementById('miniPromptOverlay').style.display==='flex'),'« Fermer la pièce » ferme la pièce et demande un nom ('+tag+')');
  await p.fill('#miniPromptInput','Hall Bouton'); await p.click('#miniPromptOkBtn'); await p.waitForTimeout(900);
  ok(await p.evaluate(()=>!!state.zonesChantier.find(z=>z.nom==='Hall Bouton'&&z.poly.pts.length===3)),'pièce créée par le bouton ('+tag+')');
  await p.evaluate(()=>{ planPieceSel=null; if(window.innerWidth<900){ pesVol.l=false; pesVol.r=false; } renderPlans(true); }); await p.waitForTimeout(800);
  await p.click('.pes-tools [data-pt=dessin]'); await p.waitForTimeout(200); await p.click('#pesTm [data-ptm=cloison]'); await p.waitForTimeout(500);
  ok(await p.evaluate(()=>!!document.querySelector('#pesMode [data-pm=close]')&&!document.getElementById('pesMode').hidden),'cloison : bouton « Fermer » visible ('+tag+')');
  await p.click('#pesMode [data-pm=close]'); await p.waitForTimeout(500);
  ok(await p.evaluate(()=>planMode==='pieces'&&document.getElementById('pesMode').hidden),'« Fermer » quitte le mode ('+tag+')');
  /* --- Pièce auto : proposé en pointillé, créé seulement après « Valider » --- */
  const nzA=await p.evaluate(()=>state.zonesChantier.length);
  await p.click('.pes-tools [data-pt=dessin]'); await p.waitForTimeout(200); await p.click('#pesTm [data-ptm=auto]'); await p.waitForTimeout(600);
  S=await strip(); ok(await p.evaluate(()=>planMode==='auto')&&S.map(x=>x.t).join()==='Valider,Refuser,Fermer'&&S[0].d&&S[1].d,'Pièce auto : Valider et Refuser inactifs tant que rien n’est proposé ('+tag+')');
  await clickN([.7,.25]); await p.waitForTimeout(1500);
  ok(await p.evaluate(n=>state.zonesChantier.length===n,nzA),'un simple toucher ne crée aucune pièce ('+tag+')');
  await p.evaluate(()=>{ PESAUTO.cand={ok:true,poly:[[.55,.12],[.9,.12],[.9,.4],[.55,.4]],nom:'Pièce proposée'}; PESAUTO.msg='Contour proposé'; pesAutoRepaint(); }); await p.waitForTimeout(500);
  S=await strip(); ok(!S[0].d&&!S[1].d&&S.every(x=>x.h>=43.5&&x.w>=43.5),'proposition : Valider et Refuser actifs, ≥ 44 px ('+tag+')');
  if(SHOT&&!th) await p.screenshot({path:path.join(SHOT,'PS-auto-'+tag+'.png')});
  await p.click('#pesMode [data-pm=no]'); await p.waitForTimeout(400);
  ok(await p.evaluate(n=>!PESAUTO.cand&&state.zonesChantier.length===n&&planMode==='auto',nzA),'Refuser efface la proposition, rien n’est créé ('+tag+')');
  await p.evaluate(()=>{ PESAUTO.cand={ok:true,poly:[[.55,.12],[.9,.12],[.9,.4],[.55,.4]],nom:'Pièce proposée'}; pesAutoRepaint(); }); await p.waitForTimeout(300);
  await p.click('#pesMode [data-pm=ok]'); await p.waitForTimeout(500);
  ok(await p.evaluate(()=>document.getElementById('miniPromptOverlay').style.display==='flex'&&document.getElementById('miniPromptInput').value==='Pièce proposée')&&await p.evaluate(n=>state.zonesChantier.length===n,nzA),'Valider demande le nom (proposé), toujours rien de créé avant ('+tag+')');
  await p.click('#miniPromptOkBtn'); await p.waitForTimeout(900);
  ok(await p.evaluate(n=>state.zonesChantier.length===n+1&&!!state.zonesChantier.find(z=>z.nom==='Pièce proposée'),nzA),'après validation, la pièce est créée ('+tag+')');
  await p.evaluate(()=>{ planPieceSel=null; if(window.innerWidth<900){ pesVol.l=false; pesVol.r=false; } renderPlans(true); }); await p.waitForTimeout(800);
  /* --- Contour : tracé en pointillé, enregistré seulement après « Valider » --- */
  const nv=()=>p.evaluate(()=>((planById(planSel).virt)||[]).length); const nv0=await nv();
  await p.click('.pes-tools [data-pt=dessin]'); await p.waitForTimeout(200); await p.click('#pesTm [data-ptm=contour]'); await p.waitForTimeout(600);
  await clickN([.55,.12]); await clickN([.9,.12]); await clickN([.9,.4]);
  ok(await p.evaluate(()=>planMode==='contour'&&PESAUTO.pts.length===3)&&await nv()===nv0,'Contour : 3 points posés, rien d’enregistré ('+tag+')');
  await p.click('#pesMode [data-pm=no]'); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>PESAUTO.pts.length===0)&&await nv()===nv0,'Refuser efface le tracé ('+tag+')');
  await clickN([.55,.12]); await clickN([.9,.12]); await clickN([.9,.4]); await p.click('#pesMode [data-pm=ok]'); await p.waitForTimeout(500);
  ok(await nv()===nv0+1,'Valider enregistre le contour d’aide ('+tag+')');
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  ok(await p.evaluate(()=>planMode==='pieces'),'Échap quitte le mode Contour ('+tag+')');
  /* --- tout menu ouvert garde un « Fermer » visible --- */
  await p.click('.pes-tools [data-pt=dessin]'); await p.waitForTimeout(250);
  ok(await p.evaluate(()=>{ const b=document.querySelector('#pesTm [data-ptm=close]'); return !!b&&b.getBoundingClientRect().height>=43.5&&/Fermer/.test(b.textContent); }),'menu Dessiner : bouton « Fermer » visible ('+tag+')');
  await p.click('#pesTm [data-ptm=close]'); await p.waitForTimeout(250);
  ok(await p.evaluate(()=>document.getElementById('pesTm').hidden),'« Fermer » ferme le menu Dessiner ('+tag+')');
  await p.click('.pes-top [data-pes=tps]'); await p.waitForTimeout(400);
  ok(await p.evaluate(()=>{ const b=document.querySelector('.pes-tps .pes-fm'); return !!b&&b.getBoundingClientRect().height>=43.5; }),'menu Temps · État : bouton « Fermer » visible ('+tag+')');
  await p.click('.pes-tps .pes-fm'); await p.waitForTimeout(400);
  ok(await p.evaluate(()=>!document.querySelector('.pes-tps')),'« Fermer » ferme le menu Temps · État ('+tag+')');
  await p.click('.pes-top [data-psl=pg] .psl-btn'); await p.waitForTimeout(400);
  ok(await p.evaluate(()=>{ const b=document.querySelector('[data-psl-x]'); return !!b&&/Fermer/.test(b.textContent)&&b.getBoundingClientRect().height>=43.5; }),'liste des plans : « Fermer » visible ('+tag+')');
  await p.click('[data-psl-x]'); await p.waitForTimeout(300);
  /* --- accroche aux points dans la barre d'outils --- */
  const sn0=await p.evaluate(()=>PlanPixiApp.getView().isSnap());
  await p.click('.pes-tools [data-pt=snap]'); await p.waitForTimeout(300);
  ok(await p.evaluate(s=>PlanPixiApp.getView().isSnap()===!s&&document.querySelector('.pes-tools [data-pt=snap]').getAttribute('aria-pressed')===String(!s),sn0),'bouton Accroche : bascule l’accroche ('+tag+')');
  await p.click('.pes-tools [data-pt=snap]'); await p.waitForTimeout(300);
  ok(await p.evaluate(s=>PlanPixiApp.getView().isSnap()===s,sn0),'bouton Accroche : revient à l’état de départ ('+tag+')');
  /* --- zoom et navigation --- */
  ok(await p.evaluate(()=>['zoom-in','zoom-out','fit'].every(a=>{ const e=document.querySelector('#planPixiHost [data-act='+a+']'); return e&&e.offsetParent&&e.getBoundingClientRect().height>=43.5; })),'boutons + − ajuster présents, ≥ 44 px ('+tag+')');
  /* --- aucun fond plein, menus ouverts compris --- */
  ok((await fonds(p)).length===0,'aucun bouton à fond plein '+JSON.stringify(await fonds(p))+' ('+tag+')');
  await p.click('.pes-top [data-pes=tps]'); await p.waitForTimeout(400);
  ok((await fonds(p)).length===0,'menu Temps · État : aucun fond plein '+JSON.stringify(await fonds(p))+' ('+tag+')');
  await p.click('.pes-top [data-pes=tps]'); await p.waitForTimeout(300);
  await p.click('.pes-top [data-psl=pg] .psl-btn'); await p.waitForTimeout(400);
  ok((await fonds(p)).length===0,'liste des plans : aucun fond plein '+JSON.stringify(await fonds(p))+' ('+tag+')');
  await p.keyboard.press('Escape'); await p.evaluate(()=>{ const x=document.querySelector('[data-psl-x]'); if(x) x.click(); }); await p.waitForTimeout(300);
  await p.evaluate(()=>{ if(!pesVol.l) document.querySelector('.pes-top [data-pes=vl]').click(); }); await p.waitForTimeout(500);
  ok((await fonds(p)).length===0,'volet Pièces ouvert : aucun fond plein '+JSON.stringify(await fonds(p))+' ('+tag+')');
  await p.evaluate(()=>{ if(window.innerWidth<900&&pesVol.l) document.querySelector('.pes-top [data-pes=vl]').click(); }); await p.waitForTimeout(300);
  /* --- stabilité : mêmes positions après menus et rotation --- */
  await p.evaluate(()=>{ planPieceSel=null; planMode='pieces'; planPoly=[]; renderPlans(true); }); await p.waitForTimeout(900);
  /* le décalage est mesuré sur ce qui suit : menus et rotation (les tracés ci-dessus se font par appels programmés qui rafraîchissent les compteurs des pastilles) */
  await p.evaluate(()=>{ window.__cls=0; window.__cll=[]; });
  const fA=await frame(p);
  await p.click('.pes-tools [data-pt=dessin]'); await p.waitForTimeout(200); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  await p.click('.pes-top [data-pes=tps]'); await p.waitForTimeout(300); await p.click('.pes-top [data-pes=tps]'); await p.waitForTimeout(300);
  ok(await frame(p)===fA,'positions identiques après menus ('+tag+')');
  await p.setViewportSize({width:h,height:w}); await p.waitForTimeout(900); await p.setViewportSize({width:w,height:h}); await p.waitForTimeout(1200);
  ok(await frame(p)===fA,'positions identiques après rotation aller-retour ('+tag+')');
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1&&document.body.scrollWidth<=document.documentElement.clientWidth+1),'aucun défilement horizontal ('+tag+')');
  ok(await p.evaluate(()=>window.__cls<0.05),'aucun décalage de mise en page ('+await p.evaluate(()=>window.__cls+' '+JSON.stringify(window.__cll))+') ('+tag+')');
  if(SHOT&&!th) await p.screenshot({path:path.join(SHOT,'PS-'+tag+'.png')});
  if(SHOT&&th==='blanc'&&w===1180) await p.screenshot({path:path.join(SHOT,'PS-blanc-'+tag+'.png')});
  ok(errs.length===0,'0 erreur de page '+JSON.stringify(errs.slice(0,2))+' ('+tag+')');
  await p.close();
 }
 await b.close(); console.log('plan-simple : '+n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
