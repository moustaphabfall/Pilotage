/* Reprise : les documents et maquettes déjà présents dans le projet sont intégrés au .pro (une fois), l'ancien format est remplacé.
   Lancer : node tests/pro-reprise.e2e.js   (playwright et chromium requis) */
const {chromium}=require('playwright'); const S=require('./_faux-serveur.js'); const fs=require('fs'), path=require('path');
let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } else console.log('ok : '+m); };
const att=ms=>new Promise(r=>setTimeout(r,ms));
async function jusque(f,ms){ const t0=Date.now(); while(Date.now()-t0<ms){ try{ if(await f()) return true; }catch(e){} await att(250); } return false; }
(async()=>{
 const {srv,url}=await S.serveur(); const b=await chromium.launch({args:['--no-sandbox']});
 const pdf=fs.readFileSync(path.join(__dirname,'fixtures','planning-essai.pdf')).toString('base64'), docx=fs.readFileSync(path.join(__dirname,'fixtures','ppsps-essai.docx')).toString('base64');
 const base=S.creerBase({etat:{tasks:[{id:'T-1',quoi:'Mur 1',niveau:'R+1',etat:'afaire',pct:0,ifcImport:'IMP1',ifc:{cat:'Murs'}},{id:'T-2',quoi:'Mur 2',niveau:'R+1',etat:'afaire',pct:0,ifcImport:'IMP1',ifc:{cat:'Murs'}},{id:'T-3',quoi:'Porte',niveau:'R+0',etat:'afaire',pct:0,ifcImport:'IMP1',ifc:{cat:'Portes'}}],missions:[],
  ged:[{id:'G1',nom:'Planning contractuel',type:'Planning',corps:'GO',fichier:{data:'data:application/pdf;base64,'+pdf,name:'Planning contractuel.pdf',type:'application/pdf'}},{id:'G2',nom:'PPSPS',type:'PPSPS',corps:'',fichier:{data:'data:application/octet-stream;base64,'+docx,name:'PPSPS.docx'}},{id:'G3',nom:'Note sans pièce jointe',type:'Note',corps:'GO'},{id:'G-IFC-IMP1',nom:'Mosquée.ifc',type:'Maquette IFC',corps:'Maquette numérique',ifcImport:'IMP1'}],
  ifcImports:[{id:'IMP1',gedId:'G-IFC-IMP1',indice:'A',projetGuid:'PG',fichier:{nom:'Mosquée.ifc',schema:'IFC4'}}],niveaux:['R+0','R+1'],niveauCotes:{'R+0':{cote:0,ifcGuid:'n0'},'R+1':{cote:3.2,ifcGuid:'n1'}},
  zonesChantier:[{id:'Z1',nom:'101',niveau:'R+1',ifcImport:'IMP1',ifcGuid:'z1',ifc:{nomLong:'Bureau'}}],batiments:['A']}});
 const A=await S.ouvrirClient(b,base,url,'A'); const p=A.page;
 ok(await jusque(()=>p.evaluate(async()=>!!(window.BeenPro&&await BeenPro.obtenir('P1')&&window.vgProSources)),25000),'.pro prêt, sources du projet lisibles');
 /* reprise automatique au chargement */
 await p.evaluate(()=>BeenPro.reintegrer({silencieux:true})); ok(await jusque(()=>p.evaluate(async()=>{ const l=await BeenPro.lire((await BeenPro.obtenir('P1')).blob); return l.index.reprise&&(l.index.documents||[]).length>=3; }),60000),'reprise à la demande faite');
 const r=await p.evaluate(async()=>{ const l=await BeenPro.lire((await BeenPro.obtenir('P1')).blob), T=k=>new TextDecoder().decode(l.fichiers[k]||new Uint8Array()); const d=l.index.documents; const m=d.find(x=>x.ged==='G-IFC-IMP1');
  return {docs:d.map(x=>[x.ged,x.json]),mq:m?T(m.md):'',pl:d.find(x=>x.ged==='G1'),toasts:[...document.querySelectorAll('.toast,[class*=toast]')].map(t=>t.textContent).join(' | '),again:await BeenPro.reintegrer({silencieux:true})}; });
 ok(!r.docs.some(x=>x[0]==='G3'),'fiche sans fichier joint : ignorée, pas intégrée');
 ok(r.docs.some(x=>x[0]==='G1'&&x[1].startsWith('02-planning/'))&&r.docs.some(x=>x[0]==='G2'&&x[1].startsWith('04-securite/')),'documents existants rangés dans la bonne rubrique (planning, sécurité)');
 ok(r.pl&&r.pl.planning&&r.pl.planning.taches===36&&r.pl.planning.jalons===5,'planning existant relu par la nouvelle extraction (36 tâches, 5 jalons)');
 ok(/\| Murs \| 2 \|/.test(r.mq)&&/\| Portes \| 1 \|/.test(r.mq)&&/\| 101 \| Bureau \| R\+1 \|/.test(r.mq)&&/\| R\+1 \| 3\.2 \|/.test(r.mq),'maquette déjà déposée : niveaux, éléments et pièces relus depuis le projet');
 ok(r.again.total===0&&r.again.echecs.length===0&&r.again.sansFichier.length===1,'deuxième passage : rien n’est refait, la fiche sans fichier n’est pas comptée comme un échec '+JSON.stringify(r.again));
 /* un document déjà lu par l'ancienne intégration n'est pas relu ; un nouveau dépôt seul est lu */
 const r2=await p.evaluate(async()=>{ state.ged.push({id:'G9',nom:'Note',type:'Note',corps:'',fichier:{data:'data:text/plain;base64,'+btoa('Consignes du jour'),name:'Note.txt',type:'text/plain'}}); return await BeenPro.reintegrer({silencieux:true}); });
 ok(r2.total===1&&r2.integres===1,'seul le fichier jamais lu est lu ('+r2.total+')');
 /* marqueurs de lecture : chaque document lu à 100 % et intégration vérifiée */
 const et=await p.evaluate(()=>BeenPro.etatLecture()); ok(et.length>=4&&et.every(d=>d.complet&&d.pourcentage===100),'marqueur : tous les documents lus à 100 %, intégration vérifiée ('+et.map(d=>d.pourcentage).join('/')+')');
 /* fichier modifié : relu en entier, comparé, nouvelle version avec nota */
 const r3=await p.evaluate(async()=>{ const g=state.ged.find(x=>x.id==='G9'); g.fichier={data:'data:text/plain;base64,'+btoa('Consignes du jour : port du casque et des gants'),name:'Note.txt',type:'text/plain'}; const x=await BeenPro.reintegrer({silencieux:true}); const l=await BeenPro.lire((await BeenPro.obtenir('P1')).blob); const d=l.index.documents.filter(e=>e.ged==='G9'); const last=d[d.length-1]; return {x,ids:d.map(e=>e.id),evo:last.evolution,md:new TextDecoder().decode(l.fichiers[last.md])}; });
 ok(r3.x.total===1&&r3.x.deja_lus>=3&&r3.ids.join()==='note-v1,note-v2','fichier modifié : seul lui est relu, nouvelle version v2 ('+r3.ids.join(', ')+')');
 ok(/Texte modifié page 1/.test(r3.evo)&&/## Nota — évolution depuis note-v1/.test(r3.md),'nota d’évolution : '+r3.evo);
 /* lecture incomplète : relue et remplacée (même version) */
 const r4=await p.evaluate(async()=>{ const rec=await BeenPro.obtenir('P1'); const z=await BeenPro._zip.lire(rec.blob); const ix=JSON.parse(new TextDecoder().decode(z['00-index.json'])); const e=ix.documents.find(x=>x.ged==='G2'); e.lecture.complete=false; e.lecture.pourcentage=60; z['00-index.json']=new TextEncoder().encode(JSON.stringify(ix)); rec.blob=BeenPro._zip.ecrire(Object.keys(z).sort((a,b)=>a==='00-index.json'?-1:b==='00-index.json'?1:a<b?-1:1).map(k=>/\/$/.test(k)?{nom:k}:{nom:k,donnees:z[k]})); rec.maj_le=new Date().toISOString();
   await new Promise((ok,ko)=>{ const q=indexedDB.open('been11-pro',1); q.onsuccess=()=>{ const t=q.result.transaction('pro','readwrite'); t.objectStore('pro').put(rec,'P1'); t.oncomplete=ok; t.onerror=ko; }; });
   const x=await BeenPro.reintegrer({silencieux:true}); const l=await BeenPro.lire((await BeenPro.obtenir('P1')).blob); return {x,d:l.index.documents.filter(e=>e.ged==='G2').map(e=>[e.id,e.lecture.complete])}; });
 ok(r4.x.total===1&&r4.d.length===1&&r4.d[0][1]===true,'lecture incomplète (60 %) : relue et remplacée, de nouveau à 100 % ('+JSON.stringify(r4.d)+' '+JSON.stringify(r4.x)+')');
 ok(!A.m.erreurs.length,'aucune erreur de page '+A.m.erreurs.slice(0,2).join('|'));
 await A.ctx.close(); await b.close(); srv.close();
 console.log((n-bad)+'/'+n+' vérifications réussies'); process.exit(bad?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
