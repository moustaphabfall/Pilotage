/* Test navigateur : suppressions (documents du projet, ouvrages, lignes GED, nettoyage des liens, persistance, retour d'une ligne recréée seule). Base simulée, aucun réseau.
   Lancer : node tests/suppression.e2e.js   (nécessite playwright et chromium) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+(process.env.INDEX||path.join(__dirname,'..','index.html')); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(w){
  const p=await (await b.newContext({viewport:{width:w,height:900}})).newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(URL_); await p.waitForTimeout(1300);
  await p.evaluate(()=>{
   state.projet={nom:'JO'}; state.niveaux=['RDC']; state.lotsProjet=(state.lotsProjet||[]).concat([{id:'LCET',nom:'Électricité CET',famille:'CET'}]); state.metiers=[{id:'m1',nom:'Gros œuvre'}];
   state.documents=[]; for(let i=1;i<=12;i++) state.documents.push({id:'D'+i,nom:'Doc '+i,docType:'Plan',niveau:'RDC',indice:'A',etat:'aemettre',date:'',fichier:'',taille:0});
   state.tasks=[{id:'T1',quoi:'Mur',niveau:'RDC',metierId:'m1',etat:'afaire',dependances:[]},{id:'T2',quoi:'Dalle',niveau:'RDC',metierId:'m1',etat:'afaire',dependances:['T1']},{id:'T3',quoi:'Poteau',niveau:'RDC',metierId:'m1',etat:'afaire'}];
   state.interlocuteurs=[{id:'I1',nom:'Martin',taches:[{taskId:'T1'},{taskId:'T3'}]}];
   state.documents[0].ouvrageTaskId='T1';
   state.planG={exe:{cfg:{node:46,len:220},nodes:[{id:'N1',ref:{kind:'task',id:'T1'},action:'',x:100,y:100},{id:'N2',ref:{kind:'task',id:'T3'},action:'',x:400,y:100}],arcs:[{id:'A1',ref:{kind:'task',id:'T1'},action:'',from:'N1',to:'N2'}]}};
   persist(); renderAll();
   window.__ouvre=()=>{ window.__dbRender(); const d=document.getElementById('pjDb')||document.body.appendChild(document.createElement('div')); window.pjOpenLib(); d.classList.add('on'); window.__dbRender(); };
  });
  await p.waitForTimeout(1200);
  return {p,errs};
 }
 const mode=async(p,m)=>{ await p.evaluate(m=>{ window.pjOpenLib(); const d=document.getElementById('pjDb'); d.classList.add('on'); document.body.classList.add('pj-db-on'); window.__dbRender(); const b=d.querySelector('[data-mode="'+m+'"]'); if(b) b.click(); window.__dbRender(); },m); await p.waitForTimeout(400); };
 const confirmer=async p=>{ await p.waitForTimeout(150); const o=await p.evaluate(()=>{ const e=document.getElementById('miniPromptOverlay'); return e&&e.style.display!=='none'?document.getElementById('miniPromptMsg').textContent:null; }); if(o!==null) await p.evaluate(()=>document.getElementById('miniPromptOkBtn').click()); await p.waitForTimeout(400); return o; };
 for(const w of [1100,390]){
  const {p,errs}=await neuf(w);
  await mode(p,'etude');
  const nb0=await p.evaluate(()=>document.querySelectorAll('#pjDb tbody tr[data-did]').length);
  ok(nb0>=12,'liste des documents affichée ('+w+')');
  /* une ligne */
  await p.evaluate(()=>{ document.querySelector('#pjDb tbody tr[data-did="D3"] .pjd-ck').click(); }); await p.waitForTimeout(250);
  ok(await p.evaluate(()=>!!document.querySelector('.pjd-selbar [data-seld]')),'barre de sélection avec Supprimer ('+w+')');
  const bb=await p.evaluate(()=>{ const r=document.querySelector('.pjd-selbar [data-seld]').getBoundingClientRect(); const e=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2); return {vis:r.width>0&&r.height>0,top:!!e&&!!e.closest('[data-seld]')}; });
  ok(bb.vis&&bb.top,'bouton Supprimer visible et cliquable ('+w+') '+JSON.stringify(bb));
  await p.evaluate(()=>document.querySelector('.pjd-selbar [data-seld]').click());
  const msg=await confirmer(p); ok(/Supprimer 1 ligne/.test(msg||''),'confirmation claire ('+w+')');
  ok(await p.evaluate(()=>!state.documents.some(d=>d.id==='D3')),'une ligne supprimée de l’état ('+w+')');
  ok(await p.evaluate(()=>!document.querySelector('#pjDb tbody tr[data-did="D3"]')),'ligne disparue de la liste ('+w+')');
  ok(await p.evaluate(()=>/1 supprimé/.test((document.getElementById('notifLayer')||{}).textContent||'')),'message « 1 supprimé » ('+w+')');
  /* une ligne attendue créée par l'application ne revient pas */
  const auto=await p.evaluate(()=>{ const a=state.documents.find(d=>d.auto&&!d.fichier&&d.docType&&d.docType!=='Perspective'&&d.docType!=='Plan d’étage'); return a?{id:a.id,t:a.docType,n:a.niveau||'',d:a.discipline||''}:null; });
  ok(!!auto,'il existe un document attendu créé par l’application ('+w+')');
  if(auto){ await p.evaluate(id=>{ const c=document.querySelector('#pjDb tbody tr[data-did="'+id+'"] .pjd-ck'); c&&c.click(); },auto.id); await p.waitForTimeout(200); await p.evaluate(()=>document.querySelector('.pjd-selbar [data-seld]').click()); await confirmer(p);
   await mode(p,'etude'); await p.evaluate(()=>{ window.__dbRender(); }); await p.waitForTimeout(300);
   ok(await p.evaluate(a=>!state.documents.some(d=>d.docType===a.t&&(d.niveau||'')===a.n&&String(d.discipline||'').toLowerCase().trim()===a.d.toLowerCase().trim()),auto),'un document attendu supprimé ne revient pas ('+w+')'); }
  /* plusieurs lignes, filtre actif : seules les lignes cochées sont supprimées */
  await p.evaluate(()=>{ ['D4','D5'].forEach(id=>{ const c=document.querySelector('#pjDb tbody tr[data-did="'+id+'"] .pjd-ck'); c&&c.click(); }); }); await p.waitForTimeout(250);
  await p.evaluate(()=>document.querySelector('.pjd-selbar [data-seld]').click()); const m2=await confirmer(p); ok(/Supprimer 2 lignes/.test(m2||''),'confirmation pour deux lignes ('+w+')');
  ok(await p.evaluate(()=>!state.documents.some(d=>d.id==='D4'||d.id==='D5')&&state.documents.some(d=>d.id==='D6')),'deux lignes supprimées, les autres intactes ('+w+')');
  /* beaucoup de lignes : avertissement */
  await p.evaluate(()=>{ [...document.querySelectorAll('#pjDb tbody tr[data-did] .pjd-ck')].forEach(c=>c.click()); }); await p.waitForTimeout(300);
  await p.evaluate(()=>document.querySelector('.pjd-selbar [data-seld]').click()); const m3=await confirmer(p); ok(/beaucoup de données/.test(m3||''),'beaucoup de lignes : avertissement « confirmez » ('+w+')');
  ok(await p.evaluate(()=>state.documents.filter(d=>!d.planning).length===0||state.documents.every(d=>d.planning)),'toutes les lignes supprimées (le planning reste) ('+w+')');
  /* persistance après rechargement */
  await p.evaluate(()=>{ persistFlush(); }); await p.waitForTimeout(300);
  await p.reload(); await p.waitForTimeout(1500);
  ok(await p.evaluate(()=>!(state.documents||[]).some(d=>d.id==='D6'||d.id==='D3')),'la suppression persiste après rechargement ('+w+')');
  ok(errs.length===0,'aucune erreur de page ('+w+') : '+errs.join('|'));
  await p.context().close();
 }
 /* ouvrages : nettoyage des liens, annulation possible */
 { const {p,errs}=await neuf(1100); await mode(p,'exe');
  ok(await p.evaluate(()=>document.querySelectorAll('#pjDb tbody tr[data-id]').length>=3),'liste des ouvrages affichée');
  await p.evaluate(()=>{ document.querySelector('#pjDb tbody tr[data-id="T1"] .pjd-ck').click(); }); await p.waitForTimeout(250);
  await p.evaluate(()=>document.querySelector('.pjd-selbar [data-seldel]').click()); const m=await confirmer(p); ok(/Supprimer 1 ouvrage/.test(m||''),'ouvrage : confirmation');
  const r=await p.evaluate(()=>({tache:!state.tasks.some(t=>t.id==='T1'),dep:!(state.tasks.find(t=>t.id==='T2').dependances||[]).includes('T1'),inter:!state.interlocuteurs[0].taches.some(x=>x.taskId==='T1'),doc:state.documents.find(d=>d.id==='D1').ouvrageTaskId==='',graphe:!state.planG.exe.nodes.some(x=>x.ref.id==='T1')&&!state.planG.exe.arcs.some(a=>a.ref.id==='T1'),autre:state.tasks.some(t=>t.id==='T3')&&state.planG.exe.nodes.some(x=>x.ref.id==='T3'),toast:/1 ouvrage supprimé/.test((document.getElementById('notifLayer')||{}).textContent||'')}));
  ok(r.tache&&r.autre,'ouvrage supprimé, les autres intacts'); ok(r.dep,'dépendances nettoyées'); ok(r.inter,'interlocuteurs nettoyés'); ok(r.doc,'document lié nettoyé'); ok(r.graphe,'graphe du planning nettoyé'); ok(r.toast,'message « 1 ouvrage supprimé »');
  await p.evaluate(()=>{ window.pgSupprOuvrages(['T2']); }); ok(await p.evaluate(()=>!state.tasks.some(t=>t.id==='T2')),'suppression directe d’un ouvrage');
  /* ligne de plan dans la GED : ne revient pas */
  await p.evaluate(()=>{ state.ged=[]; if(!state.plans[0]) state.plans.push({id:'PL-RDC',nom:'Plan RDC',niveau:'RDC',w:800,h:400}); state.plans[0].niveau='RDC'; gedSyncPlans(); }); const g1=await p.evaluate(()=>state.ged.length); ok(g1>=1,'une ligne de plan existe dans la GED');
  await p.evaluate(()=>{ const id=state.ged[0].id; gedDel(id); }); await confirmer(p);
  await p.evaluate(()=>{ gedSyncPlans(); }); ok(await p.evaluate(()=>state.ged.length===0),'ligne de plan supprimée : elle ne revient pas');
  ok(errs.length===0,'aucune erreur de page (ouvrages) : '+errs.join('|')); await p.context().close(); }
 /* autres suppressions : confirmation, effet réel, liens nettoyés */
 { const {p,errs}=await neuf(1100);
  await p.evaluate(()=>{ state.entreprises=['ACME']; state.interlocuteurs=[{id:'I1',nom:'Martin',entreprise:'ACME',taches:[{taskId:'T1'}]},{id:'I2',nom:'Durand',entreprise:'ACME'}]; state.zoneFamilles=state.zoneFamilles||[]; state.objets=[]; state.zonesChantier=state.zonesChantier||[]; state.ged=[{id:'GPL-RDC',planId:'PL-RDC',niveau:'RDC',type:'Plan de repérage',nom:'RDC'}]; state.cloisons=[{id:'C1',nom:'Mur A',taskId:'T3',pts:[[0,0],[1,1]]}]; state.rex=[{id:'R1',titre:'x'}]; state.cautions=[{id:'CA1'}]; persist(); });
  const tester=async(lib,appel,verif)=>{ await p.evaluate(appel); const m=await confirmer(p); ok(m!==null,lib+' : une confirmation s’affiche'); ok(await p.evaluate(verif),lib+' : effet réel'); };
  await tester('interlocuteur',()=>deleteInterloc('I2'),()=>!state.interlocuteurs.some(i=>i.id==='I2')&&state.interlocuteurs.some(i=>i.id==='I1'));
  await tester('entreprise',()=>deleteEntreprise(0),()=>state.entreprises.length===0&&state.interlocuteurs.every(i=>i.entreprise===''));
  await tester('métier',()=>{ try{ deleteMetier('m1'); }catch(e){} },()=>!state.metiers.some(m=>m.id==='m1'));
  await tester('cloison et son ouvrage',()=>cloisonRemove&&cloDelAsk(['C1']),()=>!state.cloisons.some(c=>c.id==='C1')&&!state.tasks.some(t=>t.id==='T3')&&!state.interlocuteurs.some(i=>(i.taches||[]).some(x=>x.taskId==='T3')));
  ok(await p.evaluate(()=>!(state.plans||[]).some(x=>x.id==='PL-RDC'&&!x.src&&!x.fichier)),'plus de plan par défaut vide créé automatiquement'); await p.evaluate(()=>document.getElementById('miniPromptOkBtn').click());
  await p.evaluate(()=>{ state.plans.push({id:'PL-2',nom:'Plan 2',niveau:'RDC',w:800,h:400,src:''}); state.ged.push({id:'GPL-2',planId:'PL-2',niveau:'RDC',type:'Plan de repérage',nom:'Plan 2'}); persist(); });
  await tester('plan et sa ligne de documents',()=>{ planSel='PL-2'; planDelete(); },()=>!state.plans.some(x=>x.id==='PL-2')&&!state.ged.some(r=>r.planId==='PL-2'));
  await tester('REX',()=>rexDelete('R1'),()=>!state.rex.some(r=>r.id==='R1'));
  await tester('caution',()=>cauDelete('CA1'),()=>!state.cautions.some(c=>c.id==='CA1'));
  await tester('ouvrage depuis le plan',()=>rtDelPin('T2'),()=>!state.tasks.some(t=>t.id==='T2'));
  ok(errs.length===0,'aucune erreur de page (autres suppressions) : '+errs.join('|')); await p.context().close(); }
 await b.close();
 console.log(bad?('ECHECS : '+bad+' / '+n):('tous verts ('+n+')')); process.exit(bad?1:0);
})();
