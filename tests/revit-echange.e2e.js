/* Test navigateur : importer depuis l'hôte (Revit) dans une mission de dimensionnement, parcours en 4 étapes (vues, paramètres, ouvrages, import), avec pont (fenêtre intégrée simulée) et sans pont (fichier),
   profil enregistré, réimport sans doublon, badge de l'hôte, renvoi du dimensionnement (par le pont ou par fichier). Bureau 1100, tablette 820, téléphone 390.
   Lancer : node tests/revit-echange.e2e.js   (playwright et chromium requis) */
const {chromium}=require('playwright'); const path=require('path'), fs=require('fs');
const sim=require('./lib/passerelle-sim.js');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const FICHIER=path.join(__dirname,'..','plugins','revit','exemple','exemple-elements.json');
const DOC=JSON.parse(fs.readFileSync(FICHIER,'utf8'));
/* faux plugin : répond comme la fenêtre Bina de Revit (deux vues ouvertes, une autre vue ; applique les résultats) */
const PONT=(doc)=>{
 window.binaHote={id:'revit',nom:'Revit',protocole:'1.0',version_plugin:'0.3.0'}; window.__recus=[]; const ecoute=[];
 const rep=(m,o)=>setTimeout(()=>ecoute.forEach(f=>f({data:Object.assign({id:m.id},o)})),20);
 window.chrome={webview:{addEventListener:(t,f)=>{ if(t==='message') ecoute.push(f); },postMessage:(m)=>{ window.__recus.push(JSON.parse(JSON.stringify(m)));
  if(m.type==='vues.liste') rep(m,{ok:true,data:{vues:[{id:'v-n1',nom:'Niveau 1',type:'plan',niveau:'N1',ouverte:true,active:true},{id:'v-3d',nom:'3D général',type:'3d',ouverte:true,active:false},{id:'v-cp',nom:'Coupe A',type:'coupe',ouverte:false,active:false}]}});
  else if(m.type==='elements.lire') rep(m,{ok:true,data:doc});
  else if(m.type==='resultats.appliquer'){ const d=JSON.parse(m.document); window.__appliquer=d; rep(m,{ok:true,data:{annule:false,ecrits:d.lignes.length,elements:new Set(d.lignes.map(l=>l.uid)).size,problemes:[]}}); }
  else rep(m,{ok:false,erreur:'Demande inconnue'}); }}};
};
const MESURE=()=>{
 const r=document.querySelector('.rvRoot'); if(!r) return {};
 const rows=Array.from(r.querySelectorAll('.dcRow')).map(x=>{ const bs=Array.from(x.querySelectorAll('.dcIcB')); const tops=new Set(bs.map(b=>Math.round(b.getBoundingClientRect().top))); return {n:bs.length,max3:bs.length<=3||tops.size>1}; });
 const petit=Array.from(r.querySelectorAll('button,.rvRow,input[type=search]')).filter(e=>e.offsetParent&&!e.hasAttribute('hidden')).filter(e=>{ const b=e.getBoundingClientRect(); return b.width>0&&(b.height<43.5||(e.tagName==='BUTTON'&&b.width<43.5)); }).map(e=>(e.getAttribute('data-dc')||e.className||e.tagName)+':'+Math.round(e.getBoundingClientRect().width)+'x'+Math.round(e.getBoundingClientRect().height));
 const mb=document.getElementById('modalBody');
 return {scrollX:Math.max(0,document.documentElement.scrollWidth-document.documentElement.clientWidth,mb?mb.scrollWidth-mb.clientWidth:0),rows,petit};
};
const SETUP=()=>{
 state.projet={nom:'Projet test'}; state.nextNum=2; delete state.revitProfil; delete state.hoteProfils;
 state.tasks=[{id:'T-001',quoi:'Ouvrage existant',niveau:'RDC',etat:'afaire',pct:0}];
 state.typesMission=[{id:'TM1',nom:'Élaboration des plans d’exécution – structures en béton armé'}];
 state.missions=[{id:'M1',client:'Client test',typeMissionId:'TM1',projet:'Projet test',ouvrages:[],batiments:[]}];
 window.beMissionEdit(state.missions[0]);
};
const clic=(p,a)=>p.evaluate(a=>document.querySelector('[data-dc="'+a+'"]').click(),a);
async function mesure(p,w,nom){ const m=await p.evaluate(MESURE); ok(m.scrollX<=0,w+' : '+nom+' sans défilement horizontal'); ok(m.rows.every(r=>r.max3),w+' : '+nom+' au plus 3 boutons par ligne'); ok(m.petit.length===0,w+' : '+nom+' cibles >= 44 px '+m.petit.join(',')); }
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox','--allow-file-access-from-files']});
 for(const w of [1100,820,390]) for(const variante of ['pont','local','fichier']){
  const avecPont=variante!=='fichier', local=variante==='local', tag=w+' '+variante;
  const SIM=local?await sim.demarrer({origines:['null','file://'],doc:DOC}):null;
  const p=await b.newPage({viewport:{width:w,height:900},acceptDownloads:true}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.route('**/*',r=>/^(file:|http:\/\/127\.0\.0\.1)/.test(r.request().url())?r.continue():r.abort());
  if(variante==='pont') await p.addInitScript(PONT,DOC);
  await p.goto(URL_); await p.waitForTimeout(1800);
  await p.evaluate(SETUP); await p.waitForTimeout(250);
  /* 1. la mission de dimensionnement propose le bouton, nom de l'hôte variable */
  let ui=await p.evaluate(()=>({imp:(document.querySelector('[data-ifc-mission]')||{}).textContent,h:(document.querySelector('[data-ifc-mission]')||{getBoundingClientRect:()=>({height:0})}).getBoundingClientRect().height,rev:!!document.querySelector('[data-hote-import]'),ret:!!document.querySelector('[data-hote-retour]'),ancien:!!document.querySelector('[data-act="revit"]'),scroll:document.documentElement.scrollWidth-document.documentElement.clientWidth}));
  ok(ui.imp==='Importer un IFC'&&!ui.rev&&ui.h>=44,tag+' : bouton « Importer un IFC » (plus de bouton Revit, >= 44 px) : '+ui.imp+' '+ui.h); ok(!ui.ret,tag+' : pas de renvoi avant import'); ok(ui.scroll<=0,tag+' : liste de la mission sans défilement horizontal');
  await p.evaluate(()=>window.hoteImportOuvrir(document.querySelector('[data-ifc-mission]').getAttribute('data-ifc-mission'))); await p.waitForTimeout(300);
  /* 2. étape 1 : vues */
  if(avecPont){
   await p.waitForFunction(()=>document.querySelectorAll('[data-rv-v]').length>0,null,{timeout:8000}).catch(async e=>{ console.error('DBG',tag,await p.evaluate(()=>document.querySelector('.rvRoot')&&document.querySelector('.rvRoot').textContent.slice(0,300)),errs.join('|')); throw e; });
   const v=await p.evaluate(()=>({vues:Array.from(document.querySelectorAll('[data-rv-v]')).map(e=>e.getAttribute('data-rv-v')+':'+e.checked),txt:document.querySelector('.rvRoot').textContent,recus:(window.__recus||[]).map(m=>m.type)}));
   if(local) ok(SIM.etat.demandes[0].type==='vues.liste',tag+' : la liste des vues est demandée à Revit par la passerelle'); else ok(v.recus[0]==='vues.liste',tag+' : la liste des vues est demandée à l’hôte');
   ok(/Revit est connecté : voici vos vues ouvertes/.test(v.txt),tag+' : message simple « Revit est connecté » '+v.txt.slice(0,160)); ok(!/pont|WebView2|passerelle/i.test(v.txt),tag+' : aucun mot technique à l’écran');
   ok(v.vues.join()==='v-n1:true,v-3d:false,v-cp:false',tag+' : vues listées d’elles-mêmes, la vue active cochée '+v.vues.join()); ok(/Les vues courantes de Revit/.test(v.txt)&&/Vues ouvertes/.test(v.txt),tag+' : titre avec le nom de l’hôte');
   await mesure(p,w,'étape 1 (vues)');
   await p.evaluate(()=>{ const e=document.querySelector('[data-rv-v="v-3d"]'); e.closest('.dcSecB').hidden=false; e.click(); }); await p.waitForTimeout(80);
   await clic(p,'rv_vers2'); await p.waitForTimeout(600);
   const el=local?SIM.etat.demandes.filter(m=>m.type==='elements.lire').map(m=>m.vues.join('+')):await p.evaluate(()=>window.__recus.filter(m=>m.type==='elements.lire').map(m=>m.vues.join('+')));
   ok(el.length===1&&el[0]==='v-n1+v-3d',tag+' : les éléments sont demandés pour les vues cochées '+el.join());
  } else {
   const t0=await p.evaluate(()=>document.querySelector('.rvRoot').textContent);
   ok(/Revit n’est pas détecté\. Vérifiez que Revit est ouvert avec le plugin Bina, puis cliquez sur Rechercher Revit\./.test(t0),tag+' : message simple quand Revit n’est pas détecté');
   ok(!/pont|WebView2|passerelle|port /i.test(t0.replace(/Pourquoi \?[\s\S]*/,'')),tag+' : aucune phrase technique à l’écran principal');
   ok(await p.evaluate(()=>{ const b=document.querySelector('[data-dc="rv_chercher"]'); return !!b&&b.closest('.dcBig')!==null; }),tag+' : gros bouton « Rechercher Revit »');
   ok(await p.evaluate(()=>!!document.querySelector('[data-dc="rv_choisir"]')&&!!document.querySelector('[data-dc="rv_exemple"]')&&document.querySelector('[data-dc="rv_choisir"]').closest('.dcSecB').hidden),tag+' : « Utiliser un fichier » et « Exemple » sous « Plus d’options » (replié)');
   ok(await p.evaluate(()=>/Pourquoi/.test(document.querySelector('.rvRoot').textContent)&&/pare-feu/.test(document.querySelector('.rvRoot').textContent)),tag+' : ligne « Pourquoi ? » avec le détail');
   await mesure(p,w,'étape 1 (non détecté)');
   await p.setInputFiles('[data-rv-file="elements"]',FICHIER); await p.waitForTimeout(400);
   ok(await p.evaluate(()=>document.querySelectorAll('[data-rv-v]').length===1&&document.querySelector('[data-rv-v]').checked),tag+' : la vue du fichier est cochée');
   await clic(p,'rv_vers2'); await p.waitForTimeout(250);
  }
  /* 3. étape 2 : paramètres, choix enregistré */
  let s=await p.evaluate(()=>({etape:window.hoteEchange.state.etape,nCat:window.hoteEchange.state.cat.length,cles:window.hoteEchange.state.cles.size}));
  ok(s.etape===2&&s.nCat>10&&s.cles>=4,tag+' : étape 2 paramètres '+JSON.stringify(s)); await mesure(p,w,'étape 2 (paramètres)');
  await p.fill('[data-rv-q="1"]','hauteur'); await p.waitForTimeout(120);
  ok(await p.evaluate(()=>{ const L=Array.from(document.querySelectorAll('[data-rv-c]')); return L.length>=1&&L.every(e=>/hauteur/i.test(e.getAttribute('data-rv-c'))); }),tag+' : recherche de paramètre');
  await p.fill('[data-rv-q="1"]',''); await p.waitForTimeout(80);
  await p.evaluate(()=>{ const R=window.hoteEchange.state; R.cles=new Set(['identite|Identité|Catégorie','identite|Identité|Niveau','type|Cotes|b','type|Cotes|h']); window.hoteEchange.rendre(); });
  await clic(p,'rv_vers3'); await p.waitForTimeout(200);
  ok(await p.evaluate(()=>state.hoteProfils&&state.hoteProfils.revit&&state.hoteProfils.revit.items.length===4&&state.revitProfil.items.length===4),tag+' : profil enregistré en validant l’étape 2');
  /* 4. étape 3 : ouvrages */
  ok(await p.evaluate(()=>window.hoteEchange.state.etape===3),tag+' : étape 3'); await mesure(p,w,'étape 3 (ouvrages)');
  await p.evaluate(()=>{ const e=document.querySelector('[data-rv-f="cat"][data-v="Poteaux porteurs"]'); e.closest('.dcSecB').hidden=false; e.click(); }); await p.waitForTimeout(120);
  ok(await p.evaluate(()=>document.querySelectorAll('[data-rv-e]').length===2),tag+' : filtre par catégorie');
  await p.evaluate(()=>{ window.hoteEchange.state.fCat=new Set(); window.hoteEchange.rendre(); });
  await p.fill('[data-rv-q="2"]','plancher'); await p.waitForTimeout(100);
  ok(await p.evaluate(()=>document.querySelectorAll('[data-rv-e]').length===1),tag+' : recherche d’ouvrage'); await p.fill('[data-rv-q="2"]',''); await p.waitForTimeout(80);
  await clic(p,'rv_vers4'); await p.waitForTimeout(250);
  /* 4a. le projet de Revit n'a pas le nom de la mission : on demande le vrai nom */
  const q=await p.evaluate(()=>({titre:document.querySelector('.dcTtl').textContent,radios:Array.from(document.querySelectorAll('[data-rv-nom]')).map(e=>e.getAttribute('data-rv-nom')+':'+e.checked),txt:document.querySelector('.rvRoot').textContent}));
  ok(/Quel est le vrai nom du projet/.test(q.titre)&&q.radios.join()==='mission:true,revit:false,autre:false',tag+' : question du vrai nom, nom de la mission par défaut '+q.radios.join());
  ok(/Le nom de la mission : Projet test/.test(q.txt)&&/Le nom de Revit : Exemple Revit/.test(q.txt)&&/Un autre nom/.test(q.txt),tag+' : trois choix lisibles'); await mesure(p,w,'question du nom du projet');
  await p.evaluate(()=>document.querySelector('[data-rv-nom="autre"]').click()); await clic(p,'rv_nom_ok'); await p.waitForTimeout(100);
  ok(await p.evaluate(()=>/Écrivez le nom du projet/.test(document.querySelector('.rvRoot').textContent)),tag+' : « Un autre nom » vide refusé');
  await p.evaluate(()=>document.querySelector('[data-rv-nom="mission"]').click()); await clic(p,'rv_nom_ok'); await p.waitForTimeout(150);
  ok(await p.evaluate(()=>/Projet : Projet test/.test(document.querySelector('.rvRoot').textContent)&&/Voici ce qui est à valider/.test(document.querySelector('.rvRoot').textContent)),tag+' : étape 4 avec le projet choisi');
  /* 5. étape 4 : validation, rien écrit avant */
  const av=await p.evaluate(()=>({t:state.tasks.length,o:state.missions[0].ouvrages.length,txt:document.querySelector('.rvRoot').textContent}));
  ok(av.t===1&&av.o===0,tag+' : rien n’est écrit avant la validation'); ok(/Voici ce qui est à valider/.test(av.txt)&&/4 nouveau/.test(av.txt),tag+' : fenêtre de validation'); await mesure(p,w,'étape 4 (import)');
  await clic(p,'rv_import'); await p.waitForTimeout(400);
  const ap=await p.evaluate(()=>{ const T=state.tasks.filter(t=>t.revitV1), O=state.missions[0].ouvrages; return {n:state.tasks.length,revit:T.length,noms:T.map(t=>t.quoi),o:O.length,lies:O.every(x=>x.hote&&x.hote.id==='revit'&&x.taskId&&state.tasks.some(t=>t.id===x.taskId)),bat:(state.missions[0].batiments||[]).map(x=>x.nom+':'+x.niveaux.length),ts:O.filter(x=>x.typeStructureId).length,uids:T.map(t=>t.revitV1.uid),hote:T.every(t=>t.revitV1.hote==='revit'),rap:window.hoteEchange.state.rapport&&window.hoteEchange.state.rapport.texte}; });
  ok(ap.n===5&&ap.revit===4&&ap.o===4,tag+' : 4 ouvrages créés, l’existant intact '+JSON.stringify([ap.n,ap.revit,ap.o])); ok(new Set(ap.noms).size===4,tag+' : noms uniques'); ok(ap.lies&&ap.hote,tag+' : ouvrages de la mission liés à l’hôte et à leur tâche'); ok(ap.ts===4,tag+' : type structural reconnu'); ok(ap.bat.join()==='Bâtiment A:2'||ap.bat.join().indexOf('Bâtiment A')===0,tag+' : bâtiment et niveaux de la mission '+ap.bat.join());
  ok(/4 ouvrage\(s\) créé\(s\)/.test(ap.rap||''),tag+' : rapport '+ap.rap);
  ok(await p.evaluate(()=>state.tasks.filter(t=>t.revitV1).every(t=>t.mbf.projet==='Projet test'&&t.missionId==='M1')&&state.missions[0].projet==='Projet test'),tag+' : ouvrages importés au projet choisi et liés à la mission');
  await clic(p,'rv_retourMission'); await p.waitForTimeout(300);
  const badge=await p.evaluate(()=>({n:document.querySelectorAll('.be-ovrow .hoteBadge').length,t:(document.querySelector('.hoteBadge')||{}).textContent,tit:(document.querySelector('.hoteBadge')||{}).title,rows:document.querySelectorAll('.be-ovrow').length}));
  ok(badge.n===4&&badge.t==='R'&&/Revit/.test(badge.tit),tag+' : badge « R » discret sur les ouvrages importés '+JSON.stringify(badge));
  /* 6. réimport : aucun doublon, mise à jour avec avant/après */
  const modif=JSON.parse(JSON.stringify(DOC)); modif.elements[0].parametres.find(x=>x.nom==='b').valeur=0.35;
  if(variante==='pont') await p.evaluate(()=>{ window.__recus.length=0; });
  await p.evaluate(()=>window.hoteImportOuvrir(document.querySelector('[data-ifc-mission]').getAttribute('data-ifc-mission'))); await p.waitForTimeout(400);
  if(avecPont){
   await clic(p,'rv_vers2'); await p.waitForTimeout(500);
  } else {
   const f2=path.join(require('os').tmpdir(),'revit-elements-modif-'+w+'.json'); fs.writeFileSync(f2,JSON.stringify(modif));
   await p.setInputFiles('[data-rv-file="elements"]',f2); await p.waitForTimeout(300); await clic(p,'rv_vers2'); await p.waitForTimeout(250);
  }
  ok(await p.evaluate(()=>{ const c=Array.from(window.hoteEchange.state.cles); return c.length===4&&c.some(k=>/Niveau/.test(k)); }),tag+' : le profil enregistré est réutilisé');
  await clic(p,'rv_vers3'); await clic(p,'rv_vers4'); await p.waitForTimeout(250);
  ok(await p.evaluate(()=>!document.querySelector('[data-rv-nom]')&&/Projet : Projet test/.test(document.querySelector('.rvRoot').textContent)&&state.projetAlias.length===1),tag+' : la même paire de noms n’est plus redemandée (alias mémorisé)');
  let r2=await p.evaluate(()=>({txt:document.querySelector('.rvRoot').textContent,dis:document.querySelector('[data-dc="rv_import"]').disabled}));
  if(avecPont){ ok(/0 nouveau/.test(r2.txt)&&/0 mis à jour/.test(r2.txt)&&/4 inchangé/.test(r2.txt)&&r2.dis,tag+' : réimport identique : rien de nouveau, bouton grisé'); }
  else { ok(/0 nouveau/.test(r2.txt)&&/1 mis à jour/.test(r2.txt)&&/était 0,3 m, devient 0,35 m/.test(r2.txt)&&!r2.dis,tag+' : mise à jour montrée avec avant/après '+r2.txt.slice(0,300)); await clic(p,'rv_import'); await p.waitForTimeout(300); }
  ok(await p.evaluate(()=>state.tasks.length===5&&state.missions[0].ouvrages.length===4),tag+' : aucun doublon (tâches et ouvrages de la mission)');
  await clic(p,'rv_retourMission'); await p.waitForTimeout(300);
  /* 7. renvoi du dimensionnement */
  ok(await p.evaluate(()=>!document.querySelector('[data-hote-retour]')),tag+' : pas de renvoi tant qu’aucun résultat');
  await p.evaluate(()=>{ const t=state.tasks.find(x=>x.revitV1&&x.revitV1.uid==='exemple-0001-00a1'); t.dimPT={resultats:{AsTotal_cm2:11.0671,AsReelle_cm2:11.3097,lambda:20.4697}};
   const x=state.tasks.find(y=>y.revitV1&&y.revitV1.uid==='exemple-0003-00a3'); x.dimPC={resultats:{ferraillage:{travees:[{ferrInf:{As:4.8345}}],appuis:[{ferrSup:{As:6.6554}}]}}}; window.beMissionEdit(state.missions[0]); });
  await p.waitForTimeout(250);
  let rr=await p.evaluate(()=>({cases:document.querySelectorAll('[data-hote-sel]').length,dis:document.querySelector('[data-hote-retour]').disabled,txt:document.querySelector('[data-hote-retour]').textContent,scroll:document.documentElement.scrollWidth-document.documentElement.clientWidth}));
  ok(rr.cases===2&&rr.dis===true&&rr.txt==='Renvoyer le dimensionnement à Revit',tag+' : cases à cocher sur les ouvrages avec résultats, bouton grisé sans sélection '+JSON.stringify(rr)); ok(rr.scroll<=0,tag+' : liste sans défilement horizontal');
  await p.evaluate(()=>{ const e=document.querySelector('[data-hote-sel]'); e.click(); }); await p.waitForTimeout(100);
  ok(await p.evaluate(()=>document.querySelectorAll('.rvRoot').length===0&&!document.querySelector('[data-hote-retour]').disabled),tag+' : cocher active le bouton sans ouvrir la fiche de l’ouvrage');
  await p.evaluate(()=>document.querySelectorAll('[data-hote-sel]')[1].click()); await p.waitForTimeout(80);
  await p.evaluate(()=>document.querySelector('[data-hote-retour]').click()); await p.waitForTimeout(300);
  await mesure(p,w,'renvoi (résultats)');
  ok(await p.evaluate(()=>document.querySelectorAll('[data-rv-r]').length===5),tag+' : 5 résultats proposés pour les 2 ouvrages cochés');
  await p.evaluate(()=>document.querySelector('[data-rv-r="pt_elanc"]').click()); await p.waitForTimeout(60);
  await clic(p,'rv_vers_val'); await p.waitForTimeout(200); await mesure(p,w,'renvoi (validation)');
  ok(await p.evaluate(()=>/Voici ce qui sera envoyé à Revit/.test(document.querySelector('.rvRoot').textContent)&&/Bina_As_requise_cm2/.test(document.querySelector('.rvRoot').textContent)&&!/Bina_Elancement/.test(document.querySelector('.rvRoot').textContent)),tag+' : fenêtre de validation du renvoi');
  if(avecPont){
   await clic(p,'rv_envoyer'); await p.waitForTimeout(500);
   const d=local?SIM.etat.applique:await p.evaluate(()=>window.__appliquer); ok(d&&d.format==='bina-revit-resultats'&&d.lignes.length===4&&d.lignes.every(l=>/^Bina_/.test(l.parametre)),tag+' : le résultat est envoyé par le pont à l’hôte '+(d&&d.lignes.length));
   ok(await p.evaluate(()=>/Envoyé à Revit/.test(document.querySelector('.rvRoot').textContent)&&/4 valeur\(s\) écrite\(s\) sur 2/.test(document.querySelector('.rvRoot').textContent)),tag+' : compte rendu de l’hôte affiché');
  } else {
   ok(await p.evaluate(()=>!document.querySelector('[data-dc="rv_produire"]')),tag+' : sans pont, un seul bouton d’envoi (fichier)');
   const [dl]=await Promise.all([p.waitForEvent('download'),clic(p,'rv_envoyer')]); const doc=JSON.parse(fs.readFileSync(await dl.path(),'utf8'));
   ok(doc.format==='bina-revit-resultats'&&doc.lignes.length===4&&doc.lignes.some(l=>l.uid==='exemple-0001-00a1'&&l.parametre==='Bina_As_requise_cm2'&&l.valeur===11.07&&l.unite==='cm2'),tag+' : fichier de résultats produit');
   ok(await p.evaluate(()=>/Appliquer un fichier de résultats/.test(document.querySelector('.rvRoot').textContent)),tag+' : consigne pour le plugin');
  }
  ok(await p.evaluate(()=>Array.isArray(state.hoteResultatsChoix.revit)&&state.hoteResultatsChoix.revit.length===4&&state.hoteResultatsChoix.revit.indexOf('pt_elanc')<0),tag+' : choix des résultats enregistré');
  await clic(p,'rv_retourMission'); await p.waitForTimeout(250);
  /* 8. plus d'écran séparé dans Études ; la descente de charge n'est pas touchée */
  await p.evaluate(()=>{ closeModal(); window.__dbRender(); const d=document.getElementById('pjDb'); d.classList.add('on'); window.__dbRender(); });
  ok(await p.evaluate(()=>!document.querySelector('[data-act="revit"]')&&!document.querySelector('[data-act="revitBack"]')&&!!document.querySelector('[data-act="descenteIA"]')),tag+' : l’ancien écran « Depuis Revit » a quitté Études, la commande « Descente de charge » reste (nouvel outil)');
  await p.evaluate(()=>{ closeModal(); window.dcV2Open(); }); await p.waitForTimeout(200);
  ok(await p.evaluate(()=>!!document.querySelector('[data-dc="voie_plugin"]')),tag+' : « Depuis un plugin » de la descente de charge toujours là');
  ok(errs.length===0,tag+' : aucune erreur de page '+errs.join('|'));
  await p.close(); if(SIM) await SIM.fermer();
 }
 /* plusieurs hôtes ouverts : l'application les liste tous */
 { const p=await b.newPage({viewport:{width:900,height:900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
  await p.addInitScript(()=>{ window.binaHote={id:'revit',nom:'Revit'}; window.binaHotes=[{id:'revit',nom:'Revit'},{id:'autocad',nom:'AutoCAD'}]; window.chrome={webview:{addEventListener(){},postMessage(){}}}; });
  await p.goto(URL_); await p.waitForTimeout(1800); await p.evaluate(SETUP); await p.waitForTimeout(200);
  ok(await p.evaluate(()=>/Importer un IFC/.test(document.querySelector('[data-ifc-mission]').textContent)),'plusieurs hôtes : le bouton ne nomme pas un seul logiciel');
  await p.evaluate(()=>window.hoteImportOuvrir(document.querySelector('[data-ifc-mission]').getAttribute('data-ifc-mission'))); await p.waitForTimeout(200);
  ok(await p.evaluate(()=>{ const L=Array.from(document.querySelectorAll('[data-dc="rv_hote"]')); return L.length===2&&/Choisir le logiciel/.test(document.querySelector('.rvRoot').textContent); }),'plusieurs hôtes : la liste des logiciels ouverts est proposée');
  ok(errs.length===0,'plusieurs hôtes : aucune erreur de page '+errs.join('|')); await p.close(); }
 await b.close(); console.log(n+' verifications, '+bad+' echec(s)'); process.exit(bad?1:0);
})();
