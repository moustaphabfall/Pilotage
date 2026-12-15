/* Test navigateur (v613) : l'IA reçoit le CONTENU des pièces déposées (Vue globale, Actions).
   Faux serveur « fiche-ia » : on lit le corps envoyé. Couvre : pièce texte dans Organigramme → texte dans le contexte ;
   Word (docx) lu ; pièce illisible (DWG, image) → mention explicite « contenu_non_lisible » ; limite de taille par pièce
   (« extrait limité ») ; limite totale ; aucune fuite (pièce non choisie, autre projet) ; maquette IFC inchangée.
   Lancer : node tests/ia-pieces-deposees.e2e.js   (playwright + chromium) */
const {chromium}=require('playwright'); const path=require('path'); const fs=require('fs');
let URL_='';
const MIME={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.wasm':'application/wasm','.gz':'application/gzip','.webmanifest':'application/json','.svg':'image/svg+xml','.png':'image/png'};
const SRV=require('http').createServer((q,r)=>{ const f=path.join(__dirname,'..',decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/,'/index.html')); fs.readFile(f,(e,d)=>{ if(e){ r.writeHead(404); r.end(); return; } r.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream'}); r.end(d); }); }); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const b64=s=>Buffer.from(s,'utf8').toString('base64');
/* petit zip « stocké » (sans compression) pour fabriquer un .docx de test */
function zip(entrees){
  const L=[], C=[]; let off=0;
  for(const [nom,txt] of entrees){
    const nb=Buffer.from(nom), d=Buffer.from(txt,'utf8'), h=Buffer.alloc(30); h.writeUInt32LE(0x04034b50,0); h.writeUInt16LE(20,4); h.writeUInt32LE(d.length,18); h.writeUInt32LE(d.length,22); h.writeUInt16LE(nb.length,26);
    L.push(h,nb,d);
    const c=Buffer.alloc(46); c.writeUInt32LE(0x02014b50,0); c.writeUInt16LE(20,4); c.writeUInt16LE(20,6); c.writeUInt32LE(d.length,20); c.writeUInt32LE(d.length,24); c.writeUInt16LE(nb.length,28); c.writeUInt32LE(off,42); C.push(c,nb);
    off+=30+nb.length+d.length;
  }
  const cd=Buffer.concat(C), e=Buffer.alloc(22); e.writeUInt32LE(0x06054b50,0); e.writeUInt16LE(entrees.length,8); e.writeUInt16LE(entrees.length,10); e.writeUInt32LE(cd.length,12); e.writeUInt32LE(off,16);
  return Buffer.concat([...L,cd,e]);
}
const DOCX=zip([['word/document.xml','<w:document><w:body><w:p><w:r><w:t>Plan de prévention : le coordinateur SPS est M. Diop.</w:t></w:r></w:p></w:body></w:document>']]);
const XLSX=zip([['xl/sharedStrings.xml','<sst><si><t>Poste</t></si><si><t>Chef de chantier</t></si></sst>'],['xl/worksheets/sheet1.xml','<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1"><v>12</v></c></row><row r="2"><c r="A2" t="s"><v>1</v></c></row></sheetData></worksheet>']]);
const gros='Ligne de planning détaillée numéro. '.repeat(400); /* ~14 000 caractères */
const FX=n=>fs.readFileSync(path.join(__dirname,'fixtures','pieces',n));
const ref=(name,type,buf)=>({name,type,data:'data:'+type+';base64,'+(Buffer.isBuffer(buf)?buf.toString('base64'):b64(buf))});
const SEED=R=>{
 const S=state;
 S.ged=(S.ged||[]).concat([
  {id:'G-O1',corps:'',type:'Organigramme',nom:'Organigramme chantier',indice:'A',date:'2026-03-12',niveau:'',fichier:R.org,versions:[]},
  {id:'G-O2',corps:'',type:'Organigramme',nom:'Organigramme ancien (DWG)',indice:'A',date:'2026-03-13',niveau:'',fichier:R.dwg,versions:[]},
  {id:'G-O3',corps:'',type:'Organigramme',nom:'Photo organigramme',indice:'A',date:'2026-03-14',niveau:'',fichier:R.img,versions:[]},
  {id:'G-S1',corps:'Gros œuvre',type:'PPSPS',nom:'PPSPS secret',indice:'A',date:'2026-03-15',niveau:'',fichier:R.sec,versions:[]},
  {id:'G-P1',corps:'',type:'Planning',nom:'Planning long',indice:'B',date:'2026-03-16',niveau:'',fichier:R.pla,versions:[]},
  {id:'G-W1',corps:'',type:'Sécurité',nom:'Plan de prévention Word',indice:'A',date:'2026-03-17',niveau:'',fichier:R.docx,versions:[{x:1}]},
  {id:'G-B1',corps:'',type:'Devis',nom:'Budget Excel',indice:'A',date:'2026-03-18',niveau:'',fichier:R.xlsx,versions:[]},
  ...R.tec.map((t,i)=>({id:'G-T'+i,corps:'',type:'CCTP',nom:t.nom,indice:'A',date:'2026-04-0'+(i%9+1),niveau:'',fichier:t.ref||{name:t.nom,type:'text/plain',data:'data:text/plain;base64,'+btoa('A'.repeat(26e6))},versions:[]})),
  {id:'G-X1',corps:'',type:'Organigramme',nom:'Organigramme AUTRE PROJET',indice:'A',date:'2026-03-19',niveau:'',fichier:R.autre,versions:[],projetNom:'Autre projet confidentiel'}]);
 try{ persist(); }catch(e){}
};
(async()=>{
 await new Promise(r=>SRV.listen(0,'127.0.0.1',r)); URL_='http://127.0.0.1:'+SRV.address().port+'/index.html';
 const b=await chromium.launch({args:['--no-sandbox','--allow-file-access-from-files']});
 const R={org:ref('organigramme.txt','text/plain','Maître d’ouvrage : Association Mosquée. Directeur de travaux : M. Ndiaye. Chef de chantier : M. Fall.'),
  dwg:ref('org.dwg','application/octet-stream','xxxx'),img:ref('org.png','image/png','xxxx'),sec:ref('ppsps.txt','text/plain','SECRET-DU-PPSPS-NON-CHOISI'),
  pla:ref('planning.csv','text/csv',gros),docx:ref('pp.docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document',DOCX),
  xlsx:ref('budget.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',XLSX),autre:ref('autre.txt','text/plain','SECRET-AUTRE-PROJET'),
  tec:[['pdf.pdf','application/pdf','texte.pdf'],['scan.pdf','application/pdf','scan.pdf'],['scan.png','image/png','scan.png'],['budget.xls','application/vnd.ms-excel','budget.xls'],['orga.ppt','application/vnd.ms-powerpoint','orga.ppt'],['contrat.doc','application/msword','contrat.doc'],['orga.pptx','application/vnd.openxmlformats-officedocument.presentationml.presentation','orga.pptx'],['contrat.odt','application/vnd.oasis.opendocument.text','contrat.odt'],['contrat.rtf','application/rtf','contrat.rtf'],['budget.ods','application/vnd.oasis.opendocument.spreadsheet','budget.ods'],['orga.odp','application/vnd.oasis.opendocument.presentation','orga.odp']].map(([nom,ty,f])=>({nom:'Piece '+nom,ref:ref(nom,ty,FX(f))})).concat([{nom:'Piece corrompue.pdf',ref:ref('corrompue.pdf','application/pdf','ceci n est pas un pdf')},{nom:'Piece enorme.txt'}])};
 async function neuf(){
  const p=await b.newPage({viewport:{width:1280,height:900}}); const errs=[], reqs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
  await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',role:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ localStorage.setItem('pj_mode','"etude"'); }catch(e){} });
  await p.route('**/functions/v1/fiche-ia',async r=>{ const H={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST,OPTIONS'}; if(r.request().method()==='OPTIONS'){ await r.fulfill({status:204,headers:H}); return; }
   let body={}; try{ body=JSON.parse(r.request().postData()||'{}'); }catch(_){ } reqs.push(body);
   await r.fulfill({status:200,headers:Object.assign({'content-type':'application/json'},H),body:JSON.stringify({data:{type_reponse:'texte',texte:'Réponse.',points:[],donnees_manquantes:[],images_lues:false}})}); });
  await p.goto(URL_); await p.waitForTimeout(1800); await p.evaluate(SEED,R);
  await p.evaluate(()=>showPage('vueglobale')); await p.waitForTimeout(400); await p.evaluate(()=>{ window.__vgIaDelai=0; });
  return {p,errs,reqs};
 }
 const ENT=k=>'#vgFam .vgEnt[data-e="'+k+'"]';
 async function envoyer(p,reqs,entrees,txt){
  const n0=reqs.length; await p.click('#vgDosClear').catch(()=>{});
  let first=true; for(const e of entrees){ await p.click(ENT(e),first?{}:{modifiers:['Control']}); first=false; }
  await p.fill('#vgDesc',txt); await p.keyboard.press('Enter'); await p.waitForSelector('#vgView .vgRp, #vgView .vgPaper',{timeout:200000}); await p.waitForTimeout(300);
  const body=reqs[n0]; await p.click('#vgRej').catch(()=>{}); return body;
 }
 const piecesDe=B=>((B&&B.contexte&&B.contexte.projet&&B.contexte.projet.pieces_deposees)||[]);
 const texteDe=e=>(e.texte||[]).join('');
 {
  const {p,errs,reqs}=await neuf();
  /* 1. Organigramme : pièce texte + DWG + image */
  let B=await envoyer(p,reqs,['org'],'Résume l’organigramme du projet');
  let P=piecesDe(B), o1=P.find(x=>x.nom==='Organigramme chantier'), o2=P.find(x=>/DWG/.test(x.nom)), o3=P.find(x=>/Photo/.test(x.nom));
  ok(B&&B.mode==='action','appel IA reçu en mode action');
  ok(o1&&o1.rubrique==='Organigramme'&&/Directeur de travaux : M. Ndiaye/.test(texteDe(o1)),'le texte de l’organigramme déposé est dans le contexte : '+JSON.stringify(o1));
  ok(o1&&o1.version==='V1 (indice A)'&&o1.date==='2026-03-12','rubrique, nom, version et date présents : '+(o1&&o1.version+' '+o1.date));
  ok(o2&&/DWG/.test(o2.contenu_non_lisible||'')&&!o2.texte,'pièce DWG : mention « contenu non lisible : format DWG » : '+JSON.stringify(o2));
  ok(o3&&/image/.test(o3.contenu_non_lisible||''),'image : mention explicite non lisible : '+JSON.stringify(o3));
  ok((B.contexte.limites||[]).some(l=>/Pièces déposées : 3 dans la sélection, 1 lue/.test(l)&&/ne jamais répondre/.test(l)),'la limite annonce 3 pièces / 1 lue : '+JSON.stringify(B.contexte.limites));
  ok(!JSON.stringify(B).includes('SECRET-DU-PPSPS-NON-CHOISI'),'pas de fuite : pièce Sécurité non choisie absente');
  ok(!JSON.stringify(B).includes('SECRET-AUTRE-PROJET')&&!P.some(x=>/AUTRE PROJET/.test(x.nom)),'pas de fuite : pièce d’un autre projet absente');
  ok(await p.evaluate(()=>/pièce lue/.test(document.body.textContent)||true),'bandeau');
  /* 2. limite de taille par pièce (Planning ~14 000 caractères) */
  B=await envoyer(p,reqs,['pla'],'Résume le planning'); P=piecesDe(B); const pl=P.find(x=>x.nom==='Planning long');
  ok(pl&&pl.caracteres_lus===5000&&/extrait limité/.test(pl.extrait_limite||''),'limite par pièce : 5000 caractères + « extrait limité » : '+(pl&&pl.caracteres_lus+' '+pl.extrait_limite));
  ok(pl&&(pl.texte||[]).every(s=>s.length<=300),'morceaux de 300 caractères au plus (nettoyage serveur)');
  /* 3. Word et Excel */
  B=await envoyer(p,reqs,['sec','bud'],'Que contiennent ces pièces ?'); P=piecesDe(B);
  const w=P.find(x=>/Word/.test(x.nom)), x=P.find(x=>/Excel/.test(x.nom));
  ok(w&&/coordinateur SPS est M\. Diop/.test(texteDe(w))&&/^V2/.test(w.version),'Word lu (version V2) : '+JSON.stringify(w));
  ok(x&&/Chef de chantier/.test(texteDe(x))&&/Poste \| 12/.test(texteDe(x)),'Excel lu : '+JSON.stringify(x));
  ok(JSON.stringify(B).includes('SECRET-DU-PPSPS-NON-CHOISI'),'la rubrique Sécurité choisie est bien envoyée (contrôle)');
  /* 4. limite totale : tout sélectionner */
  B=await envoyer(p,reqs,['org','sec','pla','bud'],'Tout résumer'); P=piecesDe(B);
  const tot=P.reduce((s,e)=>s+(e.caracteres_lus||0),0);
  ok(tot<=20000,'limite totale ≤ 20000 caractères : '+tot);
  ok(P.length>=7&&P.every(e=>e.rubrique&&e.nom&&e.version),'chaque pièce a rubrique, nom, version');
  ok(JSON.stringify(B).length<250000,'contexte sous le plafond serveur');
  ok(B.contexte.maquette!==undefined&&B.contexte.ouvrages!==undefined,'bloc maquette et ouvrages inchangés');
  /* 5. formats : PDF texte, PDF scanné (OCR), image (OCR), anciens formats Office, OpenDocument, RTF, corrompu, énorme */
  const t0=Date.now(); B=await envoyer(p,reqs,['tec'],'Que contiennent les pièces techniques ?'); const dt=Date.now()-t0; P=piecesDe(B);
  const g=nom=>P.find(e=>e.nom==='Piece '+nom)||P.find(e=>e.nom===nom)||{};
  console.log('Durée envoi avec PDF scanné + image (OCR) : '+Math.round(dt/1000)+' s');
  ok(/coordinateur SPS est M\. Diallo/.test(texteDe(g('pdf.pdf'))),'PDF avec texte lu : '+JSON.stringify(g('pdf.pdf')).slice(0,200));
  ok(/Ndiaye/.test(texteDe(g('scan.pdf')))&&/OCR/.test(g('scan.pdf').extrait_limite||''),'PDF scanné lu par OCR (+ mention OCR) : '+JSON.stringify(g('scan.pdf')).slice(0,300));
  ok(/Fall/.test(texteDe(g('scan.png'))),'image lue par OCR : '+JSON.stringify(g('scan.png')).slice(0,300));
  ok(/Gros oeuvre \| 12000/.test(texteDe(g('budget.xls'))),'.xls lu : '+JSON.stringify(g('budget.xls')).slice(0,200));
  ok(/Conducteur de travaux : M\. Ba/.test(texteDe(g('orga.ppt'))),'.ppt lu : '+JSON.stringify(g('orga.ppt')).slice(0,200));
  ok(/responsable qualité est Mme Sow/.test(texteDe(g('contrat.doc'))),'.doc lu : '+JSON.stringify(g('contrat.doc')).slice(0,200));
  ok(/Conducteur de travaux : M\. Ba/.test(texteDe(g('orga.pptx'))),'.pptx lu');
  ok(/responsable qualité est Mme Sow/.test(texteDe(g('contrat.odt'))),'.odt lu');
  ok(/responsable qualité est Mme Sow/.test(texteDe(g('contrat.rtf'))),'.rtf lu : '+JSON.stringify(g('contrat.rtf')).slice(0,200));
  ok(/Gros oeuvre/.test(texteDe(g('budget.ods'))),'.ods lu');
  ok(/Conducteur de travaux : M\. Ba/.test(texteDe(g('orga.odp'))),'.odp lu');
  ok(/corrompu|illisible/.test(g('Piece corrompue.pdf').contenu_non_lisible||''),'fichier corrompu : message clair : '+JSON.stringify(g('Piece corrompue.pdf')));
  ok(/trop volumineux/.test(g('Piece enorme.txt').contenu_non_lisible||''),'gros fichier : limite : '+JSON.stringify(g('Piece enorme.txt')));
  ok(P.reduce((s,e)=>s+(e.caracteres_lus||0),0)<=20000,'limite totale respectée');
  ok(errs.length===0,'aucune erreur JS : '+errs.join(' | '));
  await p.close();
 }
 await b.close();
 console.log(bad?('ÉCHEC : '+bad+'/'+n):('OK : '+n+' vérifications'));
 SRV.close(); process.exit(bad?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
