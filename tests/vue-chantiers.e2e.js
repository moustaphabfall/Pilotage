/* Test navigateur : vue des niveaux en miniature (chantiers EG seulement), zoom « Workspace », page « Tous les chantiers » (ordre alphabétique, boutons).
   Lancer : node tests/vue-chantiers.e2e.js   (nécessite playwright et chromium) */
const {chromium}=require('playwright'); const path=require('path'), fs=require('fs');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(w,demo,theme){
  const p=await b.newPage({viewport:{width:w,height:900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(URL_); await p.waitForTimeout(1300);
  await p.evaluate(([demo,theme])=>{
   if(theme) document.documentElement.setAttribute('data-theme',theme);
   const V=(a)=>a.map(x=>({nom:x[0],n:x[1],pct:x[2],prevu:x[3],fin:x[4],st:x[5]}));
   const R=(nom,pct,n,vue)=>({v:1,calculeLe:'2026-03-10T10:00:00.000Z',nom,phase:'EXE',total:{n,pct,fait:1,encours:1,afaire:1},corps:[{nom:'Gros œuvre',n:n,pct:pct,fait:1,encours:1,afaire:1}],lots:[],niveaux:[{nom:'RDC',n:n,pct:pct,fait:1,encours:1,afaire:1}],vue:vue,croise:[],reserves:{ouvertes:0,total:0},demandes:{ouvertes:0,total:0},dernierPointage:null});
   window.PILOTAGE_PROJET={id:'P1',nom:'zèbre Résidence',type:'entreprise_generale',role:'admin',global:true,projets:[{id:'P1',nom:'zèbre Résidence',type:'entreprise_generale'},{id:'P2',nom:'Étude Bureaux',type:'bureau_etudes'},{id:'P3',nom:'Éco Tour',type:'entreprise_generale'},{id:'P4',nom:'Ancien résumé'}]};
   window.__lignes=[{projet_id:'P2',data:R('Étude Bureaux',62,40,V([['RDC',4,62,50,'2026-12-01','ok']])),updated_at:'2026-03-10T09:00:00Z'},{projet_id:'P3',data:R('Éco Tour',40,30,V([['SS2',3,51,100,'2026-11-05','late'],['SS1',0,0,null,null,'ok'],['RDC',5,21,97,'2026-12-07','warn']])),updated_at:'2026-03-10T09:00:00Z'},{projet_id:'P4',data:(()=>{ const r=R('Ancien résumé',10,5); delete r.vue; return r; })(),updated_at:'2026-03-10T09:00:00Z'}];
   window.PILOTAGE_RESUMES={liste:async()=>window.__lignes,doc:async()=>null};
   window.pilotageSwitchProjet=async id=>{ window.__sw=(window.__sw||[]).concat(id); };
   state.projet={nom:'zèbre Résidence'}; state.niveaux=['SS1','RDC','R+1']; state.metiers=[{id:'m1',nom:'Gros œuvre'}];
   state.tasks=[{id:'T1',quoi:'a',niveau:'RDC',metierId:'m1',etat:'fait',pct:100},{id:'T2',quoi:'b',niveau:'R+1',metierId:'m1',etat:'encours',pct:50}];
  },[demo,theme]);
  return {p,errs};
 }
 const aller=async p=>{ await p.evaluate(()=>showPage('chantiers')); await p.waitForTimeout(700); };
 for(const w of [1100,820,390]){
  const {p,errs}=await neuf(w); await aller(p);
  const noms=await p.evaluate(()=>[...document.querySelectorAll('.chxCard > .chxH b')].map(b=>b.innerText));
  ok(noms.join('|')==='Ancien résumé|Éco Tour|Étude Bureaux|zèbre Résidence',w+' px : ordre alphabétique sans accent ni casse : '+noms.join('|'));
  ok(await p.evaluate(()=>!document.querySelector('[data-chx-tri]')&&!/Trier/.test(document.querySelector('.chxRoot').innerText)),w+' px : aucun tri');
  const v=await p.evaluate(()=>({P1:!!document.querySelector('.chxCard[data-chid="P1"] .chxVue'),P2:!!document.querySelector('.chxCard[data-chid="P2"] .chxVue'),P3:!!document.querySelector('.chxCard[data-chid="P3"] .chxVue'),P4:!!document.querySelector('.chxCard[data-chid="P4"] .chxVue'),txt:(document.querySelector('.chxCard[data-chid="P3"] .chxVue')||{}).innerText||''}));
  ok(v.P1&&v.P3&&v.P4&&!v.P2,w+' px : miniature seulement pour les chantiers EG : '+JSON.stringify(v));
  ok(/SS2/.test(v.txt)&&/51%/.test(v.txt)&&/prévu 100% · fin 05\/11/.test(v.txt)&&/aucun ouvrage/.test(v.txt),w+' px : la miniature montre niveaux, %, prévu et fin');
  ok(await p.evaluate(()=>{ const x=document.querySelector('.chxCard[data-chid="P3"] .chxVue').getBoundingClientRect(); return x.height>=44&&x.width<=document.documentElement.clientWidth; }),w+' px : miniature tactile et dans l’écran');
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),w+' px : pas de défilement horizontal');
  ok(await p.evaluate(()=>[...document.querySelectorAll('.chxCard .chxBl')].filter(x=>/Workspace/.test(x.innerText)).length>=3&&![...document.querySelectorAll('.chxRoot .chxBl')].some(x=>/Ouvrir le chantier/.test(x.innerText))),w+' px : bouton nommé Workspace');
  /* œil */
  await p.evaluate(()=>document.querySelector('.chxCard[data-chid="P3"] [data-chx="vueplier"]').click()); await p.waitForTimeout(150);
  ok(await p.evaluate(()=>!document.querySelector('.chxCard[data-chid="P3"] .chxVue')&&document.querySelector('.chxCard[data-chid="P3"] [data-chx="vueplier"]').getAttribute('aria-pressed')==='false'),w+' px : œil cache la miniature');
  await p.evaluate(()=>document.querySelector('.chxCard[data-chid="P3"] [data-chx="vueplier"]').click()); await p.waitForTimeout(150);
  /* zoom */
  await p.evaluate(()=>document.querySelector('.chxCard[data-chid="P3"] .chxVue').click()); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>{ const m=document.getElementById('modalBody')||document.getElementById('overlay'); return /Éco Tour/.test(m.innerText)&&/SS2/.test(m.innerText)&&/Workspace/.test(m.innerText)&&/Retour/.test(m.innerText); }),w+' px : zoom avec Retour et Workspace');
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),w+' px : zoom sans défilement horizontal');
  await p.evaluate(()=>{ [...document.querySelectorAll('#overlay [data-chx="ex_retour"]')][0].click(); }); await p.waitForTimeout(200);
  ok(await p.evaluate(()=>!document.getElementById('overlay').classList.contains('open')),w+' px : Retour ferme le zoom');
  await p.evaluate(()=>document.querySelector('.chxCard[data-chid="P3"] .chxVue').click()); await p.waitForTimeout(300);
  await p.evaluate(()=>{ document.querySelector('#overlay [data-chx="zoom_ouvrir"]').click(); }); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>(window.__sw||[]).join()==='P3'),w+' px : Workspace ouvre le chantier');
  /* boutons : Actualiser et Recalculer distincts, aide, bouton seul à droite */
  ok(await p.evaluate(()=>{ const t=document.querySelector('.chxRoot').innerText; return /Actualiser/.test(t)&&/Recalculer tous les chantiers/.test(t)&&!/Calculer tous les résumés/.test(t)&&/relit les résumés enregistrés/.test(t); }),w+' px : boutons et aide');
  ok(await p.evaluate(()=>document.querySelector('[data-chx="calc_tous"]').closest('.chxRow').classList.contains('chxOne')),w+' px : bouton seul à droite');
  ok(errs.length===0,w+' px : aucune erreur de page '+errs.join('|')); await p.close();
 }
 /* thème sombre : la miniature reste lisible (fond clair fixe) */
 { const {p,errs}=await neuf(390,false,'dark'); await aller(p);
   ok(await p.evaluate(()=>getComputedStyle(document.querySelector('.chxCard[data-chid="P3"] .chxVue')).backgroundColor==='rgb(255, 255, 255)'),'thème sombre : miniature sur fond clair');
   ok(errs.length===0,'sombre : aucune erreur'); await p.close(); }
 /* chantier ouvert : copie de la vraie vue du tableau de bord quand elle existe */
 { const {p,errs}=await neuf(1100); await p.evaluate(()=>{ const w=document.querySelector('#page-dashboard .nb-wrap'); w.insertAdjacentHTML('beforeend','<div class="nbb-wrap"><svg viewBox="0 0 100 50"><clipPath id="nbc0"><rect width="50" height="50"/></clipPath><g onclick="x()"><rect id="r1" width="100" height="50" clip-path="url(#nbc0)" fill="red"/><text x="5" y="20">MAQUETTE</text></g></svg></div>'); });
   await aller(p);
   ok(await p.evaluate(()=>{ const t=document.querySelector('.chxCard[data-chid="P1"] .chxVue'); return t&&/MAQUETTE/.test(t.innerHTML)&&!/onclick/.test(t.innerHTML)&&!/id="nbc0"/.test(t.innerHTML); }),'chantier ouvert : copie de la vue du tableau de bord, sans clic ni identifiant en double');
   ok(errs.length===0,'copie : aucune erreur'); await p.close(); }
 /* démo 7 projets : cartes EG avec miniature, ordre alphabétique */
 { const {p,errs}=await neuf(1100,true); const jeu=JSON.parse(fs.readFileSync(path.join(__dirname,'..','demo','jeu-demonstration.json'),'utf8'));
   await p.evaluate(j=>{ state.tasks=state.tasks.concat((j.tasks||[]).slice(0,400)); },jeu).catch(()=>{});
   await aller(p);
   const r=await p.evaluate(()=>{ const bt=document.querySelector('[data-chx="demo"]'); if(bt) bt.click(); return !!bt; }); await p.waitForTimeout(900);
   const cartes=await p.evaluate(()=>[...document.querySelectorAll('.chxCard > .chxH b')].map(b=>b.innerText));
   const tri=cartes.slice().sort((a,b)=>a.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().localeCompare(b.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase(),'fr',{numeric:true}));
   ok(cartes.join('|')===tri.join('|'),'démo : ordre alphabétique '+cartes.join('|'));
   ok(errs.length===0,'démo : aucune erreur '+errs.join('|')); await p.close(); }
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
