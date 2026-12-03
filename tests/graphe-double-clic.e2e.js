/* Test navigateur : double-clic / double-tap / Entrée sur un ouvrage dans le graphe du planning et sur le plan (base simulée, aucun réseau).
   Lancer : node tests/graphe-double-clic.e2e.js   (nécessite playwright et chromium) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+(process.env.INDEX||path.join(__dirname,'..','index.html')); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(w,touch){
  const ctx=await b.newContext({viewport:{width:w,height:900},hasTouch:!!touch,isMobile:!!touch}); const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(URL_); await p.waitForTimeout(1300);
  await p.evaluate(()=>{
   state.projet={nom:'Résidence A'}; state.niveaux=['RDC']; state.metiers=[{id:'m1',nom:'Gros œuvre'}];
   if(!state.plans[0]) state.plans.push({id:'PL-RDC',nom:'Plan RDC',niveau:'RDC'}); const c=document.createElement('canvas'); c.width=800; c.height=400; const g=c.getContext('2d'); g.fillStyle='#eee'; g.fillRect(0,0,800,400); state.plans[0].src=c.toDataURL('image/png'); state.plans[0].w=800; state.plans[0].h=400; state.plans[0].niveau='RDC';
   state.tasks=[{id:'T1',quoi:'Mur périphérique',niveau:'RDC',metierId:'m1',etat:'afaire',pct:0,pos:{planId:'PL-RDC',x:.85,y:.75}},{id:'T2',quoi:'Dalle haute',niveau:'RDC',metierId:'m1',etat:'encours',pct:40,pos:{planId:'PL-RDC',x:.92,y:.3}}];
   const G={cfg:{node:46,len:220},nodes:[{id:'N1',ref:{kind:'task',id:'T1'},action:'Pose',x:140,y:140},{id:'N2',ref:{kind:'task',id:'T2'},action:'Coulage',x:460,y:140}],arcs:[{id:'A1',ref:{kind:'task',id:'T1'},action:'Pose',from:'N1',to:'N2'}]};
   state.planG={etude:JSON.parse(JSON.stringify(G)),exe:JSON.parse(JSON.stringify(G))};
   state.documents=[{id:'Dplanning',planning:true,nom:'Planning',docType:'Planning',niveau:'',emetteur:'',phase:'',periode:'',zone:'',discipline:'',type:'',numero:'',indice:'A',format:'',etat:'aemettre',date:'',fichier:'',taille:0,etapeNom:'E0',etapeTot:'',etapeTard:''}];
   try{ persist(); }catch(_){ } try{ renderAll(); }catch(_){ }
  });
  return {p,errs,ctx};
 }
 const ouverte=p=>p.evaluate(()=>!!(document.getElementById('overlay').classList.contains('open')&&document.querySelector('#modalBody .fiche-exp-bar')));
 const fiche=p=>p.evaluate(()=>window._ficheIaId||null);
 const fermerFiche=async p=>{ await p.evaluate(()=>{ closeModal(); window._ficheIaId=null; }); await p.waitForTimeout(700); };
 async function ouvrirGraphe(p){ await p.evaluate(()=>{ window.pjOpenDoc('Dplanning'); }); await p.waitForTimeout(500); await p.evaluate(()=>{ const m=document.querySelector('.pjp-m[data-m="exe"]'); if(m) m.click(); const v=document.querySelector('.pjp-v[data-v="graphe"]'); if(v) v.click(); }); await p.waitForTimeout(300); }
 const centre=async(p,sel)=>{ const r=await p.evaluate(s=>{ const e=document.querySelector(s); if(!e) return null; const q=e.getBoundingClientRect(); return {x:q.x+q.width/2,y:q.y+q.height/2}; },sel); return r; };
 /* ===== bureau ===== */
 let {p,errs,ctx}=await neuf(1100);
 await ouvrirGraphe(p);
 ok(await p.evaluate(()=>!!document.querySelector('svg.pjg-live [data-node="N1"]')),'graphe affiché');
 let c=await centre(p,'[data-node="N1"] circle.pjg-c');
 await p.mouse.click(c.x,c.y); await p.waitForTimeout(700); ok(!(await ouverte(p)),'graphe : simple clic n’ouvre pas la fiche');
 ok(await p.evaluate(()=>!!document.querySelector('.pjg-sel')),'graphe : simple clic sélectionne (panneau de liens)');
 ok(await p.evaluate(()=>/Double-clic sur l.ouvrage pour ouvrir/i.test(document.querySelector('.pjg-sel').innerText)&&!document.querySelector('.pjg-sel [data-ga="open"]')),'panneau : indication au lieu du bouton « Ouvrir la fiche »');
 /* glisser : ne compte pas comme un clic */
 c=await centre(p,'[data-node="N1"] circle.pjg-c'); await p.mouse.move(c.x,c.y); await p.mouse.down(); await p.mouse.move(c.x+40,c.y+30,{steps:5}); await p.mouse.up(); await p.waitForTimeout(100);
 c=await centre(p,'[data-node="N1"] circle.pjg-c'); await p.mouse.move(c.x,c.y); await p.mouse.down(); await p.mouse.move(c.x+30,c.y+10,{steps:5}); await p.mouse.up(); await p.waitForTimeout(700);
 ok(!(await ouverte(p)),'graphe : deux glissers de suite n’ouvrent pas la fiche');
 ok(await p.evaluate(()=>{ const x=state.planG.exe.nodes.find(q=>q.id==='N1'); return x.x>150; }),'graphe : le glisser déplace bien le nœud');
 await p.waitForTimeout(600);
 /* double-clic */
 c=await centre(p,'[data-node="N2"] circle.pjg-c'); await p.mouse.click(c.x,c.y); await p.waitForTimeout(120); c=await centre(p,'[data-node="N2"] circle.pjg-c'); await p.mouse.click(c.x,c.y); await p.waitForTimeout(600);
 ok(await ouverte(p),'graphe : double-clic sur un nœud ouvre la fiche'); ok(await fiche(p)==='T2','graphe : bonne fiche (T2)'); await fermerFiche(p);
 await ouvrirGraphe(p);
 c=await centre(p,'[data-node="N1"] circle.pjg-c'); await p.mouse.dblclick(c.x,c.y); await p.waitForTimeout(600);
 ok(await ouverte(p)&&await fiche(p)==='T1','graphe : dblclick natif sur un nœud ouvre la fiche (T1)'); await fermerFiche(p);
 /* deux clics espacés : rien */
 await ouvrirGraphe(p);
 c=await centre(p,'[data-node="N1"] circle.pjg-c'); await p.mouse.click(c.x,c.y); await p.waitForTimeout(900); c=await centre(p,'[data-node="N1"] circle.pjg-c'); await p.mouse.click(c.x,c.y); await p.waitForTimeout(500);
 ok(!(await ouverte(p)),'graphe : deux clics espacés n’ouvrent pas la fiche');
 /* Entrée sur le nœud sélectionné */
 await p.keyboard.press('Enter'); await p.waitForTimeout(600); ok(await ouverte(p)&&await fiche(p)==='T1','graphe : Entrée sur le nœud sélectionné ouvre la fiche'); await fermerFiche(p);
 /* flèche (tâche) : double-clic */
 await ouvrirGraphe(p);
 let a=await p.evaluate(()=>{ const e=document.querySelector('[data-arc="A1"] line.pjg-hit'); const q=e.getBoundingClientRect(); return {x:q.x+q.width/2,y:q.y+q.height/2}; });
 await p.mouse.dblclick(a.x,a.y); await p.waitForTimeout(600); ok(await ouverte(p)&&await fiche(p)==='T1','graphe : double-clic sur une flèche (ouvrage) ouvre la fiche'); await fermerFiche(p);
 ok(errs.length===0,'graphe bureau : aucune erreur de page : '+errs.join('|'));
 /* autres vues du planning : matrice et Gantt */
 await ouvrirGraphe(p);
 for(const v of ['matrice','gantt']){ await p.evaluate(v=>{ document.querySelector('.pjp-v[data-v="'+v+'"]').click(); },v); await p.waitForTimeout(300); const q=await centre(p,'.pjp-area [data-fi="T2"]'); ok(!!q,'planning '+v+' : un ouvrage est affiché'); if(q){ await p.mouse.click(q.x,q.y); await p.waitForTimeout(700); ok(!(await ouverte(p)),'planning '+v+' : simple clic n’ouvre pas'); await p.mouse.dblclick(q.x,q.y); await p.waitForTimeout(600); ok(await ouverte(p)&&await fiche(p)==='T2','planning '+v+' : double-clic ouvre la fiche'); await fermerFiche(p); await ouvrirGraphe(p); } }
 await p.evaluate(()=>closeModal());
 /* ===== plan avec pastilles (bureau) ===== */
 await p.evaluate(()=>{ closeModal(); tabHome('travaux'); document.getElementById('rtSection').classList.add('open'); document.getElementById('rtRibPlan').open=true; rtRender(); }); await p.waitForTimeout(700);
 await p.click('.rt-pin[data-rtw="T1"]'); await p.waitForTimeout(500); ok(!(await ouverte(p)),'plan : simple clic sur une pastille n’ouvre pas la fiche');
 await p.dblclick('.rt-pin[data-rtw="T2"]'); await p.waitForTimeout(600); ok(await ouverte(p)&&await fiche(p)==='T2','plan : double-clic sur une pastille ouvre la fiche'); await fermerFiche(p);
 /* double-clic réaliste : deux clics espacés de 150 ms */
 await p.evaluate(()=>{ rtRender(); }); const pc=await centre(p,'.rt-pin[data-rtw="T1"]'); await p.mouse.click(pc.x,pc.y); await p.waitForTimeout(150); await p.mouse.click(pc.x,pc.y); await p.waitForTimeout(600);
 ok(await ouverte(p)&&await fiche(p)==='T1','plan : deux clics à 150 ms ouvrent la fiche'); await fermerFiche(p);
 /* journal (pastilles du plan et cartes) et mode chantier */
 await p.evaluate(()=>{ const x=document.querySelector('#fpWin [data-x]'); if(x) x.click(); const b=document.querySelector('.fp-btn[data-k=taches]'); if(b) b.click(); }); await p.waitForTimeout(700);
 for(const [lab,sel,id] of [['journal : pastille du plan','.jr-pin[data-jrpin="T1"]','T1'],['journal : carte','[data-jrcard="T2"]','T2']]){ const q=await centre(p,sel); ok(!!q,lab+' affichée'); if(q){ await p.mouse.dblclick(q.x,q.y); await p.waitForTimeout(700); ok(await ouverte(p)&&await fiche(p)===id,lab+' : double-clic ouvre la fiche'); await fermerFiche(p); } }
 await p.evaluate(()=>{ showPage('chantier'); mchSetMode('tache'); }); await p.waitForTimeout(800);
 { const q=await centre(p,'.mch-mk-t[data-mk="t:T1"]'); ok(!!q,'mode chantier : marqueur affiché'); if(q){ await p.mouse.click(q.x,q.y); await p.waitForTimeout(150); await p.mouse.click(q.x,q.y); await p.waitForTimeout(700); ok(await ouverte(p)&&await fiche(p)==='T1','mode chantier : double-clic sur un marqueur ouvre la fiche'); await fermerFiche(p); } }
 ok(errs.length===0,'bureau (autres vues) : aucune erreur de page : '+errs.join('|'));
 await p.context().close();
 /* ===== tactile ===== */
 ({p,errs,ctx}=await neuf(390,true));
 await ouvrirGraphe(p);
 c=await centre(p,'[data-node="N1"] circle.pjg-c'); await p.touchscreen.tap(c.x,c.y); await p.waitForTimeout(700); ok(!(await ouverte(p)),'tactile graphe : un tap n’ouvre pas');
 c=await centre(p,'[data-node="N1"] circle.pjg-c'); await p.touchscreen.tap(c.x,c.y); await p.waitForTimeout(120); c=await centre(p,'[data-node="N1"] circle.pjg-c'); await p.touchscreen.tap(c.x,c.y); await p.waitForTimeout(700);
 ok(await ouverte(p)&&await fiche(p)==='T1','tactile graphe : double-tap sur un nœud ouvre la fiche'); await fermerFiche(p);
 await p.evaluate(()=>{ closeModal(); tabHome('travaux'); document.getElementById('rtSection').classList.add('open'); document.getElementById('rtRibPlan').open=true; rtRender(); }); await p.waitForTimeout(700);
 const t1=await centre(p,'.rt-pin[data-rtw="T1"]'); await p.touchscreen.tap(t1.x,t1.y); await p.waitForTimeout(700); ok(!(await ouverte(p)),'tactile plan : un tap n’ouvre pas');
 await p.evaluate(()=>{ const x=document.querySelector('#fpWin [data-x]'); if(x) x.click(); rtRender(); }); await p.waitForTimeout(300); const t1b=await centre(p,'.rt-pin[data-rtw="T1"]'); await p.touchscreen.tap(t1b.x,t1b.y); await p.waitForTimeout(100); await p.touchscreen.tap(t1b.x,t1b.y); await p.waitForTimeout(700);
 ok(await ouverte(p)&&await fiche(p)==='T1','tactile plan : double-tap sur une pastille ouvre la fiche (même si une fenêtre s’ouvre par-dessus)');
 ok(errs.length===0,'tactile : aucune erreur de page : '+errs.join('|'));
 await p.context().close();
 /* tactile : premier tap sur une pastille ouvre une fenêtre par-dessus, le second tap doit quand même ouvrir la fiche */
 ({p,errs,ctx}=await neuf(390,true));
 await p.evaluate(()=>{ tabHome('travaux'); document.getElementById('rtSection').classList.add('open'); document.getElementById('rtRibPlan').open=true; rtRender(); }); await p.waitForTimeout(700);
 const t2=await centre(p,'.rt-pin[data-rtw="T1"]'); await p.touchscreen.tap(t2.x,t2.y); await p.waitForTimeout(100); await p.touchscreen.tap(t2.x,t2.y); await p.waitForTimeout(700);
 ok(await ouverte(p)&&await fiche(p)==='T1','tactile plan : double-tap direct ouvre la fiche');
 await b.close();
 console.log(bad?('ECHECS : '+bad+' / '+n):('tous verts ('+n+')')); process.exit(bad?1:0);
})();
