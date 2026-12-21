/* v629 — Espace Bureau d'études (activité Ingénierie) : aucune notion de niveau dans l'interface ; Construction : niveaux inchangés.
   Les niveaux déjà saisis restent dans les données (on masque, on n'efface rien).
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
/* éléments visibles qui parlent de niveau (texte, listes déroulantes, colonnes) */
const visibles=p=>p.evaluate(()=>{ const out=[]; const vis=e=>{ for(let h=e;h;h=h.parentElement){ const cs=getComputedStyle(h); if(cs.display==='none'||cs.visibility==='hidden') return false; } const r=e.getBoundingClientRect(); return r.width>0&&r.height>0; };
 const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT); let x; while(x=w.nextNode()){ const t=x.nodeValue.trim(); if(!t||!/niveau|\bR\+\d|\bRDC\b|FONDATIONS|LONGRINES|Minarets|Toiture/i.test(t)) continue; const e=x.parentElement; if(!e||e.closest('script,style,option,#qaPanel')) continue; if(vis(e)) out.push(t.slice(0,50)); }
 document.querySelectorAll('select').forEach(s=>{ if(vis(s)&&/niveau|R\+\d|RDC/i.test([...s.options].map(o=>o.text).join('|')+s.id)) out.push('select#'+s.id); });
 return out; });
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 /* ================= BE ================= */
 for(const [w,h] of [[390,844],[1180,900]]){
  const tg='BE '+w; const p=await ouvre(b,'PBE',w,h);
  ok(await p.evaluate(()=>window.pgSansNiveaux()===true),tg+' : espace reconnu comme sans niveaux');
  const menu=await p.evaluate(()=>({n:document.querySelectorAll('#pjBar .pj-n').length,lvw:document.querySelectorAll('#pjBar .pj-lvw').length,items:[...document.querySelectorAll('#pjBar .pj-it .pj-nm')].map(x=>x.textContent)}));
  ok(menu.n===0&&menu.lvw===0,tg+' : menu latéral sans liste de niveaux '+JSON.stringify(menu));
  ok(await p.evaluate(()=>[...document.querySelectorAll('#pjBar .pj-it')].some(x=>x.dataset.pj==='PBE')),tg+' : le projet BE reste dans le menu');
  ok(await p.evaluate(N=>state.niveaux.length===N&&state.tasks.some(t=>t.id==='OVA'&&t.niveau==='R+1'),NIV.length),tg+' : les niveaux déjà saisis restent dans les données');
  if(w>=900){ /* captures du menu latéral */ } else { await p.evaluate(()=>{ const m=document.getElementById('tabMenu'); if(m) m.classList.add('open'); }); }
  await p.waitForTimeout(400); await p.screenshot({path:path.join(CAP,'menu-BE-'+w+'.png')});
  if(w<900) await p.evaluate(()=>closeTabMenu());
  /* pages et fenêtres : aucun niveau visible */
  const pages=['dashboard','vueglobale','missions','planif','refac','rapports'];
  for(const pg of pages){ await p.evaluate(g=>{ try{ showPage(g); }catch(e){} },pg); await p.waitForTimeout(600); const v=await visibles(p); ok(v.length===0,tg+' : page '+pg+' sans niveau visible '+JSON.stringify(v.slice(0,5))); }
  await p.evaluate(()=>{ window.__pjKeep=true; window.pjOpenLib(); window.beMissionOpen(state.missions[0]); }); await p.waitForTimeout(900);
  const th=await p.evaluate(()=>[...document.querySelectorAll('#pjDb th')].map(x=>x.textContent.trim()));
  ok(th.length>3&&!th.includes('Niveau'),tg+' : tableau des ouvrages sans colonne Niveau '+th.join('|'));
  ok((await visibles(p)).length===0,tg+' : tableau des ouvrages sans niveau visible '+JSON.stringify((await visibles(p)).slice(0,5)));
  /* filtre : pas de choix « Niveau » */
  await p.evaluate(()=>{ const f=document.querySelector('[data-act="filt"]'); if(f) f.click(); }); await p.waitForTimeout(400);
  ok(await p.evaluate(()=>!document.querySelector('.fc[data-k="niv"]')||document.querySelector('.fc[data-k="niv"]').offsetParent===null),tg+' : pas de filtre Niveau'); await p.evaluate(()=>{ document.body.click(); });
  /* nouvel ouvrage : pas de champ niveau, création possible, valeur déjà saisie conservée */
  await p.evaluate(()=>beOuvrageEdit('M1',null)); await p.waitForTimeout(500);
  ok(await p.evaluate(()=>!document.getElementById('be-o-niv')&&!/Niveau/.test((document.getElementById('modalBody')||document.body).innerText.replace(/Type d’ouvrage/g,''))),tg+' : formulaire d’ouvrage sans champ niveau');
  const crea=await p.evaluate(()=>{ document.getElementById('be-o-n').value='Poutre P9'; beOuvrageSave('M1',null); const m=beMissionsAll()[0]; const o=(m.ouvrages||[]).find(x=>x.nom==='Poutre P9'); return o?{niveauId:o.niveauId,ok:true}:{ok:false}; });
  ok(crea.ok&&crea.niveauId==='',tg+' : un ouvrage se crée sans niveau '+JSON.stringify(crea));
  const cons=await p.evaluate(()=>{ const m=beMissionsAll()[0]; const o=m.ouvrages.find(x=>x.nom==='Poutre P9'); o.niveauId='NV-ancien'; beOuvrageEdit('M1',o.id); document.getElementById('be-o-n').value='Poutre P9 bis'; beOuvrageSave('M1',o.id); return m.ouvrages.find(x=>x.id===o.id).niveauId; });
  ok(cons==='NV-ancien',tg+' : un niveau déjà saisi n’est pas effacé à l’enregistrement ('+cons+')');
  /* fiche, document, paramètres, planning (graphe et Gantt) sans niveau et sans erreur */
  await p.evaluate(()=>{ try{ closeModal(); }catch(e){} openTaskDetail('OVA',{espace:'BE'}); }); await p.waitForTimeout(700); ok((await visibles(p)).length===0,tg+' : fiche d’ouvrage sans niveau '+JSON.stringify((await visibles(p)).slice(0,5)));
  await p.evaluate(()=>{ try{ closeModal(); }catch(e){} projParamEdit(); }); await p.waitForTimeout(500);
  const tiles=await p.evaluate(()=>[...document.querySelectorAll('#paWin .pa-lb,#modalBody .pa-lb')].map(x=>x.textContent)); ok(!tiles.some(t=>/Architecture|Objectifs/.test(t)),tg+' : paramètres sans Architecture ni objectifs par niveau '+tiles.join('|')); ok((await visibles(p)).length===0,tg+' : paramètres sans niveau');
  await p.evaluate(()=>{ try{ closeModal(); }catch(e){} showPage('planif'); }); await p.waitForTimeout(900);
  for(const v of ['graphe','gantt']){ await p.evaluate(x=>{ try{ pjGraphSetView(x); }catch(e){} },v); await p.waitForTimeout(700); ok((await visibles(p)).length===0,tg+' : planning '+v+' sans niveau '+JSON.stringify((await visibles(p)).slice(0,4))); ok(await p.evaluate(()=>/Poutre|OVA/.test((document.getElementById('page-planif')||document.body).innerText)),tg+' : planning '+v+' montre l’ouvrage'); }
  ok(await p.evaluate(()=>!document.getElementById('page-chantier')||(showPage('chantier'),!document.getElementById('page-chantier').classList.contains('active'))),tg+' : le mode chantier n’est pas ouvert en BE');
  /* calculs / exports qui lisent le niveau : valeur vide, aucune erreur */
  const calc=await p.evaluate(()=>{ try{ const t=taskBase('Z1','Dalle D1','',{missionId:'M1'}); return {niv:t.niveau,res:(typeof ptCompute==='function')?!!ptCompute({dimPT:{},id:'Z1',quoi:'x',nom:'x',niveau:''},true):true}; }catch(e){ return {err:String(e)}; } });
  ok(!calc.err,tg+' : calcul avec niveau vide sans erreur '+JSON.stringify(calc));
  ok(p.__errs.length===0,tg+' : aucune erreur de page '+p.__errs.slice(0,3).join(' | '));
  await p.__ctx.close();
 }
 /* ================= Construction ================= */
 for(const [w,h] of [[390,844],[1180,900]]){
  const tg='EG '+w; const p=await ouvre(b,'PEG',w,h);
  ok(await p.evaluate(()=>window.pgSansNiveaux()===false),tg+' : espace Construction : niveaux gardés');
  const men=await p.evaluate(()=>[...document.querySelectorAll('#pjBar .pj-n')].map(x=>x.textContent));
  ok(men.length===NIV.length&&men.includes('R+2')&&men.includes('Minarets'),tg+' : menu latéral avec la liste des niveaux '+men.length);
  if(w<900) await p.evaluate(()=>{ const m=document.getElementById('tabMenu'); if(m) m.classList.add('open'); });
  await p.waitForTimeout(400); await p.screenshot({path:path.join(CAP,'menu-construction-'+w+'.png')});
  if(w<900) await p.evaluate(()=>closeTabMenu());
  await p.evaluate(()=>{ window.pjOpenLib(); }); await p.waitForTimeout(700);
  ok(await p.evaluate(()=>[...document.querySelectorAll('#pjDb th')].some(x=>x.textContent.trim()==='Niveau')),tg+' : colonne Niveau présente dans le tableau des ouvrages');
  ok(await p.evaluate(()=>document.querySelectorAll('.pg-sn-off').length===0&&!document.body.classList.contains('pg-sans-niv')),tg+' : rien n’est masqué');
  ok(p.__errs.length===0,tg+' : aucune erreur de page '+p.__errs.slice(0,3).join(' | '));
  await p.__ctx.close();
 }
 await b.close(); console.log((n-bad)+'/'+n+' vérifications réussies'); process.exit(bad?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
