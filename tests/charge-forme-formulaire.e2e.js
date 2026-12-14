/* Test navigateur : Poutre continue, formulaire « Chargement » : Forme = Uniforme / Trapézoïdale / Ponctuelle / Couple ; le formulaire s'adapte aussitôt.
   Lancer : node tests/charge-forme-formulaire.e2e.js */
const {chromium}=require('playwright'); const {spawn}=require('child_process'); const path=require('path');
let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const PORT=8600+Math.floor(Math.random()*300);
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
  /* prépare la poutre : portées + charges, rend la fiche */
  const prep=async(charges)=>{
   await p.evaluate(({charges})=>{ try{ closeModal(); }catch(_){ }
    const t=state.tasks[0]; delete t.dimPC; const d=window.DIM_DATA.dimPC(t); d.travees=[{portee_m:6}]; d.appuis=[{raideur_kN_m:null,blocage_rotation:false},{raideur_kN_m:null,blocage_rotation:false}]; d.poidsPropre=false;
    d.charges=charges; d.resultats=null; d.statut=null; d._maxStep=1; persist(); },{charges});
   const lg=p.locator('#pjDb tr[data-id="B1"] td[data-ted="tache"] .pjd-nm'); const ev=t=>lg.evaluate((e,t)=>{ e.scrollIntoView({block:'center'}); e.dispatchEvent(new MouseEvent(t,{bubbles:true,cancelable:true,view:window})); },t);
   await ev('click'); await p.waitForTimeout(500); await ev('dblclick'); await p.waitForTimeout(900);
   /* le formulaire est replié à l'ouverture : on déplie « Chargement » comme le ferait l'utilisateur */
   await p.evaluate(()=>{ const h=[...document.querySelectorAll('#modalBody [data-dimfold]')].find(x=>/chargement/i.test(x.dataset.dimfold)); const b=h&&h.querySelector('.dimArw'); if(b&&b.getAttribute('aria-pressed')==='false') b.click(); }); await p.waitForTimeout(400);
  };
  const row=(i)=>'#modalBody .pcChgRow[data-pc-chg="'+i+'"]';
  const vis=(sel)=>p.evaluate(s=>{ const e=document.querySelector(s); return !!e&&e.getClientRects().length>0; },sel);
  const labels=(i)=>p.evaluate(s=>[...document.querySelectorAll(s+' .pcFld')].map(e=>{ const n=e.querySelector('.dimFDn,.pcFldLbl'), u=e.querySelector('.dimFDu'); return (n?n.textContent.replace(/\s+/g,' ').trim():'')+(u&&u.textContent.trim()?' ('+u.textContent.trim()+')':''); }).filter(Boolean),row(i));
  const opts=(i)=>p.evaluate(s=>[...document.querySelector(s+' [data-pc-forme]').options].map(o=>o.textContent),row(i));
  const setForme=async(i,v)=>{ await p.evaluate(({s,v})=>{ const e=document.querySelector(s); e.value=v; e.dispatchEvent(new Event('change',{bubbles:true})); },{s:row(i)+' [data-pc-forme]',v}); await p.waitForTimeout(300); };
  const fld=(i,k)=>row(i)+' [data-pc-i="charges.'+i+'.'+k+'"]';
  const chg=(i)=>p.evaluate(i=>JSON.parse(JSON.stringify(state.tasks[0].dimPC.charges[i])),i);
  const calcul=async()=>{ await p.evaluate(()=>{ const bt=document.querySelector('#modalBody [data-pc-act="validerForm"]'); if(bt){ bt.scrollIntoView({block:'center'}); bt.click(); } }); await p.waitForTimeout(1200);
   /* la fenêtre « Voici ce qui est à valider » : « J'accepte » la méthode intégrée */
   await p.evaluate(()=>{ const e=[...document.querySelectorAll('.pcFeuOv *')].filter(x=>/^J.accepte/.test((x.firstChild&&x.firstChild.textContent||'').trim())||/^J.accepte$/.test(x.textContent.trim())).pop(); const bt=e&&(e.closest('button,[role=button],[data-act],label')||e); if(bt) bt.click(); });
   await p.waitForTimeout(3500);
   return p.evaluate(()=>{ const r=state.tasks[0].dimPC.resultats; return r?JSON.stringify(r):null; }); };
  const G=(o)=>Object.assign({type:'G',forme:'repartie',repere:'global',nu_gauche_m:0,valeur_gauche:10},o||{});
  const noSx=async(m)=>ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),L+m+' : pas de défilement horizontal');

  /* 1 : Forme propose 4 choix, plus « Répartie » */
  await prep([G()]);
  let o=await opts(0); ok(o.join('|')==='Uniforme|Trapézoïdale|Ponctuelle|Couple',L+'choix de Forme : '+o.join('|'));
  ok(!/Répartie/.test(await p.evaluate(()=>document.querySelector('#modalBody').textContent)),L+'« Répartie » absent du formulaire');
  /* 2 : ancienne donnée uniforme (sans valeur à droite) */
  let lb=await labels(0); ok(lb.some(t=>/^Valeur \(kN\/m\)/.test(t)),L+'uniforme : « Valeur » : '+lb.join(' / ')); ok(!lb.some(t=>/Valeur à (droite|gauche)/.test(t)),L+'uniforme : pas de gauche/droite');
  ok(await p.evaluate(s=>document.querySelector(s+' [data-pc-forme]').value,row(0))==='uniforme',L+'forme affichée Uniforme');
  /* ancienne uniforme avec droite = gauche */
  await prep([G({valeur_droite:10})]); lb=await labels(0); ok(!lb.some(t=>/droite/.test(t)),L+'ancienne uniforme (droite = gauche) : uniforme');
  /* 3 : ancienne trapézoïdale */
  await prep([G({valeur_droite:20})]); lb=await labels(0); ok(lb.some(t=>/^Valeur à gauche/.test(t))&&lb.some(t=>/^Valeur à droite/.test(t)),L+'ancienne trapézoïdale : gauche et droite : '+lb.join(' / '));
  ok(await p.evaluate(s=>document.querySelector(s+' [data-pc-forme]').value,row(0))==='trapeze',L+'forme affichée Trapézoïdale');
  /* 4 : uniforme → trapézoïdale → retour ; focus d'une autre ligne conservé, valeurs gardées */
  await prep([G({valeur_gauche:10}),G({type:'Q',valeur_gauche:5,nu_gauche_m:1})]);
  const y0=await p.evaluate(s=>document.querySelector(s).getBoundingClientRect().height,row(1));
  await p.evaluate(()=>{ state.tasks[0].dimPC._uiChg=0; }); await setForme(0,'trapeze'); lb=await labels(0);
  ok(lb.some(t=>/^Valeur à gauche/.test(t))&&lb.some(t=>/^Valeur à droite/.test(t)),L+'passage trapézoïdale : 2 valeurs visibles');
  ok(await vis(fld(0,'valeur_droite')),L+'valeur à droite visible');
  ok(await p.inputValue(fld(0,'valeur_droite'))==='10',L+'valeur à droite = gauche au départ');
  ok(await p.inputValue(fld(0,'valeur_gauche'))==='10',L+'valeur à gauche gardée');
  let c=await chg(0); ok(c.forme==='repartie'&&c.trap===true,L+'interne : repartie + trap');
  ok(await p.evaluate(()=>document.querySelector('#modalBody .pcSvg, #modalBody svg')!=null),L+'schéma présent');
  ok(Math.abs(await p.evaluate(s=>document.querySelector(s).getBoundingClientRect().height,row(1))-y0)<80,L+'autre ligne : pas de saut de mise en page');
  await p.evaluate(s=>{ const e=document.querySelector(s); e.value='20'; e.dispatchEvent(new Event('change',{bubbles:true})); },fld(0,'valeur_droite')); await p.waitForTimeout(300);
  const svgTxt=await p.evaluate(()=>(document.querySelector('.pcBeamDraw')||document.body).textContent.replace(/\s+/g,' '));
  ok(/G1[^Q]*10\s*→\s*20/.test(svgTxt),L+'étiquette « G1 … 10 → 20 » : '+(svgTxt.match(/G1[^Q]{0,40}/)||[''])[0]);
  /* retour à Uniforme : valeur à droite effacée, valeur = 10 */
  await setForme(0,'uniforme'); c=await chg(0); lb=await labels(0);
  ok(!lb.some(t=>/droite/.test(t))&&!await vis(fld(0,'valeur_droite')),L+'retour uniforme : plus de valeur à droite'); ok(lb.some(t=>/^Valeur \(kN\/m\)/.test(t)),L+'libellé « Valeur »');
  ok(c.valeur_gauche===10&&(c.valeur_droite==null||c.valeur_droite===''),L+'données : valeur 10, droite vide : '+JSON.stringify(c)); ok(c.forme==='repartie'&&c.trap===false,L+'interne : uniforme');
  ok(/G1 = 10 kN\/m/.test(await p.evaluate(()=>(document.querySelector('.pcBeamDraw')||document.body).textContent.replace(/\s+/g,' '))),L+'étiquette « G1 = 10 kN/m » (sans flèche)');
  /* 5 : ponctuelle puis couple */
  await setForme(0,'ponctuelle'); lb=await labels(0); c=await chg(0);
  ok(lb.some(t=>/^Position/.test(t))&&lb.some(t=>/^Valeur P/.test(t))&&!lb.some(t=>/Longueur|droite|Début/.test(t)),L+'ponctuelle : '+lb.join(' / ')); ok(c.forme==='ponctuelle'&&c.valeur_gauche===10,L+'ponctuelle : valeur gardée');
  await setForme(0,'couple'); lb=await labels(0); ok(lb.some(t=>/^Position/.test(t))&&lb.some(t=>/^Valeur M0/.test(t))&&!lb.some(t=>/Longueur|droite/.test(t)),L+'couple : '+lb.join(' / '));
  await setForme(0,'uniforme'); lb=await labels(0); ok(lb.some(t=>/^Début/.test(t))&&lb.some(t=>/^Longueur/.test(t))&&lb.some(t=>/^Valeur \(/.test(t)),L+'retour uniforme : Début, Longueur, Valeur');
  await noSx('formulaire');
  /* 6 : menu « Ajouter une charge » */
  await p.evaluate(()=>{ const b=document.querySelector('[data-pcg-act="add"]'); if(b) b.dispatchEvent(new MouseEvent('click',{bubbles:true})); }); await p.waitForTimeout(300);
  const nbAvant=await p.evaluate(()=>state.tasks[0].dimPC.charges.length);
  await p.evaluate(()=>{ const b=document.querySelector('#pcgPop [data-pcg-new="0"]'); if(b) b.click(); }); await p.waitForTimeout(400);
  c=await chg(nbAvant); ok(c&&c.forme==='repartie'&&c.trap===false&&!await vis(fld(nbAvant,'valeur_droite')),L+'ajout menu « uniforme » : Uniforme');
  await p.evaluate(()=>{ const b=document.querySelector('[data-pcg-act="add"]'); if(b) b.dispatchEvent(new MouseEvent('click',{bubbles:true})); }); await p.waitForTimeout(300);
  await p.evaluate(()=>{ const b=document.querySelector('#pcgPop [data-pcg-new="2"]'); if(b) b.click(); }); await p.waitForTimeout(400);
  c=await chg(nbAvant+1); ok(c&&c.trap===true&&await vis(fld(nbAvant+1,'valeur_droite')),L+'ajout menu « trapézoïdale » : Trapézoïdale avec 2 valeurs');
  /* 7 : calcul identique pour une charge uniforme (ancienne forme sans trap, droite vide / égale, ou passage trap puis retour) */
  const res=[];
  await prep([G({valeur_gauche:10,longueur_m:6})]); res.push(await calcul());
  await prep([G({valeur_gauche:10,longueur_m:6,valeur_droite:10})]); res.push(await calcul());
  await prep([G({valeur_gauche:10,longueur_m:6,trap:false})]); res.push(await calcul());
  await prep([G({valeur_gauche:10,longueur_m:6,valeur_droite:20,trap:true})]); await setForme(0,'uniforme'); res.push(await calcul());
  ok(res[0]&&res.every(x=>x===res[0]),L+'calcul identique pour une charge uniforme de 10 (4 façons) : '+res.map(x=>x?x.length:null).join(','));
  /* trapèze 10 → 20 calcule autre chose */
  await prep([G({valeur_gauche:10,longueur_m:6,valeur_droite:20,trap:true})]); const rt=await calcul(); ok(rt&&rt!==res[0],L+'trapèze 10 → 20 : résultat différent');
  /* trapèze avec valeur à droite vidée : refusé */
  await prep([G({valeur_gauche:10,longueur_m:6,valeur_droite:null,trap:true})]);
  ok(await p.evaluate(()=>!!document.querySelector('#modalBody .dimErrBox, #modalBody [aria-invalid="true"]')),L+'trapézoïdale sans valeur à droite : signalé');
  ok(errs.length===0,L+'aucune erreur de script : '+errs.slice(0,3).join(' | '));
  await ctx.close();
 }
 } finally { await b.close(); srv.kill(); }
 console.log((bad?'ECHEC ':'OK ')+n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
