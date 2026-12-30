/* Phase 3 : tests de propagation T1 a T9 (plan v2, section 9), banc local : faux serveur en memoire (tests/_faux-realtime.js), aucun reseau reel, aucune base.
   Lancer UN test a la fois : node tests/realtime-phase3.e2e.js T1 [N]   (T1..T9). Playwright et chromium requis.
   Les durees longues (T4, T5, T6, T7) sont celles du plan sauf indication. Latence : imposee sur le client B (et A pour T3). */
const {chromium}=require('playwright'); const R=require('./_faux-realtime.js'); const {att,pct}=R;
const T=process.argv[2]||'T1', N=+process.argv[3]||0; let n=0,bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.log('ECHEC : '+m); } else console.log('ok : '+m); };
const stat=(d)=>'p50 '+Math.round(pct(d,.5))+' ms, p95 '+Math.round(pct(d,.95))+' ms, max '+Math.round(Math.max.apply(null,d))+' ms ('+d.length+' mesures)';
async function banc(o){ o=o||{}; const {srv,url,changer}=await R.serveurRacine(); const b=await chromium.launch({args:['--no-sandbox']}); const base=R.creerBase(); await R.amorcer(b,base,url);
 const A=await R.ouvrir(b,base,url,'A',o), B=await R.ouvrir(b,base,url,'B',o); await att(8000); const uid={A:base.users.A.id,B:base.users.B.id};
 return {srv,url,changer,b,base,A,B,uid,fin:async()=>{ await b.close(); srv.close(); }}; }
const pulls=(K,q)=>K.base.pulls[K.uid[q]]||0, ecr=(K,q)=>K.base.ecrits[K.uid[q]]||0;
async function mesurer(K,de,vers,i,v,max){ const t0=Date.now(); await de.poser(i,v); const d=await vers.attendre(i,v,max||45000); return d; }
(async()=>{
 const t00=Date.now(); let K;
 if(T==='T1'){ K=await banc(); const NN=N||20; await K.A.net({lat:150}); await K.B.net({lat:150}); const d=[]; let perdus=0, echo=0, rel=[];
  for(let i=0;i<NN;i++){ const pa=pulls(K,'A'), pb=pulls(K,'B'), wm=K.base.nbMeta(); const x=await mesurer(K,K.A,K.B,0,'T1-'+i); if(x==null) perdus++; else d.push(x); await att(4000); echo+=pulls(K,'A')-pa; rel.push(pulls(K,'B')-pb); }
  console.log('T1 (latence 150 ms par sens, A -> B) : '+stat(d)); ok(perdus===0,'0 perte ('+perdus+')'); ok(pct(d,.5)<1500,'p50 inferieur a 1,5 s'); ok(pct(d,.95)<3000,'p95 inferieur a 3 s'); ok(echo===0,'0 echo : lectures completes chez A apres sa propre ecriture ('+echo+')'); ok(Math.max.apply(null,rel)<=1,'au plus 1 relecture chez B par modification (max '+Math.max.apply(null,rel)+')'); }
 else if(T==='T2'){ K=await banc(); const NN=N||20, da=[], db=[], dc=[]; let blocage=0, pertes=0;
  await K.A.net({lat:150}); await K.B.net({lat:150});
  for(let i=0;i<NN;i++){ const va='a'+i, vb='b'+i; await Promise.all([K.A.poser(2,va),K.B.poser(3,vb)]); const [x,y]=await Promise.all([K.B.attendre(2,va,30000),K.A.attendre(3,vb,30000)]); if(x==null||y==null) pertes++; else { da.push(x); db.push(y); } await att(3000); }
  console.log('T2a deux champs differents : '+stat(da.concat(db))); ok(pertes===0,'(a) 0 perte ('+pertes+')'); ok(pct(da.concat(db),.95)<3000,'(a) p95 inferieur a 3 s');
  for(let i=0;i<NN;i++){ await Promise.all([K.A.poser(4,'A'+i),K.B.poser(4,'B'+i)]); const t0=Date.now(); let okf=false; while(Date.now()-t0<30000){ const [x,y]=await Promise.all([K.A.valeur(4),K.B.valeur(4)]); if(x===y&&/^[AB]\d+$/.test(x)){ okf=true; dc.push(Date.now()-t0); break; } await att(150); } if(!okf) blocage++; await att(3000); }
  console.log('T2b meme champ : '+(dc.length?stat(dc):'aucune convergence')); ok(blocage===0,'(b) pas de blocage : meme valeur finale des deux cotes ('+blocage+' echec(s) sur '+NN+')'); if(dc.length) ok(pct(dc,.95)<3000,'(b) p95 de convergence inferieur a 3 s'); console.log('(b) valeur ecartee retrouvable : relevant de S11, phase 5 : non teste ici'); }
 else if(T==='T3'){ K=await banc(); const NN=N||10; for(const [cote,C,D] of [['B lent',K.B,K.A],['A lent',K.A,K.B]]){ await C.net({lat:1000,bps:50000}); const d=[]; let perdus=0, maxp=0; for(let i=0;i<NN;i++){ const lent=C===K.B; const pp=pulls(K,lent?'B':'A'); const x=lent?await mesurer(K,K.A,K.B,0,'T3-'+cote+i,120000):await mesurer(K,K.B,K.A,0,'T3-'+cote+i,120000); if(x==null) perdus++; else d.push(x); await att(5000); maxp=Math.max(maxp,pulls(K,lent?'B':'A')-pp); } await C.net({lat:0,bps:0}); console.log('T3 '+cote+' (1 s, 50 kbit/s) : '+(d.length?stat(d):'rien recu')); ok(perdus===0,cote+' : 0 perte ('+perdus+')'); ok(maxp<=2,cote+' : au plus 2 relectures par modification (max '+maxp+')'); }
  ok(!K.A.m.erreurs.length&&!K.B.m.erreurs.length,'aucune erreur de page cachee '+K.A.m.erreurs.concat(K.B.m.erreurs).slice(0,2).join('|')); console.log('indication visible de la lenteur par la pastille : [non verifie] (S7, phase 1)'); }
 else if(T==='T4'){ K=await banc(); const NN=N||3, d=[]; let perdus=0, maxp=0; for(let e=0;e<NN;e++){ await K.B.net({hors:true}); await K.B.canal(false); await att(1000); for(let j=0;j<5;j++){ await K.A.poser(j,'T4-'+e+'-'+j); await att(2000); } await att(48000); const pb=pulls(K,'B'); await K.B.net({hors:false}); await K.B.canal(true); await K.B.page.evaluate(()=>window.dispatchEvent(new Event('online'))); const t0=Date.now(); const x=await K.B.attendre(4,'T4-'+e+'-4',30000); const ok5=x!=null; if(!ok5) perdus++; else d.push(x); let tous=true; for(let j=0;j<5;j++) if(await K.B.valeur(j)!=='T4-'+e+'-'+j) tous=false; if(!tous) perdus++; await att(5000); maxp=Math.max(maxp,pulls(K,'B')-pb); }
  console.log('T4 retour apres 60 s hors ligne : '+stat(d)); ok(perdus===0,'0 perte, 5 modifications retrouvees ('+perdus+')'); ok(pct(d,1)<=5000,'B a jour 5 s au plus apres le retour (max '+Math.round(pct(d,1))+' ms)'); ok(maxp<=1,'au plus 1 relecture de rattrapage (max '+maxp+')'); }
 else if(T==='T5'){ K=await banc(); const NN=N||1, att5=+process.argv[4]||300000, d=[]; let maxp=0, perdus=0; for(let e=0;e<NN;e++){ await K.B.visible(false); await att(att5-9000); for(let j=0;j<3;j++){ await K.A.poser(j,'T5-'+e+'-'+j); await att(3000); } const pb=pulls(K,'B'); const t0=Date.now(); await K.B.visible(true); const x=await K.B.attendre(2,'T5-'+e+'-2',20000); if(x==null) perdus++; else d.push(x); await att(4000); maxp=Math.max(maxp,pulls(K,'B')-pb); }
  console.log('T5 onglet masque '+Math.round(att5/1000)+' s : '+(d.length?stat(d):'rien')+' (le ralentissement des minuteurs par le navigateur n est pas reproduit : [non verifie])'); ok(perdus===0,'0 perte'); ok(d.length&&pct(d,1)<=3000,'B a jour en 3 s au plus au retour au premier plan'); ok(maxp<=1,'au plus 1 relecture au retour (max '+maxp+')'); }
 else if(T==='T6'){ K=await banc(); const NN=N||2, d=[]; let perdus=0; for(let e=0;e<NN;e++){ await K.B.canal(false); await att(1000); const t0=Date.now(); for(let j=0;j<3;j++){ await K.A.poser(j,'T6-'+e+'-'+j); await att(10000); } const x=await K.B.attendre(2,'T6-'+e+'-2',60000); if(x==null) perdus++; else d.push(Date.now()-t0-30000>0?Date.now()-t0-0:Date.now()-t0); await att(Math.max(0,90000-(Date.now()-t0))); await K.B.canal(true); await att(2000); const t1=Date.now(); await K.A.poser(0,'T6r-'+e); const y=await K.B.attendre(0,'T6r-'+e,10000); if(y==null) perdus++; else console.log('reconnexion du canal : propagation retablie en '+y+' ms'); await att(3000); }
  console.log('T6 canal ferme 90 s : B a jour apres '+d.map(x=>Math.round(x/1000)+' s').join(', ')+' (depuis la 1re modification de A)'); ok(perdus===0,'0 perte'); ok(d.length&&d.every(x=>x<=60000+30000),'filet : B a jour dans les 60 s qui suivent la derniere modification de A (mesure depuis la 1re : '+Math.round(Math.max.apply(null,d)/1000)+' s)'); }
 else if(T==='T7'||T==='T8'){ K=await banc(); const dur=(+process.argv[4]||(T==='T7'?300:180))*1000; const t0=Date.now(); let ca=0, cb=0, mods=0; const w0=K.base.nbMeta(), pa0=pulls(K,'A'), pb0=pulls(K,'B'); const phases=[];
  const bascule=async(on)=>{ await K.A.rt2(on); await K.B.rt2(on); };
  const boucle=async(C,nom,dec)=>{ await att(dec); while(Date.now()-t0<dur){ const i=nom==='A'?++ca:++cb; await C.poser(nom==='A'?0:1,nom+i); mods++; await att(10000); } };
  const ctl=T==='T8'?(async()=>{ await att(dur/3); await bascule(false); phases.push(['off',Date.now()]); await att(dur/3); await bascule(true); phases.push(['on',Date.now()]); })():Promise.resolve();
  await Promise.all([boucle(K.A,'A',0),boucle(K.B,'B',5000),ctl]); await att(40000);
  const eA=await K.A.page.evaluate(()=>({s:window.sbSyncEtat(),a:state.tasks[0].quoi,b:state.tasks[1].quoi})), eB=await K.B.page.evaluate(()=>({s:window.sbSyncEtat(),a:state.tasks[0].quoi,b:state.tasks[1].quoi})); const sv=R.etatServeur(K.base);
  const att_=K.base.nbMeta()-w0; const echoA=(pulls(K,'A')-pa0)-cb, echoB=(pulls(K,'B')-pb0)-ca;
  console.log(T+' : '+mods+' modifications ('+ca+' de A, '+cb+' de B) en '+Math.round(dur/1000)+' s ; ecritures de version : '+att_+' ; lectures completes A '+(pulls(K,'A')-pa0)+', B '+(pulls(K,'B')-pb0));
  ok(!eA.s.pause&&!eB.s.pause,'0 pause du disjoncteur (A '+eA.s.pause+', B '+eB.s.pause+', rafales A '+eA.s.rafales+' B '+eB.s.rafales+')');
  ok(eA.a==='A'+ca&&eA.b==='B'+cb&&eB.a==='A'+ca&&eB.b==='B'+cb&&sv.tasks[0].quoi==='A'+ca&&sv.tasks[1].quoi==='B'+cb,'0 perte : A, B et le serveur ont les dernieres valeurs (A '+eA.a+'/'+eA.b+', B '+eB.a+'/'+eB.b+', serveur '+sv.tasks[0].quoi+'/'+sv.tasks[1].quoi+')');
  if(T==='T7'){ ok(att_<=mods+1,'1 ecriture de version par modification ('+att_+' pour '+mods+')'); ok(echoA<=0&&echoB<=0,'0 echo : lectures completes en trop (A '+echoA+', B '+echoB+')'); }
  else { ok(K.A.m.navs===1&&K.B.m.navs===1,'reactivation sans recharger la page'); ok(att_<=mods+2,'aucune ecriture en trop ('+att_+' pour '+mods+')'); } }
 else if(T==='T9'){ K=await banc(); const v632=process.argv[4]; if(!v632){ console.log('T9 : indiquer le dossier du code v632 : node tests/realtime-phase3.e2e.js T9 0 /chemin/v632'); process.exit(2); }
  await K.A.poser(0,'avant'); await att(4000);
  for(const C of [K.A,K.B]) await C.net({hors:true}); await K.A.canal(false); await K.B.canal(false);
  await K.A.poser(5,'saisie A en attente'); await K.B.poser(6,'saisie B en attente'); await att(2500);
  K.changer(v632);   /* retour arriere : meme origine, donc memes stockages locaux, mais code v632 */
  await K.A.page.evaluate(()=>{ window.__net.hors=false; }).catch(()=>{}); 
  await Promise.all([K.A.page.reload(),K.B.page.reload()]); await att(15000);
  const get=async C=>C.page.evaluate(()=>({t5:state.tasks[5]&&state.tasks[5].quoi,t6:state.tasks[6]&&state.tasks[6].quoi,v:(window.sbSyncEtat?'rt':'v632')})).catch(()=>null);
  await att(20000); const a=await get(K.A), b=await get(K.B), sv=R.etatServeur(K.base);
  console.log('T9 apres retour a v632 : A',JSON.stringify(a),'B',JSON.stringify(b),'serveur',JSON.stringify({t5:sv.tasks[5].quoi,t6:sv.tasks[6].quoi}));
  ok(sv.tasks[5].quoi==='saisie A en attente'&&sv.tasks[6].quoi==='saisie B en attente','0 perte : les deux saisies en attente sont dans la base');
  ok(a&&b&&a.t5===b.t5&&a.t6===b.t6&&a.t5===sv.tasks[5].quoi&&a.t6===sv.tasks[6].quoi,'etat identique chez A, chez B et dans la base'); }
 if(K) await K.fin();
 console.log(T+' : '+n+' verifications, '+bad+' echec(s), '+Math.round((Date.now()-t00)/1000)+' s'); process.exit(bad?1:0);
})();
