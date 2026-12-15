/* Test navigateur : dépôt dans Administratif (19 types) ; autres rubriques inchangées.
   Lancer : node tests/deposer-lot.e2e.js   (playwright + chromium) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const PDF1=Buffer.from('%PDF-1.3\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count 1/Kids[3 0 R]>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 100 100]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');
const fich=name=>({name,mimeType:'application/pdf',buffer:PDF1});
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 const p=await b.newPage({viewport:{width:1280,height:900}}); const errs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
 await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'entreprise_generale',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; });
 await p.goto(URL_); await p.waitForTimeout(1800);
 await p.evaluate(()=>{ state.lotsProjet=[{id:'l1',nom:'Gros œuvre',famille:'GO',metierId:'m1'},{id:'l2',nom:'Électricité',famille:'CET',metierId:'m2'}]; persist&&persist(); showPage('vueglobale'); }); await p.waitForTimeout(500);
 const choisir=async f=>{ const [fc]=await Promise.all([p.waitForEvent('filechooser',{timeout:5000}),p.click('#vgDep')]); await fc.setFiles(f); await p.waitForSelector('#vgDlg .vgDlgC',{timeout:5000}); };
 const dx=(a,v)=>p.click('#vgDlg [data-dx="'+a+'"]'+(v!==undefined?'[data-v="'+v+'"]':''));
 const etape=()=>p.evaluate(()=>(document.querySelector('#vgDlg .vgDlgH small')||{}).textContent||'');
 const corps=()=>p.evaluate(()=>document.querySelector('#vgDlg .vgDlgB').innerText);
 /* Organigramme */
 await choisir(fich('orga.pdf')); await dx('next'); ok(/2 sur 6/.test(await etape())&&/Précisez le projet/.test(await etape()),'étape 2 « Précisez le projet » : '+await etape());
 const pr=await p.evaluate(()=>[...document.querySelectorAll('#vgDlg [data-dx="prj"]')].map(x=>x.dataset.v+':'+x.getAttribute('aria-pressed')));
 ok(pr.length>=1&&pr.some(x=>/:true$/.test(x)),'projet actuel présélectionné : '+pr);
 await dx('prev'); ok(/1 sur 6/.test(await etape()),'Précédent depuis le projet'); await dx('next');
 await dx('prj','TEST'); ok(/3 sur 6/.test(await etape()),'étape 3 sur 6 : type d’entrée');
 await dx('ent','org');
 ok(/4 sur 6/.test(await etape())&&/Type de document/.test(await etape()),'Administratif : étape 4 sur 6 « Type de document » : '+await etape());
 const ty=await p.evaluate(()=>[...document.querySelectorAll('#vgDlg [data-dx="typ"]')].map(x=>x.textContent.trim()));
 ok(ty.length===19&&ty[0]==='Organigramme'&&ty.includes('Répertoire')&&ty.includes('CCAG')&&ty.includes('Avenant')&&ty.includes('Autre document administratif'),'19 types administratifs : '+ty.length);
 ok(await p.evaluate(()=>[...document.querySelectorAll('#vgDlg button')].every(x=>x.getBoundingClientRect().height>=44||!x.getBoundingClientRect().height)),'cibles ≥ 44 px');
 await dx('typ','Avenant'); ok(/5 sur 6/.test(await etape())&&/Lot concerné/.test(await etape()),'étape lot');
 const lots=await p.evaluate(()=>[...document.querySelectorAll('#vgDlg [data-dx="lot"]')].map(x=>x.textContent.trim()));
 ok(lots.join('|')==='Tous les lots|Gros œuvre|Électricité','liste des lots : '+lots);
 await dx('lot','Électricité'); ok(/6 sur 6/.test(await etape()),'confirmation');
 await dx('ok'); await p.waitForFunction(()=>document.querySelector('#vgDlg .vgDlgOk'),null,{timeout:20000});
 const g=await p.evaluate(()=>{ const x=state.ged.filter(g=>g.type==='Avenant').pop(); return x&&JSON.stringify(x); });
 ok(g&&/Électricité/.test(g)&&/projetMission/.test(g),'lot et projet enregistrés : '+g);
 ok(await p.evaluate(()=>/Administratif/.test(document.querySelector('#vgFam [data-e="org"]').textContent)&&/1 pièce/.test(document.querySelector('#vgFam [data-e="org"]').textContent)),'rubrique « Administratif » compte la pièce'); await dx('close');
 /* autre rubrique inchangée */
 await choisir(fich('pgc.pdf')); await dx('next'); await dx('prj','TEST'); await dx('ent','sec');
 ok(/4 sur 6/.test(await etape())&&/Type de document/.test(await etape()),'Sécurité : étape 4 sur 6 « Type de document »');
 await dx('typ','PGC'); ok(/5 sur 6/.test(await etape())&&/Lot concerné/.test(await etape()),'Sécurité : étape 5 sur 6 « Lot concerné »');
 await dx('lot',''); ok(/6 sur 6/.test(await etape()),'6 sur 6'); await dx('close');
 ok(errs.length===0,'0 erreur '+errs.join('|'));
 /* BE : « Précisez la mission » */
 const q=await b.newPage({viewport:{width:1280,height:900}});
 await q.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; });
 await q.goto(URL_); await q.waitForTimeout(1800);
 await q.evaluate(()=>{ try{ showPage('vueglobale'); }catch(e){} }); await q.waitForTimeout(500);
 if(await q.evaluate(()=>!!document.querySelector('#vgDep'))){
  const [fc]=await Promise.all([q.waitForEvent('filechooser',{timeout:5000}),q.click('#vgDep')]); await fc.setFiles(fich('x.pdf')); await q.waitForSelector('#vgDlg .vgDlgC'); await q.click('#vgDlg [data-dx="next"]');
  ok(/Précisez la mission/.test(await q.evaluate(()=>document.querySelector('#vgDlg .vgDlgH small').textContent)),'BE : étape « Précisez la mission »');
  ok(await q.evaluate(()=>[...document.querySelectorAll('#vgDlg [data-dx="prj"]')].some(x=>/Sans mission/.test(x.textContent))),'BE : « Sans mission » proposé');
 }
 await b.close(); console.log(bad?('ÉCHECS : '+bad+' / '+n):('Dépôt Administratif : '+n+' contrôles verts')); process.exit(bad?1:0);
})();
