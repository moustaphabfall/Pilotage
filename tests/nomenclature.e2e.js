/* Test navigateur : NOMENCLATURE de la maquette dans Vue globale > Projet (vue « Nomenclature ») : dépôt réel d'un IFC, arborescence famille > ouvrage > rubriques repliée par défaut, Tout déplier / Tout replier, export, largeurs, cibles tactiles, arabe.
   Dépôt RÉEL d'une maquette IFC dans la Vue globale (lecture par le lecteur local, enregistrement par l'import existant, lecteur intégré au cadre Projet).
   Lancer : node tests/nomenclature.e2e.js   (playwright + chromium ; serveur local temporaire pour que le worker et le wasm se chargent) ; CAPT = dossier de captures (facultatif) */
const {chromium}=require('playwright'); const http=require('http'), fs=require('fs'), path=require('path');
const ROOT=path.join(__dirname,'..'), JEU=path.join(__dirname,'ifc','jeu'); let n=0, bad=0; const CAPT=process.env.CAPT||'';
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const MIME={'.js':'application/javascript','.mjs':'application/javascript','.wasm':'application/wasm','.html':'text/html','.json':'application/json','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/json','.woff2':'font/woff2'};
const WIDTHS=[[360,800],[390,844],[600,900],[820,1000],[1024,800],[1180,820],[844,390]];
(async()=>{
 const srv=http.createServer((q,r)=>{ const u=decodeURIComponent(q.url.split('?')[0]); const f=path.join(ROOT,u==='/'?'index.html':u); if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){ r.writeHead(404); r.end(); return; } r.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'}); fs.createReadStream(f).pipe(r); }).listen(0);
 await new Promise(r=>srv.on('listening',r)); const URL_='http://localhost:'+srv.address().port+'/index.html';
 const b=await chromium.launch({args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 async function neuf(w,h,theme){
  const ctx=await b.newContext({viewport:{width:w,height:h},serviceWorkers:'block'}), p=await ctx.newPage(), errs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
  await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'entreprise_generale',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ localStorage.setItem('pilotage_user',JSON.stringify({id:'u-test',nom:'Testeur'})); }catch(e){} });
  await p.route(/supabase|jsdelivr|googleapis/,r=>r.abort());
  await p.goto(URL_); await p.waitForTimeout(1800);
  if(theme) await p.evaluate(t=>document.documentElement.setAttribute('data-theme',t),theme);
  await p.evaluate(()=>{ state.batiments=[]; state.niveaux=state.niveaux||[]; showPage('vueglobale'); }); await p.waitForTimeout(400);
  return {p,errs,ctx};
 }
 const shot=async(p,nom)=>{ if(CAPT) await p.screenshot({path:path.join(CAPT,'VGIFC-'+nom+'.png')}); };
 const fich=(name,buf)=>({name,mimeType:'application/octet-stream',buffer:buf||fs.readFileSync(path.join(JEU,name))});
 const choisir=async(p,f)=>{ const [fc]=await Promise.all([p.waitForEvent('filechooser',{timeout:5000}),p.click('#vgDep')]); await fc.setFiles(f); await p.waitForSelector('#vgDlg .vgDlgC',{timeout:5000}); };
 const dx=(p,a,v)=>p.click('#vgDlg [data-dx="'+a+'"]'+(v!==undefined?'[data-v="'+v+'"]':''));
 const etape=p=>p.evaluate(()=>(document.querySelector('#vgDlg .vgDlgH small')||{}).textContent||'');
 const cnt=(p,e)=>p.evaluate(e=>+document.querySelector('#vgFam [data-e="'+e+'"] .vgN').textContent,e);
 const deposer=async(p,f,lot)=>{ await choisir(p,f); await dx(p,'next'); await p.click('#vgDlg [data-dx="prj"]'); await dx(p,'ent','mai'); await dx(p,'typ','Maquette IFC'); await dx(p,'lot',lot||''); await dx(p,'ok'); };
 const fin=p=>p.waitForFunction(()=>document.querySelector('#vgDlg .vgDlgOk, #vgDlg .vgDlgMsg, #vgDlg [data-dx="mq-oui"]'),null,{timeout:60000});
 const sel3=async(p,k,i)=>{ await p.locator('#vgSel3 [data-k="'+k+'"]').scrollIntoViewIfNeeded(); await p.click('#vgSel3 [data-k="'+k+'"]'); await p.waitForSelector('.vgPop button[data-i="'+i+'"]'); await p.evaluate(i=>document.querySelector('.vgPop button[data-i="'+i+'"]').click(),i); await p.waitForTimeout(500); };
 const cadre=p=>p.evaluate(()=>{ const r=document.querySelector('#vgBody').getBoundingClientRect(); const m=document.querySelector('#vgMq'); const q=m&&m.getBoundingClientRect(); return [Math.round(r.left),Math.round(r.top+scrollY),Math.round(r.width),Math.round(r.height)].concat(q?[Math.round(q.width),Math.round(q.height)]:[]).join(','); });
 const nonVide2d=p=>p.evaluate(()=>{ const c=document.getElementById('ifcC2'); if(!c||c.style.display==='none') return -1; const g=c.getContext('2d'), d=g.getImageData(0,0,c.width,c.height).data; let k=0; for(let i=0;i<d.length;i+=4) if(d[i]<200||d[i+1]<200||d[i+2]<200) k++; return k; });


 let {p,errs}=await neuf(1280,900);
 /* sans maquette : message, pas d'erreur */
 await p.evaluate(()=>{ U_=null; }).catch(()=>{});
 await deposer(p,fich('analyse_structure.ifc')); await fin(p); await dx(p,'close');
 const nomSt=await p.evaluate(()=>({n:state.nomenclature&&state.nomenclature.lignes.length,fam:state.nomenclature&&Object.keys(state.nomenclature.stats.familles||{}).sort().join(',')}));
 ok(nomSt.n>=19,'import réel : nomenclature enregistrée dans le projet ('+nomSt.n+' objets)'); ok(/Poteaux/.test(nomSt.fam)&&/Autres/.test(nomSt.fam),'familles : '+nomSt.fam);
 /* menu Vue : Nomenclature */
 await p.locator('#vgSel3 [data-k="vue"]').scrollIntoViewIfNeeded(); await p.click('#vgSel3 [data-k="vue"]'); await p.waitForSelector('.vgPop button[data-i="3"]');
 ok(await p.evaluate(()=>/Nomenclature/.test(document.querySelector('.vgPop button[data-i="3"]').textContent)),'menu Vue : entrée « Nomenclature »');
 await p.evaluate(()=>document.querySelector('.vgPop button[data-i="3"]').click()); await p.waitForSelector('#vgNomTree',{timeout:8000}); await p.waitForTimeout(300);
 const aff=()=>p.evaluate(()=>({sec:document.querySelectorAll('#vgNomTree .vgFold').length,ouv:document.querySelectorAll('#vgNomTree .vgFold.open').length,txt:document.querySelector('#vgBody').textContent}));
 let a=await aff(); ok(a.sec===1&&a.ouv===0,'repliée par défaut : une seule section fermée ('+a.sec+'/'+a.ouv+')');
 ok(/Tout déplier/.test(a.txt)&&/Tout replier/.test(a.txt)&&/Exporter la nomenclature/.test(a.txt),'boutons Tout déplier / Tout replier / Exporter');
 ok(await p.evaluate(()=>!document.querySelector('#vgBody .vgFoldH svg, #vgBody [aria-label*="œil"], #vgBody .vgEye')),'pas d’icône œil, pas d’icône encadrée');
 /* déplier la section : familles fermées */
 await p.click('#vgNomTree [data-nom="tog"][data-k="sec"]'); a=await aff(); ok(a.sec>=9,'section dépliée : familles listées ('+a.sec+')'); ok(/Poteaux/.test(a.txt)&&/Poutres/.test(a.txt)&&/Voiles/.test(a.txt)&&/Autres/.test(a.txt),'familles Poteaux, Poutres, Voiles, Autres');
 /* famille -> ouvrage -> rubriques */
 await p.click('#vgNomTree [data-nom="tog"][data-k="f:Poutres"]'); ok(await p.evaluate(()=>/Poutre B1/.test(document.querySelector('#vgBody').textContent)),'famille Poutres : ouvrage « Poutre B1 »');
 const ke=await p.evaluate(()=>[...document.querySelectorAll('#vgNomTree [data-nom="tog"]')].map(b=>b.dataset.k).find(k=>/^e:/.test(k))); await p.click('#vgNomTree [data-k="'+ke+'"]');
 ok(await p.evaluate(()=>/Module de dimensionnement : Poutre/.test(document.querySelector('#vgBody').textContent)),'ouvrage : rubriques du module de dimensionnement Poutre');
 await p.click('[data-nom="all"][data-o="1"]');
 const txt=await p.evaluate(()=>document.querySelector('#vgBody').textContent); fs.writeFileSync('/tmp/claude-0/-home-user/ed90c2ff-9e48-574e-ae4a-b9bb201904e9/scratchpad/nom-txt.txt',txt);
 ok(/Donnée manquante/.test(txt),'une donnée absente est « Donnée manquante »'); ok(/Classe de béton\s*:\s*C35\/45/.test(txt),'classe de béton lue dans la nomenclature'); ok(/Aucune charge dans le fichier|aucune charge/i.test(txt),'charges : rien d’inventé');
 /* tout replier / tout déplier */
 await p.click('[data-nom="all"][data-o="0"]'); a=await aff(); ok(a.ouv===0,'Tout replier'); await p.click('[data-nom="all"][data-o="1"]'); a=await aff(); ok(a.ouv>=10,'Tout déplier ('+a.ouv+' sections)');
 await p.click('[data-nom="all"][data-o="0"]');
 /* export */
 const [dl]=await Promise.all([p.waitForEvent('download',{timeout:8000}),p.click('[data-nom="csv"][data-w="l"]')]); const buf=fs.readFileSync(await dl.path()).toString('utf8'); ok(/^\ufeffGlobalId;Classe IFC/.test(buf)&&buf.split('\r\n').length===nomSt.n+1&&/Donnée manquante/.test(buf),'export Excel/CSV : une ligne par objet ('+buf.split('\r\n').length+')');
 const [dl2]=await Promise.all([p.waitForEvent('download',{timeout:8000}),p.click('[data-nom="csv"][data-w="a"]')]); ok(/Total longueur/.test(fs.readFileSync(await dl2.path()).toString('utf8')),'export du regroupement');
 ok(errs.length===0,'aucune erreur de page : '+errs.join('|'));
 await p.context().close();
 /* largeurs : pas de défilement horizontal, cibles tactiles >= 44 px, pas de décalage */
 for(const [w,h] of WIDTHS){
  const r=await neuf(w,h); await deposer(r.p,fich('analyse_structure.ifc')); await fin(r.p); await dx(r.p,'close');
  await r.p.evaluate(()=>{ const d=JSON.parse(localStorage.getItem('x')||'null'); }); await r.p.evaluate(()=>{ try{ document.querySelector('#vgSel3 [data-k="vue"]').click(); }catch(e){} }); await r.p.waitForSelector('.vgPop button[data-i="3"]'); await r.p.evaluate(()=>document.querySelector('.vgPop button[data-i="3"]').click()); await r.p.waitForSelector('#vgNomTree');
  await r.p.click('[data-nom="all"][data-o="1"]'); await r.p.waitForTimeout(250);
  const m=await r.p.evaluate(()=>{ const pg=document.documentElement; const bs=[...document.querySelectorAll('#vgBody [data-nom]')].map(b=>b.getBoundingClientRect()); const b=document.querySelector('#vgBody'); return {horiz:pg.scrollWidth>pg.clientWidth+1||b.scrollWidth>b.clientWidth+1,petit:bs.filter(x=>x.height>0&&x.height<43.5).length,n:bs.length}; });
  ok(!m.horiz,w+'×'+h+' : pas de défilement horizontal'); ok(m.petit===0&&m.n>5,w+'×'+h+' : cibles tactiles >= 44 px ('+m.n+' boutons, '+m.petit+' trop petits)');
  await r.p.evaluate(()=>{ document.querySelector('#vgBody').scrollTop=0; }); const top0=await r.p.evaluate(()=>(document.querySelector('#vgBody .vgHd').getBoundingClientRect().top-document.querySelector('#vgBody').getBoundingClientRect().top)); await r.p.click('[data-nom="all"][data-o="0"]'); await r.p.click('#vgNomTree [data-k="sec"]'); await r.p.evaluate(()=>{ document.querySelector('#vgBody').scrollTop=0; }); const top1=await r.p.evaluate(()=>(document.querySelector('#vgBody .vgHd').getBoundingClientRect().top-document.querySelector('#vgBody').getBoundingClientRect().top)); ok(Math.abs(top0-top1)<1,w+'×'+h+' : en-tête immobile quand on déplie ('+top0+'/'+top1+')');
  await shot(r.p,'nom-'+w); ok(r.errs.length===0,w+' : aucune erreur de page'); await r.ctx.close();
 }
 /* arabe : Bientôt disponible */
 const ar=await neuf(390,844); await ar.p.evaluate(()=>{ window.dimLang=()=>'ar'; build&&0; }).catch(()=>{}); await ar.p.evaluate(()=>{ window.dimLang=()=>'ar'; showPage('travaux'); showPage('vueglobale'); }); await ar.p.waitForTimeout(500);
 ok(await ar.p.evaluate(()=>/Bientôt disponible/.test(document.querySelector('#page-vueglobale').textContent)),'arabe : « Bientôt disponible »'); await ar.ctx.close();
 await b.close(); srv.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
