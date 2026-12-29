/* Stabilité à deux utilisateurs : deux clients simulés ouvrent le même projet avec un faux serveur en mémoire (aucun réseau réel).
   Vérifie : aucun rechargement de page dû à la synchronisation, re-rendus bornés, une modification visible une seule fois de l'autre côté,
   saisie en cours jamais écrasée, pas d'écriture inutile, et disjoncteur (pause + message simple) en cas de rafale.
   Lancer : node tests/stabilite-deux-utilisateurs.e2e.js   (playwright et chromium requis) */
const {chromium}=require('playwright'); const S=require('./_faux-serveur.js');
let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } else console.log('ok : '+m); };
const att=ms=>new Promise(r=>setTimeout(r,ms));
async function jusque(f,ms){ const t0=Date.now(); while(Date.now()-t0<ms){ if(await f()) return true; await att(300); } return false; }
(async()=>{
 const {srv,url}=await S.serveur(); const b=await chromium.launch({args:['--no-sandbox']});
 const base=S.creerBase(); const t0=Date.now();
 /* mise en route : un premier client ouvre le projet seul (le serveur reçoit l'état normalisé par l'application, comme en production), puis se ferme */
 const W=await S.ouvrirClient(b,base,url,'A'); await att(7000); await W.ctx.close();
 /* 1. les deux ouvrent en même temps et restent ouverts 30 s */
 const [A,B]=await Promise.all([S.ouvrirClient(b,base,url,'A'),S.ouvrirClient(b,base,url,'B')]);
 await att(8000); const w00=base.nbMeta(), rA00=A.m.rendus, rB00=B.m.rendus; await att(30000);
 ok(A.m.navs===1&&B.m.navs===1,'30 s à deux : aucun rechargement forcé (A '+A.m.navs+' chargement, B '+B.m.navs+')');
 ok(base.nbMeta()-w00<=1,'30 s à deux : écritures de version bornées ('+(base.nbMeta()-w00)+')');
 ok(A.m.rendus-rA00<=1&&B.m.rendus-rB00<=1,'30 s à deux : re-rendus bornés (A '+(A.m.rendus-rA00)+', B '+(B.m.rendus-rB00)+')');
 ok(!A.m.erreurs.length&&!B.m.erreurs.length,'aucune erreur de page '+A.m.erreurs.concat(B.m.erreurs).slice(0,2).join('|'));
 /* 2. A modifie : B le voit une seule fois, sans rechargement et sans réécrire */
 const w0=base.nbMeta(), rB0=B.m.rendus, rA0=A.m.rendus;
 await A.page.evaluate(()=>{ state.tasks[0].quoi='Modifié par Alice'; persist(); });
 const vu=await jusque(()=>B.page.evaluate(()=>state.tasks[0].quoi==='Modifié par Alice'),30000);
 ok(vu,'la modification de A apparaît chez B');
 await att(12000);
 ok(B.m.rendus-rB0<=1,'chez B : un seul re-rendu pour cette modification ('+(B.m.rendus-rB0)+')');
 ok(A.m.rendus-rA0<=1,'chez A : pas de re-rendu en retour ('+(A.m.rendus-rA0)+')');
 ok(base.nbMeta()-w0<=1,'une seule nouvelle version en ligne ('+(base.nbMeta()-w0)+') : B ne réécrit pas ce qu’il vient de recevoir');
 ok(A.m.navs===1&&B.m.navs===1,'toujours aucun rechargement après la modification');
 /* 3. saisie en cours chez B : jamais écrasée */
 await B.page.evaluate(()=>{ const i=document.createElement('input'); i.id='testSaisie'; document.body.appendChild(i); i.focus(); i.value='brouillon de Ibrahim'; });
 const rB1=B.m.rendus;
 await A.page.evaluate(()=>{ state.tasks[1].quoi='Deuxième modif Alice'; persist(); });
 await att(14000);
 const pend=await B.page.evaluate(()=>({v:document.getElementById('testSaisie')&&document.getElementById('testSaisie').value,q:state.tasks[1].quoi}));
 ok(pend.v==='brouillon de Ibrahim'&&B.m.rendus===rB1,'saisie en cours chez B : texte intact, écran non remplacé');
 await B.page.evaluate(()=>{ document.getElementById('testSaisie').blur(); });
 ok(await jusque(()=>B.page.evaluate(()=>state.tasks[1].quoi==='Deuxième modif Alice'),30000),'la saisie terminée, la modification de A arrive chez B');
 ok(A.m.navs===1&&B.m.navs===1,'aucun rechargement non plus dans ce cas');
 /* 4. même contenu réécrit par un autre (nouvelle version identique) : aucun re-rendu */
 const rB2=B.m.rendus; const meta=base.meta(); base.poser('pilotage/meta',Object.assign({},meta,{ts:new Date().toISOString()}),'ua'); base.diffuser('ua'); await att(12000);
 ok(B.m.rendus===rB2,'version « bumpée » sans changement de contenu : aucun re-rendu');
 await A.ctx.close(); await B.ctx.close();
 /* 5. disjoncteur : rafale de modifications distantes -> pause + message, jamais de rechargement */
 const base2=S.creerBase(); const W2=await S.ouvrirClient(b,base2,url,'A'); await att(7000); await W2.ctx.close(); const C=await S.ouvrirClient(b,base2,url,'B'); await att(7000);
 let appl=0; const etatC=JSON.parse(await C.page.evaluate(()=>lightJSON(state)));   /* états déjà normalisés : seule la tâche 0 change */
 for(let i=0;i<10;i++){ const e=JSON.parse(JSON.stringify(etatC)); e.tasks[0].quoi='Rafale '+i; const str=JSON.stringify(e); base2.poser('pilotage/p0',{s:str},'ua'); base2.poser('pilotage/meta',{n:1,ts:new Date(Date.now()+i*1000).toISOString(),size:str.length,v:2},'ua');
   await jusque(()=>C.page.evaluate(()=>!sbDirty()&&!sbBusy),12000); appl+=(await C.page.evaluate(ts=>window.pilotageDistant(ts),base2.meta().ts))?1:0; }
 console.log('appels pris en compte : '+appl);
 const et=await C.page.evaluate(()=>({e:window.sbSyncEtat(),bar:(document.getElementById('syncPauseBar')||{}).innerText||'',q:state.tasks[0].quoi}));
 ok(et.e.pause===true,'rafale : la synchronisation automatique se met en pause');
 ok(/Synchronisation en pause : recharger la page/.test(et.bar),'rafale : message simple affiché ('+et.bar.replace(/\s+/g,' ').trim()+')');
 ok(C.m.navs===1,'rafale : aucun rechargement');
 const avant=et.q; await C.page.evaluate(ts=>window.pilotageDistant(ts),new Date(Date.now()+99000).toISOString());
 ok((await C.page.evaluate(()=>state.tasks[0].quoi))===avant,'en pause : plus aucune mise à jour automatique');
 await b.close(); srv.close(); console.log(n+' vérifications, '+bad+' échec(s), '+Math.round((Date.now()-t0)/1000)+' s'); process.exit(bad?1:0);
})();
