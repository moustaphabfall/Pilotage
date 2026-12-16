/* Test navigateur (v613) : l'espace graphique de la Vue globale affiche la maquette de la MISSION choisie (BE), pas la dernière lue ;
   et un élément choisi dans la Sortie s'affiche au centre (Entrée ou Sortie, même règle).
   Lancer : node tests/vg-maquette-mission.e2e.js   (playwright + chromium ; serveur local temporaire) */
const {chromium}=require('playwright'); const http=require('http'), fs=require('fs'), path=require('path');
const ROOT=path.join(__dirname,'..'), JEU=path.join(__dirname,'ifc','jeu'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const MIME={'.js':'application/javascript','.mjs':'application/javascript','.wasm':'application/wasm','.html':'text/html','.json':'application/json','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/json','.woff2':'font/woff2'};
(async()=>{
 const srv=http.createServer((q,r)=>{ const u=decodeURIComponent(q.url.split('?')[0]); const f=path.join(ROOT,u==='/'?'index.html':u); if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){ r.writeHead(404); r.end(); return; } r.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'}); fs.createReadStream(f).pipe(r); }).listen(0);
 await new Promise(r=>srv.on('listening',r)); const URL_='http://localhost:'+srv.address().port+'/index.html';
 const b=await chromium.launch({args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const ctx=await b.newContext({viewport:{width:1400,height:950},serviceWorkers:'block'}), p=await ctx.newPage(), errs=[];
 p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
 await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ localStorage.setItem('pilotage_user',JSON.stringify({id:'u-test',nom:'Testeur'})); }catch(e){} });
 await p.route(/supabase|jsdelivr|googleapis/,r=>r.abort());
 await p.goto(URL_); await p.waitForTimeout(1800);
 await p.evaluate(()=>{ state.batiments=[]; state.missions=[{id:'MA',client:'Mosquée Abdou Khadre KEBE',projet:'Gare de Ndar',dateDebut:'2026-12-01'},{id:'MB',client:'Immeuble test',projet:'Autre projet',dateDebut:'2026-12-01'}]; persist(); showPage('vueglobale'); }); await p.waitForTimeout(500);
 const fich=name=>({name,mimeType:'application/octet-stream',buffer:fs.readFileSync(path.join(JEU,name))});
 const dx=(a,v)=>p.click('#vgDlg [data-dx="'+a+'"]'+(v!==undefined?'[data-v="'+v+'"]':''));
 const deposer=async(f,mis)=>{
  const [fc]=await Promise.all([p.waitForEvent('filechooser',{timeout:5000}),p.click('#vgDep')]); await fc.setFiles(fich(f)); await p.waitForSelector('#vgDlg .vgDlgC');
  await dx('next'); await dx('prj',mis); await dx('ent','mai'); await dx('typ','Maquette IFC'); await dx('lot','');
  await dx('ok'); await p.waitForFunction(()=>document.querySelector('#vgDlg .vgDlgOk, #vgDlg .vgDlgMsg, #vgDlg [data-dx="mq-oui"]'),null,{timeout:60000});
  if(await p.$('#vgDlg [data-dx="mq-oui"]')){ await dx('mq-oui'); await p.waitForFunction(()=>document.querySelector('#vgDlg .vgDlgOk, #vgDlg .vgDlgMsg'),null,{timeout:60000}); }
  const t=await p.evaluate(()=>document.querySelector('#vgDlg .vgDlgB').textContent); await dx('close'); await p.waitForTimeout(400); return t;
 };
 const mission=async id=>{ await p.click('#vgMisBtn'); await p.waitForSelector('.vgPop'); await p.evaluate(id=>{ const L=[...document.querySelectorAll('.vgPop button[data-i]')]; const want=id==='MA'?/Abdou/:/Immeuble test/; const x=L.find(x=>want.test(x.textContent)); x.click(); },id); await p.waitForTimeout(600); };
 const etat=()=>p.evaluate(()=>{ const M=window.vueGlobale.maquette.modele(); return {bat:document.querySelector('#vgLbBat').textContent, mod:M?M.batiments.map(b=>b.nom).join(','):'', mq:!!document.querySelector('#vgBody #vgMq'), corn:document.querySelector('#vgCornT').textContent, nEl:+document.querySelector('#vgFam [data-e="mai"] .vgN').textContent}; });
 const attendre=nom=>p.waitForFunction(nom=>{ const M=window.vueGlobale.maquette.modele(); return M&&M.batiments.some(b=>b.nom===nom); },nom,{timeout:60000}).then(()=>true,()=>false);

 ok(/Maquette déposée/.test(await deposer('maison_ifc4_mm.ifc','MA')),'dépôt de la maison dans la mission A');
 ok(/Maquette déposée/.test(await deposer('ossature.ifc','MB')),'dépôt de l’immeuble dans la mission B');
 ok(await p.evaluate(()=>state.ged.filter(g=>g.corps==='Maquette numérique').map(g=>g.missionId).sort().join(','))==='MA,MB','chaque maquette est rattachée à sa mission (GED)');
 let e=await etat(); ok(e.mod==='Immeuble'&&/Immeuble/.test(e.bat)&&e.mq,'mission B : la maquette de B (Immeuble) est affichée : '+JSON.stringify(e)); const nB=e.nEl;
 await p.click('#vgFam [data-e="mai"]'); await mission('MA'); await attendre('Maison');
 await p.waitForTimeout(1500); if(process.env.CAPT) await p.screenshot({path:path.join(process.env.CAPT,'VGMIS-mission-A.png')});
 e=await etat(); ok(e.mod==='Maison'&&e.bat==='Maison','mission A : l’espace graphique affiche la maquette de A (Maison), plus celle de B : '+JSON.stringify(e));
 ok(e.nEl>0&&e.nEl!==nB,'compteurs de l’Entrée et maquette affichée cohérents');
 ok(await p.evaluate(()=>{ const L=[...document.querySelectorAll('#vgSel3 [data-k="bat"]')]; return L.length===1; }),'sélecteur Bâtiment présent');
 await p.click('#vgSel3 [data-k="bat"]'); await p.waitForSelector('.vgPop');
 ok(await p.evaluate(()=>{ const t=[...document.querySelectorAll('.vgPop button[data-i]')].map(x=>x.textContent.trim()); return t.length===1&&t[0]==='Maison'; }),'menu Bâtiment : seulement les bâtiments de la mission A');
 await p.keyboard.press('Escape'); await p.mouse.click(5,5); await p.waitForTimeout(200);
 await mission('MB'); await attendre('Immeuble');
 e=await etat(); ok(e.mod==='Immeuble'&&e.bat==='Immeuble','retour à la mission B : Immeuble');
 /* rechargement de la page : la maquette lue est toujours celle de la mission choisie */
 await mission('MA'); await p.reload(); await p.waitForTimeout(1800); await p.evaluate(()=>showPage('vueglobale')); await p.waitForTimeout(500);
 await p.click('#vgFam [data-e="mai"]'); await p.waitForTimeout(300);
 e=await etat(); ok(e.bat==='Maison','après rechargement, mission A : bâtiment Maison : '+JSON.stringify(e));

 /* Sortie : l'élément choisi s'affiche au centre */
 await p.evaluate(()=>{ state.ged.push({id:'G-SOR-1',nom:'Rapport sécurité test',dossier:'travail',type:'Rapport',rubrique:'sec',corps:'',date:new Date().toISOString().slice(0,10),missionId:'MA'}); persist(); }); await p.waitForTimeout(200);
 await p.click('#vgFam [data-e="tec"]'); await p.waitForTimeout(200);
 const selB=await p.$('#vgSorL [data-sor="sec"] .vgSelB');
 ok(!!selB,'bouton Choisir de la Sortie · Sécurité');
 if(selB){ await selB.click(); await p.waitForTimeout(300);
  if(process.env.CAPT) await p.screenshot({path:path.join(process.env.CAPT,'VGMIS-sortie-securite.png')});
  e=await etat(); ok(/^Sortie · Sécurité$/.test(e.corn)&&!e.mq,'Sortie · Sécurité choisie : le centre affiche la Sortie · Sécurité : '+e.corn);
  ok(await p.evaluate(()=>/Sortie · Sécurité/.test(document.querySelector('#vgBody h3').textContent)),'titre du centre : Sortie · Sécurité');
  await p.evaluate(()=>{ const b=document.querySelector('#vgSorL [data-sor="mai"] .vgSelB'); b&&b.click(); }); await p.waitForTimeout(500);
  e=await etat(); ok(/Sortie · Maquette/.test(e.corn)&&e.bat==='Maison','Sortie · Maquette choisie : le centre montre la maquette de la mission : '+JSON.stringify(e));
  await p.click('#vgFam [data-e="sec"]'); await p.waitForTimeout(300);
  e=await etat(); ok(/^Projet · Sécurité/.test(e.corn),'Entrée · Sécurité choisie ensuite : retour à l’Entrée : '+e.corn);
 }
 ok(errs.length===0,'0 erreur JavaScript '+errs.join(' | '));
 await b.close(); srv.close(); console.log(bad?('ÉCHECS : '+bad+' / '+n):('Maquette de la mission : '+n+' contrôles verts')); process.exit(bad?1:0);
})();
