/* Fichier .pro, étape 2 (points 1 et 2) : structure et création automatique.
   À l'ouverture d'un workspace, un .pro vide mais structuré est créé sur l'appareil (une seule fois) :
   index.json + un dossier par rubrique + images, schémas, modèles. C'est un vrai zip.
   Lancer : node tests/pro-structure.e2e.js   (playwright et chromium requis) */
const {chromium}=require('playwright'); const S=require('./_faux-serveur.js'); const fs=require('fs'), os=require('os'), path=require('path'), {execFileSync}=require('child_process');
let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } else console.log('ok : '+m); };
const att=ms=>new Promise(r=>setTimeout(r,ms));
async function jusque(f,ms){ const t0=Date.now(); while(Date.now()-t0<ms){ try{ if(await f()) return true; }catch(e){} await att(250); } return false; }
(async()=>{
 const {srv,url}=await S.serveur(); const b=await chromium.launch({args:['--no-sandbox']});
 const base=S.creerBase(); const A=await S.ouvrirClient(b,base,url,'A'); const p=A.page;
 ok(await jusque(()=>p.evaluate(()=>!!window.BeenPro),20000),'module .pro chargé');
 ok(await jusque(()=>p.evaluate(async()=>!!(await window.BeenPro.obtenir('P1'))),20000),'.pro créé automatiquement à l’ouverture du workspace');
 const r=await p.evaluate(async()=>{ const rec=await BeenPro.obtenir('P1'); const man=await BeenPro.verifier(rec.blob); const l=await BeenPro.lire(rec.blob);
  const u8=new Uint8Array(await rec.blob.arrayBuffer()); let s=''; for(const x of u8) s+=String.fromCharCode(x);
  const ordre=Object.keys(await BeenPro._zip.lire(rec.blob)); return {ordre, nom:rec.nom, man, index:l.index, noms:Object.keys(l.fichiers).sort(), b64:btoa(s), cree:rec.cree_le}; });
 ok(r.nom==='BA test.pro','nom du fichier = nom du workspace + .pro ('+r.nom+')');
 ok(r.man.length===0,'structure complète '+r.man.join(', '));
 ok(r.index&&r.index.format==='been11-pro'&&r.index.workspace.id==='P1'&&Array.isArray(r.index.elements)&&r.index.elements.length===0,'index.json : format, workspace, liste vide');
 ok(['01-administratif/','01-administratif/cr/','01-administratif/organigramme/','02-planning/','03-finance/','04-securite/','05-techniques/','05-techniques/maquette/','06-images/','07-schemas/','08-audios/','08-audios/transcriptions/','09-videos/','09-videos/transcriptions/','10-modeles/'].every(d=>r.noms.includes(d)),'un dossier par rubrique dans l’ordre du chantier (organigramme dans Administratif) + images, vidéos et audios avec transcriptions, schémas, modèles');
 ok(r.index.cree_par&&r.index.cree_par.societe==='Société test','signé par l’auteur (nom, société) : '+JSON.stringify(r.index.cree_par));
 /* ordre dans le zip : rubriques numérotées d'abord, dans l'ordre du chantier */
 ok(JSON.stringify(r.ordre.filter(k=>/\/$/.test(k)||k==='00-index.json'))===JSON.stringify(['00-index.json','01-administratif/','01-administratif/cr/','01-administratif/organigramme/','02-planning/','03-finance/','04-securite/','05-techniques/','05-techniques/maquette/','06-images/','07-schemas/','08-audios/','08-audios/transcriptions/','09-videos/','09-videos/transcriptions/','10-modeles/']),'ordre du chantier, index au-dessus : '+r.ordre.filter(k=>/\/$/.test(k)).join(' '));
 ok(r.ordre[0]==='00-index.json'&&r.ordre[1]==='00-index.md','00-index.json puis 00-index.md en tête : '+r.ordre.slice(0,2).join(' '));
 ok(['01-administratif/','02-planning/','01-administratif/cr/','10-modeles/'].every(d=>r.ordre.includes(d+'00-dossier.md')),'un 00-dossier.md dans chaque dossier');
 /* un .pro à l'ancienne structure est remis à la nouvelle */
 const mig=await p.evaluate(async()=>{ const old=BeenPro._zip.ecrire([{nom:'index.json',donnees:JSON.stringify({format:'been11-pro',version:1,workspace:{id:'P1'},elements:[]})},{nom:'organigramme/'},{nom:'planning/'}]);
  await new Promise((ok,ko)=>{ const q=indexedDB.open('been11-pro',1); q.onsuccess=()=>{ const t=q.result.transaction('pro','readwrite'); t.objectStore('pro').put({id:'P1',nom:'BA test.pro',blob:old,maj_le:'2000-01-01'},'P1'); t.oncomplete=ok; t.onerror=ko; }; });
  const r=await BeenPro.assurer(); const l=await BeenPro.lire(r.blob); return {man:await BeenPro.verifier(r.blob), vieux:('organigramme/' in l.fichiers)}; });
 ok(mig.man.length===0&&!mig.vieux,'ancien .pro vide : remis à la nouvelle structure '+mig.man.join(','));
 /* v623 : un .pro avec un document dans 03-budget/ passe en 03-finance/ (fichiers et index) */
 const fin=await p.evaluate(async()=>{ const idx={format:'been11-pro',version:1,workspace:{id:'P1'},elements:[],documents:[{id:'devis-v1',md:'03-budget/devis-v1.md',json:'03-budget/devis-v1.json',rubrique:'budget'}],images:[{ref:'img-001',fichier:'03-budget/x.png'}]};
  const old=BeenPro._zip.ecrire([{nom:'00-index.json',donnees:JSON.stringify(idx)},{nom:'03-budget/'},{nom:'03-budget/devis-v1.md',donnees:'# Devis'},{nom:'03-budget/devis-v1.json',donnees:'{}'}]);
  await new Promise((ok,ko)=>{ const q=indexedDB.open('been11-pro',1); q.onsuccess=()=>{ const t=q.result.transaction('pro','readwrite'); t.objectStore('pro').put({id:'P1',nom:'BA test.pro',blob:old,maj_le:'2000-01-01'},'P1'); t.oncomplete=ok; t.onerror=ko; }; });
  const r=await BeenPro.assurer(); const l=await BeenPro.lire(r.blob); const d=l.index.documents[0];
  return {man:await BeenPro.verifier(r.blob), md:d.md, rub:d.rubrique, fic:('03-finance/devis-v1.md' in l.fichiers), vieux:Object.keys(l.fichiers).some(k=>k.indexOf('03-budget/')===0), dos:new TextDecoder().decode(l.fichiers['03-finance/00-dossier.md']||new Uint8Array())}; });
 ok(fin.man.length===0&&fin.fic&&!fin.vieux&&fin.md==='03-finance/devis-v1.md'&&fin.rub==='finance','03-budget/ devient 03-finance/ (fichiers et index) '+JSON.stringify(fin).slice(0,200));
 ok(/^# Finance/.test(fin.dos)&&/Devis/.test(fin.dos),'le Markdown du dossier Finance reprend le document');
 /* c'est un vrai zip : un outil extérieur l'ouvre */
 const f=path.join(os.tmpdir(),'test-pro.zip'); fs.writeFileSync(f,Buffer.from(r.b64,'base64'));
 let liste=''; try{ liste=execFileSync('python3',['-c','import zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print("\\n".join(z.namelist()))',f]).toString(); }catch(e){ liste='ERR '+e.message; }
 ok(/00-index\.json/.test(liste)&&/02-planning\//.test(liste),'lisible par un outil zip standard');
 /* une seule fois : au rechargement, le même fichier est gardé */
 const c1=await p.evaluate(async()=>(await BeenPro.obtenir('P1')).maj_le);
 await p.reload(); await jusque(()=>p.evaluate(()=>!!window.BeenPro),20000); await att(4000);
 const c2=await p.evaluate(async()=>(await BeenPro.obtenir('P1')).maj_le);
 ok(c2===c1,'pas recréé au rechargement');
 ok(!A.m.erreurs.length,'aucune erreur de page '+A.m.erreurs.slice(0,2).join('|'));
 await A.ctx.close(); await b.close(); srv.close();
 console.log((n-bad)+'/'+n+' vérifications réussies'); process.exit(bad?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
