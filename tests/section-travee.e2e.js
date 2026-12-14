/* Test navigateur : Poutre continue — un clic sur une travée du dessin affiche SA coupe ; la rubrique « Géométrie » liste « Section travée N » avec sa référence.
   Lancer : node tests/section-travee.e2e.js   (playwright, chromium et python3 requis ; serveur local lancé par le test) */
const {chromium}=require('playwright'); const path=require('path'); const {spawn}=require('child_process');
let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const PORT=8700+Math.floor(Math.random()*200);
 const srv=spawn('python3',['-m','http.server',String(PORT),'--bind','127.0.0.1'],{cwd:path.join(__dirname,'..'),stdio:'ignore'}); await new Promise(r=>setTimeout(r,900));
 const b=await chromium.launch(); let errs=[];
 try{
 for(const W of [1180,820,360]){
 const ctx=await b.newContext({viewport:{width:W,height:1100},serviceWorkers:'block',deviceScaleFactor:1}), p=await ctx.newPage();
 p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(W+' '+e.message); }); p.on('console',m=>{ if(m.type()==='error'&&!/Failed to load resource|net::|supabase|jsdelivr|googleapis/i.test(m.text())) errs.push(W+' '+m.text()); });
 await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ localStorage.setItem('pilotage_user',JSON.stringify({id:'u-test',nom:'Testeur'})); localStorage.setItem('pj_mode','"exe"'); }catch(e){} });
 await p.route(/supabase|jsdelivr|googleapis/,r=>r.abort());
 await p.goto('http://127.0.0.1:'+PORT+'/index.html'); await p.waitForTimeout(1500);
 await p.evaluate(()=>{ window.__dp=()=>{ const t=state.tasks[0]; return DIM_DATA.dimPC(t); };
  const L=window.L_typesStructure(); state.typesMission=[{id:'TM1',nom:'Élaboration des plans d’exécution – structures en béton armé'}]; state.missions=[{id:'M1',client:'Client Un',typeMissionId:'TM1',projet:'',ouvrages:[]}]; state.tasks=[{id:'B1',quoi:'Poutre B1',niveau:'RDC',etat:'afaire',pct:0,missionId:'M1',typeStructureId:L.find(x=>x.nom==='Poutres & éléments horizontaux').id}]; try{renderAll();}catch(e){} window.pjOpenLib(); try{ if(window.pilotageType&&window.pilotageType()==='bureau_etudes') window.beMissionOpen(state.missions[0]); const mid=window.pjDimLock&&window.pjDimLock(); if(mid){ state.tasks.forEach(t=>{ t.metierId=mid.id; }); persist(); renderAll(); } }catch(e){} });
 await p.waitForTimeout(700);
 const lg=p.locator('#pjDb tr[data-id="B1"] td[data-ted="tache"] .pjd-nm');
 const ouvrir=async()=>{ await lg.click(); await p.waitForTimeout(500); await lg.dblclick(); await p.waitForTimeout(800);
  await p.evaluate(()=>{ const h=[...document.querySelectorAll('#modalBody .dimFoldH')].find(x=>/G[ée]om[ée]trie/i.test(x.textContent)); const a=h&&h.querySelector('.dimArw'); if(a&&a.getAttribute('aria-pressed')==='false') a.click(); }); await p.waitForTimeout(300); };
 const refaire=async fn=>{ await p.evaluate(fn=>{ try{closeModal();}catch(e){} (new Function('dp',fn))(window.__dp()); },fn); await p.waitForTimeout(150); await ouvrir(); };
 const etat=()=>p.evaluate(()=>({tx:(document.querySelector('#modalBody .pcSecTx')||{}).textContent||'',
  rows:[...document.querySelectorAll('#modalBody .pcSecHd')].map(e=>e.textContent.replace(/\s+/g,' ').trim()),
  cur:[...document.querySelectorAll('#modalBody .pcSecHd')].findIndex(e=>e.getAttribute('aria-current')==='true'),
  out:[...document.querySelectorAll('#modalBody svg.pcSvg .pcSecOut')].length}));
 const clicTravee=async i=>{ const L=p.locator('#modalBody svg.pcSvg .pcSecHit').nth(i); await L.scrollIntoViewIfNeeded(); const r=await L.boundingBox(); await p.mouse.click(r.x+r.width/2,r.y+r.height/2); await p.waitForTimeout(300); };
 const tag=' ['+W+'px]';
 /* cas 1 : une travée */
 await refaire('dp.travees=[{portee_m:4}];dp.appuis=dp.appuis.slice(0,2);dp.b_cm=15;dp.h_cm=60;');
 let s=await etat(); ok(s.rows.length===1&&/Section travée 1/.test(s.rows[0])&&/15 × 60 cm — section commune/.test(s.rows[0]),'1 travée : ligne « Section travée 1 » avec référence : '+s.rows[0]+tag);
 ok(await p.locator('#modalBody svg.pcSvg .pcSecHit').count()===0,'1 travée : pas de zone de choix inutile'+tag);
 /* cas 2 : deux travées, section commune */
 await refaire('dp.travees=[{portee_m:4},{portee_m:6}];dp.appuis=[dp.appuis[0],dp.appuis[1]||dp.appuis[0],dp.appuis[0]].map(a=>Object.assign({},a));dp.b_cm=15;dp.h_cm=60;');
 s=await etat(); ok(s.rows.length===2&&/15 × 60 cm — section commune/.test(s.rows[1]),'2 travées : références '+JSON.stringify(s.rows)+tag);
 ok(/Coupe · travée 1\/2/.test(s.tx)&&/section commune/.test(s.tx)&&s.cur===0&&s.out===1,'2 travées : travée 1 choisie au départ : '+s.tx+tag);
 const hh=await p.locator('#modalBody svg.pcSvg .pcSecHit').first().boundingBox(); ok(hh.height>=43.5,'zone cliquable ≥ 44 px ('+hh.height.toFixed(1)+')'+tag);
 await clicTravee(1); s=await etat(); ok(/travée 2\/2/.test(s.tx)&&s.cur===1,'clic travée 2 : '+s.tx+tag);
 const dx=await p.evaluate(()=>window.__dp().travees.length); ok(dx===2,'le clic ne change pas les travées'+tag);
 await clicTravee(0); s=await etat(); ok(/travée 1\/2/.test(s.tx)&&s.cur===0,'clic travée 1'+tag);
 await p.click('#modalBody [data-pc-act="secNext"]'); await p.waitForTimeout(250); s=await etat(); ok(/travée 2\/2/.test(s.tx)&&s.cur===1,'flèche › : coupe et ligne synchronisées'+tag);
 await p.click('#modalBody [data-pc-act="secPrev"]'); await p.waitForTimeout(250); s=await etat(); ok(/travée 1\/2/.test(s.tx)&&s.cur===0,'flèche ‹ : synchronisées'+tag);
 /* clic sur un appui : la travée ne change pas */
 await clicTravee(1);
 const ap=p.locator('#modalBody svg.pcSvg .pcApHit').nth(0); await ap.dispatchEvent('click'); await p.waitForTimeout(250); s=await etat(); ok(/travée 2\/2/.test(s.tx),'clic sur un appui : la travée choisie reste la 2'+tag);
 await p.keyboard.press('Escape'); await p.waitForTimeout(300);
 /* clic sur la ligne de Géométrie */
 await p.click('#modalBody .pcSecHd[data-pc-idx="0"]'); await p.waitForTimeout(250); s=await etat(); ok(/travée 1\/2/.test(s.tx)&&s.cur===0,'clic sur la ligne « Section travée 1 » : coupe de la travée 1'+tag);
 await p.click('#modalBody [data-pc-act="secAll"][data-pc-open="0"]'); await p.waitForTimeout(200);
 /* cas 3 : trois travées dont une section propre */
 await refaire('dp.travees=[{portee_m:4},{portee_m:6,sectionPropre:true,b_cm:20,h_cm:50},{portee_m:5}];dp.appuis=[0,1,2,3].map(()=>Object.assign({},dp.appuis[0]));dp.b_cm=15;dp.h_cm=60;');
 s=await etat(); ok(s.rows.length===3&&/15 × 60 cm — section commune/.test(s.rows[0])&&/20 × 50 cm — section propre/.test(s.rows[1])&&/15 × 60 cm — section commune/.test(s.rows[2]),'3 travées : références '+JSON.stringify(s.rows)+tag);
 const att=[[0,/15 × 60/,/commune/],[1,/20 × 50/,/propre/],[2,/15 × 60/,/commune/]];
 for(const [i,rb,rs] of att){ await clicTravee(i); s=await etat(); ok(s.tx.indexOf('travée '+(i+1)+'/3')>=0&&rs.test(s.tx)&&s.cur===i,'3 travées : clic travée '+(i+1)+' : '+s.tx+tag);
  const dims=await p.evaluate(()=>[...document.querySelectorAll('#modalBody svg.pcSvg [data-pc-i="b_cm"],#modalBody svg.pcSvg [data-pc-i="h_cm"],#modalBody svg.pcSvg [data-pc-i^="travees."]')].map(e=>e.value).join('x'));
  const vals=await p.evaluate(()=>[...document.querySelectorAll('#modalBody svg.pcSvg input')].map(e=>e.value).join('|')); ok(vals.indexOf(i===1?'20':'15')>=0,'3 travées : cotes de la coupe de la travée '+(i+1)+' ('+vals+')'+tag); }
 ok(await p.evaluate(()=>window.__dp().b_cm===15&&window.__dp().h_cm===60),'la section commune est inchangée'+tag);
 await p.locator('#modalBody svg.pcSvg').first().scrollIntoViewIfNeeded(); await p.screenshot({path:'/tmp/claude-0/-home-user/ed90c2ff-9e48-574e-ae4a-b9bb201904e9/scratchpad/section-travee-'+W+'.png'});
 await ctx.close();
 }
 }finally{ srv.kill(); await b.close(); }
 ok(errs.length===0,'aucune erreur console : '+errs.slice(0,3).join(' / '));
 console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
