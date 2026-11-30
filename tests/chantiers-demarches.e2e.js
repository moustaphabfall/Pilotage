/* Test navigateur des compteurs de démarches (tableau de bord, tous les chantiers, exports, droits, jeu de démonstration, calcul de tous les résumés). Base simulée.
   Lancer : node tests/chantiers-demarches.e2e.js */
const {chromium}=require('playwright'); const path=require('path'), fs=require('fs');
const URL_=('file://'+path.join(__dirname,'..','index.html')); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const jeu=JSON.parse(fs.readFileSync(path.join(__dirname,'..','demo','jeu-demonstration.json'),'utf8')), neutre=JSON.parse(fs.readFileSync(path.join(__dirname,'..','demo','neutre','demandes-administratives.json'),'utf8'));
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(w,glob){
  const p=await b.newPage({viewport:{width:w,height:900}}); await require('./_drapeau').drapeau(p,true); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.goto(URL_); await p.waitForTimeout(1500);
  await p.evaluate(g=>{
   const jour=d=>{ const x=new Date(); x.setDate(x.getDate()+d); return x.toISOString().slice(0,10); };
   window.PILOTAGE_PROJET={id:'P1',nom:'Résidence A',role:'admin',global:!!g,projets:[{id:'P1',nom:'Résidence A'},{id:'P2',nom:'Bureaux B'},{id:'P4',nom:'Hôtel D sans résumé'}]};
   const R=(nom,pct,dem)=>({v:1,calculeLe:'2026-03-10T10:00:00.000Z',nom,phase:'EXE',total:{n:10,pct,fait:5,encours:2,afaire:3},corps:[{nom:'Gros œuvre',n:10,pct,fait:5,encours:2,afaire:3}],lots:[],niveaux:[{nom:'RDC',n:10,pct,fait:5,encours:2,afaire:3}],croise:[{corps:'Gros œuvre',niveau:'RDC',n:10,pct}],reserves:{ouvertes:0,total:0},demandes:{ouvertes:0,total:0},dernierPointage:null,dem});
   window.__lignes=[{projet_id:'P2',data:R('Bureaux B',62,{total:6,ouvertes:5,afaire:1,attente:3,retard:2,bientot:1,clotures:1,prochaine:'2026-12-05'}),updated_at:'2026-03-10T09:00:00Z'}];
   window.__ecrits=[]; window.PILOTAGE_RESUMES={liste:async()=>window.__lignes,doc:async()=>null,ecrire:async(id,o)=>{ window.__ecrits.push([id,o]); }};
   window.__sw=[]; window.pilotageSwitchProjet=async id=>{ window.__sw.push(id); };
   state.projet={nom:'Résidence A'}; state.metiers=[{id:'m1',nom:'Gros œuvre'}]; state.tasks=[{id:'T1',quoi:'a',niveau:'RDC',metierId:'m1',etat:'fait',pct:100}];
   state.demarches=[{id:'D1',type:'Déclaration',titre:'Dossier ABC secret',destinataire:'Mairie',echeance:jour(-3),statut:'afaire',priorite:'normale',responsable:{nom:'',email:''},pjs:[],historique:[]},{id:'D2',type:'Autre',titre:'Deuxième',destinataire:'X',echeance:jour(2),statut:'afaire',priorite:'normale',responsable:{nom:'',email:''},pjs:[],historique:[]},{id:'D3',type:'Autre',titre:'Troisième',destinataire:'Y',echeance:jour(20),statut:'attente',priorite:'normale',responsable:{nom:'',email:''},pjs:[],historique:[]},{id:'D4',type:'Autre',titre:'Close',destinataire:'Z',echeance:jour(-30),statut:'accordee',priorite:'normale',responsable:{nom:'',email:''},pjs:[],historique:[]}];
   window.__blobs=[]; URL.createObjectURL=bl=>{ window.__blobs.push(bl); return 'blob:x'; }; HTMLAnchorElement.prototype.click=function(){ window.__dl=this.download; };
  },glob);
  return {p,errs};
 }
 let {p,errs}=await neuf(1100); await p.waitForTimeout(2200);
 ok(await p.evaluate(()=>!!document.querySelector('.tab[data-page="demarches"]')),'onglet Démarches présent');
 /* ---------- tableau de bord ---------- */
 ok(await p.evaluate(()=>!!document.querySelector('#page-dashboard #dmDashBloc')),'bloc « Démarches administratives » sur le tableau de bord');
 ok(await p.evaluate(()=>document.querySelector('#dmDashWrap .chxB').hidden),'bloc replié par défaut');
 ok(await p.evaluate(()=>/1 en retard/.test(document.querySelector('#dmDashWrap .chxDmH').innerText)),'alerte de retard visible même replié');
 await p.evaluate(()=>{ document.querySelector('#dmDashWrap [data-chx="dem_plier"]').click(); }); await p.waitForTimeout(150);
 const val=await p.evaluate(()=>{ const q=k=>{ const b=document.querySelector('#dmDashWrap [data-id="'+k+'"].chxPast'); return b&&[b.querySelector('b').innerText,b.classList.contains('chxLate')]; }; return {afaire:q('afaire'),attente:q('attente'),retard:q('retard'),bientot:q('bientot'),txt:document.querySelector('#dmDashWrap').innerText}; });
 ok(val.afaire[0]==='2'&&val.attente[0]==='1'&&val.retard[0]==='1'&&val.bientot[0]==='1','pastilles à faire 2, en attente 1, en retard 1, bientôt 1 '+JSON.stringify(val));
 ok(val.retard[1]===true&&val.afaire[1]===false,'rouge doux seulement pour le retard'); ok(/Prochaine échéance/.test(val.txt),'prochaine échéance');
 ok(await p.evaluate(()=>[...document.querySelectorAll('#dmDashWrap .chxPast,#dmDashWrap .chxIcB,#dmDashWrap .chxEye')].every(b=>{ const k=b.getBoundingClientRect(); return k.height>=44&&k.width>=44; })),'cibles de 44 px');
 await p.evaluate(()=>{ document.querySelector('#dmDashWrap [data-id="retard"].chxPast').click(); }); await p.waitForTimeout(700);
 ok(await p.evaluate(()=>document.getElementById('page-demarches').classList.contains('active')&&!!document.querySelector('#demWrap [data-dm-card="retard"].on')),'un clic ouvre l’onglet Démarches filtré sur les retards');
 await p.evaluate(()=>showPage('dashboard')); await p.waitForTimeout(300);
 ok(await p.evaluate(()=>{ return !document.querySelector('#dmDashWrap .chxB').hidden; }),'état ouvert mémorisé');
 /* ---------- résumé écrit : compteurs seulement ---------- */
 const rs=await p.evaluate(async()=>{ const cap=[]; await chResumeEcrire({doc:pa=>({set:async o=>{ cap.push(o); }})},true); return cap[0]; });
 ok(rs.dem&&rs.dem.retard===1&&rs.dem.afaire===2&&rs.dem.attente===1&&rs.dem.total===4,'résumé : compteurs de démarches '+JSON.stringify(rs.dem)); ok(!/secret|Mairie|Deuxième/.test(JSON.stringify(rs)),'résumé : aucun contenu de démarche'); ok(rs.v===1,'résumé : version inchangée (additif)');
 /* ---------- page Tous les chantiers ---------- */
 await p.evaluate(()=>showPage('chantiers')); await p.waitForTimeout(700);
 const cartes=await p.evaluate(()=>({cur:document.querySelector('.chxCard[data-chid="P1"]').innerText,p2:document.querySelector('.chxCard[data-chid="P2"]').innerText}));
 ok(/1 démarche\(s\) en retard/.test(cartes.cur)&&/1 démarche\(s\) en attente/.test(cartes.cur)&&/2 démarche\(s\) à faire/.test(cartes.cur),'carte du chantier ouvert : pastilles de démarches');
 ok(/2 démarche\(s\) en retard/.test(cartes.p2)&&/3 démarche\(s\) en attente/.test(cartes.p2),'carte d’un autre chantier : pastilles lues dans le résumé');
 ok(await p.evaluate(()=>!!document.querySelector('.chxCard[data-chid="P2"] .chxChipLate')),'retard en rouge doux');
 /* exports */
 await p.evaluate(()=>{ document.querySelector('[data-chx="export_tous"]').click(); }); await p.waitForTimeout(250);
 const csv=async()=>{ await p.evaluate(()=>{ window.__blobs=[]; document.querySelector('[data-chx="ex_csv"]').click(); }); await p.waitForTimeout(250); return p.evaluate(async()=>{ const bl=window.__blobs[0]; return bl?new TextDecoder('utf-8',{ignoreBOM:true}).decode(new Uint8Array(await bl.arrayBuffer())):null; }); };
 let c=await csv(); ok(c&&/Démarches en retard;Démarches en attente/.test(c)&&/Bureaux B;EXE;10;62;5;2;3;0;0;;2;3/.test(c),'CSV : colonnes démarches en retard et en attente avec valeurs');
 ok(c&&/Résidence A;[^\r\n]*;1;1\s*(\r|$)/.test(c),'CSV : chantier ouvert avec 1 retard et 1 en attente');
 await p.evaluate(()=>{ closeModal(); });
 /* ---------- droits : le rôle sans accès ne voit ni bloc, ni pastilles, ni colonnes ---------- */
 await p.evaluate(()=>{ window.pgCan=k=>k!=='demarches'; }); await p.evaluate(()=>showPage('dashboard')); await p.waitForTimeout(2000);
 ok(await p.evaluate(()=>!document.querySelector('#dmDashBloc')),'sans droit : pas de bloc sur le tableau de bord');
 await p.evaluate(()=>showPage('chantiers')); await p.waitForTimeout(700); ok(await p.evaluate(()=>!/démarche/.test(document.getElementById('chxWrap').innerText)),'sans droit : pas de pastilles de démarches sur les cartes');
 await p.evaluate(()=>{ document.querySelector('[data-chx="export_tous"]').click(); }); await p.waitForTimeout(250); c=await csv(); ok(c&&!/Démarches/.test(c),'sans droit : pas de colonnes démarches'); await p.evaluate(()=>{ closeModal(); });
 await p.evaluate(()=>{ delete window.pgCan; });
 ok(errs.length===0,'aucune erreur de page '+errs.join('|')); await p.close();
 /* ---------- jeu de démonstration avec démarches ---------- */
 ({p,errs}=await neuf(1100)); await p.evaluate(async([j,nd])=>{ state.demarches=[{id:'REEL',type:'Autre',titre:'Réelle',statut:'afaire',echeance:'',responsable:{nom:'',email:''},pjs:[],historique:[]}]; const f=window.fetch; window.fetch=async(u,o)=>/jeu-demonstration/.test(String(u))?{ok:true,json:async()=>j}:(/demandes-administratives/.test(String(u))?{ok:true,json:async()=>nd}:f(u,o)); window.PILOTAGE_PROJET.global=true; window.__n1=await dcDemo.charger(); window.__n2=await dcDemo.charger(); },[jeu,neutre]);
 const total=neutre.chantiers.reduce((a,c2)=>a+c2.demandes.length,0);
 ok(await p.evaluate(t=>window.__n1.demarches===t&&window.__n2.demarches===0&&state.demarches.filter(d=>d.demo).length===t&&state.demarches.length===t+1,total),'chargement du jeu : démarches ajoutées une fois (idempotent), démarche réelle gardée');
 ok(await p.evaluate(()=>dcDemo.compte().demarches>0),'compte des démarches de démonstration');
 await p.evaluate(()=>showPage('chantiers')); await p.waitForTimeout(500); await p.evaluate(()=>{ document.querySelector('[data-chx="demo"]').click(); }); await p.waitForTimeout(900);
 const cd=await p.evaluate(()=>[...document.querySelectorAll('.chxCard')].filter(c3=>c3.querySelector('.chxChipDemo')).map(c3=>c3.innerText));
 ok(cd.length===7&&cd.every(t=>/démarche\(s\)/.test(t)),'sept cartes de démonstration avec leurs pastilles de démarches ('+cd.length+')');
 ok(await p.evaluate(()=>{ const c4=window.demCompteurs(); return c4.total===state.demarches.length; }),'les compteurs du module couvrent les démarches de démonstration');
 await p.evaluate(()=>{ const r=dcDemo.retirer(); window.__ret=r; });
 ok(await p.evaluate(()=>state.demarches.length===1&&state.demarches[0].id==='REEL'),'retrait propre : seules les démarches de démonstration partent');
 ok(errs.length===0,'aucune erreur de page (démo) '+errs.join('|')); await p.close();
 /* ---------- calculer tous les résumés (super administrateur) ---------- */
 ({p,errs}=await neuf(1100,false)); await p.evaluate(()=>showPage('chantiers')); await p.waitForTimeout(700); ok(await p.evaluate(()=>!document.querySelector('[data-chx="calc_tous"]')),'bouton absent pour un non super administrateur'); await p.close();
 ({p,errs}=await neuf(1100,true)); await p.evaluate(()=>{ window.PILOTAGE_RESUMES.doc=async(id,pth)=>{ if(id!=='P4') return null; if(pth==='pilotage/meta') return {n:1}; if(pth==='pilotage/p0') return {s:JSON.stringify({projet:{nom:'Hôtel D'},metiers:[{id:'m1',nom:'Gros œuvre'}],tasks:[{id:'x',niveau:'RDC',metierId:'m1',etat:'fait',pct:100},{id:'y',niveau:'RDC',metierId:'m1',etat:'afaire'}],demarches:[{id:'d',statut:'afaire',echeance:'2020-01-01'}]})}; return null; }; showPage('chantiers'); });
 await p.waitForTimeout(700); ok(await p.evaluate(()=>!!document.querySelector('[data-chx="calc_tous"]')),'bouton « Calculer tous les résumés » pour le super administrateur');
 await p.evaluate(()=>{ document.querySelector('[data-chx="calc_tous"]').click(); }); await p.waitForTimeout(1500);
 ok(await p.evaluate(()=>{ const e=window.__ecrits.filter(x=>x[0]==='P4')[0]; return e&&e[1].total.n===2&&e[1].dem&&e[1].dem.retard===1; }),'résumé de chaque autre projet calculé puis enregistré (avec compteurs de démarches)');
 ok(await p.evaluate(()=>/50 %/.test(document.querySelector('.chxCard[data-chid="P4"]').innerText)&&/résumé\(s\) calculé\(s\)/.test(document.getElementById('chxWrap').innerText)),'résultat affiché sur la page');
 ok(errs.length===0,'aucune erreur de page (calcul) '+errs.join('|')); await p.close();
 /* ---------- téléphone, tablette, bureau ---------- */
 for(const w of [390,820,1100]){
  ({p,errs}=await neuf(w,true)); await p.waitForTimeout(2200); await p.evaluate(()=>{ document.querySelector('#dmDashWrap [data-chx="dem_plier"]').click(); }); await p.waitForTimeout(200);
  const mes=()=>p.evaluate(()=>[document.documentElement.scrollWidth<=innerWidth]); let r=await mes(); ok(r[0],'tableau de bord (bloc ouvert) sans défilement horizontal à '+w);
  ok(await p.evaluate(()=>{ const b=document.querySelector('#dmDashWrap'); return b.getBoundingClientRect().right<=innerWidth+1; }),'bloc dans la largeur à '+w);
  await p.evaluate(()=>showPage('chantiers')); await p.waitForTimeout(600); r=await mes(); ok(r[0],'page des chantiers sans défilement horizontal à '+w);
  ok(await p.evaluate(()=>[...document.querySelectorAll('.chxCard [data-chx],[data-chx="calc_tous"]')].every(b=>{ const k=b.getBoundingClientRect(); return k.width>=44&&k.height>=44; })),'cibles de 44 px à '+w);
  ok(errs.length===0,'aucune erreur de page à '+w+' '+errs.join('|')); await p.close();
 }
 await b.close(); console.log(n+' tests, '+bad+' echec(s)'); process.exit(bad?1:0);
})();
