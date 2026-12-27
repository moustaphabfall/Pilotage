/* Architecture des données, étape 1a + 2 + 3 : relectures déclenchées (plus de relecture périodique), voyant d'état + journal, copies de secours.
   Faux serveur en mémoire seulement (tests/_faux-serveur.js) : AUCUNE écriture dans la base en ligne.
   Lancer : node tests/archi-etape-1.e2e.js   (playwright + chromium)   Variables : SHOTS=dossier des captures ; RACINE_AVANT=1 pour mesurer seulement les lectures du code de production (comparaison avant/après) */
const {chromium}=require('playwright'); const S=require('./_faux-serveur.js'); const fs=require('fs'), path=require('path');
const SHOTS=process.env.SHOTS||'/tmp/claude-0/-home-user/ed90c2ff-9e48-574e-ae4a-b9bb201904e9/scratchpad/shots'; try{ fs.mkdirSync(SHOTS,{recursive:true}); }catch(e){}
let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } else console.log('ok : '+m); };
const err=C=>C.m.erreurs.filter(x=>!/reading 'update'/.test(x));   /* « r.update » : événement de visibilité simulé alors que le service worker est bloqué par le test */
const att=ms=>new Promise(r=>setTimeout(r,ms));
async function jusque(f,ms){ const t0=Date.now(); while(Date.now()-t0<ms){ if(await f()) return true; await att(250); } return false; }
/* compteur de requêtes de LECTURE (docs, select) reçues par le faux serveur */
function compter(base){ base.panne=false; base.lectures=0; base.lecturesMeta=0; const o=base.requete; base.requete=function(u,q){ if(base.panne) throw new Error('panne simulée du serveur'); if(q&&q.table==='docs'&&q.op==='select'){ base.lectures++; if(q.eq&&q.eq.path==='pilotage/meta') base.lecturesMeta++; } return o.call(base,u,q); }; }
async function ctxDe(b,w,h,opt){ const ctx=await b.newContext({viewport:{width:w,height:h},serviceWorkers:'block'}); if(opt&&opt.clock) await ctx.clock.install({time:Date.now()}); return ctx; }
async function demarrer(b,url,w,h,opt){ const base=S.creerBase(); const W=await S.ouvrirClient(b,base,url,'A'); await att(7000); await W.ctx.close(); compter(base); const ctx=await ctxDe(b,w||1100,h||800,opt); const C=await S.ouvrirClient(b,base,url,'A',{ctx}); await jusque(()=>C.page.evaluate(()=>{ const s=document.getElementById('syncStatus'); return s&&s.dataset.kind==='ok'; }),20000); await att(1500); C.base=base; return C; }
/* une modification distante : état normalisé de la page, une tâche changée, nouvelle version en ligne, SANS annonce (pas de diffusion) */
async function modifDistante(C,txt){ const e=JSON.parse(await C.page.evaluate(()=>lightJSON(state))); e.tasks[0].quoi=txt; const str=JSON.stringify(e); C.base.poser('pilotage/p0',{s:str},'ub'); C.base.poser('pilotage/meta',{n:1,ts:new Date(Date.now()+5000).toISOString(),size:str.length,v:2},'ub'); }
const quoi=C=>C.page.evaluate(()=>state.tasks[0].quoi);
const pill=C=>C.page.evaluate(()=>{ const s=document.getElementById('syncStatus'); return {t:s.textContent.replace(/^[●◐○]\s*/,'').trim(),k:s.dataset.kind,e:s.dataset.etat,vis:getComputedStyle(s).display!=='none'}; });
const modif=(C,t)=>C.page.evaluate(x=>{ state.tasks[0].quoi=x; persist(); if(typeof scheduleSupabaseSync==='function') scheduleSupabaseSync(); },t);
const idbCopies=C=>C.page.evaluate(()=>new Promise(res=>{ try{ const r=indexedDB.open('bina-secours-P1'); r.onerror=()=>res(null); r.onsuccess=()=>{ const db=r.result; if(!db.objectStoreNames.contains('copies')){ db.close(); return res([]); } const q=db.transaction('copies').objectStore('copies').getAll(); q.onsuccess=()=>{ const a=q.result.sort((x,y)=>x.id-y.id).map(c=>({id:c.id,n:c.n,quoi:(JSON.parse(c.str).tasks||[])[0].quoi})); db.close(); res(a); }; q.onerror=()=>res(null); }; }catch(e){ res(null); } }));

(async()=>{
 const {srv,url}=await S.serveur(); const b=await chromium.launch({args:['--no-sandbox']}); const t0=Date.now();

 /* ===== (a) plus aucune relecture périodique ===== */
 let C=await demarrer(b,url,1100,800); let base=C.base; await att(12000);   /* lecture du résumé du chantier, 10 s après le chargement : partie du chargement */
 ok(base.lectures>=1,'à l’ouverture : l’application lit la version en ligne ('+base.lectures+' requête(s) de lecture)');
 const lOuv=base.lectures; await att(60000);
 const l60=base.lectures-lOuv; console.log('MESURE après : lectures en 60 s d’inactivité = '+l60);
 ok(l60===0,'60 s d’inactivité : zéro requête de lecture ('+l60+')');
 await C.page.evaluate(()=>{ const i=document.createElement('input'); i.id='testSaisie'; i.style.cssText='position:fixed;left:10px;top:10px;width:200px;z-index:99999'; document.body.appendChild(i); i.focus(); });
 const lS=base.lectures; for(let i=0;i<100;i++){ await C.page.keyboard.type('a'); await att(300); }
 const l30=base.lectures-lS; console.log('MESURE après : lectures pendant 30 s de saisie = '+l30);
 ok(l30===0,'saisie longue de 30 s : zéro requête de lecture ('+l30+')');
 await C.page.evaluate(()=>{ document.getElementById('testSaisie').remove(); });
 ok(!err(C).length,'aucune erreur de page '+C.m.erreurs.slice(0,2).join('|'));

 /* ===== (b) + (c) déclencheurs, et modification distante vue après le déclencheur seulement ===== */
 const jr=()=>C.page.evaluate(()=>JSON.parse(localStorage.getItem('pilotage_sync_journal')||'[]').map(e=>e.k));
 ok((await jr()).includes('lecture-ouverture'),'journal : lecture à l’ouverture notée');
 /* retour du réseau */
 await modifDistante(C,'Distant réseau'); await att(6000);
 ok((await quoi(C))!=='Distant réseau','modification distante : pas vue avant un déclencheur');
 let lr=base.lectures; await C.ctx.setOffline(true); await att(1500); const penda=await pill(C); await C.ctx.setOffline(false);
 ok(await jusque(async()=>(await quoi(C))==='Distant réseau',15000),'retour du réseau : relecture, la modification distante est vue');
 ok(base.lectures>lr,'retour du réseau : au moins une requête de lecture');
 ok(penda.t==='Hors ligne'&&penda.e==='hors'&&penda.vis,'voyant : « Hors ligne » quand le réseau est coupé ('+penda.t+')');
 /* retour de l'onglet */
 await modifDistante(C,'Distant onglet'); await att(6000);
 ok((await quoi(C))!=='Distant onglet','modification distante (2) : pas vue avant un déclencheur');
 await C.page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
 ok(await jusque(async()=>(await quoi(C))==='Distant onglet',15000),'retour de l’onglet : relecture, la modification distante est vue');
 /* changement du stockage local (autre onglet) */
 await modifDistante(C,'Distant stockage'); await att(6000);
 ok((await quoi(C))!=='Distant stockage','modification distante (3) : pas vue avant un déclencheur');
 await C.page.evaluate(()=>window.dispatchEvent(new StorageEvent('storage',{key:'pilotage_state'})));
 ok(await jusque(async()=>(await quoi(C))==='Distant stockage',20000),'changement du stockage local : relecture, la modification distante est vue');
 /* hors du déclencheur : un événement de stockage sur une autre clé ne lit rien */
 let lx=base.lectures; await C.page.evaluate(()=>window.dispatchEvent(new StorageEvent('storage',{key:'autre_cle'}))); await att(6000);
 ok(base.lectures===lx,'un autre changement de stockage (autre clé) ne déclenche aucune lecture');
 /* point d'accroche pour 1b */
 await modifDistante(C,'Distant accroche'); await att(1000);
 ok(typeof await C.page.evaluate(()=>typeof window.declencherRelecture)==='string'&&(await C.page.evaluate(()=>typeof window.declencherRelecture))==='function','point d’accroche declencherRelecture(raison) présent');
 await C.page.evaluate(()=>window.declencherRelecture('en-ligne'));
 ok(await jusque(async()=>(await quoi(C))==='Distant accroche',15000),'declencherRelecture(\'en-ligne\') relit et affiche la modification');
 /* jamais pendant une saisie : champ actif => attente */
 await modifDistante(C,'Distant saisie');
 await C.page.evaluate(()=>{ const i=document.createElement('input'); i.id='testSaisie'; i.style.cssText='position:fixed;left:10px;top:10px;width:200px;z-index:99999'; document.body.appendChild(i); i.focus(); i.value='brouillon'; });
 await C.page.evaluate(()=>window.declencherRelecture('onglet')); await att(7000);
 const pe=await C.page.evaluate(()=>({v:document.getElementById('testSaisie').value,q:state.tasks[0].quoi}));
 ok(pe.v==='brouillon'&&pe.q!=='Distant saisie','saisie active : aucune relecture ni écrasement');
 await C.page.evaluate(()=>{ document.getElementById('testSaisie').blur(); document.getElementById('testSaisie').remove(); });
 ok(await jusque(async()=>(await quoi(C))==='Distant saisie',15000),'la saisie terminée : la relecture en attente part');
 /* validation : taper sans valider = rien ; valider = un seul déclenchement (raison « validation ») */
 await C.page.evaluate(()=>{ window.__decl=[]; const o=window.declencherRelecture; window.declencherRelecture=function(r){ window.__decl.push(r); return o.apply(this,arguments); }; const i=document.createElement('input'); i.id='testSaisie'; i.style.cssText='position:fixed;left:10px;top:10px;width:200px;z-index:99999'; document.body.appendChild(i); i.focus(); });
 const lV=base.lectures; for(let i=0;i<100;i++){ await C.page.keyboard.type('b'); await att(300); }
 ok(base.lectures===lV&&(await C.page.evaluate(()=>window.__decl.length))===0,'30 s de frappe sans valider : zéro lecture, zéro déclenchement');
 await C.page.evaluate(()=>{ document.getElementById('testSaisie').remove(); state.tasks[1].quoi='Validé A'; persist(); });
 await att(400); await C.page.evaluate(()=>{ state.tasks[1].quoi='Validé B'; persist(); });
 await att(7000);
 const dv=await C.page.evaluate(()=>window.__decl.filter(x=>x==='validation').length);
 ok(dv===1,'deux validations rapprochées : un seul déclenchement « validation » ('+dv+')');
 ok(!err(C).length,'(b)(c) aucune erreur de page '+C.m.erreurs.slice(0,3).join('|'));
 await C.ctx.close();

 /* ===== (d) voyant d'état, bandeau après 60 s (horloge simulée), journal sans donnée personnelle ===== */
 C=await demarrer(b,url,390,844,{clock:true}); base=C.base;
 let p=await pill(C); ok(p.t==='Synchronisé'&&p.e==='synchro','voyant : « Synchronisé » ('+p.t+')');
 const clip=async(f)=>{ await C.page.screenshot({path:path.join(SHOTS,f),clip:{x:0,y:844-120,width:390,height:120}}); return path.join(SHOTS,f); };
 const s1=await clip('_v1.png');
 await modif(C,'Saisie en attente'); await C.page.clock.runFor(900); p=await pill(C);
 ok(p.t==='En attente'&&p.e==='attente','voyant : « En attente » après une saisie non envoyée ('+p.t+')');
 const s2=await clip('_v2.png');
 await C.page.clock.runFor(5000); await jusque(async()=>(await pill(C)).e==='synchro',15000);
 /* hors ligne + saisie : le bandeau apparaît après 60 s */
 await C.ctx.setOffline(true); base.panne=true; await C.page.clock.runFor(500); await modif(C,'Saisie hors ligne'); await C.page.clock.runFor(4000); await att(500); await C.page.clock.runFor(4000);
 p=await pill(C); ok(p.t==='Hors ligne'&&p.e==='hors'&&p.vis,'voyant : « Hors ligne » ('+p.t+', visible '+p.vis+')');
 const s3=await clip('_v3.png');
 ok(!(await C.page.$('#syncAttBar')),'bandeau : absent avant 60 s');
 await C.page.clock.fastForward(30000); ok(!(await C.page.$('#syncAttBar')),'bandeau : toujours absent à 30 s');
 await C.page.clock.fastForward(32000); await att(300);
 const bt=await C.page.evaluate(()=>{ const x=document.getElementById('syncAttBar'); return x?x.innerText.replace(/\s+/g,' '):''; });
 ok(/En attente depuis plus d’une minute/.test(bt),'bandeau : « En attente depuis plus d’une minute » après 60 s ('+bt+')');
 await C.page.screenshot({path:path.join(SHOTS,'archi-bandeau-390.png')});
 /* assemblage des trois états */
 { const pg=await b.newPage({viewport:{width:390,height:400}}); const im=f=>'data:image/png;base64,'+fs.readFileSync(f).toString('base64'); await pg.setContent('<body style="margin:0;background:#888"><img style="display:block;width:390px;margin:0 0 10px" src="'+im(s1)+'"><img style="display:block;width:390px;margin:0 0 10px" src="'+im(s2)+'"><img style="display:block;width:390px" src="'+im(s3)+'"></body>'); await pg.screenshot({path:path.join(SHOTS,'archi-voyant-390.png'),fullPage:true}); await pg.close(); [s1,s2,s3].forEach(f=>{ try{ fs.unlinkSync(f); }catch(e){} }); }
 /* retour du réseau : envoi, le bandeau disparaît */
 await C.ctx.setOffline(false); base.panne=false; await C.page.clock.runFor(8000); await jusque(async()=>(await pill(C)).e==='synchro',25000);
 ok(!(await C.page.$('#syncAttBar'))&&(await pill(C)).t==='Synchronisé','retour du réseau : saisie envoyée, bandeau disparu, « Synchronisé »');
 /* journal : jamais de donnée personnelle */
 await C.page.evaluate(()=>{ state.tasks[0].quoi='SECRET-Dupont-Jean'; state.tasks[0].client='SECRET-Dupont-Jean'; persist(); scheduleSupabaseSync(); });
 await C.page.clock.runFor(6000); await jusque(async()=>(await pill(C)).e==='synchro',15000);
 await C.page.click('#syncStatus'); await att(400);
 const J0=await C.page.evaluate(()=>document.getElementById('modalBody').innerText); await C.page.click('#modalBody .modal-actions button'); await C.page.evaluate(()=>{ for(let i=0;i<60;i++) window.syncLog('lecture-rien',0); });
 await C.page.click('#syncStatus'); await att(400);
 const J=await C.page.evaluate(()=>({txt:document.getElementById('modalBody').innerText,raw:localStorage.getItem('pilotage_sync_journal'),n:JSON.parse(localStorage.getItem('pilotage_sync_journal')).length,cles:[...new Set(JSON.parse(localStorage.getItem('pilotage_sync_journal')).flatMap(e=>Object.keys(e)))].sort().join(','),fermer:[...document.querySelectorAll('#modalBody button')].some(x=>x.textContent.trim()==='Fermer'&&x.getBoundingClientRect().height>=44)}));
 ok(/Journal de synchronisation/.test(J0)&&/Envoi en ligne/.test(J0),'journal : fenêtre ouverte depuis la pastille, événements lisibles');
 ok(!/Dupont|SECRET/.test(J0+J.txt+J.raw),'journal : aucune donnée personnelle (ni dans la fenêtre ni dans le stockage)');
 ok(J.n<=50&&J.cles==='k,n,t','journal : 50 événements au plus ('+J.n+'), seulement nature / heure / nombre ('+J.cles+')');
 ok(J.fermer,'journal : bouton « Fermer » (≥ 44 px)');
 await C.page.screenshot({path:path.join(SHOTS,'archi-journal-390.png')});
 await C.page.click('#modalBody .modal-actions button'); await att(200);
 ok(await C.page.evaluate(()=>!document.getElementById('overlay').classList.contains('open')),'journal : « Fermer » ferme la fenêtre');
 ok(!err(C).length,'(d) aucune erreur de page '+C.m.erreurs.slice(0,2).join('|'));
 await C.ctx.close();

 /* ===== (e) copies de secours ===== */
 C=await demarrer(b,url,1180,800); base=C.base;
 const eclats=await jusque(async()=>true,10);
 for(let i=1;i<=7;i++){ await modif(C,'Version '+i); ok(await jusque(async()=>{ const m=base.meta(); return (await pill(C)).e==='synchro'&&!(await C.page.evaluate(()=>sbDirty())); },20000),'envoi '+i+' terminé'); await att(3300); }
 let cp=await idbCopies(C);
 ok(cp&&cp.length===5,'copies de secours : 5 gardées au plus ('+(cp&&cp.length)+')');
 ok(cp&&cp[cp.length-1].quoi==='Version 6','la plus récente est l’état en ligne remplacé juste avant ('+(cp&&cp[cp.length-1].quoi)+')');
 ok(cp&&cp[0].quoi==='Version 2','les plus anciennes sont supprimées au-delà de 5 ('+(cp&&cp[0].quoi)+')');
 /* fenêtre de restauration */
 await C.page.evaluate(()=>exportChoose()); await att(300);
 ok(await C.page.evaluate(()=>[...document.querySelectorAll('#modalBody button')].some(x=>/Restaurer une copie de secours/.test(x.textContent))),'fenêtre de sauvegarde : bouton « Restaurer une copie de secours »');
 await C.page.click('#secBtn'); await att(500);
 ok(await C.page.evaluate(()=>document.querySelectorAll('#secList li').length)===5,'fenêtre de restauration : 5 copies listées');
 await C.page.screenshot({path:path.join(SHOTS,'archi-secours-1180.png')});
 /* confirmation : Annuler ne change rien */
 await C.page.click('#secList li:first-child button'); await att(400);
 const conf=await C.page.evaluate(()=>{ const m=document.getElementById('miniPromptMsg'); const o=document.getElementById('miniPromptOverlay'); return {txt:m&&m.textContent,vis:o&&getComputedStyle(o).display!=='none'}; });
 ok(conf.vis&&/Restaurer la copie du/.test(conf.txt),'restauration : confirmation demandée ('+(conf.txt||'').slice(0,40)+'…)');
 await C.page.click('#miniPromptCancelBtn'); await att(300);
 ok((await quoi(C))==='Version 7','confirmation refusée : rien n’est changé');
 await C.page.click('#secList li:first-child button'); await att(400); await C.page.click('#miniPromptOkBtn'); await att(800);
 ok((await quoi(C))==='Version 6','confirmation acceptée : la copie est restaurée à l’écran ('+(await quoi(C))+')');
 const lEnv=await jusque(async()=>{ const d=base.docs.get('pilotage/p0'); return d&&/Version 6/.test(d.data.s||''); },25000);
 console.log('restauration renvoyée en ligne : '+lEnv);
 const jl=await C.page.evaluate(()=>JSON.parse(localStorage.getItem('pilotage_sync_journal')).map(e=>e.k));
 ok(jl.includes('copie-secours')&&jl.includes('restauration'),'journal : copie de secours et restauration notées');
 ok(!err(C).length,'(e) aucune erreur de page '+C.m.erreurs.slice(0,2).join('|'));
 await C.ctx.close();
 /* IndexedDB indisponible : aucune erreur, l'envoi continue */
 { const base3=S.creerBase(); const W=await S.ouvrirClient(b,base3,url,'A'); await att(7000); await W.ctx.close(); compter(base3);
   const ctx=await ctxDe(b,1100,800); await ctx.addInitScript(()=>{ try{ Object.defineProperty(window,'indexedDB',{value:{open(){ throw new Error('IndexedDB indisponible'); }},configurable:true}); }catch(e){} });
   const D=await S.ouvrirClient(b,base3,url,'A',{ctx}); await jusque(()=>D.page.evaluate(()=>{ const s=document.getElementById('syncStatus'); return s&&s.dataset.kind==='ok'; }),20000); await att(1500);
   const w0=base3.nbMeta(); await modif(D,'Sans IndexedDB');
   ok(await jusque(async()=>base3.nbMeta()>w0&&(await pill(D)).e==='synchro',20000),'IndexedDB indisponible : l’envoi en ligne a lieu quand même');
   const jd=await D.page.evaluate(()=>JSON.parse(localStorage.getItem('pilotage_sync_journal')).map(e=>e.k));
   ok(jd.includes('copie-secours-indispo'),'IndexedDB indisponible : journalisé');
   await D.page.evaluate(()=>exportChoose()); await D.page.click('#secBtn'); await att(400);
   ok(/pas disponibles/.test(await D.page.evaluate(()=>document.getElementById('modalBody').innerText)),'IndexedDB indisponible : message clair dans la fenêtre de restauration');
   ok(!err(D).length,'IndexedDB indisponible : aucune erreur de page '+D.m.erreurs.slice(0,2).join('|')); await ctx.close(); }

 /* ===== (f) largeurs ===== */
 for(const [w,h] of [[360,740],[390,844],[600,900],[820,1000],[1024,768],[1180,800],[844,390]]){
  const F=await demarrer(b,url,w,h); const r=await F.page.evaluate(async()=>{ const s=document.getElementById('syncStatus'), R=s.getBoundingClientRect(); const cx=R.left+R.width/2, ys=[R.top+3,R.bottom-3]; const touch=ys.every(y=>{ const e=document.elementFromPoint(cx,Math.min(innerHeight-1,Math.max(0,y))); return e===s; });
   const dim0=[document.documentElement.scrollWidth,document.documentElement.scrollHeight,Math.round(R.left),Math.round(R.top)];
   setSyncStatus('pending','Enregistrement…'); const R2=s.getBoundingClientRect(); const dim1=[document.documentElement.scrollWidth,document.documentElement.scrollHeight,Math.round(R2.left),Math.round(R2.top)];
   setSyncStatus('ko','📴 Hors connexion : modifications en attente'); const R3=s.getBoundingClientRect(); const dim2=[document.documentElement.scrollWidth,document.documentElement.scrollHeight,Math.round(R3.left),Math.round(R3.top)];
   setSyncStatus('ok','Synchronisé'); window.syncJournalOuvrir(); const mb=document.getElementById('modalBody').getBoundingClientRect(); const fb=[...document.querySelectorAll('#modalBody .modal-actions button')][0].getBoundingClientRect(); const dans=mb.left>=-1&&mb.right<=innerWidth+1; closeModal();
   window._sbAttenteMaj(false); const sd=sbDirty; document.body.insertAdjacentHTML('beforeend','<div id="syncAttBar" role="status"><span>En attente depuis plus d’une minute</span><button type="button">Fermer</button></div>'); const bb=document.getElementById('syncAttBar').getBoundingClientRect(), bf=document.querySelector('#syncAttBar button').getBoundingClientRect(); document.getElementById('syncAttBar').remove();
   return {touch:touch&&R.height>=44&&R.width>=44,w:R.width,h:R.height,dim0,dim1,dim2,dans,fh:fb.height,bandeauDans:bb.left>=0&&bb.right<=innerWidth&&bb.bottom<=innerHeight,bandeauH:bf.height,deborde:document.documentElement.scrollWidth>innerWidth}; });
  ok(r.touch,w+'×'+h+' : zone de toucher de la pastille ≥ 44 px (vérifiée autour)');
  ok(!r.deborde,w+'×'+h+' : aucun débordement horizontal');
  ok(r.dim0[0]===r.dim1[0]&&r.dim1[0]===r.dim2[0]&&r.dim0[1]===r.dim1[1]&&r.dim1[1]===r.dim2[1],w+'×'+h+' : pas de décalage de la mise en page entre les trois états ('+JSON.stringify([r.dim0,r.dim1,r.dim2])+')');
  ok(r.dans&&r.fh>=44,w+'×'+h+' : journal dans l’écran, « Fermer » ≥ 44 px ('+Math.round(r.fh)+')');
  ok(r.bandeauDans&&r.bandeauH>=44,w+'×'+h+' : bandeau dans l’écran, « Fermer » ≥ 44 px');
  ok(!err(F).length,w+'×'+h+' : aucune erreur de page'); await F.ctx.close();
 }
 await b.close(); srv.close(); console.log(n+' vérifications, '+bad+' échec(s), '+Math.round((Date.now()-t0)/1000)+' s'); process.exit(bad?1:0);
})().catch(e=>{ console.error('ERREUR',e); process.exit(2); });
