/* Test navigateur de la page « Tous les chantiers », de la bascule et des exports (base simulée : aucun réseau).
   Lancer : node tests/chantiers.e2e.js   (nécessite playwright et chromium) */
const {chromium}=require('playwright'); const path=require('path'), fs=require('fs');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const jeu=JSON.parse(fs.readFileSync(path.join(__dirname,'..','demo','jeu-demonstration.json'),'utf8'));
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(w){
  const p=await b.newPage({viewport:{width:w,height:900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(URL_); await p.waitForTimeout(1300);
  await p.evaluate(()=>{
   window.PILOTAGE_PROJET={id:'P1',nom:'Résidence A',role:'admin',projets:[{id:'P1',nom:'Résidence A'},{id:'P2',nom:'Bureaux B'},{id:'P3',nom:'Ancien C',archive:true},{id:'P4',nom:'Hôtel D sans résumé'}]};
   const R=(nom,pct,n)=>({v:1,calculeLe:'2026-03-10T10:00:00.000Z',nom,phase:'EXE · Gros œuvre',total:{n,pct,fait:Math.round(n*pct/100),encours:2,afaire:n-Math.round(n*pct/100)-2},corps:[{nom:'Gros œuvre',n:n-3,pct:pct,fait:1,encours:1,afaire:1},{nom:'Plomberie',n:3,pct:Math.max(0,pct-30),fait:0,encours:1,afaire:2}],lots:[],niveaux:[{nom:'RDC',n:n,pct:pct,fait:1,encours:1,afaire:1}],croise:[{corps:'Gros œuvre',niveau:'RDC',n:n-3,pct:pct},{corps:'Plomberie',niveau:'RDC',n:3,pct:Math.max(0,pct-30)}],reserves:{ouvertes:4,total:6},demandes:{ouvertes:1,total:2},dernierPointage:'2026-03-09'});
   window.__lignes=[{projet_id:'P2',data:R('Bureaux B',62,40),updated_at:'2026-03-10T09:00:00Z'},{projet_id:'P3',data:R('Ancien C',100,10),updated_at:'2026-01-01T09:00:00Z'},{projet_id:'PX',data:R('Projet NON autorisé',99,99),updated_at:'2026-03-10T09:00:00Z'}];
   window.PILOTAGE_RESUMES={liste:async()=>window.__lignes.filter(l=>window.PILOTAGE_PROJET.projets.some(p=>p.id===l.projet_id)),doc:async()=>null};
   window.__sw=[]; window.pilotageSwitchProjet=async id=>{ window.__sw.push(id); };
   state.projet={nom:'Résidence A'}; state.metiers=[{id:'m1',nom:'Gros œuvre'},{id:'m2',nom:'Plomberie'}]; state.tasks=[{id:'T1',quoi:'a',niveau:'RDC',metierId:'m1',etat:'fait',pct:100},{id:'T2',quoi:'b',niveau:'RDC',metierId:'m2',etat:'encours',pct:50},{id:'T3',quoi:'c',niveau:'R+1',metierId:'m1',etat:'afaire',pct:0}];
   window.__blobs=[]; URL.createObjectURL=b=>{ window.__blobs.push(b); return 'blob:x'; }; HTMLAnchorElement.prototype.click=function(){ window.__dl=this.download; };
  });
  await p.evaluate(()=>{ window.chMonter&&0; });
  return {p,errs};
 }
 /* en EG la page des chantiers n'est plus au menu (la Vue globale est l'accueil) : on l'ouvre par le chemin « détail » qui contourne l'alias */
 const aller=async p=>{ await p.evaluate(()=>{ window.__chDetail=true; showPage('chantiers'); window.__chDetail=false; }); await p.waitForTimeout(500); };
 let {p,errs}=await neuf(1100); await aller(p);
 ok(await p.evaluate(()=>{ const t=document.querySelector('.tab[data-page="chantiers"]'), d=document.querySelector('.tab[data-page="dashboard"]'); return !!t&&/Dashboard/.test(t.textContent)&&!/Tous les chantiers/.test(document.getElementById('tabMenu').innerText)&&getComputedStyle(d).display==='none'; }),'menu EG : « Dashboard » seul, plus de « Tableau de bord » ni de « Tous les chantiers »');
 const cartes=await p.evaluate(()=>[...document.querySelectorAll('.chxCard')].map(c=>c.innerText));
 ok(cartes.length===3,'trois cartes (archivé masqué, projet non autorisé absent) : '+cartes.length);
 ok(!cartes.some(t=>/NON autorisé/.test(t))&&!(await p.evaluate(()=>/NON autorisé/.test(document.body.innerText))),'un projet non autorisé n’apparaît jamais');
 ok(cartes.some(t=>/Résidence A/.test(t)&&/Chantier ouvert/.test(t)&&/50 %|50,0 %|\d+(,\d)? %/.test(t)),'carte du chantier ouvert avec avancement');
 ok(cartes.some(t=>/Bureaux B/.test(t)&&/62 %/.test(t)&&/4 Réserves ouvertes/.test(t)&&/2026-03-09/.test(t)),'carte avec avancement, réserves ouvertes, dernier pointage');
 ok(cartes.some(t=>/Hôtel D/.test(t)&&/Résumé absent : ouvrez ce chantier une fois/.test(t)),'projet sans résumé : « ouvrez-le une fois »');
 ok(await p.evaluate(()=>/Avancement global/.test(document.querySelector('.chxTotal').innerText)),'avancement global affiché');
 /* détail par corps d'état / niveau (œil) */
 await p.evaluate(()=>{ document.querySelector('.chxCard[data-chid="P2"] [data-chx="plier"]').click(); }); await p.waitForTimeout(150);
 ok(await p.evaluate(()=>{ const t=document.querySelector('.chxCard[data-chid="P2"] .chxB'); return !t.hidden&&/Gros œuvre/.test(t.innerText)&&/Plomberie/.test(t.innerText)&&/RDC/.test(t.innerText); }),'détail par corps d’état et par niveau');
 /* recherche, tri, archivés */
 await p.fill('[data-chx-q]','bureaux'); await p.waitForTimeout(150); ok(await p.evaluate(()=>document.querySelectorAll('.chxCard').length===1),'recherche'); await p.fill('[data-chx-q]',''); await p.waitForTimeout(150);
 ok(await p.evaluate(()=>!document.querySelector('[data-chx-tri]')&&!/Trier par/.test(document.querySelector('.chxRoot').innerText)),'plus aucun tri'); ok(await p.evaluate(()=>[...document.querySelectorAll('.chxCard > .chxH b')].map(b=>b.innerText).join('|'))==='Bureaux B|Hôtel D sans résumé|Résidence A','ordre alphabétique des cartes');
 await p.check('[data-chx-arch]'); await p.waitForTimeout(150); ok(await p.evaluate(()=>document.querySelectorAll('.chxCard').length===4),'chantiers archivés affichables');
 /* ouvrir un autre chantier : bascule demandée, page d'arrivée mémorisée */
 await p.evaluate(()=>{ document.querySelector('.chxCard[data-chid="P2"] [data-chx="ouvrir"]').click(); }); await p.waitForTimeout(500);
 ok(await p.evaluate(()=>window.__sw.join()==='P2'&&sessionStorage.getItem('ch_page')==='dashboard'),'un clic ouvre le chantier (bascule vers P2, tableau de bord)');
 /* calcul à la demande */
 await p.evaluate(()=>{ window.PILOTAGE_RESUMES.doc=async(id,pth)=>{ if(id!=='P4') return null; if(pth==='pilotage/meta') return {n:1}; if(pth==='pilotage/p0') return {s:JSON.stringify({projet:{nom:'Hôtel D',phase:'exe'},metiers:[{id:'m1',nom:'Gros œuvre'}],tasks:[{id:'x',niveau:'RDC',metierId:'m1',etat:'fait',pct:100},{id:'y',niveau:'RDC',metierId:'m1',etat:'afaire'}]})}; return null; }; });
 await p.evaluate(()=>{ document.querySelector('.chxCard[data-chid="P4"] [data-chx="calc"]').click(); }); await p.waitForTimeout(500);
 ok(await p.evaluate(()=>/50 %/.test(document.querySelector('.chxCard[data-chid="P4"]').innerText)),'calcul à la demande d’un projet sans résumé');
 /* bascule rapide depuis n'importe quelle page */
 await p.evaluate(()=>{ window.__sw=[]; showPage('planif'); }); await p.waitForTimeout(300);
 ok(await p.evaluate(()=>!document.getElementById('chSwitch')&&!document.getElementById('pjBackBtn')),'plus de bouton de workspace ni de retour dans l’en-tête');
 await p.evaluate(()=>window.chFeuilleBascule()); await p.waitForTimeout(200);
 ok(await p.evaluate(()=>document.querySelectorAll('#chxSheet [data-chs]').length===3&&/Bureaux B/.test(document.getElementById('chxSheet').innerText)&&!/Ancien C/.test(document.getElementById('chxSheet').innerText)),'feuille de bascule : projets accessibles non archivés');
 ok(await p.evaluate(()=>[...document.querySelectorAll('#chxSheet [data-chs]')].every(b=>b.getBoundingClientRect().height>=44)),'cibles de 44 px au moins');
 await p.click('#chxSheet [data-chs="P2"]'); await p.waitForTimeout(500);
 ok(await p.evaluate(()=>window.__sw.join()==='P2'&&sessionStorage.getItem('ch_page')==='planif'),'bascule : la page courante est conservée');
 await p.evaluate(()=>{ window.__sw=[]; }); await p.keyboard.press('Alt+c'); await p.waitForTimeout(150); ok(await p.evaluate(()=>!!document.getElementById('chxSheet')),'raccourci Alt+C'); await p.keyboard.press('Escape'); await p.waitForTimeout(100); ok(await p.evaluate(()=>!document.getElementById('chxSheet')),'Échap ferme la feuille');
 await p.evaluate(()=>{ window.__sw=[]; }); await p.keyboard.press('Alt+c'); await p.waitForTimeout(100); await p.click('#chxSheet [data-chs="P1"]'); await p.waitForTimeout(500); ok(await p.evaluate(()=>window.__sw.length===0),'choisir le chantier ouvert ne recharge pas');
 ok(errs.length===0,'aucune erreur de page '+errs.join('|'));
 /* ---------- exports ---------- */
 await aller(p); await p.evaluate(()=>{ document.querySelector('[data-chx="export_tous"]').click(); }); await p.waitForTimeout(250);
 ok(await p.evaluate(()=>/Par chantier/.test(document.querySelector('#modalBody .chxRoot').innerText)&&document.querySelectorAll('#chxMode option').length===6),'six découpages d’export');
 ok(await p.evaluate(()=>[...document.querySelectorAll('#modalBody .chxRoot .chxRow')].every(r=>r.querySelectorAll('.chxIcB').length<=3)),'trois boutons au plus par ligne');
 ok(await p.evaluate(()=>/Fichier CSV/.test(document.querySelector('#modalBody .chxRoot').innerText)&&/Document PDF/.test(document.querySelector('#modalBody .chxRoot').innerText)&&/Partager/.test(document.querySelector('#modalBody .chxRoot').innerText)),'CSV, PDF, Partager');
 ok(await p.evaluate(()=>!/NON autorisé/.test(document.querySelector('#modalBody .chxRoot').innerText)),'liste d’export');
 const csv=async mode=>{ await p.evaluate(()=>{ window.__blobs=[]; }); await p.selectOption('#chxMode',mode); await p.evaluate(()=>{ document.querySelector('[data-chx="ex_csv"]').click(); }); await p.waitForTimeout(200); return p.evaluate(async()=>{ const bl=window.__blobs[0]; if(!bl) return null; const buf=new Uint8Array(await bl.arrayBuffer()); return {bom:buf[0]===0xEF&&buf[1]===0xBB&&buf[2]===0xBF,txt:'\ufeff'+new TextDecoder('utf-8',{ignoreBOM:true}).decode(buf).replace(/^\ufeff/,''),nom:window.__dl}; }); };
 let c=await csv('chantier'); ok(c&&c.bom,'CSV : BOM UTF-8'); ok(c&&/^﻿Chantier;Phase;Ouvrages;Avancement \(%\)/.test(c.txt)&&/Bureaux B;EXE · Gros œuvre;40;62;/.test(c.txt),'CSV par chantier : contenu et virgule/point-virgule'); ok(c&&/^chantiers-chantier-\d{4}-\d{2}-\d{2}\.csv$/.test(c.nom),'nom du fichier');
 ok(c&&!/NON autorisé/.test(c.txt),'CSV : jamais un projet non autorisé');
 c=await csv('corps'); ok(c&&/Résidence A;Plomberie;/.test(c.txt)&&/Bureaux B;Gros œuvre;37;62;/.test(c.txt),'CSV par corps d’état');
 c=await csv('niveau'); ok(c&&/Bureaux B;RDC;40;62;/.test(c.txt)&&/Résidence A;R\+1;/.test(c.txt),'CSV par niveau');
 c=await csv('croise'); ok(c&&/Bureaux B;Plomberie;RDC;3;32/.test(c.txt),'CSV croisé chantier × corps d’état × niveau');
 c=await csv('corps_global'); ok(c&&/^﻿Corps d’état;Chantiers;/.test(c.txt),'CSV synthèse par corps d’état');
 await p.fill('[data-chx-fc]','plomb'); c=await csv('croise'); ok(c&&c.txt.split('\r\n').slice(1).every(l=>/Plomberie/.test(l)),'filtre corps d’état');
 await p.fill('[data-chx-fc]',''); await p.fill('[data-chx-fn]','r+1'); c=await csv('niveau'); ok(c&&c.txt.split('\r\n').slice(1).every(l=>/R\+1/.test(l)),'filtre niveau'); await p.fill('[data-chx-fn]','');
 await p.evaluate(()=>{ document.querySelectorAll('[data-chx-ch]').forEach(x=>{ x.checked=x.getAttribute('data-chx-ch')==='P2'; }); }); c=await csv('chantier'); ok(c&&c.txt.split('\r\n').length===2&&/Bureaux B/.test(c.txt),'un seul chantier choisi');
 await p.evaluate(()=>{ document.querySelectorAll('[data-chx-ch]').forEach(x=>{ x.checked=false; }); document.querySelector('[data-chx="ex_csv"]').click(); }); await p.waitForTimeout(150); ok(await p.evaluate(()=>/Rien à exporter/.test(document.querySelector('#modalBody .chxRoot').innerText)),'rien à exporter : message clair');
 await p.evaluate(()=>{ document.querySelectorAll('[data-chx-ch]').forEach(x=>{ x.checked=true; }); window.__blobs=[]; document.querySelector('[data-chx="ex_pdf"]').click(); }); await p.waitForTimeout(2500);
 const pdf=await p.evaluate(async()=>{ const bl=window.__blobs[0]; if(!bl) return null; const t=new TextDecoder('latin1').decode(new Uint8Array(await bl.arrayBuffer()).slice(0,8)); return {head:t,size:bl.size,type:bl.type,nom:window.__dl}; });
 ok(pdf&&/^%PDF/.test(pdf.head)&&pdf.size>1500&&/\.pdf$/.test(pdf.nom),'PDF produit : '+JSON.stringify(pdf));
 await p.evaluate(()=>{ window.__shared=null; navigator.canShare=()=>true; navigator.share=async d=>{ window.__shared=d.files.map(f=>[f.name,f.type]); }; document.querySelector('[data-chx="ex_share"]').click(); }); await p.waitForTimeout(400);
 ok(await p.evaluate(()=>window.__shared&&/\.csv$/.test(window.__shared[0][0])),'téléphone : partage du fichier');
 await p.evaluate(()=>{ delete navigator.canShare; window.__dl=null; document.querySelector('[data-chx="ex_share"]').click(); }); await p.waitForTimeout(300); ok(await p.evaluate(()=>!!window.__dl),'sans partage disponible : téléchargement');
 /* export d'un seul chantier depuis sa carte */
 await p.evaluate(()=>{ closeModal(); }); await aller(p); await p.evaluate(()=>{ document.querySelector('.chxCard[data-chid="P2"] [data-chx="export1"]').click(); }); await p.waitForTimeout(250);
 ok(await p.evaluate(()=>{ const l=[...document.querySelectorAll('[data-chx-ch]')].filter(x=>x.checked).map(x=>x.getAttribute('data-chx-ch')); return l.length===1&&l[0]==='P2'; }),'export d’un seul chantier prérempli');
 ok(errs.length===0,'aucune erreur de page (exports) '+errs.join('|')); await p.close();
 /* ---------- résumé écrit avec la sauvegarde ---------- */
 ({p,errs}=await neuf(1100));
 const w1=await p.evaluate(async()=>{ const cap=[]; const db={doc:pa=>({get:async()=>({exists:false}),set:async o=>{ cap.push([pa,o]); },delete:async()=>{}})}; const a=await chResumeEcrire(db), b2=await chResumeEcrire(db); state.tasks[0].etat='encours'; state.tasks[0].pct=10; const c=await chResumeEcrire(db); return {a,b2,c,n:cap.length,path:cap[0]&&cap[0][0],tot:cap[0]&&cap[0][1].total,v:cap[0]&&cap[0][1].v}; });
 ok(w1.a===true&&w1.b2===false&&w1.c===true&&w1.n===2,'résumé écrit seulement quand il change '+JSON.stringify(w1)); ok(w1.path==='pilotage/resume'&&w1.tot.n===3&&w1.v===1,'chemin et contenu du résumé');
 const w2=await p.evaluate(async()=>{ const cap=[]; const store={}; window.PILOTAGE_SB=async()=>({doc:pa=>({get:async()=>({exists:!!store[pa],data:()=>store[pa]}),set:async o=>{ store[pa]=o; cap.push(pa); },delete:async()=>{}})}); state.tasks.push({id:'N1',niveau:'R+2',metierId:'m1',etat:'afaire'}); try{ window._protInst=null; await sbPull(); protOk(true); await sbPush(state); }catch(e){ return {err:String(e)}; } return {cap}; });
 ok(w2.cap&&w2.cap.indexOf('pilotage/resume')>=0&&w2.cap.indexOf('pilotage/meta')>=0,'sauvegarde du projet : le résumé part avec les données '+JSON.stringify(w2));
 const w3=await p.evaluate(async()=>{ const cap=[]; const store={}; window.PILOTAGE_SB=async()=>({doc:pa=>({get:async()=>({exists:!!store[pa],data:()=>store[pa]}),set:async o=>{ store[pa]=o; cap.push(pa); },delete:async()=>{}})}); window.__resumeDerniere=1; await chResumeVerifier(); const a=cap.length; await chResumeVerifier(); return {a,b:cap.length}; });
 ok(w3.a===1&&w3.b===1,'à l’ouverture : résumé écrit s’il manque, pas réécrit s’il existe '+JSON.stringify(w3));
 const w4=await p.evaluate(async()=>{ window.PILOTAGE_RO=true; const cap=[]; const r=await chResumeEcrire({doc:()=>({set:async()=>{ cap.push(1); }})}); window.PILOTAGE_RO=false; return {r,n:cap.length}; });
 ok(w4.r===false&&w4.n===0,'lecture seule : aucune écriture'); ok(errs.length===0,'aucune erreur de page (écriture) '+errs.join('|')); await p.close();
 /* ---------- jeu de démonstration : sept chantiers présentés comme sept cartes ---------- */
 ({p,errs}=await neuf(1100));
 await p.evaluate(async j=>{ const f=window.fetch; window.fetch=async(u,o)=>/jeu-demonstration/.test(String(u))?{ok:true,json:async()=>j}:f(u,o); window.PILOTAGE_PROJET.global=true; await dcDemo.charger(); },jeu);
 await aller(p); ok(await p.evaluate(()=>document.querySelectorAll('.chxCard').length===3),'sans mode démo : cartes habituelles');
 ok(await p.evaluate(()=>/Mode démonstration/.test(document.getElementById('chxWrap').innerText)),'bouton du mode démonstration (jeu présent)');
 await p.evaluate(()=>{ document.querySelector('[data-chx="demo"]').click(); }); await p.waitForTimeout(700);
 const demo=await p.evaluate(()=>[...document.querySelectorAll('.chxCard')].filter(c=>/Démo/.test(c.querySelector('.chxChipDemo')?c.querySelector('.chxChipDemo').innerText:'')).map(c=>({nom:c.querySelector('b').innerText,txt:c.innerText})));
 ok(demo.length===7,'sept cartes de démonstration : '+demo.length); ok(demo.every(d=>/\d+(,\d)? %/.test(d.txt)),'chaque carte de démo a un avancement');
 ok(new Set(demo.map(d=>d.nom)).size===7,'sept chantiers distincts');
 await p.evaluate(()=>{ document.querySelector('.chxCard[data-chid^="DEMO-"] [data-chx="ouvrir"]').click(); }); await p.waitForTimeout(300); await p.waitForTimeout(500); ok(await p.evaluate(()=>document.body.classList.contains('plan-esp-on')&&document.getElementById('page-plans').classList.contains('active')),'une carte de démo ouvre l’espace Plan de ce chantier (l’onglet Travaux est remplacé par Plan)');
 await aller(p); await p.evaluate(()=>{ document.querySelector('[data-chx="export_tous"]').click(); }); await p.waitForTimeout(250);
 ok(await p.evaluate(()=>document.querySelectorAll('[data-chx-ch]').length>=10),'exports : les chantiers de démonstration sont proposés');
/* hors serveur (file://) toute image est « cross-origin » pour WebGL : erreur propre au test, sans effet en ligne */
 ok(errs.filter(m=>!/texImage2D.*cross-origin/.test(m)).length===0,'aucune erreur de page (démo) '+errs.join('|')); await p.close();
 /* ---------- arabe ---------- */
 ({p,errs}=await neuf(390)); await p.evaluate(()=>{ window.dimLang=()=>'ar'; }); await aller(p); ok(await p.evaluate(()=>/Bientôt disponible/.test(document.getElementById('chxWrap').innerText)),'arabe : Bientôt disponible'); await p.close();
 /* ---------- téléphone, tablette, bureau ---------- */
 for(const w of [390,820,1100]){
  ({p,errs}=await neuf(w)); const mes=()=>p.evaluate(()=>{ const m=document.getElementById('modalBody'); return [document.documentElement.scrollWidth<=innerWidth, !m||m.scrollWidth<=m.clientWidth+1]; });
  await aller(p); let r=await mes(); ok(r[0]&&r[1],'page sans défilement horizontal à '+w);
  await p.evaluate(()=>{ document.querySelectorAll('.chxCard [data-chx="plier"]').forEach(b=>b.click()); }); await p.waitForTimeout(150); r=await mes(); ok(r[0],'cartes dépliées sans défilement horizontal à '+w);
  ok(await p.evaluate(()=>[...document.querySelectorAll('.chxCard [data-chx]')].every(b=>{ const k=b.getBoundingClientRect(); return k.width>=44&&k.height>=44; })),'cibles de 44 px à '+w);
  ok(await p.evaluate(()=>{ const c=document.querySelector('.chxCard'); return c.getBoundingClientRect().right<=innerWidth+1; }),'carte lisible dans la largeur à '+w);
  await p.evaluate(()=>window.chFeuilleBascule()); await p.waitForTimeout(150); r=await mes(); ok(r[0],'feuille de bascule sans défilement horizontal à '+w); ok(await p.evaluate(()=>{ const b=document.querySelector('#chxSheet .chxBox'); return b.getBoundingClientRect().right<=innerWidth+1; }),'feuille dans la largeur à '+w); await p.keyboard.press('Escape');
  await p.evaluate(()=>{ document.querySelector('[data-chx="export_tous"]').click(); }); await p.waitForTimeout(250); r=await mes(); ok(r[0]&&r[1],'fenêtre d’export sans défilement horizontal à '+w);
  ok(errs.length===0,'aucune erreur de page à '+w+' '+errs.join('|')); await p.close();
 }
 await b.close(); console.log(n+' tests, '+bad+' echec(s)'); process.exit(bad?1:0);
})();
