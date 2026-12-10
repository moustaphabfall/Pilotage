/* Test navigateur : données de dimensionnement des ouvrages (registre central par type, fiche des propriétés, colonnes du tableau, rapprochement Revit, migration).
   Lancer : node tests/dim-props.e2e.js   (playwright et chromium requis) */
const {chromium}=require('playwright'); const path=require('path'), fs=require('fs');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const DOC=JSON.parse(fs.readFileSync(path.join(__dirname,'..','plugins','revit','exemple','exemple-elements.json'),'utf8'));
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox','--allow-file-access-from-files']});
 for(const w of [1100,820,390]){
  const p=await b.newPage({viewport:{width:w,height:w<500?760:800}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(URL_); await p.waitForTimeout(1500);
  /* 1. registre complet : chaque type d'ouvrage a ses propriétés, tirées des données de la fiche */
  const reg=await p.evaluate(()=>{ const R=DimProps.registre(), out={ mods:[], manque:[], doublons:0, sansType:[] }; const ids=new Set();
   DimProps.MODS.forEach(m=>{ const L=R.byMod[m.prop]||[]; out.mods.push([m.prop,L.length]); const d=window.DIM_DATA[m.prop]({id:'__z',nom:'',quoi:''});
    Object.keys(d).forEach(k=>{ if(/^(_|resultats$|statut$|nom$|vueCombo$|chgScale$|chgTick$|enrobageNomMin_cm$|valid$|skills$|validSeuils$|aconf$|materiau$|nodes$|bars$|supports$|loadsB$|loadsN$)/.test(k)) return; const v=d[k]; const has=L.some(p=>p.path===k||p.path.indexOf(k+'.')===0); if(!has&&!(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(c=>v[c]!==null&&typeof v[c]==='object'))) out.manque.push(m.prop+'.'+k); });
    L.forEach(p=>{ if(ids.has(p.id)) out.doublons++; ids.add(p.id); }); const ts=(window.L_typesStructure()||[]).some(x=>x.nom===m.ts); if(!ts) out.sansType.push(m.ts); });
   out.types=Object.keys(R.byTs).length; out.libPieces=R.all.filter(p=>!p.lbl||/^[a-z]+$/.test(p.lbl)).length; return out; });
  ok(reg.mods.length>=22&&reg.mods.every(x=>x[1]>0),'chaque module a des propriétés : '+JSON.stringify(reg.mods.filter(x=>!x[1])));
  ok(reg.manque.length===0,'aucune donnée de fiche oubliée : '+reg.manque.slice(0,8).join(','));
  ok(reg.doublons===0,'identifiants uniques'); ok(reg.sansType.length===0,'tous les types existent '+reg.sansType.join(','));
  ok(reg.types>=20,'au moins vingt types d’ouvrage ('+reg.types+')');
  /* 2. affichage selon le type et même champ que la fiche */
  const A=await p.evaluate(()=>{ const L=window.L_typesStructure(); const ts=n=>L.find(x=>x.nom===n);
   state.tasks=[{id:'T1',quoi:'Poteau P1',niveau:'RDC',etat:'afaire',pct:0,typeStructureId:ts('Poteaux & structures verticales').id},{id:'T2',quoi:'Poutre B1',niveau:'RDC',etat:'afaire',pct:0,typeStructureId:ts('Poutres & éléments horizontaux').id},{id:'T3',quoi:'Sans type',niveau:'RDC',etat:'afaire',pct:0}];
   const t1=state.tasks[0]; const P1=DimProps.propsOf(t1), P2=DimProps.propsOf(state.tasks[1]);
   return {a:P1.length,b:P2.length,m1:[...new Set(P1.map(x=>x.mod))],m2:[...new Set(P2.map(x=>x.mod))],aucune:DimProps.propsOf(state.tasks[2]).length,etat:DimProps.status(t1,P1.find(x=>x.path==='b_cm'))}; });
  ok(A.m1.length===1&&A.m1[0]==='dimPT'&&A.m2.length===1&&A.m2[0]==='dimPC','chaque type ne montre que ses propriétés'); ok(A.aucune===0,'sans type : aucune propriété'); ok(A.etat==='a','valeur initiale = à renseigner');
  await p.evaluate(()=>DimProps.open('T1')); await p.waitForTimeout(200);
  const S1=await p.evaluate(()=>{ const ov=document.getElementById('dpOv'); const fl=[...ov.querySelectorAll('[data-dp]')].map(x=>x.getAttribute('data-dp')); const hd=[...ov.querySelectorAll('.dpHd')]; const eye=/👁|eye/i.test(ov.innerHTML); const small=[...ov.querySelectorAll('button,select,input')].filter(e=>e.offsetParent).filter(e=>{ const r=e.getBoundingClientRect(); return r.height<43.5; }).length; const tops=new Set([...ov.querySelectorAll('.dpBtns .dpBtn')].map(x=>Math.round(x.getBoundingClientRect().top))); return {fl:fl.length,pt:fl.every(x=>x.indexOf('dimPT.')===0),hd:hd.length,exp:hd.every(h=>h.hasAttribute('aria-expanded')),eye,small,sx:document.documentElement.scrollWidth<=innerWidth,btn:ov.querySelectorAll('.dpBtns .dpBtn').length}; });
  ok(S1.fl>5&&S1.pt,'la fiche montre seulement les propriétés du poteau'); ok(S1.hd>=4&&S1.exp,'groupes pliables par une flèche (aria-expanded)'); ok(!S1.eye,'aucun œil'); ok(S1.small===0,'cibles de 44 px ('+S1.small+')'); ok(S1.sx,'pas de défilement horizontal'); ok(S1.btn<=3,'trois boutons au plus');
  /* saisie : même champ que la fiche */
  await p.fill('[data-dp="dimPT.b_cm"]','35,5'); await p.dispatchEvent('[data-dp="dimPT.b_cm"]','change'); await p.waitForTimeout(100);
  const S2=await p.evaluate(()=>{ const t=state.tasks[0]; return {v:t.dimPT&&t.dimPT.b_cm,o:t.propsOrig&&t.propsOrig['dimPT.b_cm'],st:DimProps.status(t,DimProps.propById('dimPT.b_cm')),ct:document.getElementById('dpCount').textContent}; });
  ok(S2.v===35.5&&S2.o==='saisi'&&S2.st==='r','la saisie écrit le champ de la fiche ('+S2.v+')'); ok(/1 sur/.test(S2.ct),'compteur renseignées : '+S2.ct);
  const S3=await p.evaluate(()=>{ const t=state.tasks[0]; t.dimPT.h_cm=42; return DimProps.status(t,DimProps.propById('dimPT.h_cm'))+'|'+DimProps.display(t,DimProps.propById('dimPT.h_cm')); });
  ok(S3==='r|42 cm','une valeur saisie dans la fiche apparaît ici (migration sans perte) : '+S3);
  /* changer le type ne perd rien */
  await p.selectOption('#dpTs',await p.evaluate(()=>state.tasks[1].typeStructureId)); await p.waitForTimeout(150);
  const S4=await p.evaluate(()=>{ const fl=[...document.querySelectorAll('#dpOv [data-dp]')].map(x=>x.getAttribute('data-dp')); return {pc:fl.every(x=>x.indexOf('dimPC.')===0)&&fl.length>3,garde:state.tasks[0].dimPT.b_cm}; });
  ok(S4.pc,'changer le type change les propriétés affichées'); ok(S4.garde===35.5,'valeurs déjà saisies gardées après changement de type');
  await p.selectOption('#dpTs',await p.evaluate(()=>L_typesStructure().find(x=>x.nom==='Poteaux & structures verticales').id)); await p.waitForTimeout(150);
  ok(await p.evaluate(()=>document.querySelector('#dpOv [data-dp="dimPT.b_cm"]').value==='35,5'),'valeur retrouvée en revenant au type');
  /* liste des travées (poutre) : portée modifiable, appuis resynchronisés */
  await p.evaluate(()=>DimProps.close()); await p.evaluate(()=>DimProps.open('T2')); await p.waitForTimeout(150);
  await p.click('[data-dpadd="dimPC.travees"]'); await p.waitForTimeout(100);
  ok(await p.evaluate(()=>{ const d=state.tasks[1].dimPC; return d.travees.length===2&&d.appuis.length===3; }),'ajouter une travée met les appuis à jour');
  await p.evaluate(()=>DimProps.close());
  /* 3. tableau : colonnes de propriétés du type choisi */
  await p.evaluate(()=>{ localStorage.setItem('pj_cols',JSON.stringify(['tache','ouvrage','p:dimPT.b_cm'])); try{ window.__dbRender(); }catch(e){} });
  const C=await p.evaluate(()=>({reg:typeof window.__dbRender,cell:typeof DimProps.colHtml,h1:DimProps.colHtml(state.tasks[0],'p:dimPT.b_cm').indexOf('35,5')>=0,h2:DimProps.colHtml(state.tasks[1],'p:dimPT.b_cm').indexOf('—')>=0,t3:DimProps.colText(state.tasks[0],'p:dimPT.b_cm')}));
  ok(C.h1,'colonne : valeur du poteau affichée'); ok(C.h2,'colonne : « — » pour un autre type'); ok(/35,5/.test(C.t3),'texte de tri');
  const pop=await p.evaluate(()=>DimProps.propsPopHtml('Poteaux & structures verticales',[]));
  ok(/dpcol/.test(pop)&&!/dimPC\./.test(pop),'liste de colonnes : seulement le type choisi');
  /* 4. rapprochement Revit : exemple, conversions, ne remplace pas une saisie, rien d'inventé */
  const V=await p.evaluate(doc=>{ const RE=RevitEchange, v=RE.read(doc); const L=window.L_typesStructure(); const out={}; state.tasks=[]; delete state.revitPropsMap;
   v.doc.elements.forEach((el,i)=>{ const cs=RE.caracsDe(el,v.doc); const tsO=L.find(x=>x.nom===DimProps.tsDe(el)); const t={id:'R'+i,quoi:el.nom,typeStructureId:tsO&&tsO.id,revitV1:{caracs:Object.keys(cs).map(k=>cs[k])}}; state.tasks.push(t); out['t'+i]=DimProps.applyRevit(t).appliquees.map(a=>a.id+'='+a.v); });
   out.conv=[DimProps.conv(0.3,'m','cm'),DimProps.conv(25,'kg/m3','kN/m3'),DimProps.conv(5,'','m'),DimProps.conv(5,'m','kN'),DimProps.conv(2,'MPa','kPa')];
   const t0=state.tasks[0]; out.absent=DimProps.status(t0,DimProps.propById('dimPT.N_kN')); out.defTouche=t0.dimPT.N_kN;
   /* saisie de l'utilisateur jamais écrasée */
   const t5={id:'R9',quoi:'x',typeStructureId:t0.typeStructureId,revitV1:{caracs:state.tasks[0].revitV1.caracs}}; state.tasks.push(t5); const pr=DimProps.propById('dimPT.b_cm'); DimProps.set(t5,pr,44,'saisi'); DimProps.applyRevit(t5); out.garde=t5.dimPT.b_cm;
   /* sans unité : rien n'est inventé */
   const t6={id:'R8',quoi:'y',typeStructureId:t0.typeStructureId,revitV1:{caracs:[{cle:'type|C|b',nom:'b',groupe:'C',portee:'type',genre:'nombre',valeur:0.3}]}}; state.tasks.push(t6); DimProps.applyRevit(t6); out.sansUnite=!t6.dimPT||t6.propsOrig===undefined||!t6.propsOrig['dimPT.b_cm'];
   /* correspondance modifiée et réutilisée */
   DimProps.carteSet('dimPT.b_cm','type|Cotes|h'); const t7={id:'R7',quoi:'z',typeStructureId:t0.typeStructureId,revitV1:{caracs:[{cle:'type|Cotes|h',nom:'h',groupe:'Cotes',portee:'type',genre:'longueur',unite:'m',valeur:0.4},{cle:'type|Cotes|b',nom:'b',groupe:'Cotes',portee:'type',genre:'longueur',unite:'m',valeur:0.3}]}}; state.tasks.push(t7); DimProps.applyRevit(t7); out.carte=t7.dimPT.b_cm; out.carteStock=JSON.stringify(state.revitPropsMap);
   DimProps.carteReset(); return out; },DOC);
  ok(V.t0.includes('dimPT.b_cm=30')&&V.t0.includes('dimPT.h_cm=30')&&V.t0.includes('dimPT.L_m=3')&&V.t0.includes('dimPT.classeGlobale=C25/30'),'poteau : section, hauteur et classe de béton lus ('+V.t0+')');
  ok(V.t2.includes('dimPC.b_cm=25')&&V.t2.includes('dimPC.h_cm=45')&&V.t2.includes('dimPC.travees.0.portee_m=5'),'poutre : section et portée lues ('+V.t2+')');
  ok(V.t3.includes('dimDL.h_cm=20'),'dalle : épaisseur lue en cm ('+V.t3+')');
  ok(JSON.stringify(V.conv)==='[30,0.245166,null,null,2000]','conversions d’unités : '+JSON.stringify(V.conv));
  ok(V.absent==='a','donnée absente de Revit : reste à renseigner'); ok(V.garde===44,'une valeur saisie n’est jamais écrasée'); ok(V.sansUnite,'sans unité lue : rien n’est inventé');
  ok(V.carte===40&&/type\|Cotes\|h/.test(V.carteStock),'correspondance modifiée, enregistrée et appliquée ('+V.carte+')');
  ok(errs.length===0,'aucune erreur de page ('+w+') '+errs.join('|')); await p.close();
 }
 /* 5. migration : valeurs déjà saisies dans les fiches reprises sans perte */
 { const p=await b.newPage(); await p.goto(URL_); await p.waitForTimeout(1500);
  const M=await p.evaluate(()=>{ const L=window.L_typesStructure(); const ts=L.find(x=>x.nom==='Poutres & éléments horizontaux'); const t={id:'M1',quoi:'Ancienne poutre',niveau:'RDC',typeStructureId:ts.id,dimPC:window.DIM_DATA.dimPC({id:'__m',nom:'',quoi:''})}; t.dimPC.b_cm=35; t.dimPC.travees=[{portee_m:5},{portee_m:4}]; state.tasks=[t];
   const r=DimProps.resume(t); return {r,b:DimProps.status(t,DimProps.propById('dimPC.b_cm')),h:DimProps.status(t,DimProps.propById('dimPC.h_cm')),tr:DimProps.display(t,DimProps.propById('dimPC.travees')),orig:t.propsOrig===undefined}; });
  ok(M.b==='r'&&M.h==='a'&&M.r.renseignees>=2,'ancienne fiche : valeurs saisies reprises, valeurs initiales à renseigner ('+JSON.stringify(M.r)+')'); ok(M.tr==='2 ligne(s)','travées 5 + 4 reprises');
  await p.close(); }

 /* 6. import Revit par l'écran : rapprochement à l'étape « Paramètres », enregistré ; l'import alimente les propriétés */
 for(const w of [1100,390]){
  const p=await b.newPage({viewport:{width:w,height:900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.route('**/*',r=>/^(file:|http:\/\/127\.0\.0\.1)/.test(r.request().url())?r.continue():r.abort());
  await p.goto(URL_); await p.waitForTimeout(1800);
  await p.evaluate(()=>{ state.projet={nom:'Projet test'}; state.nextNum=2; delete state.revitProfil; delete state.hoteProfils; delete state.revitPropsMap; state.tasks=[{id:'T-001',quoi:'Ouvrage existant',niveau:'RDC',etat:'afaire',pct:0}]; state.typesMission=[{id:'TM1',nom:'Élaboration des plans d’exécution – structures en béton armé'}]; state.missions=[{id:'M1',client:'Client test',typeMissionId:'TM1',projet:'Projet test',ouvrages:[],batiments:[]}]; window.beMissionEdit(state.missions[0]); });
  await p.waitForTimeout(250); await p.evaluate(()=>window.hoteImportOuvrir(document.querySelector('[data-ifc-mission]').getAttribute('data-ifc-mission'))); await p.waitForTimeout(300);
  await p.setInputFiles('[data-rv-file="elements"]',path.join(__dirname,'..','plugins','revit','exemple','exemple-elements.json')); await p.waitForTimeout(400);
  await p.evaluate(()=>document.querySelector('[data-dc="rv_vers2"]').click()); await p.waitForTimeout(300);
  const E=await p.evaluate(()=>{ const bd=document.getElementById('dpMapBody'); const sel=bd?[...bd.querySelectorAll('[data-dpmap]')]:[]; const small=sel.filter(s=>s.offsetParent&&s.getBoundingClientRect().height<43.5).length; const hd=bd?[...bd.querySelectorAll('.dpHd')]:[]; return {has:!!bd,n:sel.length,small,hd:hd.length,exp:hd.every(h=>h.hasAttribute('aria-expanded')),txt:bd?bd.innerText:'',sx:document.documentElement.scrollWidth<=innerWidth}; });
  ok(E.has&&E.n>=6,w+' : le rapprochement propose les propriétés lues ('+E.n+')'); ok(E.small===0,w+' : listes de 44 px'); ok(E.hd>=2&&E.exp,w+' : un bloc par type, flèche de dépliage'); ok(/À saisir ensuite/.test(E.txt),w+' : liste de ce qui reste à saisir');
  await p.evaluate(()=>{ const s=document.querySelector('[data-dpmap="dimPT.b_cm"]'); s.value=''; s.dispatchEvent(new Event('change',{bubbles:true})); }); await p.waitForTimeout(80);
  ok(await p.evaluate(()=>state.revitPropsMap&&state.revitPropsMap['dimPT.b_cm']===''),w+' : correspondance enregistrée (aucune pour b)');
  await p.evaluate(()=>{ const s=document.querySelector('[data-dpmap="dimPT.b_cm"]'); s.value='@auto'; s.dispatchEvent(new Event('change',{bubbles:true})); }); await p.waitForTimeout(80);
  await p.evaluate(()=>document.querySelector('[data-dc="rv_vers3"]').click()); await p.waitForTimeout(200);
  await p.evaluate(()=>document.querySelector('[data-dc="rv_vers4"]').click()); await p.waitForTimeout(250);
  await p.evaluate(()=>{ const r=document.querySelector('[data-rv-nom="mission"]'); if(r){ r.click(); document.querySelector('[data-dc="rv_nom_ok"]').click(); } }); await p.waitForTimeout(200);
  await p.evaluate(()=>document.querySelector('[data-dc="rv_import"]').click()); await p.waitForTimeout(500);
  const I=await p.evaluate(()=>{ const x=state.tasks.filter(t=>t.revitV1); const poteau=x.find(t=>t.dimPT); const poutre=x.find(t=>t.dimPC); return {n:x.length,pt:poteau&&[poteau.dimPT.b_cm,poteau.dimPT.L_m,poteau.dimPT.classeGlobale,poteau.propsOrig['dimPT.b_cm']],pc:poutre&&[poutre.dimPC.b_cm,poutre.dimPC.h_cm,poutre.dimPC.travees[0].portee_m],resume:poteau&&DimProps.resume(poteau)}; });
  ok(I.n===4,w+' : quatre ouvrages importés'); ok(I.pt&&I.pt[0]===30&&I.pt[1]===3&&I.pt[2]==='C25/30'&&I.pt[3]==='revit',w+' : poteau alimenté depuis Revit '+JSON.stringify(I.pt)); ok(I.pc&&I.pc[0]===25&&I.pc[1]===45&&I.pc[2]===5,w+' : poutre alimentée depuis Revit '+JSON.stringify(I.pc));
  ok(errs.length===0,w+' : aucune erreur de page '+errs.join('|')); await p.close();
 }
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
