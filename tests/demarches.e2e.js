/* Test navigateur du module Démarches administratives. Lancer : node tests/demarches.e2e.js <chemin index.html> [dossier captures] */
const { chromium } = require('playwright'); const fs=require('fs');
const FILE=require('path').resolve(process.argv[2]||'index.html'); const OUT=process.argv[3]||'';
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']}); let tot=0; const ok=(c,m)=>{ if(!c){ tot++; console.log('ECHEC',m); } };
 for(const W of [390,820,1100]){
  const ctx=await b.newContext({viewport:{width:W,height:900},acceptDownloads:true,hasTouch:W<900}); await require('./_drapeau').drapeau(ctx,true); const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,300)));
  await p.goto('file://'+FILE,{waitUntil:'domcontentloaded'}); await p.waitForTimeout(2800);
  ok(await p.evaluate(()=>!!document.querySelector('.tab[data-page="demarches"]')&&!!document.getElementById('page-demarches')),W+' onglet et page installés');
  await p.evaluate(()=>{ state.batiments=state.batiments||[]; showPage('demarches'); }); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>/Aucune démarche pour l'instant/.test(document.getElementById('demWrap').innerText)),W+' liste vide au départ');
  /* création */
  await p.click('[data-dm-top=new]'); await p.waitForTimeout(300);
  await p.selectOption('#dm-type','Demande de prolongation de délai'); await p.fill('#dm-titre','Prolongation lot gros oeuvre'); await p.fill('#dm-dest','Mairie'); await p.fill('#dm-ref','PC-12'); await p.fill('#dm-depot','2026-01-05'); await p.fill('#dm-delai','10');
  ok(await p.inputValue('#dm-ech')==='2026-01-15',W+' échéance = dépôt + délai'); await p.selectOption('#dm-pr','haute'); await p.fill('#dm-resp','Awa');
  await p.setInputFiles('#dm-f1',[{name:'courrier.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF')}]); await p.waitForTimeout(500);
  ok(await p.evaluate(()=>document.querySelectorAll('#dm-pjs .dmPj').length===1&&document.getElementById('dm-titre').value==='Prolongation lot gros oeuvre'),W+' pièce jointe ajoutée, saisie conservée');
  const sx=await p.evaluate(()=>document.documentElement.scrollWidth); ok(sx<=W,W+' fiche : pas de défilement horizontal '+sx);
  if(OUT) await p.screenshot({path:OUT+'/dem-fiche-'+W+'.png'});
  await p.click('[data-fp=save]'); await p.waitForTimeout(400);
  let st=await p.evaluate(()=>state.demarches.map(d=>({t:d.titre,s:d.statut,pj:d.pjs.length,h:d.historique.length,e:d.echeance})));
  ok(st.length===1&&st[0].s==='afaire'&&st[0].pj===1&&st[0].h===1,W+' démarche créée '+JSON.stringify(st));
  /* statut : changement + historique */
  await p.click('[data-dm-act=edit]'); await p.waitForTimeout(300); await p.selectOption('#dm-st','envoyee'); await p.selectOption('#dm-ht','relance'); await p.fill('#dm-hx','Relance par téléphone'); await p.click('[data-fp=hadd]'); await p.waitForTimeout(200);
  ok(await p.evaluate(()=>/Relance par téléphone/.test(document.getElementById('dm-h').innerText)&&document.getElementById('dm-st').value==='envoyee'),W+' historique : relance ajoutée, statut choisi conservé');
  await p.click('[data-fp=save]'); await p.waitForTimeout(300);
  st=await p.evaluate(()=>state.demarches[0]); ok(st.statut==='envoyee'&&st.historique.length===3&&/Envoyée/.test(st.historique[st.historique.length-1].txt),W+' statut enregistré avec ligne d\'historique');
  /* échéance dépassée */
  ok(await p.evaluate(()=>/En retard/.test(document.getElementById('demWrap').innerText)&&document.querySelector('.dm-card.dm-r b').textContent==='1'),W+' pastille en retard et compteur');
  ok(await p.evaluate(()=>/\(1\)/.test(document.querySelector('.tab[data-page="demarches"]').textContent)),W+' pastille sur l\'onglet');
  /* rappel : message de l'application, une seule fois par jour */
  await p.evaluate(()=>{ localStorage.removeItem('dem_vus'); window.__toasts=[]; const o=window.clipToast; window.clipToast=function(m){ window.__toasts.push(String(m)); }; demRappels(); demRappels(); }); const ts=await p.evaluate(()=>window.__toasts); ok(ts.length===1&&/retard/.test(ts[0]),W+' rappel au responsable, une seule fois '+JSON.stringify(ts));
  /* ligne compacte : alignement et 44 px */
  await p.evaluate(()=>{ for(let i=0;i<2;i++) state.demarches.push(DemAdm.normaliser({id:'Z'+i,titre:'Autre '+i+' avec un titre assez long pour passer à la ligne sur téléphone',statut:i?'accordee':'afaire',echeance:i?'':'2099-01-01',responsable:{nom:'Awa'}})); demRender(); });
  const rows=await p.evaluate(()=>[...document.querySelectorAll('#demWrap .cpjLg')].map(r=>({sl:[...r.querySelectorAll('.cpjSlot')].map(x=>Math.round(x.getBoundingClientRect().left)),w:[...r.querySelectorAll('.cpjIc')].map(x=>{ const z=x.getBoundingClientRect(); return [Math.round(z.width),Math.round(z.height),parseInt(getComputedStyle(x,'::after').width)]; }),sx:document.documentElement.scrollWidth,n:r.querySelectorAll('.cpjIc').length})));
  ok(rows.length===3&&new Set(rows.map(r=>r.sl.join())).size===1&&rows.every(r=>r.sl.length===5&&r.n<=3+2),W+' colonnes alignées '+JSON.stringify(rows.map(r=>r.sl)));
  ok(rows.every(r=>r.w.every(a=>a[0]===rows[0].w[0][0]&&a[1]===rows[0].w[0][1]&&(a[0]>=44||a[2]>=44))&&r.sx<=W),W+' icônes identiques, zone tactile 44 px, pas de défilement horizontal');
  if(OUT) await p.screenshot({path:OUT+'/dem-liste-'+W+'.png'});
  /* pièces jointes : ouvrir (visionneuse) et télécharger */
  await p.evaluate(()=>{ const d=state.demarches[0]; d.pjs=[{id:'p',name:'courrier.pdf',src:'data:application/pdf;base64,'+btoa('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF')}]; demRender(); });
  await p.click('[data-dm-act=open][data-dm-id]'); await p.waitForTimeout(500); ok(await p.evaluate(()=>!!document.getElementById('ciaView')),W+' pièce jointe : Ouvrir'); await p.keyboard.press('Escape'); await p.evaluate(()=>{ const o=document.getElementById('ciaView'); if(o) o.remove(); });
  const [dl]=await Promise.all([p.waitForEvent('download'),p.click('[data-dm-act=get][data-dm-id]')]); ok(dl.suggestedFilename()==='courrier.pdf',W+' pièce jointe : Télécharger');
  /* filtre */
  await p.selectOption('#dmS','accordee'); await p.waitForTimeout(200); ok(await p.evaluate(()=>document.querySelectorAll('#demWrap .cpjLg').length===1),W+' filtre par statut'); await p.selectOption('#dmS',''); 
  /* modèles de courrier */
  await p.click('[data-dm-top=modeles]'); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>/à relire par vous/.test(document.getElementById('modalBody').innerText)),W+' modèle : mention à relire');
  await p.selectOption('#cm-m','prolongation'); await p.waitForTimeout(200); await p.fill('#cm-ad','12 rue des Pins'); await p.fill('#cm-x-motif','Pluie'); await p.fill('#cm-x-nouvelle_date','01/09/2026'); await p.click('[data-cm=maj]'); await p.waitForTimeout(200);
  const co=await p.inputValue('#cm-corps'); ok(/12 rue des Pins/.test(co)&&/Pluie/.test(co)&&/01\/09\/2026/.test(co)&&!/\{\{/.test(co),W+' fusion : adresse, motif, date');
  const [d1]=await Promise.all([p.waitForEvent('download'),p.click('[data-cm=word]')]); const wp=await d1.path(); ok(/\.docx$/.test(d1.suggestedFilename())&&/Pluie/.test(require('child_process').spawnSync('unzip',['-p',wp,'word/document.xml'],{encoding:'utf8'}).stdout),W+' export Word (.docx)');
  const [d2]=await Promise.all([p.waitForEvent('download',{timeout:20000}),p.click('[data-cm=pdf]')]); const pp=await d2.path(); ok(/\.pdf$/.test(d2.suggestedFilename())&&fs.readFileSync(pp).slice(0,4).toString()==='%PDF',W+' export PDF');
  ok(await p.evaluate(()=>document.documentElement.scrollWidth)<=W,W+' courrier : pas de défilement horizontal'); if(OUT) await p.screenshot({path:OUT+'/dem-courrier-'+W+'.png'});
  await p.click('[data-cm=x]'); await p.waitForTimeout(200);
  /* courrier depuis une démarche, joint à la démarche */
  await p.click('[data-dm-act=letter]'); await p.waitForTimeout(300); ok(await p.evaluate(()=>document.getElementById('cm-m').value==='prolongation'),W+' modèle choisi selon le type'); await p.click('[data-cm=join]'); await p.waitForTimeout(2500);
  ok(await p.evaluate(()=>state.demarches[0].pjs.length===2&&state.demarches[0].historique.some(h=>h.type==='envoi')),W+' courrier joint à la démarche + historique');
  /* compteurs pour la vue multi-chantiers */
  const cc=await p.evaluate(()=>demCompteurs()); ok(cc.total===3&&cc.retard===1&&cc.clotures===1&&typeof cc.parBatiment==='object',W+' demCompteurs '+JSON.stringify(cc));
  /* droits : lecteur = consultation seule ; client/élève = rien */
  await p.evaluate(()=>{ window.PILOTAGE_PROJET={id:'p',nom:'P',role:'lecteur',fonctions:{}}; demRender(); }); ok(await p.evaluate(()=>!document.querySelector('[data-dm-top=new]')&&!document.querySelector('[data-dm-act=del]')&&/Consultation seule/.test(document.getElementById('demWrap').innerText)&&document.querySelectorAll('[data-dm-act=edit]').length===3),W+' lecteur : consultation seule');
  await p.click('[data-dm-act=edit]'); await p.waitForTimeout(300); ok(await p.evaluate(()=>!document.querySelector('[data-fp=save]')&&document.getElementById('dm-titre').disabled),W+' lecteur : fiche en lecture'); await p.evaluate(()=>closeModal());
  await p.evaluate(()=>{ window.PILOTAGE_PROJET={id:'p',nom:'P',role:'editeur',fonctions:{_role:'Client'}}; demRender(); }); ok(await p.evaluate(()=>/pas disponible/.test(document.getElementById('demWrap').innerText)&&!pgCan('demarches')),W+' client : rubrique non disponible');
  await p.evaluate(()=>{ window.PILOTAGE_PROJET={id:'p',nom:'P',role:'editeur',fonctions:{_role:'Chef de chantier'}}; demRender(); }); ok(await p.evaluate(()=>pgCan('demarches')&&!pgCan('demarches.edit')&&!document.querySelector('[data-dm-top=new]')),W+' chef de chantier : consultation');
  /* anglais */
  await p.evaluate(()=>{ window.PILOTAGE_PROJET=null; }); await p.evaluate(()=>{ try{ localStorage.setItem('dim_lang','en'); }catch(_){ } });
  ok(errs.length===0,W+' aucune erreur de page '+errs.join('|')); await ctx.close();
 }
 /* anglais */
 { const ctx=await b.newContext({viewport:{width:820,height:900}}); await require('./_drapeau').drapeau(ctx,true); const p=await ctx.newPage(); await p.addInitScript(()=>{ try{ localStorage.setItem('dim_lang','en'); }catch(_){ } }); await p.goto('file://'+FILE,{waitUntil:'domcontentloaded'}); await p.waitForTimeout(2800);
  await p.evaluate(()=>{ state.demarches=[DemAdm.normaliser({id:'q',titre:'T',statut:'complement',echeance:'2020-01-01',type:'Avenant'})]; showPage('demarches'); }); await p.waitForTimeout(300);
  const t=await p.evaluate(()=>document.getElementById('demWrap').innerText); ok(/Administrative procedures/.test(t)&&/Overdue/.test(t)&&/Variation order/.test(t)&&!/Démarches administratives|En retard/.test(t),'anglais : libellés traduits '+t.slice(0,200).replace(/\n/g,'|'));
  await p.click('[data-dm-top=modeles]'); await p.waitForTimeout(300); const t2=await p.evaluate(()=>document.getElementById('modalBody').innerText); ok(/please review before sending/i.test(t2)&&/Letter text/.test(t2),'anglais : courrier traduit'); await ctx.close(); }
 await b.close(); console.log(tot?tot+' ECHEC(S)':'e2e ok'); process.exit(tot?1:0);
})();
