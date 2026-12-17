/* .pro : copie sur l'ordinateur dans un dossier choisi (Been11/<activité>/<nom>.pro), réécrite à chaque enregistrement.
   Le sélecteur de dossier du navigateur est simulé (dossier en mémoire). Lancer : node tests/pro-pc.e2e.js */
const {chromium}=require('playwright'); const S=require('./_faux-serveur.js');
let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } else console.log('ok : '+m); };
const att=ms=>new Promise(r=>setTimeout(r,ms));
async function jusque(f,ms){ const t0=Date.now(); while(Date.now()-t0<ms){ try{ if(await f()) return true; }catch(e){} await att(250); } return false; }
(async()=>{
 const {srv,url}=await S.serveur(); const b=await chromium.launch({args:['--no-sandbox']});
 const base=S.creerBase(); base.projets=[{id:'P1',nom:'BA test',type:'entreprise_generale'},{id:'P2',nom:'TEST',type:'bureau_etudes'}];
 const A=await S.ouvrirClient(b,base,url,'A'); const p=A.page; const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
 ok(await jusque(()=>p.evaluate(async()=>!!(window.BeenPro&&await BeenPro.obtenir('P1'))),25000),'.pro prêt');
 ok(await p.evaluate(()=>BeenPro.etatPC().then(s=>s.etat))==='aucun','aucun dossier choisi au départ');
 ok(await p.evaluate(()=>{ const f=window.showDirectoryPicker; window.showDirectoryPicker=undefined; const r=BeenPro.pcDispo(); window.showDirectoryPicker=f; return r===false; }),'sans sélecteur de dossier (téléphone) : non proposé');
 const r=await p.evaluate(async()=>{
  /* faux système de fichiers */
  const FS={}; function dir(path){ return {name:path.split('/').pop()||'Documents', kind:'directory',
    queryPermission:async()=>'granted', requestPermission:async()=>'granted',
    getDirectoryHandle:async(nm)=>dir(path+'/'+nm),
    getFileHandle:async(nm)=>({createWritable:async()=>{ let buf=null; return {write:async b=>{ buf=b; }, close:async()=>{ FS[path+'/'+nm]=buf; }}; }})}; }
  window.__FS=FS; window.showDirectoryPicker=async()=>dir('Documents');
  const c=await BeenPro.choisirDossierPC(); const st=await BeenPro.etatPC();
  const t=new File(['Compte rendu de réunion : coulage le 15/01'],'CR 1.txt',{type:'text/plain'}); await BeenPro.integrer(t,{ent:'adm',type:'Compte rendu (CR)',titre:'CR 1'});
  await new Promise(r=>setTimeout(r,900));
  const f=FS['Documents/Been11/Construction/BA test.pro']; const l=f?await BeenPro.lire(f):null;
  return {c, st, cles:Object.keys(FS), cr:l?l.index.documents.map(d=>d.md):null};
 });
 ok(r.c&&r.c.nom==='Documents'&&r.c.ecrits>=1,'dossier choisi, les .pro existants y sont écrits ('+JSON.stringify(r.c)+')');
 ok(r.st.etat==='ok'&&r.st.nom==='Documents','état : dossier connu et autorisé');
 ok(r.cles.includes('Documents/Been11/Construction/BA test.pro'),'rangé par activité : Been11/Construction/BA test.pro ('+r.cles.join(', ')+')');
 ok(r.cr&&r.cr.some(m=>/^01-administratif\/cr\//.test(m)),'après un dépôt, la copie sur l’ordinateur contient le nouveau document');
 ok(errs.length===0,'aucune erreur de page '+errs.join(' | '));
 await b.close(); srv.close(); console.log(n-bad+'/'+n+' vérifications réussies'); process.exit(bad?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
