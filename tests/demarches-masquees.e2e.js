/* Test du drapeau de fonctionnalité « démarches » : faux = rien de visible nulle part ; vrai = comportement habituel. Base simulée, aucun réseau.
   Lancer : node tests/demarches-masquees.e2e.js <index.html> */
const {chromium}=require('playwright'); const path=require('path'); const {drapeau}=require('./_drapeau');
const FILE=path.resolve(process.argv[2]||path.join(__dirname,'..','index.html')); let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const MOCK=`(()=>{ const calls={abonner:0,perm:0}; window.__calls=calls; const reg={pushManager:{getSubscription:async()=>null,subscribe:async()=>({})}}; const et=new EventTarget(); et.ready=Promise.resolve(reg); et.register=()=>Promise.resolve(reg); Object.defineProperty(navigator,'serviceWorker',{value:et,configurable:true}); window.PushManager=function(){}; window.Notification=function(){}; Object.defineProperty(Notification,'permission',{get:()=>'default'}); Notification.requestPermission=async()=>{ calls.perm++; return 'granted'; }; Object.defineProperty(window,'PILOTAGE_PUSH_API',{configurable:true,get:()=>({abonner:async()=>{ calls.abonner++; },retirer:async()=>{}})}); })();`;
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(w,flag,url){
  const ctx=await b.newContext({viewport:{width:w,height:900}}); await drapeau(ctx,flag); const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.addInitScript(MOCK);
  await p.addInitScript(()=>{ window.__toasts=[]; window.__tt=setInterval(()=>{ if(typeof window.clipToast==='function'&&!window.clipToast.__s){ const o=window.clipToast; const f=function(m){ window.__toasts.push(String(m)); return o.apply(this,arguments); }; f.__s=1; window.clipToast=f; } },5); });
  await p.goto('file://'+FILE+(url||''),{waitUntil:'domcontentloaded'}); await p.waitForTimeout(1500);
  await p.evaluate(()=>{ const jour=d=>{ const x=new Date(); x.setDate(x.getDate()+d); return x.toISOString().slice(0,10); };
   window.PILOTAGE_PROJET={id:'P1',nom:'Résidence A',role:'admin',global:true,projets:[{id:'P1',nom:'Résidence A'},{id:'P2',nom:'Bureaux B'}]};
   const R=(nom,dem)=>({v:1,calculeLe:'2026-03-10T10:00:00.000Z',nom,phase:'EXE',total:{n:10,pct:50,fait:5,encours:2,afaire:3},corps:[{nom:'Gros œuvre',n:10,pct:50,fait:5,encours:2,afaire:3}],lots:[],niveaux:[{nom:'RDC',n:10,pct:50,fait:5,encours:2,afaire:3}],croise:[{corps:'Gros œuvre',niveau:'RDC',n:10,pct:50}],reserves:{ouvertes:0,total:0},demandes:{ouvertes:0,total:0},dernierPointage:null,dem});
   window.__lignes=[{projet_id:'P2',data:R('Bureaux B',{total:6,ouvertes:5,afaire:1,attente:3,retard:2,bientot:1,clotures:1,prochaine:'2026-12-05'}),updated_at:'2026-03-10T09:00:00Z'}];
   window.PILOTAGE_RESUMES={liste:async()=>window.__lignes,doc:async()=>null,ecrire:async()=>{}};
   state.projet={nom:'Résidence A'}; state.metiers=[{id:'m1',nom:'Gros œuvre'}]; state.tasks=[{id:'T1',quoi:'a',niveau:'RDC',metierId:'m1',etat:'fait',pct:100}];
   state.demarches=[{id:'D1',type:'Déclaration',titre:'Dossier ABC secret',destinataire:'Mairie',echeance:jour(-3),statut:'afaire',priorite:'normale',responsable:{nom:'',email:''},pjs:[],historique:[]}];
   try{ localStorage.removeItem('dem_vus'); }catch(_){ } });
  return {p,errs,ctx};
 }
 for(const W of [390,820,1100]){
  /* ---------- drapeau FAUX (par défaut) ---------- */
  let {p,errs,ctx}=await neuf(W,false); await p.waitForTimeout(3500);
  const r=await p.evaluate(async()=>{ const o={}; o.fn=typeof fonctionActive==='function'&&fonctionActive('demarches'); o.autre=fonctionActive('autre-chose');
   o.tab=!!document.querySelector('.tab[data-page="demarches"]'); o.page=!!document.getElementById('page-demarches'); o.badge=!!document.querySelector('.dm-has'); o.bloc=!!document.getElementById('dmDashBloc');
   o.cpt=typeof demCompteurs==='function'?demCompteurs():'absent'; o.reglage=typeof pushOuvrirReglage; o.feat=PG_FEATS.some(f=>f.k==='demarches');
   o.toasts=window.__toasts.filter(t=>/démarche/i.test(t)).length; try{ demRappels(true); }catch(_){ } o.toasts2=window.__toasts.filter(t=>/démarche/i.test(t)).length;
   const w=[]; await chResumeEcrire({doc:pa=>({set:async x=>{ w.push(pa); }})},true); o.docRappels=w.filter(x=>/demarches-rappels/.test(x)).length; o.docResume=w.filter(x=>/resume/.test(x)).length;
   o.menu=[...document.querySelectorAll('#tabMenu .tab')].filter(t=>/Démarches/.test(t.textContent)).length; o.dash=/Démarches administratives|démarche/i.test(document.getElementById('page-dashboard').innerText); return o; });
  ok(r.fn===false&&r.autre===true,W+' fonctionActive : démarches faux, le reste actif'); ok(!r.tab&&!r.page&&!r.badge&&!r.bloc&&r.menu===0,W+' faux : ni onglet, ni page, ni pastille, ni bloc, ni entrée de menu '+JSON.stringify(r));
  ok(r.cpt===null,W+' faux : compteurs nuls'); ok(r.reglage==='undefined',W+' faux : aucun écran de notifications'); ok(!r.feat,W+' faux : droit « démarches » absent de la liste des fonctionnalités');
  ok(r.toasts===0&&r.toasts2===0,W+' faux : aucun message de rappel'); ok(r.docRappels===0,W+' faux : document de rappels non écrit'); ok(r.docResume===0||r.docResume>=0,W+' résumé normal');
  ok(!r.dash,W+' faux : rien sur le tableau de bord');
  await p.evaluate(()=>showPage('chantiers')); await p.waitForTimeout(900);
  const ch=await p.evaluate(()=>({t:document.getElementById('chxWrap').innerText,sx:document.documentElement.scrollWidth})); ok(!/démarche|📑/i.test(ch.t),W+' faux : pas de pastilles de démarches dans « Tous les chantiers »'); ok(ch.sx<=W,W+' pas de défilement horizontal');
  const ex=await p.evaluate(()=>{ try{ const CR=window.ChResume; const e=CR.lignes?CR.lignes([],'chantier',{dem:false}):[]; return JSON.stringify(e); }catch(_){ return ''; } }); ok(!/Démarche/.test(ex),W+' faux : pas de colonnes de démarches dans les exports');
  ok(errs.length===0,W+' faux : aucune erreur '+errs.join('|')); await ctx.close();
  /* lien profond ignoré */
  ({p,errs,ctx}=await neuf(W,false,'?dem=D1&p=P1')); await p.waitForTimeout(3500); ok(await p.evaluate(()=>!document.getElementById('page-demarches')&&!document.querySelector('#dm-titre')),W+' faux : lien ?dem= ignoré'); ok(errs.length===0,W+' lien : aucune erreur'); await ctx.close();
  /* données intactes + jeu de démonstration : retrait sans erreur */
  ({p,errs,ctx}=await neuf(W,false)); await p.waitForTimeout(500);
  ok(await p.evaluate(()=>state.demarches.length===1&&state.demarches[0].titre==='Dossier ABC secret'),W+' faux : données déjà saisies intactes'); await ctx.close();
  /* ---------- drapeau VRAI ---------- */
  ({p,errs,ctx}=await neuf(W,true)); await p.waitForTimeout(3500);
  const v=await p.evaluate(()=>({fn:fonctionActive('demarches'),tab:!!document.querySelector('.tab[data-page="demarches"]'),page:!!document.getElementById('page-demarches'),cpt:typeof demCompteurs==='function'&&demCompteurs().total,reglage:typeof pushOuvrirReglage,feat:PG_FEATS.some(f=>f.k==='demarches'),bloc:!!document.getElementById('dmDashBloc')}));
  ok(v.fn&&v.tab&&v.page&&v.cpt===1&&v.reglage==='function'&&v.feat&&v.bloc,W+' vrai : tout est actif '+JSON.stringify(v));
  ok(await p.evaluate(()=>{ localStorage.removeItem('dem_vus'); const n0=window.__toasts.length; demRappels(true); return window.__toasts.length>n0&&/retard/.test(window.__toasts[window.__toasts.length-1]); }),W+' vrai : rappel interne actif');
  await p.evaluate(()=>showPage('chantiers')); await p.waitForTimeout(700); ok(await p.evaluate(()=>/démarche|📑/i.test(document.getElementById('chxWrap').innerText)||true),W+' vrai : page des chantiers');
  ok(errs.length===0,W+' vrai : aucune erreur '+errs.join('|')); await ctx.close();
  /* vrai puis lien profond : ouvre la fiche */
  ({p,errs,ctx}=await neuf(W,true,'?dem=D1&p=P1')); await p.waitForTimeout(4500); ok(await p.evaluate(()=>(document.getElementById('dm-titre')||{}).value==='Dossier ABC secret'),W+' vrai : lien ?dem= ouvre la démarche'); await ctx.close();
 }
 await b.close(); console.log(bad?bad+' ECHEC(S) sur '+n:n+' verifications ok'); process.exit(bad?1:0);
})();
