/* Fichier .pro, étape 4 : intégration d'un document déposé (texte complet, images extraites avec page, références, index, envoi).
   Lancer : node tests/pro-integration.e2e.js   (playwright et chromium requis) */
const {chromium}=require('playwright'); const S=require('./_faux-serveur.js');
let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } else console.log('ok : '+m); };
const att=ms=>new Promise(r=>setTimeout(r,ms));
async function jusque(f,ms){ const t0=Date.now(); while(Date.now()-t0<ms){ try{ if(await f()) return true; }catch(e){} await att(250); } return false; }
(async()=>{
 const {srv,url}=await S.serveur(); const b=await chromium.launch({args:['--no-sandbox']});
 const base=S.creerBase(); const A=await S.ouvrirClient(b,base,url,'A'); const p=A.page;
 ok(await jusque(()=>p.evaluate(async()=>!!(window.BeenPro&&await BeenPro.obtenir('P1'))),25000),'.pro prêt');
 await p.addScriptTag({url:url+'/lib/jspdf.umd.min.js'});
 const r=await p.evaluate(async()=>{
  const out={};
  /* PDF de 2 pages : texte + une image en page 2 */
  const {jsPDF}=window.jspdf; const d=new jsPDF(); d.text('Planning général du chantier',20,20); d.text('Tâche 1 : terrassement du 05/01 au 20/01',20,30);
  const c=document.createElement('canvas'); c.width=120; c.height=80; const x=c.getContext('2d'); x.fillStyle='#f2a900'; x.fillRect(0,0,120,80); x.fillStyle='#000'; x.fillRect(20,20,40,40);
  d.addPage(); d.text('Diagramme des dépendances',20,20); d.addImage(c.toDataURL('image/png'),'PNG',20,30,60,40);
  const pdf=new File([d.output('blob')],'Planning général.pdf',{type:'application/pdf'});
  out.pdf=await BeenPro.integrer(pdf,{ent:'pla',type:'Planning',lot:'GO',titre:'Planning général'});
  /* Word avec une image */
  const png=await new Promise(r=>c.toBlob(r,'image/png')), pngU=new Uint8Array(await png.arrayBuffer());
  const docXml='<?xml version="1.0"?><w:document xmlns:w="w" xmlns:a="a" xmlns:r="r"><w:body><w:p><w:r><w:t>Plan de prévention</w:t></w:r></w:p><w:p><w:r><w:drawing><a:blip r:embed="rId5"/></w:drawing></w:r></w:p><w:p><w:r><w:t>Port du casque obligatoire</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Risque</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Mesure</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>';
  const rels='<?xml version="1.0"?><Relationships><Relationship Id="rId5" Target="media/image1.png"/></Relationships>';
  const docx=new File([BeenPro._zip.ecrire([{nom:'word/document.xml',donnees:docXml},{nom:'word/_rels/document.xml.rels',donnees:rels},{nom:'word/media/image1.png',donnees:pngU}])],'PPSPS.docx');
  out.docx=await BeenPro.integrer(docx,{ent:'sec',type:'PPSPS'});
  /* Excel */
  const sst='<sst><si><t>Poste</t></si><si><t>Montant</t></si><si><t>Gros œuvre</t></si></sst>', wb='<workbook><sheets><sheet name="Situation 4"/></sheets></workbook>';
  const sh='<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"><v>125000</v></c></row></sheetData></worksheet>';
  const xlsx=new File([BeenPro._zip.ecrire([{nom:'xl/sharedStrings.xml',donnees:sst},{nom:'xl/workbook.xml',donnees:wb},{nom:'xl/worksheets/sheet1.xml',donnees:sh}])],'Situation 4.xlsx');
  out.xlsx=await BeenPro.integrer(xlsx,{ent:'bud',type:'Situation de travaux'});
  /* organigramme, vidéo, deuxième version du même planning */
  out.org=await BeenPro.integrer(new File(['Directeur de travaux : A. Diallo\nConducteur : M. Fall'],'Organigramme.txt',{type:'text/plain'}),{ent:'org'});
  out.vid=await BeenPro.integrer(new File([new Uint8Array(100)],'Réunion chantier.mp4',{type:'video/mp4'}),{ent:'adm',transcrire:false});
  /* audio : vrai fichier WAV (1,5 s) ; transcripteur remplacé (le modèle n'est pas téléchargeable dans le test) */
  const sr=8000, ns=12000, wav=new DataView(new ArrayBuffer(44+ns*2)); const W=(o,t)=>{ for(let i=0;i<t.length;i++) wav.setUint8(o+i,t.charCodeAt(i)); };
  W(0,'RIFF'); wav.setUint32(4,36+ns*2,true); W(8,'WAVE'); W(12,'fmt '); wav.setUint32(16,16,true); wav.setUint16(20,1,true); wav.setUint16(22,1,true); wav.setUint32(24,sr,true); wav.setUint32(28,sr*2,true); wav.setUint16(32,2,true); wav.setUint16(34,16,true); W(36,'data'); wav.setUint32(40,ns*2,true);
  for(let i=0;i<ns;i++) wav.setInt16(44+i*2,Math.round(8000*Math.sin(i/8000*2*Math.PI*440)),true);
  let recu=null; BeenPro.transcripteur=async(audio)=>{ recu=audio.length; return {texte:'Bonjour, réunion de chantier.',segments:[{de:0,a:1.2,texte:' Bonjour, réunion de chantier.'}]}; };
  out.aud=await BeenPro.integrer(new File([wav.buffer],'Compte rendu oral.wav',{type:'audio/wav'}),{ent:'adm'});
  out.audTr=await out.aud.transcription; out.recu=recu;
  /* maquette IFC : résumé rangé dans 05-techniques/maquette */
  out.ifc=await BeenPro.integrer(new File(['ISO-10303-21;'],'Maquette R+5.ifc'),{ent:'mai',maquette:{schema:'IFC4',batiments:[{nom:'Bâtiment A'}],niveaux:[{id:1,nom:'R+0',cote:0},{id:2,nom:'R+1',cote:3.2}],espaces:[{nom:'101',nomLong:'Bureau',niveauId:2}],elements:[{cat:'Murs'},{cat:'Murs'},{cat:'Portes'}]}});
  out.v2=await BeenPro.integrer(pdf,{ent:'pla',titre:'Planning général'});
  const rec=await BeenPro.obtenir('P1'), l=await BeenPro.lire(rec.blob), T=k=>new TextDecoder().decode(l.fichiers[k]||new Uint8Array());
  out.noms=Object.keys(l.fichiers); out.index=l.index; out.mdPdf=T(out.pdf.fichier); out.mdDocx=T(out.docx.fichier); out.mdX=T(out.xlsx.fichier); out.mdOrg=T(out.org.fichier); out.mdVid=T(out.vid.fichier); out.mdAud=T(out.aud.fichier); out.jsAud=JSON.parse(T(out.aud.json)); out.mdIfc=T(out.ifc.fichier);
  out.ordre0=out.noms[0]; return out; });
 ok(r.pdf.ok&&r.pdf.fichier==='02-planning/planning-general-v1.md','PDF rangé dans 02-planning ('+r.pdf.fichier+')');
 ok(/Planning général du chantier/.test(r.mdPdf)&&/terrassement du 05\/01 au 20\/01/.test(r.mdPdf),'texte complet du PDF');
 ok(/### Page 1/.test(r.mdPdf)&&/### Page 2/.test(r.mdPdf),'texte découpé par page');
 ok(r.pdf.images.length===1&&r.noms.includes('06-images/img-001.png'),'image du PDF extraite dans 06-images');
 ok(/### Page 2[\s\S]*\[img-001\]/.test(r.mdPdf)&&!/### Page 1[^#]*\[img-001\]/.test(r.mdPdf),'renvoi [img-001] à la page 2 où elle apparaît');
 const im=r.index.images.find(e=>e.ref==='img-001'); ok(im&&im.document==='planning-general-v1'&&im.page===2,'index : image liée au document et à la page');
 ok(r.docx.fichier==='04-securite/ppsps-v1.md'&&/Plan de prévention[\s\S]*\[img-002\][\s\S]*Port du casque/.test(r.mdDocx),'Word : texte avec l’image à sa place');
 ok(/\| Risque \| Mesure \|/.test(r.mdDocx),'Word : tableaux lus');
 ok(r.xlsx.fichier==='03-finance/situation-4-v1.md'&&/## Situation 4/.test(r.mdX)&&/\| Gros œuvre \| 125000 \|/.test(r.mdX),'Excel : feuille en tableau dans 03-finance');
 ok(r.org.fichier==='01-administratif/organigramme/organigramme-v1.md'&&/Conducteur : M\. Fall/.test(r.mdOrg),'organigramme rangé dans Administratif');
 ok(r.vid.fichier==='09-videos/transcriptions/reunion-chantier-v1.md'&&/Transcription : a_faire/.test(r.mdVid)&&r.noms.includes('09-videos/transcriptions/reunion-chantier-v1.json'),'vidéo référencée (.md + .json), transcription à faire');
 ok(r.v2.ref==='planning-general-v2'&&r.v2.images[0]==='img-003','même document redéposé : version 2, nouvelles références');
 ok(r.ordre0==='00-index.json','index toujours au-dessus');
ok(r.audTr&&r.audTr.ok&&r.recu===24000,'audio : son ramené à 16 kHz mono puis transcrit ('+r.recu+' échantillons)');
 ok(r.aud.fichier.startsWith('08-audios/transcriptions/')&&/\[0:00\] Bonjour, réunion de chantier\./.test(r.mdAud)&&/Durée : 0:02/.test(r.mdAud)&&/à relire/.test(r.mdAud),'transcription dans 08-audios/transcriptions, avec repères de temps');
 ok(/Transcription : fait/.test(r.mdAud)&&r.jsAud.transcription.statut==='fait'&&r.jsAud.pages[0].segments[0].repere==='0:00','JSON de l’audio : transcription faite, segments avec repères');
 const ea=r.index.documents.find(e=>e.id===r.aud.ref); ok(ea&&ea.transcription&&ea.transcription.statut==='fait','index : transcription faite');
 ok(r.ifc.fichier==='05-techniques/maquette/maquette-r-5-v1.md'&&/Schéma IFC : IFC4/.test(r.mdIfc)&&/\| Murs \| 2 \|/.test(r.mdIfc)&&/\| 101 \| Bureau \| R\+1 \|/.test(r.mdIfc),'maquette IFC : résumé (niveaux, éléments, pièces) dans 05-techniques/maquette');
 const doc=r.index.documents.find(e=>e.id==='planning-general-v1'); ok(doc&&doc.lot==='GO'&&doc.nom_origine==='Planning général.pdf'&&doc.pages===2&&doc.par.societe==='Société test'&&doc.json==='02-planning/planning-general-v1.json','index : lot, fichier d’origine, pages, auteur, chemin du .json');
 ok(await jusque(()=>{ const ref=base.docs.get('pro/ref'); return ref&&ref.data.maj_le===r.index.maj_le; },10000),'le .pro mis à jour part sur le serveur');
 ok(!A.m.erreurs.length,'aucune erreur de page '+A.m.erreurs.slice(0,2).join('|'));
 await A.ctx.close(); await b.close(); srv.close();
 console.log((n-bad)+'/'+n+' vérifications réussies'); process.exit(bad?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
