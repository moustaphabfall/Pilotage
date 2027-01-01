/* Test navigateur — remarque 7 (Poutre continue) : (A) plan A4 chantier (1 feuille) + ancien export conservé ; (B) bouton rouge « non vérifié » et fenêtre des contrôles.
   - le PDF A4 chantier fait 1 page, paysage A4 ; profil + 2 coupes au plus ; aucun texte de note de calcul ; polices ≥ 7 pt ; pas de chevauchement de textes ;
   - l'ancien export (a3, plusieurs feuilles) reste disponible ;
   - bouton rouge présent quand un contrôle échoue, vert quand tout passe ; liste vert / rouge ; chaque action change le paramètre attendu, relance le calcul, est annulable ;
   - largeurs 360, 390, 600, 820, 1024, 1180 et 844×390 sans débordement.
   Lancer : node tests/remarque-7.e2e.js   (playwright + chromium ; SHOTS=dossier pour les captures ; W=largeur pour une seule vue) */
const {chromium}=require('playwright'); const {spawn}=require('child_process'); const path=require('path'), fs=require('fs');
let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const PORT=9700+Math.floor(Math.random()*200);
const C=(type,forme,vg,o)=>Object.assign({type,forme:forme||'repartie',repere:'global',nu_gauche_m:0,valeur_gauche:vg},o||{});
const CASES={
 trois:{spans:[4,5,4.5],ch:[C('G','repartie',8),C('Q','repartie',6)],a:30},
 un:{spans:[6],ch:[C('G','repartie',10),C('Q','repartie',5)],a:30},
 long:{spans:[7,7,7],ch:[C('G','repartie',10),C('Q','repartie',8)],a:30},
 /* flèche en défaut (poutre élancée et chargée) */
 fleche:{spans:[6],ch:[C('G','repartie',8),C('Q','repartie',5)],a:30,h:40,b:20}
};
const SHOTS=process.env.SHOTS||'';
(async()=>{
 const srv=spawn('python3',['-m','http.server',String(PORT),'--bind','127.0.0.1'],{cwd:path.join(__dirname,'..'),stdio:'ignore'});
 await new Promise(r=>setTimeout(r,1200));
 const URL_='http://127.0.0.1:'+PORT+'/index.html';
 const b=await chromium.launch();
 try{
 const VIEWS=[[1180,820],[360,780],[390,844],[600,900],[820,1000],[1024,800],[844,390]].filter(x=>!process.env.W||String(x[0])===process.env.W);
 for(const [w,h] of VIEWS){
  const ctx=await b.newContext({viewport:{width:w,height:h},serviceWorkers:'block'}), p=await ctx.newPage(), errs=[]; p.on('pageerror',e=>{ if(!/lotNames|reading 'disconnect'/.test(e.message)) errs.push(e.message); });
  await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ localStorage.setItem('pilotage_user',JSON.stringify({id:'u-test',nom:'Testeur'})); }catch(_){ } });
  await p.route(/supabase|jsdelivr|googleapis/,r=>r.abort());
  await p.goto(URL_); await p.waitForTimeout(1600);
  const L='['+w+'x'+h+'] ';
  await p.evaluate(()=>{
   state.typesMission=[{id:'TM1',nom:'Élaboration des plans d’exécution – structures en béton armé'}]; state.missions=[{id:'M1',client:'Client Un',typeMissionId:'TM1',projet:'',ouvrages:[]}];
   const ts=L_typesStructure().find(x=>x.nom==='Poutres & éléments horizontaux');
   state.tasks=[{id:'B1',quoi:'Poutre B1',niveau:'RDC',etat:'afaire',pct:0,typeStructureId:ts.id,missionId:'M1'}];
   try{ persist(); }catch(_){ } try{ renderAll(); }catch(_){ }
   window.pjOpenLib(); try{ window.beMissionOpen(state.missions[0]); const mid=window.pjDimLock&&window.pjDimLock(); if(mid){ state.tasks.forEach(t=>{ t.metierId=mid.id; }); persist(); renderAll(); } }catch(_){ }
  });
  await p.waitForTimeout(600);
  const open=async(S)=>{
   const err=await p.evaluate(S=>{ try{ closeModal(); }catch(_){ } const o=document.getElementById('pcCtrlOv'); if(o) o.remove();
    const t=state.tasks[0]; delete t.dimPC; delete window._pcCtrlUndo; const d=window.DIM_DATA.dimPC(t);
    d.travees=S.spans.map(s=>({portee_m:s})); d.appuis=S.spans.concat([0]).map(()=>({raideur_kN_m:null,blocage_rotation:false,a_cm:S.a}));
    if(S.h) d.h_cm=S.h; if(S.b) d.b_cm=S.b; d.poidsPropre=false; d.charges=S.ch;
    try{ d.resultats=window.pcComputeTest(d); }catch(e){ return 'ERR '+e.message; }
    d.statut='calcule'; d._maxStep=6; window._dimView=window._dimView||{}; window._dimView[t.id]={view:'wizard',step:6}; persist(); return ''; },S);
   if(err) return err;
   const lg=p.locator('#pjDb tr[data-id="B1"] td[data-ted="tache"] .pjd-nm'); const ev=t=>lg.evaluate((e,t)=>{ e.scrollIntoView({block:'center'}); e.dispatchEvent(new MouseEvent(t,{bubbles:true,cancelable:true,view:window,detail:t==='dblclick'?2:1})); },t);
   await ev('click'); await p.waitForTimeout(500); await ev('dblclick'); await p.waitForTimeout(1200);
   await p.evaluate(()=>{ const t=state.tasks[0], x=t.dimPC; let box=document.getElementById('pcResTest'); if(box) box.remove(); box=document.createElement('div'); box.id='pcResTest'; document.querySelector('#modalBody').appendChild(box); box.innerHTML=window.pcResultatsTest(x.resultats,x,t); box.scrollIntoView({block:'start'}); }); await p.waitForTimeout(300); return '';
  };
  const noSx=async(m)=>ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),L+m+' : pas de défilement horizontal');
  const verdict=()=>p.evaluate(()=>{ const t=state.tasks[0]; const l=window.pcCtrlTest.list(t.dimPC,t.dimPC.resultats); return {l,v:window.pcCtrlTest.verdict(l)}; });
  const btnInfo=()=>p.evaluate(()=>{ const b=document.querySelector('#pcResTest [data-pc-ctrl="open"]'); if(!b) return null; const r=b.getBoundingClientRect(), cs=getComputedStyle(b); const bar=b.closest('[data-pc-ctrl-bar]').getBoundingClientRect(); return {cls:b.className,bg:cs.backgroundColor,h:r.height,wd:r.width,txt:b.textContent,barH:bar.height,right:r.right,vw:innerWidth}; });
  const isRed=bg=>{ const m=/rgb\((\d+), (\d+), (\d+)/.exec(bg); return !!m&&+m[1]>150&&+m[2]<90&&+m[3]<90; }, isGreen=bg=>{ const m=/rgb\((\d+), (\d+), (\d+)/.exec(bg); return !!m&&+m[2]>+m[1]&&+m[2]>+m[3]; };
  /* ---------- cas 1 : trois travées ---------- */
  let r=await open(CASES.trois); ok(!r,L+'ouverture cas trois : '+r); if(r){ await ctx.close(); continue; }
  const lg0=await verdict();
  const bi=await btnInfo(); ok(!!bi,L+'bouton de contrôle présent');
  if(bi){ ok(bi.h>=44&&bi.wd>=44,L+'cible tactile ≥ 44 px ('+Math.round(bi.h)+'×'+Math.round(bi.wd)+')'); ok(bi.right<=bi.vw+1,L+'bouton dans l\'écran'); ok(bi.barH>=44,L+'place réservée (≥ 44 px)');
   ok(lg0.v.ko>0?(isRed(bi.bg)&&/pcCtrlKo/.test(bi.cls)):(lg0.v.nf>0?(!isRed(bi.bg)&&!isGreen(bi.bg)&&/pcCtrlNf/.test(bi.cls)):(isGreen(bi.bg)&&/pcCtrlOk/.test(bi.cls))),L+'couleur du bouton selon le verdict ('+bi.bg+', '+lg0.v.bad+' contrôle(s))'); }
  await noSx('page avec bouton');
  if(w===1180&&!process.env.NOPLAN){
   /* ---------- A : plan A4 chantier ---------- */
   const A=await p.evaluate(async()=>{ const t=state.tasks[0], dp=t.dimPC, res=dp.resultats; const sc=window.pcPlanA4Scene(t,dp,res);
    const r1=await window.pcPlanExportPdf(t.id), r2=await window.pcPlanExportPdf(t.id,'a3'), r3=await window.pcPlanExportPdf(t.id,'chantier');
    const rd=async bl=>{ const buf=new Uint8Array(await bl.arrayBuffer()); let s=''; for(let i=0;i<buf.length;i+=8192) s+=String.fromCharCode.apply(null,buf.subarray(i,i+8192)); return s; };
    const s1=await rd(r1.blob), s2=await rd(r2.blob), s3=await rd(r3.blob), cnt=s=>(s.match(/\/Type\s*\/Page[^s]/g)||[]).length, mb=s=>(/\/MediaBox\s*\[([^\]]*)\]/.exec(s)||[])[1];
    return {sc:{texts:sc.texts,N:sc.N,Nv:sc.Nv,secs:sc.secs,cartRows:sc.cartRows,cartMore:sc.cartMore,yEnd:sc.yEnd,by:sc.by,cartW:sc.cartW,nE:sc.nE,nA:sc.nA,nB:sc.nB,hb:sc.hb},p1:cnt(s1),mb1:mb(s1),fn1:r1.fn,p2:cnt(s2),fn2:r2.fn,p3:cnt(s3),txt1:s1,mb2:mb(s2)};
   });
   ok(A.p1===1,'PDF par défaut = 1 page (obtenu '+A.p1+')'); ok(/^0 0 841\.8\d* 595\.2\d*$/.test(A.mb1||''),'PDF par défaut = A4 paysage (MediaBox '+A.mb1+')'); ok(/Plan-chantier/.test(A.fn1||''),'nom de fichier « Plan-chantier » ('+A.fn1+')'); ok(A.p3===1,'option « chantier » = 1 page');
   ok(A.p2>=2,'ancien export (a3) conservé : plusieurs feuilles ('+A.p2+')'); ok(/Plan-ferraillage_.*A3-paysage/.test(A.fn2||''),'ancien export : nom de fichier historique ('+A.fn2+')'); ok(/^0 0 1190/.test(A.mb2||''),'ancien export a3 : MediaBox A3 ('+A.mb2+')');
   ok(A.sc.secs.length>=1&&A.sc.secs.length<=2,'au plus 2 coupes ('+A.sc.secs.length+')');
   const T=A.sc.texts; ok(T.length>20,'textes présents ('+T.length+')');
   ok(T.every(t=>t.pt>=7),'police ≥ 7 pt (min '+Math.min(...T.map(t=>t.pt)).toFixed(2)+')');
   const bad1=['Notes generales','Points a confirmer','Notes générales','Points à confirmer','Hypoth','Non dessin','Avertissement.'].filter(s=>A.txt1.includes(s)||T.some(t=>t.s.includes(s)));
   ok(!bad1.length,'aucun texte de note de calcul ('+bad1.join(', ')+')');
   ok(T.filter(t=>/vérifier par un ingénieur/.test(t.s)).length===1,'une seule ligne d\'avertissement');
   ok(T.some(t=>/Cadres HA/.test(t.s))&&T.some(t=>/Mandrins/.test(t.s)),'cadres et mandrins dans le cartouche');
   ok(T.some(t=>/Échelle|Elevation|Élévation/.test(t.s)&&/1\//.test(t.s)),'échelle indiquée');
   ok(T.some(t=>/Nomenclature/.test(t.s)),'nomenclature dans le cartouche');
   ok(A.sc.yEnd<=A.sc.by-8,'élévation contenue dans sa bande (fin '+Math.round(A.sc.yEnd)+' / limite '+(A.sc.by-8)+')');
   /* chevauchement de textes (boîtes estimées, hors texte pivoté) */
   const bx=T.filter(t=>!t.rot).map(t=>{ const hh=t.pt/2.835/0.2647; const x0=t.a==='middle'?t.x-t.w/2:(t.a==='end'?t.x-t.w:t.x); return {s:t.s,x0,x1:x0+t.w,y0:t.y-hh*0.8,y1:t.y+hh*0.2}; });
   const ov=[]; for(let i=0;i<bx.length;i++) for(let j=i+1;j<bx.length;j++){ const a=bx[i],c=bx[j]; if(a.x0<c.x1-1&&c.x0<a.x1-1&&a.y0<c.y1-1&&c.y0<a.y1-1) ov.push(a.s+' / '+c.s); }
   ok(!ov.length,'aucun chevauchement de textes ('+ov.slice(0,4).join(' ; ')+')');
   fs.writeFileSync('/tmp/r7-last-scene.json',JSON.stringify(A.sc));
   /* captures : rendu du PDF A4 en image */
   if(SHOTS){ const b64=await p.evaluate(async()=>{ const t=state.tasks[0]; const r=await window.pcPlanExportPdf(t.id); const buf=new Uint8Array(await r.blob.arrayBuffer()); let s=''; for(let i=0;i<buf.length;i+=8192) s+=String.fromCharCode.apply(null,buf.subarray(i,i+8192)); return btoa(s); }); fs.mkdirSync(SHOTS,{recursive:true}); fs.writeFileSync(path.join(SHOTS,'remarque7-plan.pdf'),Buffer.from(b64,'base64')); }
   /* autres cas : 1 travée, longue poutre */
   for(const k of ['un','long']){ r=await open(CASES[k]); ok(!r,'ouverture '+k); const S2=await p.evaluate(()=>{ const t=state.tasks[0], dp=t.dimPC; const sc=window.pcPlanA4Scene(t,dp,dp.resultats); const T=sc.texts; return {min:Math.min(...T.map(x=>x.pt)),secs:sc.secs.length,yEnd:sc.yEnd,by:sc.by,N:sc.N,rows:sc.cartRows,more:sc.cartMore}; });
    ok(S2.min>=7,k+' : police ≥ 7 pt'); ok(S2.secs<=2,k+' : ≤ 2 coupes'); ok(S2.yEnd<=S2.by-8,k+' : élévation dans sa bande ('+Math.round(S2.yEnd)+'/'+(S2.by-8)+')'); }
   r=await open(CASES.trois);
  }
  /* ---------- B : contrôles ---------- */
  if(!process.env.NOCTRL){
  /* cas qui échoue : on force une flèche en défaut */
  let kf=await open(CASES.fleche); ok(!kf,L+'ouverture cas flèche : '+kf);
  const lg1=await verdict(); const ko1=lg1.l.filter(x=>x.etat==='ko');
  ok(lg1.l.some(x=>x.cat==='fleche'),L+'liste : contrôle de flèche présent'); ok(lg1.l.some(x=>x.cat==='enrobage'),L+'liste : contrôle d\'enrobage présent'); ok(lg1.l.some(x=>x.cat==='acier'),L+'liste : contrôle d\'acier présent');
  ok(lg1.l.every(x=>x.lib&&x.val!=null&&x.lim!=null),L+'chaque contrôle a un libellé, une valeur et une limite');
  const b1=await btnInfo(); ok(b1&&(lg1.v.ko>0)===isRed(b1.bg),L+'bouton rouge ssi un contrôle est rouge (ko='+lg1.v.bad+', '+(b1&&b1.bg)+')');
  /* ouverture de la fenêtre */
  await p.locator('#pcResTest [data-pc-ctrl="open"]').click(); await p.waitForTimeout(300);
  const wi=await p.evaluate(()=>{ const bx=document.querySelector('#pcCtrlOv .pcCtrlBox'); if(!bx) return null; const r=bx.getBoundingClientRect(); const bt=[...bx.querySelectorAll('button')].map(x=>{ const q=x.getBoundingClientRect(); return {t:x.textContent.trim(),h:q.height,w:q.width}; });
   return {r:{l:r.left,r:r.right,t:r.top,b:r.bottom},bt,det:[...bx.querySelectorAll('details')].map(d=>d.open),rows:bx.querySelectorAll('.pcCtrlRow').length,red:bx.querySelectorAll('.pcCtrlRow.ko').length,green:bx.querySelectorAll('.pcCtrlRow.ok').length,sw:bx.scrollWidth,cw:bx.clientWidth,eye:/👁|🖼/.test(bx.textContent)}; });
  ok(!!wi,L+'fenêtre des contrôles ouverte'); if(process.env.DBG) console.log(JSON.stringify(wi)); if(wi){
   ok(wi.det.length===(lg1.v.nf>0?3:2)&&wi.det.every(o=>!o),L+'listes repliées par défaut (rouge, non vérifié s\'il y en a, vert)'); ok(wi.rows===lg1.l.length,L+'une ligne par contrôle ('+wi.rows+'/'+lg1.l.length+')'); ok(wi.red===lg1.l.filter(x=>x.etat==='ko').length&&wi.green===lg1.v.ok,L+'listes rouge / vert cohérentes');
   ok(wi.bt.every(q=>q.h>=44&&q.w>=44),L+'boutons de la fenêtre ≥ 44 px'); for(const t of ['+ aciers','Recalculer','+ enrobage','↓ Ø barres','Annuler la dernière action','Fermer','Tout déplier','Tout replier']) ok(wi.bt.some(q=>q.t===t),L+'bouton « '+t+' »');
   ok(wi.r.l>=-1&&wi.r.r<=w+1&&wi.sw<=wi.cw+1,L+'fenêtre sans débordement'); ok(!wi.eye,L+'pas d\'icône œil'); }
  await p.evaluate(()=>document.querySelector('#pcCtrlOv [data-pc-ctrl="all1"]').click()); await p.waitForTimeout(100);
  ok(await p.evaluate(()=>[...document.querySelectorAll('#pcCtrlOv details')].every(d=>d.open)),L+'Tout déplier'); await noSx('fenêtre ouverte');
  /* couleurs calculées (trois thèmes) : rouge = à corriger, vert = vérifié, symboles ✕ / ✓ */
  const rgb=c=>{ const m=/rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?/.exec(c); return m?[+m[1],+m[2],+m[3],m[4]==null?1:+m[4]]:[0,0,0,0]; }, isR=c=>c[0]>150&&c[1]<160&&c[2]<160&&c[0]>c[1]+60, isG=c=>c[1]>c[0]+20&&c[1]>c[2]+10;
  for(const th of ['','sombre','blanc']){
   if(th){ await p.evaluate(t=>{ setTheme(t); },th); await p.waitForTimeout(300); await open(CASES.fleche); await p.locator('#pcResTest [data-pc-ctrl="open"]').click(); await p.waitForTimeout(200); await p.evaluate(()=>document.querySelector('#pcCtrlOv [data-pc-ctrl="all1"]').click()); await p.waitForTimeout(100); }
   const cc=await p.evaluate(()=>{ const q=(s,f)=>{ const e=document.querySelector('#pcCtrlOv '+s); return e?getComputedStyle(e)[f]:null; }; return {gk:q('.pcCtrlGrp.ko summary','color'),gv:q('.pcCtrlGrp.ok summary','color'),rk:q('.pcCtrlRow.ko','backgroundColor'),rv:q('.pcCtrlRow.ok','backgroundColor'),dk:q('.pcCtrlRow.ko .pcCtrlDot','backgroundColor'),dv:q('.pcCtrlRow.ok .pcCtrlDot','backgroundColor'),vk:q('.pcCtrlRow.ko .pcCtrlVal','color'),ck:q('.pcCtrlCKo','color'),cv:q('.pcCtrlCOk','color'),sk:(document.querySelector('#pcCtrlOv .pcCtrlRow.ko .pcCtrlDot')||{}).textContent,sv:(document.querySelector('#pcCtrlOv .pcCtrlRow.ok .pcCtrlDot')||{}).textContent}; });
   if(SHOTS&&th&&w===390){ fs.mkdirSync(SHOTS,{recursive:true}); await p.screenshot({path:path.join(SHOTS,'remarque7-390-'+th+'.png')}); await p.evaluate(()=>{ const bx=document.querySelector('.pcCtrlBox'); if(bx){ bx.scrollTop=bx.scrollHeight; const c=bx.querySelector('.pcCtrlClose'); if(c) c.scrollIntoView({block:'end'}); } }); await p.waitForTimeout(250); await p.screenshot({path:path.join(SHOTS,'remarque7-390-'+th+'-fermer.png')}); }
   const T='['+(th||'défaut')+'] '+L;
   ok(isR(rgb(cc.gk)),T+'titre « À corriger » rouge ('+cc.gk+')'); ok(isG(rgb(cc.gv)),T+'titre « Vérifié » vert ('+cc.gv+')');
   { const cnt=await p.evaluate(()=>{ const q=s=>document.querySelector(s), n=s=>document.querySelectorAll(s).length, v=(q('.pcCtrlVerdict')||{}).textContent||'', bt=(q('[data-pc-ctrl="open"]')||{}).textContent||''; const num=(re,x)=>{ const m=re.exec(x); return m?+m[1]:0; }; return {vKo:num(/(\d+)\s*rouge/,v),vNf:num(/(\d+)\s*non vérifié/,v),vOk:num(/(\d+)\s*vert/,v),lKo:n('li.pcCtrlRow.ko'),lNf:n('li.pcCtrlRow.nf'),lOk:n('li.pcCtrlRow.ok'),bKo:num(/à corriger · (\d+)/,bt),bNf:num(/(\d+)\s*non vérifié|non vérifié · (\d+)/,bt)}; });
    ok(cnt.vKo===cnt.lKo&&cnt.vNf===cnt.lNf&&cnt.vOk===cnt.lOk,T+'comptes identiques : en-tête '+cnt.vKo+'/'+cnt.vNf+'/'+cnt.vOk+' = listes '+cnt.lKo+'/'+cnt.lNf+'/'+cnt.lOk); ok(cnt.bKo===cnt.lKo||cnt.lKo===0,T+'pastille : nombre rouge = liste rouge ('+cnt.bKo+' / '+cnt.lKo+')'); }
   ok(rgb(cc.rk)[0]>rgb(cc.rk)[1]&&rgb(cc.rk)[3]>0,T+'fond du contrôle rouge teinté ('+cc.rk+')'); ok(rgb(cc.rv)[1]>rgb(cc.rv)[0]&&rgb(cc.rv)[3]>0,T+'fond du contrôle vert teinté ('+cc.rv+')');
   ok(isR(rgb(cc.dk))&&isG(rgb(cc.dv)),T+'pastilles pleines rouge / verte'); ok(isR(rgb(cc.vk)),T+'valeur à corriger en rouge ('+cc.vk+')'); ok(isR(rgb(cc.ck))&&isG(rgb(cc.cv)),T+'compteurs rouge / vert ('+cc.ck+' / '+cc.cv+')');
   ok(cc.sk==='✕'&&cc.sv==='✓',T+'symboles ✕ / ✓');
  }
  await p.evaluate(()=>{ setTheme(''); try{ closeModal(); }catch(_){ } const o=document.getElementById('pcCtrlOv'); if(o) o.remove(); }); await open(CASES.fleche);
  await p.locator('#pcResTest [data-pc-ctrl="open"]').click(); await p.waitForTimeout(200); await p.evaluate(()=>document.querySelector('#pcCtrlOv [data-pc-ctrl="all1"]').click());
  if(SHOTS&&(w===390||w===1180)){ fs.mkdirSync(SHOTS,{recursive:true}); await p.screenshot({path:path.join(SHOTS,'remarque7-'+w+'.png')}); }
  await p.evaluate(()=>document.querySelector('#pcCtrlOv [data-pc-ctrl="all0"]').click());
  /* actions : paramètre attendu, recalcul, annulation */
  const st=()=>p.evaluate(()=>{ const t=state.tasks[0], d=t.dimPC; return {enr:d.enrobage_cm,phi:d.phiBarre_mm,as:d.AsComp_cm2,res:d.resultats&&d.resultats._id||0,sig:JSON.stringify(d.resultats&&d.resultats.ferraillage&&d.resultats.ferraillage.verifs.map(v=>v.etat+v.calcul)).length,stat:d.statut,undo:(window._pcCtrlUndo&&window._pcCtrlUndo[t.id]||[]).length,fl:(d.resultats.ferraillage.flechesC||[]).map(f=>f.f_mm)}; });
  const click=async a=>{ await p.locator('#pcCtrlOv [data-pc-ctrl="'+a+'"]').click(); await p.waitForTimeout(250); };
  const s0=await st();
  await click('enrobage'); let s1=await st(); ok(Math.abs((+s1.enr)-((+s0.enr||3)+0.5))<1e-9,L+'« + enrobage » : +5 mm ('+s0.enr+' → '+s1.enr+')'); ok(s1.undo===1,L+'action empilée pour l\'annulation');
  await click('phi'); let s2=await st(); ok(s2.phi===14,L+'« ↓ Ø barres » : 16 → 14 mm ('+s2.phi+')');
  await click('aciers'); let s3=await st(); ok(+s3.as>0&&Math.abs(+s3.as-Math.round(Math.PI/4*14*14)/100)<0.02,L+'« + aciers » : A\'s = une barre HA14 ('+s3.as+' cm²)'); ok(s3.fl.join()!==s0.fl.join(),L+'« + aciers » : la flèche a été recalculée ('+s0.fl+' → '+s3.fl+')');
  await click('recalc'); let s4=await st(); ok(s4.enr===s1.enr&&s4.phi===s2.phi&&s4.as===s3.as,L+'« Recalculer » ne change aucun paramètre'); ok(s4.stat==='calcule','statut calculé');
  ok(/Nouveau verdict/.test(await p.evaluate(()=>document.querySelector('#pcCtrlOv .pcCtrlMsg').textContent)),L+'nouveau verdict affiché après action');
  await click('undo'); await click('undo'); await click('undo'); await click('undo'); let s5=await st(); ok(s5.as===s0.as&&s5.phi===s0.phi&&s5.enr===s0.enr,L+'annulation : paramètres d\'origine rétablis ('+s5.enr+', '+s5.phi+', '+s5.as+')');
  ok((await st()).undo===0&&await p.evaluate(()=>document.querySelector('#pcCtrlOv [data-pc-ctrl="undo"]').disabled),L+'annulation : bouton inactif quand il n\'y a plus rien à annuler');
  /* plafond : Ø barres au minimum */
  await p.evaluate(()=>{ state.tasks[0].dimPC.phiBarre_mm=10; }); await click('phi'); ok((await st()).phi===10,L+'Ø barres : jamais sous 10 mm');
  await p.evaluate(()=>{ delete state.tasks[0].dimPC.phiBarre_mm; });
  await click('close'); ok(!(await p.evaluate(()=>!!document.getElementById('pcCtrlOv'))),L+'« Fermer » ferme la fenêtre'); await noSx('fenêtre fermée');
  /* tout vérifié → vert : la liste ne doit plus compter aucun contrôle rouge */
  await p.evaluate(()=>{ const t=state.tasks[0], dp=t.dimPC, res=dp.resultats; res.ferraillage.verifs.forEach(v=>{ if(v.etat==='ko'||v.etat==='nf') v.etat='ok'; }); if(res.plan){ res.plan.nonCalcules=[]; res.plan.avertissements=[]; } dp.enrobage_cm=Math.max(+dp.enrobage_cm||3,4); document.getElementById('pcResTest').innerHTML=window.pcResultatsTest(res,dp,t); });
  const lg2=await verdict(), b2=await btnInfo(); ok(b2&&(lg2.v.bad===0?isGreen(b2.bg):(lg2.v.ko>0?isRed(b2.bg):!isRed(b2.bg))),L+'bouton vert quand tout est vérifié (bad='+lg2.v.bad+', '+(b2&&b2.bg)+')'); if(b2&&b1) ok(Math.abs(b2.barH-b1.barH)<1,L+'aucun décalage de mise en page rouge → vert ('+Math.round(b1.barH)+' → '+Math.round(b2.barH)+')');
  }
  ok(!errs.length,L+'aucune erreur JS : '+errs.slice(0,2).join(' | '));
  await ctx.close();
 }
 }finally{ await b.close(); srv.kill(); }
 console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
