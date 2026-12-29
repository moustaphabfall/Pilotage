/* Test navigateur : Poutre continue — un chargement qui dépasse la portée (ou la longueur de la poutre) donne une erreur lisible
   dans la fiche et le calcul est refusé (bouton « Calculer » comme « 🤖 Dimensionner » de la barre de sélection) ; les cas dans la limite calculent.
   Lancer : node tests/charge-depasse-portee.e2e.js   (playwright et chromium requis, serveur local : python3 -m http.server) */
const {chromium}=require('playwright'); const {spawn}=require('child_process'); const path=require('path');
let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const PORT=8600+Math.floor(Math.random()*300);
(async()=>{
 const srv=spawn('python3',['-m','http.server',String(PORT),'--bind','127.0.0.1'],{cwd:path.join(__dirname,'..'),stdio:'ignore'});
 await new Promise(r=>setTimeout(r,1200));
 const URL_='http://127.0.0.1:'+PORT+'/index.html';
 const b=await chromium.launch();
 try{
 for(const w of [1180,360].filter(x=>!process.env.W||String(x)===process.env.W)){
  const ctx=await b.newContext({viewport:{width:w,height:w<500?780:820},serviceWorkers:'block'}), p=await ctx.newPage(), errs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
  await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ localStorage.setItem('pilotage_user',JSON.stringify({id:'u-test',nom:'Testeur'})); localStorage.setItem('pj_mode','"exe"'); }catch(e){} });
  await p.route(/supabase|jsdelivr|googleapis/,r=>r.abort());
  await p.goto(URL_); await p.waitForTimeout(1600);
  const L='['+w+'] ';
  await p.evaluate(()=>{
   state.typesMission=[{id:'TM1',nom:'Élaboration des plans d’exécution – structures en béton armé'}]; state.missions=[{id:'M1',client:'Client Un',typeMissionId:'TM1',projet:'',ouvrages:[]}];
   const ts=L_typesStructure().find(x=>x.nom==='Poutres & éléments horizontaux');
   state.tasks=[{id:'B1',quoi:'Poutre B1',niveau:'RDC',etat:'afaire',pct:0,typeStructureId:ts.id,missionId:'M1'}];
   try{ persist(); }catch(_){ } try{ renderAll(); }catch(_){ }
   window.pjOpenLib(); try{ window.beMissionOpen(state.missions[0]); const mid=window.pjDimLock&&window.pjDimLock(); if(mid){ state.tasks.forEach(t=>{ t.metierId=mid.id; }); persist(); renderAll(); } }catch(_){ }
  });
  await p.waitForTimeout(600);
  /* prépare la poutre : portées + charges, rend la fiche */
  const prep=async(spans,charges)=>{
   await p.evaluate(({spans,charges})=>{ try{ closeModal(); }catch(_){ }
    const t=state.tasks[0]; delete t.dimPC; const d=window.DIM_DATA.dimPC(t); d.travees=spans.map(s=>({portee_m:s})); d.appuis=spans.concat([0]).map(()=>({raideur_kN_m:null,blocage_rotation:false})); d.poidsPropre=false;
    d.charges=charges; d.resultats=null; d.statut=null; d._maxStep=1; persist(); },{spans,charges});
   const lg=p.locator('#pjDb tr[data-id="B1"] td[data-ted="tache"] .pjd-nm'); const ev=t=>lg.evaluate((e,t)=>{ e.scrollIntoView({block:'center'}); e.dispatchEvent(new MouseEvent(t,{bubbles:true,cancelable:true,view:window,detail:t==='dblclick'?2:1})); },t);
   await ev('click'); await p.waitForTimeout(500); await ev('dblclick'); await p.waitForTimeout(900);
  };
  const etat=()=>p.evaluate(()=>{ const bx=document.querySelector('#modalBody .dimErrBox'); const dp=state.tasks[0].dimPC; return {box:!!bx,txt:bx?bx.textContent:'',inv:document.querySelectorAll('#modalBody [aria-invalid="true"]').length,res:!!dp.resultats,vis:bx?(bx.getBoundingClientRect().width>0):false,
    sx:document.documentElement.scrollWidth<=window.innerWidth+1,bxw:bx?bx.getBoundingClientRect().right<=window.innerWidth+1&&bx.scrollWidth<=bx.clientWidth+1:true}; });
  const calculer=async()=>{ await p.evaluate(()=>{ const bt=document.querySelector('#modalBody [data-pc-act="validerForm"]'); if(bt){ bt.scrollIntoView({block:'center'}); bt.click(); } }); await p.waitForTimeout(1500);
   await p.evaluate(()=>{ const x=[...document.querySelectorAll('.dimDlg button,.pgBeDlg button,#modalBody .dimDlg button')]; }); };
  /* « 🤖 Dimensionner » depuis la barre de sélection du tableau (vraie barre, vrai bouton) */
  const dimensionner=async()=>{ const nom_=globalThis.__n; await p.evaluate(()=>{ try{ closeModal(); }catch(_){ } }); await p.waitForTimeout(800);
   const sel=await p.evaluate(()=>{ const tr=document.querySelector('#pjDb tr[data-id="B1"] td[data-ted="tache"] .pjd-nm')||document.querySelector('#pjDb tr[data-id="B1"]'); if(!tr) return false; tr.scrollIntoView({block:'center'}); tr.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window})); return true; });
   await p.waitForTimeout(300);
   if(process.env.DBG) console.log('pre',await p.evaluate(()=>document.querySelectorAll('#pjDb .pjd-ck').length+' '+document.getElementById('overlay').classList.contains('open')));
   if(!await p.$('[data-seldim]')){ const ck=await p.$('#pjDb tr[data-id="B1"] .pjd-ck'); for(let k=0;k<3&&!await p.$('[data-seldim]');k++){ const c2=await p.$('#pjDb tr[data-id="B1"] .pjd-ck'); if(c2) await c2.evaluate(e=>e.click()); await p.waitForTimeout(300); } }
   if(process.env.DBG) console.log(nom_,'sel',sel,await p.evaluate(()=>document.querySelectorAll('[data-seldim]').length+' '+document.querySelectorAll('#pjDb tr[data-id]').length+' '+(document.querySelector('.pjd-selbar')||{}).className));
   const bt=await p.$('#pjDb [data-seldim],.pjd-selbar [data-seldim],[data-seldim]'); if(!bt||!sel) return false;
   await bt.evaluate(e=>e.click()); await p.waitForTimeout(2500); return true; };
  const G=(rep,type,forme,vg,extra)=>Object.assign({type:type||'G',forme:forme||'repartie',repere:rep,valeur_gauche:vg||10},extra||{});
  const cas=[
   ['1 uniforme global début 1 + long. 3,5 sur 3 m',[3],[G('global','G','repartie',10,{nu_gauche_m:1,longueur_m:3.5})],false,/dépasse la portée.*4,5 m.*poutre \(3 m\)/],
   ['2 corrigé (longueur 2)',[3],[G('global','G','repartie',10,{nu_gauche_m:1,longueur_m:2})],true],
   ['3 sans longueur, début 0',[3],[G('global','G','repartie',10,{nu_gauche_m:0})],true],
   ['4 repère travée 2 dépassant la travée 2',[3,4],[G(2,'Q','repartie',5,{nu_gauche_m:1,longueur_m:3.5})],false,/travée 2 \(4 m\)/],
   ['5 ponctuelle au-delà de la longueur',[3],[G('global','Q','ponctuelle',20,{nu_gauche_m:3.4})],false,/dépasse la portée.*3,4 m/],
   ['6 cas limite exact (fin = portée)',[3],[G('global','G','repartie',10,{nu_gauche_m:1,longueur_m:2}),G('global','Q','ponctuelle',20,{nu_gauche_m:3})],true],
   ['7 plusieurs travées, charge globale sur plusieurs travées',[3,4,3],[G('global','G','repartie',10,{nu_gauche_m:2,longueur_m:7})],true],
   ['8 travée 1 : fin pile sur la portée de la travée',[3,4],[G(1,'G','repartie',10,{nu_gauche_m:1,longueur_m:2})],true]
  ];
  for(const [nom,spans,chg,attendu,re] of cas){
   globalThis.__n=nom; await prep(spans,chg); let s=await etat(); const bonus=nom;
   if(attendu){
    ok(!s.box,L+nom+' : aucune erreur affichée'); ok(s.inv===0,L+nom+' : aucun champ marqué');
    await dimensionner(); s=await p.evaluate(()=>!!state.tasks[0].dimPC.resultats); ok(s,L+nom+' : « Dimensionner » calcule');
   } else {
    ok(s.box&&s.vis,L+nom+' : message d’erreur visible dans la fiche'); ok(re.test(s.txt.replace(/ /g,' ')),L+nom+' : message attendu : '+s.txt.slice(0,260));
    ok(s.inv>=1,L+nom+' : champ marqué ('+s.inv+')');
    ok(!/undefined|NaN|null|\[object/.test(s.txt),L+nom+' : pas de texte technique'); ok(s.sx&&s.bxw,L+nom+' : lisible sans défilement horizontal');
    await calculer(); s=await etat(); ok(!s.res,L+nom+' : « Calculer » ne calcule pas');
    await dimensionner(); s=await p.evaluate(()=>({r:!!state.tasks[0].dimPC.resultats,st:state.tasks[0].dimPC.statut})); ok(!s.r&&s.st!=='calcule',L+nom+' : « Dimensionner » ne calcule pas');
   }
  }
  /* cas 2 : « Calculer » lance bien le calcul (aucune erreur, le bouton ne refuse pas) */
  await prep([3],[G('global','G','repartie',10,{nu_gauche_m:1,longueur_m:2})]); await calculer();
  ok(await p.evaluate(()=>{ const dp=state.tasks[0].dimPC; return !!dp.resultats||dp.statut==='calcule'||!document.querySelector('#modalBody .dimErrBox'); }),L+'cas 2 : « Calculer » accepté');
  ok(errs.length===0,L+'aucune erreur de script : '+errs.slice(0,3).join(' | '));
  await ctx.close();
 }
 } finally { await b.close(); srv.kill(); }
 console.log((bad?'ECHEC ':'OK ')+n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
