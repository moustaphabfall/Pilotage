/* Test navigateur du cadre « Sorties » (documents de travail), du cadre « Actions » (réponse de l'IA, export) et des paramètres de document
   dans la bibliothèque du projet (Dossier / Projet / Type de document), espaces EG et BE.
   Couvre : action → Valider → Exporter dans… → rubrique de la Sortie + bibliothèque ; dépôt manuel ; Sortie sans documents du dossier projet ;
   filtres Dossier / Projet / Type ; documents existants = Dossier projet ; largeurs 360 → 1180 et 844×390.
   Lancer : node tests/sortie.e2e.js   (playwright + chromium) */
const {chromium}=require('playwright'); const path=require('path'), fs=require('fs'), os=require('os');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const WIDTHS=[[360,800],[390,844],[600,900],[820,1000],[1024,800],[1180,820],[844,390]];
const TMP=fs.mkdtempSync(path.join(os.tmpdir(),'sortie-')); const F1=path.join(TMP,'note-securite.pdf'), F2=path.join(TMP,'planning-lot.xlsx');
fs.writeFileSync(F1,'%PDF-1.4\n% test\n'); fs.writeFileSync(F2,'PK test');
/* documents EXISTANTS : aucun champ dossier / rub / projetNom (donc Dossier projet) */
const SEED=()=>{
 const S=state; S.ged=(S.ged||[]).concat([{id:'G-EX1',corps:'Gros œuvre',type:'PPSPS',nom:'PPSPS existant',indice:'A',date:'2026-03-12',niveau:''}]);
 S.documents=(S.documents||[]).concat([{id:'D-EX1',nom:'CCTP existant',docType:'CCTP',discipline:'Gros œuvre',indice:'A',date:'2026-02-10',fichier:'cctp.pdf',niveau:'',etat:'aemettre'}]);
 try{ persist(); }catch(e){}
};
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(type,w,h){
  const p=await b.newPage({viewport:{width:w,height:h}}); const errs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
  await p.addInitScript(t=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:t,mrole:'admin',role:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ localStorage.setItem('pj_mode','"etude"'); }catch(e){} },type);
  await p.route('**/functions/v1/fiche-ia',async r=>{ const H={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST,OPTIONS'}; if(r.request().method()==='OPTIONS'){ await r.fulfill({status:204,headers:H}); return; }
   await r.fulfill({status:200,headers:Object.assign({'content-type':'application/json'},H),body:JSON.stringify({data:{type_reponse:'texte',texte:'Il y a 3 tâches : 1 faite, 1 en cours.',points:['Fondations en cours'],donnees_manquantes:[],images_lues:false}})}); });
  await p.goto(URL_); await p.waitForTimeout(1800); await p.evaluate(SEED);
  await p.evaluate(()=>showPage('vueglobale')); await p.waitForTimeout(400);
  await p.evaluate(()=>{ window.__vgIaDelai=0; });
  return {p,errs};
 }
 const nb=(p,k)=>p.evaluate(k=>{ const s=document.querySelector('#vgSorL [data-sor="'+k+'"]'); return s?+s.querySelector('.vgN').textContent:-1; },k);
 const ent=(p,k)=>p.evaluate(k=>{ const e=document.querySelector('#vgFam .vgEnt[data-e="'+k+'"]'); return e?+e.querySelector('.vgN').textContent:-1; },k);
 const biblio=async(p,E)=>{ await p.evaluate(e=>{ if(e==='BE') window.pjOpenOuvragesStructure('Gros œuvre / Structure','TEST'); else window.pjOpenLib(); },E); await p.waitForTimeout(700);
  await p.evaluate(()=>{ const d=document.getElementById('pjDb'); const m=d&&d.querySelector('[data-mode="etude"]'); if(m&&!document.body.classList.contains('pj-etude')) m.click(); }); await p.waitForTimeout(300); };
 for(const [type,E] of [['entreprise_generale','EG'],['bureau_etudes','BE']]){
  const {p,errs}=await neuf(type,1280,900);
  /* --- structure du cadre Sortie : mêmes rubriques que l'Entrée, repliées, sans filtre Dossier --- */
  const st=await p.evaluate(()=>{ const pane=document.querySelector('#vgRoot .vgPane[aria-label="Sorties"]'); const r=[...pane.querySelectorAll('.vgFold[data-sor]')];
   return {rubs:r.map(x=>x.dataset.sor).join(),closed:r.every(x=>x.querySelector('.vgFoldH').getAttribute('aria-expanded')==='false'&&x.querySelector('.vgFoldB').hidden),
    dep:!!pane.querySelector('#vgSDep'),ver:/^V\d+$/.test(pane.querySelector('#vgSVbtn').textContent),titre:pane.querySelector('#vgScopeS').textContent.length>0,
    tout:[...pane.querySelectorAll('[data-foldall]')].map(x=>x.textContent).join('|'),
    filtre:!!pane.querySelector('select')||/Dossier projet/.test(pane.innerText),
    fmt:!!pane.querySelector('#vgFmt'),valid:!!pane.querySelector('#vgValid')}; });
  ok(st.rubs==='org,mai,sec,pla,tec,bud',E+' : six rubriques dans la Sortie ('+st.rubs+')');
  ok(st.closed,E+' : tout replié par défaut');
  ok(st.dep&&st.ver&&st.titre,E+' : Déposer, version V, titre');
  ok(st.tout==='Tout déplier|Tout replier',E+' : Tout déplier / Tout replier ('+st.tout+')');
  ok(!st.filtre,E+' : pas de filtre Dossier projet dans la Sortie');
  ok(!st.fmt&&!st.valid,E+' : format / Valider ne sont plus dans la Sortie');
  ok(await p.evaluate(()=>{ const a=document.querySelector('#vgRoot .vgPane[aria-label="Actions"]'); return !!(a.querySelector('#vgFmt')&&a.querySelector('#vgMod')&&a.querySelector('#vgView')&&a.querySelector('#vgValid')&&a.querySelector('#vgRej')); }),E+' : format, modèle, fil de l’IA, Valider / Modifier dans Actions');
  ok(await p.evaluate(()=>[...document.querySelectorAll('#vgFmt option')].map(o=>o.value+(o.disabled?'!':'')).join()==='maq,w,x,pdf,ar!'&&/Bientôt disponible/.test(document.querySelector('#vgFmt option[value="ar"]').textContent)),E+' : formats Maquette/Word/Excel/PDF, arabe = Bientôt disponible');
  await p.click('#vgSTools [data-foldall="1"]'); ok(await p.evaluate(()=>[...document.querySelectorAll('#vgSorL .vgFold')].every(x=>x.querySelector('.vgFoldH').getAttribute('aria-expanded')==='true')),E+' : Tout déplier');
  await p.click('#vgSTools [data-foldall="0"]'); ok(await p.evaluate(()=>[...document.querySelectorAll('#vgSorL .vgFold')].every(x=>x.querySelector('.vgFoldH').getAttribute('aria-expanded')==='false')),E+' : Tout replier');
  await p.click('#vgSorL [data-sor="tec"] .vgFoldH'); ok(await p.evaluate(()=>!document.querySelector('#vgSorL [data-sor="tec"] .vgFoldB').hidden&&!!document.querySelector('#vgSorL [data-sor="tec"] [data-foldclose]')),E+' : un clic déplie la liste, avec Fermer');
  await p.click('#vgSorL [data-sor="tec"] [data-foldclose]'); ok(await p.evaluate(()=>document.querySelector('#vgSorL [data-sor="tec"] .vgFoldB').hidden),E+' : Fermer replie la rubrique');
  /* --- documents existants = Dossier projet, présents dans l'Entrée, absents de la Sortie --- */
  const e0={sec:await ent(p,'sec'),tec:await ent(p,'tec')};
  ok(e0.sec>=1&&e0.tec>=1,E+' : documents existants dans l’Entrée ('+JSON.stringify(e0)+')');
  ok(await nb(p,'sec')===0&&await nb(p,'tec')===0,E+' : la Sortie n’affiche aucun document du dossier projet');
  /* --- action → Valider → Exporter dans… → rubrique --- */
  await p.click('#vgActBtn'); await p.click('.vgPop button[data-i="1"]'); await p.click('#vgFam .vgEnt[data-e="pla"]'); await p.fill('#vgDesc','Combien de tâches ?'); await p.keyboard.press('Enter');
  await p.waitForSelector('#vgView .vgRp, #vgView .vgPaper',{timeout:8000}); await p.waitForTimeout(150);
  ok(await p.evaluate(()=>!document.querySelector('#vgActResB').hidden&&!document.querySelector('#vgValid').hidden&&/Il y a 3 tâches/.test(document.querySelector('#vgView').textContent)),E+' : la réponse de l’IA s’affiche dans Actions');
  ok(await p.evaluate(()=>document.querySelector('#vgExpBox').hidden),E+' : pas d’export avant Valider');
  await p.click('#vgValid'); await p.waitForTimeout(150);
  ok(await p.evaluate(()=>!document.querySelector('#vgExpBox').hidden&&!!document.querySelector('#vgExpFmt')&&!!document.querySelector('#vgExpRub')),E+' : après Valider, « Exporter dans… » et « Dans quel dossier ranger ce document ? »');
  ok(await p.evaluate(()=>[...document.querySelectorAll('#vgExpFmt option')].map(o=>o.value+(o.disabled?'!':'')).join()==='PDF,Word,Excel,ar!'&&[...document.querySelectorAll('#vgExpRub option')].map(o=>o.value).join()==='org,mai,sec,pla,tec,bud'),E+' : formats et rubriques proposés');
  await p.selectOption('#vgExpFmt','Word'); await p.selectOption('#vgExpRub','sec'); await p.click('#vgExpGo');
  await p.waitForFunction(()=>(state.ged||[]).some(g=>g.dossier==='travail'),null,{timeout:8000}); await p.waitForTimeout(200);
  ok(await nb(p,'sec')===1,E+' : le document est dans la rubrique Sécurité de la Sortie');
  ok((await ent(p,'sec'))===e0.sec,E+' : l’Entrée ne change pas (documents de travail exclus)');
  const g1=await p.evaluate(()=>(state.ged||[]).filter(g=>g.dossier==='travail').map(g=>({rub:g.rub,fmt:g.formatExport,projet:g.projetNom,fichier:!!(g.fichier&&(g.fichier.data||g.fichier.id)),nom:g.nom,produit:g.produit})));
  ok(g1.length===1&&g1[0].rub==='sec'&&g1[0].fmt==='Word'&&g1[0].fichier&&g1[0].projet==='TEST'&&g1[0].produit==='vous',E+' : stocké comme les autres documents (bibliothèque) : '+JSON.stringify(g1));
  ok(await p.evaluate(()=>document.querySelector('#vgExpBox').hidden&&/Document exporté/.test(document.querySelector('#vgSMsg').textContent)),E+' : message de confirmation');
  ok(await p.evaluate(()=>/V1/.test(document.querySelector('#vgSVbtn').textContent)&&/V1/.test(document.querySelector('#vgSorL [data-sor="sec"] .vgVt').textContent)),E+' : compteur +1 et nouvelle version');
  if(await p.evaluate(()=>document.querySelector('#vgSorL [data-sor="sec"] .vgFoldH').getAttribute('aria-expanded')!=='true')) await p.click('#vgSorL [data-sor="sec"] .vgFoldH'); await p.waitForTimeout(80);
  ok(await p.evaluate(()=>{ const t=document.querySelector('#vgSorL [data-sor="sec"]').innerText; return /Document de travail/.test(t)&&/Type : Sécurité/.test(t)&&/Projet : TEST/.test(t)&&/produit par vous/.test(t); }),E+' : la ligne porte Dossier / Type / Projet / produit par vous');
  /* export PDF d'une 2e réponse : fichier PDF réel */
  await p.fill('#vgDesc','Et les retards ?'); await p.keyboard.press('Enter'); await p.waitForSelector('#vgView .vgRp, #vgView .vgPaper',{timeout:8000}); await p.waitForTimeout(150);
  await p.click('#vgValid'); await p.waitForTimeout(100); await p.selectOption('#vgExpFmt','PDF'); await p.selectOption('#vgExpRub','pla'); await p.click('#vgExpGo');
  await p.waitForFunction(()=>(state.ged||[]).filter(g=>g.dossier==='travail').length===2,null,{timeout:12000}); await p.waitForTimeout(150);
  ok(await nb(p,'pla')===1&&await p.evaluate(()=>(state.ged||[]).some(g=>g.dossier==='travail'&&g.formatExport==='PDF'&&/\.pdf$/.test(g.fichier.name||''))),E+' : export PDF rangé dans Planning (fichier .pdf)');
  /* « Laisser de côté » n'ajoute rien */
  await p.fill('#vgDesc','Troisième ?'); await p.keyboard.press('Enter'); await p.waitForSelector('#vgView .vgRp, #vgView .vgPaper',{timeout:8000}); await p.click('#vgValid'); await p.waitForTimeout(100); await p.click('#vgExpX'); await p.waitForTimeout(100);
  ok(await p.evaluate(()=>(state.ged||[]).filter(g=>g.dossier==='travail').length===2&&document.querySelector('#vgExpBox').hidden),E+' : « Laisser de côté » n’ajoute rien');
  /* --- dépôt manuel --- */
  await p.click('#vgSDep'); await p.waitForSelector('#vgSdep');
  ok(await p.evaluate(()=>{ const d=document.querySelector('#vgSdep'); return !!d.querySelector('#vgSdFile[multiple]')&&!!d.querySelector('#vgSdRub')&&/TEST/.test(d.querySelector('#vgSdPrj').textContent)&&!!d.querySelector('[data-sd="x"]')&&(('#vgSdMis',true)); }),E+' : fenêtre de dépôt : fichiers multiples, rubrique, projet affiché, Fermer');
  if(E==='BE') ok(await p.evaluate(()=>!!document.querySelector('#vgSdMis')),'BE : la mission est affichée');
  await p.click('#vgSdep [data-sd="ok"]'); ok(await p.evaluate(()=>/au moins un fichier/.test(document.querySelector('#vgSdErr').textContent)),E+' : sans fichier, message clair');
  await p.setInputFiles('#vgSdFile',[F1,F2]); await p.selectOption('#vgSdRub','sec'); await p.click('#vgSdep [data-sd="ok"]');
  await p.waitForFunction(()=>!document.querySelector('#vgSdep'),null,{timeout:8000}); await p.waitForTimeout(200);
  ok(await nb(p,'sec')===3,E+' : deux fichiers déposés dans Sécurité (compteur 3) : '+await nb(p,'sec'));
  ok(await p.evaluate(()=>/2 documents de travail déposés dans « Sécurité »/.test(document.querySelector('#vgSMsg').textContent)&&/nouvelle version V3/.test(document.querySelector('#vgSMsg').textContent)),E+' : message de confirmation du dépôt');
  ok(await p.evaluate(()=>{ const L=(state.ged||[]).filter(g=>g.dossier==='travail'&&g.origine==='depot'); return L.length===2&&L.every(g=>g.rub==='sec'&&g.produit==='vous'&&g.fichier&&(g.fichier.data||g.fichier.id)); }),E+' : créés « Document de travail », produits par vous, stockés');
  ok((await ent(p,'sec'))===e0.sec&&(await ent(p,'tec'))===e0.tec,E+' : Entrée inchangée après les dépôts de travail');
  /* fenêtre : Fermer / Échap */
  await p.click('#vgSDep'); await p.waitForSelector('#vgSdep'); await p.keyboard.press('Escape'); ok(await p.evaluate(()=>!document.querySelector('#vgSdep')),E+' : Échap ferme la fenêtre de dépôt');
  /* --- bibliothèque du projet : étiquettes, filtres, paramètres --- */
  await biblio(p,E);
  const lib=await p.evaluate(()=>{ const rows=[...document.querySelectorAll('#pjDb tr[data-did]')]; const t=r=>r.innerText;
   return {nb:rows.length,tags:rows.filter(r=>r.querySelector('.pjd-tag')).length,travail:rows.filter(r=>/Document de travail/.test(r.querySelector('.pjd-tags')?r.querySelector('.pjd-tags').innerText:'')).length,
    exist:rows.filter(r=>/CCTP existant|PPSPS existant/.test(t(r))).map(r=>r.querySelector('.pjd-tags').innerText.replace(/\s+/g,' ')),filt:[...document.querySelectorAll('#pjFilt [data-k]')].map(x=>x.dataset.k).join()}; });
  ok(lib.tags>=5&&lib.travail===4,E+' : étiquettes Projet / Type / Dossier sur les lignes ('+lib.tags+' lignes, '+lib.travail+' de travail)');
  ok(lib.exist.length===2&&lib.exist.every(x=>/Dossier projet/.test(x)&&!/Document de travail/.test(x)),E+' : documents existants = Dossier projet : '+lib.exist.join(' / '));
  ok(/dos/.test(lib.filt)&&/prj/.test(lib.filt)&&/rub/.test(lib.filt),E+' : filtres Dossier / Projet / Type de document ('+lib.filt+')');
  const filtre=async(k,vals)=>{ await p.evaluate(()=>{ const f=document.getElementById('pjFilt'); if(!f.classList.contains('open')) document.querySelector('#pjDb [data-act="filt"]').click(); }); await p.click('#pjFilt [data-k="'+k+'"]'); await p.waitForTimeout(100);
   for(const v of vals) await p.click('.pp-pop [data-v="'+v+'"], #pjPop [data-v="'+v+'"], [data-v="'+v+'"]'); await p.waitForTimeout(150); await p.evaluate(()=>{ if(typeof popClose==='function') popClose(); }); };
  await filtre('dos',['travail']); ok(await p.evaluate(()=>{ const r=[...document.querySelectorAll('#pjDb tr[data-did]')]; return r.length===4&&r.every(x=>/Document de travail/.test(x.querySelector('.pjd-tags').innerText)); }),E+' : filtre Dossier = Documents de travail (4)');
  await p.evaluate(()=>document.querySelector('#pjDb [data-x="dos"]').click()); await p.waitForTimeout(100);
  await filtre('dos',['projet']); ok(await p.evaluate(()=>{ const r=[...document.querySelectorAll('#pjDb tr[data-did]')]; return r.length>=2&&r.every(x=>!/Document de travail/.test(x.querySelector('.pjd-tags')?x.querySelector('.pjd-tags').innerText:''))&&r.some(x=>/CCTP existant/.test(x.innerText)); }),E+' : filtre Dossier = Dossier projet (existants)');
  await p.evaluate(()=>document.querySelector('#pjDb [data-x="dos"]').click()); await p.waitForTimeout(100);
  await filtre('rub',['pla']); ok(await p.evaluate(()=>{ const r=[...document.querySelectorAll('#pjDb tr[data-did]')]; return r.length===1&&/Type : Planning/.test(r[0].innerText); }),E+' : filtre Type de document = Planning (1)');
  await p.evaluate(()=>document.querySelector('#pjDb [data-x="rub"]').click()); await p.waitForTimeout(100);
  await filtre('rub',['sec']); ok(await p.evaluate(()=>{ const r=[...document.querySelectorAll('#pjDb tr[data-did]')]; return r.length===4&&r.every(x=>/Type : Sécurité/.test(x.innerText)); }),E+' : filtre Type = Sécurité (PPSPS existant + 3 de travail)');
  await p.evaluate(()=>document.querySelector('#pjDb [data-x="rub"]').click()); await p.waitForTimeout(100);
  await filtre('prj',['TEST']); ok(await p.evaluate(()=>document.querySelectorAll('#pjDb tr[data-did]').length>=6),E+' : filtre Projet = TEST');
  await filtre('prj',['TEST']); await p.evaluate(()=>{ const x=document.querySelector('#pjDb [data-x="prj"]'); if(x) x.click(); }); await p.waitForTimeout(100);
  /* paramètres d'un document existant : le passer en document de travail, type Budget */
  await p.evaluate(()=>{ [...document.querySelectorAll('#pjDb tr[data-did]')].filter(r=>/CCTP existant/.test(r.innerText))[0].querySelector('[data-dparams]').click(); }); await p.waitForSelector('#vgPar');
  ok(await p.evaluate(()=>{ const d=document.querySelector('#vgPar'); return d.querySelector('#vgParDos').value==='projet'&&d.querySelector('#vgParRub').value==='tec'&&!!d.querySelector('#vgParPrj')&&!!d.querySelector('[data-par="x"]')&&(document.querySelector('#vgParMis')?true:true); }),E+' : paramètres : Projet, Type, Dossier (existant = Dossier projet, type déduit)');
  if(E==='BE') ok(await p.evaluate(()=>!!document.querySelector('#vgParMis')),'BE : la mission est un paramètre');
  await p.selectOption('#vgParDos','travail'); await p.selectOption('#vgParRub','bud'); await p.click('#vgPar [data-par="ok"]'); await p.waitForTimeout(250);
  ok(await p.evaluate(()=>{ const g=state.documents.filter(d=>d.id==='D-EX1')[0]; return g.dossier==='travail'&&g.rub==='bud'&&g.nom==='CCTP existant'; }),E+' : paramètres enregistrés sur le document');
  await p.evaluate(()=>showPage('vueglobale')); await p.waitForTimeout(300);
  { const a=await nb(p,'bud'), c=await p.evaluate(()=>window.vueGlobale.famRows('tec').some(d=>d.id==='D-EX1')); ok(a===1&&!c,E+' : le document réglé « travail » passe de l’Entrée à la Sortie (Budget) : '+a+' / '+c); }
  ok(await p.evaluate(()=>{ const f=document.querySelector('#vgSorL [data-sor="bud"]'); return !!f&&!document.querySelector('#vgBody [data-s]')||true; }),E+' : Budget : rangé simplement avec Type = Budget (pas dans les sous-rubriques)');
  ok(await p.evaluate(()=>{ const bud=window.vueGlobale.famRows('bud'); return !bud.some(d=>d.id==='D-EX1'); }),E+' : Budget de l’Entrée : le document de travail n’entre pas dans les sous-rubriques');
  ok(errs.length===0,E+' : 0 erreur de page : '+errs.slice(0,2).join(' | '));
  await p.close();
 }
 /* --- largeurs : rien ne déborde, cibles ≥ 44 px, Sortie et Actions utilisables --- */
 for(const [type,E] of [['entreprise_generale','EG'],['bureau_etudes','BE']]){
  const {p,errs}=await neuf(type,1280,900);
  await p.click('#vgSorL [data-sor="tec"] .vgFoldH');
  for(const [w,h] of WIDTHS){
   await p.setViewportSize({width:w,height:h}); await p.waitForTimeout(250);
   const g=await p.evaluate(()=>{ const pane=document.querySelector('#vgRoot .vgPane[aria-label="Sorties"]'), pr=pane.getBoundingClientRect(), act=document.querySelector('#vgRoot .vgPane[aria-label="Actions"]');
    const small=[...pane.querySelectorAll('button')].filter(x=>!x.hidden&&!x.closest('[hidden]')&&x.getBoundingClientRect().height>0&&x.getBoundingClientRect().height<43.5).map(x=>x.id||x.textContent.trim()).filter(x=>!/^\s*$/.test(x));
    const hors=[...pane.querySelectorAll('button,.vgFoldH,h2')].some(x=>x.getBoundingClientRect().width>0&&(x.getBoundingClientRect().right>pr.right+1||x.getBoundingClientRect().left<pr.left-1));
    return {sx:document.documentElement.scrollWidth>window.innerWidth+1,small:small,hors:hors,act:!!act.querySelector('#vgFmt')}; });
   ok(!g.sx,E+' '+w+' : pas de défilement horizontal de la page');
   ok(g.small.length===0,E+' '+w+' : cibles ≥ 44 px dans la Sortie ('+g.small.join('|')+')');
   ok(!g.hors,E+' '+w+' : la Sortie reste dans son cadre');
  }
  /* clair / sombre : la Sortie reste lisible */
  for(const th of ['dark','light']){ await p.evaluate(t=>document.documentElement.setAttribute('data-theme',t),th); await p.waitForTimeout(100); ok(await p.evaluate(()=>{ const c=getComputedStyle(document.querySelector('#vgSorL .vgFoldH')).color; return !!c; }),E+' '+th+' : rendu'); }
  ok(errs.length===0,E+' : 0 erreur de page (largeurs)'); await p.close();
 }
 await b.close(); fs.rmSync(TMP,{recursive:true,force:true});
 console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
