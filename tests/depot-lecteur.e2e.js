/* Test navigateur du lecteur de pièce jointe et de la conversion à la volée en plan : PDF (pages, zoom, recherche), image (zoom, rotation), DXF, IFC (lecteur de maquette), Office (message + téléchargement), stockage data / média, double-clic sur un document, bouton « Créer des pièces… » sur un PDF sans plan.
   Lancer : node tests/depot-lecteur.e2e.js   (playwright + chromium) ; PDFREEL = PDF vectoriel réel (facultatif) ; CAPT = dossier de captures */
const {chromium}=require('playwright'); const path=require('path'), fs=require('fs');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0; const CAPT=process.env.CAPT||'';
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const PDF=path.join(__dirname,'..','demo','pdf','c1-residence-les-tilleuls.pdf'), IFC=path.join(__dirname,'ifc','jeu','maison_ifc4_mm.ifc'), REEL=process.env.PDFREEL||'';
const PNGB=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFklEQVR4nGP8z8Dwn4EIwESMolGFQ0shAHnqAhHZ4mhdAAAAAElFTkSuQmCC','base64');
const DXF='0\nSECTION\n2\nENTITIES\n0\nLINE\n8\n0\n10\n0\n20\n0\n11\n100\n21\n0\n0\nLWPOLYLINE\n90\n4\n70\n1\n10\n0\n20\n0\n10\n100\n20\n0\n10\n100\n20\n50\n10\n0\n20\n50\n0\nCIRCLE\n10\n50\n20\n25\n40\n10\n0\nTEXT\n10\n5\n20\n5\n40\n4\n1\nSalle\n0\nENDSEC\n0\nEOF\n';
const b64=f=>fs.readFileSync(f).toString('base64');
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(w,h,theme){
  const p=await b.newPage({viewport:{width:w,height:h||900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{ if(m.type()==='error'&&!/net::|Failed to load resource|supabase|favicon/i.test(m.text())) errs.push('console:'+m.text()); });
  await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ localStorage.setItem('pj_mode','"etude"'); }catch(e){} });
  await p.goto(URL_); await p.waitForTimeout(1500);
  if(theme) await p.evaluate(t=>{ if(typeof setTheme==='function'&&t==='blanc') setTheme('sable'); else document.documentElement.setAttribute('data-theme',t); },theme);
  return {p,errs};
 }
 const shot=async(p,nom)=>{ if(CAPT) await p.screenshot({path:path.join(CAPT,'DEPOT-'+nom+'.png')}); };
 const ouvre=async(p,nom,mime,buf)=>{ await p.evaluate(({nom,mime,b})=>{ const bin=atob(b), u=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i); window.depotDocument.lire({file:new File([u],nom,{type:mime})}); },{nom,mime,b:buf.toString('base64')}); };
 let {p,errs}=await neuf(1100);
 /* PDF */
 await ouvre(p,'plan.pdf','application/pdf',fs.readFileSync(PDF)); await p.waitForFunction(()=>window.depotDocument.etatLecteur()&&window.depotDocument.etatLecteur().etat.pdfPret>=1,null,{timeout:20000});
 const inf=await p.evaluate(()=>{ const e=window.depotDocument.etatLecteur().etat.pdf; return {n:e.n,w:document.querySelector('#dpvCv').width,cmdLeft:document.querySelector('#dpvCmd').getBoundingClientRect().left,mainLeft:document.querySelector('#dpvMain').getBoundingClientRect().left,full:document.getElementById('dpvRoot').getBoundingClientRect().width}; });
 ok(inf.n>=1&&inf.w>100,'PDF rendu ('+inf.n+' page(s))'); ok(inf.cmdLeft===0&&inf.mainLeft>0&&inf.full===1100,'commandes à gauche, plein écran');
 const z0=await p.evaluate(()=>window.depotDocument.etatLecteur().etat.pdf.zoom); await p.click('[data-vc="zp"]'); await p.waitForTimeout(500); ok(await p.evaluate(z=>window.depotDocument.etatLecteur().etat.pdf.zoom>z*1.2,z0),'zoom avant');
 await p.click('[data-vc="rot"]'); await p.waitForTimeout(500); ok(await p.evaluate(()=>window.depotDocument.etatLecteur().etat.pdf.rot===90),'rotation');
 await p.click('[data-vc="fit"]'); await p.waitForTimeout(300);
 const mot=await p.evaluate(async()=>{ const e=window.depotDocument.etatLecteur().etat.pdf, pg=await e.doc.getPage(1), tc=await pg.getTextContent(); const it=tc.items.filter(x=>x.str&&x.str.trim().length>3)[0]; return it?it.str.trim().split(/\s+/)[0]:''; });
 if(mot){ await p.fill('[data-vq]',mot); await p.waitForFunction(()=>window.depotDocument.etatLecteur().etat.pdf.hits.length>0,null,{timeout:8000}).catch(()=>{}); ok(await p.evaluate(()=>window.depotDocument.etatLecteur().etat.pdf.hits.length>0),'recherche de texte : résultat pour « '+mot+' »'); await p.waitForTimeout(600); ok(await p.evaluate(()=>document.querySelectorAll('.dpvHit').length>0),'résultat surligné'); } else ok(true,'(PDF sans texte : recherche non testée)');
 await shot(p,'lecteur-pdf-1100');
 await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); ok(await p.evaluate(()=>!document.getElementById('dpvRoot')),'Échap ferme le lecteur');
 /* image */
 await ouvre(p,'image.png','image/png',PNGB); await p.waitForFunction(()=>window.depotDocument.etatLecteur()&&window.depotDocument.etatLecteur().etat.pz,null,{timeout:5000});
 await p.waitForTimeout(300); const s0=await p.evaluate(()=>window.depotDocument.etatLecteur().etat.pz.s); await p.click('[data-vc="zp"]'); ok(await p.evaluate(s=>window.depotDocument.etatLecteur().etat.pz.s>s,s0),'image : zoom'); await p.click('[data-vc="rot"]'); ok(await p.evaluate(()=>window.depotDocument.etatLecteur().etat.pz.rot===90),'image : rotation');
 await p.keyboard.press('Escape');
 /* DXF */
 await ouvre(p,'plan.dxf','',Buffer.from(DXF)); await p.waitForSelector('#dpvMain svg path',{timeout:5000}); ok(await p.evaluate(()=>window.depotDocument.etatLecteur().dxf.entites===4&&!!document.querySelector('#dpvMain svg circle')&&/Salle/.test(document.querySelector('#dpvMain svg').innerHTML)),'DXF : ligne, polyligne, cercle, texte affichés');
 await shot(p,'lecteur-dxf-1100'); await p.keyboard.press('Escape');
 /* Office : message + téléchargement */
 await ouvre(p,'devis.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',Buffer.from('x')); await p.waitForSelector('#dpvDl',{timeout:3000}); ok(await p.evaluate(()=>/ne peut pas être affiché/.test(document.querySelector('.dpvMsg').innerText)&&document.querySelector('#dpvDl').download==='devis.xlsx'),'Office : message clair et téléchargement'); await p.keyboard.press('Escape');
 /* IFC → lecteur de maquette existant */
 await p.evaluate(()=>{ window.__ifc=0; window.ifcOuvrir=function(f){ window.__ifc=f&&f.name; }; });
 await ouvre(p,'maison.ifc','',fs.readFileSync(IFC)); await p.waitForTimeout(400); ok(await p.evaluate(()=>window.__ifc==='maison.ifc'&&!document.getElementById('dpvRoot')),'IFC : ouvre le lecteur de maquette');
 /* stockage : data URL, media (PILOTAGE_BLOBS) ; double-clic sur la ligne */
 await p.evaluate(({pdf,png})=>{ state.ged=[]; state.plans=state.plans||[]; window.PILOTAGE_BLOBS=window.PILOTAGE_BLOBS||{}; window.PILOTAGE_BLOBS.fetch=async id=>({ok:true,blob:async()=>{ const bin=atob(png), u=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i); return new Blob([u],{type:'image/png'}); }});
  state.ged.push({id:'GP',niveau:'RDC',corps:'',type:'Note',nom:'Pièce PDF data',phase:'',indice:'0',date:'2026-10-01',statut:'avis',lien:'',fichier:{data:'data:application/pdf;base64,'+pdf,name:'a.pdf',type:'application/pdf',size:10}});
  state.ged.push({id:'GI',niveau:'RDC',corps:'',type:'Note',nom:'Image média',phase:'',indice:'0',date:'2026-10-01',statut:'avis',lien:'',fichier:{id:'blob1',name:'b.png',type:'image/png',size:10}});
  window.pjOpenOuvragesStructure('Gros œuvre / Structure','Alpha'); },{pdf:b64(PDF),png:PNGB.toString('base64')}); await p.waitForTimeout(600);
 await p.evaluate(()=>{ const td=document.querySelector('#pjDb tr[data-did="GP"] td:nth-child(2)'); td.dispatchEvent(new MouseEvent('dblclick',{bubbles:true})); });
 await p.waitForFunction(()=>window.depotDocument.etatLecteur()&&window.depotDocument.etatLecteur().type==='pdf',null,{timeout:8000}).catch(()=>{}); ok(await p.evaluate(()=>!!document.getElementById('dpvRoot')&&window.depotDocument.etatLecteur().type==='pdf'),'double-clic sur un document PDF (data) : le lecteur s’ouvre');
 await p.waitForFunction(()=>window.depotDocument.etatLecteur()&&window.depotDocument.etatLecteur().etat.pdfPret>=1,null,{timeout:15000}).catch(()=>{}); await p.keyboard.press('Escape');
 await p.evaluate(()=>{ window.depotDocument.lire('GI'); }); await p.waitForFunction(()=>window.depotDocument.etatLecteur()&&window.depotDocument.etatLecteur().type==='image',null,{timeout:5000}).catch(()=>{}); ok(await p.evaluate(()=>window.depotDocument.etatLecteur()&&window.depotDocument.etatLecteur().type==='image'),'lecture d’un fichier stocké par identifiant de média'); await p.keyboard.press('Escape');
 await p.evaluate(()=>{ window.depotDocument.lire('GINCONNU'); }); await p.waitForTimeout(300); ok(await p.evaluate(()=>/introuvable|pas de pièce jointe/i.test(document.querySelector('.dpvMsg')?.innerText||'')),'document sans fichier : message clair'); await p.keyboard.press('Escape');
 /* PDF sans plan : bouton actif, plan créé, lecture lancée */
 await p.evaluate(({pdf})=>{ window.__ap=[]; window.PlanDepot={lancer(){},traiter(id){ window.__ap.push(['pd',id]); }}; window.pdOpen=function(id){ window.__ap.push(['pd',id]); return true; }; window.plpAuto&&(window.plpAuto.lancer=function(id){ window.__ap.push(['auto',id]); });
  state.ged.push({id:'GR',niveau:'RDC',corps:'',type:'',nom:'Feuille A101 - Plan RDC',phase:'',indice:'0',date:'2026-10-01',statut:'avis',lien:'',fichier:{data:'data:application/pdf;base64,'+pdf,name:'A101.pdf',type:'application/pdf',size:10}});
  state.ged.push({id:'GN',niveau:'RDC',corps:'',type:'Compte rendu',nom:'CR en PDF',phase:'',indice:'0',date:'2026-10-01',statut:'avis',lien:'',fichier:{data:'data:application/pdf;base64,'+pdf,name:'cr.pdf',type:'application/pdf',size:10}});
  window.pjOpenOuvragesStructure('Gros œuvre / Structure','Alpha'); },{pdf:b64(PDF)}); await p.waitForTimeout(600);
 ok(await p.evaluate(()=>window.docTrait.raisonCreerLier(['GR'])===''),'PDF sans plan lié (type vide) : bouton actif');
 ok(await p.evaluate(()=>window.docTrait.raisonCreerLier(['GN'])!==''&&/Traiter|plan/.test(window.docTrait.raisonCreerLier(['GN']))),'PDF d’un autre type : explication au lieu d’un bouton muet');
 const nP0=await p.evaluate(()=>state.plans.length);
 await p.evaluate(()=>{ document.querySelector('#pjDb tr[data-did="GR"] [data-dtrait]').click(); }); await p.waitForFunction(n=>state.plans.length>n,nP0,{timeout:30000}); await p.waitForTimeout(1200);
 const cv=await p.evaluate(()=>({pid:state.ged.filter(x=>x.id==='GR')[0].planId,pl:state.plans.length,ap:window.__ap}));
 ok(!!cv.pid&&cv.pl===nP0+1,'plan créé à la volée et lié au document : '+JSON.stringify(cv)); ok(cv.ap.length===1&&cv.ap[0][1]===cv.pid,'lecture lancée sur ce plan : '+JSON.stringify(cv.ap));
 ok(await p.evaluate(()=>state.ged.filter(x=>x.planId===state.ged.filter(y=>y.id==='GR')[0].planId).length===1),'pas de ligne en double dans les documents');
 /* « Traiter comme un plan » proposé pour un PDF d'un autre type */
 await p.evaluate(()=>{ document.querySelector('#pjDb tr[data-did="GN"] [data-dtrait]').click(); }); await p.waitForTimeout(400);
 ok(await p.evaluate(()=>{ const o=document.getElementById('miniPromptOverlay'); return o&&o.style.display==='flex'&&/Traiter comme un plan/.test(o.innerText); }),'« Traiter comme un plan » proposé au premier plan');
 ok(errs.length===0,'aucune erreur de page (lecteur) : '+errs.join(' | ')); await p.close();
 /* PDF réel vectoriel (Revit) */
 if(REEL&&fs.existsSync(REEL)){ ({p,errs}=await neuf(1100)); await ouvre(p,'snowdon.pdf','application/pdf',fs.readFileSync(REEL)); await p.waitForFunction(()=>window.depotDocument.etatLecteur()&&window.depotDocument.etatLecteur().etat.pdfPret>=1,null,{timeout:60000}); ok(true,'PDF vectoriel réel lu'); await shot(p,'lecteur-pdf-reel'); ok(errs.length===0,'pas d’erreur sur le PDF réel : '+errs.join('|')); await p.close(); }
 /* captures de la fenêtre : 1920 / 820 / 390, clair et sombre ; pas de défilement horizontal */
 for(const [w,h] of [[1920,1000],[820,1100],[390,844]]) for(const th of ['blanc','sombre']){
  ({p,errs}=await neuf(w,h,th)); await p.evaluate(()=>{ state.finDocs=[{id:'FIN-A',type:'devis',numero:12,titre:'Cloisons',societe:'Plâtrerie Martin',date:'2026-10-12',montant:12500,lot:'Cloisons',lignes:[{id:'A1',libelle:'x',qte:'1',pu:'1',liens:[]}]}]; if(!lotsApi.ensure().some(l=>l.nom==='Cloisons')) lotsApi.addLot('Cloisons','CEA'); });
  await p.evaluate(({pdf})=>{ const f=(()=>{ const bin=atob(pdf), u=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i); return new File([u],'Plan RDC.pdf',{type:'application/pdf'}); })(); window.depotDocument.ouvrirFenetre([f],{preselection:{corps:'CEA',lots:['Cloisons'],devis:['FIN-A']}}); },{pdf:b64(PDF)}); await p.waitForSelector('#dpwRoot .dpw'); await p.waitForTimeout(300);
  const g=await p.evaluate(()=>{ const r=document.querySelector('.dpw').getBoundingClientRect(); const bts=[...document.querySelectorAll('.dpwBtns .dpBt')].map(x=>{ const q=x.getBoundingClientRect(); return {w:q.width,h:q.height,top:Math.round(q.top)}; }); const small=[...document.querySelectorAll('#dpwRoot button,#dpwRoot .dpwIt,#dpwRoot select,#dpwRoot input[type=text]')].filter(x=>x.offsetParent&&x.getBoundingClientRect().height<35).length; return {sx:document.documentElement.scrollWidth-window.innerWidth,cardW:r.width,bts,small,over:document.querySelector('.dpw').scrollWidth>document.querySelector('.dpw').clientWidth+1}; });
  ok(g.sx<=0&&!g.over,w+' '+th+' : pas de défilement horizontal'); ok(g.bts.length===3&&g.bts.every(x=>x.h>=43.5&&x.top===g.bts[0].top),w+' '+th+' : trois boutons alignés ≥ 44 px '+JSON.stringify(g.bts)); ok(g.small===0,w+' '+th+' : zones tactiles ≥ 36 px ('+g.small+' trop petites)');
  await shot(p,'fenetre-'+w+'-'+th);
  if(w===390){ await p.evaluate(()=>{ window.depotDocument.lire({file:new File([new Uint8Array([1])],'x.png',{type:'image/png'})}); }); }
  ok(errs.length===0,w+' '+th+' : aucune erreur '+errs.join('|')); await p.close(); }
 console.log(n+' vérifications, '+bad+' échec(s)'); await b.close(); process.exit(bad?1:0);
})();
