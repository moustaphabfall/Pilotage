/* Test navigateur de la démonstration en 7 projets : double du serveur (aucun réseau). Création idempotente, chargement par projet sans fuite, reprise, retrait limité au préfixe DEMO-, projets réels intacts, pas de défilement horizontal.
   Lancer : node tests/demo-7-projets.e2e.js   (playwright et chromium requis ; --allow-file-access-from-files est ajouté) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const INIT=()=>{ const of=window.fetch; window.fetch=function(u){ if(typeof u==='string'&&/^demo\//.test(u)) return new Promise((res,rej)=>{ const x=new XMLHttpRequest(); x.open('GET',u); x.onload=()=>res({ok:true,json:()=>Promise.resolve(JSON.parse(x.responseText))}); x.onerror=()=>rej(new Error('xhr')); x.send(); }); return of.apply(this,arguments); }; };
/* double du serveur : projets, états, appels */
const DOUBLE=()=>{
 const S={projets:[{id:'TEST',nom:'TEST'},{id:'REEL2',nom:'Chantier réel 2'},{id:'DEMO-C9',nom:'Démo · autre'}],etats:{},appels:[],boom:null,charges:[]};
 const copie=(o)=>JSON.parse(JSON.stringify(o));
 window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',global:true,mrole:'admin',projets:S.projets};
 state.tasks=[{id:'T-001',quoi:'Ouvrage réel TEST',niveau:'R+0',etat:'afaire',pct:10,mbf:{projet:'Réel'}}]; state.nextNum=2; try{ ensureRdcPlan(); }catch(e){}
 S.etats.REEL2=JSON.stringify(Object.assign(copie(state),{tasks:[{id:'T-900',quoi:'Ouvrage réel 2',niveau:'R+0',etat:'fait',pct:100,mbf:{projet:'Réel 2'}}]}));
 S.etats.TEST=JSON.stringify(state); S.avant={TEST:S.etats.TEST,REEL2:S.etats.REEL2};
 const E=window.dcDemo7.env; window.__S=S;
 E.creer=async(id,nom)=>{ S.appels.push(['creer',id,nom]); if(S.projets.some(p=>p.id===id)) throw new Error('duplicate key'); S.projets.push({id,nom}); S.etats[id]=JSON.stringify(Object.assign(copie(state),{tasks:[],plans:[],zonesChantier:[],finDocs:[],projetsMission:[],batiments:[],niveaux:[],nivBat:{},demarches:[]})); };
 E.basculer=async(id)=>{ S.appels.push(['basculer',id]); S.etats[window.PILOTAGE_PROJET.id]=JSON.stringify(state); state=JSON.parse(S.etats[id]); window.PILOTAGE_PROJET.id=id; await window.dcDemo7.boot(); };
 E.attendreSauvegarde=async()=>{ S.etats[window.PILOTAGE_PROJET.id]=JSON.stringify(state); };
 E.attendreProjet=async()=>true;
 const ch0=E.charger; E.charger=async(o)=>{ S.charges.push([window.PILOTAGE_PROJET.id,o.only]); if(S.boom===o.only){ S.boom=null; throw new Error('Coupure simulée'); } return ch0(o); };
 E.supprimer=async(id)=>{ S.appels.push(['supprimer',id]); S.projets.splice(S.projets.findIndex(p=>p.id===id),1); delete S.etats[id]; };
 E.archiver=async(id)=>{ S.appels.push(['archiver',id]); };
 E.recharger=()=>{}; E.resume=async(id)=>{ S.appels.push(['resume',id]); return true; };
};
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox','--allow-file-access-from-files']});
 for(const w of [1100,820,390]){
  const p=await b.newPage({viewport:{width:w,height:900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort()); await p.addInitScript(INIT);
  await p.goto(URL_); await p.waitForTimeout(2000); await p.evaluate(DOUBLE);
  /* 1. l'écran propose les deux modes ; le mode un seul projet reste là */
  await p.evaluate(()=>window.dcV2Open()); await p.waitForTimeout(300);
  let ui=await p.evaluate(()=>({un:!!document.querySelector('[data-dc="demo_charger"]'),sept:!!document.querySelector('[data-dc="demo7_creer"]'),ret:!!document.querySelector('[data-dc="demo7_retirer"]'),retOff:(document.querySelector('[data-dc="demo7_retirer"]')||{}).disabled,scroll:document.getElementById('modalBody').scrollWidth-document.getElementById('modalBody').clientWidth}));
  ok(ui.un&&ui.sept&&ui.ret,w+' : les deux modes sont présents'); ok(ui.retOff===true,w+' : retrait grisé tant qu’aucun projet de démonstration'); ok(ui.scroll<=0,w+' : pas de défilement horizontal de l’écran de démonstration');
  /* 2. création + chargement par projet */
  await p.evaluate(()=>window.dcDemo7.demarrer()); await p.waitForTimeout(500);
  let r=await p.evaluate(()=>{ const S=window.__S, out={projets:S.projets.map(p=>p.id),appels:S.appels.filter(a=>a[0]==='creer').map(a=>a[1]),noms:S.projets.filter(p=>/^DEMO-C[1-7]$/.test(p.id)).map(p=>p.nom),pid:window.PILOTAGE_PROJET.id,job:window.dcDemo7.lire(),charges:S.charges,fuite:[],comptes:{}};
   for(let i=1;i<=7;i++){ const id='DEMO-C'+i, st=JSON.parse(S.etats[id]); const t=st.tasks||[]; out.comptes[id]=t.length;
    t.forEach(x=>{ if(String(x.id).indexOf('DEMO-T-')===0&&(!x.demo||x.demoProjet!==id||x.demoChantier)) out.fuite.push(id+' marque '+x.id); if(String(x.id).indexOf('DEMO-T-')!==0&&String(x.niveau).indexOf('C'+i+' Démo')!==0) out.fuite.push(id+' tâche étrangère '+x.id); if(!new RegExp('^(C'+i+'-|Sol |Plafond |Murs)').test(x.quoi)) out.fuite.push(id+' autre chantier '+x.quoi); });
    (st.projetsMission||[]).forEach(m=>{ if(m.id!=='DEMO-PJM-c'+i) out.fuite.push(id+' projetMission '+m.id); }); (st.plans||[]).forEach(pl=>{ if(pl.id!=='PL-RDC'&&pl.id.indexOf('DEMO-PL-c'+i+'-')!==0) out.fuite.push(id+' plan '+pl.id); }); (st.batiments||[]).forEach(bt=>{ if(bt.id!=='B1'&&bt.id!=='DEMO-B-c'+i) out.fuite.push(id+' bat '+bt.id); }); (st.finDocs||[]).forEach(f=>{ if(String(f.id).indexOf('DEMO-FIN-')!==0||(f.id.indexOf('-C'+i+'-')<0&&f.id.indexOf('-'+'C'+i+'-')<0&&String(f.id).replace(/^DEMO-FIN-[DSF]-/,'').indexOf('C'+i+'-')!==0)) out.fuite.push(id+' fin '+f.id); });
    if((st.demarches||[]).length) out.fuite.push(id+' démarches'); }
   const sig=(js)=>{ const st=typeof js==='string'?JSON.parse(js):js; return JSON.stringify({t:(st.tasks||[]).filter(t=>t.id==='T-001'||t.id==='T-900').map(t=>[t.id,t.quoi,t.pct,t.etat]),d:JSON.stringify(st).indexOf('DEMO-')>=0}); }; window.__sig=sig; out.reel2=sig(S.etats.REEL2)===sig(S.avant.REEL2)&&S.etats.REEL2===S.avant.REEL2; out.rendu=sig(state)===sig(S.avant.TEST); return out; });
  ok(r.appels.length===7&&r.appels.join()==='DEMO-C1,DEMO-C2,DEMO-C3,DEMO-C4,DEMO-C5,DEMO-C6,DEMO-C7',w+' : sept créations demandées '+r.appels.join());
  ok(r.noms.length===7&&r.noms.every(x=>/^Démo · /.test(x)),w+' : noms « Démo · … » '+r.noms.join('|'));
  ok(r.pid==='TEST'&&!r.job,w+' : retour au projet d’origine, opération terminée ('+r.pid+')');
  ok(r.fuite.length===0,w+' : aucune fuite entre projets '+r.fuite.slice(0,4).join(';')); ok(Object.keys(r.comptes).every(k=>r.comptes[k]>60),w+' : chaque projet a ses ouvrages '+JSON.stringify(r.comptes));
  ok(r.reel2&&r.rendu,w+' : projets réels intacts (TEST et REEL2)'); ok(r.charges.length===7&&r.charges.every(c=>c[0]==='DEMO-C'+c[1].slice(1)),w+' : chaque chargement dans son projet '+JSON.stringify(r.charges));
  /* 3. idempotence : second passage, rien de recréé, mêmes données */
  const av=await p.evaluate(()=>({creer:window.__S.appels.filter(a=>a[0]==='creer').length,etats:JSON.stringify(Object.keys(window.__S.etats).filter(k=>/^DEMO-C[1-7]$/.test(k)).map(k=>JSON.parse(window.__S.etats[k]).tasks.length))}));
  await p.evaluate(()=>window.dcDemo7.demarrer()); await p.waitForTimeout(300);
  const ap=await p.evaluate(()=>({creer:window.__S.appels.filter(a=>a[0]==='creer').length,etats:JSON.stringify(Object.keys(window.__S.etats).filter(k=>/^DEMO-C[1-7]$/.test(k)).map(k=>JSON.parse(window.__S.etats[k]).tasks.length)),pid:window.PILOTAGE_PROJET.id}));
  ok(ap.etats===av.etats,w+' : second passage sans doublon d’ouvrages'); ok(ap.pid==='TEST','retour après le second passage');
  /* 4. retrait : seulement DEMO-C1..C7 marqués Démo ; DEMO-C9 et DEMO-C5 sans marque intacts ; refusé dans un projet de démonstration */
  await p.evaluate(()=>{ window.__S.projets.find(x=>x.id==='DEMO-C5').nom='Sans marque'; });
  const refus=await p.evaluate(async()=>{ const id=window.PILOTAGE_PROJET.id; window.PILOTAGE_PROJET.id='DEMO-C3'; let m=''; try{ await window.dcDemo7.retirer(); }catch(e){ m=e.message; } window.PILOTAGE_PROJET.id=id; return m; });
  ok(/Ouvrez d’abord/.test(refus),w+' : retrait refusé depuis un projet de démonstration');
  const ret=await p.evaluate(async()=>{ const res=await window.dcDemo7.retirer(), S=window.__S; return {res,ids:S.projets.map(p=>p.id),suppr:S.appels.filter(a=>a[0]==='supprimer').map(a=>a[1]),reel:S.etats.REEL2===S.avant.REEL2&&window.__sig(state)===window.__sig(S.avant.TEST)}; });
  ok(ret.suppr.every(x=>/^DEMO-C[1-7]$/.test(x))&&!ret.suppr.includes('DEMO-C5')&&!ret.suppr.includes('DEMO-C9'),w+' : suppression limitée aux projets marqués '+ret.suppr.join())&&0; ok(ret.ids.includes('TEST')&&ret.ids.includes('REEL2')&&ret.ids.includes('DEMO-C9')&&ret.ids.includes('DEMO-C5'),w+' : projets réels, DEMO-C9 et DEMO-C5 conservés '+ret.ids.join()); ok(ret.reel,w+' : données réelles intactes après retrait'); ok(ret.res.ignores===1,w+' : un projet sans marque ignoré');
  ok(errs.length===0,w+' : aucune erreur de page '+errs.join('|'));
  await p.close();
 }
 /* 4b. un projet DEMO-Cn existant sans la marque Démo n'est ni réutilisé ni touché */
 { const p=await b.newPage({viewport:{width:1100,height:900}}); await p.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort()); await p.addInitScript(INIT); await p.goto(URL_); await p.waitForTimeout(2000); await p.evaluate(DOUBLE);
  await p.evaluate(()=>{ window.__S.projets.push({id:'DEMO-C2',nom:'Projet à moi'}); window.__S.etats['DEMO-C2']=JSON.stringify({tasks:[{id:'X',quoi:'À moi'}]}); });
  await p.evaluate(()=>window.dcDemo7.demarrer()); await p.waitForTimeout(300);
  const q=await p.evaluate(()=>({job:window.dcDemo7.lire(),c2:window.__S.etats['DEMO-C2'],ch:window.__S.charges.length}));
  ok(q.job&&/pas marqué/.test(q.job.erreur||'')&&JSON.parse(q.c2).tasks.length===1&&q.ch===0,'projet existant sans marque : refus, rien chargé ni modifié '+JSON.stringify(q.job&&q.job.erreur)); await p.close(); }
 /* 5. reprise après une coupure et écran d'avancement (1100 puis 390) */
 for(const w of [1100,390]){
  const p=await b.newPage({viewport:{width:w,height:844}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort()); await p.addInitScript(INIT);
  await p.goto(URL_); await p.waitForTimeout(2000); await p.evaluate(DOUBLE);
  await p.evaluate(()=>{ window.__S.boom='c3'; });
  await p.evaluate(()=>window.dcDemo7.demarrer()); await p.waitForTimeout(500);
  let e1=await p.evaluate(()=>({job:window.dcDemo7.lire(),charges:window.__S.charges.map(c=>c[1]),ov:!!document.querySelector('.dcD7'),txt:(document.querySelector('.dcD7')||{innerText:''}).innerText,btn:!!document.querySelector('[data-d7="reprendre"]'),scroll:(()=>{ const bx=document.querySelector('.dcD7 .box'); return bx?bx.scrollWidth-bx.clientWidth:0; })(),doc:document.documentElement.scrollWidth-document.documentElement.clientWidth,petits:[...document.querySelectorAll('.dcD7 button')].filter(x=>{ const r=x.getBoundingClientRect(); return r.height<43||r.width<43; }).length}));
  ok(e1.job&&e1.job.erreur&&e1.job.done['DEMO-C1']&&e1.job.done['DEMO-C2']&&!e1.job.done['DEMO-C3'],w+' : coupure au 3e chantier : état gardé '+JSON.stringify(e1.job&&e1.job.done)); ok(e1.ov&&e1.btn,w+' : écran avec bouton Reprendre'); ok(e1.scroll<=0&&e1.doc<=0,w+' : écran d’avancement sans défilement horizontal'); ok(e1.petits===0,w+' : boutons de l’écran d’avancement >= 44 px');
  await p.evaluate(()=>{ const j=window.dcDemo7.lire(); delete j.erreur; localStorage.setItem('dc_demo7_job',JSON.stringify(j)); return window.dcDemo7.avancer(); }); await p.waitForTimeout(500);
  let e2=await p.evaluate(()=>({job:window.dcDemo7.lire(),charges:window.__S.charges.map(c=>c[1]),pid:window.PILOTAGE_PROJET.id,msg:localStorage.getItem('dc_demo7_msg'),ov:(document.querySelector('.dcD7')||{innerText:''}).innerText}));
  ok(!e2.job&&e2.pid==='TEST',w+' : reprise terminée et retour au projet d’origine'); ok(e2.charges.join()==='c1,c2,c3,c3,c4,c5,c6,c7','C1 et C2 non rechargés à la reprise '+e2.charges.join()); ok(/Terminé/.test(e2.ov),w+' : message de fin');
  /* démarrage de page : opération trouvée sans déclenchement automatique = confirmation demandée */
  await p.evaluate(()=>{ window.dcDemo7.fermer(); localStorage.setItem('dc_demo7_job',JSON.stringify({v:1,phase:'charge',orig:'TEST',done:{},noms:{},cur:'',auto:false})); return window.dcDemo7.boot(); });
  const e3=await p.evaluate(()=>({btns:[...document.querySelectorAll('[data-d7]')].map(x=>x.getAttribute('data-d7')).join(),job:!!window.dcDemo7.lire()})); ok(e3.btns==='reprendre,abandonner','une opération interrompue demande confirmation '+e3.btns);
  await p.evaluate(()=>document.querySelector('[data-d7="abandonner"]').click()); ok(!(await p.evaluate(()=>window.dcDemo7.lire())),'abandon efface l’opération');
  ok(errs.length===0,w+' : aucune erreur de page (reprise) '+errs.join('|'));
  await p.close();
 }
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
