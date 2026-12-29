/* v629 — Espace Bureau d'études : seulement deux retraits (liste des niveaux du menu latéral, tuile Architecture des paramètres) ; tout le reste des niveaux reste ; Construction inchangé.
   Rien n'est effacé dans les données.
   Lancer : node tests/sans-niveaux-be.e2e.js   (playwright + chromium) ; captures dans tests/sans-niveaux-captures/ */
const {chromium}=require('playwright'); const path=require('path'); const fs=require('fs');
const URL_='file://'+path.join(__dirname,'..','index.html'); const CAP=path.join(__dirname,'sans-niveaux-captures'); fs.mkdirSync(CAP,{recursive:true});
let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const NIV=['R+2','R+1','RDC','Toiture','00-FONDATIONS','01-LONGRINES','02-PH RDC','Infrastructure','Rez-de-chaussée','Minarets'];
const TYPE='Élaboration des plans d’exécution – structures en béton armé';
async function ouvre(b,cur,w,h){
 const ctx=await b.newContext({viewport:{width:w,height:h},serviceWorkers:'block'}); const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
 await p.route(/supabase|jsdelivr|googleapis/,r=>r.abort());
 await p.addInitScript(c=>{ const PR=[{id:'PBE',nom:'BA',type:'bureau_etudes'},{id:'PEG',nom:'JO',type:'entreprise_generale'}]; const t=PR.find(x=>x.id===c); window.PILOTAGE_PROJET={id:t.id,nom:t.nom,type:t.type,mrole:'admin',role:'admin',global:true,projets:PR}; try{ localStorage.setItem('pilotage_user',JSON.stringify({id:'u-test',nom:'Testeur'})); localStorage.setItem('pj_mode','"exe"'); }catch(e){} },cur);
 await p.goto(URL_); await p.waitForTimeout(1800);
 await p.evaluate(([N,T])=>{ state.niveaux=N.slice(); state.nivBat={}; N.forEach(x=>state.nivBat[x]='B1'); state.batiments=[{id:'B1',nom:'Bât 1'}];
  state.typesMission=[{id:'TM1',nom:T}]; state.projetsMission=[{id:'PJ1',nom:'Tour A'}]; state.missions=[{id:'M1',client:'Client',typeMissionId:'TM1',projet:'Tour A',ouvrages:[]}];
  state.tasks=state.tasks||[]; state.tasks.unshift(taskBase('OVA','Poutre A1','R+1',{missionId:'M1',quand:'2026-12-01',dateFin:'2026-12-20',mbf:{projet:'Tour A'}})); persist(); try{ renderAll(); }catch(e){} },[NIV,TYPE]);
 await p.waitForTimeout(900); p.__errs=errs; p.__ctx=ctx; return p;
}
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 /* ================= BE ================= */
 for(const [w,h] of [[390,844],[1180,900]]){
  const tg='BE '+w; const p=await ouvre(b,'PBE',w,h);
  const menu=await p.evaluate(()=>({n:document.querySelectorAll('#pjBar .pj-n').length,lvw:document.querySelectorAll('#pjBar .pj-lvw').length}));
  ok(menu.n===0&&menu.lvw===0,tg+' : menu latéral sans liste de niveaux '+JSON.stringify(menu));
  ok(await p.evaluate(()=>[...document.querySelectorAll('#pjBar .pj-it')].some(x=>x.dataset.pj==='PBE')),tg+' : le projet BE reste dans le menu');
  ok(await p.evaluate(N=>state.niveaux.length===N&&state.tasks.some(t=>t.id==='OVA'&&t.niveau==='R+1'),NIV.length),tg+' : les niveaux restent dans les données');
  if(w<900) await p.evaluate(()=>{ const m=document.getElementById('tabMenu'); if(m) m.classList.add('open'); });
  await p.waitForTimeout(400); await p.screenshot({path:path.join(CAP,'menu-BE-'+w+'.png')});
  if(w<900) await p.evaluate(()=>closeTabMenu());
  /* paramètres : plus de tuile Architecture, mais Objectifs planning reste */
  await p.evaluate(()=>{ projParamEdit(); }); await p.waitForTimeout(500);
  const tiles=await p.evaluate(()=>[...document.querySelectorAll('#paWin .pa-lb,#modalBody .pa-lb')].map(x=>x.textContent));
  ok(!tiles.some(t=>/Architecture/.test(t)),tg+' : tuile Architecture absente '+tiles.join('|'));
  ok(tiles.some(t=>/Objectifs/.test(t)),tg+' : Objectifs planning présent '+tiles.join('|'));
  await p.evaluate(()=>{ try{ closeModal(); }catch(e){} });
  /* vue globale : bouton Niveau, 3D, tous les niveaux */
  await p.evaluate(()=>{ try{ showPage('vueglobale'); }catch(e){} }); await p.waitForTimeout(700);
  ok(await p.evaluate(()=>/niveau/i.test((document.getElementById('page-vueglobale')||document.body).innerText)),tg+' : vue globale montre Niveau');
  /* tableau des ouvrages : colonne Niveau et filtre Niveau */
  await p.evaluate(()=>{ window.pjOpenLib(); window.beMissionOpen(state.missions[0]); }); await p.waitForTimeout(900);
  const th=await p.evaluate(()=>[...document.querySelectorAll('#pjDb th')].map(x=>x.textContent.trim()));
  ok(th.includes('Niveau'),tg+' : colonne Niveau présente '+th.join('|'));
  await p.evaluate(()=>{ const f=document.querySelector('[data-act="filt"]'); if(f) f.click(); }); await p.waitForTimeout(400);
  ok(await p.evaluate(()=>!!document.querySelector('.fc[data-k="niv"]')),tg+' : filtre Niveau présent dans la barre de filtres (bouton filtre BE déjà masqué avant)'); await p.evaluate(()=>{ document.body.click(); });
  /* formulaire d'ouvrage : champ Niveau présent */
  await p.evaluate(()=>beOuvrageEdit('M1',null)); await p.waitForTimeout(500);
  ok(await p.evaluate(()=>!!document.getElementById('be-o-niv')),tg+' : champ Niveau dans le formulaire d’ouvrage');
  /* planning : graphe et Gantt avec l'ouvrage */
  await p.evaluate(()=>{ try{ closeModal(); }catch(e){} showPage('planif'); }); await p.waitForTimeout(900);
  for(const v of ['graphe','gantt']){ await p.evaluate(x=>{ try{ pjGraphSetView(x); }catch(e){} },v); await p.waitForTimeout(700); ok(await p.evaluate(()=>/Poutre|OVA/.test((document.getElementById('page-planif')||document.body).innerText)),tg+' : planning '+v+' montre l’ouvrage'); }
  ok(p.__errs.length===0,tg+' : aucune erreur de page '+p.__errs.slice(0,3).join(' | '));
  await p.__ctx.close();
 }
 /* ================= Construction ================= */
 for(const [w,h] of [[390,844],[1180,900]]){
  const tg='EG '+w; const p=await ouvre(b,'PEG',w,h);
    const men=await p.evaluate(()=>[...document.querySelectorAll('#pjBar .pj-n')].map(x=>x.textContent));
  ok(men.length===NIV.length&&men.includes('R+2')&&men.includes('Minarets'),tg+' : menu latéral avec la liste des niveaux '+men.length);
  if(w<900) await p.evaluate(()=>{ const m=document.getElementById('tabMenu'); if(m) m.classList.add('open'); });
  await p.waitForTimeout(400); await p.screenshot({path:path.join(CAP,'menu-construction-'+w+'.png')});
  if(w<900) await p.evaluate(()=>closeTabMenu());
  await p.evaluate(()=>{ window.pjOpenLib(); }); await p.waitForTimeout(700);
  ok(await p.evaluate(()=>[...document.querySelectorAll('#pjDb th')].some(x=>x.textContent.trim()==='Niveau')),tg+' : colonne Niveau présente dans le tableau des ouvrages');
  await p.evaluate(()=>{ projParamEdit(); }); await p.waitForTimeout(500);
  ok(await p.evaluate(()=>[...document.querySelectorAll('#paWin .pa-lb,#modalBody .pa-lb')].some(x=>/Architecture/.test(x.textContent))),tg+' : tuile Architecture présente');
  ok(p.__errs.length===0,tg+' : aucune erreur de page '+p.__errs.slice(0,3).join(' | '));
  await p.__ctx.close();
 }
 await b.close(); console.log((n-bad)+'/'+n+' vérifications réussies'); process.exit(bad?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
