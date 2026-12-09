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
 ok(await p.evaluate(()=>document.querySelectorAll('#vgBody .vgFold').length===2&&[...document.querySelectorAll('#vgBody .vgFoldB')].every(x=>x.hidden)),'organigramme : sections pliées par défaut');
 await p.click('#vgBody [data-foldall="1"]'); ok(await p.evaluate(()=>[...document.querySelectorAll('#vgBody .vgFoldB')].every(x=>!x.hidden)&&document.body.innerText.includes('Awa Diop')&&document.body.innerText.includes('À attribuer')),'Tout déplier : intervenants et lots réels');
 await p.click('#vgBody [data-foldall="0"]'); ok(await p.evaluate(()=>[...document.querySelectorAll('#vgBody .vgFoldB')].every(x=>x.hidden)),'Tout replier');
 /* documents */
 await p.click('#vgFam [data-e="sec"]'); await p.waitForTimeout(150);
 ok(await p.evaluate(()=>document.querySelectorAll('#vgBody tbody tr').length===2),'sécurité : 2 documents réels');
 await p.click('#vgBody tbody tr:nth-child(2)'); ok(await p.evaluate(()=>/PPSPS/.test(document.querySelector('#vgBody .vgPaper').textContent)||/PGC/.test(document.querySelector('#vgBody .vgPaper').textContent)),'lecteur : fiche du document choisi');
 ok(await p.evaluate(()=>!document.body.innerText.includes('Déposer')),'aucun dépôt dans le centre');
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
 await p.click('#vgActBtn'); await p.click('.vgPop button[data-i="2"]'); await p.click('#vgDom [data-d="B"]');
 ok(await p.evaluate(()=>document.querySelectorAll('#vgDom [aria-pressed=true]').length===2),'plusieurs domaines possibles');
 await p.fill('#vgDesc','Ajouter un ouvrage : poteau P-204'); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
 ok(await p.evaluate(()=>/bientôt disponible/i.test(document.querySelector('#vgResBox').textContent)&&document.querySelector('#vgResBox').textContent.includes('poteau P-204')),'Sorties : récapitulatif + « Réponse de l’IA : bientôt disponible »');
 ok(await p.evaluate(()=>!document.querySelector('#vgValid').hidden),'Valider / Modifier visibles');
 await p.click('#vgRej'); ok(await p.evaluate(()=>document.querySelector('#vgDesc').value.includes('poteau P-204')),'Modifier : le texte est conservé');
 await p.click('#vgLaunch'); await p.waitForTimeout(100);
 const avant=await p.evaluate(()=>JSON.stringify([state.documents.length,state.finDocs.length,state.tasks.length,state.ifcImports.length]));
 await p.click('#vgValid'); await p.waitForTimeout(150);
 ok(await p.evaluate(()=>document.querySelector('#vgNbTr').textContent==='1'&&document.querySelectorAll('#vgTrt .vgIt').length===1),'Valider : la demande passe dans Demandes traitées');
 ok(await p.evaluate(a=>JSON.stringify([state.documents.length,state.finDocs.length,state.tasks.length,state.ifcImports.length])===a,avant),'Valider ne modifie ni documents, ni devis, ni tâches, ni maquette');
 ok(await p.evaluate(()=>document.querySelector('#vgNbRec').textContent==='0'&&/Aucune demande reçue/.test(document.querySelector('#vgRec').textContent)),'Demandes reçues : état vide clair');
 await p.click('#vgExp'); await p.waitForTimeout(100); ok(await p.evaluate(()=>/Bientôt disponible/i.test(document.body.innerText)),'Exporter : Bientôt disponible');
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
 ok(await p.evaluate(()=>/Aucune maquette/.test(document.querySelector('#vgBody').textContent)&&!!document.querySelector('#vgBody [data-act="lire-maq"]')),'sans maquette : message « Aucune maquette » + « Lire une maquette »');
 ok(await p.evaluate(()=>/Aucun intervenant|Aucune demande reçue/.test(document.body.innerText)),'états vides clairs');
 await shot(p,'sans-maquette');
 ok(errs.length===0,'0 erreur (sans maquette) '+errs.join('|')); await p.close();

 await b.close(); console.log(bad?('ÉCHECS : '+bad+' / '+n):('Vue globale : '+n+' contrôles verts')); process.exit(bad?1:0);
})();
