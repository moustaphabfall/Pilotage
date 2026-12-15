/* Test navigateur de la page « Vue globale » (espace EG) : trois colonnes, six cadres, séparateurs, centre piloté par l'Entrée, Actions → Sorties → Demandes traitées.
   Lancer : node tests/vue-globale.e2e.js   (playwright + chromium) ; CAPT = dossier de captures (facultatif) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0; const CAPT=process.env.CAPT||'';
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const WIDTHS=[[360,800],[390,844],[600,900],[820,1000],[1024,800],[1180,820],[844,390]];
const SEED=()=>{
 const S=state;
 S.batiments=[{id:'B1',nom:'Bâtiment A'},{id:'B2',nom:'Bâtiment B'}]; S.niveaux=['RDC','R+1','R+2','Toiture']; S.nivBat={'RDC':'B1','R+1':'B1','R+2':'B1','Toiture':'B2'};
 S.lotsProjet=[{id:'l1',nom:'Gros œuvre',famille:'GO',metierId:'m1'},{id:'l2',nom:'Électricité',famille:'CET',metierId:'m2'},{id:'l3',nom:'Second œuvre',famille:'CEA',metierId:'m3'}];
 S.entreprises=['Fall Construction','Elec Plus']; S.entrepriseLots={'Fall Construction':['Gros œuvre'],'Elec Plus':['Électricité']};
 S.interlocuteurs=[{id:'i1',nom:'Awa Diop',fonction:'Maître d’œuvre',entreprise:'Cabinet Sow'},{id:'i2',nom:'Moussa Fall',fonction:'Chef de chantier',entreprise:'Fall Construction'}];
 S.documents=[{id:'D1',nom:'PGC du projet',docType:'PGC',niveau:'',discipline:'',indice:'B',format:'PDF',date:'2026-03-15',etat:'aemettre',versions:[{indice:'A',date:'2026-03-01'}]},
  {id:'D2',nom:'PPSPS gros œuvre',docType:'PPSPS',niveau:'',discipline:'Gros œuvre',indice:'A',format:'PDF',date:'2026-03-16'},
  {id:'D3',nom:'CCTP gros œuvre',docType:'Document technique',niveau:'',discipline:'Gros œuvre',indice:'A',format:'PDF',date:'2026-03-28'},
  {id:'D4',nom:'Note de calcul poteau P-204',docType:'Note de calcul',niveau:'R+1',discipline:'Gros œuvre',indice:'0',format:'PDF',date:'2026-03-30'},
  {id:'D5',nom:'Planning global',docType:'Planning',niveau:'',discipline:'',indice:'A',format:'XLSX',date:'2026-03-21'},
  {id:'Dplanning',planning:true,nom:'Planning',docType:'Planning',indice:'A',etat:'aemettre'}];
 S.finDocs=[{id:'F1',type:'devis',numero:1,lot:'Gros œuvre',societe:'Fall Construction',montant:128450,date:'2026-04-02'},{id:'F2',type:'situation',numero:1,lot:'Gros œuvre',societe:'Fall Construction',montant:40000,date:'2026-04-05'},{id:'F3',type:'facture',numero:1,lot:'Électricité',societe:'Elec Plus',montant:9000,date:'2026-04-06'}];
 S.consultations=[{id:'C1',lot:'Électricité',statut:'ouverte',creeLe:'2026-03-20'}];
 S.tasks=[{id:'T1',quoi:'Terrassement',niveau:'RDC',quand:'2026-03-01',dateFin:'2026-03-10',dureeEstimee:10,dependances:[],etat:'fait'},
  {id:'T2',quoi:'Fondations',niveau:'RDC',quand:'2026-03-11',dateFin:'2026-03-30',dureeEstimee:20,dependances:['T1'],etat:'encours'},
  {id:'T3',quoi:'Voiles niveau 1',niveau:'R+1',quand:'2026-04-01',dureeEstimee:15,dependances:['T2'],etat:'afaire'},
  {id:'T4',quoi:'Sans date',niveau:'R+1',quand:'',dependances:[],etat:'afaire'}];
 S.objectifs={dateGlobale:'2026-10-15',datesNiveau:{},niveaux:{'RDC':{dateFin:'2026-05-01',pctCible:100}}};
 const vec={segments:[[0,0,10,0],[10,0,10,6],[10,6,0,6],[0,6,0,0],[5,0,5,6]],murs:[],ouvertures:[{a:[2,0],b:[3,0]}],pieces:[]};
 S.ifcImports=[{id:'IFC1',date:'2026-03-12',fichier:{nom:'maison.ifc',taille:1000,schema:'IFC4'},indice:'A',niveaux:{g1:'RDC',g2:'R+1'},plansVec:{g1:vec}}];
 S.ged=(S.ged||[]).concat([{id:'G-IFC-IFC1',corps:'Maquette numérique',type:'Maquette IFC',nom:'maison.ifc',indice:'A',date:'2026-03-12',niveau:''}]);
};
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(w,h,theme,seed){
  const p=await b.newPage({viewport:{width:w,height:h}}); const errs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); }); /* erreur déjà présente dans la consultation (hors Vue globale) : ignorée ici */
  await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'entreprise_generale',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; });
  /* appel IA SIMULÉ (mode « action » de fiche-ia) : aucun vrai appel */
  await p.route('**/functions/v1/fiche-ia',async r=>{ const H={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST,OPTIONS'}; if(r.request().method()==='OPTIONS'){ await r.fulfill({status:204,headers:H}); return; } await r.fulfill({status:200,headers:Object.assign({'content-type':'application/json'},H),body:JSON.stringify({data:{type_reponse:'texte',texte:'Proposition : ajouter le poteau P-204 au niveau R+1. Rien n’est appliqué avant Valider.',points:[],donnees_manquantes:[],images_lues:false}})}); });
  await p.goto(URL_); await p.waitForTimeout(1800);
  if(seed!==false) await p.evaluate(SEED);
  if(theme) await p.evaluate(t=>document.documentElement.setAttribute('data-theme',t),theme);
  await p.evaluate(()=>showPage('vueglobale')); await p.waitForTimeout(400);
  return {p,errs};
 }
 const shot=async(p,nom)=>{ if(CAPT) await p.screenshot({path:path.join(CAPT,'VG-'+nom+'.png')}); };
 const sansDefil=p=>p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1&&document.body.scrollWidth<=window.innerWidth+1);
 const bornes=p=>p.evaluate(()=>{ const bad=[]; document.querySelectorAll('#vgRoot button,#vgRoot select,#vgRoot input:not([type=file]):not([type=checkbox]),#vgRoot textarea').forEach(e=>{ if(e.hidden||e.closest('[hidden]')) return; const r=e.getBoundingClientRect(); if(!r.width||!r.height) return; if(r.height<43.5||r.width<43.5){ bad.push((e.id||e.textContent||e.className).toString().slice(0,30)+' '+Math.round(r.width)+'x'+Math.round(r.height)); } }); return bad; });

 /* 1. tab visible, page, six cadres, centre, entrées réelles */
 let {p,errs}=await neuf(1280,900);
 ok(await p.evaluate(()=>{ const t=document.querySelector('.tab[data-page="vueglobale"]'); return !!t&&!t.hidden&&t.style.display!=='none'; }),'entrée de menu Vue globale visible (EG)');
 ok(await p.evaluate(()=>document.querySelectorAll('#vgRoot .vgPane').length===6),'six cadres');
 ok(await p.evaluate(()=>[...document.querySelectorAll('.tab')].some(t=>t.dataset.page==='dashboard')&&document.querySelector('.tab[data-page="refac"]')&&document.querySelector('.tab[data-page="planif"]')&&document.querySelector('.tab[data-page="plans"]')),'les autres pages restent au menu');
 const cols=await p.evaluate(()=>{ const r=id=>document.querySelector(id).getBoundingClientRect(); return [r('#vgC1'),r('#vgC2'),r('#vgC3')].map(x=>[Math.round(x.left),Math.round(x.width)]); });
 ok(cols[0][0]<cols[1][0]&&cols[1][0]<cols[2][0],'trois colonnes côte à côte');
 const ent=await p.evaluate(()=>[...document.querySelectorAll('#vgFam .vgEnt')].map(e=>e.dataset.e+':'+e.querySelector('.vgN').textContent));
 ok(ent.join()==='org:2,mai:0,sec:2,pla:1,tec:2,bud:4','comptes réels de l’Entrée ('+ent.join()+')');
 ok(await p.evaluate(()=>/^V\d+$/.test(document.querySelector('#vgVbtn').textContent)),'badge de version projet');
 await shot(p,'1280-global');
 /* centre : maquette (plan réel), niveaux, vue */
 ok(await p.evaluate(()=>!!document.querySelector('#vgBody svg')),'centre : espace graphique de la maquette');
 await p.click('#vgSel3 [data-k="vue"]'); await p.click('.vgPop button[data-i="1"]'); await p.waitForTimeout(200);
 ok(await p.evaluate(()=>!!document.querySelector('#vgBody .vgWallP')),'centre : plan réel de la maquette importée');
 await shot(p,'1280-plan');
 await p.click('#vgSel3 [data-k="vue"]'); await p.click('.vgPop button[data-i="2"]'); await p.waitForTimeout(200);
 ok(await p.evaluate(()=>document.querySelectorAll('#vgBody .vgLvl').length>=3),'centre : coupe avec les niveaux réels');
 await p.click('#vgSel3 [data-k="bat"]'); await p.click('.vgPop button[data-i="1"]'); await p.waitForTimeout(200);
 ok(await p.evaluate(()=>document.querySelector('#vgLbBat').textContent==='Bâtiment B'),'choix du bâtiment');
 await p.click('#vgSel3 [data-k="bat"]'); await p.click('.vgPop button[data-i="0"]'); await p.click('#vgSel3 [data-k="vue"]'); await p.click('.vgPop button[data-i="0"]');
 /* menu : Fermer, Échap */
 await p.click('#vgSel3 [data-k="niv"]'); ok(await p.evaluate(()=>!!document.querySelector('.vgPop .vgPopX')),'menu avec bouton Fermer'); await p.keyboard.press('Escape'); ok(await p.evaluate(()=>!document.querySelector('.vgPop')),'Échap ferme le menu');
 /* organigramme */
 await p.click('#vgFam [data-e="org"]'); await p.waitForTimeout(150);
 ok(await p.evaluate(()=>document.querySelectorAll('#vgBody .vgFold').length===3&&[...document.querySelectorAll('#vgBody .vgFoldB')].every(x=>x.hidden)),'organigramme : sections pliées par défaut');
 await p.click('#vgBody [data-foldall="1"]'); ok(await p.evaluate(()=>[...document.querySelectorAll('#vgBody .vgFoldB')].every(x=>!x.hidden)&&document.body.innerText.includes('Awa Diop')&&document.body.innerText.includes('À attribuer')),'Tout déplier : intervenants et lots réels');
 await p.click('#vgBody [data-foldall="0"]'); ok(await p.evaluate(()=>[...document.querySelectorAll('#vgBody .vgFoldB')].every(x=>x.hidden)),'Tout replier');
 /* documents */
 await p.click('#vgFam [data-e="sec"]'); await p.waitForTimeout(150);
 ok(await p.evaluate(()=>document.querySelectorAll('#vgBody tbody tr').length===2),'sécurité : 2 documents réels');
 await p.click('#vgBody tbody tr:nth-child(2)'); ok(await p.evaluate(()=>/PPSPS/.test(document.querySelector('#vgBody .vgPaper').textContent)||/PGC/.test(document.querySelector('#vgBody .vgPaper').textContent)),'lecteur : fiche du document choisi');
 ok(await p.evaluate(()=>!document.querySelector('#vgC2').innerText.includes('Déposer')),'aucun dépôt dans le centre (le dépôt se fait dans le cadre Entrée)');
 await p.click('#vgBody #vgTbPp'); await p.click('#vgBody input[data-c="fmt"]'); ok(await p.evaluate(()=>[...document.querySelectorAll('#vgBody thead th')].some(t=>t.textContent==='Format')),'Propriétés : colonne Format');
 await p.click('#vgBody #vgTbFl'); await p.fill('#vgTbQ','PPSPS'); await p.waitForTimeout(100); ok(await p.evaluate(()=>document.querySelectorAll('#vgBody tbody tr').length===1),'Filtre par nom');
 await p.click('#vgBody #vgTbFl');
 /* lot */
 await p.selectOption('#vgLot','Électricité'); await p.waitForTimeout(100);
 ok(await p.evaluate(()=>document.querySelector('#vgFam [data-e="sec"] .vgN').textContent==='1'),'filtre de lot : la sécurité du lot gros œuvre disparaît (PGC général reste)');
 await p.selectOption('#vgLot','');
 /* planning : 4 vues */
 await p.click('#vgFam [data-e="pla"]'); await p.click('#vgPvBtn'); await p.click('.vgPop button[data-i="1"]'); await p.waitForTimeout(150);
 ok(await p.evaluate(()=>document.querySelectorAll('#vgBody .vgBar').length===3),'Gantt : 3 tâches datées réelles');
 await shot(p,'1280-gantt');
 await p.click('#vgPvBtn'); await p.click('.vgPop button[data-i="2"]'); ok(await p.evaluate(()=>document.querySelectorAll('#vgBody .vgNode').length>=3),'Graphe : tâches et dépendances');
 await p.click('#vgPvBtn'); await p.click('.vgPop button[data-i="3"]'); ok(await p.evaluate(()=>/À risque|Dans les temps/.test(document.querySelector('#vgBody').textContent)),'Objectifs : lignes réelles avec état');
 /* budget */
 await p.click('#vgFam [data-e="bud"]'); ok(await p.evaluate(()=>document.querySelectorAll('#vgBody .vgSub').length===4),'budget : 4 choix'); await p.click('#vgBody [data-s="Situation"]');
 ok(await p.evaluate(()=>document.querySelectorAll('#vgBody tbody tr').length===1&&document.querySelector('#vgBody .vgDot').style.background.includes('--vg-ok')),'situations en vert');
 await p.click('#vgBody [data-act="sub-back"]');
 /* Pro / Exe : sur la phase existante */
 ok(await p.evaluate(()=>document.querySelector('#vgPh [data-ph="Exe"]').getAttribute('aria-pressed')==='true'),'interrupteur Exe actif (phase du projet)');
 /* version : fenêtre avec Fermer */
 await p.click('#vgVbtn'); ok(await p.evaluate(()=>document.querySelectorAll('.vgPop .vgVerR').length>=3&&!!document.querySelector('.vgPop .vgPopX')),'historique des versions avec Fermer'); await p.click('.vgPop .vgPopX');
 /* actions → sorties → traitées */
 await p.click('#vgActBtn'); await p.click('.vgPop button[data-i="2"]'); await p.click('#vgFam .vgEnt[data-e="pla"]'); await p.click('#vgFam .vgEnt[data-e="bud"]',{modifiers:['Control']});
 ok(await p.evaluate(()=>document.querySelectorAll('#vgDosChips .vgChip').length===2),'plusieurs éléments choisis possibles');
 await p.fill('#vgDesc','Ajouter un ouvrage : poteau P-204'); await p.keyboard.press('Enter'); await p.waitForSelector('#vgValid:not([hidden])',{timeout:8000});
 ok(await p.evaluate(()=>/Réponse de l’IA à votre demande/.test(document.querySelector('#vgResBox').textContent)&&/Proposition : ajouter le poteau/.test(document.querySelector('#vgView').textContent)),'Sorties : réponse de l’IA (simulée) + demande rappelée');
 ok(await p.evaluate(()=>!document.querySelector('#vgValid').hidden),'Valider / Modifier visibles');
 await p.click('#vgRej'); ok(await p.evaluate(()=>document.querySelector('#vgDesc').value.includes('poteau P-204')),'Modifier : le texte est conservé');
 await p.click('#vgLaunch'); await p.waitForSelector('#vgValid:not([hidden])',{timeout:8000});
 await p.click('#vgExp'); await p.waitForTimeout(100); ok(await p.evaluate(()=>/Bientôt disponible/i.test(document.body.innerText)),'Exporter : Bientôt disponible');
 const avant=await p.evaluate(()=>JSON.stringify([state.documents.length,state.finDocs.length,state.tasks.length,state.ifcImports.length]));
 await p.click('#vgValid'); await p.waitForTimeout(150);
 ok(await p.evaluate(()=>document.querySelector('#vgNbTr').textContent==='1'&&document.querySelectorAll('#vgTrt .vgIt').length===1),'Valider : la demande passe dans Demandes traitées');
 ok(await p.evaluate(a=>JSON.stringify([state.documents.length,state.finDocs.length,state.tasks.length,state.ifcImports.length])===a,avant),'Valider ne modifie ni documents, ni devis, ni tâches, ni maquette');
 ok(await p.evaluate(()=>document.querySelector('#vgNbRec').textContent==='0'&&/Aucune demande reçue/.test(document.querySelector('#vgRec').textContent)),'Demandes reçues : état vide clair');
 /* workflow */
 await p.click('#vgTabs [data-v="wf"]'); ok(await p.evaluate(()=>!document.querySelector('#vgWf').hidden&&document.querySelectorAll('#vgRoot .vgPane.hl').length===1),'Workflow : un cadre en surbrillance'); await p.click('#vgWfNext'); await p.click('#vgWfNext');
 ok(await p.evaluate(()=>document.querySelector('#vgRoot .vgPane.hl').getAttribute('aria-label')==='Sorties'),'Workflow : étape suivante'); await p.click('#vgTabs [data-v="all"]');
 ok(errs.length===0,'0 erreur de page (bureau) : '+errs.slice(0,2).join(' | ')); await p.close();

 /* 2. séparateurs : souris, clavier */
 ({p,errs}=await neuf(1280,900));
 const w1=()=>p.evaluate(()=>document.querySelector('#vgC1').getBoundingClientRect().width);
 const a=await w1(); const sep=await p.evaluate(()=>{ const r=document.querySelector('#vgV1').getBoundingClientRect(); return [r.left+r.width/2,r.top+r.height/2]; });
 await p.mouse.move(sep[0],sep[1]); await p.mouse.down(); await p.mouse.move(sep[0]+60,sep[1],{steps:5}); await p.mouse.up(); const a2=await w1(); ok(a2>a+40,'séparateur vertical : souris ('+Math.round(a)+' → '+Math.round(a2)+')');
 await p.focus('#vgV1'); await p.keyboard.press('ArrowLeft'); const a3=await w1(); ok(a3<a2-10,'séparateur vertical : clavier');
 const hb=()=>p.evaluate(()=>document.querySelector('#vgC2 .vgPb').getBoundingClientRect().height); const h0=await hb(); await p.focus('#vgH2'); await p.keyboard.press('ArrowUp'); ok(await hb()>h0+10,'séparateur horizontal : clavier');
 const tp=await p.evaluate(()=>{ const r=document.querySelector('#vgH3').getBoundingClientRect(); return [r.left+r.width/2,r.top+r.height/2]; });
 const h3=await p.evaluate(()=>document.querySelector('#vgC3 .vgPb').getBoundingClientRect().height);
 await p.mouse.move(tp[0],tp[1]); await p.mouse.down(); await p.mouse.move(tp[0],tp[1]-50,{steps:4}); await p.mouse.up(); ok(await p.evaluate(()=>document.querySelector('#vgC3 .vgPb').getBoundingClientRect().height)>h3+30,'séparateur horizontal : souris');
 await p.reload(); await p.waitForTimeout(1800); await p.evaluate(SEED); await p.evaluate(()=>showPage('vueglobale')); await p.waitForTimeout(300);
 ok(Math.abs(await w1()-a3)<3,'tailles gardées après rechargement');
 ok(errs.length===0,'0 erreur (séparateurs)'); await p.close();

 /* 3. largeurs, clair / sombre : pas de défilement horizontal, cibles ≥ 44 px, 0 erreur */
 for(const th of ['','sombre']) for(const [w,h] of WIDTHS){
  const r=await neuf(w,h,th); const q=r.p;
  ok(await sansDefil(q),w+'×'+h+(th?' sombre':'')+' : pas de défilement horizontal');
  const big=await bornes(q); ok(big.length===0,w+'×'+h+(th?' sombre':'')+' : cibles ≥ 44 px ('+big.slice(0,4).join(', ')+')');
  const box=await q.evaluate(()=>{ const bad=[]; document.querySelectorAll('#vgRoot .vgPane').forEach(e=>{ const r=e.getBoundingClientRect(); if(r.width<150||r.height<100) bad.push(e.getAttribute('aria-label')+' '+Math.round(r.width)+'x'+Math.round(r.height)); }); return bad; }); ok(box.length===0,w+'×'+h+' : cadres de taille utile ('+box.join(', ')+')');
  await q.click('#vgWhere'); await q.waitForTimeout(350);
  if(w>1060){ const hit=await q.evaluate(()=>{ const bad=[]; document.querySelectorAll('#vgRoot [role=separator]').forEach(e=>{ const r=e.getBoundingClientRect(), v=e.getAttribute('aria-orientation')==='vertical', cx=r.left+r.width/2, cy=r.top+r.height/2; const dx=v?20:0, dy=v?0:20; [[cx-dx,cy-dy],[cx+dx,cy+dy]].forEach(pt=>{ const t=document.elementFromPoint(pt[0],pt[1]); if(t!==e&&t&&t.closest('#vgRoot')) bad.push(e.id); /* les boutons flottants de l'application (annuler, notifications) peuvent couvrir un bord : hors Vue globale */ }); }); return bad; }); ok(hit.length===0,w+'×'+h+' : séparateurs saisissables sur 44 px ('+hit.join(',')+')'); }
  /* stabilité : positions identiques avant/après un menu et un changement d'entrée */
  const pos0=await q.evaluate(()=>[...document.querySelectorAll('#vgRoot .vgPane')].map(e=>{ const r=e.getBoundingClientRect(); return [Math.round(r.left),Math.round(r.top+window.pageYOffset),Math.round(r.width),Math.round(r.height)].join(','); }).join('|'));
  await q.click('#vgFam [data-e="sec"]'); await q.click('#vgFam [data-e="mai"]'); await q.click('#vgActBtn'); await q.keyboard.press('Escape');
  const pos1=await q.evaluate(()=>[...document.querySelectorAll('#vgRoot .vgPane')].map(e=>{ const r=e.getBoundingClientRect(); return [Math.round(r.left),Math.round(r.top+window.pageYOffset),Math.round(r.width),Math.round(r.height)].join(','); }).join('|'));
  ok(pos0===pos1,w+'×'+h+' : cadres immobiles après menus et changement d’entrée');
  if(w===820||w===390||w===1180||(w===360&&!th)||(w===844&&!th)) await shot(q,w+'x'+h+(th?'-sombre':''));
  if(w===390||w===1180){ await q.click('#vgFam [data-e="bud"]'); await q.click('#vgBody [data-s="Devis"]'); await shot(q,w+'-budget'+(th?'-sombre':'')); await q.click('#vgFam [data-e="mai"]'); }
  ok(r.errs.length===0,w+'×'+h+' : 0 erreur de page '+r.errs.slice(0,2).join('|')); await q.close();
 }

 /* 4. sans maquette : message clair + bouton existant */
 ({p,errs}=await neuf(1100,860,'',false));
 await p.evaluate(()=>{ state.ifcImports=[]; state.ged=[]; if(window.vueGlobale) showPage('vueglobale'); document.querySelector('#vgFam [data-e="mai"]').click(); }); await p.waitForTimeout(200);
 ok(await p.evaluate(()=>/Aucune maquette/.test(document.querySelector('#vgBody').textContent)&&!document.querySelector('#vgBody [data-act="lire-maq"]')&&/Déposer/.test(document.querySelector('#vgBody').textContent)),'sans maquette : message « Aucune maquette » + renvoi vers « Déposer » (pas de dépôt depuis le centre)');
 ok(await p.evaluate(()=>/Aucun intervenant|Aucune demande reçue/.test(document.body.innerText)),'états vides clairs');
 await shot(p,'sans-maquette');
 ok(errs.length===0,'0 erreur (sans maquette) '+errs.join('|')); await p.close();


 /* 5. Déposer (cadre Entrée) : fenêtre en 5 étapes, lot obligatoire, compteurs et version mis à jour */
 const PDF1=Buffer.from('%PDF-1.3\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count 1/Kids[3 0 R]>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');
 const fich=(name,type,buf)=>({name,mimeType:type,buffer:buf||PDF1});
 const choisir=async(p,f)=>{ const [fc]=await Promise.all([p.waitForEvent('filechooser',{timeout:5000}),p.click('#vgDep')]); await fc.setFiles(f); await p.waitForSelector('#vgDlg .vgDlgC',{timeout:5000}); };
 const dx=(p,a,v)=>p.click('#vgDlg [data-dx="'+a+'"]'+(v!==undefined?'[data-v="'+v+'"]':''));
 const pj=p=>p.evaluate(()=>{ const b=document.querySelector('#vgDlg [data-dx="prj"][aria-pressed="true"]')||document.querySelector('#vgDlg [data-dx="prj"]'); return b.dataset.v; });
 const etape=p=>p.evaluate(()=>(document.querySelector('#vgDlg .vgDlgH small')||{}).textContent||'');
 const cnt=(p,e)=>p.evaluate(e=>+document.querySelector('#vgFam [data-e="'+e+'"] .vgN').textContent,e);
 ({p,errs}=await neuf(1100,860));
 ok(await p.evaluate(()=>{ const t=document.querySelector('#vgC1 .vgTag'), ph=t.querySelector('#vgPh'), d=t.querySelector('#vgDep'); return !!d&&/Déposer/.test(d.textContent)&&ph.nextElementSibling===d&&d.getBoundingClientRect().height>=44; }),'bouton « Déposer » juste après Pro / Exe, ≥ 44 px');
 ok(await p.evaluate(()=>document.querySelector('#vgPh').nextElementSibling===document.querySelector('#vgDep')),'« Déposer » placé juste après l’interrupteur Pro / Exe');
 { const q2=(await neuf(1920,900)); ok(await q2.p.evaluate(()=>{ const d=document.querySelector('#vgDep').getBoundingClientRect(), e=document.querySelector('#vgPh [data-ph="Exe"]').getBoundingClientRect(), v=document.querySelector('#vgVbtn').getBoundingClientRect(); return Math.abs(d.top-e.top)<6&&Math.abs(v.top-e.top)<6&&d.left>=e.right-1&&v.left>=d.right; }),'colonne large : Pro / Exe, Déposer et le badge V sur la même ligne'); await q2.p.close(); }
 const t0=await cnt(p,'tec'), v0=await p.evaluate(()=>document.querySelector('#vgVbtn').textContent);
 await choisir(p,fich('cctp-lot-gros-oeuvre.pdf','application/pdf'));
 ok(/1 sur 6/.test(await etape(p)),'étape 1 sur 6 : fichier'); ok(await p.evaluate(()=>/cctp-lot-gros-oeuvre\.pdf/.test(document.querySelector('#vgDlg').textContent)),'étape 1 : nom du fichier');
 ok(await p.evaluate(()=>!!document.querySelector('#vgDlg [data-dx="close"]')),'Fermer à l’étape 1'); await dx(p,'next'); await dx(p,'prj',await pj(p));
 ok(/3 sur 6/.test(await etape(p))&&await p.evaluate(()=>document.querySelectorAll('#vgDlg [data-dx="ent"]').length===6),'étape 2 : six types d’entrée');
 ok(await p.evaluate(()=>[...document.querySelectorAll('#vgDlg [data-dx="ent"]')].map(b=>b.textContent.trim()).join('|')==='Administratif|Maquette|Sécurité|Planning|Pièces techniques|Budget'),'étape 2 : organigramme, maquette, sécurité, planning, pièces techniques, budget');
 await dx(p,'ent','tec');
 ok(/4 sur 6/.test(await etape(p))&&await p.evaluate(()=>[...document.querySelectorAll('#vgDlg [data-dx="typ"]')].some(b=>/^CCTP/.test(b.textContent.trim()))&&[...document.querySelectorAll('#vgDlg [data-dx="typ"]')].some(b=>/Note de calcul/.test(b.textContent))),'étape 3 : types existants (CCTP, note de calcul…)');
 await dx(p,'typ','CCTP'); ok(/5 sur 6/.test(await etape(p)),'étape 4 : lot');
 await dx(p,'lot',''); ok(/5 sur 6/.test(await etape(p))&&await p.evaluate(()=>/lot est obligatoire|Choisissez un lot/.test(document.querySelector('#vgDlg [role=alert]').textContent)),'CCTP sans lot : refusé avec message, on reste à l’étape 4');
 ok(await p.evaluate(()=>(state.ged||[]).every(g=>g.nom!=='cctp-lot-gros-oeuvre')),'rien n’est enregistré sans lot');
 await dx(p,'prev'); ok(/4 sur 6/.test(await etape(p)),'Précédent revient à l’étape 3'); await dx(p,'typ','CCTP');
 await dx(p,'lot','Gros œuvre'); ok(/6 sur 6/.test(await etape(p))&&await p.evaluate(()=>/Gros œuvre/.test(document.querySelector('#vgDlg .vgRecap').textContent)&&/CCTP/.test(document.querySelector('#vgDlg .vgRecap').textContent)),'confirmation : récapitulatif');
 await dx(p,'ok'); await p.waitForFunction(()=>document.querySelector('#vgDlg .vgDlgOk'),null,{timeout:20000});
 ok(await cnt(p,'tec')===t0+1,'compteur Pièces techniques +1 tout de suite ('+t0+' → '+await cnt(p,'tec')+')');
 ok(await p.evaluate(()=>state.ged.some(g=>g.nom==='cctp-lot-gros-oeuvre'&&g.sousType==='CCTP'&&(g.lots||[])[0]==='Gros œuvre')),'enregistré dans la bibliothèque (ged) avec le lot et le sous-type CCTP');
 const v1=await p.evaluate(()=>document.querySelector('#vgVbtn').textContent); ok(v1!==v0&&/^V\d+$/.test(v1),'badge de version avancé : '+v0+' → '+v1);
 ok(await p.evaluate(()=>/Dernière modification : Ajout de « cctp-lot-gros-oeuvre/.test((document.querySelector('#vgVbtn').getAttribute('data-tip')||'')+(document.querySelector('#vgFam [data-e="tec"] .vgVt')||{getAttribute(){return '';}}).getAttribute('data-tip'))||/cctp-lot-gros-oeuvre/.test(document.querySelector('#vgFam [data-e="tec"] .vgVt').getAttribute('data-tip'))),'infobulle de modification');
 await dx(p,'close'); ok(await p.evaluate(()=>!document.getElementById('vgDlg')),'Fermer ferme la fenêtre');
 /* sécurité : tous les lots permis ; organigramme : pièce « Organigramme » ; maquette : IFC seulement */
 const s0=await cnt(p,'sec'); await choisir(p,fich('pgc.pdf','application/pdf')); await dx(p,'next'); await dx(p,'prj',await pj(p)); await dx(p,'ent','sec'); await dx(p,'typ','PGC'); await dx(p,'lot',''); ok(/6 sur 6/.test(await etape(p)),'sécurité PGC : « Tous les lots » accepté'); await dx(p,'ok'); await p.waitForFunction(()=>document.querySelector('#vgDlg .vgDlgOk'),null,{timeout:20000}); ok(await cnt(p,'sec')===s0+1,'compteur Sécurité +1'); await dx(p,'close');
 await choisir(p,fich('organigramme-chantier.pdf','application/pdf')); await dx(p,'next'); await dx(p,'prj',await pj(p)); await dx(p,'ent','org'); await dx(p,'typ','Organigramme'); await dx(p,'lot',''); await dx(p,'ok'); await p.waitForFunction(()=>document.querySelector('#vgDlg .vgDlgOk'),null,{timeout:20000});
 ok(await p.evaluate(()=>state.ged.some(g=>g.type==='Organigramme')&&/1 pièce/.test(document.querySelector('#vgFam [data-e="org"]').textContent)),'organigramme : pièce « Organigramme » enregistrée et comptée'); await dx(p,'close');
 await choisir(p,fich('plan.pdf','application/pdf')); await dx(p,'next'); await dx(p,'prj',await pj(p)); await dx(p,'ent','mai'); ok(/3 sur 6/.test(await etape(p))&&await p.evaluate(()=>/fichier IFC/.test(document.querySelector('#vgDlg [role=alert]').textContent)),'maquette avec un PDF : refusé (IFC seulement)'); await dx(p,'close');
 /* dépôt réel d'une maquette : ici page ouverte en file:// (pas de lecture en arrière-plan possible) et fichier non lisible : refus clair, rien d'enregistré. La lecture réelle est testée dans tests/vg-ifc.e2e.js */
 await choisir(p,fich('batiment.ifc','application/octet-stream',Buffer.from('ISO-10303-21;\nEND-ISO-10303-21;\n'))); await dx(p,'next'); await dx(p,'prj',await pj(p)); await dx(p,'ent','org'); ok(await p.evaluate(()=>/maquette/i.test(document.querySelector('#vgDlg [role=alert]').textContent)),'fichier IFC hors « Maquette » : refusé'); await dx(p,'ent','mai'); await dx(p,'typ','Maquette IFC'); await dx(p,'lot',''); await dx(p,'ok'); await dx(p,'mq-oui'); await p.waitForFunction(()=>document.querySelector('#vgDlg [role=alert], #vgDlg .vgDlgOk'),null,{timeout:30000}); await p.waitForTimeout(400);
 ok(await p.evaluate(()=>!!document.querySelector('#vgDlg [role=alert]')&&(state.ifcImports||[]).length===1&&!state.ged.some(g=>g.nom==='batiment')),'maquette illisible : refusée avec un message, rien d’enregistré'); await dx(p,'close');
 /* annulation de l'explorateur : rien */
 await p.evaluate(()=>{ const o=HTMLInputElement.prototype.click; HTMLInputElement.prototype.click=function(){ if(this.type==='file'){ const i=this; setTimeout(()=>i.dispatchEvent(new Event('cancel')),20); return; } return o.apply(this,arguments); }; }); await p.click('#vgDep'); await p.waitForTimeout(150); ok(await p.evaluate(()=>!document.getElementById('vgDlg')),'explorateur annulé : aucune fenêtre');
 ok(errs.length===0,'dépôt : 0 erreur de page '+errs.slice(0,2).join('|')); await p.close();

 /* 6. largeurs et thèmes : fenêtre de dépôt sans défilement horizontal, cibles ≥ 44 px, Fermer visible */
 for(const th of ['','sombre']) for(const [w,h] of WIDTHS){
  const r=await neuf(w,h,th); const q=r.p;
  await choisir(q,fich('plan-rdc.pdf','application/pdf')); await dx(q,'next'); await dx(q,'prj',await pj(q)); await dx(q,'ent','tec'); await dx(q,'typ','Plan de repérage');
  const mesure=async lab=>{ const m=await q.evaluate(()=>{ const c=document.querySelector('#vgDlg .vgDlgC').getBoundingClientRect(); const bs=[...document.querySelectorAll('#vgDlg button')].filter(b=>b.getBoundingClientRect().width>0); return {sw:document.documentElement.scrollWidth,iw:innerWidth,dw:document.querySelector('#vgDlg').scrollWidth,cw:Math.round(c.width),cl:Math.round(c.left),cr:Math.round(c.right),petit:bs.filter(b=>b.getBoundingClientRect().height<43.5||b.getBoundingClientRect().width<43.5).map(b=>b.textContent.trim().slice(0,20)),fermer:!!document.querySelector('#vgDlg [data-dx="close"]')}; });
   ok(m.sw<=m.iw&&m.dw<=m.iw&&m.cl>=0&&m.cr<=m.iw,w+'×'+h+(th?' sombre':'')+' '+lab+' : pas de défilement horizontal ('+m.sw+'/'+m.iw+')'); ok(m.petit.length===0,w+'×'+h+' '+lab+' : cibles ≥ 44 px '+m.petit.join(',')); ok(m.fermer,w+' '+lab+' : Fermer présent'); };
  await mesure('étape 4 (lots)'); if(w===390||w===1180||w===844) await shot(q,'depot-'+w+'x'+h+(th?'-sombre':''));
  await dx(q,'lot','Gros œuvre'); await mesure('étape 5'); await dx(q,'close');
  const pg=await q.evaluate(()=>({sw:document.documentElement.scrollWidth,iw:innerWidth})); ok(pg.sw<=pg.iw,w+'×'+h+' page : bouton « Déposer » sans défilement horizontal ('+pg.sw+'/'+pg.iw+')');
  ok(r.errs.length===0,w+'×'+h+' dépôt : 0 erreur '+r.errs.slice(0,2).join('|')); await q.close();
 }

 await b.close(); console.log(bad?('ÉCHECS : '+bad+' / '+n):('Vue globale : '+n+' contrôles verts')); process.exit(bad?1:0);
})();
