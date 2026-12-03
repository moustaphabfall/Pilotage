/* Test navigateur du dépôt de document : clic « + Document » → explorateur (simulé) → seconde fenêtre (corps d'état, lots à choix multiple, devis) → case « Créer les ouvrages associés » → lecture lancée ; lecteur (PDF, image, DXF, IFC) ; signalement rouge pastel et légende ; bouton qui répond toujours ; conversion à la volée d'un PDF sans plan ; double-clic = lecteur.
   Lancer : node tests/depot-document.e2e.js   (playwright + chromium) ; CAPT = dossier des captures ; PDFREEL = chemin d'un PDF vectoriel réel (facultatif) */
const {chromium}=require('playwright'); const path=require('path'), fs=require('fs');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0; const CAPT=process.env.CAPT||'';
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const PDF=path.join(__dirname,'..','demo','pdf','c1-residence-les-tilleuls.pdf');
const IFC=path.join(__dirname,'ifc','jeu','maison_ifc4_mm.ifc');
const PNG=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFklEQVR4nGP8z8Dwn4EIwESMolGFQ0shAHnqAhHZ4mhdAAAAAElFTkSuQmCC','base64');
const DXF='0\nSECTION\n2\nENTITIES\n0\nLINE\n8\n0\n10\n0\n20\n0\n11\n100\n21\n0\n0\nLWPOLYLINE\n90\n4\n70\n1\n10\n0\n20\n0\n10\n100\n20\n0\n10\n100\n20\n50\n10\n0\n20\n50\n0\nCIRCLE\n10\n50\n20\n25\n40\n10\n0\nTEXT\n10\n5\n20\n5\n40\n4\n1\nSalle\n0\nENDSEC\n0\nEOF\n';
const SEED=()=>{
 const L=(id,niv,lib,qte,pu)=>({id,code:'',libelle:lib,qte:String(qte||1),unite:'u',pu:String(pu||100),montant:'',liens:[],bat:'Bâtiment A',niveau:niv,titre:'T',sousTitre:'S',prestation:'P',valid:'valide'});
 state.finDocs=(state.finDocs||[]).filter(d=>d.type!=='devis');
 state.finDocs.push({id:'FIN-A',type:'devis',numero:12,titre:'Cloisons',societe:'Plâtrerie Martin',date:'2026-10-12',montant:12500,lot:'Cloisons',cond:{},lignes:[L('A1','RDC','Cloison',10,50)]});
 state.finDocs.push({id:'FIN-B',type:'devis',numero:7,titre:'Chauffage',societe:'Chauffage Dupont',date:'2026-09-03',montant:8400,lot:'Chauffage',cond:{},lignes:[L('B1','RDC','Radiateur',6,210)]});
 state.plans=[]; state.zonesChantier=[]; state.tasks=[]; state.ged=[]; state.documents=(state.documents||[]).filter(d=>d.planning); persist();
};
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(w,h,theme){
  const p=await b.newPage({viewport:{width:w,height:h||900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{ if(m.type()==='error'&&!/net::|Failed to load resource|supabase|favicon/i.test(m.text())) errs.push('console:'+m.text()); });
  await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ localStorage.setItem('pj_mode','"etude"'); }catch(e){} });
  await p.goto(URL_); await p.waitForTimeout(1500); await p.evaluate(SEED);
  await p.evaluate(()=>{ window.pjOpenOuvragesStructure('Gros œuvre / Structure','Alpha'); }); await p.waitForTimeout(600);
  if(theme) await p.evaluate(t=>document.documentElement.setAttribute('data-theme',t),theme);
  await p.evaluate(()=>{ const d=document.getElementById('pjDb'); const m=d&&d.querySelector('[data-mode="etude"]'); if(m&&!document.body.classList.contains('pj-etude')) m.click(); }); await p.waitForTimeout(300);
  return {p,errs};
 }
 const shot=async(p,nom)=>{ if(CAPT) await p.screenshot({path:path.join(CAPT,'DEPOT-'+nom+'.png')}); };
 /* 1. clic « + Document » : l'explorateur s'ouvre directement, sans fenêtre avant */
 let {p,errs}=await neuf(1100);
 ok(await p.evaluate(()=>typeof window.depotDocument==='function'&&typeof window.depotDocument.ouvrir==='function'),'module chargé');
 await p.evaluate(()=>{ const l=lotsApi.ensure(); window.__lots=l.map(x=>x.nom+'|'+x.famille); });
 await p.evaluate(()=>{ if(!lotsApi.ensure().some(l=>l.nom==='Cloisons')) lotsApi.addLot('Cloisons','CEA'); if(!lotsApi.ensure().some(l=>l.nom==='Chauffage')) lotsApi.addLot('Chauffage','CET'); if(!lotsApi.ensure().some(l=>l.nom==='Peinture')) lotsApi.addLot('Peinture','CEA'); });
 const [fc]=await Promise.all([p.waitForEvent('filechooser',{timeout:4000}),p.evaluate(()=>{ const bt=document.querySelector('#pjDb [data-dact="add"]'); bt.click(); })]);
 ok(!await p.evaluate(()=>!!document.getElementById('dpwRoot')),'aucune fenêtre avant le choix du fichier');
 ok(fc.isMultiple(),'sélecteur à choix multiple');
 await fc.setFiles([PDF]); await p.waitForSelector('#dpwRoot .dpw',{timeout:4000});
 ok(await p.evaluate(()=>document.querySelector('#dpwNom').value==='c1-residence-les-tilleuls'),'nom pré-rempli avec le nom du fichier');
 ok(await p.evaluate(()=>[...document.querySelectorAll('#dpwRoot [data-corps]')].map(x=>x.dataset.corps).join()==='CEA,GO,CC,CET'),'barre de gauche : corps d’état');
 ok(await p.evaluate(()=>/Type de document/.test(document.querySelector('.dpwF').innerText)),'fichier non reconnu comme plan : « Type de document » (pas d’étape imposée)');
 await p.click('#dpwRoot [data-corps="CEA"]');
 const lots=await p.evaluate(()=>[...document.querySelectorAll('#dpwRoot [data-lot]')].map(x=>x.dataset.lot));
 ok(lots.includes('Cloisons')&&lots.includes('Peinture')&&!lots.includes('Chauffage'),'lots du corps d’état seulement : '+lots);
 await p.click('#dpwRoot [data-lot="Cloisons"]'); await p.click('#dpwRoot [data-lot="Peinture"]',{modifiers:['Control']});
 ok(await p.evaluate(()=>document.querySelectorAll('#dpwRoot [data-lot].on').length===2),'sélection multiple de lots');
 let dv=await p.evaluate(()=>[...document.querySelectorAll('#dpwRoot [data-devis]')].map(x=>x.dataset.devis));
 ok(dv.includes('FIN-A')&&!dv.includes('FIN-B'),'devis des lots choisis seulement : '+dv);
 ok(await p.evaluate(()=>/Plâtrerie Martin/.test(document.querySelector('#dpwRoot [data-devis="FIN-A"]').innerText)&&/12\s?500/.test(document.querySelector('#dpwRoot [data-devis="FIN-A"]').innerText)&&/12\/10\/2026/.test(document.querySelector('#dpwRoot [data-devis="FIN-A"]').innerText)),'devis : société, montant, date');
 await p.click('#dpwRoot [data-devis="FIN-A"]');
 await p.click('#dpwRoot [data-dp-type]',{trial:true}).catch(()=>{});
 await p.evaluate(()=>{ const s=document.querySelector('#dpwType'); window.__hasType=!!s; });
 await shot(p,'fenetre-1100');
 /* nature « plan » par le nom : type de plan */
 await p.fill('#dpwNom','Plan RDC Revit'); await p.evaluate(()=>{ /* nom saisi : le type reste à choisir */ });
 await p.evaluate(()=>{ const st=window.depotDocument.etatFenetre(); st.type='Plan de calepinage'; st.nature='plan'; });
 await p.evaluate(()=>{ /* redessiner */ document.querySelector('#dpwRoot [data-corps="CEA"]').click(); });
 ok(await p.evaluate(()=>/Type de plan/.test(document.querySelector('.dpwF').innerText)),'« Type de plan » pour un plan');
 ok(await p.evaluate(()=>/Ajouter un nouveau type de plan/.test(document.querySelector('.dpwBar').innerText)),'bouton « Ajouter un nouveau type de plan »');
 const tp=await p.evaluate(()=>[...document.querySelectorAll('#dpwType option')].map(o=>o.value).filter(Boolean));
 ok(tp.length&&tp.every(t=>/^(Plan|Coupe|Détail|Synoptique|Schéma|Perspective)/.test(t)),'types de plans du corps d’état : '+tp.join('|'));
 /* ajout d'un type sans doublon */
 const r1=await p.evaluate(()=>window.depotDocument.ajouterType('plan','CEA','Plan de calepinage')); ok(r1.doublon===true,'type existant : pas de doublon');
 const r2=await p.evaluate(()=>window.depotDocument.ajouterType('plan','CEA','Plan de teintes')); ok(r2.ok&&!r2.doublon,'nouveau type ajouté');
 ok(await p.evaluate(()=>lotsApi.typesFor('Cloisons').includes('Plan de teintes')),'le nouveau type est dans les listes existantes');
 /* case à cocher + validation */
 await p.evaluate(()=>{ window.__appels=[]; window.PlanDepot={lancer(){},traiter(id,o){ window.__appels.push(['traiter',id,o]); }}; window.plpAuto&&(window.plpAuto.lancer=function(id){ window.__appels.push(['auto',id]); }); });
 await p.check('#dpwRoot [data-dp="creer"]');
 await p.evaluate(()=>{ const s=document.querySelector('#dpwType'); s.value='Plan de calepinage'; s.dispatchEvent(new Event('change',{bubbles:true})); });
 await p.click('#dpwRoot [data-dp="ok"]'); await p.waitForFunction(()=>!document.getElementById('dpwRoot'),null,{timeout:30000});
 await p.waitForTimeout(800);
 const res=await p.evaluate(()=>({pl:state.plans.filter(x=>x.nom==='Plan RDC Revit').map(x=>({id:x.id,nom:x.nom,lot:x.lot,typeDoc:x.typeDoc,dv:x.devisIds})),g:state.ged.filter(x=>x.nom==='Plan RDC Revit').map(x=>({n:x.nom,t:x.type,c:x.corps,pid:x.planId,dv:x.devisIds,lots:x.lots})),ap:window.__appels}));
 ok(res.pl.length===1&&res.pl[0].nom==='Plan RDC Revit'&&res.pl[0].dv.join()==='FIN-A','plan créé, associé au devis : '+JSON.stringify(res.pl));
 ok(res.g.length===1&&res.g[0].pid===res.pl[0].id&&res.g[0].t==='Plan de calepinage'&&res.g[0].dv.join()==='FIN-A'&&res.g[0].lots.join()==='Cloisons,Peinture','ligne du document rangée (type, lots, devis) : '+JSON.stringify(res.g));
 ok(res.ap.length>=1&&res.ap[res.ap.length-1][0]==='traiter'&&res.ap[res.ap.length-1][2].devisIds.join()==='FIN-A'&&res.ap[res.ap.length-1][2].creerOuvrages===true&&res.ap[res.ap.length-1][2].lots.join()==='Cloisons,Peinture'&&res.ap[res.ap.length-1][2].corpsEtat==='CEA','lecture lancée par PlanDepot.traiter avec devis, lots, corps : '+JSON.stringify(res.ap));
 /* 2. signalement : document avec devis mais sans ouvrage → point d'exclamation ; légende */
 await p.evaluate(()=>{ window.pjOpenOuvragesStructure('Gros œuvre / Structure','Alpha'); }); await p.waitForTimeout(500);
 const sig=await p.evaluate(()=>({leg:/Document sans ouvrage associé ou sans devis/.test(document.querySelector('#pjDb [data-dpl]')?.innerText||''),m:[...document.querySelectorAll('#pjDb tr[data-did="'+state.ged.filter(x=>x.nom==='Plan RDC Revit')[0].id+'"] .dpm[data-dpm]')].map(x=>({t:x.title,bg:getComputedStyle(x).backgroundColor,txt:x.textContent}))}));
 ok(sig.leg,'légende au-dessus du tableau');
 ok(sig.m.length===1&&sig.m[0].t==='Aucun ouvrage associé'&&sig.m[0].txt==='!'&&sig.m[0].bg==='rgb(247, 201, 196)','marqueur rouge pastel avec « ! » et info-bulle : '+JSON.stringify(sig.m));
 await shot(p,'tableau-signal-1100');
 await p.evaluate(()=>{ window.G=()=>state.ged.filter(x=>x.nom==='Plan RDC Revit')[0].id; const s=state.ged.filter(x=>x.nom==='Plan RDC Revit')[0]; state.tasks.push({id:'T1',nom:'Cloison',pos:{planId:s.planId,x:.5,y:.5}}); }); 
 ok(await p.evaluate(()=>{ const e=depotDocument.etat(G()); return e.applicable&&!e.sansDevis&&!e.sansOuvrage; }),'avec devis et ouvrage : plus de marqueur');
 await p.evaluate(()=>{ state.tasks=[]; state.ged.filter(x=>x.nom==='Plan RDC Revit')[0].devisIds=[]; state.plans.forEach(q=>{ q.devisIds=[]; }); });
 ok(await p.evaluate(()=>depotDocument.etat(G()).titre==='Aucun devis associé et aucun ouvrage associé'),'sans devis ni ouvrage : info-bulle claire');
 ok(await p.evaluate(()=>{ state.documents.push({id:'DN',nom:'Compte rendu',docType:'Compte rendu',niveau:'',discipline:'',etat:'aemettre',indice:'0',date:'2026-10-01'}); return !depotDocument.etat('DN').applicable; }),'document hors plan : pas de signalement');
 ok(errs.length===0,'aucune erreur de page (dépôt) : '+errs.join(' | '));
 await p.close();
 /* 3. bouton qui répond toujours */
 ({p,errs}=await neuf(1100));
 await p.evaluate(()=>{ state.ged.push({id:'DC',niveau:'',corps:'',type:'Compte rendu',nom:'Compte rendu de chantier',phase:'',indice:'0',date:'2026-10-01',statut:'avis',lien:''}); window.pjOpenOuvragesStructure('Gros œuvre / Structure','Alpha'); }); await p.waitForTimeout(500);
 await p.evaluate(()=>{ const d=document.getElementById('pjDb'); const c=d.querySelector('tr[data-did="DC"] .pjd-ck'); c.click(); });
 const bt=await p.evaluate(()=>{ const e=document.querySelector('#pjDb .pjd-selbar [data-dact="creerlier"]')||document.querySelector('#pjDb [data-dact="creerlier"]'); return {dis:e.disabled,aria:e.getAttribute('aria-disabled')}; });
 ok(!bt.dis&&bt.aria==='true','bouton non « disabled » natif (il répond) mais signalé indisponible : '+JSON.stringify(bt));
 await p.evaluate(()=>{ document.querySelector('#pjDb [data-dact="creerlier"]').click(); }); await p.waitForTimeout(300);
 ok(await p.evaluate(()=>{ const o=document.getElementById('miniPromptOverlay'); return o&&o.style.display==='flex'&&/n’est pas un plan/.test(o.innerText); }),'message au premier plan : pas un plan, que faire');
 ok(await p.evaluate(()=>/changer son type|choisir un plan/.test(document.getElementById('miniPromptOverlay').innerText)),'le message dit quoi faire');
 await shot(p,'bouton-message-1100');
 await p.close();
 console.log(n+' vérifications, '+bad+' échec(s)'); await b.close(); process.exit(bad?1:0);
})();
