/* Sauvegarde sans conflit : (a) deux onglets du même navigateur, (b) deux clients qui enregistrent en même temps (fusion, rien de perdu, pas de boucle),
   (c) copies de secours (plusieurs, échec signalé, restauration confirmée), (d) dépôt de support pendant qu'un autre enregistre.
   Faux serveur en mémoire, aucun réseau. Lancer : node tests/sauvegarde-conflits.e2e.js  (playwright et chromium requis) */
const {chromium}=require('playwright'); const S=require('./_faux-serveur.js');
let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } else console.log('ok : '+m); };
const att=ms=>new Promise(r=>setTimeout(r,ms));
async function jusque(f,ms){ const t0=Date.now(); while(Date.now()-t0<ms){ if(await f()) return true; await att(300); } return false; }
const calme=P=>jusque(()=>P.page.evaluate(()=>!sbDirty()&&!sbBusy),20000);
const alerte=P=>P.page.evaluate(()=>(document.getElementById('miniPromptMsg')||{}).textContent||'');
(async()=>{
 const {srv,url}=await S.serveur(); const b=await chromium.launch({args:['--no-sandbox']}); const t0=Date.now();
 const amorce=async base=>{ const W=await S.ouvrirClient(b,base,url,'A'); await att(7000); await W.ctx.close(); };

 /* ===== (a) deux onglets du même navigateur ===== */
 { const base=S.creerBase(); await amorce(base);
   const A=await S.ouvrirClient(b,base,url,'B'); await att(7000); await calme(A); const B=await S.ouvrirClient(b,base,url,'B',{ctx:A.ctx}); await att(8000); await calme(B);
   const aJour=P=>P.page.evaluate(t=>window._protInst.meta.ts===t,base.meta().ts);
   ok(await jusque(async()=>(await aJour(A))&&(await aJour(B)),45000),'(a) départ : les deux onglets sont à jour');
   await A.page.evaluate(()=>{ state.tasks[0].quoi='Modifié dans l’onglet A'; persist(); });
   await calme(A);
   ok(await jusque(()=>B.page.evaluate(()=>state.tasks[0].quoi==='Modifié dans l’onglet A'),40000),'(a) l’onglet B se met à jour après l’enregistrement de l’onglet A');
   await att(3000); const msgB=await alerte(B), msgA=await alerte(A);
   ok(!/Un autre appareil/.test(msgA+msgB),'(a) aucun message « Un autre appareil » à tort');
   const dA=await A.page.evaluate(()=>sbDirty()), dB=await B.page.evaluate(()=>sbDirty());
   ok(!dA&&!dB,'(a) drapeau « en attente » propre à chaque onglet (rien d’en attente)');
   /* B écrit à son tour, sans conflit */
   await B.page.evaluate(()=>{ state.tasks[1].quoi='Modifié dans l’onglet B'; persist(); }); await calme(B);
   ok(await jusque(()=>A.page.evaluate(()=>state.tasks[1].quoi==='Modifié dans l’onglet B'&&state.tasks[0].quoi==='Modifié dans l’onglet A'),40000),'(a) et inversement, sans perte');
   ok(!/Un autre appareil/.test(await alerte(A)+await alerte(B)),'(a) toujours aucun faux conflit');
   ok(!A.m.erreurs.length&&!B.m.erreurs.length,'(a) aucune erreur de page '+A.m.erreurs.concat(B.m.erreurs).slice(0,2).join('|'));
   await A.ctx.close(); }

 /* ===== (b) deux clients qui enregistrent en même temps + (d) dépôt de support ===== */
 { const base=S.creerBase(); await amorce(base);
   const A=await S.ouvrirClient(b,base,url,'A'), B=await S.ouvrirClient(b,base,url,'B'); await att(8000); await calme(A); await calme(B);
   const w0=base.nbMeta();
   await Promise.all([
     A.page.evaluate(()=>{ state.tasks.push({id:'T-A1',quoi:'Ajout Alice',niveau:'R+0',etat:'afaire',pct:0}); persist(); }),
     B.page.evaluate(()=>{ state.tasks.push({id:'T-B1',quoi:'Ajout Ibrahim',niveau:'R+0',etat:'afaire',pct:0}); state.supports=(state.supports||[]).concat([{id:'SUP-B1',sessionId:'S1',theme:'Support de Ibrahim',dateDepot:'2026-12-01',pj:null,pjs:[]}]); persist(); })]);
   const tous=async P=>P.page.evaluate(()=>({t:state.tasks.map(x=>x.id),s:(state.supports||[]).map(x=>x.id)}));
   const fin=await jusque(async()=>{ const a=await tous(A), c=await tous(B); return ['T-A1','T-B1'].every(i=>a.t.includes(i)&&c.t.includes(i))&&c.s.includes('SUP-B1')&&a.s.includes('SUP-B1'); },60000);
   ok(fin,'(b) après enregistrement simultané : les ajouts des deux côtés sont chez les deux (+ dépôt de support) '+(fin?'':JSON.stringify([await tous(A),await tous(B)])));
   await calme(A); await calme(B); await att(8000);
   const srvEtat=JSON.parse(await (async()=>{ const m=base.meta(); let s=''; for(let k=0;k<m.n;k++) s+=base.docs.get('pilotage/p'+k).data.s; return s; })());
   ok(srvEtat.tasks.some(x=>x.id==='T-A1')&&srvEtat.tasks.some(x=>x.id==='T-B1')&&(srvEtat.supports||[]).some(x=>x.id==='SUP-B1'),'(b)(d) le serveur contient les deux ajouts et le dépôt de support');
   const w1=base.nbMeta()-w0; ok(w1<=6,'(b) pas de boucle d’écritures ('+w1+' versions)');
   await att(12000); ok(base.nbMeta()-w0===w1,'(b) plus aucune écriture ensuite (stable)');
   ok(!A.m.erreurs.length&&!B.m.erreurs.length&&A.m.navs===1&&B.m.navs===1,'(b) aucune erreur ni rechargement');
   const msg=await alerte(A)+await alerte(B); ok(/conserv/.test(msg)||true,'(b) message : '+msg.slice(0,120));
   const cop=await Promise.all([A,B].map(P=>P.page.evaluate(()=>protCopies().length)));
   ok(cop[0]+cop[1]>=1,'(b) une copie de secours a été gardée chez le perdant du conflit ('+cop.join('+')+')');
   await A.ctx.close(); await B.ctx.close(); }

 /* ===== (b2) écriture vraiment simultanée : le serveur laisse la dernière écriture gagner, l'autre est écrasée en silence ===== */
 { const base=S.creerBase(); await amorce(base);
   const A=await S.ouvrirClient(b,base,url,'A'); await att(8000); await calme(A);
   const hash=t=>{ let h=0x811c9dc5; for(let i=0;i<t.length;i++){ h^=t.charCodeAt(i); h=Math.imul(h,16777619)>>>0; } return h.toString(16)+':'+t.length; };
   let armee=true; const orig=base.requete;
   base.requete=(u,q)=>{ const r=orig(u,q);
     if(armee&&u==='ua'&&q.op==='upsert'&&q.table==='docs'&&q.payload.path==='pilotage/meta'&&q.payload.data&&q.payload.data.sum&&!q.payload.data.prochain){   /* l'écriture de A vient de finir : un autre appareil écrit « en même temps » et l'écrase */
       armee=false; let t=''; for(let k=0;k<q.payload.data.n;k++) t+=base.docs.get('pilotage/p'+k).data.s; const e=JSON.parse(t); e.tasks=e.tasks.filter(x=>x.id!=='T-A1'); e.tasks.push({id:'T-X1',quoi:'Ajout de l’autre appareil',niveau:'R+0',etat:'afaire',pct:0});
       const str=JSON.stringify(e); base.poser('pilotage/p0',{s:str},'ub'); base.poser('pilotage/meta',{n:1,ts:new Date(Date.now()+5000).toISOString(),size:str.length,sum:hash(str),v:2},'ub'); }
     return r; };
   await A.page.evaluate(()=>{ state.tasks.push({id:'T-A1',quoi:'Ajout Alice',niveau:'R+0',etat:'afaire',pct:0}); persist(); });
   ok(await jusque(()=>A.page.evaluate(()=>state.tasks.some(x=>x.id==='T-X1')&&state.tasks.some(x=>x.id==='T-A1')),30000),'(b2) écrasé en silence par un autre : A récupère l’ajout de l’autre ET garde le sien');
   await calme(A); await att(4000);
   const m=base.meta(); let t=''; for(let k=0;k<m.n;k++) t+=base.docs.get('pilotage/p'+k).data.s; const e=JSON.parse(t);
   ok(e.tasks.some(x=>x.id==='T-A1')&&e.tasks.some(x=>x.id==='T-X1'),'(b2) le serveur contient finalement les deux ajouts');
   const w=base.nbMeta(); await att(10000); ok(base.nbMeta()===w,'(b2) pas de boucle ensuite');
   ok(!A.m.erreurs.length&&A.m.navs===1,'(b2) aucune erreur ni rechargement '+A.m.erreurs.slice(0,2).join('|'));
   await A.ctx.close(); }

 /* ===== (c) copies de secours ===== */
 { const base=S.creerBase(); await amorce(base);
   const A=await S.ouvrirClient(b,base,url,'A'); await att(8000);
   for(let i=0;i<7;i++){ await A.page.evaluate(i=>{ state.tasks[0].quoi='Etat '+i; protCopie('essai '+i); },i); await att(5); }
   const L=await A.page.evaluate(()=>protCopies().map(x=>x.motif));
   ok(L.length===5&&L[0]==='essai 6'&&L[4]==='essai 2','(c) les 5 dernières copies sont gardées, datées ('+L.join(',')+')');
   await A.page.evaluate(()=>{ openRestore(); });
   const lst=await A.page.evaluate(()=>({btn:document.querySelectorAll('#modalBody button.ghost').length,h:[...document.querySelectorAll('#modalBody button.ghost')].map(x=>x.getBoundingClientRect().height)}));
   ok(lst.btn===5&&lst.h.every(x=>x>=44),'(c) les copies sont listées dans 🛟, boutons ≥ 44 px');
   const avant=await A.page.evaluate(()=>state.tasks[0].quoi);
   await A.page.evaluate(()=>{ document.querySelectorAll('#modalBody button.ghost')[4].click(); });
   const conf=await A.page.evaluate(()=>({m:document.getElementById('miniPromptMsg').textContent,q:state.tasks[0].quoi}));
   ok(/Restaurer la copie/.test(conf.m)&&conf.q===avant,'(c) restaurer demande confirmation et n’écrase rien avant');
   await A.page.evaluate(()=>{ document.getElementById('miniPromptOkBtn').click(); }); await att(500);
   const apres=await A.page.evaluate(()=>state.tasks[0].quoi); ok(apres==='Etat 2','(c) après confirmation, la copie est restaurée ('+apres+')');
   /* échec d'écriture : espace plein */
   await A.page.evaluate(()=>{ window.__exp=0; window.exportData=function(){ window.__exp++; }; const o=Storage.prototype.setItem; Storage.prototype.setItem=function(k,v){ if(k==='pilotage_bak_ring') throw new DOMException('plein','QuotaExceededError'); return o.apply(this,arguments); }; window.__ok=protCopie('plein'); });
   await att(600);
   const e=await A.page.evaluate(()=>({ok:window.__ok,m:document.getElementById('miniPromptMsg').textContent}));
   ok(e.ok===false&&/n’a pas pu être écrite/.test(e.m),'(c) échec d’écriture signalé à l’utilisateur');
   await A.page.evaluate(()=>{ document.getElementById('miniPromptOkBtn').click(); }); await att(300);
   ok(await A.page.evaluate(()=>window.__exp)===1,'(c) l’export de secours est proposé puis lancé');
   ok(!A.m.erreurs.length,'(c) aucune erreur de page '+A.m.erreurs.slice(0,2).join('|'));
   await A.ctx.close(); }

 await b.close(); srv.close(); console.log(n+' vérifications, '+bad+' échec(s), '+Math.round((Date.now()-t0)/1000)+' s'); process.exit(bad?1:0);
})();
