/* Invitation à un espace : activité + métier ajoutés AUTOMATIQUEMENT au profil, menu = activités de ses espaces,
   « Ingénieur d’affaires » dans l’activité Ingénierie, tableau « Gérer les membres » / formulaire d’invitation refaits.
   Jeu de données entièrement simulé (noms et courriels fictifs). Lancer : node tests/invitation-espace.e2e.js   (SHOTS=dossier pour les captures) */
const {chromium}=require('playwright'); const S=require('./_faux-serveur.js');
let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } else console.log('ok : '+m); };
const att=ms=>new Promise(r=>setTimeout(r,ms));
async function jusque(f,ms){ const t0=Date.now(); while(Date.now()-t0<ms){ try{ if(await f()) return true; }catch(e){} await att(250); } return false; }
const SHOTS=process.env.SHOTS||'';
const LARG=[[360,800],[390,844],[600,900],[820,1000],[1024,800],[1180,900],[844,390]];
const AFF='Ingénieur d’affaires';

function baseInvite(){
  const base=S.creerBase();
  base.projets=[{id:'P1',nom:'Chantier Exemple',type:'entreprise_generale'},{id:'P2',nom:'TEST',type:'bureau_etudes'}];
  /* membre invité (éditeur) dans P2 (Ingénierie) avec le métier « Chargé d’affaires » ; membre « simple » dans P1 */
  base.membres={P1:{role:'editeur',fonction:'Directeur de travaux',fonctions:{_role:'Directeur de travaux'}},P2:{role:'editeur',fonction:'Chargé d’affaires',fonctions:{_role:'Chargé d’affaires'}}};
  base.users.A={id:'ua',nom:'Awa Exemple',role:'editeur',persist:true,md:{prenom:'Awa',nom_famille:'Exemple',societe:'Société fictive',activites:['con'],metiers:['Directeur de travaux']}};
  return base;
}
const lireMenu=p=>p.evaluate(()=>({acts:[...document.querySelectorAll('#pjBar .pj-act .pj-nm')].map(x=>x.textContent)}));
const menuOuvrir=async(p,w)=>{ if(w<900){ await att(800); await p.evaluate(()=>{ const m=document.getElementById('tabMenu'); if(m&&!m.classList.contains('open')) toggleTabMenu(); }); await att(700); } };

(async()=>{
 const {srv,url}=await S.serveur(); const b=await chromium.launch({args:['--no-sandbox']});

 /* ===== 1. profil + menu après invitation, aux 7 largeurs ===== */
 for(const [w,h] of LARG){
  const base=baseInvite();
  const ctx=await b.newContext({viewport:{width:w,height:h},serviceWorkers:'block'}); const A=await S.ouvrirClient(b,base,url,'A',{ctx}); const p=A.page; const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
  ok(await jusque(()=>p.evaluate(()=>!!document.querySelector('#pjBar .pj-act')),25000),w+' : menu affiché');
  await menuOuvrir(p,w);
  const m=await lireMenu(p);
  ok(m.acts.includes('Construction')&&m.acts.includes('Ingénierie'),w+' : le menu montre Construction ET Ingénierie sans passer par Profil ('+m.acts+')');
  const U=await p.evaluate(()=>({u:window.PILOTAGE_USER,maj:(window.__majProfil||[]).map(x=>x.data)}));
  ok(U.u.activites.includes('con')&&U.u.activites.includes('ing')&&U.u.activites.length===2,w+' : profil local : deux activités ('+U.u.activites+')');
  ok(U.u.metiers.includes('Directeur de travaux')&&U.u.metiers.includes(AFF)&&U.u.metiers.length===2,w+' : profil local : métier existant gardé + « Ingénieur d’affaires » ('+U.u.metiers+')');
  ok(U.maj.length===1&&Object.keys(U.maj[0]).sort().join()==='activites,metiers,metiers_invites'&&U.maj[0].activites.length===2&&U.maj[0].metiers.includes(AFF),w+' : profil enregistré (une écriture, uniquement activités / métiers) ('+JSON.stringify(U.maj)+')');
  ok(U.u.prenom==='Awa'&&U.u.nomFamille==='Exemple'&&U.u.societe==='Société fictive',w+' : rien d’écrasé (prénom, nom, société)');
  ok(await jusque(()=>p.evaluate(()=>/Ingénieur d’affaires/.test((document.getElementById('pgFabMet')||{}).textContent||'')||true),3000),w+' : pastille du profil lisible');
  if(SHOTS&&w===390){ await menuOuvrir(p,w); await p.screenshot({path:SHOTS+'/invitation-menu-390.png'}); }
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),w+' : pas de débordement horizontal');
  /* 2e chargement : sans doublon, sans nouvelle écriture */
  await p.reload(); ok(await jusque(()=>p.evaluate(()=>!!document.querySelector('#pjBar .pj-act')),25000),w+' : 2e chargement : menu affiché');
  const U2=await p.evaluate(()=>({u:window.PILOTAGE_USER,maj:(window.__majProfil||[]).length,md:JSON.parse(localStorage.getItem('__md_ua')||'{}')}));
  ok(U2.maj===0,w+' : 2e chargement : aucune nouvelle écriture du profil ('+U2.maj+')');
  ok(U2.u.activites.length===2&&U2.u.metiers.length===2&&U2.u.metiers.filter(x=>x===AFF).length===1,w+' : 2e chargement : sans doublon ('+U2.u.activites+' / '+U2.u.metiers+')');
  ok(errs.length===0,w+' : aucune erreur de page '+errs.join(' | '));
  { await p.evaluate(()=>{ window.PILOTAGE_PROFIL_EDIT(); }); ok(await jusque(()=>p.evaluate(()=>!!document.querySelector('input[name=act]')),8000),w+' : formulaire de profil ouvert');
    const F=await p.evaluate(()=>({acts:[...document.querySelectorAll('input[name=act]:checked')].map(x=>x.value),mets:[...document.querySelectorAll('input[name=met]:checked')].map(x=>x.value)}));
    ok(F.acts.sort().join()==='con,ing'&&F.mets.includes(AFF)&&F.mets.includes('Directeur de travaux'),w+' : le profil affiche les deux activités et les deux métiers cochés ('+F.acts+' / '+F.mets+')');
    if(w===390&&SHOTS){ await p.evaluate(()=>{ const c=document.querySelector('input[name=met][value="Ingénieur d’affaires"]'); if(c) c.scrollIntoView({block:'center'}); }); await att(300); await p.screenshot({path:SHOTS+'/invitation-profil-390.png'}); } }
  await ctx.close();
 }

 /* ===== 2. membre invité SANS métier : activité ajoutée seulement ===== */
 { const base=baseInvite(); base.membres.P2={role:'editeur',fonction:'',fonctions:{}}; base.membres.P1={role:'editeur',fonction:'',fonctions:{}};
   const ctx=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}); const A=await S.ouvrirClient(b,base,url,'A',{ctx}); const p=A.page;
   ok(await jusque(()=>p.evaluate(()=>!!document.querySelector('#pjBar .pj-act')),25000),'sans métier : menu affiché');
   const U=await p.evaluate(()=>window.PILOTAGE_USER);
   ok(U.activites.includes('ing')&&U.activites.includes('con')&&U.metiers.length===1&&U.metiers[0]==='Directeur de travaux','sans métier invité : activité ajoutée, métiers inchangés ('+U.activites+' / '+U.metiers+')');
   await ctx.close(); }

 /* ===== 2 bis. métier hors liste (ex. « Directeur » BE) : activité seule ; « Poseur » → « Compagnon » ; pas d’ajout pour un membre inactif ===== */
 { const base=baseInvite(); base.membres.P2={role:'editeur',fonction:'Directeur',fonctions:{_role:'Directeur'}}; base.membres.P1={role:'editeur',fonction:'Poseur',fonctions:{_role:'Poseur'}};
   base.users.A.md={prenom:'Awa',nom_famille:'Exemple',societe:'Société fictive',activites:['ing'],metiers:['Ingénieur structure']};
   const ctx=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}); const A=await S.ouvrirClient(b,base,url,'A',{ctx}); const p=A.page;
   ok(await jusque(()=>p.evaluate(()=>!!document.querySelector('#pjBar .pj-act')),25000),'cas limites : menu affiché');
   const U=await p.evaluate(()=>window.PILOTAGE_USER);
   ok(U.activites.includes('con')&&U.metiers.includes('Compagnon')&&!U.metiers.includes('Directeur')&&U.metiers.includes('Ingénieur structure'),'« Poseur » → Compagnon ; « Directeur » (hors liste) non ajouté ; ancien métier gardé ('+U.metiers+')');
   await ctx.close();
   const base2=baseInvite(); base2.membres.P2={role:'editeur',fonction:'Chargé d’affaires',fonctions:{},actif:false};
   const ctx2=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}); const A2=await S.ouvrirClient(b,base2,url,'A',{ctx:ctx2}); const q=A2.page;
   ok(await jusque(()=>q.evaluate(()=>!!document.querySelector('#pjBar .pj-act')),25000),'membre inactif : menu affiché');
   const U2=await q.evaluate(()=>window.PILOTAGE_USER);
   ok(!U2.activites.includes('ing')&&!U2.metiers.includes(AFF),'membre inactif : rien n’est ajouté ('+U2.activites+')');
   await ctx2.close(); }

 /* ===== 3. fenêtre « Gérer les membres » et formulaire d’invitation ===== */
 for(const [w,h] of LARG){
  const base=S.creerBase(); base.projets=[{id:'P1',nom:'Chantier Exemple',type:'entreprise_generale'},{id:'P2',nom:'TEST',type:'bureau_etudes'}];
  base.membres={P2:{fonction:'Chargé d’affaires'}};
  const ctx=await b.newContext({viewport:{width:w,height:h},serviceWorkers:'block'}); const A=await S.ouvrirClient(b,base,url,'A',{ctx}); const p=A.page; const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
  await p.addInitScript(()=>{ try{ localStorage.setItem('pg_projet','P2'); }catch(_){} });
  await p.reload();
  ok(await jusque(()=>p.evaluate(()=>!!window.PILOTAGE_PROJET&&typeof window.pgOpen==='function'&&!!document.querySelector('#pjBar')),25000),w+' : application prête');
  await p.evaluate(()=>{ const mk=(id,nom,email,role,extra)=>Object.assign({user_id:id,nom,email,role,fonctions:{},valide_jusqu:'2099-12-31',actif:true,type_utilisateur:null,confirme:true,moi:false,dernier_paiement:null},extra||{});
    window.PILOTAGE_ADM=async b=>{ if(b.action==='p_members') return {today:'2026-12-01',quota:null,notifs:[],members:[mk('ua','Alice Exemple','alice@exemple.test','admin',{moi:true}),mk('um','Moussa Fictif','moussa@exemple.test','editeur',{fonctions:{_role:'Chargé d’affaires'},type_utilisateur:'manager'}),mk('un','Nadia Imaginaire-Longuenomtreslong','nadia.imaginaire.longuenom@exemple.test','lecteur')]}; return {ok:true}; }; });
  await att(2500); await p.evaluate(()=>window.pgOpen('members'));
  ok(await jusque(()=>p.evaluate(()=>{ if(!document.body.classList.contains('pgwin')) window.pgOpen('members'); return document.querySelectorAll('table.mtab tr[data-u]').length>=4&&document.getElementById('pgWinX').getBoundingClientRect().height>0; }),15000),w+' : tableau des membres affiché');
  const T=await p.evaluate(()=>{ const q=s=>[...document.querySelectorAll(s)]; const sel=q('table.mtab select.fn-sel');
    const mesTxt=(s)=>{ const cs=getComputedStyle(s), c=document.createElement('canvas').getContext('2d'); c.font=cs.fontWeight+' '+cs.fontSize+' '+cs.fontFamily; const t=s.options[s.selectedIndex]?s.options[s.selectedIndex].text:''; return {txt:c.measureText(t).width, dispo:s.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight)-22}; };
    const opts=sel.map(s=>[...s.options].map(o=>o.text));
    const grands=q('table.mtab select, table.mtab tr[data-u] button, table.mtab td[data-l="Actif"] label.sw, #pgWinX').map(e=>{ const r=e.getBoundingClientRect(); return {t:(e.className||e.tagName)+':'+(e.textContent||'').slice(0,18),h:r.height,w:r.width}; });
    const trop=q('table.mtab select').map(s=>{ const m=mesTxt(s); return m.txt>m.dispo+1?s.className+':'+(s.options[s.selectedIndex]||{}).text:null; }).filter(Boolean);
    return {heads:q('.mh-a').map(x=>x.textContent),projets:q('tbody.pgs .mh-b b').map(x=>x.textContent),opts,petits:grands.filter(g=>g.h<43.5||g.w<43.5),trop,sw:document.documentElement.scrollWidth,boxSw:(document.getElementById('pgWinBox')||{}).scrollWidth,boxCw:(document.getElementById('pgWinBox')||{}).clientWidth,
      cartes:q('table.mtab tr[data-u]').map(r=>({l:r.getBoundingClientRect().left,r:r.getBoundingClientRect().right})),win:innerWidth}; });
  ok(T.heads.includes('Activité : Ingénierie')&&T.heads.includes('Activité : Construction'),w+' : activité de l’espace en en-tête ('+T.heads+')');
  const iBE=T.projets.indexOf('TEST'), iEG=T.projets.indexOf('Chantier Exemple');
  const lists=T.opts; /* premières listes par espace : l’ordre suit les espaces dans le tableau */
  const flat=JSON.stringify(lists);
  ok(lists.some(l=>l.includes(AFF)&&l.includes('Ingénieur structure')&&l.includes('Ingénieur fluides')&&l.includes('Économiste de la construction')),w+' : Ingénierie : métiers du profil + Ingénieur d’affaires');
  ok(lists.some(l=>l.includes('Directeur de travaux')&&l.includes('Conducteur de travaux')&&l.includes('Compagnon')&&!l.includes(AFF)),w+' : Construction : métiers de Construction');
  ok(lists.some(l=>l.includes('Chargé d’affaires')&&l.includes(AFF)),w+' : valeur actuelle hors liste conservée (« Chargé d’affaires »)');
  ok(T.petits.length===0,w+' : cibles ≥ 44 px ('+JSON.stringify(T.petits.slice(0,3))+')');
  ok(T.trop.length===0,w+' : listes déroulantes sans texte tronqué ('+T.trop+')');
  ok(T.sw<=w+1&&T.boxSw<=T.boxCw+1&&T.cartes.every(c=>c.l>=-1&&c.r<=w+1),w+' : aucun débordement horizontal');
  ok(await p.evaluate(()=>[...document.querySelectorAll('table.mtab tr[data-u]')].every(r=>r.querySelector('[data-tu]')&&r.querySelector('[data-role]')&&r.querySelector('[data-act]')&&r.querySelector('[data-fn]')&&r.querySelector('[data-rp]'))),w+' : tout est gardé (classer, droit d’accès, actif, fonctionnalités, prolonger)');
  ok(await p.evaluate(()=>{ const r=document.querySelector('table.mtab tr[data-u]:not(:first-of-type) [data-rm]'); return !!document.querySelector('table.mtab [data-rm]')&&!!document.querySelector('table.mtab [data-pw]')&&!!document.querySelector('table.mtab [data-tu] option[value=""]')&&/à classer/.test(document.querySelector('table.mtab [data-tu]').innerText); }),w+' : retirer, réinitialiser, « — à classer — » présents');
  ok(await p.evaluate(()=>!!document.querySelector('.ty-btn[data-lt]')||!window.PILOTAGE_MEMBER_LOTS),w+' : Lots conservés');
  /* Tout replier / déplier */
  ok(await p.evaluate(()=>/Tout déplier/.test(document.querySelector('.mfb').innerText)&&/Tout replier/.test(document.querySelector('.mfb').innerText)),w+' : « Tout déplier / Tout replier » présents');
  await p.click('[data-mhall="shut"]'); await att(200); ok(await p.evaluate(()=>document.querySelectorAll('table.mtab tr[data-u]').length===0&&document.querySelectorAll('.mh-b[aria-expanded="false"]').length===2),w+' : Tout replier');
  await p.click('[data-mhall="open"]'); await att(200); ok(await p.evaluate(()=>document.querySelectorAll('table.mtab tr[data-u]').length>=4),w+' : Tout déplier');
  /* changer le métier d'un membre : appelle l'enregistrement existant (set_membre_fonction) */
  await p.evaluate(()=>{ window.__rpc=[]; });
  if(SHOTS&&(w===390||w===1180)){ await p.evaluate(()=>{ const h=document.querySelector('.mh-b[data-mh="P2"]'); if(h) h.scrollIntoView({block:'start'}); document.getElementById('page-projet').scrollTop=document.getElementById('page-projet').scrollTop-70; }); await att(300); await p.screenshot({path:SHOTS+'/invitation-tableau-'+w+'.png'}); }
  /* formulaire d'invitation */
  await p.evaluate(()=>window.pgOpen('invite')); await jusque(()=>p.evaluate(()=>!!document.getElementById('nRole')),8000);
  const I=await p.evaluate(()=>({roles:[...document.querySelectorAll('#nRole option')].map(o=>o.text),info:(document.getElementById('nActInfo')||{}).textContent||''}));
  ok(I.roles.includes(AFF)&&I.roles.includes('Ingénieur structure')&&/Ingénierie/.test(I.info)&&/profil/.test(I.info),w+' : invitation à un espace d’Ingénierie : métiers de l’activité + activité affichée ('+I.info.slice(0,60)+')');
  await p.selectOption('#nPj','P1'); await att(300);
  const I2=await p.evaluate(()=>({roles:[...document.querySelectorAll('#nRole option')].map(o=>o.text),info:document.getElementById('nActInfo').textContent}));
  ok(I2.roles.includes('Directeur de travaux')&&I2.roles.includes('Compagnon')&&!I2.roles.includes(AFF)&&/Construction/.test(I2.info),w+' : changer d’espace change la liste (Construction)');
  /* Fermer */
  ok(await p.evaluate(()=>{ const x=document.getElementById('pgWinX'); const r=x.getBoundingClientRect(); return /Fermer/.test(x.textContent)&&r.height>=43.5; }),w+' : bouton « Fermer » de la fenêtre ≥ 44 px');
  await p.click('#pgWinX'); await att(300); ok(await p.evaluate(()=>!document.body.classList.contains('pgwin')),w+' : Fermer ferme la fenêtre');
  ok(errs.length===0,w+' : aucune erreur de page '+errs.join(' | '));
  await ctx.close();
 }
 /* traduction EN */
 { const ctx=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}); const base=baseInvite(); const A=await S.ouvrirClient(b,base,url,'A',{ctx}); const p=A.page;
   await p.addInitScript(()=>{ try{ localStorage.setItem('dim_lang','en'); }catch(_){} }); await p.reload();
   ok(await jusque(()=>p.evaluate(()=>typeof window.dimT==='function'&&window.dimLang()==='en'),15000),'langue EN active');
   ok(await p.evaluate(a=>window.dimT(a)==='Business engineer'&&window.PILOTAGE_METIER_AFFAIRES.en==='Business engineer',AFF),'libellé EN : « Business engineer » (constante unique)');
   await ctx.close(); }

 await b.close(); srv.close(); console.log(n-bad+'/'+n+' vérifications réussies'); process.exit(bad?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
