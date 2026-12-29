/* .pro : un Markdown par dossier (00-dossier.md) et un index Markdown (00-index.md), lus par le moteur en mode manuel ou assisté.
   Lancer : node tests/pro-markdown-dossier.e2e.js   (playwright et chromium requis) */
const {chromium}=require('playwright'); const S=require('./_faux-serveur.js');
let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } else console.log('ok : '+m); };
const att=ms=>new Promise(r=>setTimeout(r,ms));
async function jusque(f,ms){ const t0=Date.now(); while(Date.now()-t0<ms){ try{ if(await f()) return true; }catch(e){} await att(250); } return false; }
(async()=>{
 const {srv,url}=await S.serveur(); const b=await chromium.launch({args:['--no-sandbox']});
 const base=S.creerBase(); const A=await S.ouvrirClient(b,base,url,'A'); const p=A.page; const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
 ok(await jusque(()=>p.evaluate(async()=>!!(window.BeenPro&&await BeenPro.obtenir('P1'))),25000),'.pro prêt');
 const r=await p.evaluate(async()=>{
  const o={}; o.vide=await BeenPro.lireDossier('planning'); o.index0=await BeenPro.lireDossier();
  const t1=new File(['Compte rendu de réunion n°12\nPrésents : MOE, GO, CVC\nDécision : coulage du plancher R+2 le 15/01'],'CR reunion 12.txt',{type:'text/plain'});
  const t2=new File(['Planning : terrassement du 05/01 au 20/01, gros œuvre ensuite'],'Note planning.txt',{type:'text/plain'});
  o.i1=await BeenPro.integrer(t1,{ent:'adm',type:'Compte rendu (CR)',titre:'CR réunion 12'});
  o.i2=await BeenPro.integrer(t2,{ent:'pla',type:'Planning',lot:'GO',titre:'Note planning'});
  o.cr=await BeenPro.lireDossier('cr'); o.pla=await BeenPro.lireDossier('02-planning/'); o.adm=await BeenPro.lireDossier('administratif'); o.index=await BeenPro.lireDossier();
  const rec=await BeenPro.obtenir('P1'); o.man=await BeenPro.verifier(rec.blob); const l=await BeenPro.lire(rec.blob);
  o.cles=Object.keys(l.fichiers); o.idxDocs=(l.index.documents||[]).map(d=>d.md);
  return o; });
 ok(r.vide&&/^# Planning/.test(r.vide)&&/dossier vide/.test(r.vide),'dossier vide : Markdown présent, marqué vide');
 ok(r.index0&&/02-planning\/00-dossier\.md/.test(r.index0),'00-index.md : liste les dossiers et le fichier à lire');
 ok(r.i1&&r.i1.ok&&r.i2&&r.i2.ok,'deux documents intégrés ('+JSON.stringify([r.i1&&r.i1.md,r.i2&&r.i2.md])+')');
 ok(r.cr&&/\| CR réunion 12 \|/.test(r.cr)&&/coulage du plancher R\+2/.test(r.cr),'01-administratif/cr/00-dossier.md : sommaire + contenu complet du CR');
 ok(r.cr&&!/terrassement/.test(r.cr),'le Markdown du CR ne contient que son dossier');
 ok(r.pla&&/terrassement du 05\/01 au 20\/01/.test(r.pla)&&/\| GO \|/.test(r.pla),'02-planning/00-dossier.md : contenu et lot');
 ok(r.adm&&/Sous-dossiers : .*Comptes rendus \(CR\)/.test(r.adm),'Administratif renvoie à ses sous-dossiers (CR, organigramme)');
 ok(r.index&&/\| Planning \| `02-planning\/` \| 1 \|/.test(r.index),'00-index.md : nombre de documents par dossier à jour');
 ok(r.man.length===0,'structure valide '+r.man.join(', '));
 ok(r.cles[0]==='00-index.json'&&r.cles[1]==='00-index.md','index en tête du zip');
 ok(errs.length===0,'aucune erreur de page '+errs.join(' | '));
 await b.close(); srv.close(); console.log(n-bad+'/'+n+' vérifications réussies'); process.exit(bad?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
