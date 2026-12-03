/* Test de bout en bout : UN plan déposé par n'importe quel chemin (dépôt, « + Document », « Créer… lier », dépôt persistant, mise à jour, PDF de structure réel, scan) est lu par PlanDepot.traiter,
   redessiné en vectoriel dans le moteur WebGL (canvas non vide, traits > 0), propose pièces et ouvrages « à valider » ; rien n'est créé avant la confirmation ; la validation crée pièces (poly.vec) et ouvrages (task.vec).
   Lancer : node tests/plan-traiter.e2e.js [dossier-captures]    (PDF réel facultatif : variable REEL_PDF) */
const http=require('http'),fs=require('fs'),path=require('path'),cp=require('child_process'),os=require('os');
const {chromium}=require('playwright'); const G=require('./planvec-gen.js');
const root=path.join(__dirname,'..'), tmp=fs.mkdtempSync(path.join(os.tmpdir(),'pt-')); const SHOT=process.argv[2]||process.env.SHOT_DIR||'';
const REEL=process.env.REEL_PDF||'/tmp/claude-0/-home-user/ed90c2ff-9e48-574e-ae4a-b9bb201904e9/scratchpad/jeu-reel/snowdon.pdf';
let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const g=G.creerPdf(G.SCENES.six,{echelle:50}); const vec=path.join(tmp,'vec.pdf'); fs.writeFileSync(vec,g.bytes);
 const scan=path.join(tmp,'scan.pdf'); cp.execFileSync('python3',[path.join(__dirname,'planvec-scan.py'),vec,scan,'200','1.0','1']);
 const files={'/_vec.pdf':vec,'/_scan.pdf':scan}; if(fs.existsSync(REEL)) files['/_reel.pdf']=REEL;
 const mime={'.js':'text/javascript','.html':'text/html','.gz':'application/gzip','.wasm':'application/wasm','.css':'text/css'};
 const srv=http.createServer((req,res)=>{ const u=decodeURIComponent(req.url.split('?')[0]); if(files[u]) return res.end(fs.readFileSync(files[u])); const f=path.join(root,u==='/'?'index.html':u); if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){ res.statusCode=404; return res.end(); } res.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream'); res.end(fs.readFileSync(f)); }).listen(0); const port=srv.address().port;
 const b=await chromium.launch({args:['--no-sandbox']});
 let IA=0; async function page(w,h,th){ const p=await b.newPage({viewport:{width:w||1600,height:h||900}}); p.errs=[]; p.on('pageerror',e=>p.errs.push(e.message)); await p.route(/fiche-ia|plan_lecture/,r=>{ IA++; r.abort(); }); await p.addInitScript(()=>{ try{ localStorage.setItem('planRender','pdf'); }catch(e){} }); await p.goto('http://localhost:'+port+'/index.html'); await p.waitForTimeout(1300); await p.keyboard.press('Shift'); if(th) await p.evaluate(t=>document.documentElement.setAttribute('data-theme',t),th); await p.evaluate(()=>{ if(!state.niveaux.includes('R+0')) state.niveaux.push('R+0'); window.__ancien=0; if(window.PlanAnalyse){ const o=PlanAnalyse.analyser; PlanAnalyse.analyser=function(){ window.__ancien++; return o.apply(this,arguments); }; } const o2=window.plpDetecterApp; window.plpDetecterApp=function(){ window.__ancien++; return o2&&o2.apply(this,arguments); }; }); return p; }
 const fermerModales=p=>p.evaluate(()=>{ [...document.querySelectorAll('button')].filter(x=>/^(Plus tard|Fermer)$/.test(x.innerText.trim())&&x.offsetParent&&x.closest('.dbBox,#depDlg,.dbOv')).forEach(x=>x.click()); });
 /* canvas non vide : capture de la zone du plan, comptage des pixels différents du fond */
 async function nonVide(p){ const box=await p.evaluate(()=>{ const c=document.querySelector('#planPixiHost canvas'); if(!c) return null; c.scrollIntoView({block:'center'}); const r=c.getBoundingClientRect(); return {x:r.left,y:r.top,width:r.width,height:r.height}; }); if(!box) return -1; const buf=await p.screenshot({clip:box}); return p.evaluate(async b64=>{ const im=new Image(); im.src='data:image/png;base64,'+b64; await im.decode(); const c=document.createElement('canvas'); c.width=im.width; c.height=im.height; const g=c.getContext('2d'); g.drawImage(im,0,0); const d=g.getImageData(0,0,c.width,c.height).data; const bg=[d[0],d[1],d[2]]; let k=0; for(let i=0;i<d.length;i+=4*7){ if(Math.abs(d[i]-bg[0])+Math.abs(d[i+1]-bg[1])+Math.abs(d[i+2]-bg[2])>40) k++; } return k; },buf.toString('base64')); }
 const attendre=(p,t)=>p.waitForFunction(()=>window.PlanDepot&&PlanDepot.etat(planSel)&&PlanDepot.etat(planSel).etat!=='cours',null,{timeout:t||90000});
 async function etatPlan(p){ return p.evaluate(()=>{ const pl=planById(planSel), pr=pl&&pl.vec&&pl.vec.propositions; return {id:pl&&pl.id, etat:PlanDepot.etat(pl.id), vec:!!pl.vec, nseg:pl.vec&&pl.vec.nSegments, recale:pl.vec&&pl.vec.recale, origine:pl.vec&&pl.vec.origine, props:pr?pr.pieces.length:0, propO:pr?pr.ouvrages.length:0, types:pr?[...new Set(pr.ouvrages.map(o=>o.type))].sort():[], zones:state.zonesChantier.filter(z=>z.poly&&z.poly.planId===pl.id).length, tasksVec:state.tasks.filter(t=>t.vec&&t.vec.planId===pl.id).length, mode:planRender, host:!!document.getElementById('planPixiHost'), stats:window.PlanPixiApp&&PlanPixiApp.getView()?PlanPixiApp.getView().stats():null, pdf:!!pl.pdfSrc}; }); }
 async function verifier(p,tag,opts){
  opts=opts||{}; await attendre(p,opts.t); await p.waitForTimeout(1500); await fermerModales(p); await p.waitForTimeout(400);
  const s=await etatPlan(p);
  ok(s.etat&&s.etat.etat==='ok','['+tag+'] lecture terminée : '+JSON.stringify(s.etat&&s.etat.msg));
  ok(s.vec&&(s.nseg>0||opts.rasterOk),'['+tag+'] plan.vec écrit, traits > 0 ('+s.nseg+')'); ok(s.mode==='vec'&&s.host,'['+tag+'] mode Vectoriel par défaut, moteur WebGL affiché');
  ok(s.stats&&s.stats.segments>0,'['+tag+'] traits dans le moteur ('+(s.stats&&s.stats.segments)+')'); ok(await nonVide(p)>200,'['+tag+'] canvas non vide ('+await nonVide(p)+')');
  ok(s.pdf,'['+tag+'] le PDF d\'origine est conservé avec le plan');
  ok(await p.evaluate(()=>window.__ancien===0&&plLec.pont.D().pieces.length===0&&plLec.pont.D().pastilles.length===0)&&IA===0,'['+tag+'] aucune lecture IA ni ancienne détection : les pièces viennent des contours du plan (IA='+IA+')');
  if(!opts.sansPieces){ ok(s.props>0,'['+tag+'] pièces proposées ('+s.props+')'); ok(s.zones===0&&s.tasksVec===0,'['+tag+'] rien n\'est créé avant la confirmation'); }
  return s;
 }
 async function deposer(p,url,nom){ await p.evaluate(async([url,nom])=>{ const buf=await (await fetch(url)).arrayBuffer(); await planFromPdf(new File([buf],nom,{type:'application/pdf'}),1); },[url,nom]); await p.waitForTimeout(700); await p.evaluate(()=>{ const sel=document.getElementById('pl-niv'); if(sel) sel.value='R+0'; savePlan(); }); }
 /* ===== chemin 1 : dépôt de plan (PDF vectoriel) ===== */
 let p=await page(); await deposer(p,'/_vec.pdf','Plan RDC vec.pdf');
 let s=await verifier(p,'dépôt'); ok(s.types.includes('porte')&&s.types.includes('fenetre')&&s.types.includes('mur'),'[dépôt] ouvrages reconnus : '+s.types.join(','));
 /* arbre de synthèse, lien arbre <-> plan */
 await p.evaluate(()=>{ showPage('plans'); renderPlans(true); }); await p.waitForTimeout(1200);
 console.log('TREE',await p.evaluate(()=>{ const t=document.querySelector('.ppx-tree'); return t?t.innerText.replace(/\s+/g,' ').slice(0,300):'none'; }));
 ok(await p.evaluate(()=>!!document.querySelector('.ppx-tree')&&/Valider le niveau/.test(document.querySelector('.ppx-tree').innerText)&&/Valider toutes les pièces/.test(document.querySelector('.ppx-tree').innerText)&&/Valider tout/.test(document.querySelector('.ppx-tree').innerText)),'[dépôt] arbre de synthèse avec Valider le niveau / toutes les pièces / tout');
 await p.evaluate(()=>{ document.querySelectorAll('.ppx-tree details').forEach(d=>d.open=true); }); await p.waitForTimeout(300);
 const lie=await p.evaluate(()=>{ const row=document.querySelector('.ppx-tr[data-prop="P1"] .ppx-lnk'); row.click(); const v=PlanPixiApp.getView(); return v.getSelection().join(); }); ok(lie==='pp:P1','[dépôt] clic dans l\'arbre : la pièce est sélectionnée sur le plan ('+lie+')');
 const lie2=await p.evaluate(()=>{ const v=PlanPixiApp.getView(), e=v.entities().find(x=>x.id==='po:O1'); const c=[(e.pts[0][0]+e.pts[e.pts.length-1][0])/2,(e.pts[0][1]+e.pts[e.pts.length-1][1])/2]; v.focus(['po:O1']); const s=v.worldToScreen(c[0],c[1]), r=v.canvas.getBoundingClientRect(); return [s[0]+r.left,s[1]+r.top]; }); await p.waitForTimeout(300);
 await p.mouse.click(lie2[0],lie2[1]); await p.waitForTimeout(400); ok(await p.evaluate(()=>!!document.querySelector('.ppx-tr.sel')&&/^po:/.test(PlanPixiApp.getView().getSelection()[0]||'')),'[dépôt] clic sur un ouvrage du plan : sa ligne est surlignée dans l\'arbre');
 if(SHOT) await p.screenshot({path:path.join(SHOT,'TRA-bureau-propositions.png')});
 /* écarter une ligne, puis confirmer */
 await p.evaluate(()=>planVecBascule(planSel,'O1')); await p.waitForTimeout(500); ok(await p.evaluate(()=>planById(planSel).vec.propositions.ouvrages.find(o=>o.id==='O1').statut==='ecarte'),'[dépôt] une case décochée écarte la proposition');
 await p.evaluate(()=>planVecValider('tout')); await p.waitForTimeout(1500);
 s=await etatPlan(p); const v=await p.evaluate(()=>{ const pl=planById(planSel), Z=state.zonesChantier.filter(z=>z.poly&&z.poly.planId===pl.id), T=state.tasks.filter(t=>t.vec&&t.vec.planId===pl.id); return {nz:Z.length, vecpts:Z.every(z=>z.poly.vec&&z.poly.vec.unit==='m'&&z.poly.vec.pts.length>=3), valid:Z.every(z=>z.validation.statut==='valide'), nt:T.length, tvec:T.every(t=>t.vec&&t.vec.unit==='m'&&(t.vec.a||t.vec.centre)), fam:T.every(t=>!!t.zoneFamilleId&&state.zoneFamilles.some(f=>f.id===t.zoneFamilleId&&/^ft-base-(ouvertures|murs|structure)$/.test(f.familleTypeId))), zones:T.filter(t=>t.zoneChantierId).length, supports:[...new Set(T.map(t=>t.support))].sort().join(), ecarte:!T.some(t=>t.validation.propId==='O1'), restantes:planById(planSel).vec.propositions.ouvrages.filter(o=>o.statut==='a_valider').length}; });
 ok(v.nz>=6&&v.vecpts&&v.valid,'[dépôt] confirmation : pièces créées avec poly.vec ('+v.nz+')'); ok(v.nt>=8&&v.tvec,'[dépôt] confirmation : ouvrages créés avec task.vec en mètres ('+v.nt+')'); ok(v.fam,'[dépôt] ouvrages rattachés à une famille de base (ouverture, mur, structure)'); ok(v.zones>=v.nt*0.6,'[dépôt] ouvrages rattachés à leur pièce ('+v.zones+'/'+v.nt+')'); ok(v.ecarte&&v.restantes===0,'[dépôt] la proposition écartée n\'est pas créée');
 ok(await p.evaluate(()=>state.tasks.filter(t=>t.vec&&t.pos&&t.pos.planId).length>0),'[dépôt] ouvrages repérés sur le plan (pastille)');
 await p.evaluate(()=>{ showPage('plans'); renderPlans(true); }); await p.waitForTimeout(1000); ok(await nonVide(p)>200,'[dépôt] après confirmation le plan reste dessiné en vectoriel');
 /* panneau « Lire le plan » allégé */
 await p.evaluate(()=>{ plpOpen({planId:planSel}); }); await p.waitForTimeout(800);
 { const h5=await p.evaluate(()=>[...document.querySelectorAll('.plpRoot .plpSec h5')].map(x=>x.childNodes[0].textContent.trim())); console.log('PANNEAU',JSON.stringify(h5));
   ok(['Plan à l’échelle','Repère du projet','Échelle des plans','Légende du plan','Plans des autres corps d’état','Pastilles des éléments'].every(x=>!h5.includes(x)),'panneau : les six blocs retirés sont absents'); ok(h5[0]==='Pièces lues','panneau : « Pièces lues » est le premier bloc'); ok(h5.includes('Création rapide des ouvrages'),'panneau : « Création rapide des ouvrages » est présent'); ok(h5[h5.length-1]==='Créer en bibliothèque','panneau : « Créer en bibliothèque » est le dernier, discret'); ok(h5.join()==='Pièces lues,Création rapide des ouvrages,Créer en bibliothèque','panneau : seulement ces blocs, dans cet ordre ('+h5.join(' | ')+')');
   ok(await p.evaluate(()=>!/agent IA/i.test(document.querySelector('.plpRoot').innerText)),'panneau : aucune mention de la lecture par l’agent IA'); ok(await p.evaluate(()=>!document.querySelector('.plpEntry')&&!document.querySelector('[data-act="traitplan"]')),'les lanceurs « Lire avec l’agent IA » et « Traiter un plan » sont retirés');
   ok(await p.evaluate(()=>{ const L=[...document.querySelectorAll('.plpRoot .plpSec')]; return L.every(x=>x.querySelector('.plpSecB').hidden); }),'panneau : tout est replié par défaut '); ok(await p.evaluate(()=>{ const a=document.querySelector('[data-plp-all="1"]'), c=document.querySelector('[data-plp-all="0"]'); return !!a&&!!c&&a.getBoundingClientRect().height>=43; }),'panneau : Tout déplier / Tout replier (44 px)');
   await p.evaluate(()=>document.querySelector('[data-plp-all="1"]').click()); await p.waitForTimeout(300); ok(await p.evaluate(()=>[...document.querySelectorAll('.plpRoot .plpSecB')].every(b=>!b.hidden)),'panneau : Tout déplier ouvre toutes les sections'); ok(await p.evaluate(()=>/Chambre|Salle|Séjour|Cuisine|Bureau|Couloir/.test(document.querySelector('.plpRoot').innerText)),'panneau : les pièces lues (contours du plan) y sont listées');
   await p.evaluate(()=>document.querySelector('[data-plp-all="0"]').click()); await p.evaluate(()=>closeModal()); }
 ok(p.errs.length===0,'[dépôt] aucune erreur page '+p.errs.slice(0,2)); await p.close();
 /* ===== chemin 2 : + Document (planFileChosen puis boîtes de dialogue) ===== */
 p=await page(); await p.evaluate(async()=>{ const buf=await (await fetch('/_vec.pdf')).arrayBuffer(); planFileChosen({files:[new File([buf],'Plan R+0 document.pdf',{type:'application/pdf'})],value:''}); }); await p.waitForTimeout(800);
 await p.evaluate(()=>{ miniPromptSubmit(); }); await p.waitForSelector('#pl-niv',{timeout:20000});
 await p.evaluate(()=>{ const sel=document.getElementById('pl-niv'); if(sel) sel.value='R+0'; savePlan(); }); s=await verifier(p,'+ Document'); await p.close();
 /* ===== chemin 3 : Créer des pièces, des ouvrages et lier à un devis (docTrait.creerLier) sur un plan non encore lu ===== */
 p=await page(); await deposer(p,'/_vec.pdf','Plan RDC creer-lier.pdf'); await attendre(p); await p.waitForTimeout(800); await fermerModales(p);
 await p.evaluate(()=>{ const pl=planById(planSel); delete pl.vec; try{ pdDepots&&0; }catch(e){} PlanDepot.etat(pl.id); window.__pid=pl.id; });
 await p.evaluate(()=>{ window.docTrait.creerLier(['plan:'+window.__pid]); }); await p.waitForTimeout(500); await fermerModales(p);
 s=await verifier(p,'créer-lier'); await p.close();
 /* ===== chemin 4 : dépôt persistant (reprise d'un dépôt en attente) ===== */
 p=await page(); await deposer(p,'/_vec.pdf','Plan RDC persistant.pdf'); await attendre(p); await p.waitForTimeout(800); await fermerModales(p);
 await p.evaluate(()=>{ const pl=planById(planSel); delete pl.vec; window.__pid=pl.id; pdDepots.attendre(pl.id); });
 await p.evaluate(()=>{ const r=pdDepots.pourPlan(window.__pid); pdDepots.reprendre(r.id); }); await p.waitForTimeout(500); s=await verifier(p,'dépôt persistant'); await p.close();
 /* ===== chemin 5 : mise à jour d'un plan ===== */
 p=await page(); await deposer(p,'/_vec.pdf','Plan RDC maj.pdf'); await attendre(p); await p.waitForTimeout(800); await fermerModales(p);
 const d0=await p.evaluate(()=>planById(planSel).vec.date);
 await p.evaluate(async()=>{ planUpdateTarget=planSel; const buf=await (await fetch('/_vec.pdf')).arrayBuffer(); await planFromPdf(new File([buf],'Plan RDC maj v2.pdf',{type:'application/pdf'}),1); }); await p.waitForTimeout(900);
 await p.evaluate(()=>planUpdateApply()); await p.waitForTimeout(500); await attendre(p); await p.waitForTimeout(1500);
 ok(await p.evaluate(d=>planById(planSel).vec.date!==d&&planById(planSel).version===2&&planById(planSel).vec.nSegments>0,d0),'[mise à jour] le plan est relu et redessiné (nouvelle version)'); ok(await p.evaluate(()=>PlanPixiApp.getView().stats().segments>0),'[mise à jour] traits affichés'); await p.close();
 /* ===== chemin 6 : scan fabriqué 200 dpi ===== */
 p=await page(); await deposer(p,'/_scan.pdf','Plan RDC scan.pdf'); s=await verifier(p,'scan',{t:150000,rasterOk:true}); ok(await p.evaluate(()=>planById(planSel).vec.murs.length>0),'[scan] murs et ouvertures redessinés en vectoriel'); ok(s.origine==='pdf-raster','[scan] lu par la voie image'); if(SHOT) await p.screenshot({path:path.join(SHOT,'TRA-bureau-scan.png')}); await p.close();
 /* ===== chemin 7 : PDF réel de structure (type Revit) ===== */
 if(files['/_reel.pdf']){ p=await page(1600,900); await deposer(p,'/_reel.pdf','Snowdon structure.pdf'); s=await verifier(p,'plan réel',{t:200000,sansPieces:true}); console.log('REEL',JSON.stringify({nseg:s.nseg,recale:s.recale,props:s.props,propO:s.propO,types:s.types}));
   ok(s.nseg>5000,'[plan réel] tracé vectoriel riche ('+s.nseg+' traits)'); ok(await p.evaluate(()=>PlanPixiApp.getView().stats().visTiles)>0,'[plan réel] tracé visible après la lecture');
   if(SHOT) await p.screenshot({path:path.join(SHOT,'TRA-bureau-reel.png')}); await p.close(); }
 /* ===== téléphone, thème sombre ===== */
 p=await page(390,780,'sombre'); await deposer(p,'/_vec.pdf','Plan RDC tel.pdf'); s=await verifier(p,'téléphone sombre'); await p.evaluate(()=>{ showPage('plans'); renderPlans(true); }); await p.waitForTimeout(1000);
 ok(await p.evaluate(()=>{ const r=document.querySelector('.ppx-tree').getBoundingClientRect(); return r.right<=window.innerWidth+1; }),'[téléphone] arbre sans défilement horizontal'); console.log('H',await p.evaluate(()=>[...document.querySelectorAll('.ppx-tact button')].map(x=>Math.round(x.getBoundingClientRect().height)+'x'+Math.round(x.getBoundingClientRect().width)))); ok(await p.evaluate(()=>[...document.querySelectorAll('.ppx-tact button')].every(x=>x.getBoundingClientRect().height>=43)),'[téléphone] boutons de validation de 44 px');
 if(SHOT) await p.screenshot({path:path.join(SHOT,'TRA-tel-sombre.png')}); await p.close();
 await b.close(); srv.close(); console.log('plan-traiter : '+n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})().catch(e=>{ console.log('ERR',e); process.exit(1); });
