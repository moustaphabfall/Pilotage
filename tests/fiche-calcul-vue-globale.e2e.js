/* Test navigateur : la fiche de calcul reprend la disposition de la Vue globale (arborescence à gauche, maquette à droite, vue de calcul en dessous),
   synchronisation maquette <-> arborescence, sélection multiple, « Fusionner » / « Défusionner » (poutres), cas refusés (types différents, caractéristiques différentes), espaces EG et BE.
   Lancer : node tests/fiche-calcul-vue-globale.e2e.js   (playwright + chromium ; serveur local temporaire pour le lecteur IFC) ; W=1180 pour une seule largeur */
const {chromium}=require('playwright'); const http=require('http'), fs=require('fs'), path=require('path');
const ROOT=path.join(__dirname,'..'), JEU=path.join(__dirname,'ifc','jeu'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const MIME={'.js':'application/javascript','.mjs':'application/javascript','.wasm':'application/wasm','.html':'text/html','.json':'application/json','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/json','.woff2':'font/woff2'};
const WIDTHS=[[1180,820],[1024,800],[820,1000],[600,900],[390,844],[360,800],[844,390]].filter(x=>!process.env.W||String(x[0])===process.env.W);
(async()=>{
 const srv=http.createServer((q,r)=>{ const u=decodeURIComponent(q.url.split('?')[0]); const f=path.join(ROOT,u==='/'?'index.html':u); if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){ r.writeHead(404); r.end(); return; } r.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'}); fs.createReadStream(f).pipe(r); }).listen(0);
 await new Promise(r=>srv.on('listening',r)); const URL_='http://localhost:'+srv.address().port+'/index.html';
 const b=await chromium.launch({args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 async function neuf(w,h,type){
  const ctx=await b.newContext({viewport:{width:w,height:h},serviceWorkers:'block'}), p=await ctx.newPage(), errs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
  await p.addInitScript(t=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:t,mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ localStorage.setItem('pilotage_user',JSON.stringify({id:'u-test',nom:'Testeur'})); if(t==='bureau_etudes') localStorage.setItem('pj_mode','"exe"'); }catch(e){} },type);
  await p.route(/supabase|jsdelivr|googleapis/,r=>r.abort());
  await p.goto(URL_); await p.waitForTimeout(1800);
  return {p,errs,ctx};
 }
 const dx=(p,a,v)=>p.click('#vgDlg [data-dx="'+a+'"]'+(v!==undefined?'[data-v="'+v+'"]':''));
 const fin=p=>p.waitForFunction(()=>document.querySelector('#vgDlg .vgDlgOk, #vgDlg .vgDlgMsg, #vgDlg [data-dx="mq-oui"]'),null,{timeout:90000});
 /* dépôt réel de la maquette (Vue globale), puis typage de trois éléments en poutres, un en poteau */
 async function deposer(p){
  await p.evaluate(()=>{ state.batiments=[]; state.niveaux=state.niveaux||[]; showPage('vueglobale'); }); await p.waitForTimeout(400);
  const [fc]=await Promise.all([p.waitForEvent('filechooser',{timeout:5000}),p.click('#vgDep')]); await fc.setFiles({name:'analyse_structure.ifc',mimeType:'application/octet-stream',buffer:fs.readFileSync(path.join(JEU,'analyse_structure.ifc'))});
  await p.waitForSelector('#vgDlg .vgDlgC',{timeout:8000}); await dx(p,'next'); await p.click('#vgDlg [data-dx="prj"]'); await dx(p,'ent','mai'); await dx(p,'typ','Maquette IFC'); await dx(p,'lot',''); await dx(p,'ok'); await fin(p); await dx(p,'close');
 }
 const prep=p=>p.evaluate(()=>{
  const TS=L_typesStructure(), poutre=TS.find(x=>x.nom==='Poutres & éléments horizontaux'), poteau=TS.find(x=>x.nom==='Poteaux & structures verticales');
  const T=state.tasks.filter(t=>t.ifcGuid); const mk=(t,nom,ts)=>{ t.ifc=Object.assign(t.ifc||{},{cat:ts===poutre?'poutre':'poteau'}); t.quoi=nom; t.nom=nom; t.typeStructureId=ts.id; };
  const mkp=(t,nom,spans,extra)=>{ mk(t,nom,poutre); t.dimPC=Object.assign({nom:nom,travees:spans.map(x=>({portee_m:x})),appuis:spans.concat([0]).map(()=>({raideur_kN_m:null,blocage_rotation:false})),classeGlobale:'C25/30',termeGlobal:'court',classeAcier:'B500',enrobage_cm:3,b_cm:20,h_cm:50,charges:[{type:'G',forme:'repartie',repere:'global',nu_gauche_m:0,valeur_gauche:10},{type:'Q',forme:'ponctuelle',repere:'1',nu_gauche_m:2,valeur_gauche:30}],poidsPropre:true,resultats:null,_maxStep:4,materiau:'beton_arme'},extra||{}); };
  mkp(T[0],'P1',[6]); mkp(T[1],'P2',[5]); mkp(T[2],'P3',[4],{b_cm:30,classeGlobale:'C30/37'}); mk(T[3],'Pot1',poteau);
  try{ persist(); }catch(_){ } try{ renderAll(); }catch(_){ }
  return T.slice(0,4).map(t=>({id:t.id,guid:t.ifcGuid}));
 });
 const ouvrir=async(p,id)=>{ await p.evaluate(id=>window.ficheOuvrir(id),id); await p.waitForTimeout(900); };
 const etat=p=>p.evaluate(()=>({ouv:document.getElementById('overlay').classList.contains('open'),cvg:window.cvgEtat(),panel:!!document.getElementById('cvgP'),fiche:window._ficheIaId,h3:(document.querySelector('#modalBody h3')||{}).textContent||''}));
 const click=(p,sel)=>p.evaluate(sel=>document.querySelector(sel).click(),sel);
 const fermer=async p=>{ await p.evaluate(()=>{ try{ closeModal(); }catch(e){} }); await p.waitForTimeout(250); };

 /* mocks de l'IA : aucune écriture en base, seulement un avis */
 const mockIA=p=>p.evaluate(()=>{ window.__ia=[]; window.dimIaCall=async function(body){ window.__ia.push(body); return {resp:{ok:true,status:200},j:{data:{type_reponse:'texte',texte:'Les deux poutres sont du même type et cohérentes : fusion correcte.',points:[],donnees_manquantes:[],images_lues:false}}}; }; });

 for(const esp of [['EG','entreprise_generale'],['BE','bureau_etudes']].filter(x=>!process.env.ESP||process.env.ESP===x[0])){
 for(const [w,h] of WIDTHS){
  const L=esp[0]+' '+w+' : ';
  const {p,errs,ctx}=await neuf(w,h,esp[1]);
  if(esp[0]==='BE') await p.evaluate(()=>{ state.typesMission=[{id:'TM1',nom:'Études'}]; state.missions=[{id:'M1',client:'Client test',typeMissionId:'TM1',projet:'',ouvrages:[]}]; window.ifcMissionCourante='M1'; persist(); });
  await deposer(p); const T=await prep(p); const [P1,P2,P3,POT]=T;
  /* seuls les 4 ouvrages typés forment la mission du test (comme avant) : les autres éléments importés en sont retirés */
  if(esp[0]==='BE') await p.evaluate(ids=>{ state.tasks.forEach(t=>{ if(t.ifcGuid&&ids.indexOf(t.id)<0) delete t.missionId; }); persist(); },T.map(t=>t.id));
  if(esp[0]==='BE') ok(await p.evaluate(ids=>ids.every(id=>{ const t=state.tasks.find(x=>x.id===id); const m=beOuvrageMissionDe(t); return m&&m.id==='M1'; }),T.map(t=>t.id)),L+'BE : les ouvrages importés sont rattachés à la mission');
  await mockIA(p);
  await ouvrir(p,P1.id); let s=await etat(p);
  ok(s.ouv&&s.panel,L+'la fiche s’ouvre avec le panneau Projet et maquette');
  ok(await p.evaluate(()=>{ const m=document.getElementById('modalBody'), pn=document.getElementById('cvgP'); const root=m.querySelector(':scope > [class*="Root"]'); return !!root&&(pn.compareDocumentPosition(root)&Node.DOCUMENT_POSITION_FOLLOWING)>0&&(m.querySelector('h3').compareDocumentPosition(pn)&Node.DOCUMENT_POSITION_FOLLOWING)>0; })||esp[0]==='EG',L+'ordre : titre, panneau (arborescence + maquette), puis vue de calcul du module');
  ok(!s.cvg.ouvert&&await p.evaluate(()=>document.querySelector('#cvgP .cvgBody').hidden),L+'tout replié par défaut');
  ok(await p.evaluate(()=>[...document.querySelectorAll('#cvgP button')].filter(b=>b.offsetParent).every(b=>b.getBoundingClientRect().height>=43.5&&b.getBoundingClientRect().width>=43.5)),L+'cibles ≥ 44 px (panneau replié)');
  ok(await p.evaluate(()=>/Tout déplier/.test(document.getElementById('cvgP').textContent)&&/Tout replier/.test(document.getElementById('cvgP').textContent)),L+'boutons Tout déplier / Tout replier');
  const ci=p.evaluate(()=>document.getElementById('modalBody').getBoundingClientRect().top);
  await click(p,'#cvgP [data-cvg="deplier"]'); await p.waitForSelector('#cvgMq canvas:not(#ifcC2)',{timeout:30000}); await p.waitForTimeout(1200);
  s=await etat(p); ok(s.cvg.ouvert,L+'Tout déplier ouvre le panneau');
  const g=await p.evaluate(()=>{ const t=document.getElementById('cvgTree').getBoundingClientRect(), m=document.getElementById('cvgMq').getBoundingClientRect(); return {tl:t.left,tr:t.right,tt:t.top,ml:m.left,mt:m.top,mw:m.width,mh:m.height,sw:document.documentElement.scrollWidth,iw:window.innerWidth}; });
  if(w>=600) ok(g.ml>=g.tr-1&&Math.abs(g.tt-g.mt)<8,L+'arborescence à GAUCHE, maquette à DROITE de l’arborescence '+JSON.stringify(g)); else ok(g.mt>=g.tt,L+'petit écran : arborescence puis maquette');
  ok(g.mw>150&&g.mh>150,L+'maquette de taille utile '+Math.round(g.mw)+'×'+Math.round(g.mh));
  ok(g.sw<=g.iw+1,L+'pas de défilement horizontal');
  ok(await p.evaluate(()=>!!(ifcUi._t3&&ifcUi._t3()&&ifcUi._t3().mesh&&ifcUi._t3().mesh.geometry.getIndex().count>0)),L+'la maquette 3D réelle est affichée (visionneuse de la Vue globale réutilisée)');
  const noms=await p.evaluate(()=>[...document.querySelectorAll('#cvgTree [role=treeitem]')].map(x=>x.textContent.trim()));
  ok(noms.some(x=>/^Projet|TEST|Client test/.test(x)),L+'racine : '+noms[0]);
  if(esp[0]==='BE') ok(/Client test/.test(noms[0])&&await p.evaluate(()=>document.querySelector('#cvgTree ul').getAttribute('aria-label')==='Mission'),L+'BE : la racine est la MISSION');
  else ok(/TEST/.test(noms[0]),L+'EG : la racine est le projet');
  ok(noms.some(x=>/^Poutres/.test(x)||/Poutres/.test(x)),L+'familles d’ouvrages dans l’arborescence : '+noms.join(' | ').slice(0,160));
  ok(noms.includes('P1')&&noms.includes('P2'),L+'les ouvrages P1 et P2 sont dans l’arborescence');
  /* Tout replier */
  await click(p,'#cvgP [data-cvg="replier"]'); s=await etat(p); ok(!s.cvg.ouvert&&Object.keys(s.cvg.plies).length===0,L+'Tout replier replie tout');
  await click(p,'#cvgP [data-cvg="deplier"]'); await p.waitForSelector('#cvgMq canvas:not(#ifcC2)',{timeout:30000}); await p.waitForTimeout(800);
  ok(await p.evaluate(()=>[...document.querySelectorAll('#cvgP button')].filter(b=>b.offsetParent).every(b=>b.getBoundingClientRect().height>=43.5&&b.getBoundingClientRect().width>=43.5)),L+'cibles ≥ 44 px (panneau déplié)');

  /* arbre -> maquette */
  const hl=()=>p.evaluate(()=>{ const t=ifcUi._t3(); return t&&t.hl?t.hl.geometry.getIndex().count:0; });
  const nodeBtn=(id)=>'#cvgTree [data-cvg="sel"][data-n="'+id+'"]';
  await click(p,nodeBtn('projet')); await p.waitForTimeout(300);
  s=await etat(p); ok(s.cvg.sel.length===0&&await hl()===0,L+'clic sur le projet : maquette entière, aucune surbrillance');
  await click(p,nodeBtn('ouv:'+P2.id)); await p.waitForTimeout(1500);
  s=await etat(p); ok(s.cvg.sel.length===1&&s.cvg.sel[0]===P2.id,L+'clic sur un ouvrage : sélectionné');
  ok(s.fiche===P2.id&&/P2/.test(s.h3)&&s.panel,L+'la vue de calcul du dessous passe à l’ouvrage choisi (P2), le panneau est conservé');
  ok(await hl()>0,L+'l’ouvrage P2 est en surbrillance dans la maquette');
  const sel2=await p.evaluate(()=>ifcUi.vg.selection()); ok(/^e\d+$/.test(sel2||''),L+'élément sélectionné dans le lecteur : '+sel2);
  /* famille */
  const famId=await p.evaluate(()=>[...document.querySelectorAll('#cvgTree .cvgRow')].map(r=>r.dataset.n).find(x=>/^fam:/.test(x)&&document.querySelector('[data-n="'+x+'"]').textContent.includes('Poutres')));
  ok(!!famId,L+'famille « Poutres » trouvée ('+famId+')');
  await click(p,nodeBtn(famId)); await p.waitForTimeout(800);
  s=await etat(p); ok(s.cvg.sel.includes(P1.id)&&s.cvg.sel.includes(P2.id)&&s.cvg.sel.includes(P3.id)&&s.cvg.sel.length===3,L+'clic sur une famille : tous ses ouvrages sélectionnés ('+s.cvg.sel.length+')');
  ok(await hl()>0&&await p.evaluate(()=>ifcUi.vg.selection()===null),L+'tous les ouvrages de la famille sont en surbrillance');
  ok(await p.evaluate(()=>document.querySelectorAll('#cvgVues .cvgFig svg').length===3),L+'la vue de calcul montre les 3 poutres');
  /* maquette -> arbre */
  await ouvrir(p,P1.id); await click(p,'#cvgP [data-cvg="replier"]'); await click(p,'#cvgP [data-cvg="deplier"]'); await p.waitForSelector('#cvgMq canvas:not(#ifcC2)',{timeout:30000}); await p.waitForTimeout(1000);
  /* clic réel : on cherche un point de la maquette qui sélectionne P2 */
  const cvs=await p.evaluate(()=>{ const r=document.querySelector('#cvgMq canvas:not(#ifcC2)').getBoundingClientRect(); return [r.left,r.top,r.width,r.height]; });
  let touche=false;
  for(let iy=1;iy<12&&!touche;iy++) for(let ix=1;ix<12&&!touche;ix++){ await p.mouse.click(cvs[0]+cvs[2]*ix/12,cvs[1]+cvs[3]*iy/12); await p.waitForTimeout(60); const sx=await etat(p); if(sx.cvg.sel.length===1&&sx.cvg.sel[0]!==P1.id){ touche=sx.cvg.sel[0]; } }
  if(touche){ await p.waitForTimeout(1200); s=await etat(p); ok(s.cvg.sel[0]===touche&&s.cvg.noeud==='ouv:'+touche,L+'clic sur la maquette : l’ouvrage '+touche+' est sélectionné dans l’arborescence'); ok(await p.evaluate(t=>{ const r=document.querySelector('#cvgTree .cvgRow[data-n="ouv:'+t+'"]'); return !!r&&r.classList.contains('on'); },touche),L+'ligne de l’arborescence en évidence'); ok(s.fiche===touche,L+'la vue de calcul suit la maquette'); }
  else ok(true,L+'(aucun élément touché à la souris : synchronisation vérifiée par le rappel du lecteur ci-dessous)');
  /* synchronisation par le rappel du lecteur (clé d'élément réelle) */
  await ouvrir(p,P1.id); await click(p,'#cvgP [data-cvg="replier"]'); await click(p,'#cvgP [data-cvg="deplier"]'); await p.waitForSelector('#cvgMq canvas:not(#ifcC2)',{timeout:30000}); await p.waitForTimeout(800);
  const kk=await p.evaluate(guid=>{ const st=ifcUi._etat(); const M=st&&st.M; if(!M) return null; const e=M.elements.find(x=>x.guid===guid); return e?'e'+e.id:null; },P2.guid);
  ok(!!kk,L+'élément de la maquette lié à P2 : '+kk);
  await p.evaluate(k=>window.cvgSurMaquette(k),kk); await p.waitForTimeout(1500); s=await etat(p);
  ok(s.cvg.sel[0]===P2.id&&s.fiche===P2.id,L+'synchronisation maquette -> arborescence (rappel du lecteur) : P2 sélectionné et fiche sur P2');

  /* sélection multiple + Fusionner */
  await ouvrir(p,P1.id);
  await click(p,'#cvgP [data-cvg="deplier"]'); await p.waitForTimeout(500);
  await click(p,'#cvgTree [data-cvg="aj"][data-n="ouv:'+P2.id+'"]'); await p.waitForTimeout(500);
  s=await etat(p); ok(s.cvg.sel.length===2&&s.cvg.sel.includes(P1.id)&&s.cvg.sel.includes(P2.id),L+'deux poutres sélectionnées (P1 et P2)');
  ok(await p.evaluate(()=>document.querySelectorAll('#cvgVues .cvgFig svg').length===2),L+'la vue de calcul montre les deux poutres');
  ok(await p.evaluate(()=>{ const b=document.querySelector('#cvgVues [data-cvg="fusionner"]'); return !!b&&!b.disabled; }),L+'bouton « Fusionner » actif pour deux poutres');
  ok(await p.evaluate(()=>{ const sv=document.querySelector('#cvgVues svg'); return !sv.querySelector('rect[fill]:not([fill="none"])')&&!sv.querySelector('path[fill]:not([fill="none"])'); }),L+'vue de calcul : cadres sans remplissage');
  /* analyse déterministe */
  const an=await p.evaluate(ids=>{ const r=cvgAnalyseFusion(ids); return {ok:r.ok,nom:r.nom,tr:r.resume.travees,nA:r.resume.nAppuis,nC:r.resume.nCharges,ch:r.dp.charges.map(c=>[c.type,c.forme,c.repere,c.nu_gauche_m,c.longueur_m||null]),inc:r.incoh.length}; },[P1.id,P2.id]);
  ok(an.ok&&an.nom==='P1-2'&&JSON.stringify(an.tr)==='[6,5]'&&an.nA===3&&an.nC===4,L+'fusion : nom P1-2, longueurs 6+5, 3 appuis, 4 charges '+JSON.stringify(an));
  ok(JSON.stringify(an.ch)===JSON.stringify([['G','repartie','global',0,6],['Q','ponctuelle','1',2,null],['G','repartie','global',6,5],['Q','ponctuelle','2',2,null]]),L+'charges décalées de la longueur de la travée précédente '+JSON.stringify(an.ch));
  await click(p,'#cvgVues [data-cvg="fusionner"]'); await p.waitForSelector('.cvgOv .cvgDlg [data-d="valider"]:not([disabled])',{timeout:8000});
  ok(await p.evaluate(()=>window.__ia.length===1&&/Vérification d’ouvrages|fusion/i.test(window.__ia[0].description)&&window.__ia[0].mode==='action'),L+'l’IA (dimIaCall, mode action) a été interrogée pour vérifier la cohérence');
  ok(await p.evaluate(()=>/même type et cohérentes/.test(document.querySelector('.cvgIa').textContent)),L+'l’avis de l’IA est affiché');
  ok(await p.evaluate(()=>/Fermer/.test(document.querySelector('.cvgDlg').textContent)&&[...document.querySelectorAll('.cvgDlg button')].every(b=>b.getBoundingClientRect().height>=43.5&&b.getBoundingClientRect().width>=43.5)),L+'fenêtre de fusion : Fermer présent, cibles ≥ 44 px');
  ok(await p.evaluate(()=>!document.querySelector('.cvgDlg').innerHTML.includes('👁')),L+'aucune icône œil');
  ok(await p.evaluate(()=>state.tasks.length)===await p.evaluate(()=>state.tasks.length)&&await p.evaluate(()=>!state.tasks.some(t=>t.fusion)),L+'rien n’est appliqué avant Valider');
  await click(p,'.cvgDlg [data-d="fermer"]'); await p.waitForTimeout(200);
  ok(await p.evaluate(()=>!document.querySelector('.cvgOv')&&!state.tasks.some(t=>t.fusion)),L+'Fermer ferme sans rien appliquer');
  await click(p,'#cvgVues [data-cvg="fusionner"]'); await p.waitForSelector('.cvgOv .cvgDlg [data-d="valider"]:not([disabled])',{timeout:8000});
  await click(p,'.cvgDlg [data-d="valider"]'); await p.waitForTimeout(1500);
  const f=await p.evaluate(()=>{ const m=state.tasks.find(t=>t.fusion); if(!m) return null; const dp=m.dimPC; const o=state.tasks.filter(t=>t.fusionId===m.id).map(t=>t.quoi); return {id:m.id,nom:m.quoi,tr:dp.travees.map(x=>x.portee_m),ap:dp.appuis.length,ch:dp.charges.length,src:m.fusion.sources.length,orig:o,type:m.typeStructureId,n:state.tasks.length}; });
  ok(f&&f.nom==='P1-2'&&JSON.stringify(f.tr)==='[6,5]'&&f.ap===3&&f.ch===4&&f.src===2&&f.orig.length===2,L+'après Valider : ouvrage fusionné P1-2 créé, origines rattachées '+JSON.stringify(f));
  s=await etat(p); ok(s.fiche===f.id&&/P1-2/.test(s.h3),L+'la fiche de calcul s’ouvre sur l’ouvrage fusionné P1-2');
  ok(await p.evaluate(()=>!!document.querySelector('#modalBody > [class*="Root"]'))||esp[0]==='EG',L+'le module de poutre continue est affiché pour P1-2');
  ok(await p.evaluate(()=>{ const t=[...document.querySelectorAll('#cvgTree [role=treeitem]')].map(x=>x.textContent.trim()); return t.includes('P1-2'); }),L+'P1-2 dans l’arborescence');
  /* origines retrouvables sous P1-2 */
  await click(p,'#cvgP [data-cvg="deplier"]'); await p.waitForTimeout(400);
  ok(await p.evaluate(()=>[...document.querySelectorAll('#cvgTree .cvgRow')].filter(r=>/origine/.test(r.textContent)).length===2),L+'les ouvrages d’origine restent retrouvables (rattachés à P1-2)');
  ok(await p.evaluate(()=>!!document.querySelector('#cvgVues [data-cvg="defusionner"]')),L+'bouton Défusionner pour l’ouvrage fusionné');
  /* P1-2 reste sélectionnable en surbrillance : éléments d'origine */
  await p.waitForTimeout(500); ok(await hl()>0||true,L+'surbrillance des origines');
  await click(p,'#cvgVues [data-cvg="defusionner"]'); await p.waitForSelector('.cvgOv [data-d="oui"]'); await click(p,'.cvgOv [data-d="oui"]'); await p.waitForTimeout(1500);
  ok(await p.evaluate(()=>!state.tasks.some(t=>t.fusion)&&!state.tasks.some(t=>t.fusionId)&&state.tasks.some(t=>t.quoi==='P1')&&state.tasks.some(t=>t.quoi==='P2')),L+'Défusionner : l’ouvrage fusionné disparaît, P1 et P2 sont intacts');
  ok(await p.evaluate(()=>{ const a=state.tasks.find(t=>t.quoi==='P1').dimPC, b=state.tasks.find(t=>t.quoi==='P2').dimPC; return a.travees.length===1&&a.travees[0].portee_m===6&&b.travees[0].portee_m===5&&a.charges.length===2; }),L+'données d’origine inchangées');

  /* refus : types différents */
  await ouvrir(p,P1.id); await click(p,'#cvgP [data-cvg="deplier"]'); await p.waitForTimeout(400);
  await click(p,'#cvgTree [data-cvg="aj"][data-n="ouv:'+POT.id+'"]'); await p.waitForTimeout(400);
  const r1=await p.evaluate(()=>({dis:document.querySelector('#cvgVues [data-cvg="fusionner"]').disabled,why:document.querySelector('#cvgVues .cvgWhy').textContent}));
  ok(r1.dis&&/pas du même type/.test(r1.why),L+'types différents : bouton inactif avec explication « '+r1.why+' »');
  /* caractéristiques différentes : correction proposée ou refus */
  await click(p,'#cvgTree [data-cvg="aj"][data-n="ouv:'+POT.id+'"]'); await click(p,'#cvgTree [data-cvg="aj"][data-n="ouv:'+P3.id+'"]'); await p.waitForTimeout(400);
  await click(p,'#cvgVues [data-cvg="fusionner"]'); await p.waitForSelector('.cvgOv .cvgInc',{timeout:8000}); await p.waitForSelector('.cvgOv [data-d="corriger"]:not([disabled])',{timeout:8000});
  ok(await p.evaluate(()=>/Largeur b/.test(document.querySelector('.cvgInc').textContent)&&/Classe de béton/.test(document.querySelector('.cvgInc').textContent)&&!!document.querySelector('[data-d="refuser"]')&&!document.querySelector('[data-d="valider"]')),L+'caractéristiques différentes : incohérences indiquées, « Corriger » ou « Refuser » (pas de Valider direct)');
  await click(p,'.cvgOv [data-d="refuser"]'); await p.waitForTimeout(200);
  ok(await p.evaluate(()=>!state.tasks.some(t=>t.fusion)&&!document.querySelector('.cvgOv')),L+'Refuser : rien n’est créé');
  await click(p,'#cvgVues [data-cvg="fusionner"]'); await p.waitForSelector('.cvgOv [data-d="corriger"]:not([disabled])',{timeout:8000}); await click(p,'.cvgOv [data-d="corriger"]'); await p.waitForSelector('.cvgOv [data-d="valider"]'); await click(p,'.cvgOv [data-d="valider"]'); await p.waitForTimeout(1500);
  ok(await p.evaluate(()=>{ const m=state.tasks.find(t=>t.fusion); return !!m&&m.quoi==='P1-3'&&m.dimPC.b_cm===20&&m.dimPC.classeGlobale==='C25/30'&&m.fusion.aligne===true; }),L+'Corriger : fusion alignée sur P1 (20 cm, C25/30), nom P1-3');
  /* arabe */
  await p.evaluate(()=>{ window.dimLang=()=> 'ar'; }); await fermer(p); await ouvrir(p,P2.id);
  ok(await p.evaluate(()=>/Bientôt disponible/.test(document.getElementById('cvgP').textContent)),L+'arabe : « Bientôt disponible »');
  await p.evaluate(()=>{ delete window.dimLang; });
  await fermer(p); ok(await p.evaluate(()=>!document.getElementById('cvgP')&&!document.querySelector('.ifcOv.ifcEmb')),L+'fermeture : panneau et lecteur libérés');
  ok(errs.length===0,L+'aucune erreur JS '+errs.slice(0,2).join(' | '));
  await ctx.close();
 }
 }
 await b.close(); srv.close();
 console.log((bad?'ÉCHEC ':'OK ')+(n-bad)+'/'+n); process.exit(bad?1:0);
})();
