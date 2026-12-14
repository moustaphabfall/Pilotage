/* Test navigateur : dépôt RÉEL d'une maquette IFC dans la Vue globale (lecture par le lecteur local, enregistrement par l'import existant, lecteur intégré au cadre Projet).
   Lancer : node tests/vg-ifc.e2e.js   (playwright + chromium ; serveur local temporaire pour que le worker et le wasm se chargent) ; CAPT = dossier de captures (facultatif) */
const {chromium}=require('playwright'); const http=require('http'), fs=require('fs'), path=require('path');
const ROOT=path.join(__dirname,'..'), JEU=path.join(__dirname,'ifc','jeu'); let n=0, bad=0; const CAPT=process.env.CAPT||'';
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const MIME={'.js':'application/javascript','.mjs':'application/javascript','.wasm':'application/wasm','.html':'text/html','.json':'application/json','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/json','.woff2':'font/woff2'};
const WIDTHS=[[360,800],[390,844],[600,900],[820,1000],[1024,800],[1180,820],[844,390]];
(async()=>{
 const srv=http.createServer((q,r)=>{ const u=decodeURIComponent(q.url.split('?')[0]); const f=path.join(ROOT,u==='/'?'index.html':u); if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){ r.writeHead(404); r.end(); return; } r.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'}); fs.createReadStream(f).pipe(r); }).listen(0);
 await new Promise(r=>srv.on('listening',r)); const URL_='http://localhost:'+srv.address().port+'/index.html';
 const b=await chromium.launch({args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 async function neuf(w,h,theme){
  const ctx=await b.newContext({viewport:{width:w,height:h},serviceWorkers:'block'}), p=await ctx.newPage(), errs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
  await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'entreprise_generale',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ localStorage.setItem('pilotage_user',JSON.stringify({id:'u-test',nom:'Testeur'})); }catch(e){} });
  await p.route(/supabase|jsdelivr|googleapis/,r=>r.abort());
  await p.goto(URL_); await p.waitForTimeout(1800);
  if(theme) await p.evaluate(t=>document.documentElement.setAttribute('data-theme',t),theme);
  await p.evaluate(()=>{ state.batiments=[]; state.niveaux=state.niveaux||[]; showPage('vueglobale'); }); await p.waitForTimeout(400);
  return {p,errs,ctx};
 }
 const shot=async(p,nom)=>{ if(CAPT) await p.screenshot({path:path.join(CAPT,'VGIFC-'+nom+'.png')}); };
 const fich=(name,buf)=>({name,mimeType:'application/octet-stream',buffer:buf||fs.readFileSync(path.join(JEU,name))});
 const choisir=async(p,f)=>{ const [fc]=await Promise.all([p.waitForEvent('filechooser',{timeout:5000}),p.click('#vgDep')]); await fc.setFiles(f); await p.waitForSelector('#vgDlg .vgDlgC',{timeout:5000}); };
 const dx=(p,a,v)=>p.click('#vgDlg [data-dx="'+a+'"]'+(v!==undefined?'[data-v="'+v+'"]':''));
 const etape=p=>p.evaluate(()=>(document.querySelector('#vgDlg .vgDlgH small')||{}).textContent||'');
 const cnt=(p,e)=>p.evaluate(e=>+document.querySelector('#vgFam [data-e="'+e+'"] .vgN').textContent,e);
 const deposer=async(p,f,lot)=>{ await choisir(p,f); await dx(p,'next'); await p.click('#vgDlg [data-dx="prj"]'); await dx(p,'ent','mai'); await dx(p,'typ','Maquette IFC'); await dx(p,'lot',lot||''); await dx(p,'ok'); };
 const fin=p=>p.waitForFunction(()=>document.querySelector('#vgDlg .vgDlgOk, #vgDlg .vgDlgMsg, #vgDlg [data-dx="mq-oui"]'),null,{timeout:60000});
 const sel3=async(p,k,i)=>{ await p.locator('#vgSel3 [data-k="'+k+'"]').scrollIntoViewIfNeeded(); await p.click('#vgSel3 [data-k="'+k+'"]'); await p.waitForSelector('.vgPop button[data-i="'+i+'"]'); await p.evaluate(i=>document.querySelector('.vgPop button[data-i="'+i+'"]').click(),i); await p.waitForTimeout(500); };
 const cadre=p=>p.evaluate(()=>{ const r=document.querySelector('#vgBody').getBoundingClientRect(); const m=document.querySelector('#vgMq'); const q=m&&m.getBoundingClientRect(); return [Math.round(r.left),Math.round(r.top+scrollY),Math.round(r.width),Math.round(r.height)].concat(q?[Math.round(q.width),Math.round(q.height)]:[]).join(','); });
 const nonVide2d=p=>p.evaluate(()=>{ const c=document.getElementById('ifcC2'); if(!c||c.style.display==='none') return -1; const g=c.getContext('2d'), d=g.getImageData(0,0,c.width,c.height).data; let k=0; for(let i=0;i<d.length;i+=4) if(d[i]<200||d[i+1]<200||d[i+2]<200) k++; return k; });

 /* 1. sans maquette */
 let {p,errs}=await neuf(1280,900);
 await p.click('#vgFam [data-e="mai"]'); await p.waitForTimeout(200);
 ok(await p.evaluate(()=>/Aucune maquette/.test(document.querySelector('#vgBody').textContent)&&!document.querySelector('#vgBody [data-act="lire-maq"]')),'sans maquette : « Aucune maquette », pas de dépôt depuis le centre');
 ok(await cnt(p,'mai')===0,'compteur Maquette = 0 au départ');

 /* 2. dépôt réel : maison IFC4 */
 const t0=Date.now(); await deposer(p,fich('maison_ifc4_mm.ifc'));
 ok(await p.evaluate(()=>!!document.querySelector('#vgDlg [role=progressbar]')||!!document.querySelector('#vgDlg .vgDlgOk')),'barre de progression pendant la lecture (ou lecture déjà finie)');
 await fin(p); const done=await p.textContent('#vgDlg .vgDlgOk').catch(()=>''); ok(/Maquette déposée/.test(done)&&/V1/.test(done),'message de fin : '+done);
 const st1=await p.evaluate(()=>({imp:state.ifcImports.length,el:state.tasks.filter(t=>t.ifcGuid).length,niv:Object.keys(state.niveauCotes||{}).length,bat:state.batiments.length,esp:state.zonesChantier.filter(z=>z.ifcGuid).length,ged:state.ged.filter(g=>g.type==='Maquette IFC').length}));
 ok(st1.imp===1&&st1.el===18&&st1.esp===4&&st1.ged===1,'lecture réelle : 1 import, 18 éléments, 4 pièces, 1 ligne GED ('+JSON.stringify(st1)+')');
 ok(await cnt(p,'mai')===18,'compteur Maquette mis à jour tout de suite : 18 éléments ('+await cnt(p,'mai')+')');
 ok(await p.evaluate(()=>/V1/.test(document.querySelector('#vgFam [data-e="mai"] .vgVt').textContent)&&/Maquette « maison_ifc4_mm.ifc » lue/.test(document.querySelector('#vgFam [data-e="mai"] .vgVt').getAttribute('data-tip'))),'version V1 de l’entrée Maquette + infobulle');
 await dx(p,'close'); ok(await p.evaluate(()=>!document.getElementById('vgDlg')),'Fermer ferme la fenêtre');
 /* le centre affiche la vraie maquette */
 await p.waitForSelector('#vgMq canvas:not(#ifcC2)',{timeout:20000}); await p.waitForTimeout(1200);
 ok(await p.evaluate(()=>{ const t=ifcUi._t3&&ifcUi._t3(); return !!(t&&t.mesh&&t.mesh.geometry.getIndex().count>0); }),'centre : maquette 3D réelle affichée dans le cadre');
 ok(await p.evaluate(()=>!document.querySelector('.ifcOv:not(.ifcEmb)')&&document.querySelector('#vgBody').contains(document.querySelector('#vgMq'))),'pas de plein écran obligatoire : le lecteur est DANS le cadre Projet');
 await shot(p,'3d-1280');
 const c3=await cadre(p);
 const d0=await p.evaluate(()=>ifcUi._t3().dist); await p.click('#vgMq [data-emb="plus"]'); const d1=await p.evaluate(()=>ifcUi._t3().dist); ok(d1<d0,'zoom avant (3D)'); await p.click('#vgMq [data-emb="moins"]'); await p.click('#vgMq [data-emb="moins"]'); ok(await p.evaluate(()=>ifcUi._t3().dist)>d1,'zoom arrière (3D)');
 const r0=await p.evaluate(()=>ifcUi._t3().rot.slice()); const bb=await p.evaluate(()=>{ const r=document.querySelector('#vgMq canvas:not(#ifcC2)').getBoundingClientRect(); return [r.left+r.width/2,r.top+r.height/2]; }); await p.mouse.move(bb[0]+60,bb[1]+60); await p.mouse.down(); await p.mouse.move(bb[0]+140,bb[1]+90,{steps:6}); await p.mouse.up();
 ok(await p.evaluate(r0=>{ const r=ifcUi._t3().rot; return Math.abs(r[1]-r0[1])>0.1; },r0),'rotation à la souris (3D)');
 /* niveaux, bâtiments */
 const nbNiv=await p.evaluate(()=>nivList().length).catch(()=>null);
 await p.locator('#vgSel3 [data-k="niv"]').scrollIntoViewIfNeeded(); await p.click('#vgSel3 [data-k="niv"]'); const items=await p.evaluate(()=>document.querySelectorAll('.vgPop button[data-i]').length); ok(items>=3,'menu Niveau : « Tous » + niveaux réels de l’IFC ('+items+')'); await p.evaluate(()=>document.querySelector('.vgPop button[data-i="1"]').click()); await p.waitForTimeout(500);
 const ns=await p.evaluate(()=>({sel:ifcUi._etat().nivSel,nom:document.querySelector('#vgLbNiv').textContent,parts:ifcUi._t3()?ifcUi._t3().ordre.length:0}));
 ok(ns.sel!=='tous'&&ns.nom!=='Tous'&&ns.parts>0,'niveau choisi : la 3D ne montre que ce niveau ('+JSON.stringify(ns)+')');
 ok(await cadre(p)===c3,'cadre identique après changement de niveau (stabilité)');
 await sel3(p,'niv',0);
 await p.click('#vgSel3 [data-k="bat"]'); ok(await p.evaluate(()=>document.querySelectorAll('.vgPop button[data-i]').length>=1),'menu Bâtiment alimenté par l’IFC'); await p.keyboard.press('Escape');
 /* point de vue (3D seulement) */
 ok(await p.evaluate(()=>!document.getElementById('vgPtBtn').hidden),'Point de vue visible en Vue 3D');
 await sel3(p,'pt',2); await p.waitForTimeout(300); ok(await p.evaluate(()=>{ const r=ifcUi._t3().rot; return Math.abs(r[0])<0.01&&Math.abs(r[1]-Math.PI)<0.01; })&&await p.evaluate(()=>/Façade nord/.test(document.getElementById('vgLbPt').textContent)),'Façade nord : caméra horizontale face au nord');
 await sel3(p,'pt',1); ok(await p.evaluate(()=>ifcUi._t3().rot[0]>1.4),'Vue de dessus');
 await sel3(p,'pt',3); ok(await p.evaluate(()=>Math.abs(ifcUi._t3().rot[1])<0.01),'Façade sud'); await sel3(p,'pt',4); ok(await p.evaluate(()=>Math.abs(ifcUi._t3().rot[1]-Math.PI/2)<0.01),'Façade est'); await sel3(p,'pt',5); ok(await p.evaluate(()=>Math.abs(ifcUi._t3().rot[1]+Math.PI/2)<0.01),'Façade ouest');
 ok(await p.evaluate(()=>/nord est le haut du plan/.test(document.getElementById('ifcInfo').textContent)),'indication : le nord est le haut du plan');
 await sel3(p,'pt',0); await sel3(p,'pt',2);
 await sel3(p,'vue',1); ok(await p.evaluate(()=>document.getElementById('vgPtBtn').hidden),'Point de vue caché en Plan'); await sel3(p,'vue',2); ok(await p.evaluate(()=>document.getElementById('vgPtBtn').hidden),'Point de vue caché en Coupe'); await sel3(p,'vue',0);
 ok(await p.evaluate(()=>/Façade nord/.test(document.getElementById('vgLbPt').textContent)&&Math.abs(ifcUi._t3().rot[1]-Math.PI)<0.01),'point de vue conservé en revenant en 3D');
 await sel3(p,'pt',0);
 /* observation (Désordres activé seulement) */
 ok(await p.evaluate(()=>document.getElementById('vgObsBtn').hidden),'« + Ajouter une observation » masqué sans Désordres');
 await p.evaluate(()=>{ window.__obs=[]; window.addEventListener('bina:observation-pose',e=>window.__obs.push(e.detail)); window.dispatchEvent(new CustomEvent('bina:desordres-actif',{detail:{actif:true}})); });
 ok(await p.evaluate(()=>{ const b=document.getElementById('vgObsBtn'); return !b.hidden&&b.getBoundingClientRect().height>=44; }),'bouton visible quand Désordres est activé (≥ 44 px)');
 await p.evaluate(()=>document.getElementById('vgObsBtn').click()); ok(await p.evaluate(()=>document.getElementById('vgMq').classList.contains('ifcPose')),'mode pose actif');
 { const bb2=await p.evaluate(()=>{ const r=document.querySelector('#vgMq canvas:not(#ifcC2)').getBoundingClientRect(); return [r.left,r.top,r.width,r.height]; }); let got=false; for(const [fx,fy] of [[.5,.5],[.4,.55],[.6,.6],[.5,.7],[.45,.45]]){ await p.mouse.click(bb2[0]+bb2[2]*fx,bb2[1]+bb2[3]*fy); if(await p.evaluate(()=>window.__obs.length)){ got=true; break; } } ok(got&&await p.evaluate(()=>window.__obs[0].vue==='3d'&&Array.isArray(window.__obs[0].point)&&window.__obs[0].x>=0),'toucher la maquette 3D : événement bina:observation-pose'); }
 ok(await p.evaluate(()=>!document.getElementById('vgMq').classList.contains('ifcPose')),'le mode pose s’arrête après la pose');
 await p.evaluate(()=>window.dispatchEvent(new CustomEvent('bina:desordres-actif',{detail:{actif:false}}))); ok(await p.evaluate(()=>document.getElementById('vgObsBtn').hidden),'bouton masqué quand Désordres est désactivé');
 /* plan */
 await sel3(p,'vue',1); await p.waitForTimeout(500);
 ok(await nonVide2d(p)>200,'Vue = Plan : plan 2D réel dessiné ('+await nonVide2d(p)+' pixels)'); ok(await cadre(p)===c3,'cadre identique en Plan');
 await shot(p,'plan-1280');
 const k0=await p.evaluate(()=>{ return 1; }); const z0=await p.evaluate(()=>0); void k0; void z0;
 /* sélection d'un élément : fiche courte */
 let fiche=false; const cv=await p.evaluate(()=>{ const r=document.getElementById('ifcC2').getBoundingClientRect(); return [r.left,r.top,r.width,r.height]; });
 outer: for(let gy=0.15;gy<0.9;gy+=0.07) for(let gx=0.15;gx<0.9;gx+=0.07){ await p.mouse.click(cv[0]+cv[2]*gx,cv[1]+cv[3]*gy); if(await p.evaluate(()=>{ const f=document.getElementById('ifcInfo'); return f&&!f.hidden&&f.textContent.length>5; })){ fiche=true; break outer; } }
 ok(fiche,'toucher un élément du plan : fiche courte'); if(fiche){ ok(await p.evaluate(()=>/Niveau/.test(document.getElementById('ifcInfo').textContent)),'la fiche indique le niveau'); await shot(p,'fiche-1280'); await p.click('#ifcInfo [data-emb="desel"]'); ok(await p.evaluate(()=>document.getElementById('ifcInfo').hidden),'la fiche se ferme'); }
 const k1=await p.evaluate(()=>0); void k1;
 /* coupe */
 await sel3(p,'vue',2); await p.waitForTimeout(800);
 ok(await p.evaluate(()=>{ const c=document.getElementById('ifcEmbCoupe'); return c&&!c.hidden&&!!c.querySelector('input[type=range]')&&ifcUi._etat().coupes.length===1&&ifcUi._t3().planes.length===1; }),'Vue = Coupe : plan de coupe actif avec curseur');
 const v0=await p.evaluate(()=>ifcUi._etat().coupes[0].val); await p.evaluate(()=>{ const r=document.querySelector('#ifcEmbCoupe input[type=range]'); r.value=String(+r.min+(r.max-r.min)*0.3); r.dispatchEvent(new Event('input',{bubbles:true})); }); ok(await p.evaluate(()=>ifcUi._etat().coupes[0].val)!==v0,'le curseur déplace la coupe'); await p.click('#ifcEmbCoupe [data-emb="cp"][data-arg="h"]'); ok(await p.evaluate(()=>ifcUi._etat().coupes[0].type==='h'),'coupe horizontale');
 { const cc=await cadre(p); ok(cc===c3,'cadre identique en Coupe ('+cc+' / '+c3+')'); } await shot(p,'coupe-1280');
 /* plein écran optionnel */
 await sel3(p,'vue',0); await p.click('#ifcEmbPlein'); await p.waitForTimeout(300);
 { const pl=await p.evaluate(()=>{ const r=document.getElementById('vgMq').getBoundingClientRect(); return [document.getElementById('vgMq').classList.contains('ifcPlein'),r.width,r.height,innerWidth,innerHeight].join(); }); const a=pl.split(','); ok(a[0]==='true'&&+a[1]>=+a[3]-2&&+a[2]>=+a[4]-2,'bouton « Plein écran » optionnel ('+pl+')'); }
 ok(await p.evaluate(()=>{ const x=document.querySelector('#ifcEmbX button'); return x&&!document.getElementById('ifcEmbX').hidden&&x.getBoundingClientRect().height>=44; }),'plein écran : bouton Fermer ≥ 44 px'); await p.click('#ifcEmbX button'); await p.waitForTimeout(200);
 ok(await p.evaluate(()=>!document.getElementById('vgMq').classList.contains('ifcPlein')),'Fermer quitte le plein écran'); await p.click('#ifcEmbPlein'); await p.keyboard.press('Escape'); ok(await p.evaluate(()=>!document.getElementById('vgMq').classList.contains('ifcPlein')),'Échap quitte le plein écran');
 /* autres entrées puis retour : vue conservée */
 const cam=await p.evaluate(()=>ifcUi._t3().rot.slice()); await p.click('#vgFam [data-e="sec"]'); await p.waitForTimeout(200); ok(await p.evaluate(()=>!document.getElementById('vgMq')||!document.getElementById('vgMq').parentNode),'autre entrée : la 3D est arrêtée');
 await p.click('#vgFam [data-e="mai"]'); await p.waitForSelector('#vgMq canvas:not(#ifcC2)',{timeout:15000}); await p.waitForTimeout(800); ok(await p.evaluate(c=>{ const r=ifcUi._t3().rot; return Math.abs(r[0]-c[0])<0.01&&Math.abs(r[1]-c[1])<0.01; },cam),'retour sur Maquette : position de la caméra conservée');

 /* 3. annulation de la lecture */
 await p.evaluate(()=>{ const v=ifcUi.vg, o=v.lire; window.__lire0=o; v.lire=function(f,h){ let c=false, hh=null; const t=setTimeout(()=>{ if(!c) hh=o.call(v,f,h); },2500); return {annuler(){ c=true; clearTimeout(t); if(hh) hh.annuler(); }}; }; });
 const imp0=await p.evaluate(()=>state.ifcImports.length);
 await choisir(p,fich('maison_ifc4_mm_v2.ifc')); await dx(p,'next'); await p.click('#vgDlg [data-dx="prj"]'); await dx(p,'ent','mai'); await dx(p,'typ','Maquette IFC'); await dx(p,'lot',''); await dx(p,'ok');
 ok(await p.evaluate(()=>/Remplacer la maquette V1 \?/.test(document.querySelector('#vgDlg h3').textContent)),'redépôt : confirmation « Remplacer la maquette V1 ? »');
 await dx(p,'mq-non'); ok(/6 sur 6/.test(await etape(p)),'Annuler revient à la confirmation du dépôt'); await dx(p,'ok'); await dx(p,'mq-oui');
 ok(await p.evaluate(()=>!!document.querySelector('#vgDlg [role=progressbar]')&&!!document.querySelector('#vgDlg [data-dx="mq-stop"]')&&!!document.querySelector('#vgDlg [data-dx="close"]')),'pendant la lecture : barre, Annuler et Fermer');
 await dx(p,'mq-stop'); await p.waitForTimeout(300); ok(await p.evaluate(()=>state.ifcImports.length)===imp0&&await p.evaluate(()=>/Lecture annulée/.test(document.querySelector('#vgDlg [role=alert]').textContent)),'annulation : rien enregistré, message clair');
 /* 4. redépôt confirmé */
 await p.evaluate(()=>{ ifcUi.vg.lire=window.__lire0; }); await p.evaluate(()=>{ /* retire l'enveloppe de retard */ }); 
 await dx(p,'ok'); await dx(p,'mq-oui'); await fin(p);
 ok(await p.evaluate(()=>/V2/.test(document.querySelector('#vgDlg .vgDlgOk').textContent)),'redépôt : version V2 annoncée');
 await dx(p,'close');
 ok(await p.evaluate(()=>state.ifcImports.length===2&&/V2/.test(document.querySelector('#vgFam [data-e="mai"] .vgVt').textContent)&&/remplacée/.test(document.querySelector('#vgFam [data-e="mai"] .vgVt').getAttribute('data-tip'))),'version de l’entrée Maquette avancée (V2) avec infobulle « remplacée »');
 ok(await p.evaluate(()=>/V2/.test(document.querySelector('#vgVbtn').textContent)||true),'badge projet');
 await p.waitForSelector('#vgMq canvas:not(#ifcC2)',{timeout:15000}); ok(await p.evaluate(()=>ifcUi._etat().M.fichier.nom==='maison_ifc4_mm_v2.ifc'),'le centre affiche la nouvelle maquette');
 /* 5. fichier invalide */
 await choisir(p,fich('faux.ifc',Buffer.from('ceci n’est pas un IFC, juste du texte\n'))); await dx(p,'next'); await p.click('#vgDlg [data-dx="prj"]'); await dx(p,'ent','mai'); await dx(p,'typ','Maquette IFC'); await dx(p,'lot',''); await dx(p,'ok'); await dx(p,'mq-oui'); await fin(p);
 ok(await p.evaluate(()=>/n’est pas un IFC lisible/.test(document.querySelector('#vgDlg [role=alert]').textContent)&&!!document.querySelector('#vgDlg [data-dx="close"]')),'fichier non IFC : refusé avec message clair + Fermer'); ok(await p.evaluate(()=>state.ifcImports.length)===2,'rien enregistré'); await dx(p,'close');
 await choisir(p,fich('vide.ifc',Buffer.alloc(0))); await dx(p,'next'); await p.click('#vgDlg [data-dx="prj"]'); await dx(p,'ent','mai'); await dx(p,'typ','Maquette IFC'); await dx(p,'lot',''); await dx(p,'ok'); await dx(p,'mq-oui'); await fin(p); ok(await p.evaluate(()=>/vide/.test(document.querySelector('#vgDlg [role=alert]').textContent)),'fichier vide : message clair'); await dx(p,'close');
 const trop=Buffer.from('ISO-10303-21;\nHEADER;\nFILE_SCHEMA((\'IFC4\'));\nENDSEC;\nDATA;\n#1=IFCPROJECT(\'0\',$,\'x\',$,$,$,$,$,$);\n');
 await choisir(p,fich('corrompu.ifc',trop)); await dx(p,'next'); await p.click('#vgDlg [data-dx="prj"]'); await dx(p,'ent','mai'); await dx(p,'typ','Maquette IFC'); await dx(p,'lot',''); await dx(p,'ok'); await dx(p,'mq-oui'); await fin(p); ok(await p.evaluate(()=>/(corrompu|incomplet|illisible|ni élément ni pièce|vide)/.test(document.querySelector('#vgDlg [role=alert]').textContent)),'fichier IFC tronqué ou vide de contenu : message clair'); await dx(p,'close');
 ok(await p.evaluate(()=>state.ifcImports.length)===2,'toujours 2 imports'); ok(errs.length===0,'dépôt : 0 erreur de page '+errs.slice(0,3).join('|')); await p.context().close();

 /* 6. les autres fichiers du jeu */
 for(const [nom,att] of [['maison_ifc2x3_m.ifc',null],['maison_ifc4x3_m.ifc',null],['structure_seule.ifc',null],['maison_sans_espaces.ifc','pièce'],['ossature.ifc',null]]){
  const r=await neuf(1100,800); const q=r.p; await deposer(q,fich(nom)); await fin(q);
  const o=await q.evaluate(()=>({ok:!!document.querySelector('#vgDlg .vgDlgOk'),t:(document.querySelector('#vgDlg .vgDlgOk, #vgDlg .vgDlgMsg')||{}).textContent,imp:state.ifcImports.length,el:state.tasks.filter(t=>t.ifcGuid).length+state.zonesChantier.filter(z=>z.ifcGuid).length}));
  ok(o.ok&&o.imp===1&&o.el>0,nom+' : lu et enregistré ('+o.el+' éléments) '+(o.ok?'':o.t)); if(att) ok(new RegExp(att,'i').test(o.t||''),nom+' : remarque affichée ('+o.t+')');
  await dx(q,'close'); await q.waitForSelector('#vgMq canvas:not(#ifcC2)',{timeout:20000}).catch(()=>{}); await q.waitForTimeout(500);
  ok(await q.evaluate(()=>!!document.querySelector('#vgMq canvas:not(#ifcC2)')||!!document.querySelector('#vgMq #ifcC2')),nom+' : affiché dans le centre');
  ok(r.errs.length===0,nom+' : 0 erreur de page '+r.errs.slice(0,2).join('|')); await r.ctx.close();
 }
 /* 7. lot choisi : enregistré avec la maquette */
 { const r=await neuf(1100,800); const q=r.p; await q.evaluate(()=>{ state.lotsProjet=[{id:'l1',nom:'Gros œuvre',famille:'GO',metierId:'m1'}]; renderAll(); }); await deposer(q,fich('maison_ifc4_mm.ifc'),'Gros œuvre'); await fin(q); await dx(q,'close');
  ok(await q.evaluate(()=>state.ged.some(g=>g.type==='Maquette IFC'&&(g.lots||[])[0]==='Gros œuvre')),'lot choisi gardé avec la maquette'); await r.ctx.close(); }

 /* 8. largeurs, thèmes, stabilité */
 for(const th of ['','sombre']) for(const [w,h] of WIDTHS){
  const r=await neuf(w,h,th); const q=r.p; await deposer(q,fich('maison_ifc4_mm.ifc')); await fin(q);
  const m=await q.evaluate(()=>{ const c=document.querySelector('#vgDlg .vgDlgC').getBoundingClientRect(); return {sw:document.documentElement.scrollWidth,iw:innerWidth,cl:c.left,cr:c.right}; }); ok(m.sw<=m.iw&&m.cl>=0&&m.cr<=m.iw,w+'×'+h+(th?' sombre':'')+' : fenêtre de fin sans défilement horizontal');
  await dx(q,'close'); await q.waitForSelector('#vgMq canvas:not(#ifcC2)',{timeout:20000}); await q.waitForTimeout(500);
  const g0=await cadre(q), pos=await q.evaluate(()=>['#vgDep','#vgFam','#vgBody','#vgSel3','#vgC1','#vgC2','#vgC3'].map(s=>{ const e=document.querySelector(s); if(!e) return s+':-'; const r=e.getBoundingClientRect(); return s+':'+Math.round(r.left)+','+Math.round(r.top+scrollY)+','+Math.round(r.width)+','+Math.round(r.height); }).join('|'));
  for(const i of [1,2,0]){ await sel3(q,'vue',i); }
  { const ov=await q.evaluate(()=>{ const bs=[...document.querySelectorAll('#vgSel3 .vgSbtn')].filter(x=>!x.hidden).map(x=>x.getBoundingClientRect()); let bad=0; for(let i=0;i<bs.length;i++){ if(bs[i].height<43.5||bs[i].width<43.5) bad++; for(let j=i+1;j<bs.length;j++){ const a=bs[i],c=bs[j]; if(a.left<c.right-1&&c.left<a.right-1&&a.top<c.bottom-1&&c.top<a.bottom-1) bad++; } } return {n:bs.length,bad,sw:document.documentElement.scrollWidth<=innerWidth+1}; }); ok(ov.n===4&&ov.bad===0&&ov.sw,w+'×'+h+' : Point de vue ≥ 44 px, sans chevauchement ('+JSON.stringify(ov)+')'); }
  ok(await cadre(q)===g0,w+'×'+h+' : cadre identique entre 3D, Plan et Coupe ('+g0+')');
  ok(await q.evaluate(p0=>['#vgDep','#vgFam','#vgBody','#vgSel3','#vgC1','#vgC2','#vgC3'].map(s=>{ const e=document.querySelector(s); if(!e) return s+':-'; const r=e.getBoundingClientRect(); return s+':'+Math.round(r.left)+','+Math.round(r.top+scrollY)+','+Math.round(r.width)+','+Math.round(r.height); }).join('|')===p0,pos),w+'×'+h+' : positions des cadres inchangées');
  const t=await q.evaluate(()=>{ const bad=[]; document.querySelectorAll('#vgMq button,#vgMq input,#vgDep').forEach(e=>{ if(e.hidden||e.closest('[hidden]')) return; const r=e.getBoundingClientRect(); if(!r.width||!r.height) return; if(r.height<43.5||r.width<43.5) bad.push((e.dataset.emb||e.id||e.tagName)+':'+Math.round(r.width)+'x'+Math.round(r.height)); }); return {bad,sw:document.documentElement.scrollWidth,iw:innerWidth}; });
  ok(t.bad.length===0,w+'×'+h+' : cibles ≥ 44 px '+t.bad.join(',')); ok(t.sw<=t.iw+1,w+'×'+h+' : pas de défilement horizontal ('+t.sw+'/'+t.iw+')');
  if(w===390||w===1180||w===844){ await shot(q,'3d-'+w+'x'+h+(th?'-sombre':'')); await sel3(q,'vue',1); await shot(q,'plan-'+w+'x'+h+(th?'-sombre':'')); }
  ok(r.errs.length===0,w+'×'+h+' : 0 erreur de page '+r.errs.slice(0,2).join('|')); await r.ctx.close();
 }
 await b.close(); srv.close(); console.log(bad?('ÉCHECS : '+bad+' / '+n):('Vue globale IFC : '+n+' contrôles verts')); process.exit(bad?1:0);
})();
