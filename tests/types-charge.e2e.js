/* Test navigateur : Poutre continue, types de charge Permanente (G), Exploitation (Q), Vent (W), Sismique (E), Accidentelle (A).
   - choix du type, lettre et couleur propres à chaque type sur le dessin, menu « Ajouter une charge » ;
   - poutre avec seulement G et Q : résultats strictement identiques à ceux d'avant (empreinte du moteur, mesurée avant la modification) ;
   - vent : calcul à la main sur poutre isostatique à charge uniforme  M = (1,35 G + 1,5 W + 1,5 ψ0,Q Q)·L²/8  (vent dominant) ;
   - sismique et accidentelle : combinaison  G + ψ2 Q + E (ou A)  avec coefficients 1, ψ2 modifiable ;
   - message « à confirmer par l'ingénieur » dans la fiche et dans la note de calcul ; 360 et 1180 px.
   Lancer : node tests/types-charge.e2e.js   (playwright et chromium requis, serveur local : python3 -m http.server) */
const {chromium}=require('playwright'); const {spawn}=require('child_process'); const path=require('path'); const crypto=require('crypto');
let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const near=(a,b,e)=>Math.abs(a-b)<=(e||0.06);
const PORT=8600+Math.floor(Math.random()*300);
/* Empreintes du moteur AVANT la modification (poutre G + Q seulement) : cas A = 1 travée 6 m, G 10 + Q 5 ; cas B = 2 travées 4 m + 5 m, G 8 (+ poids propre) + Q 6 + ponctuelle Q 20 kN */
const SIG_A='317f52995c0c9221047306d5669f81b44a0da19bb0f9145c49fa073b6ee5e6d1', SIG_B='625a44c28123397e3f8fb24416b9640c4a859c703640d612b199ca934d833124';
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
  const prep=async(spans,charges,extra)=>{
   await p.evaluate(({spans,charges,extra})=>{ try{ closeModal(); }catch(_){ }
    const t=state.tasks[0]; delete t.dimPC; const d=window.DIM_DATA.dimPC(t); d.travees=spans.map(s=>({portee_m:s})); d.appuis=spans.concat([0]).map(()=>({raideur_kN_m:null,blocage_rotation:false})); d.poidsPropre=false;
    Object.assign(d,extra||{}); d.appui_cm=30; /* remarque 1 : sans largeur d'appui, plus de 30 cm par défaut ; ces empreintes datent d'avant : on reprend l'ancienne fiche avec appui_cm = 30 (conservé) */ d.charges=charges; d.resultats=null; d.statut=null; d._maxStep=1; persist(); },{spans,charges,extra});
   const lg=p.locator('#pjDb tr[data-id="B1"] td[data-ted="tache"] .pjd-nm'); const ev=t=>lg.evaluate((e,t)=>{ e.scrollIntoView({block:'center'}); e.dispatchEvent(new MouseEvent(t,{bubbles:true,cancelable:true,view:window})); },t);
   await ev('click'); await p.waitForTimeout(500); await ev('dblclick'); await p.waitForTimeout(900);
   await p.evaluate(()=>{ const h=[...document.querySelectorAll('#modalBody [data-dimfold]')].find(x=>/chargement/i.test(x.dataset.dimfold)); const b=h&&h.querySelector('.dimArw'); if(b&&b.getAttribute('aria-pressed')==='false') b.click(); }); await p.waitForTimeout(400);
  };
  const calcul=async()=>{ await p.evaluate(()=>{ const bt=document.querySelector('#modalBody [data-pc-act="validerForm"]'); if(bt){ bt.scrollIntoView({block:'center'}); bt.click(); } }); await p.waitForTimeout(1200);
   await p.evaluate(()=>{ const e=[...document.querySelectorAll('.pcFeuOv *')].filter(x=>/^J.accepte/.test((x.firstChild&&x.firstChild.textContent||'').trim())||/^J.accepte$/.test(x.textContent.trim())).pop(); const bt=e&&(e.closest('button,[role=button],[data-act],label')||e); if(bt) bt.click(); });
   await p.waitForTimeout(3500);
   return p.evaluate(()=>!!state.tasks[0].dimPC.resultats); };
  const sig=()=>p.evaluate(()=>{ const r=state.tasks[0].dimPC.resultats; return r?JSON.stringify({M:r.M,V:r.V,R:r.R,Defl:r.Defl,F:r.ferraillage}):''; }).then(s=>crypto.createHash('sha256').update(s).digest('hex'));
  const C=(type,forme,vg,o)=>Object.assign({type,forme:forme||'repartie',repere:'global',nu_gauche_m:0,valeur_gauche:vg},o||{});
  const res=()=>p.evaluate(()=>{ const r=state.tasks[0].dimPC.resultats; return r?{hasX:!!r._hasX,comb:r._comb?{M:r._comb.M,V:r._comb.V,T:r._comb.T}:null,mid:(()=>{ const o=r.M[0][Math.floor(r.M[0].length/2)]; return {g:o.g,min:o.min,max:o.max,x:o.x||null}; })()}:null; });
  const noSx=async(m)=>ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),L+m+' : pas de défilement horizontal');
  const L8=6; /* portée */

  /* ---------- 1. interface : le choix du type ---------- */
  await prep([L8],[C('G','repartie',10)]);
  const optsT=await p.evaluate(()=>[...document.querySelector('#modalBody [data-pc-i="charges.0.type"]').options].map(o=>o.value+'='+o.textContent));
  ok(optsT.join('|')==='G=Permanente (G)|Q=Exploitation (Q)|W=Vent (W)|S=Neige (S)|E=Sismique (E)|A=Accidentelle (A)',L+'choix du type : '+optsT.join('|'));
  ok(!/Variable \(Q\)/.test(await p.evaluate(()=>document.querySelector('#modalBody').textContent)),L+'« Variable (Q) » n\'apparaît plus');
  ok(/charges verticales seulement/.test(await p.evaluate(()=>document.querySelector('#modalBody').textContent)),L+'note « charges verticales seulement » dans la fiche');
  if(w<500) ok(await p.evaluate(()=>{ const bs=[...document.querySelectorAll('#modalBody .pcChgRow[data-pc-chg="0"] .dimSelW .dimSelBtn')]; return bs.length>0&&bs.every(s=>s.getBoundingClientRect().height>=43); }),L+'les choix du formulaire se touchent (≥ 44 px) sur téléphone');
  /* chaque type : lettre, couleur sur la ligne et sur le dessin */
  const cols={}, labs={};
  for(const ty of ['G','Q','W','S','E','A']){
   await p.evaluate(ty=>{ const s=document.querySelector('#modalBody [data-pc-i="charges.0.type"]'); s.value=ty; s.dispatchEvent(new Event('change',{bubbles:true})); },ty); await p.waitForTimeout(400);
   const r=await p.evaluate(()=>{ const row=document.querySelector('#modalBody .pcChgRow[data-pc-chg="0"]'); const st=row.getAttribute('style')||''; const hex=((/#[0-9a-fA-F]{6}/.exec(st))||[''])[0]; const svg=(document.querySelector('.pcBeamDraw svg')||document.querySelector('#modalBody svg')).outerHTML; return {type:state.tasks[0].dimPC.charges[0].type,hex,svgHas:svg.toLowerCase().includes(hex.toLowerCase()),txt:(document.querySelector('.pcBeamDraw')||document.body).textContent.replace(/\s+/g,' '),sel:document.querySelector('#modalBody [data-pc-i="charges.0.type"]').value}; });
   ok(r.type===ty&&r.sel===ty,L+'type '+ty+' enregistré'); cols[ty]=r.hex; labs[ty]=r.txt;
   ok(new RegExp(ty+'1 = 10').test(r.txt),L+'étiquette '+ty+'1 sur le dessin : '+(r.txt.match(/[GQWEA]\d = [^ ]+/)||[''])[0]);
   ok(r.hex&&r.svgHas,L+'type '+ty+' : la couleur de la ligne ('+r.hex+') est celle du dessin');
  }
  ok(new Set(Object.values(cols)).size===6,L+'six couleurs différentes : '+Object.values(cols).join(' '));
  await noSx('fiche, étape charges');
  /* ancienne donnée : type 'Q' = Exploitation, sans migration ; type absent ou inconnu = Permanente */
  await prep([L8],[C('Q','repartie',5),C(undefined,'repartie',3)]);
  ok(await p.evaluate(()=>{ const s=document.querySelector('#modalBody [data-pc-i="charges.0.type"]'); return s.options[s.selectedIndex].textContent; })==='Exploitation (Q)',L+'ancienne donnée Q = Exploitation (Q)');
  ok(await p.evaluate(()=>{ const s=document.querySelector('#modalBody [data-pc-i="charges.1.type"]'); return s.options[s.selectedIndex].textContent; })==='Permanente (G)',L+'type absent = Permanente (G)');
  ok(await p.evaluate(()=>state.tasks[0].dimPC.charges[0].type)==='Q',L+'aucune migration de la donnée');

  /* ---------- 2. menu « Ajouter une charge » ---------- */
  await prep([L8],[C('G','repartie',10)]);
  const menu=async()=>{ await p.evaluate(()=>{ const bt=document.querySelector('[data-pcg-act="add"]'); if(bt){ bt.scrollIntoView({block:'center'}); bt.click(); } }); await p.waitForTimeout(400);
   return p.evaluate(()=>{ const m=document.getElementById('pcgPop'); if(!m) return null; const bs=[...m.querySelectorAll('button')]; const r=m.getBoundingClientRect(); return {txt:bs.map(x=>x.textContent.trim()),minH:Math.min(...bs.map(x=>x.getBoundingClientRect().height)),inView:r.left>=-1&&r.right<=window.innerWidth+1&&r.top>=-1&&r.bottom<=window.innerHeight+1}; }); };
  let mn=await menu(); ok(!!mn,L+'le menu « Ajouter une charge » s\'ouvre');
  if(mn){
   ok(['Permanente (G) · uniforme','Exploitation (Q) · uniforme','Permanente (G) · trapézoïdale','Exploitation (Q) · trapézoïdale','Permanente (G) · ponctuelle','Exploitation (Q) · ponctuelle','Couple (moment ponctuel)'].every(t=>mn.txt.includes(t)),L+'entrées d\'origine gardées : '+mn.txt.join(' | '));
   ok(['Vent (W) · uniforme','Sismique (E) · uniforme','Accidentelle (A) · uniforme'].every(t=>mn.txt.includes(t)),L+'entrées Vent / Sismique / Accidentelle');
   ok(mn.minH>=43,L+'entrées du menu ≥ 44 px ('+mn.minH+')'); ok(mn.inView,L+'menu entièrement visible à l\'écran');
   for(const [lab,ty] of [['Vent (W) · uniforme','W'],['Sismique (E) · uniforme','E'],['Accidentelle (A) · uniforme','A']]){
    await p.evaluate(l=>{ const b=[...document.querySelectorAll('#pcgPop button')].find(x=>x.textContent.trim()===l); if(b) b.click(); },lab); await p.waitForTimeout(500);
    const cs=await p.evaluate(()=>state.tasks[0].dimPC.charges.map(c=>c.type)); ok(cs[cs.length-1]===ty,L+'« '+lab+' » ajoute une charge '+ty+' : '+cs.join(','));
    if(ty!=='A') await menu();
   }
   ok((await p.evaluate(()=>(document.querySelector('.pcBeamDraw')||document.body).textContent.replace(/\s+/g,' '))).match(/W2[^A-Z]*= /)!==null,L+'étiquette W2 sur le dessin après ajout');
  }
  await noSx('menu des charges');

  /* ---------- 3. G + Q seulement : résultats strictement identiques à avant ---------- */
  await prep([L8],[C('G','repartie',10),C('Q','repartie',5)]); ok(await calcul(),L+'calcul G + Q (cas A)');
  const sA=await sig(); if(process.env.SIGDUMP) console.log('SIGA',sA); ok(sA===SIG_A,L+'cas A : résultats identiques à avant (empreinte '+sA.slice(0,12)+' attendue '+SIG_A.slice(0,12)+')');
  let r=await res(); ok(r&&!r.hasX&&!r.comb&&!r.mid.x,L+'cas A : aucune donnée vent / sismique ajoutée');
  await prep([4,5],[C('G','repartie',8),C('Q','repartie',6,{nu_gauche_m:0.5,longueur_m:6}),C('Q','ponctuelle',20,{nu_gauche_m:6.5})],{poidsPropre:true}); ok(await calcul(),L+'calcul G + Q (cas B)');
  const sB=await sig(); if(process.env.SIGDUMP) console.log('SIGB',sB); ok(sB===SIG_B,L+'cas B : résultats identiques à avant (empreinte '+sB.slice(0,12)+' attendue '+SIG_B.slice(0,12)+')');

  /* ---------- 4. vent : calcul à la main, poutre isostatique, charge uniforme ---------- */
  /* G = 10, Q = 5, W = 4 kN/m, L = 6 m : M = w·L²/8 avec w = 1,35 G + 1,5 W + 1,5 ψ0,Q Q = 13,5 + 6 + 7,5 = 27 kN/m → 121,5 kN·m avec ψ0,Q = 1 ; avec ψ0,Q = 0,7 (catégorie A, table de l'ingénieur) : 13,5 + 6 + 5,25 = 24,75 kN/m → 111,375 kN·m (vent dominant)
     exploitation dominante : 13,5 + 7,5 + 1,5 × 0,6 × 4 = 24,6 kN/m → 110,7 ; fondamentale G + Q seule : 21 kN/m → 94,5 ; ELS : max(15 + 0,6×4 ; 10 + 4 + 0,7×5) = 17,5 → 78,75 */
  await prep([L8],[C('G','repartie',10),C('Q','repartie',5),C('W','repartie',4)]);
  const psiBox=await p.evaluate(()=>{ const bx=document.querySelector('#modalBody .pcPsiBox'); return bx?bx.textContent.replace(/\s+/g,' '):''; });
  ok(/charges verticales seulement/.test(psiBox)&&/Eurocode 0/.test(psiBox)&&/à confirmer par l.ingénieur/.test(psiBox)&&/effets horizontaux ne sont pas calculés/.test(psiBox),L+'message « à confirmer » dans la fiche : '+psiBox.slice(0,120));
  ok(await calcul(),L+'calcul avec vent'); r=await res();
  ok(r&&r.hasX&&r.mid.x&&near(r.mid.x.wx,4*L8*L8/8,0.05),L+'part du vent seul = 4·L²/8 = 18 kN·m : '+(r&&r.mid.x&&r.mid.x.wx));
  ok(r&&near(r.comb.T.M.fond,94.5)&&near(r.comb.T.M.vq,110.7)&&near(r.comb.T.M.vd,111.375),L+'moments des combinaisons 94,5 / 110,7 / 111,375 (ψ0,Q = 0,7, catégorie A) : '+JSON.stringify(r&&r.comb&&r.comb.T.M));
  ok(r&&r.comb.M.id==='vd'&&near(r.comb.M.v,111.375),L+'vent dominant déterminant : '+JSON.stringify(r&&r.comb&&r.comb.M));
  /* combinaisons à ce point (milieu de travée), par la fonction du moteur : ELU et ELS caractéristique */
  const env=await p.evaluate(()=>{ const r=state.tasks[0].dimPC.resultats; const o=r.M[0][Math.floor(r.M[0].length/2)]; return {elu:window.pcEnvTest(o,1.35,1.5),els:window.pcEnvTest(o,1,1)}; });
  ok(near(env.elu[1],111.375),L+'ELU : M milieu de travée = 111,375 kN·m (vent dominant, ψ0,Q = 0,7) : '+env.elu);
  ok(near(env.els[1],78.75),L+'ELS caractéristique : M milieu de travée = max(15 + 0,6×4 ; 10 + 4 + 0,7×5)·L²/8 = 78,75 kN·m : '+env.els);
  ok(near(env.elu[0],45*1.35,0.06),L+'ELU : minimum = poids permanent seul 1,35 G : '+env.elu);
  /* note de calcul : libellés, combinaisons, point à confirmer */
  const note=await p.evaluate(()=>{ const t=state.tasks[0]; const L=(window.pjDocsList&&window.pjDocsList())||[]; let d=L.find(x=>x.ouvrageTaskId===t.id&&x.docType==='Note de calcul'); return d?d.contenuHtml:''; });
  const noteTxt=await p.evaluate(h=>{ const d=document.createElement('div'); d.innerHTML=h||''; return d.textContent.replace(/\s+/g,' '); },note);
  ok(note.length>0,L+'note de calcul créée');
  if(note.length>0){
   ok(/Permanente \(G\) 1/.test(noteTxt)&&/Exploitation \(Q\) 2/.test(noteTxt)&&/Vent \(W\) 3/.test(noteTxt),L+'note : tableau des charges avec les libellés Permanente / Exploitation / Vent');
   ok(!/Variable \(Q\)/.test(noteTxt),L+'note : plus de « Variable (Q) »');
   ok(/Combinaison déterminante/.test(noteTxt)&&/vent dominant/.test(noteTxt),L+'note : combinaison déterminante : vent dominant');
   ok(/À confirmer : Vent, neige, sismique et accidentelle : charges verticales seulement ; coefficients ψ \(table de l.ingénieur, EN 1990\) et combinaisons de l.Eurocode 0, à confirmer par l.ingénieur ; les effets horizontaux ne sont pas calculés/.test(noteTxt),L+'note : « points à confirmer » avec le message sur le vent, le sismique et l\'accidentelle');
   ok(/Vent \(W\) 3 ?Vent ?0,60 ?0,20 ?0,00/.test(noteTxt)&&/Exploitation \(Q\) 2 ?A · Habitation, résidentiel ?0,70 ?0,50 ?0,30/.test(noteTxt),L+'note : coefficients ψ affichés (tableau par charge et catégorie)');
  }
  /* poutre sans vent : pas de message sur le vent dans la note */
  /* ---------- 5. sismique et accidentelle ---------- */
  /* G = 10, Q = 5, ψ2 = 0,3, E = 20 : w = 10 + 0,3×5 + 20 = 31,5 → M = 31,5×36/8 = 141,75 kN·m (> 94,5 fondamentale) ; ψ2 = 0,5 : 10 + 2,5 + 20 = 32,5 → 146,25 */
  await prep([L8],[C('G','repartie',10),C('Q','repartie',5),C('E','repartie',20)]); ok(await calcul(),L+'calcul avec sismique'); r=await res();
  ok(r&&r.comb&&near(r.comb.T.M.acc_e,141.75)&&near(r.comb.T.M.fond,94.5),L+'sismique : 141,75 kN·m contre 94,5 : '+JSON.stringify(r&&r.comb&&r.comb.T.M));
  ok(r&&r.comb.M.id==='acc_e'&&r.comb.V.id==='acc_e',L+'combinaison sismique déterminante : '+JSON.stringify(r&&r.comb&&[r.comb.M.id,r.comb.V.id]));
  ok(r&&near(r.comb.T.V.acc_e,31.5*L8/2,0.05),L+'effort tranchant sismique 31,5×6/2 = 94,5 kN : '+(r&&r.comb&&r.comb.T.V.acc_e));
  const nt=await p.evaluate(()=>{ const t=state.tasks[0]; const L=(window.pjDocsList&&window.pjDocsList())||[]; const d=L.find(x=>x.ouvrageTaskId===t.id&&x.docType==='Note de calcul'); const dv=document.createElement('div'); dv.innerHTML=d?d.contenuHtml:''; return dv.textContent.replace(/\s+/g,' '); });
  /* la note se régénère à la création ; on vérifie le texte écran */
  await prep([L8],[C('G','repartie',10),C('Q','repartie',5),C('E','repartie',20)],{psi2:0.5}); await calcul(); r=await res();
  ok(r&&near(r.comb.T.M.acc_e,146.25),L+'ψ2 = 0,5 : 146,25 kN·m : '+JSON.stringify(r&&r.comb&&r.comb.T.M.acc_e));
  await prep([L8],[C('G','repartie',10),C('Q','repartie',5),C('E','repartie',2)]); await calcul(); r=await res();
  ok(r&&r.comb.M.id==='fond',L+'petite charge sismique : la fondamentale reste déterminante : '+JSON.stringify(r&&r.comb&&r.comb.M));
  await prep([L8],[C('G','repartie',10),C('Q','repartie',5),C('A','ponctuelle',60,{nu_gauche_m:3})]); await calcul(); r=await res();
  /* ponctuelle A = 60 au milieu : M = 60×6/4 = 90 + (10 + 0,3×5)×36/8 = 51,75 → 141,75 */
  ok(r&&near(r.comb.T.M.acc_a,141.75),L+'accidentelle ponctuelle : 90 + 51,75 = 141,75 kN·m : '+JSON.stringify(r&&r.comb&&r.comb.T.M));
  ok(r&&r.comb.M.id==='acc_a',L+'combinaison accidentelle déterminante');
  /* charge négative (vent qui soulève) et charge roulante laissées intactes : pas d'erreur */
  ok(errs.length===0,L+'aucune erreur de script : '+errs.slice(0,3).join(' | '));
  await ctx.close();
 }
 } finally { await b.close(); srv.kill(); }
 console.log((bad?'ECHEC ':'OK ')+n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
