/* Protection des données, navigateur : double du serveur en mémoire (aucun réseau). Chargement lent + sauvegarde automatique (cas de l'incident), avertissement de forte baisse, versions précédentes et restauration, récupération, suppression des missions avec corbeille. Bureau 1100, tablette 820, téléphone 390.
   Lancer : node tests/protection-donnees.e2e.js   (playwright et chromium requis) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const DOUBLE=(a)=>{
 window.__S={m:new Map(Object.entries(a.init||{})),ops:[],delay:a.delay||0};
 window.PILOTAGE_SB=async()=>({doc:p=>({
  get:async()=>{ if(p==='pilotage/meta'&&window.__S.delay) await new Promise(r=>setTimeout(r,window.__S.delay)); const m=window.__S.m; return m.has(p)?{exists:true,data:()=>JSON.parse(JSON.stringify(m.get(p)))}:{exists:false,data:()=>null}; },
  set:async o=>{ window.__S.ops.push(['set',p,Date.now()]); window.__S.m.set(p,JSON.parse(JSON.stringify(o))); },
  delete:async()=>{ window.__S.ops.push(['del',p]); window.__S.m.delete(p); } })});
 window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]};
 try{ localStorage.setItem('pilotage_pid','TEST'); if(a.local){ localStorage.setItem('pilotage_state',a.local); localStorage.setItem('pilotage_synced','1'); } }catch(e){}
 window.protReload=()=>{ window.__rechargé=true; };
};
function morceaux(str){ const o={}, CH=80000; let k=0; for(let i=0;i<str.length||k===0;i+=CH,k++) o['pilotage/p'+k]={s:str.slice(i,i+CH)}; o['pilotage/meta']={n:k,ts:'2026-12-01T10:00:00.000Z',size:str.length}; return o; }
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox','--allow-file-access-from-files']});
 /* état de référence : projet BE avec 700 ouvrages, 3 missions et des documents, produit par l'application elle-même */
 const p0=await b.newPage({viewport:{width:1100,height:900}}); await p0.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
 await p0.goto(URL_); await p0.waitForTimeout(1500);
 const base=await p0.evaluate(()=>{ const t=[]; for(let i=0;i<700;i++) t.push({id:'T-9'+i,quoi:'Ouvrage '+i,niveau:'R+0',etat:'afaire',pct:0,note:'x'.repeat(1200),mbf:{projet:i<3?'Pia':'Autre'}}); state.tasks=t; state.missions=[{id:'MI-a',client:'DIAWARTOULLAH',projet:'Pia',typeMissionId:'',ouvrages:[{id:'O1'}]},{id:'MI-b',client:'Client B',projet:'Autre',typeMissionId:''},{id:'MI-c',client:'Client C',projet:'Pia',typeMissionId:''}]; state.documents=(state.documents||[]).concat([{id:'DOC-1',nom:'Note de calcul Poutre 1',ouvrageTaskId:'T-900',docType:'Note de calcul'}]); return lightJSON(state); });
 await p0.close();
 const init=morceaux(base); const nChunks=init['pilotage/meta'].n;
 ok(nChunks>=8,'état de référence en plusieurs morceaux ('+nChunks+')');
 const petitLocal=JSON.stringify({tasks:[],missions:[{id:'MI-new',client:'',projet:'',typeMissionId:''}]});

 for(const w of [1100,820,390]){
  /* ===== A. cas de l'incident : chargement lent, état local minuscule, sauvegarde automatique pendant le chargement ===== */
  { const p=await b.newPage({viewport:{width:w,height:900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
   await p.addInitScript(DOUBLE,{init,delay:2500,local:petitLocal}); await p.goto(URL_); await p.waitForTimeout(1800);
   let r=await p.evaluate(()=>({ecrits:window.__S.ops.filter(o=>o[0]==='set').length,n:window.__S.m.get('pilotage/meta').n,size:window.__S.m.get('pilotage/meta').size}));
   ok(r.ecrits===0&&r.n===nChunks,w+' A : rien n’est écrit pendant le chargement ('+r.ecrits+' écriture(s))');
   await p.waitForTimeout(3500);
   r=await p.evaluate(()=>({modal:document.getElementById('modalBody').innerText.slice(0,200),n:window.__S.m.get('pilotage/meta').n,ts:window.__S.m.get('pilotage/meta').ts,ecrits:window.__S.ops.filter(o=>o[0]==='set'&&/pilotage\/p\d/.test(o[1])).length}));
   ok(r.n===nChunks&&r.ts==='2026-12-01T10:00:00.000Z'&&r.ecrits===0,w+' A : l’état en ligne est intact après chargement ('+r.n+' morceaux)');
   ok(/quelle version garder/i.test(r.modal),w+' A : l’utilisateur choisit (version en ligne ou cet appareil) : '+r.modal.slice(0,60));
   /* choix « utiliser la version en ligne » */
   await p.evaluate(()=>{ closeModal(); window._sbAdopt(); }); await p.waitForTimeout(600);
   r=await p.evaluate(()=>({t:state.tasks.length,m:state.missions.length}));
   ok(r.t===700&&r.m===3,w+' A : version en ligne adoptée ('+r.t+' ouvrages, '+r.m+' missions)');
   ok(errs.length===0,w+' A : aucune erreur de page '+errs.slice(0,2).join('|')); await p.close(); }

  /* ===== B. avertissement de forte baisse, puis choix ===== */
  { const p=await b.newPage({viewport:{width:w,height:900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
   await p.addInitScript(DOUBLE,{init}); await p.goto(URL_); await p.waitForTimeout(3500); await p.evaluate(()=>{ if(/quelle version/i.test(document.getElementById('modalBody').innerText)){ closeModal(); window._sbAdopt(); } }); await p.waitForTimeout(800);
   let r=await p.evaluate(()=>({t:state.tasks.length,sync:(document.getElementById('syncStatus')||{}).dataset&&document.getElementById('syncStatus').dataset.kind}));
   ok(r.t===700,w+' B : projet chargé ('+r.t+' ouvrages)');
   await p.evaluate(()=>{ state.tasks=state.tasks.slice(0,5); state.missions=[]; persist(); }); await p.waitForTimeout(2500);
   r=await p.evaluate(()=>({modal:document.getElementById('modalBody').innerText,btns:[...document.querySelectorAll('#modalBody [data-pa]')].map(x=>x.textContent.trim()),h:[...document.querySelectorAll('#modalBody [data-pa]:not([data-pa=fermer])')].map(x=>Math.round(x.getBoundingClientRect().height)),n:window.__S.m.get('pilotage/meta').n,ecrits:window.__S.ops.filter(o=>o[0]==='set'&&/pilotage\/p\d/.test(o[1])).length,hold:typeof sbHold!=='undefined'&&sbHold,scroll:document.documentElement.scrollWidth-innerWidth}));
   ok(/Cette sauvegarde supprimerait beaucoup de données : vérifiez avant de continuer/.test(r.modal),w+' B : avertissement affiché');
   ok(r.btns.indexOf('Garder l’état actuel')>=0&&r.btns.indexOf('Envoyer quand même')>=0,w+' B : les deux choix '+r.btns.join('|'));
   ok(r.n===nChunks&&r.ecrits===0&&r.hold,w+' B : sauvegarde en attente, rien écrasé');
   ok(r.h.every(x=>x>=44),w+' B : boutons ≥ 44 px '+r.h.join(',')); ok(r.scroll<=0,w+' B : pas de défilement horizontal');
   await p.evaluate(()=>{ document.querySelector('#modalBody [data-pa="garder-ligne"]').click(); }); await p.waitForTimeout(1200);
   r=await p.evaluate(()=>({t:state.tasks.length,m:state.missions.length,n:window.__S.m.get('pilotage/meta').n}));
   ok(r.t===700&&r.m===3&&r.n===nChunks,w+' B : « Garder l’état actuel » rend les données en ligne ('+r.t+'/'+r.m+')');
   /* envoi volontaire */
   await p.evaluate(()=>{ state.tasks=state.tasks.slice(0,5); persist(); }); await p.waitForTimeout(2500);
   await p.evaluate(()=>{ document.querySelector('#modalBody [data-pa="envoyer"]').click(); }); await p.waitForTimeout(2500);
   r=await p.evaluate(async()=>{ const P=await sbProt(); const v=await P.versions(); return {v:v.map(x=>x.motif),n:window.__S.m.get('pilotage/meta').n,size:window.__S.m.get('pilotage/meta').size}; });
   ok(r.v.indexOf('avant-reduction')>=0&&r.size<200000,w+' B : envoi volontaire fait, copie de l’état précédent gardée ('+r.v.join(',')+')');
   /* versions précédentes : écran, flèche, restauration */
   await p.evaluate(()=>window.protVersionsOuvrir()); await p.waitForSelector('.prot-r',{timeout:5000});
   r=await p.evaluate(()=>({rows:document.querySelectorAll('.prot-r').length,h:Math.round(document.querySelector('[data-pv-t]').getBoundingClientRect().height),exp:document.querySelector('[data-pv-t]').getAttribute('aria-expanded'),oeil:/👁/.test(document.getElementById('modalBody').innerHTML),scroll:document.documentElement.scrollWidth-innerWidth}));
   ok(r.rows>=1&&r.h>=44&&r.exp==='false'&&!r.oeil,w+' B : liste simple, flèche ≥ 44 px, pas d’œil');
   await p.click('[data-pv-t]'); await p.waitForTimeout(700);
   r=await p.evaluate(()=>({txt:document.querySelector('.prot-b').innerText,exp:document.querySelector('[data-pv-t]').getAttribute('aria-expanded'),bt:[...document.querySelectorAll('.prot-b button')].map(x=>x.textContent)}));
   ok(r.exp==='true'&&/DIAWARTOULLAH/.test(r.txt)&&r.bt.indexOf('Restaurer cette version')>=0,w+' B : aperçu (missions) et bouton Restaurer : '+r.txt.replace(/\n/g,' ').slice(0,90));
   await p.evaluate(()=>{ const bt=[...document.querySelectorAll('.prot-b button')].find(x=>/Restaurer/.test(x.textContent)); bt.click(); }); await p.waitForTimeout(400);
   await p.evaluate(()=>{ document.getElementById('miniPromptOkBtn').click(); }); await p.waitForTimeout(2500);
   r=await p.evaluate(async()=>{ const P=await sbProt(); const v=await P.versions(); const st=JSON.parse((await P.pull()).str); return {t:st.tasks.length,m:st.missions.length,motifs:v.map(x=>x.motif),rech:!!window.__rechargé}; });
   ok(r.t===700&&r.m===3,w+' B : version restaurée en ligne ('+r.t+' ouvrages, '+r.m+' missions)'); ok(r.motifs.indexOf('avant-restauration')>=0,w+' B : état actuel archivé avant restauration'); ok(r.rech,w+' B : l’application se recharge');
   ok(errs.length===0,w+' B : aucune erreur de page '+errs.slice(0,2).join('|')); await p.close(); }

  /* ===== C. suppression d'une mission : confirmation, choix, corbeille, restauration ===== */
  { const p=await b.newPage({viewport:{width:w,height:900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
   await p.addInitScript(DOUBLE,{init}); await p.goto(URL_); await p.waitForTimeout(3500); await p.evaluate(()=>{ if(/quelle version/i.test(document.getElementById('modalBody').innerText)){ closeModal(); window._sbAdopt(); } }); await p.waitForTimeout(800);
   await p.evaluate(()=>{ showPage('missions'); beMissionsRender(); }); await p.waitForTimeout(400);
   let r=await p.evaluate(()=>({rows:document.querySelectorAll('.be-row[data-id]').length,del:document.querySelectorAll('[data-be-del]').length,h:Math.round(document.querySelector('[data-be-del]').getBoundingClientRect().height),w:Math.round(document.querySelector('[data-be-del]').getBoundingClientRect().width),scroll:document.documentElement.scrollWidth-innerWidth,corb:!!document.querySelector('[data-pcb-t]')}));
   ok(r.rows===3&&r.del===3,w+' C : un bouton Supprimer par mission ('+r.del+')'); ok(r.h>=44&&r.w>=44,w+' C : cible tactile ≥ 44 px ('+r.w+'x'+r.h+')'); ok(r.scroll<=0,w+' C : pas de défilement horizontal'); ok(!r.corb,w+' C : pas de corbeille tant qu’elle est vide');
   /* 1. mission « garder les ouvrages » */
   await p.evaluate(()=>{ document.querySelector('.be-row[data-id="MI-a"] [data-be-del]').click(); }); await p.waitForTimeout(300);
   r=await p.evaluate(()=>({txt:document.getElementById('modalBody').innerText,garder:document.querySelector('input[name=pmo][value=garder]').checked,sup:document.querySelector('input[name=pmo][value=supprimer]').disabled,exist:state.missions.length}));
   ok(/Supprimer la mission « DIAWARTOULLAH » \?/.test(r.txt)&&r.garder&&r.sup&&r.exist===3,w+' C : confirmation simple, défaut « garder les ouvrages », « supprimer aussi » grisé car projet partagé : '+r.txt.slice(0,70).replace(/\n/g,' '));
   await p.evaluate(()=>{ document.getElementById('pmoGo').click(); }); await p.waitForTimeout(2200);
   r=await p.evaluate(async()=>{ const P=await sbProt(); const v=await P.versions(); return {m:state.missions.map(x=>x.id),corb:(state.corbeilleMissions||[]).length,t:state.tasks.length,v:v.map(x=>x.motif),sec:!!document.querySelector('[data-pcb-t]'),txt:(document.querySelector('[data-pcb-t]')||{innerText:''}).innerText}; });
   ok(r.m.join()==='MI-b,MI-c'&&r.corb===1&&r.t===700,w+' C : mission dans la corbeille, ouvrages gardés'); ok(r.v.indexOf('avant-suppression')>=0,w+' C : version de sécurité créée avant ('+r.v.join(',')+')'); ok(/Missions supprimées \(1\)/.test(r.txt),w+' C : section « Missions supprimées (1) »');
   /* 2. mission avec ses ouvrages (projet Pia partagé avec MI-c : option désactivée), puis MI-c sans partage */
   await p.evaluate(()=>{ document.querySelector('.be-row[data-id="MI-b"] [data-be-del]').click(); }); await p.waitForTimeout(300);
   r=await p.evaluate(()=>({sup:document.querySelector('input[name=pmo][value=supprimer]').disabled,txt:document.getElementById('modalBody').innerText}));
   ok(r.sup===false&&/Les supprimer aussi \(\d+\)/.test(r.txt),w+' C : choix « Les supprimer aussi » proposé : '+(r.txt.match(/Les supprimer aussi[^\n]*/)||[''])[0]);
   await p.evaluate(()=>{ document.querySelector('input[name=pmo][value=supprimer]').click(); document.getElementById('pmoGo').click(); }); await p.waitForTimeout(2200);
   r=await p.evaluate(()=>({t:state.tasks.length,docs:(state.documents||[]).length,corb:state.corbeilleMissions.map(e=>[e.mission.id,e.taches.length])}));
   ok(r.t===700-697&&r.corb[0][0]==='MI-b'&&r.corb[0][1]===697,w+' C : ouvrages de la mission partis avec elle, gardés dans la corbeille ('+r.t+' restent)');
   /* le compte de la corbeille évite l'alerte de forte baisse : la sauvegarde part */
   await p.waitForTimeout(1800);
   r=await p.evaluate(()=>({hold:typeof sbHold!=='undefined'&&sbHold,modal:document.getElementById('overlay').classList.contains('open')&&/beaucoup de données/.test(document.getElementById('modalBody').innerText)}));
   ok(!r.hold&&!r.modal,w+' C : suppression propre = pas d’alerte de forte baisse');
   /* 3. restauration */
   await p.evaluate(()=>{ beMissionsRender(); }); await p.waitForTimeout(200);
   r=await p.evaluate(()=>{ const t=document.querySelector('[data-pcb-t]'); const o0=t.getAttribute('aria-expanded'); t.click(); const o1=t.getAttribute('aria-expanded'); return {o0,o1,h:Math.round(t.getBoundingClientRect().height),bts:[...document.querySelectorAll('.pcb-row [data-pcb-a]')].map(x=>x.textContent.trim()),hb:[...document.querySelectorAll('.pcb-row [data-pcb-a]')].map(x=>Math.round(x.getBoundingClientRect().height)),scroll:document.documentElement.scrollWidth-innerWidth}; });
   ok(r.o0==='false'&&r.o1==='true'&&r.h>=44,w+' C : la corbeille se déplie par une flèche'); ok(r.bts.indexOf('Restaurer')>=0&&r.bts.indexOf('Supprimer définitivement')>=0&&r.hb.every(x=>x>=44),w+' C : Restaurer / Supprimer définitivement ('+r.bts.join('|')+')'); ok(r.scroll<=0,w+' C : corbeille sans défilement horizontal');
   await p.evaluate(()=>{ document.querySelector('.pcb-row[data-id] [data-pcb-a="rest"]').click(); }); await p.waitForTimeout(300);
   r=await p.evaluate(()=>({m:state.missions.map(x=>x.id).sort().join(),t:state.tasks.length,corb:state.corbeilleMissions.length}));
   ok(r.t===700&&r.m.indexOf('MI-b')>=0&&r.corb===1,w+' C : restauration : mission et ouvrages de retour ('+r.t+' ouvrages)');
   /* 4. suppression définitive + purge à 30 jours */
   await p.evaluate(()=>{ document.querySelector('.pcb-row[data-id] [data-pcb-a="effacer"]').click(); }); await p.waitForTimeout(300);
   await p.evaluate(()=>{ document.getElementById('miniPromptOkBtn').click(); }); await p.waitForTimeout(1800);
   r=await p.evaluate(()=>({corb:state.corbeilleMissions.length,m:state.missions.length}));
   ok(r.corb===0,w+' C : suppression définitive après confirmation');
   await p.evaluate(()=>{ state.corbeilleMissions=[{id:'CB-old',supprimeLe:new Date(Date.now()-31*864e5).toISOString(),mission:{id:'MI-z',client:'Ancienne'},taches:[],documents:[]},{id:'CB-new',supprimeLe:new Date().toISOString(),mission:{id:'MI-y',client:'Récente'},taches:[],documents:[]}]; beMissionsRender(); });
   r=await p.evaluate(()=>state.corbeilleMissions.map(e=>e.id).join()); ok(r==='CB-new',w+' C : au-delà de 30 jours, la mission quitte la corbeille ('+r+')');
   /* modifier (crayon) : ouverture, annulation, enregistrement, rien de perdu */
   await p.evaluate(()=>{ closeModal(); beMissionsRender(); }); await p.waitForTimeout(200);
   r=await p.evaluate(()=>{ const e=document.querySelector('.be-row[data-id="MI-c"] [data-be-ed]'), d=document.querySelector('.be-row[data-id="MI-c"] [data-be-del]'), a=e.getBoundingClientRect(), c=d.getBoundingClientRect(); return {h:Math.round(a.height),w:Math.round(a.width),meme:Math.abs(a.top-c.top)<2,bord:getComputedStyle(e).borderTopColor,scroll:document.documentElement.scrollWidth-innerWidth}; });
   ok(r.h>=44&&r.w>=44&&r.meme&&r.scroll<=0,w+' C : crayon ≥ 44 px, aligné avec Supprimer, sans défilement horizontal');
   await p.evaluate(()=>{ state.projetsMission=[{id:'PJM1',nom:'Pia'}]; state.missions.find(m=>m.id==='MI-c').ouvrages=[{id:'OX'}]; document.querySelector('.be-row[data-id="MI-c"] [data-be-ed]').click(); }); await p.waitForTimeout(300);
   r=await p.evaluate(()=>({champs:['be-m-a','be-m-t','be-m-p','be-m-c','be-m-d','be-m-ia','be-m-desc'].map(i=>!!document.getElementById(i)),bts:[...document.querySelectorAll('#modalBody .modal-actions button')].map(x=>x.textContent.trim())}));
   ok(r.champs.every(Boolean),w+' C : fenêtre de modification (client, type, projet, dates, assistant IA, description)'); ok(r.bts.indexOf('Enregistrer')>=0&&r.bts.indexOf('Annuler')>=0&&r.bts.length<=3,w+' C : Enregistrer / Annuler ('+r.bts.join('|')+')');
   await p.evaluate(()=>{ document.getElementById('be-m-a').value='Nom changé puis annulé'; [...document.querySelectorAll('#modalBody .modal-actions button')].find(x=>x.textContent==='Annuler').click(); }); await p.waitForTimeout(200);
   r=await p.evaluate(()=>state.missions.find(m=>m.id==='MI-c').client); ok(r==='Client C',w+' C : annuler ne change rien');
   await p.evaluate(()=>{ beMissionEdit(state.missions.find(m=>m.id==='MI-c'),true); document.getElementById('be-m-a').value='Client C modifié'; document.getElementById('be-m-desc').value='Une note'; beMissionSave('MI-c'); }); await p.waitForTimeout(2500);
   r=await p.evaluate(async()=>{ const m=state.missions.find(x=>x.id==='MI-c'); const v=await (await sbProt()).versions(); return {c:m.client,d:m.description,o:m.ouvrages.length,mod:!!m.modifieLe,t:state.tasks.length,docs:(state.documents||[]).length,txt:document.getElementById('modalBody').innerText,v:v.map(x=>x.motif)}; });
   ok(r.c==='Client C modifié'&&r.d==='Une note'&&r.o===1&&r.t===700&&r.docs>=1,w+' C : modification enregistrée, ouvrages et documents intacts'); ok(r.mod&&/Modifiée le/.test(r.txt),w+' C : « modifiée le » affiché'); ok(r.v.indexOf('avant-modification')>=0,w+' C : version archivée avant la modification ('+r.v.join(',')+')');
   /* fiche d'une mission non dimensionnement : bouton Supprimer aussi dans la fiche */
   await p.evaluate(()=>{ closeModal(); beMissionEdit(state.missions.find(m=>m.id==='MI-c')); }); await p.waitForTimeout(300);
   r=await p.evaluate(()=>[...document.querySelectorAll('#modalBody .modal-actions button')].map(x=>x.textContent.trim()));
   ok(r.indexOf('Supprimer')>=0&&r.length<=3,w+' C : bouton Supprimer sur la page de la mission ('+r.join('|')+')');
   ok(errs.length===0,w+' C : aucune erreur de page '+errs.slice(0,2).join('|')); await p.close(); }

  /* ===== D. récupération depuis des morceaux isolés (incident) ===== */
  { const p=await b.newPage({viewport:{width:w,height:900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
   const inc=Object.assign({},init); const petit=JSON.stringify({tasks:[],missions:[{id:'MI-new',client:'',typeMissionId:''}]}); inc['pilotage/p0']={s:petit}; inc['pilotage/meta']={n:1,ts:'2026-12-01T15:38:00.000Z',size:petit.length};
   await p.addInitScript(DOUBLE,{init:inc}); await p.goto(URL_); await p.waitForTimeout(3800); await p.evaluate(()=>{ if(/quelle version/i.test(document.getElementById('modalBody').innerText)){ closeModal(); window._sbAdopt(); } }); await p.waitForTimeout(2500);
   let r=await p.evaluate(()=>({modal:document.getElementById('modalBody').innerText.slice(0,200),m:state.missions.length,ecr:window.__S.ops.filter(o=>o[0]==='set'&&/^pilotage\/p\d/.test(o[1])).length}));
   ok(/état précédent retrouvées/.test(r.modal),w+' D : l’administrateur est prévenu : '+r.modal.slice(0,60).replace(/\n/g,' '));
   await p.evaluate(()=>{ document.getElementById('prLive').click(); }); await p.waitForSelector('#prGo',{timeout:5000});
   r=await p.evaluate(()=>({txt:document.getElementById('modalBody').innerText,scroll:document.documentElement.scrollWidth-innerWidth,h:Math.round(document.getElementById('prGo').getBoundingClientRect().height)}));
   ok(/Missions : \d/.test(r.txt)&&/Ouvrages : \d+/.test(r.txt),w+' D : ce qui est lisible est listé'); ok(r.h>=44&&r.scroll<=0,w+' D : cible ≥ 44 px, sans défilement horizontal');
   const avant=await p.evaluate(()=>state.missions.length); ok(avant===1,w+' D : rien n’est remis tant que ce n’est pas validé');
   await p.evaluate(()=>{ document.getElementById('prGo').click(); }); await p.waitForTimeout(500);
   r=await p.evaluate(()=>({m:state.missions.map(x=>x.client).join('|'),t:state.tasks.length}));
   ok(/DIAWARTOULLAH/.test(r.m)&&r.t>0,w+' D : après validation, la mission perdue et ses ouvrages sont de retour ('+r.m+', '+r.t+' ouvrages)');
   ok(errs.length===0,w+' D : aucune erreur de page '+errs.slice(0,2).join('|')); await p.close(); }
 }
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
