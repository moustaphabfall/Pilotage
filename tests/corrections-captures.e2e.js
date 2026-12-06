/* Test navigateur « corrections après captures » : un bloc par défaut constaté sur les captures du projet de démonstration.
   Lancer : node tests/corrections-captures.e2e.js      (INDEX_HTML=chemin pour tester une autre copie de index.html ; SHOT_DIR=dossier pour les captures avant/après ; ONLY=1,3,7 pour choisir les défauts)
   Aucun réseau, état local seulement, projet fictif (tests/corrections-captures/seed.js). */
const L=require('./corrections-captures/lib.js'); const SC=require('./corrections-captures/scen.js'); const fs=require('fs'), path=require('path');
const SHOT=process.env.SHOT_DIR||'', TAG=process.env.SHOT_TAG||'apres', ONLY=(process.env.ONLY||'').split(',').filter(Boolean);
let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } else if(process.env.VERBOSE) console.log('ok : '+m); };
const run=k=>!ONLY.length||ONLY.includes(String(k));
const shot=async(p,nom)=>{ if(!SHOT) return; fs.mkdirSync(SHOT,{recursive:true}); await p.screenshot({path:path.join(SHOT,nom+'-'+TAG+'.png')}); };
const att=L.att;
/* contraste réel (WCAG) du texte d'un élément : couleur du texte et fonds empilés, opacités des parents comprises */
const CONTRASTE=()=>{ const cv=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
  const rgba=c=>{ cv.clearRect(0,0,1,1); cv.fillStyle='#000'; cv.fillStyle=c; cv.clearRect(0,0,1,1); cv.fillRect(0,0,1,1); const d=cv.getImageData(0,0,1,1).data; const a=d[3]/255; return [d[0],d[1],d[2],a]; };
  const mix=(f,b)=>[f[0]*f[3]+b[0]*(1-f[3]),f[1]*f[3]+b[1]*(1-f[3]),f[2]*f[3]+b[2]*(1-f[3])];
  const lum=c=>{ const v=c.map(x=>{ x=x/255; return x<=0.03928?x/12.92:Math.pow((x+0.055)/1.055,2.4); }); return 0.2126*v[0]+0.7152*v[1]+0.0722*v[2]; };
  return function(el){ const chain=[]; let n=el; while(n&&n.nodeType===1){ chain.unshift(n); n=n.parentElement; }
    let bg=[255,255,255]; let op=1; chain.forEach(e=>{ const cs=getComputedStyle(e); op*=parseFloat(cs.opacity); const b=rgba(cs.backgroundColor); if(b[3]>0) bg=mix([b[0],b[1],b[2],b[3]*(e===el?1:1)],bg); });
    const cs=getComputedStyle(el); const isSvg=el instanceof SVGElement; const f=rgba(isSvg?cs.fill:cs.color); const fg=mix([f[0],f[1],f[2],f[3]*op],bg); const A=lum(fg), B=lum(bg); return (Math.max(A,B)+0.05)/(Math.min(A,B)+0.05); }; };
const MESURE_TEXTES=(racine)=>`(()=>{ const f=(${CONTRASTE.toString()})(); const R=document.querySelector(${JSON.stringify(racine)}); if(!R) return {n:0,pires:[]}; const out=[]; const it=document.createTreeWalker(R,NodeFilter.SHOW_TEXT); let t; while(t=it.nextNode()){ const txt=(t.textContent||'').trim(); if(!txt) continue; const e=t.parentElement; if(!e) continue; if(e.closest('script,style')) continue; const r=e.getBoundingClientRect(); if(r.width<2||r.height<2) continue; const cs=getComputedStyle(e); if(cs.visibility==='hidden'||cs.display==='none') continue; out.push([f(e),txt.slice(0,32),e.tagName+'.'+e.className]); } out.sort((a,b)=>a[0]-b[0]); return {n:out.length,pires:out.slice(0,5)}; })()`;
const inter=(a,b,m)=>a&&b&&a.left<b.right-(m||0)&&b.left<a.right-(m||0)&&a.top<b.bottom-(m||0)&&b.top<a.bottom-(m||0);

(async()=>{
 const b=await L.lancer();

 /* 1. thème sombre : note de calcul et plan de ferraillage lisibles */
 if(run(1)) for(const w of [390,820,1180]) for(const vue of ['note','plan']){
  const {p,errs}=await L.neuf(b,{w,theme:'sombre'}); await SC.bureau(p,vue);
  await p.evaluate(()=>{ document.querySelectorAll('#modalBody .dimFoldH,#modalBody .dimTabH').forEach(h=>h.click()); }); await att(p,900);
  const r=await p.evaluate(MESURE_TEXTES('#modalBody .pcNCwrap')); const pire=r.pires[0]||[99,''];
  ok(r.n>10&&pire[0]>=4.5,'1 sombre '+vue+' '+w+' : texte de la feuille avec un contraste d’au moins 4,5 (pire '+pire[0].toFixed(2)+' « '+pire[1]+' ») sur '+r.n+' textes');
  if(w===1180) await shot(p,'1-'+vue+'-sombre-'+w); if(w!==1180) await shot(p,'1-'+vue+'-sombre-'+w);
  ok(errs.length===0,'1 aucune erreur de page : '+errs.join('|')); await p.close(); }

 /* 2. espace graphique : la vue suit le plan (ouverture, changement de taille, retour) tant que l'utilisateur n'a pas bougé la vue */
 if(run(2)) for(const [w,h] of [[1180,900],[820,1000],[390,844]]){
  const {p,errs}=await L.neuf(b,{w,h}); await p.evaluate(()=>showPage('plans')); await att(p,2500);
  const etat=()=>p.evaluate(()=>{ const v=PlanPixiApp.getView(); const c=v.getCamera(), R=v.canvas.getBoundingClientRect(); const cam0={...c}; const auto=v.isAuto?v.isAuto():false; v.fit(); const f=v.getCamera(); if(!auto) v.setCamera(cam0); return {c:cam0,f:f,w:R.width}; });
  const proche=(a,f)=>Math.abs(a.k-f.k)/f.k<0.03&&Math.abs(a.x-f.x)*f.k<20&&Math.abs(a.y-f.y)*f.k<20;
  /* ouverture : la vue est celle de l'ajustement */
  await p.evaluate(()=>{ const v=PlanPixiApp.getView(); v.fit(); }); await att(p,300);
  /* le panneau latéral change la taille de la zone sans geste de l'utilisateur */
  await p.evaluate(()=>{ document.querySelectorAll('.pes-ic[data-pes="vr"],.pes-ic[data-pes="vl"]').forEach(x=>x.click()); }); await att(p,900);
  await p.setViewportSize({width:Math.max(360,w-140),height:h}); await att(p,1200);
  let e=await etat(); ok(proche(e.c,e.f),'2 '+w+' : la vue suit le plan après un changement de taille (k '+e.c.k.toFixed(2)+' / attendu '+e.f.k.toFixed(2)+')');
  /* retour sur la page après changement de taille */
  await p.evaluate(()=>showPage('travaux')); await att(p,600); await p.setViewportSize({width:w,height:h}); await att(p,600); await p.evaluate(()=>showPage('plans')); await att(p,2200);
  await shot(p,'2-espace-retour-'+w);
  e=await etat(); ok(proche(e.c,e.f),'2 '+w+' : la vue est ajustée au retour sur le plan (k '+e.c.k.toFixed(2)+' / attendu '+e.f.k.toFixed(2)+')');
  /* après un zoom de l'utilisateur, plus d'ajustement automatique */
  await p.evaluate(()=>{ const v=PlanPixiApp.getView(); v.zoomBy(2); }); await att(p,300);
  const k1=await p.evaluate(()=>PlanPixiApp.getView().getCamera().k); await p.setViewportSize({width:Math.max(360,w-100),height:h}); await att(p,900);
  const k2=await p.evaluate(()=>PlanPixiApp.getView().getCamera().k); ok(Math.abs(k1-k2)/k1<0.01,'2 '+w+' : le zoom de l’utilisateur est conservé ('+k1.toFixed(2)+' → '+k2.toFixed(2)+')');
  ok(errs.length===0,'2 aucune erreur de page : '+errs.join('|')); await p.close(); }

 /* 3. espace graphique : pastilles, étiquettes de pourcentage et noms de pièces sans chevauchement ; positions enregistrées inchangées */
 if(run(3)) for(const w of [390,820,1180]){
  const {p,errs}=await L.neuf(b,{w}); const avant=await p.evaluate(()=>JSON.stringify(state.tasks.map(t=>[t.id,t.pos])));
  await SC.espace(p); await att(p,1200);
  const r=await p.evaluate(()=>{ const pts=[...document.querySelectorAll('#pesOv .pz-pt')].map(e=>{ const q=e.getBoundingClientRect(); return {x:q.x+q.width/2,y:q.y+q.height/2,r:q.width/2}; });
    const cnt=[...document.querySelectorAll('#pesOv .pz-cnt')].filter(e=>getComputedStyle(e).visibility!=='hidden').map(e=>{ const q=e.getBoundingClientRect(); return {l:q.left,t:q.top,r:q.right,b:q.bottom,txt:e.textContent}; });
    let minD=1e9, nSup=0; for(let i=0;i<pts.length;i++) for(let j=i+1;j<pts.length;j++){ const d=Math.hypot(pts[i].x-pts[j].x,pts[i].y-pts[j].y); if(d<minD) minD=d; if(d<pts[i].r*1.2) nSup++; }
    const hit=(c,q)=>{ const dx=Math.max(c.l-q.x,0,q.x-c.r), dy=Math.max(c.t-q.y,0,q.y-c.b); return dx*dx+dy*dy<(q.r-3)*(q.r-3); };
    const cntSurPastille=cnt.filter(c=>pts.some(q=>hit(c,q))).length;
    const cvr=PlanPixiApp.getView().canvas.getBoundingClientRect(); const labs=[]; const walk=o=>{ if(typeof o.text==='string'&&o.visible!==false&&o.worldVisible!==false){ const bb=o.getBounds(); labs.push({text:o.text,x:bb.x+bb.width/2,y:bb.y+bb.height/2,w:bb.width,h:bb.height}); } (o.children||[]).forEach(walk); }; walk(PlanPixiApp.getView().app.stage); const lbSur=labs.filter(x=>pts.some(q=>{ const cx=cvr.left+x.x, cy=cvr.top+x.y, dx=Math.max(Math.abs(cx-q.x)-x.w/2,0), dy=Math.max(Math.abs(cy-q.y)-x.h/2,0); return dx*dx+dy*dy<(q.r-3)*(q.r-3); })).length;
    const dup=labs.filter(x=>/%/.test(x.text)).length;
    return {n:pts.length,minD,nSup,nCnt:cnt.length,cntSurPastille,lbSur,nLab:labs.length,dup}; });
  ok(r.n>=30,'3 '+w+' : les pastilles sont affichées ('+r.n+')');
  ok(r.minD>=(w<500?30:40),'3 '+w+' : les pastilles ne se superposent pas (écart minimal '+r.minD.toFixed(0)+' px)');
  ok(r.nCnt>=(w<500?0:8)&&r.cntSurPastille===0,'3 '+w+' : aucune étiquette de pourcentage recouverte par une pastille ('+r.cntSurPastille+' sur '+r.nCnt+')');
  ok(r.lbSur===0,'3 '+w+' : aucun nom de pièce affiché sous une pastille ('+r.lbSur+' sur '+r.nLab+')');
  ok(r.dup===0,'3 '+w+' : pas de pourcentage en double dans le nom des pièces ('+r.dup+')');
  const apres=await p.evaluate(()=>JSON.stringify(state.tasks.map(t=>[t.id,t.pos]))); ok(avant===apres,'3 '+w+' : les positions enregistrées des pastilles ne changent pas');
  await shot(p,'3-espace-'+w); ok(errs.length===0,'3 aucune erreur de page : '+errs.join('|')); await p.close(); }

 /* 4. fiche d'ouvrage : en-tête propre, barre d'outils dans le flux */
 if(run(4)) for(const [w,th] of [[390,''],[820,''],[1180,''],[1180,'sombre']]){
  const {p,errs}=await L.neuf(b,{w,theme:th}); await SC.fiche(p);
  const r=await p.evaluate(()=>{ const q=s=>{ const e=document.querySelector(s); return e?e.getBoundingClientRect():null; }; const bar=document.querySelector('#modalBody .fiche-exp-bar'), kind=document.querySelector('#modalBody .tf-kind'), btn=document.getElementById('tfViewBtn'), band=document.querySelector('#modalBody .pjB');
    const mb=document.getElementById('modalBody'); const posBar=bar?getComputedStyle(bar).position:'', posBtn=btn?getComputedStyle(btn).position:'', posH3=btn?getComputedStyle(btn.parentElement).position:'';
    const pk=kind?document.elementFromPoint(kind.getBoundingClientRect().left+8,kind.getBoundingClientRect().top+kind.getBoundingClientRect().height/2):null;
    return {bar:q('#modalBody .fiche-exp-bar'),kind:q('#modalBody .tf-kind'),btn:btn&&btn.getBoundingClientRect(),band:band&&band.getBoundingClientRect(),posBar,posBtn,posH3,kindLibre:!!(pk&&(pk===kind||kind.contains(pk))),kindTxt:kind?kind.textContent:'',kindH:kind?kind.getBoundingClientRect().height:0,sw:document.documentElement.scrollWidth,iw:innerWidth,btnH:btn?btn.getBoundingClientRect().height:0}; });
  const tag='4 '+w+(th?' '+th:'');
  ok(r.posBar!=='sticky'&&r.posBar!=='fixed',tag+' : la barre d’export est dans le flux (position '+r.posBar+')');
  ok(r.posH3!=='fixed'&&r.posH3!=='sticky',tag+' : l’en-tête n’est pas flottant (position '+r.posH3+')');
  ok(!inter(r.btn,r.bar,1)&&!inter(r.btn,r.kind,1)&&!inter(r.btn,r.band,1),tag+' : le bouton « Vue » ne recouvre ni la barre, ni le titre, ni le bandeau');
  ok(r.kindLibre&&r.kindH>=10,tag+' : le mot « FICHE D’OUVRAGE » est entier et non recouvert ('+r.kindTxt+')');
  ok(r.btnH>=44,tag+' : cible du bouton « Vue » d’au moins 44 px ('+r.btnH+')');
  ok(r.sw<=r.iw+1,tag+' : pas de défilement horizontal');
  /* au défilement, la barre ne passe pas par-dessus le contenu */
  const s=await p.evaluate(()=>{ const mb=document.getElementById('modalBody'); const sc=[mb,mb.parentElement,mb.closest('.modal')].find(e=>e&&e.scrollHeight>e.clientHeight+50)||mb; sc.scrollTop=420; const bar=document.querySelector('#modalBody .fiche-exp-bar'), g=document.querySelector('#modalBody .tf-grid'); const rb=bar.getBoundingClientRect(); const top=sc.getBoundingClientRect().top; return {barBas:rb.bottom,top:top,vis:rb.bottom>top+2&&rb.top<top+120}; });
  ok(!s.vis,tag+' : après défilement la barre d’export ne reste pas collée par-dessus le contenu');
  await shot(p,'4-fiche-'+w+(th?'-'+th:'')); ok(errs.length===0,'4 aucune erreur de page : '+errs.join('|')); await p.close(); }

 /* 5. fiche d'ouvrage : noms lisibles et devis lié affiché (devis de finance et devis importé) */
 if(run(5)) for(const [w,th] of [[390,''],[820,''],[1180,''],[1180,'sombre']]){
  const {p,errs}=await L.neuf(b,{w,theme:th});
  await p.evaluate(()=>{ finAll().push({id:'FD2',type:'devis',numero:2,titre:'Menuiseries – importé',societe:'Import (démo)',lot:'Menuiseries intérieures',date:'2026-09-01',montant:5200,lignes:[{id:'M1',libelle:'Cloisons vitrées',qte:1,unite:'u',pu:5200,montant:5200,ouvrageIds:['T-005']}]}); persist(); });
  await SC.fiche(p); const tag='5 '+w+(th?' '+th:'');
  const c=await p.evaluate(`(()=>{ const f=(${CONTRASTE.toString()})(); const o=[]; document.querySelectorAll('#modalBody .pjAT-v, #modalBody .pjAT-n').forEach(e=>{ if((e.textContent||'').trim()) o.push([f(e),e.textContent.trim()]); }); o.sort((a,b)=>a[0]-b[0]); return o; })()`);
  ok(c.length>=6&&c[0][0]>=4.5,tag+' : noms Bâtiment / Niveau / Pièce lisibles (pire '+(c[0]?c[0][0].toFixed(2):'?')+' « '+(c[0]?c[0][1]:'')+' »)');
  const box=await p.evaluate(()=>{ const e=document.querySelector('#modalBody .tf-cout'); return e?e.innerText:''; });
  ok(!/à venir/i.test(box),tag+' : la section Devis n’indique plus « à venir »');
  ok(/Gros œuvre – structure du bâtiment A/.test(box)&&/Gros œuvre/.test(box)&&/qté 36/.test(box)&&/montant 10260/.test(box)&&/(Conforme|À compléter|Hors devis|À vérifier|Non localisé)/.test(box),tag+' : le devis lié (intitulé, lot, quantité, montant, statut) est affiché : '+box.replace(/\s+/g,' ').slice(0,160));
  /* devis importé : lien porté par ouvrageIds seulement */
  await p.evaluate(()=>{ closeModal(); window.__ficheDernier=null; window.ficheOuvrir('T-005',{espace:'EG'}); }); await att(p,2000);
  const box2=await p.evaluate(()=>{ const e=document.querySelector('#modalBody .tf-cout'); return e?e.innerText:''; });
  ok(/Menuiseries – importé/.test(box2)&&/Menuiseries intérieures/.test(box2)&&/qté 1/.test(box2)&&/montant 5200/.test(box2),tag+' : le devis importé (lien par ouvrageIds) est affiché : '+box2.replace(/\s+/g,' ').slice(0,160));
  await shot(p,'5-devis-'+w+(th?'-'+th:'')); ok(errs.length===0,'5 aucune erreur de page : '+errs.join('|')); await p.close(); }

 /* 6. dates en jj/mm/aaaa quelle que soit la langue du navigateur */
 if(run(6)) for(const [loc,w] of [['en-US',1180],['en-US',820],['en-US',390],['fr-FR',1180]]){
  const {p,errs}=await L.neuf(b,{w,locale:loc}); await SC.fiche(p); await att(p,900); const tag='6 '+loc+' '+w;
  const g=await p.evaluate(()=>({d:new Date(2026,8,14).toLocaleDateString(),s:new Date(2026,8,14).toLocaleString().slice(0,10),f:window.dateFr?window.dateFr('2026-09-14'):'',nav:navigator.language}));
  ok(g.d==='14/09/2026'&&g.f==='14/09/2026'&&/^14\/09\/2026/.test(g.s),tag+' : les dates sans langue précisée s’affichent en jj/mm/aaaa ('+g.d+' / '+g.f+' / '+g.s+')');
  const dd=await p.evaluate(()=>[...document.querySelectorAll('#modalBody input[type=date]')].filter(i=>i.offsetParent).map(i=>({id:i.id,v:i.value,img:decodeURIComponent((i.style.backgroundImage||'').replace(/^url\("data:image\/svg\+xml,/,'')),edit:getComputedStyle(i,'::-webkit-datetime-edit').opacity})));
  const regle=await p.evaluate(()=>[...document.styleSheets].some(ss=>{ try{ return [...ss.cssRules].some(r=>/datetime-edit/.test(r.cssText)&&/opacity:\s*0/.test(r.cssText)); }catch(e){ return false; } }));
  const deb=dd.find(x=>x.id==='e-quand'), fin=dd.find(x=>x.id==='e-fin');
  ok(deb&&/>14\/09\/2026</.test(deb.img)&&regle,tag+' : « Début » affiché 14/09/2026, texte natif masqué ('+(deb?deb.img.slice(-60):'aucun')+')');
  ok(fin&&/>09\/10\/2026</.test(fin.img),tag+' : « Fin » affichée 09/10/2026');
  ok(dd.every(x=>!x.v||x.v===x.v.replace(/\//g,'-')&&/^\d{4}-\d{2}-\d{2}$/.test(x.v)),tag+' : les dates enregistrées gardent leur format aaaa-mm-jj');
  if(loc==='en-US'){ await p.evaluate(()=>{ const i=document.getElementById('e-quand'); i&&i.scrollIntoView({block:'center'}); }); await att(p,500); await shot(p,'6-dates-'+loc+'-'+w); }
  ok(errs.length===0,'6 aucune erreur de page : '+errs.join('|')); await p.close(); }

 /* 7. planning : période réelle visible à l'ouverture, noms complets, zoom minimal sur tout le projet */
 if(run(7)) for(const w of [390,820,1180]){
  const {p,errs}=await L.neuf(b,{w}); await SC.planning(p); await att(p,1200); const tag='7 '+w;
  const g=()=>p.evaluate(()=>{ const cw=document.getElementById('pjgtChartwrap'), t=document.getElementById('pjgtTable'); const bars=[...cw.querySelectorAll('.pjgt-bar:not(.grp)[data-id],.pjgt-mil[data-id]')].map(b=>({l:parseFloat(b.style.left)||0,w:parseFloat(b.style.width)||0})); const mn=Math.min(...bars.map(b=>b.l)), mx=Math.max(...bars.map(b=>b.l+b.w));
    const noms=[...document.querySelectorAll('#pjgtTbody .pjgt-trow')].map(r=>{ const c=r.querySelector('.c-nom'); const tx=r.querySelector('.pjgt-nmtxt'); return {t:tx?tx.textContent:'',tip:c?c.title:'',cut:/…/.test(tx?tx.textContent:'')}; });
    return {cwW:cw.clientWidth,sl:cw.scrollLeft,mn,mx,tableW:t.getBoundingClientRect().width,box:document.getElementById('pjGraph').clientWidth,noms,btn:!!document.querySelector('[data-gfit]'),sw:document.documentElement.scrollWidth,iw:innerWidth}; });
  let r=await g();
  ok(r.mn>=r.sl-2&&r.mx<=r.sl+r.cwW+2,tag+' : le diagramme s’ouvre sur la période réelle des tâches (tâches de '+Math.round(r.mn)+' à '+Math.round(r.mx)+' px, fenêtre de '+Math.round(r.sl)+' à '+Math.round(r.sl+r.cwW)+')');
  ok(r.noms.length>10&&r.noms.every(x=>!x.cut&&x.tip&&x.tip.length>=x.t.replace(/^⚠ /,'').length),tag+' : noms complets (aucune coupure forcée, infobulle présente)');
  ok(r.btn,tag+' : bouton « Ajuster au projet » présent');
  ok(r.cwW>=120&&r.tableW<=r.box*0.62,tag+' : le diagramme reste visible à côté de la liste ('+Math.round(r.cwW)+' px de diagramme, liste '+Math.round(r.tableW)+' px)');
  ok(r.sw<=r.iw+1,tag+' : pas de défilement horizontal de la page');
  /* zoom minimal : tout le projet visible d'un coup */
  await p.evaluate(()=>{ for(let i=0;i<40;i++) window.pjGanttZoom(-1); }); await att(p,500); r=await g();
  ok(r.mx-r.mn<=r.cwW,tag+' : au zoom minimal le projet entier tient dans la fenêtre (largeur du projet '+Math.round(r.mx-r.mn)+' px / fenêtre '+Math.round(r.cwW)+' px)');
  await p.evaluate(()=>{ for(let i=0;i<30;i++) window.pjGanttZoom(1); }); await att(p,400);
  await p.evaluate(()=>{ const bt=document.querySelector('[data-gfit]'); if(bt) bt.click(); }); await att(p,700); r=await g();
  ok(r.mn>=r.sl-2&&r.mx<=r.sl+r.cwW+2,tag+' : « Ajuster au projet » ramène la période du projet dans la fenêtre');
  await shot(p,'7-planning-'+w); ok(errs.length===0,'7 aucune erreur de page : '+errs.join('|')); await p.close(); }

 /* 8. tableau de bord : le nombre d'ouvrages est celui de la liste des ouvrages du projet */
 if(run(8)) for(const w of [390,820,1180]){
  const {p,errs}=await L.neuf(b,{w});
  await p.evaluate(()=>{ const t=state.tasks[0]; for(let i=0;i<3;i++){ const s=taskBase('T-9'+i,'Sous-ouvrage '+i,t.niveau,{etat:'afaire'}); s.parentTaskId=t.id; state.tasks.push(s); } persist(); });
  await p.evaluate(()=>{ showPage('chantiers'); }); await att(p,2200);
  const r=await p.evaluate(()=>{ const liste=state.tasks.filter(t=>!t.deleted).length; const chip=[...document.querySelectorAll('#chxWrap .chxChip')].map(e=>e.textContent).find(x=>/Ouvrages/.test(x))||''; const tot=(document.querySelector('#chxWrap .chxTotal')||{}).innerText||''; return {liste,chip,tot}; });
  ok(r.chip.replace(/\D/g,'')===String(r.liste),'8 '+w+' : la carte du chantier indique le même nombre d’ouvrages que la liste ('+r.chip+' / liste '+r.liste+')');
  ok(new RegExp(r.liste+'\\s+Ouvrages').test(r.tot.replace(/\s+/g,' ')),'8 '+w+' : le total indique '+r.liste+' ouvrages ('+r.tot.replace(/\s+/g,' ').slice(0,80)+')');
  await shot(p,'8-dashboard-'+w); ok(errs.length===0,'8 aucune erreur de page : '+errs.join('|')); await p.close(); }

 await b.close();
 console.log(bad?('ÉCHECS : '+bad+' / '+n):('OK : '+n+' vérifications')); process.exit(bad?1:0);
})();
