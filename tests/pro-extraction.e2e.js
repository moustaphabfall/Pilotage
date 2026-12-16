/* Extraction fidèle (.pro) : planning de référence + Word + Excel + PowerPoint + image (OCR) ; exploitable sans IA ; temps avant / après.
   Le PDF de référence par défaut est un planning d'essai qui reproduit les défauts constatés (tests/fixtures/planning-essai.pdf).
   Pour le vrai planning de la mosquée : PRO_REF=/chemin/planning.pdf PRO_ATTENDU=/chemin/attendu.json node tests/pro-extraction.e2e.js
   Lancer : node tests/pro-extraction.e2e.js   (playwright et chromium requis) */
const {chromium}=require('playwright'); const S=require('./_faux-serveur.js'); const fs=require('fs'), path=require('path'), os=require('os'), {execFileSync}=require('child_process');
let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } else console.log('ok : '+m); };
const att=ms=>new Promise(r=>setTimeout(r,ms));
async function jusque(f,ms){ const t0=Date.now(); while(Date.now()-t0<ms){ try{ if(await f()) return true; }catch(e){} await att(250); } return false; }
const FIX=path.join(__dirname,'fixtures'), REF=process.env.PRO_REF||path.join(FIX,'planning-essai.pdf'), ATT=process.env.PRO_ATTENDU||(process.env.PRO_REF?null:path.join(FIX,'planning-essai.attendu.json'));
const b64=f=>fs.readFileSync(f).toString('base64');
(async()=>{
 const {srv,url}=await S.serveur(); const b=await chromium.launch({args:['--no-sandbox']});
 const base=S.creerBase(); const A=await S.ouvrirClient(b,base,url,'A'); const p=A.page;
 ok(await jusque(()=>p.evaluate(async()=>!!(window.BeenPro&&await BeenPro.obtenir('P1'))),25000),'.pro prêt');
 const fichiers={pdf:[path.basename(REF),b64(REF),'application/pdf'],docx:['ppsps-essai.docx',b64(path.join(FIX,'ppsps-essai.docx')),''],xlsx:['situation-essai.xlsx',b64(path.join(FIX,'situation-essai.xlsx')),''],pptx:['reunion-essai.pptx',b64(path.join(FIX,'reunion-essai.pptx')),''],image:['bon-livraison-essai.png',b64(path.join(FIX,'bon-livraison-essai.png')),'image/png'],scan:['scan-essai.pdf',b64(path.join(FIX,'scan-essai.pdf')),'application/pdf']};
 /* AVANT : ancienne extraction (v617) sur le même PDF, pour mesurer et montrer les défauts */
 const ancien=fs.readFileSync(path.join(__dirname,'_ancienne-extraction.txt'),'utf8'); const a0=ancien.indexOf(' var ENT_DOSSIER'), a1=ancien.length;
 const avant=await p.evaluate(async([code,f])=>{ const fn=new Function('G','enc','dec',code.replace(/^ var ENT_DOSSIER.*$/m,'')+'; return lirePdf;')(window,new TextEncoder(),new TextDecoder());
  const u=Uint8Array.from(atob(f[1]),c=>c.charCodeAt(0)), file=new File([u],f[0],{type:f[2]}); const t0=performance.now(), r=await fn(file); return {ms:Math.round(performance.now()-t0),texte:r.pages.map(x=>x.texte).join('\n')}; },[ancien.slice(a0,a1),fichiers.pdf]);
 /* APRÈS : nouvelle extraction, intégrée au .pro */
 const r=await p.evaluate(async(F)=>{ const out={}, mk=f=>new File([Uint8Array.from(atob(f[1]),c=>c.charCodeAt(0))],f[0],{type:f[2]});
  const t0=performance.now(); out.pdf=await BeenPro.integrer(mk(F.pdf),{ent:'pla',type:'Planning',lot:'GO',titre:'Planning contractuel'}); out.msPdf=Math.round(performance.now()-t0);
  const t1=performance.now(); out.pdf2=await BeenPro.integrer(mk(F.pdf),{ent:'pla',type:'Planning',lot:'GO',titre:'Planning contractuel'}); out.msPdfCache=Math.round(performance.now()-t1);
  const t2=performance.now(); const L=await Promise.all([BeenPro.integrer(mk(F.docx),{ent:'sec',type:'PPSPS'}),BeenPro.integrer(mk(F.xlsx),{ent:'bud',type:'Situation de travaux'}),BeenPro.integrer(mk(F.pptx),{ent:'adm',type:'Compte rendu'}),BeenPro.integrer(mk(F.image),{ent:'adm',type:'Bon de livraison'})]); out.msParallele=Math.round(performance.now()-t2);
  [out.docx,out.xlsx,out.pptx,out.image]=L;
  out.scan=await BeenPro.integrer(mk(F.scan),{ent:'adm',type:'Bon de livraison scanné'});
  out.abime=BeenProX.qualiteTexte('P l a nn i n g c ontr a c tu el').abime; out.sain=BeenProX.qualiteTexte('Planning contractuel de la mosquée').abime;
  const rec=await BeenPro.obtenir('P1'); const u8=new Uint8Array(await rec.blob.arrayBuffer()); let s=''; for(let i=0;i<u8.length;i+=8192) s+=String.fromCharCode.apply(null,u8.subarray(i,i+8192)); out.zip=btoa(s);
  return out; },fichiers);
 ok(r.pdf.ok&&r.pdf.json==='02-planning/planning-contractuel-v1.json','PDF intégré : '+r.pdf.md+' + .json');
 /* ---------- lecture du .pro SANS la plateforme et SANS IA : ici, dans Node, avec un simple dézippage ---------- */
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pro-')); const zf=path.join(dir,'p.zip'); fs.writeFileSync(zf,Buffer.from(r.zip,'base64'));
 execFileSync('python3',['-c','import zipfile,sys; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])',zf,path.join(dir,'x')]); const X=f=>path.join(dir,'x',f);
 const idx=JSON.parse(fs.readFileSync(X('00-index.json'),'utf8')); ok(fs.existsSync(X('FORMAT.md')),'FORMAT.md à la racine');
 const e=idx.documents.find(d=>d.id==='planning-contractuel-v1'); ok(e&&e.sha256&&/^[0-9a-f]{64}$/.test(e.sha256)&&e.methode&&e.qualite!=null&&e.md&&e.json&&e.pages===3,'index : id, empreinte, méthode, qualité, pages, chemins .md/.json');
 const md=fs.readFileSync(X(e.md),'utf8'), J=JSON.parse(fs.readFileSync(X(e.json),'utf8'));
 /* fidélité du Markdown */
 ok(/Planning contractuel/.test(md),'titre « Planning contractuel »');
 ok([1,2,3,4,5].every(k=>md.includes('Jalon contractuel '+k)),'les 5 jalons « Jalon contractuel 1 … 5 » complets');
 ok(md.includes('SS+3')&&md.includes('REC FS+52'),'« SS+3 » et « REC FS+52 » conservés');
 ok(md.includes('3 330 M FCFA HT'),'« 3 330 M FCFA HT » conservé');
 const eclate=md.match(/(?:^|[\s|])(?:\p{L} ){3,}\p{L}(?=[\s|]|$)/mu); ok(!eclate,'aucune suite de lettres isolées'+(eclate?' : « '+eclate[0]+' »':''));
 const lignesTab=md.split('\n').filter(l=>/^\| (L\d\d|J\d|REC) \|/.test(l)&&l.split(/(?<!\\)\|/).length-2===10); ok(lignesTab.length===42,'42 lignes du tableau en Markdown ('+lignesTab.length+')');
 ok(md.split('\n').filter(l=>/^\| Code \| Tâche \|/.test(l)).every(l=>l.split(/(?<!\\)\|/).length-2===10)&&/\*\*Tableau T1 \(suite\)\*\*\n\n\| Code \| Tâche/.test(md),'tableau Markdown de 10 colonnes, en-têtes répétés sur la page suivante');
 ok(/### Page 1/.test(md)&&/### Page 2/.test(md)&&/### Page 3/.test(md),'marqueur par page');
 ok(/Entreprise Générale Sahel Construction SARL/.test(md)&&/Bureau de contrôle|Électricité Diop & Fils SUARL/.test(md),'noms d’entreprises complets (cellules sur deux lignes recollées)');
 ok(/Dessin vectoriel.*tableau T1/.test(md)&&idx.images.some(i=>i.document===e.id&&/^07-schemas\//.test(i.fichier)&&i.page===3),'page 3 (diagramme) : capture dans 07-schemas + description qui renvoie au tableau T1');
 /* JSON : tableaux typés, provenance */
 const T1=J.tableaux[0]; ok(T1&&T1.colonnes.length===10&&T1.lignes.length===42&&T1.pages.join()==='1,2','JSON : tableau de 10 colonnes, 42 lignes, sur les pages 1 et 2 (en-têtes gardés)');
 const cDeb=T1.colonnes.find(c=>c.role==='debut_tot'), l0=T1.lignes[0]; ok(l0[cDeb.nom].type==='date'&&/^\d{4}-\d{2}-\d{2}$/.test(l0[cDeb.nom].v)&&/\d{2}\/\d{2}\/\d{4}/.test(l0[cDeb.nom].t),'dates en ISO avec le texte d’origine à côté');
 const cDur=T1.colonnes.find(c=>c.role==='duree'); ok(typeof l0[cDur.nom].v==='number','durées en nombres');
 const mt=J.champs.montants.find(m=>m.texte==='3 330 M FCFA HT'); ok(mt&&mt.montant===3330000000&&mt.unite==='FCFA'&&mt.taxe==='HT'&&mt.page===1,'montant : 3 330 M FCFA HT = 3 330 000 000, unité FCFA, HT, page 1');
 ok(J.pages.length===3&&J.pages.every(x=>typeof x.texte==='string')&&J.pages[0].texte.includes('Planning contractuel'),'texte brut de chaque page dans pages[n].texte');
 /* planning exploitable par le code */
 const P=J.planning; ok(P&&P.nb_taches===36&&P.nb_jalons===5,'planning : 36 tâches et 5 jalons retrouvés par le code ('+(P&&P.nb_taches)+' / '+(P&&P.nb_jalons)+')');
 const jr=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/864e5);
 ok(P.controle.convention&&P.controle.coherentes===P.controle.taches_controlees&&P.controle.taches_controlees===42,'début + durée = fin pour chaque ligne (convention : '+P.controle.convention+')');
 const T=P.taches.filter(t=>t.genre==='tache'); ok(T.every(t=>jr(t.debut_tot,t.fin_tot)===t.duree-1),'recalcul indépendant (Node) : début + durée − 1 = fin sur les 36 tâches');
 ok(P.taches.every(t=>jr(t.debut_tot,t.debut_tard)===t.marge),'marges recalculées (écart tôt / tard) = marges du document');
 const L03=P.taches.find(t=>t.code==='L03'); ok(L03&&L03.antecedents.length===1&&L03.antecedents[0].tache==='L02'&&L03.antecedents[0].type==='SS'&&L03.antecedents[0].decalage===3,'« SS+3 » = {tâche L02, type SS, décalage +3}');
 const L36=P.taches.find(t=>t.code==='L36'); ok(L36&&L36.antecedents[0].tache==='REC'&&L36.antecedents[0].type==='FS'&&L36.antecedents[0].decalage===52,'« REC FS+52 » = {tâche REC, type FS, décalage +52}');
 ok(P.taches.every(t=>t.provenance&&t.provenance.page>=1&&t.provenance.methode),'provenance de chaque tâche (page, méthode)');
 if(ATT){ const att2=JSON.parse(fs.readFileSync(ATT,'utf8')); const diff=[]; att2.forEach(a=>{ const t=P.taches.find(x=>x.code===a.code); if(!t){ diff.push(a.code+' absente'); return; } ['titre','titulaire','duree','debut_tot','fin_tot','debut_tard','fin_tard','marge'].forEach(k=>{ if(t[k]!==a[k]) diff.push(a.code+'.'+k+' : '+t[k]+' ≠ '+a[k]); }); const al=JSON.stringify(t.antecedents.map(x=>[x.tache,x.type,x.decalage])), bl=JSON.stringify(a.antecedents.map(x=>[x.tache,x.type,x.decalage])); if(al!==bl) diff.push(a.code+'.antecedents'); });
  ok(!diff.length,'toutes les valeurs identiques à la source ('+att2.length+' lignes)'+(diff.length?' : '+diff.slice(0,4).join(' | '):'')); }
 /* cohérence Markdown ↔ JSON : chaque valeur du JSON est dans le Markdown */
 const manq=[]; J.tableaux.forEach(t=>t.lignes.forEach(l=>t.colonnes.forEach(c=>{ const v=l[c.nom].t; if(v&&!md.includes(v.replace(/\|/g,'\\|'))) manq.push(v); }))); ok(!manq.length,'cohérence : toutes les cellules du JSON sont dans le Markdown'+(manq.length?' ('+manq.slice(0,3).join(' ; ')+')':''));
 const regen=await p.evaluate(j=>BeenProX.versMarkdown(j),J); ok(regen===md,'le Markdown est exactement celui généré depuis le JSON');
 ok(J.qualite.note>=90&&!J.qualite.pages_douteuses.some(d=>/abîmé|symbole/.test(d.raison)),'qualité '+J.qualite.note+'/100, aucun texte abîmé ni symbole perdu');
 ok(!J.ia&&J.extraction.ia===false,'aucune IA utilisée');
 ok(r.pdf2.ref==='planning-contractuel-v2'&&r.msPdfCache<r.msPdf,'même fichier redéposé : v2 depuis le cache ('+r.msPdfCache+' ms au lieu de '+r.msPdf+' ms)');
 /* ---------- Word, Excel, PowerPoint, image ---------- */
 const rd=(id)=>{ const d=idx.documents.find(x=>x.id===id)||JSON.parse(fs.readFileSync(X('00-index.json'),'utf8')).documents.find(x=>x.id===id); return {md:fs.readFileSync(X(d.md),'utf8'),json:JSON.parse(fs.readFileSync(X(d.json),'utf8')),e:d}; };
 const W=rd(r.docx.ref); ok(/^## Plan particulier de sécurité/m.test(W.md)&&/^### 1\. Organisation du chantier/m.test(W.md),'Word : titres (styles) → ## / ###');
 ok(/\*\*M\. Fall\*\*/.test(W.md)&&/^- Port du casque obligatoire/m.test(W.md)&&/^1\. Accueil sécurité/m.test(W.md),'Word : gras, puces et numérotation conservés');
 ok(W.md.includes('±2 mm')&&W.md.includes('≥ C25/30')&&W.md.includes('3,5 m²')&&W.md.includes('20 °C')&&W.md.includes('Ø12')&&W.md.includes('1 250 000 FCFA HT')&&W.md.includes('980 € TTC')&&W.md.includes('cœur → noyau'),'Word : symboles conservés (± ≥ ² ° Ø FCFA € œ →)');
 ok(/\| Risque \| Mesure \| Responsable \|/.test(W.md)&&W.json.tableaux[0].lignes.length===2,'Word : tableau Markdown + données');
 ok(W.json.champs.montants.some(m=>m.montant===1250000&&m.taxe==='HT')&&W.json.champs.entreprises.some(x=>/Sahel Construction SARL/.test(x.nom)),'Word : champs-clés (montant, entreprise) par règles');
 const XL=rd(r.xlsx.ref); ok(/^## Situation 4/m.test(XL.md)&&/^## Révisions/m.test(XL.md),'Excel : une feuille = une section, nom en titre');
 const tX=XL.json.tableaux[0], cm=tX.colonnes.find(c=>c.titre==='Montant'), cd=tX.colonnes.find(c=>c.titre==='Date'); ok(tX.lignes[0][cm.nom].v===3000000&&tX.lignes[0][cd.nom].v==='2027-03-01','Excel : formules lues en valeurs, dates en ISO');
 ok(tX.lignes.some(l=>Object.values(l).filter(v=>v.t==='Total général HT').length===4),'Excel : cellule fusionnée reportée sur toute la zone');
 const PP=rd(r.pptx.ref); ok(/Diapositive 1 : Réunion de chantier n°12/.test(PP.md)&&/Retard minaret : \+3 jours/.test(PP.md)&&/Notes : Relancer le bureau de contrôle/.test(PP.md)&&/\| Sahel Construction \| 42 \|/.test(PP.md),'PowerPoint : titres, textes, tableau, notes de diapositive');
 const IM=rd(r.image.ref); ok(/Bon de livraison/i.test(IM.md)&&/2481/.test(IM.md)&&/Image de 1400 × 300 px/.test(IM.md),'image : OCR français + une ligne de description');
 const SC=rd(r.scan.ref); ok(/OCR/.test(SC.json.extraction.methode)&&/2481/.test(SC.md)&&SC.json.extraction.methodes_par_page[0].methode.startsWith('OCR'),'PDF scanné (sans texte) : OCR sur la page, méthode notée ('+SC.json.extraction.methode+')');
 ok(r.abime===true&&r.sain===false,'détecteur : « P l a nn i n g c ontr a c tu el » reconnu comme texte abîmé');
 /* ---------- temps ---------- */
 const tps=JSON.parse(fs.readFileSync(X('00-index.json'),'utf8')).documents.reduce((o,d)=>{ (o[d.genre]=o[d.genre]||[]).push(d.duree_ms); return o; },{});
 console.log('\nTEMPS');
 console.log('  PDF de référence (3 pages) — avant : '+avant.ms+' ms ; après : '+r.msPdf+' ms (dont capture de la page dessinée) ; redépôt (cache) : '+r.msPdfCache+' ms');
 console.log('  Par type (extraction seule) : '+Object.keys(tps).map(k=>k+' '+tps[k].join('/')+' ms').join(' · '));
 console.log('  Word + Excel + PowerPoint + image en parallèle : '+r.msParallele+' ms');
 console.log('  Texte AVANT (extrait) : '+avant.texte.slice(0,160).replace(/\n/g,' ⏎ '));
 ok(!A.m.erreurs.length,'aucune erreur de page '+A.m.erreurs.slice(0,2).join('|'));
 await A.ctx.close(); await b.close(); srv.close();
 console.log((n-bad)+'/'+n+' vérifications réussies'); process.exit(bad?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
