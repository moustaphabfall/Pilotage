/* Test navigateur : document technique (CCTP fictif) — dépôt, page Documents, extraction des chapitres, association à un ouvrage, persistance, stabilité.
   Lancer : node tests/doc-technique.e2e.js   (playwright + chromium) ; CAPT = dossier des captures */
const {chromium}=require('playwright'); const path=require('path'), fs=require('fs'), os=require('os');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0; const CAPT=process.env.CAPT||'';
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
/* PDF fictif minimal (aucune donnée réelle) : un sommaire puis des chapitres numérotés */
function pdf(pages){
 const objs=[]; const add=s=>{ objs.push(s); return objs.length; };
 add('<< /Type /Catalog /Pages 2 0 R >>'); add('PAGES'); const font=add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
 const kids=[]; pages.forEach(L=>{ let y=780, c='BT /F1 12 Tf '; L.forEach(l=>{ c+='1 0 0 1 56 '+y+' Tm ('+l.replace(/[()\\]/g,'')+') Tj '; y-=22; }); c+='ET'; const cs=add('<< /Length '+Buffer.byteLength(c,'latin1')+' >>\nstream\n'+c+'\nendstream'); kids.push(add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 '+font+' 0 R >> >> /Contents '+cs+' 0 R >>')); });
 objs[1]='<< /Type /Pages /Kids ['+kids.map(k=>k+' 0 R').join(' ')+'] /Count '+kids.length+' >>';
 let out='%PDF-1.4\n', off=[]; objs.forEach((o,i)=>{ off.push(Buffer.byteLength(out,'latin1')); out+=(i+1)+' 0 obj\n'+o+'\nendobj\n'; });
 const x=Buffer.byteLength(out,'latin1'); out+='xref\n0 '+(objs.length+1)+'\n0000000000 65535 f \n'+off.map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+(objs.length+1)+' /Root 1 0 R >>\nstartxref\n'+x+'\n%%EOF';
 return Buffer.from(out,'latin1'); }
const PDF=path.join(os.tmpdir(),'cctp-fictif-'+process.pid+'.pdf');
fs.writeFileSync(PDF,pdf([
 ['CCTP LOT GROS OEUVRE (document fictif)','Sommaire','1 Generalites ............ 2','2 Beton arme ............ 2','2.1 Fondations ............ 3'],
 ['1 Generalites','Le present document est un exemple fictif pour les tests.','2 Beton arme','Le beton est dose selon les plans.'],
 ['2.1 Fondations','Les semelles sont coulees sur beton de proprete.','3 Maconnerie','Les murs sont montes aux joints minces.']]));
const TXT=path.join(os.tmpdir(),'cctp-fictif-'+process.pid+'.txt'); fs.writeFileSync(TXT,'1 Peinture\nTexte.\n2 Revetements de sol\nTexte.\n');
const SEED=()=>{
 state.finDocs=(state.finDocs||[]).filter(d=>d.type!=='devis'); state.plans=[]; state.zonesChantier=[]; state.ged=[]; state.documents=(state.documents||[]).filter(d=>d.planning);
 state.metiers=[{id:'m1',nom:'Gros œuvre'}];
 state.tasks=[{id:'T1',quoi:'Mur périphérique',niveau:'RDC',metierId:'m1',etat:'afaire',pct:0,lotNom:'Maçonnerie'},{id:'T2',quoi:'Dalle haute',niveau:'RDC',metierId:'m1',etat:'encours',pct:40}];
 persist();
};
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(w,h){
  const ctx=await b.newContext({viewport:{width:w,height:h||900}}); const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{ if(m.type()==='error'&&!/net::|Failed to load resource|supabase|favicon/i.test(m.text())) errs.push(m.text()); });
  await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ if(!sessionStorage.getItem('dtInit')){ sessionStorage.setItem('dtInit','1'); localStorage.setItem('pj_mode','"etude"'); } }catch(e){} });
  await p.goto(URL_); await p.waitForTimeout(1500); await p.evaluate(SEED);
  await p.evaluate(()=>{ if(!lotsApi.ensure().some(l=>l.nom==='Maçonnerie')) lotsApi.addLot('Maçonnerie','GO'); });
  return {p,errs};
 }
 const plat=p=>p.evaluate(()=>({sw:document.documentElement.scrollWidth,iw:window.innerWidth}));
 const OUVRIR=p=>p.evaluate(()=>{ window.pjOpenOuvragesStructure('Gros œuvre / Structure','Alpha'); const m=document.querySelector('#pjDb [data-mode="etude"]'); if(m&&!document.body.classList.contains('pj-etude')) m.click(); });
 const shot=async(p,nom)=>{ if(CAPT) await p.screenshot({path:path.join(CAPT,'DT-'+nom+'.png')}); };
 async function deposer(p,fichier,sous){
  const [fc]=await Promise.all([p.waitForEvent('filechooser',{timeout:4000}),p.evaluate(()=>{ document.querySelector('#pjDb [data-dact="add"]').click(); })]);
  await fc.setFiles([fichier]); await p.waitForSelector('#dpwRoot .dpw',{timeout:4000});
  await p.click('#dpwRoot [data-corps="GO"]'); await p.click('#dpwRoot [data-lot="Maçonnerie"]');
  const types=await p.evaluate(()=>[...document.querySelectorAll('#dpwType option')].map(o=>o.value));
  ok(types.includes('Document technique'),'type « Document technique » proposé : '+types.slice(0,6));
  await p.selectOption('#dpwType','Document technique'); await p.waitForSelector('#dpwSous',{timeout:3000});
  if(sous) await p.fill('#dpwSous',sous);
  return types; }
 /* 1. dépôt d'un CCTP PDF fictif */
 let {p,errs}=await neuf(1100); await OUVRIR(p); await p.waitForTimeout(500);
 await deposer(p,PDF,'CCTP');
 ok(await p.evaluate(()=>document.getElementById('dpwSous').placeholder==='Ex. : CCTP'),'exemple CCTP affiché dans le sous-type');
 ok(await p.evaluate(()=>!document.querySelector('.dpwChap').open),'bloc des chapitres replié par défaut');
 await p.waitForFunction(()=>/Béton|Beton/.test(document.getElementById('dpwChapTxt').value),null,{timeout:15000});
 const ch=await p.evaluate(()=>document.getElementById('dpwChapTxt').value.split('\n'));
 ok(ch.some(l=>/^1 Generalites/.test(l))&&ch.some(l=>/^2 Beton arme/.test(l))&&ch.some(l=>/^2\.1 Fondations/.test(l))&&ch.some(l=>/^3 Maconnerie/.test(l)),'chapitres lus dans le PDF : '+ch.join(' | '));
 ok(ch.filter(l=>/Generalites/.test(l)).length===1,'sommaire et corps : pas de doublon');
 await p.click('.dpwChap summary'); await shot(p,'depot-1100'); ok(await p.evaluate(()=>document.querySelector('.dpwChap').open),'chapitres dépliables');
 await p.evaluate(()=>{ window.__ia=0; const o=window.dvlApresDepot; window.dvlApresDepot=function(){ window.__ia++; }; });
 await p.click('#dpwRoot [data-dp="ok"]'); await p.waitForFunction(()=>!document.getElementById('dpwRoot'),null,{timeout:30000}); await p.waitForTimeout(500);
 const g=await p.evaluate(()=>{ const x=state.ged.filter(q=>q.type==='Document technique')[0]; return x&&{id:x.id,sous:x.sousType,lots:x.lots,n:(x.cctp.chap||[]).length,src:x.cctp.src,ia:window.__ia}; });
 ok(g&&g.sous==='CCTP'&&g.lots.join()==='Maçonnerie'&&g.n>=4&&g.src==='pdf'&&g.ia===0,'document enregistré (sous-type, lot, chapitres, aucun envoi à l’IA) : '+JSON.stringify(g));
 await OUVRIR(p); await p.waitForTimeout(500);
 ok(await p.evaluate(id=>!!document.querySelector('#pjDb tr[data-did="'+id+'"]'),g.id),'le CCTP apparaît dans la page Documents');
 ok(await p.evaluate(id=>/cctp-fictif/.test(document.querySelector('#pjDb tr[data-did="'+id+'"]').innerText),g.id),'la ligne porte le nom du document');
 await shot(p,'documents-1100');
 /* 2. association à un ouvrage (fiche détaillée) */
 await p.evaluate(()=>{ window.__fichePermit=true; (window.ficheOuvrir||openTaskDetail)('T1'); }); await p.waitForTimeout(700);
 ok(await p.evaluate(()=>!!document.querySelector('#modalBody #pesCctp')),'bloc « Pièces écrites » présent dans la fiche détaillée');
 ok(await p.evaluate(()=>!document.querySelector('#pesCctp').open&&/Pièces écrites/.test(document.querySelector('#pesCctp summary').innerText)),'bloc replié par défaut');
 await p.evaluate(()=>{ document.querySelector('#pesCctp').open=true; });
 await p.click('#pesCctp [data-cct="ajout"]'); await p.click('#pesCctp [data-cct="doc"]');
 await p.click('#pesCctp [data-cct="tog"] >> nth=1'); await p.click('#pesCctp [data-cct="tog"] >> nth=2');
 await p.click('#pesCctp [data-cct="fin"]');
 const li=await p.evaluate(()=>({ids:taskById('T1').cctpIds.slice(),txt:document.querySelector('#pesCctp').innerText,nb:cctpApi.nb('T1')}));
 ok(li.ids.length===2&&li.nb===2&&/Maçonnerie/.test(li.txt)&&/Retirer/.test(li.txt)&&/CCTP|fictif|cctp/i.test(li.txt),'2 chapitres associés avec titre, lot et document : '+JSON.stringify(li));
 await shot(p,'fiche-detaillee-1100');
 await p.click('#pesCctp [data-cct="retirer"] >> nth=1'); ok(await p.evaluate(()=>taskById('T1').cctpIds.length===1),'retrait d’un chapitre');
 /* compteur de la fiche simplifiée */
 ok(await p.evaluate(()=>{ state.plans=[{id:'PX',nom:'Plan test',niveau:'RDC'}]; planSel='PX'; const h=pesFicheHtml(taskById('T1')); return /Pièces écrites/.test(h)&&/data-cctp-n>1</.test(h); }),'fiche simplifiée : compteur 1');
 ok(await p.evaluate(()=>cctpApi.nb('T2')===0&&!taskById('T2').cctpIds),'ouvrage sans pièce écrite : 0, donnée intacte');
 ok(errs.length===0,'aucune erreur de page (1) : '+errs.join(' | '));
 /* 3. persistance après rechargement */
 await p.waitForTimeout(600); await p.reload(); await p.waitForTimeout(1800);
 const pr=await p.evaluate(()=>({ids:(taskById('T1')||{}).cctpIds,doc:(state.ged||[]).filter(q=>q.type==='Document technique').length,n:window.cctpApi?cctpApi.nb('T1'):-1}));
 ok(pr.doc===1&&pr.ids&&pr.ids.length===1&&pr.n===1,'après rechargement : document et association conservés : '+JSON.stringify(pr));
 ok(errs.length===0,'aucune erreur de page (rechargement) : '+errs.join(' | '));
 await p.close();
 /* 4. texte lisible, et saisie manuelle quand le fichier ne se lit pas */
 ({p,errs}=await neuf(820)); await OUVRIR(p); await p.waitForTimeout(400);
 await deposer(p,TXT,'Notice');
 await p.waitForFunction(()=>/Peinture/.test(document.getElementById('dpwChapTxt').value),null,{timeout:8000}); ok(true,'texte lisible : chapitres extraits');
 await p.click('#dpwRoot [data-dp="annuler"]'); await p.waitForFunction(()=>!document.getElementById('dpwRoot'));
 const IMG=path.join(os.tmpdir(),'cctp-scan-'+process.pid+'.pdf'); fs.writeFileSync(IMG,Buffer.from('%PDF-1.4 pas un vrai pdf'));
 await deposer(p,IMG,'CCTP');
 await p.waitForFunction(()=>document.querySelector('.dpwChap summary.err'),null,{timeout:8000}); ok(true,'extraction impossible : flèche en rouge');
 await p.click('.dpwChap summary'); ok(await p.evaluate(()=>/à la main/.test(document.querySelector('.dpwChapAide').innerText)),'message : saisie manuelle');
 await p.fill('#dpwChapTxt','1 Terrassement\n2 Soutènement'); await p.click('#dpwRoot [data-dp="ok"]'); await p.waitForFunction(()=>!document.getElementById('dpwRoot'),null,{timeout:30000});
 const m=await p.evaluate(()=>{ const x=state.ged.filter(q=>q.type==='Document technique')[0]; return x&&{n:x.cctp.chap.length,src:x.cctp.src}; }); ok(m&&m.n===2&&m.src==='manuel','chapitres saisis à la main enregistrés : '+JSON.stringify(m));
 ok(errs.length===0,'aucune erreur de page (2) : '+errs.join(' | ')); await p.close();
 /* 5. stabilité aux largeurs */
 for(const w of [360,390,600,820,1024,1180]){
  ({p,errs}=await neuf(w,w<700?800:900)); await OUVRIR(p); await p.waitForTimeout(400);
  await deposer(p,PDF,'CCTP'); await p.waitForFunction(()=>/Beton/.test(document.getElementById('dpwChapTxt').value),null,{timeout:15000});
  const pos1=await p.evaluate(()=>{ const r=document.querySelector('#dpwRoot .dpw').getBoundingClientRect(); return [Math.round(r.left),Math.round(r.top),Math.round(r.width)]; });
  await p.click('.dpwChap summary'); await p.waitForTimeout(150);
  const pos2=await p.evaluate(()=>{ const r=document.querySelector('#dpwRoot .dpw').getBoundingClientRect(); return [Math.round(r.left),Math.round(r.top),Math.round(r.width)]; });
  ok(pos1.join()===pos2.join(),w+' px : la fenêtre ne bouge pas en dépliant les chapitres '+pos1+' / '+pos2);
  let pl=await plat(p); ok(pl.sw<=pl.iw,w+' px : pas de défilement horizontal (dépôt) '+JSON.stringify(pl));
  const pt=await p.evaluate(()=>[...document.querySelectorAll('#dpwRoot button, #dpwRoot summary, #dpwRoot input[type=text]')].filter(e=>e.offsetParent&&!/^(dpwNom)$/.test(e.id)).map(e=>{ const r=e.getBoundingClientRect(); return {id:e.dataset.dp||e.id||e.tagName,h:Math.round(r.height)}; }).filter(x=>x.h<44&&!/dpwIt/.test(x.id)));
  ok(pt.filter(x=>/^(ok|annuler|prev|dpwSous|SUMMARY)$/.test(x.id)).length===0,w+' px : cibles tactiles du dépôt >= 44 px : '+JSON.stringify(pt.slice(0,5)));
  if([360,820,1180].includes(w)) await shot(p,'depot-'+w);
  await p.click('#dpwRoot [data-dp="ok"]'); await p.waitForFunction(()=>!document.getElementById('dpwRoot'),null,{timeout:30000}); await p.waitForTimeout(300);
  await p.evaluate(()=>{ window.__fichePermit=true; (window.ficheOuvrir||openTaskDetail)('T1'); }); await p.waitForTimeout(600);
  const b1=await p.evaluate(()=>{ const r=document.querySelector('#modalBody').getBoundingClientRect(); return [Math.round(r.left),Math.round(r.width)]; });
  await p.evaluate(()=>{ const d=document.querySelector('#pesCctp'); d.scrollIntoView(); d.open=true; }); await p.click('#pesCctp [data-cct="ajout"]'); await p.click('#pesCctp [data-cct="doc"]'); await p.click('#pesCctp [data-cct="tog"] >> nth=0');
  const b2=await p.evaluate(()=>{ const r=document.querySelector('#modalBody').getBoundingClientRect(); return [Math.round(r.left),Math.round(r.width)]; });
  ok(b1.join()===b2.join(),w+' px : la fiche garde sa place et sa largeur '+b1+' / '+b2);
  pl=await plat(p); ok(pl.sw<=pl.iw,w+' px : pas de défilement horizontal (fiche) '+JSON.stringify(pl));
  const pt2=await p.evaluate(()=>[...document.querySelectorAll('#pesCctp button, #pesCctp summary')].filter(e=>e.offsetParent).map(e=>Math.round(e.getBoundingClientRect().height)).filter(h=>h<44));
  ok(pt2.length===0,w+' px : cibles tactiles de « Pièces écrites » >= 44 px : '+pt2);
  ok(await p.evaluate(()=>!document.querySelector('#pesCctp .eye, #pesCctp [class*="oeil"]')&&!/👁/.test(document.querySelector('#pesCctp').innerText)),w+' px : aucun œil');
  if([360,820,1180].includes(w)) await shot(p,'fiche-'+w);
  ok(errs.length===0,w+' px : aucune erreur de page : '+errs.join(' | ')); await p.close();
 }
 console.log(n+' vérifications, '+bad+' échec(s)'); await b.close(); try{ fs.unlinkSync(PDF); fs.unlinkSync(TXT); fs.unlinkSync(IMG); }catch(e){} process.exit(bad?1:0);
})();
