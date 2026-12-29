/* Projection et situations, navigateur : un seul ruban « Situations », gros bouton « Situation », tableau (une ligne par devis), simulation automatique « À vérifier », moteur (mois, jour, date par défaut, méthode), modification ligne par ligne, « Vérifiée » puis « Validée », nouvelle simulation sans toucher à la validée, migration des anciennes situations, rapprochement avec la mission.
   Lancer : node tests/projection-situations.e2e.js   (playwright + chromium) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 for(const [w,h] of [[1100,900],[820,1000],[390,800]]){
  const p=await b.newPage({viewport:{width:w,height:h}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); const tg=w+' px';
  await p.goto(URL_); await p.waitForTimeout(1300);
  await p.evaluate(()=>{ window.PILOTAGE_PROJET={id:'P1',nom:'Projet',role:'admin',type:'bureau_etudes',global:true,projets:[{id:'P1',nom:'Projet',type:'bureau_etudes'}]}; window.PILOTAGE_RESUMES={liste:async()=>[],doc:async()=>null}; try{ localStorage.removeItem('pj_mission_actif'); }catch(e){} });
  await p.waitForTimeout(3000);
  await p.evaluate(()=>{ const T=todayISO(), d=k=>{ const x=new Date(T+'T00:00:00'); x.setDate(x.getDate()-k); return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0'); };
   state.tasks.push({id:'T1',quoi:'Cloison A',niveau:'R+0',etat:'afaire',pct:40},{id:'T2',quoi:'Cloison B',niveau:'R+0',etat:'afaire',pct:10});
   state.pointHist=[{d:d(12),t:'T1',p:12},{d:d(6),t:'T1',p:26},{d:d(10),t:'T2',p:0},{d:d(4),t:'T2',p:5}];
   state.missions=[{id:'MI-a',client:'Client A',projet:'Alpha',typeMissionId:''},{id:'MI-b',client:'Client B',projet:'Beta',typeMissionId:''}];
   finAll().push({id:'F1',type:'devis',numero:'D1',titre:'Cloisons',societe:'CERENN',montant:2000,date:T,missionId:'MI-a',lignes:[{id:'L1',code:'A',libelle:'Cloison A',montant:'1000',liens:[{tid:'T1'}]},{id:'L2',code:'B',libelle:'Cloison B',montant:'500',liens:[{tid:'T2'}]},{id:'L3',code:'C',libelle:'Divers',montant:'500',liens:[],pctManuel:'20'}]});
   finAll().push({id:'F2',type:'devis',numero:'D2',titre:'Peinture',societe:'PEINTEX',montant:800,date:T,missionId:'MI-b',lignes:[{id:'M1',code:'P',libelle:'Peinture',montant:'800',liens:[]}]});
   /* ancienne situation validée et ancienne vérifiée, créées avant ce moteur */
   const o=window.sitEng.creer(finAll().find(x=>x.id==='F2'),[],id=>null,{date:T}); o.id='S-OLD1'; o.numero=1; finAll().push(o); window.sitEng.valider(o,'Awa');
  });
  await p.evaluate(()=>{ showPage('refac'); sitPageOpen(); }); await p.waitForTimeout(2000);
  let r=await p.evaluate(()=>{ const s=document.querySelector('#sitWrap #sitRib>summary'), big=document.querySelector('#sitWrap [data-sa=moteur]'); return {sum:s&&s.textContent,big:big?Math.round(big.getBoundingClientRect().height):0,txt:big&&big.textContent.trim(),rib:document.querySelectorAll('#sitWrap #sitRib').length,proj:!!document.querySelector('#sitWrap #cnProj,#sitWrap #cnDate'),rows:document.querySelectorAll('#sitWrap .sitTab tbody tr').length,oeil:/👁/.test(document.getElementById('sitWrap').innerHTML)}; });
  ok(r.rib===1&&/Situations/.test(r.sum)&&!/Projection/.test(r.sum)&&!r.proj,tg+' : un seul ruban « Situations », plus de ruban Projection'); ok(/Situation/.test(r.txt)&&r.big>=44,tg+' : gros bouton « Situation » (≥ 44 px)'); ok(!r.oeil,tg+' : aucun œil');
  /* mission A active : un seul devis listé */
  await p.evaluate(()=>{ localStorage.setItem('pj_mission_actif',JSON.stringify('MI-a')); sitRender(); });
  r=await p.evaluate(()=>({rows:[...document.querySelectorAll('#sitWrap .sitTab tbody tr')].map(t=>t.textContent.replace(/\s+/g,' ')),rib:!!document.querySelector('#sitWrap .pjd-mrib[data-mrib-ctx=sit]')}));
  ok(r.rib&&r.rows.length===1&&/CERENN/.test(r.rows[0]),tg+' : ruban Mission : seuls les devis de la mission active ('+r.rows.length+')');
  ok(/À vérifier/.test(r.rows[0]),tg+' : simulation automatique « À vérifier » pour le devis : '+r.rows[0].slice(0,100));
  await p.evaluate(()=>{ const r=document.querySelector('#sitWrap .pjd-mrib'); r.open=true; document.querySelector('#sitWrap [data-mrib-pick="MI-b"]').click(); });
  r=await p.evaluate(()=>[...document.querySelectorAll('#sitWrap .sitTab tbody tr')].map(t=>t.textContent.replace(/\s+/g,' ')));
  ok(r.length===1&&/PEINTEX/.test(r[0])&&/Validée/.test(r[0]),tg+' : changer de mission change les devis listés ; ancienne situation validée : « Validée » ('+r[0]+')');
  await p.evaluate(()=>{ const r=document.querySelector('#sitWrap .pjd-mrib'); r.open=true; document.querySelector('#sitWrap [data-mrib-pick="*"]').click(); });
  r=await p.evaluate(()=>document.querySelectorAll('#sitWrap .sitTab tbody tr').length); ok(r===2,tg+' : « Toutes les missions » : tous les devis ('+r+')');
  await p.evaluate(()=>{ localStorage.setItem('pj_mission_actif',JSON.stringify('MI-a')); sitRender(); });
  /* une simulation par devis (jamais deux) */
  r=await p.evaluate(()=>({sim:finAll().filter(d=>d.type==='situation'&&d.simulation&&d.devisId==='F1').length,st:finAll().filter(d=>d.type==='situation'&&d.devisId==='F1').map(d=>d.statut)}));
  ok(r.sim===1&&r.st[0]==='brouillon',tg+' : une seule simulation pour le devis, statut brouillon = « À vérifier »');
  /* moteur */
  await p.evaluate(()=>{ document.querySelector('#sitWrap [data-sa=moteur]').click(); }); await p.waitForTimeout(500);
  r=await p.evaluate(()=>{ const t=todayISO(), mm=document.querySelector('[data-mo-f=mois]'), c=document.querySelector('[data-mo-f=cible]'), fin=window.consEng.finMois(t); return {mois:mm.value===t.slice(0,7)+'-01',nm:mm.options.length,cible:c.value===fin,fin,svg:!!document.querySelector('.moCh path'),paths:document.querySelectorAll('.moCh path').length,meth:document.querySelector('.moMeth').innerText,btn:[...document.querySelectorAll('#modalBody .sitAct button')].map(x=>x.textContent.trim()),scroll:document.documentElement.scrollWidth-innerWidth,jour:document.querySelector('[data-mo-f=jour]').options.length,devis:document.querySelector('[data-mo-f=did]').options.length}; });
  ok(r.mois&&r.nm===6,tg+' : mois courant par défaut + mois précédents ('+r.nm+')'); ok(r.cible,tg+' : date de projection par défaut = dernier jour du mois ('+r.fin+')'); ok(r.svg&&r.paths>=3,tg+' : une courbe par ligne ('+r.paths+' tracés)');
  ok(/Méthode/.test(r.meth)&&/Confiance/.test(r.meth)&&/Historique insuffisant|ligne\(s\) sans ouvrage lié/.test(r.meth),tg+' : méthode en mots simples, confiance, ligne sans historique signalée'); ok(r.btn.indexOf('Valider la méthode')>=0&&r.btn.length<=3,tg+' : boutons ≤ 3 par ligne ('+r.btn.join('|')+')'); ok(r.scroll<=0,tg+' : pas de défilement horizontal'); ok(r.jour>=2,tg+' : filtre Jour');
  /* validation de la méthode : fenêtre commune */
  await p.evaluate(()=>{ [...document.querySelectorAll('#modalBody [data-mo=methode]')][0].click(); }); await p.waitForTimeout(400);
  r=await p.evaluate(()=>({t:(document.getElementById('dvOv')||{innerText:''}).innerText,btns:[...document.querySelectorAll('#dvOv [data-dv-c]')].map(x=>x.innerText.replace(/\s+/g,' ').trim().slice(0,22))}));
  ok(/Voici ce qui est à valider/.test(r.t)&&/Voici la méthode utilisée/.test(r.t)&&/J.accepte/.test(r.btns.join())&&/Je modifie/.test(r.btns.join())&&/Je décris ma méthode/.test(r.btns.join()),tg+' : fenêtre de validation commune (J’accepte / Je modifie / Je décris ma méthode) : '+r.btns.join('|'));
  await p.evaluate(()=>{ document.querySelector('#dvOv [data-dv-c=accepte]').click(); }); await p.waitForTimeout(400);
  r=await p.evaluate(()=>/acceptée/.test(document.querySelector('.moMeth').innerText)&&!document.getElementById('dvOv')); ok(r,tg+' : méthode acceptée, état affiché');
  await p.evaluate(()=>{ [...document.querySelectorAll('#modalBody [data-mo=methode]')][0].click(); }); await p.waitForTimeout(300); await p.evaluate(()=>{ document.querySelector('#dvOv [data-dv-c=methode]').click(); }); await p.waitForTimeout(300);
  r=await p.evaluate(()=>(document.getElementById('dvOv')||{innerText:''}).innerText); ok(/pct_projete/.test(r)&&/rythme_jour/.test(r),tg+' : « Je décris ma méthode » : le chat explique les données disponibles');
  await p.evaluate(()=>{ const o=document.getElementById('dvOv'); if(o) o.remove(); }); await p.waitForTimeout(100);
  /* changer la date de projection change le résultat */
  const av=await p.evaluate(()=>document.querySelector('.stT').innerText);
  await p.evaluate(()=>{ const c=document.querySelector('[data-mo-f=cible]'); const x=new Date(c.value+'T00:00:00'); x.setDate(x.getDate()+30); c.value=x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0'); c.dispatchEvent(new Event('change',{bubbles:true})); }); await p.waitForTimeout(400);
  const ap=await p.evaluate(()=>document.querySelector('.stT').innerText); ok(av!==ap,tg+' : une date plus lointaine change la projection');
  /* ligne sans historique : saisie à la main puis enregistrement */
  await p.evaluate(()=>{ const i=document.querySelector('[data-mo-p=L3]'); i.value='35'; i.dispatchEvent(new Event('change',{bubbles:true})); }); await p.waitForTimeout(300);
  await p.evaluate(()=>{ document.querySelector('#modalBody [data-mo=save]').click(); }); await p.waitForTimeout(700);
  r=await p.evaluate(()=>{ const s=finAll().filter(d=>d.type==='situation'&&d.devisId==='F1'); const l=s[0].lignes.find(x=>x.ligneId==='L3'); return {n:s.length,sim:s[0].simulation,l3:l.pct,edite:l.edite,modal:document.getElementById('modalBody').innerText.slice(0,160),statut:s[0].statut}; });
  ok(r.n===1&&r.sim&&r.l3===35&&r.edite,tg+' : situation enregistrée, ligne modifiée à la main gardée ('+r.l3+', une seule situation)'); ok(/À vérifier/.test(r.modal),tg+' : la situation s’ouvre avec la pastille « À vérifier »');
  /* vérifiée puis validée */
  await p.evaluate(()=>{ document.querySelector('#modalBody [data-xa=env]').click(); }); await p.waitForTimeout(300);
  r=await p.evaluate(()=>({m:document.getElementById('modalBody').innerText.slice(0,200)})); ok(/Vérifiée/.test(r.m),tg+' : après relecture : « Vérifiée »');
  await p.evaluate(()=>{ document.querySelector('#modalBody [data-xa=val]').click(); }); await p.waitForTimeout(300); await p.evaluate(()=>document.getElementById('miniPromptOkBtn').click()); await p.waitForTimeout(400);
  r=await p.evaluate(()=>({m:document.getElementById('modalBody').innerText.slice(0,200),v:finAll().find(x=>x.type==='situation'&&x.devisId==='F1').verrou,dis:[...document.querySelectorAll('#modalBody [data-sp]')].every(x=>x.disabled)})); ok(/Validée/.test(r.m)&&r.v&&r.dis,tg+' : « Validée » : figée');
  /* une validée n'est jamais recalculée : le moteur crée une NOUVELLE situation */
  const before=await p.evaluate(()=>JSON.stringify(finAll().find(x=>x.type==='situation'&&x.devisId==='F1').lignes.map(l=>l.pct)));
  await p.evaluate(()=>{ closeModal(); showPage('refac'); sitPageOpen(); }); await p.waitForTimeout(300);
  await p.evaluate(()=>{ window.simMoteurOpen('F1'); }); await p.waitForTimeout(300); await p.evaluate(()=>{ document.querySelector('#modalBody [data-mo=save]').click(); }); await p.waitForTimeout(600);
  r=await p.evaluate(()=>{ const s=finAll().filter(d=>d.type==='situation'&&d.devisId==='F1').sort((a,b)=>a.numSit-b.numSit); return {n:s.length,nums:s.map(x=>x.numSit),v1:s[0].verrou,p1:JSON.stringify(s[0].lignes.map(l=>l.pct)),sim2:s[1]&&s[1].simulation&&s[1].statut==='brouillon'}; });
  ok(r.n===2&&r.v1&&r.p1===before&&r.sim2,tg+' : nouvelle simulation = nouvelle situation n°2 ; la validée n’a pas bougé ('+r.nums+')');
  /* historique quotidien enregistré et borné */
  r=await p.evaluate(()=>({n:state.pointHist.length,today:state.pointHist.some(h=>h.d===todayISO()),max:window.simEng.BORNE_MAX})); ok(r.today&&r.n<=r.max,tg+' : un relevé du jour est enregistré, historique borné');
  ok(errs.length===0,tg+' : aucune erreur de page '+errs.slice(0,2).join('|')); await p.close();
 }
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
