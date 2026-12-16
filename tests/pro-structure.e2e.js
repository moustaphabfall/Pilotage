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
  return {nom:rec.nom, man, index:l.index, noms:Object.keys(l.fichiers).sort(), b64:btoa(s), cree:rec.cree_le}; });
 ok(r.nom==='BA test.pro','nom du fichier = nom du workspace + .pro ('+r.nom+')');
 ok(r.man.length===0,'structure complète '+r.man.join(', '));
 ok(r.index&&r.index.format==='been11-pro'&&r.index.workspace.id==='P1'&&Array.isArray(r.index.elements)&&r.index.elements.length===0,'index.json : format, workspace, liste vide');
 ok(['administratif/','organigramme/','securite/','planning/','techniques/','budget/','images/','videos/','videos/transcriptions/','audios/','audios/transcriptions/','schemas/','modeles/'].every(d=>r.noms.includes(d)),'un dossier par rubrique (dont Administratif) + images, vidéos et audios avec transcriptions, schémas, modèles');
 ok(r.index.cree_par&&r.index.cree_par.societe==='Société test','signé par l’auteur (nom, société) : '+JSON.stringify(r.index.cree_par));
 /* c'est un vrai zip : un outil extérieur l'ouvre */
 const f=path.join(os.tmpdir(),'test-pro.zip'); fs.writeFileSync(f,Buffer.from(r.b64,'base64'));
 let liste=''; try{ liste=execFileSync('python3',['-c','import zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print("\\n".join(z.namelist()))',f]).toString(); }catch(e){ liste='ERR '+e.message; }
 ok(/index\.json/.test(liste)&&/planning\//.test(liste),'lisible par un outil zip standard');
 /* une seule fois : au rechargement, le même fichier est gardé */
 await p.reload(); await jusque(()=>p.evaluate(()=>!!window.BeenPro),20000); await att(4000);
 const c2=await p.evaluate(async()=>(await BeenPro.obtenir('P1')).cree_le);
 ok(c2===r.cree,'pas recréé au rechargement');
 ok(!A.m.erreurs.length,'aucune erreur de page '+A.m.erreurs.slice(0,2).join('|'));
 await A.ctx.close(); await b.close(); srv.close();
 console.log((n-bad)+'/'+n+' vérifications réussies'); process.exit(bad?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
