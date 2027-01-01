/* Phase 1 · S2 S3 S4 S5 S20 : export avec preuve, rechargement sécurisé, copie avant remplacement, aller-retour des clés.
   Critères : 4 fichiers invalides : 0 effacement ; copie avant remplacement ; export puis réimport : compteurs égaux, somme valide ; 100 % des clés identiques après aller-retour.
   Lancer : node tests/phase1-sauvegarde.e2e.js   (aucun accès réseau : toute requête http(s) est coupée) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0,bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']}); const ctx=await b.newContext(); const p=await ctx.newPage();
 await p.route(/^https?:/,r=>r.abort()); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.goto(URL_); await p.waitForTimeout(2500);
 await p.evaluate(()=>{ window.PILOTAGE_PROJET={id:'P-COURANT',nom:'Projet test',role:'admin'}; }); await p.waitForTimeout(1500);
 /* état de départ : 50 ouvrages + clés supplémentaires pour atteindre au moins 56 clés */
 await p.evaluate(()=>{ state.niveaux=['RDC','R+1']; state.tasks=[]; for(let i=0;i<50;i++) state.tasks.push({id:'T-'+i,quoi:'Ouvrage '+i,niveau:'RDC',etat:'afaire',pct:0,historique:[]});
  ['consultations','lotsProjet','budget','situations','notes','reserves'].forEach((k,i)=>{ if(!(k in state)) state[k]=i%2?{a:i}:[{id:'x'+i}]; }); state.zonesChantier=[{id:'Z1',nom:'Hall',niveau:'RDC'}];
  window.__alertes=[]; window.miniAlert=m=>{ window.__alertes.push(String(m)); }; window.__conf=[]; window.miniConfirm=(m,cb)=>{ window.__conf.push({m:String(m),cb:cb}); }; });
 /* l'application normalise son état (effectifs, signatures) 1 à 2 s après une modification : on attend que deux sommes à 400 ms d'intervalle soient identiques avant tout instantané « avant » */
 const stabiliser=async()=>{ await p.evaluate(()=>{ try{ renderAll(); }catch(e){} }); await p.waitForTimeout(600); let prev=null; for(let i=0;i<12;i++){ const v=await p.evaluate(()=>{ persistFlush(); return pgSomme(pgCanon(state)); }); if(v===prev) return v; prev=v; await p.waitForTimeout(400); } return prev; };
 await stabiliser();
 const nbCles=await p.evaluate(()=>Object.keys(state).length); ok(nbCles>=56,'au moins 56 clés dans l’état de test ('+nbCles+')'); console.log('clés de l’état de test : '+nbCles);
 const base=await p.evaluate(()=>{ persistFlush(); return {s:pgSomme(pgCanon(state)),ls:localStorage.getItem('pilotage_state'),t:state.tasks.length}; });
 /* ---- S3/S4 : export avec preuve ---- */
 const ex=await p.evaluate(()=>{ let blob=null; window.saveFile=(n,bl)=>{ blob=bl; }; const pr=exportData(); return blob.text().then(t=>({t:t,pr:pr,msg:window.__alertes[window.__alertes.length-1]})); });
 const J=JSON.parse(ex.t); const pr=J._export; base.s=pr.somme; /* référence = état au moment de l’export (la persistance signe les ouvrages) */
 ok(pr&&pr.version==='v639'&&pr.format===1,'S3 : version dans la preuve'); ok(pr.nbCles===nbCles,'S3 : nombre de clés'); ok(pr.compteurs.tasks===50,'S3 : compteur ouvrages = 50'); ok(!!pr.date&&!isNaN(Date.parse(pr.date)),'S3 : date'); ok(/^[0-9a-f]{14}$/.test(pr.somme),'S3 : somme');
 ok(pr.somme===(await p.evaluate(()=>pgSomme(pgCanon(state)))),'S3 : somme = somme de l’état');
 ok(/Sauvegarde des données enregistrée/.test(ex.msg)&&ex.msg.includes('somme de contrôle '+pr.somme)&&ex.msg.includes('50 ouvrage(s)')&&/Les pièces jointes stockées en ligne ne sont pas copiées/.test(ex.msg),'S3/S4 : message de réussite avec compteurs et somme');
 ok(!/avec les images/.test(ex.msg),'S4 : plus de « avec les images »'); console.log('--- message exact (S4) ---\n'+ex.msg+'\n---');
 /* ---- S2 : 4 fichiers invalides (+ 3 variantes) : 0 effacement ---- */
 const alt=JSON.parse(ex.t); alt.tasks.pop(); /* modifié après export : somme fausse */
 const autre=JSON.parse(ex.t); autre._export.projet='AUTRE-PROJET'; window_=null;
 const fichiers=[['vide.json',''],['etranger.json',JSON.stringify({name:'package',version:'1.0.0',dependencies:{}})],['tronque.json',ex.t.slice(0,Math.floor(ex.t.length/2))],['altere.json',JSON.stringify(alt)],['tableau.json','[1,2,3]'],['autreprojet.json',JSON.stringify(autre)]];
 /* le projet courant doit exister pour le test « autre projet » */
 autre._export.projet='AUTRE-PROJET';
 for(const [nom,txt] of fichiers){
  await stabiliser(); const av=await p.evaluate(()=>{ window.__alertes.length=0; persistFlush(); return {s:pgSomme(pgCanon(state)),ls:localStorage.getItem('pilotage_state')}; });
  await p.setInputFiles('#importInput',{name:nom,mimeType:'application/json',buffer:Buffer.from(txt,'utf8')}); await p.waitForTimeout(400);
  const r=await p.evaluate(()=>({t:state.tasks.length,s:pgSomme(pgCanon(state)),ls:localStorage.getItem('pilotage_state'),al:window.__alertes.join('|'),cf:window.__conf.length}));
  ok(r.t===50&&r.s===av.s&&r.ls===av.ls,'S2 '+nom+' : 0 effacement (ouvrages '+r.t+', état identique '+(r.s===av.s)+', stockage local identique '+(r.ls===av.ls)+')'); ok(/rien n’a été modifié/.test(r.al),'S2 '+nom+' : message clair « '+r.al.slice(0,90)+' »'); ok(r.cf===0,'S2 '+nom+' : pas de confirmation proposée');
 }
 /* ---- S2 : fichier valide mais avec moins de données → confirmation ; annuler = 0 effacement ---- */
 const moins=JSON.parse(ex.t); delete moins._export; moins.tasks=[]; await stabiliser(); const avantMoins=await p.evaluate(()=>{ persistFlush(); return pgSomme(pgCanon(state)); });
 await p.setInputFiles('#importInput',{name:'moins.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(moins))}); await p.waitForTimeout(400);
 let r=await p.evaluate(()=>({cf:window.__conf.length,m:(window.__conf[0]||{}).m,t:state.tasks.length}));
 ok(r.cf===1&&/tasks : 50 → 0/.test(r.m)&&r.t===50,'S2 : fichier plus pauvre → confirmation avec les chiffres, rien changé avant réponse ('+r.m+')');
 /* S5 : copie impossible → remplacement refusé */
 await p.evaluate(()=>{ window.__pgCopiesDbOrig=window.pgCopiesDb; window.pgCopiesDb=()=>Promise.reject(new Error('stockage plein')); window.__alertes.length=0; window.__conf[0].cb(); });
 await p.waitForTimeout(500);
 r=await p.evaluate(()=>({t:state.tasks.length,al:window.__alertes.join('|')})); ok(r.t===50&&/copie de sécurité/.test(r.al),'S5 : copie impossible → remplacement refusé, 0 effacement ('+r.al.slice(0,100)+')');
 await p.evaluate(()=>{ window.pgCopiesDb=window.__pgCopiesDbOrig; window.__conf.length=0; window.__alertes.length=0; });
 /* S5 : copie possible → copie faite avant, puis remplacement */
 await p.setInputFiles('#importInput',{name:'moins.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(moins))}); await p.waitForTimeout(400);
 await p.evaluate(()=>window.__conf[0].cb()); await p.waitForTimeout(800);
 r=await p.evaluate(async()=>{ const l=await pgCopiesListe(); const c=l.length?await pgCopieLire(l[0].id):null; return {t:state.tasks.length,l:l.length,somme:c&&pgSomme(pgCanon(JSON.parse(c.str))),copieTasks:c&&JSON.parse(c.str).tasks.length}; });
 ok(r.t===0&&r.l>=1&&r.copieTasks===50&&r.somme===avantMoins,'S5 : copie des 50 ouvrages conservée avant remplacement (copies '+r.l+', ouvrages copie '+r.copieTasks+')');
 /* ---- S20 : aller-retour des clés ---- */
 const rt=await p.evaluate(async(texte)=>{ const orig=JSON.parse(JSON.stringify(window.__orig||{})); return null; },ex.t);
 await p.reload(); await p.waitForTimeout(2500);
 await p.evaluate(()=>{ window.__alertes=[]; window.miniAlert=m=>{ window.__alertes.push(String(m)); }; window.miniConfirm=(m,cb)=>cb(); });
 const aller=await p.evaluate(async(texte)=>{ const ex=JSON.parse(texte); const att=Object.assign({},ex); delete att._export; const v=pgImportVerifier(texte); if(!v.ok) return {err:v.message};
   const apres=mergeState(v.data); const cles=Object.keys(att); const diff=cles.filter(k=>pgCanon(att[k])!==pgCanon(apres[k])); return {cles:cles.length,diff:diff,preuve:v.preuve}; },ex.t);
 ok(!aller.err,'S20 : fichier exporté accepté ('+aller.err+')'); ok(aller.preuve===true,'S20 : somme valide au réimport'); console.log('S20 : '+aller.cles+' clés, différentes après aller-retour : '+JSON.stringify(aller.diff));
 ok(aller.diff&&aller.diff.length===0,'S20 : 100 % des clés identiques après export → réimport ('+JSON.stringify(aller.diff)+')');
 ok(errs.length===0,'aucune erreur de page : '+errs.slice(0,2)); await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
