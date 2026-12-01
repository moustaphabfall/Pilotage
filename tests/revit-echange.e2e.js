/* Test navigateur de l'échange Revit ⇄ Bina : écran « Depuis Revit » en 3 étapes (caractéristiques, éléments, importer), profil enregistré, réimport sans doublon,
   renvoi des résultats (fichier bina-revit-resultats), bureau 1100, tablette 820, téléphone 390 ; pas de défilement horizontal, cibles tactiles, boutons 3 par ligne au plus.
   Lancer : node tests/revit-echange.e2e.js   (playwright et chromium requis) */
const {chromium}=require('playwright'); const path=require('path'), fs=require('fs');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const FICHIER=path.join(__dirname,'..','plugins','revit','exemple','exemple-elements.json');
const MESURE=()=>{
 const r=document.querySelector('.rvRoot'); if(!r) return {};
 const rows=Array.from(r.querySelectorAll('.dcRow')).map(x=>{ const bs=Array.from(x.querySelectorAll('.dcIcB')); const tops=new Set(bs.map(b=>Math.round(b.getBoundingClientRect().top))); return {n:bs.length,lignes:tops.size,max3:bs.length<=3||tops.size>1}; });
 const petit=Array.from(r.querySelectorAll('button,.rvRow,input[type=search]')).filter(e=>e.offsetParent&&!e.hasAttribute('hidden')).filter(e=>{ const b=e.getBoundingClientRect(); return b.width>0&&(b.height<43.5||(e.tagName==='BUTTON'&&b.width<43.5)); }).map(e=>(e.getAttribute('data-dc')||e.className||e.tagName)+':'+Math.round(e.getBoundingClientRect().width)+'x'+Math.round(e.getBoundingClientRect().height));
 const mb=document.getElementById('modalBody');
 return {scrollX:Math.max(0,document.documentElement.scrollWidth-document.documentElement.clientWidth,mb?mb.scrollWidth-mb.clientWidth:0),rows,petit};
};
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox','--allow-file-access-from-files']});
 const HOME=()=>{ const R=window.revitEchange; R.state.ecran='accueil'; R.state.rapport=null; R.rendre(); };
 for(const w of [1100,820,390]){
  const p=await b.newPage({viewport:{width:w,height:900},acceptDownloads:true}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
  await p.goto(URL_); await p.waitForTimeout(1800);
  await p.evaluate(()=>{ state.projet={nom:'Projet test'}; state.tasks=[{id:'T-001',quoi:'Ouvrage existant',niveau:'RDC',etat:'afaire',pct:0}]; state.nextNum=2; delete state.revitProfil; });
  /* 1. accueil */
  await p.evaluate(()=>window.revitEchangeOpen()); await p.waitForTimeout(200);
  let m=await p.evaluate(MESURE); ok(m.scrollX<=0,w+' : accueil sans défilement horizontal'); ok(m.petit.length===0,w+' : accueil cibles >= 44 px '+m.petit.join(','));
  ok(await p.evaluate(()=>!document.querySelector('[data-dc="rv_renvoi"]')),w+' : pas de renvoi sans résultat');
  /* 2. fichier réel du plugin chargé par l'écran */
  await p.setInputFiles('[data-rv-file="elements"]',FICHIER); await p.waitForTimeout(400);
  let s=await p.evaluate(()=>({etape:window.revitEchange.state.etape,ecran:window.revitEchange.state.ecran,nCat:window.revitEchange.state.cat.length,cles:Array.from(window.revitEchange.state.cles),titre:document.querySelector('.rvStep [aria-current]').textContent}));
  ok(s.ecran==='import'&&s.etape===1,w+' : étape 1 après lecture'); ok(s.nCat>10&&s.cles.length>=4,w+' : catalogue et profil par défaut '+s.nCat+'/'+s.cles.length);
  m=await p.evaluate(MESURE); ok(m.scrollX<=0,w+' : étape 1 sans défilement horizontal'); ok(m.rows.every(r=>r.max3),w+' : étape 1 au plus 3 boutons par ligne'); ok(m.petit.length===0,w+' : étape 1 cibles >= 44 px '+m.petit.join(','));
  /* recherche et cases */
  await p.fill('[data-rv-q="1"]','hauteur'); await p.waitForTimeout(150);
  const rech=await p.evaluate(()=>Array.from(document.querySelectorAll('[data-rv-c]')).map(e=>e.getAttribute('data-rv-c')));
  ok(rech.length>=1&&rech.every(k=>/hauteur/i.test(k)),w+' : recherche de caractéristique '+rech.join('|'));
  await p.evaluate(()=>document.querySelector('[data-dc="rv_c_tout"]').click()); await p.waitForTimeout(100);
  ok(await p.evaluate(()=>/hauteur/i.test(Array.from(window.revitEchange.state.cles).join('|'))),w+' : tout cocher vaut pour les résultats filtrés');
  await p.fill('[data-rv-q="1"]',''); await p.waitForTimeout(100);
  /* choix de caractéristiques précis : catégorie, b, h */
  await p.evaluate(()=>{ const R=window.revitEchange.state; R.cles=new Set(['identite|Identité|Catégorie','identite|Identité|Niveau','type|Cotes|b','type|Cotes|h']); window.revitEchange.rendre(); });
  await p.evaluate(()=>document.querySelector('[data-dc="rv_vers2"]').click()); await p.waitForTimeout(200);
  ok(await p.evaluate(()=>window.revitEchange.state.etape===2&&state.revitProfil&&state.revitProfil.items.length===4),w+' : profil enregistré en quittant l’étape 1');
  m=await p.evaluate(MESURE); ok(m.scrollX<=0,w+' : étape 2 sans défilement horizontal'); ok(m.rows.every(r=>r.max3),w+' : étape 2 au plus 3 boutons par ligne'); ok(m.petit.length===0,w+' : étape 2 cibles >= 44 px '+m.petit.join(','));
  /* filtres : catégorie Poteaux porteurs */
  await p.evaluate(()=>{ const e=document.querySelector('[data-rv-f="cat"][data-v="Poteaux porteurs"]'); const sec=e.closest('.dcSecB'); sec.hidden=false; e.click(); }); await p.waitForTimeout(150);
  let f=await p.evaluate(()=>({aff:document.querySelectorAll('[data-rv-e]').length,cnt:document.getElementById('rvCnt2').textContent}));
  ok(f.aff===2,w+' : filtre par catégorie '+f.aff);
  await p.evaluate(()=>document.querySelector('[data-dc="rv_e_rien"]').click()); await p.waitForTimeout(100);
  ok(await p.evaluate(()=>window.revitEchange.state.sel.size===2),w+' : tout décocher vaut pour les éléments filtrés (les 2 autres restent cochés)');
  await p.evaluate(()=>{ window.revitEchange.state.fCat=new Set(); window.revitEchange.rendre(); });
  await p.evaluate(()=>document.querySelector('[data-dc="rv_e_tout"]').click()); await p.waitForTimeout(100);
  ok(await p.evaluate(()=>window.revitEchange.state.sel.size===4),w+' : tout cocher');
  await p.fill('[data-rv-q="2"]','plancher'); await p.waitForTimeout(150);
  ok(await p.evaluate(()=>document.querySelectorAll('[data-rv-e]').length===1),w+' : recherche d’élément');
  await p.fill('[data-rv-q="2"]',''); await p.waitForTimeout(100);
  await p.evaluate(()=>document.querySelector('[data-dc="rv_vers3"]').click()); await p.waitForTimeout(250);
  /* 3. validation : rien n'est écrit avant J'accepte */
  const av=await p.evaluate(()=>({taches:state.tasks.length,txt:document.querySelector('.rvRoot').textContent}));
  ok(av.taches===1,w+' : rien n’est écrit avant la validation'); ok(/Voici ce qui est à valider/.test(av.txt)&&/4 nouveau/.test(av.txt),w+' : fenêtre de validation avec le détail');
  m=await p.evaluate(MESURE); ok(m.scrollX<=0,w+' : étape 3 sans défilement horizontal'); ok(m.rows.every(r=>r.max3),w+' : étape 3 au plus 3 boutons par ligne'); ok(m.petit.length===0,w+' : étape 3 cibles >= 44 px '+m.petit.join(','));
  await p.evaluate(()=>document.querySelector('[data-dc="rv_import"]').click()); await p.waitForTimeout(400);
  const ap=await p.evaluate(()=>{ const T=state.tasks.filter(t=>t.revitV1); return {n:state.tasks.length,revit:T.length,noms:T.map(t=>t.quoi),bat:(state.batiments||[]).map(b=>b.nom),niv:state.niveaux.slice(),uids:T.map(t=>t.revitV1.uid),caracs:T.map(t=>t.revitV1.caracs.length),ts:T.map(t=>!!t.typeStructureId),rap:window.revitEchange.state.rapport&&window.revitEchange.state.rapport.texte,projet:(state.projetsMission||[]).map(x=>x.nom)}; });
  ok(ap.n===5&&ap.revit===4,w+' : 4 ouvrages créés, l’existant intact '+ap.n); ok(new Set(ap.noms).size===4,w+' : noms uniques '+ap.noms.join('|')); ok(ap.uids.every(u=>/^exemple-000\d/.test(u)),w+' : liés à leur UniqueId Revit');
  ok(ap.caracs.every(c=>c>=2)&&ap.caracs[0]>=2,w+' : caractéristiques choisies conservées '+ap.caracs.join()); ok(ap.bat.includes('Bâtiment A')&&ap.niv.includes('RDC'),w+' : bâtiment et niveau créés '+ap.bat.join()+'/'+ap.niv.join());
  ok(ap.ts.filter(Boolean).length===4,w+' : type d’ouvrage reconnu pour les 4 ('+ap.ts.join()+')'); ok(/4 ouvrage\(s\) créé\(s\)/.test(ap.rap||''),w+' : rapport '+ap.rap);
  await p.evaluate(()=>document.querySelector('[data-dc="rv_fin"]').click()); await p.waitForTimeout(150);
  /* 4. réimport du même fichier : aucun doublon, tout inchangé, profil réutilisé */
  await p.setInputFiles('[data-rv-file="elements"]',FICHIER); await p.waitForTimeout(400);
  ok(await p.evaluate(()=>{ const c=Array.from(window.revitEchange.state.cles).sort().join('|'); return window.revitEchange.state.cles.size===4&&/type\|Cotes\|b/.test(c)&&/Niveau/.test(c); }),w+' : le profil enregistré est réutilisé (exactement les 4 caractéristiques)');
  await p.evaluate(()=>{ document.querySelector('[data-dc="rv_vers2"]').click(); document.querySelector('[data-dc="rv_vers3"]').click(); }); await p.waitForTimeout(250);
  let r2=await p.evaluate(()=>({txt:document.querySelector('.rvRoot').textContent,dis:document.querySelector('[data-dc="rv_import"]').disabled}));
  ok(/0 nouveau/.test(r2.txt)&&/0 mis à jour/.test(r2.txt)&&/4 inchangé/.test(r2.txt),w+' : réimport identique = rien de nouveau '+r2.txt.slice(0,300)); ok(r2.dis===true,w+' : rien à importer = bouton grisé');
  ok(await p.evaluate(()=>state.tasks.length===5),w+' : aucun doublon');
  /* 5. réimport avec une valeur modifiée : mise à jour montrée avec avant/après puis appliquée */
  const modif=JSON.parse(fs.readFileSync(FICHIER,'utf8')); modif.elements[0].parametres.find(x=>x.nom==='b').valeur=0.35;
  const f2=path.join(require('os').tmpdir(),'revit-elements-modif-'+w+'.json'); fs.writeFileSync(f2,JSON.stringify(modif));
  await p.evaluate(HOME); await p.waitForTimeout(100);
  await p.setInputFiles('[data-rv-file="elements"]',f2); await p.waitForTimeout(400);
  await p.evaluate(()=>{ document.querySelector('[data-dc="rv_vers2"]').click(); document.querySelector('[data-dc="rv_vers3"]').click(); }); await p.waitForTimeout(250);
  r2=await p.evaluate(()=>({txt:document.querySelector('.rvRoot').textContent,dis:document.querySelector('[data-dc="rv_import"]').disabled}));
  ok(/0 nouveau/.test(r2.txt)&&/1 mis à jour/.test(r2.txt)&&/était 0,3 m, devient 0,35 m/.test(r2.txt),w+' : mise à jour montrée avec avant/après '+r2.txt.slice(0,400)); ok(r2.dis===false,w+' : mise à jour possible');
  await p.evaluate(()=>document.querySelector('[data-dc="rv_import"]').click()); await p.waitForTimeout(300);
  const up=await p.evaluate(()=>({n:state.tasks.length,b:state.tasks.filter(t=>t.revitV1&&t.revitV1.uid==='exemple-0001-00a1').map(t=>t.revitV1.caracs.find(c=>c.nom==='b').valeur)}));
  ok(up.n===5&&up.b.length===1&&up.b[0]===0.35,w+' : ouvrage mis à jour sans doublon '+JSON.stringify(up));
  await p.evaluate(()=>document.querySelector('[data-dc="rv_fin"]').click());
  /* 6. renvoi des résultats */
  await p.evaluate(()=>{ const t=state.tasks.find(x=>x.revitV1&&x.revitV1.uid==='exemple-0001-00a1'); t.dimPT={resultats:{AsTotal_cm2:11.0671,AsReelle_cm2:11.3097,lambda:20.4697}};
   const x=state.tasks.find(y=>y.revitV1&&y.revitV1.uid==='exemple-0003-00a3'); x.dimPC={resultats:{ferraillage:{travees:[{ferrInf:{As:4.8345}},{ferrInf:{As:2.2201}}],appuis:[{ferrSup:{As:6.6554}}]}}}; });
  await p.evaluate(()=>window.revitEchangeOpen()); await p.waitForTimeout(150);
  ok(await p.evaluate(()=>!!document.querySelector('[data-dc="rv_renvoi"]')),w+' : le bouton de renvoi apparaît quand des ouvrages importés ont des résultats');
  await p.evaluate(()=>document.querySelector('[data-dc="rv_renvoi"]').click()); await p.waitForTimeout(250);
  m=await p.evaluate(MESURE); ok(m.scrollX<=0,w+' : renvoi sans défilement horizontal'); ok(m.rows.every(r=>r.max3),w+' : renvoi au plus 3 boutons par ligne'); ok(m.petit.length===0,w+' : renvoi cibles >= 44 px '+m.petit.join(','));
  ok(await p.evaluate(()=>document.querySelectorAll('[data-rv-r]').length===5&&document.querySelectorAll('[data-rv-o]').length===2),w+' : 5 résultats et 2 ouvrages proposés');
  await p.evaluate(()=>{ const e=document.querySelector('[data-rv-r="pt_elanc"]'); e.click(); }); await p.waitForTimeout(80);
  await p.evaluate(()=>document.querySelector('[data-dc="rv_vers_val"]').click()); await p.waitForTimeout(200);
  ok(await p.evaluate(()=>/Voici ce qui sera envoyé à Revit/.test(document.querySelector('.rvRoot').textContent)&&/Bina_As_requise_cm2/.test(document.querySelector('.rvRoot').textContent)&&!/Bina_Elancement/.test(document.querySelector('.rvRoot').textContent)),w+' : fenêtre de validation du renvoi');
  const [dl]=await Promise.all([p.waitForEvent('download'),p.evaluate(()=>document.querySelector('[data-dc="rv_produire"]').click())]);
  const fich=await dl.path(); const doc=JSON.parse(fs.readFileSync(fich,'utf8'));
  ok(doc.format==='bina-revit-resultats'&&doc.version==='1.0'&&doc.lignes.length===4,w+' : fichier produit '+doc.lignes.length+' lignes');
  ok(doc.lignes.every(l=>/^Bina_[A-Za-z0-9_]+$/.test(l.parametre)&&l.uid&&typeof l.valeur!=='undefined'),w+' : paramètres réservés Bina_ avec UniqueId et valeur');
  ok(doc.lignes.some(l=>l.uid==='exemple-0001-00a1'&&l.parametre==='Bina_As_requise_cm2'&&l.valeur===11.07&&l.unite==='cm2'),w+' : valeur et unité');
  ok(await p.evaluate(()=>Array.isArray(state.revitResultatsChoix)&&state.revitResultatsChoix.length===4&&state.revitResultatsChoix.indexOf('pt_elanc')<0),w+' : choix des résultats enregistré');
  /* le choix enregistré est repris */
  await p.evaluate(()=>{ document.querySelector('[data-dc="rv_fin"]').click(); });
  await p.evaluate(()=>{ document.querySelector('[data-dc="rv_renvoi"]').click(); }); await p.waitForTimeout(150);
  ok(await p.evaluate(()=>!document.querySelector('[data-rv-r="pt_elanc"]').checked&&document.querySelector('[data-rv-r="pt_asnec"]').checked),w+' : choix de résultats réutilisé');
  /* 7. fichiers invalides : message clair, rien de créé */
  await p.evaluate(HOME); await p.waitForTimeout(100);
  const bad1=path.join(require('os').tmpdir(),'revit-mauvais-'+w+'.json'); fs.writeFileSync(bad1,'{"format":"bina-descente-charge","version":"1.0"}');
  await p.setInputFiles('[data-rv-file="elements"]',bad1); await p.waitForTimeout(300);
  const mauvais=await p.evaluate(()=>({txt:document.querySelector('.rvRoot').textContent,n:state.tasks.length}));
  ok(/Lecture impossible/.test(mauvais.txt)&&/format attendu/.test(mauvais.txt)&&mauvais.n===5,w+' : fichier d’un autre format refusé avec un message clair');
  /* 8. la descente de charge n'est pas touchée */
  await p.evaluate(()=>{ closeModal(); window.dcV2Open(); }); await p.waitForTimeout(200);
  ok(await p.evaluate(()=>!!document.querySelector('[data-dc="voie_plugin"]')&&!document.querySelector('.rvRoot')),w+' : « Depuis un plugin » de la descente de charge toujours là');
  ok(errs.length===0,w+' : aucune erreur de page '+errs.join('|'));
  await p.close();
 }
 await b.close(); console.log(n+' verifications, '+bad+' echec(s)'); process.exit(bad?1:0);
})();
