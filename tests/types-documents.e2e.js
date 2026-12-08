/* Test navigateur : type du document choisi à chaque dépôt (liste, jamais deviné), types ajoutés par projet, groupe « À classer » pour les anciens documents, plans par niveau (tous visibles),
   échec d'enregistrement = dépôt arrêté avec message précis, messages honnêtes sur les formats, tailles de cibles et largeurs.
   Lancer : node tests/types-documents.e2e.js   (playwright + chromium) ; CAPT = dossier des captures */
const {chromium}=require('playwright'); const path=require('path'), fs=require('fs');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0; const CAPT=process.env.CAPT||'';
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const PDF=path.join(__dirname,'..','demo','pdf','c1-residence-les-tilleuls.pdf');
const PDF1=Buffer.from('JVBERi0xLjMKJeLjz9MKMSAwIG9iago8PAovUHJvZHVjZXIgKHB5cGRmKQo+PgplbmRvYmoKMiAwIG9iago8PAovVHlwZSAvUGFnZXMKL0NvdW50IDEKL0tpZHMgWyA0IDAgUiBdCj4+CmVuZG9iagozIDAgb2JqCjw8Ci9UeXBlIC9DYXRhbG9nCi9QYWdlcyAyIDAgUgo+PgplbmRvYmoKNCAwIG9iago8PAovVHlwZSAvUGFnZQovUmVzb3VyY2VzIDw8Cj4+Ci9NZWRpYUJveCBbIDAuMCAwLjAgMzAwIDIwMCBdCi9QYXJlbnQgMiAwIFIKPj4KZW5kb2JqCnhyZWYKMCA1CjAwMDAwMDAwMDAgNjU1MzUgZiAKMDAwMDAwMDAxNSAwMDAwMCBuIAowMDAwMDAwMDU0IDAwMDAwIG4gCjAwMDAwMDAxMTMgMDAwMDAgbiAKMDAwMDAwMDE2MiAwMDAwMCBuIAp0cmFpbGVyCjw8Ci9TaXplIDUKL1Jvb3QgMyAwIFIKL0luZm8gMSAwIFIKPj4Kc3RhcnR4cmVmCjI1NgolJUVPRgo=','base64'), PDFENC=Buffer.from('JVBERi0xLjMKJeLjz9MKMSAwIG9iago8PAovUHJvZHVjZXIgPDBkYjYxOTk5NDA+Cj4+CmVuZG9iagoyIDAgb2JqCjw8Ci9UeXBlIC9QYWdlcwovQ291bnQgMQovS2lkcyBbIDQgMCBSIF0KPj4KZW5kb2JqCjMgMCBvYmoKPDwKL1R5cGUgL0NhdGFsb2cKL1BhZ2VzIDIgMCBSCj4+CmVuZG9iago0IDAgb2JqCjw8Ci9UeXBlIC9QYWdlCi9SZXNvdXJjZXMgPDwKPj4KL01lZGlhQm94IFsgMC4wIDAuMCAzMDAgMjAwIF0KL1BhcmVudCAyIDAgUgo+PgplbmRvYmoKNSAwIG9iago8PAovViAyCi9SIDMKL0xlbmd0aCAxMjgKL1AgNDI5NDk2NzI5MgovRmlsdGVyIC9TdGFuZGFyZAovTyA8MGU1MjI5MjVhM2U0ZTg3NGMzY2ZhY2JlZjUxMWE3M2FjNGVjMmJkODY1ZGNkM2Q0NjI3NjE0OTE3YWJmZDdlND4KL1UgPDg3Yjg4ODIxYmFiNzk4NGM2MjY2ZmZkMzgwNzliMDIxMjhiZjRlNWU0ZTc1OGE0MTY0MDA0ZTU2ZmZmYTAxMDg+Cj4+CmVuZG9iagp4cmVmCjAgNgowMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAwMTUgMDAwMDAgbiAKMDAwMDAwMDA1OSAwMDAwMCBuIAowMDAwMDAwMTE4IDAwMDAwIG4gCjAwMDAwMDAxNjcgMDAwMDAgbiAKMDAwMDAwMDI2MSAwMDAwMCBuIAp0cmFpbGVyCjw8Ci9TaXplIDYKL1Jvb3QgMyAwIFIKL0luZm8gMSAwIFIKL0lEIFsgPDMzMzYzMDY0MzAzNzM0NjUzMjM3MzYzMDMzMzEzMTM2MzA2MzYzMzU2MTYxMzAzNzY0NjUzNzM0Mzc2MjYzNjU+IDwzMzM2MzA2NDMwMzczNDY1MzIzNzM2MzAzMzMxMzEzNjMwNjM2MzM1NjE2MTMwMzc2NDY1MzczNDM3NjI2MzY1PiBdCi9FbmNyeXB0IDUgMCBSCj4+CnN0YXJ0eHJlZgo0NzYKJSVFT0YK','base64');
const DXF_BLOCS='0\nSECTION\n2\nENTITIES\n0\nINSERT\n2\nBLOC\n10\n0\n20\n0\n0\nSPLINE\n8\n0\n0\nENDSEC\n0\nEOF\n';
const SEED=()=>{
 state.niveaux=['RDC','R+1','R+2']; state.plans=[]; state.zonesChantier=[]; state.tasks=[]; state.ged=[]; state.documents=(state.documents||[]).filter(d=>d.planning);
 if(!lotsApi.ensure().some(l=>l.nom==='Maçonnerie')) lotsApi.addLot('Maçonnerie','GO');
 persist();
};
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(w,h,theme){
  const p=await b.newPage({viewport:{width:w,height:h||900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{ if(m.type()==='error'&&!/net::|Failed to load resource|supabase|favicon|console\.error/i.test(m.text())&&!/^Error:|Supabase|Lecture|Error /.test(m.text())) errs.push('console:'+m.text()); });
  await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ localStorage.setItem('pj_mode','"etude"'); }catch(e){} });
  await p.goto(URL_); await p.waitForTimeout(1500); await p.evaluate(SEED);
  if(theme) await p.evaluate(t=>document.documentElement.setAttribute('data-theme',t),theme);
  await ouvrirDocs(p);
  return {p,errs};
 }
 const ouvrirDocs=async p=>{ await p.evaluate(()=>{ window.pjOpenOuvragesStructure('Gros œuvre / Structure','Alpha'); }); await p.waitForTimeout(500); await p.evaluate(()=>{ const d=document.getElementById('pjDb'); const m=d&&d.querySelector('[data-mode="etude"]'); if(m&&!document.body.classList.contains('pj-etude')) m.click(); }); await p.waitForTimeout(300); };
 const shot=async(p,nom)=>{ if(CAPT) await p.screenshot({path:path.join(CAPT,'TYPES-'+nom+'.png')}); };
 const depot=async(p,files)=>{ const [fc]=await Promise.all([p.waitForEvent('filechooser',{timeout:5000}),p.evaluate(()=>{ document.querySelector('#pjDb [data-dact="add"]').click(); })]); await fc.setFiles(files); await p.waitForSelector('#dpwRoot .dpw',{timeout:5000}); };
 const fichier=(name,type,buf)=>({name,mimeType:type,buffer:buf});
 const plat=p=>p.evaluate(()=>({sw:document.documentElement.scrollWidth,iw:window.innerWidth}));
 const fini=p=>p.waitForFunction(()=>!document.getElementById('dpwRoot'),null,{timeout:40000});

 /* 1. le type se choisit dans une liste ; rien n'est créé sans type ; plus de « nature » */
 let {p,errs}=await neuf(1100);
 await depot(p,[fichier('note-structure.pdf','application/pdf',PDF1)]);
 ok(await p.evaluate(()=>document.querySelector('#dpwType').value===''&&document.querySelector('#dpwType').tagName==='SELECT'),'type : liste de choix, rien de présélectionné (même avec « note » dans le nom)');
 ok(await p.evaluate(()=>!/nature/i.test(document.getElementById('dpwRoot').innerText)),'aucune « nature » dans la fenêtre de dépôt');
 await p.click('#dpwRoot [data-dp="ok"]');
 ok(await p.evaluate(()=>/Choisissez le type du document/.test(document.querySelector('#dpwMsg').innerText)&&!!document.getElementById('dpwRoot')&&state.ged.length===0),'sans type : message, fenêtre ouverte, rien créé');
 const liste=await p.evaluate(()=>[...document.querySelectorAll('#dpwType option')].map(o=>o.value).filter(Boolean));
 ok(liste.join('|')==='Plan|Note de calcul|Synoptique|Tableau|Document technique|Devis|Planning|Photo|Compte rendu|PV de réception|Autre','types initiaux dans l’ordre : '+liste.join('|'));
 ok(await p.evaluate(()=>/CCTP/.test(document.querySelector('#dpwType option[value="Document technique"]').textContent)),'Document technique présenté comme CCTP');
 await p.selectOption('#dpwType','Note de calcul'); ok(await p.evaluate(()=>!document.querySelector('#dpwNiv')),'type autre que Plan : pas de niveau demandé');
 await p.click('#dpwRoot [data-dp="ok"]'); await fini(p); await p.waitForTimeout(300);
 let g=await p.evaluate(()=>state.ged.map(x=>({t:x.type,c:x.typeChoisi,f:!!x.fichier,n:x.nom})));
 ok(g.length===1&&g[0].t==='Note de calcul'&&g[0].c===true&&g[0].f===true&&g[0].n==='note-structure','document rangé avec le type choisi : '+JSON.stringify(g));
 await ouvrirDocs(p);
 ok(await p.evaluate(()=>!!document.querySelector('#pjDb tr[data-did="'+state.ged[0].id+'"]')&&!document.querySelector('#pjDb .acG')),'document classé : dans le tableau, pas dans « À classer »');
 ok(await p.evaluate(()=>![...document.querySelectorAll('#pjDb thead th')].some(t=>/^Nature$/i.test(t.innerText.trim()))),'colonne « Nature » supprimée du classement');
 ok(errs.length===0,'0 erreur de page (1) : '+errs.join('|')); await p.close();

 /* 2. ajouter un type : nom unique, rangé dans le projet (pas dans le navigateur) */
 ({p,errs}=await neuf(1100));
 await depot(p,[fichier('x.pdf','application/pdf',PDF1)]);
 await p.click('#dpwRoot [data-dp="ajtype"]'); await p.waitForSelector('#dpAjRoot');
 ok(await p.evaluate(()=>!!document.querySelector('#dpAjRoot [data-aj="fermer"]')&&document.activeElement.id==='dpAjNom'),'fenêtre « Ajouter un type » avec bouton Fermer, champ actif');
 for(const dbl of ['plan','  PLAN ','Note de Calcul','CCTP','Pièce'.slice(0,1)]){ await p.fill('#dpAjNom',dbl); await p.click('#dpAjRoot [data-aj="ok"]'); ok(await p.evaluate(()=>!!document.getElementById('dpAjRoot')&&document.getElementById('dpAjMsg').innerText.length>3),'refusé (doublon ou trop court) : « '+dbl+' »'); }
 await p.fill('#dpAjNom','Plan'); await p.click('#dpAjRoot [data-aj="ok"]'); ok(await p.evaluate(()=>/existe déjà/.test(document.getElementById('dpAjMsg').innerText)),'message « Ce type existe déjà »');
 await p.fill('#dpAjNom','Fiche de teintes'); await p.click('#dpAjRoot [data-aj="ok"]'); await p.waitForFunction(()=>!document.getElementById('dpAjRoot'));
 ok(await p.evaluate(()=>document.querySelector('#dpwType').value==='Fiche de teintes'&&JSON.stringify(state.typesDocUtil)==='["Fiche de teintes"]'),'nouveau type ajouté, sélectionné et rangé dans le projet');
 ok(await p.evaluate(()=>{ let v=''; try{ for(let i=0;i<localStorage.length;i++){ v+=localStorage.getItem(localStorage.key(i)); } }catch(e){} return !/Fiche de teintes/.test(v); }),'le type n’est pas rangé dans le navigateur');
 ok(await p.evaluate(()=>{ const o=[...document.querySelectorAll('#dpwType option')].map(x=>x.value).filter(Boolean); return o[o.length-1]==='Autre'&&o.includes('Fiche de teintes'); }),'type ajouté dans la liste, « Autre » reste en dernier');
 await p.click('#dpwRoot [data-dp="ajtype"]'); await p.waitForSelector('#dpAjRoot'); await p.keyboard.press('Escape'); ok(await p.evaluate(()=>!document.getElementById('dpAjRoot')&&!!document.getElementById('dpwRoot')),'Échap ferme seulement la fenêtre d’ajout');
 await p.click('#dpwRoot [data-dp="ok"]'); await fini(p);
 ok(await p.evaluate(()=>state.ged.length===1&&state.ged[0].type==='Fiche de teintes'),'dépôt avec le type ajouté');
 await p.close();

 /* 3. plans : type Plan + niveau (liste du projet) + lot ; plusieurs plans du même niveau restent tous visibles */
 ({p,errs}=await neuf(1100));
 await depot(p,[fichier('plan-a.pdf','application/pdf',PDF1)]); await p.click('#dpwRoot [data-corps="GO"]'); await p.click('#dpwRoot [data-lot="Maçonnerie"]');
 await p.selectOption('#dpwType','Plan');
 ok(await p.evaluate(()=>[...document.querySelectorAll('#dpwNiv option')].map(o=>o.value).filter(Boolean).join()==='R+2,R+1,RDC'),'niveaux du projet proposés en liste');
 await p.click('#dpwRoot [data-dp="ok"]'); ok(await p.evaluate(()=>/Choisissez le niveau du plan/.test(document.querySelector('#dpwMsg').innerText)&&state.ged.length===0&&state.plans.length===0),'plan sans niveau : refusé, rien créé');
 await p.selectOption('#dpwNiv','RDC'); await p.fill('#dpwNom','Plan de coffrage RDC'); await p.click('#dpwRoot [data-dp="ok"]'); await fini(p); await p.waitForTimeout(600);
 await depot(p,[fichier('plan-b.pdf','application/pdf',PDF1)]); await p.click('#dpwRoot [data-corps="GO"]'); await p.click('#dpwRoot [data-lot="Maçonnerie"]'); await p.selectOption('#dpwType','Plan'); await p.selectOption('#dpwNiv','RDC'); await p.fill('#dpwNom','Plan de ferraillage RDC'); await p.click('#dpwRoot [data-dp="ok"]'); await fini(p); await p.waitForTimeout(600);
 await depot(p,[fichier('plan-c.pdf','application/pdf',PDF1)]); await p.click('#dpwRoot [data-corps="GO"]'); await p.click('#dpwRoot [data-lot="Maçonnerie"]'); await p.selectOption('#dpwType','Plan'); await p.selectOption('#dpwNiv','RDC'); await p.fill('#dpwNom','Plan de réservations RDC'); await p.click('#dpwRoot [data-dp="ok"]'); await fini(p); await p.waitForTimeout(600);
 g=await p.evaluate(()=>state.ged.map(x=>({n:x.nom,t:x.type,v:x.niveau,l:(x.lots||[]).join(),pl:!!x.planId,c:x.typeChoisi})));
 ok(g.length===3&&g.every(x=>x.t==='Plan'&&x.v==='RDC'&&x.l==='Maçonnerie'&&x.pl&&x.c),'trois plans du même niveau et du même lot rangés (type Plan, niveau, lot, plan graphique) : '+JSON.stringify(g));
 await ouvrirDocs(p);
 const vis=await p.evaluate(()=>state.ged.map(x=>!!document.querySelector('#pjDb tr[data-did="'+x.id+'"]')));
 ok(vis.length===3&&vis.every(Boolean),'les trois plans du même niveau sont tous visibles dans le tableau : '+vis);
 ok(await p.evaluate(()=>state.plans.length===3),'trois plans dans l’espace graphique');
 await shot(p,'trois-plans-1100'); ok(errs.length===0,'0 erreur de page (3) : '+errs.join('|')); await p.close();

 /* 3b. ancien regroupement : plusieurs plans « Plan d’étage » du même niveau et lot ne se fusionnent plus */
 ({p,errs}=await neuf(1100));
 await p.evaluate(()=>{ ['Plan structure nord','Plan structure sud'].forEach((nm,i)=>state.ged.push({id:'GL'+i,niveau:'RDC',corps:'Maçonnerie',type:'Plan d’étage',typeChoisi:true,nom:nm,phase:'',indice:'0',date:'2026-10-01',statut:'avis',lien:''})); persist(); }); await ouvrirDocs(p);
 ok(await p.evaluate(()=>!!document.querySelector('#pjDb tr[data-did="GL0"]')&&!!document.querySelector('#pjDb tr[data-did="GL1"]')),'deux plans d’étage du même niveau et lot : deux lignes (plus de fusion)');
 await p.close();

 /* 4. « À classer » : anciens documents sans type choisi ; proposition non appliquée sans validation */
 ({p,errs}=await neuf(1100));
 await p.evaluate(()=>{ state.ged.push({id:'GA',niveau:'RDC',corps:'Maçonnerie',type:'Plan de repérage',nom:'Plan RDC structure',phase:'',indice:'0',date:'2026-10-01',statut:'avis',lien:'',fichier:{name:'a.pdf',type:'application/pdf',size:10,data:'data:application/pdf;base64,AAAA'}});
  state.ged.push({id:'GB',niveau:'',corps:'',type:'',nom:'Note de calcul poutre P1',phase:'',indice:'0',date:'2026-10-01',statut:'avis',lien:''});
  state.ged.push({id:'GC',niveau:'',corps:'',type:'Note',nom:'Divers',phase:'',indice:'0',date:'2026-10-01',statut:'avis',lien:''});
  state.ged.push({id:'GD',niveau:'',corps:'',type:'Compte rendu',nom:'CR 12',phase:'',indice:'0',date:'2026-10-01',statut:'avis',lien:''}); persist(); }); await ouvrirDocs(p);
 ok(await p.evaluate(()=>!document.querySelector('#pjDb tr[data-did="GA"]')&&!document.querySelector('#pjDb tr[data-did="GB"]')&&!!document.querySelector('#pjDb tr[data-did="GD"]')),'anciens sans type choisi hors du tableau ; « Compte rendu » (type de la liste) classé');
 ok(await p.evaluate(()=>{ const g=document.querySelector('#pjDb .acG'); return !!g&&g.querySelector('[data-acn]').textContent==='3'&&g.querySelector('.acBody').hidden&&g.querySelector('[data-ac="grp"]').getAttribute('aria-expanded')==='false'; }),'groupe « À classer » (3) replié par défaut');
 ok(await p.evaluate(()=>[...document.querySelectorAll('#pjDb .acG [data-ac]')].filter(b=>b.offsetParent!==null).every(b=>b.getBoundingClientRect().height>=44-0.5)),'cibles du groupe replié ≥ 44 px');
 await p.click('#pjDb .acG [data-ac="grp"]'); ok(await p.evaluate(()=>!document.querySelector('#pjDb .acG .acBody').hidden&&document.querySelectorAll('#pjDb .acG .acRows:not([hidden])').length===0),'groupe déplié : sous-groupes repliés');
 await p.click('#pjDb .acG [data-ac="deplier"]'); ok(await p.evaluate(()=>document.querySelectorAll('#pjDb .acG .acR').length===3&&[...document.querySelectorAll('#pjDb .acG .acRows')].every(x=>!x.hidden)),'Tout déplier');
 ok(await p.evaluate(()=>/Plan/.test(document.querySelector('.acR[data-acr="GA"]').closest('.acS').innerText.split('\n')[0])&&/Note de calcul/.test(document.querySelector('.acR[data-acr="GB"]').closest('.acS').innerText.split('\n')[0])),'type proposé d’après le nom, par groupe');
 await p.click('#pjDb .acG [data-ac="replier"]'); ok(await p.evaluate(()=>[...document.querySelectorAll('#pjDb .acG .acRows')].every(x=>x.hidden)),'Tout replier');
 await p.click('#pjDb .acG [data-ac="deplier"]'); await shot(p,'a-classer-1100');
 await p.click('.acR[data-acr="GB"] [data-ac="choisir"]'); await p.waitForSelector('#acRoot');
 ok(await p.evaluate(()=>document.querySelector('#acType').value==='Note de calcul'&&state.ged.find(x=>x.id==='GB').type===''),'fenêtre « Choisir le type » : proposition préremplie mais pas appliquée');
 ok(await p.evaluate(()=>!!document.querySelector('#acRoot [data-cx="fermer"]')),'bouton Fermer');
 await p.click('#acRoot [data-cx="fermer"]'); ok(await p.evaluate(()=>!document.getElementById('acRoot')&&state.ged.find(x=>x.id==='GB').type===''&&!state.ged.find(x=>x.id==='GB').typeChoisi),'Fermer : rien n’est appliqué');
 await p.click('.acR[data-acr="GB"] [data-ac="choisir"]'); await p.click('#acRoot [data-cx="ok"]'); await p.waitForFunction(()=>!document.getElementById('acRoot')); await p.waitForTimeout(300);
 ok(await p.evaluate(()=>{ const g=state.ged.find(x=>x.id==='GB'); return g.type==='Note de calcul'&&g.typeChoisi===true&&g.nom==='Note de calcul poutre P1'; }),'validation : type appliqué, nom inchangé');
 ok(await p.evaluate(()=>!!document.querySelector('#pjDb tr[data-did="GB"]')&&document.querySelector('#pjDb .acG [data-acn]').textContent==='2'),'le document sort de « À classer » et entre dans le tableau');
 /* sélection de plusieurs documents, plan : niveau demandé */
 await p.evaluate(()=>{ document.querySelector('#pjDb .acG [data-ac="grp"]').click(); document.querySelector('#pjDb .acG [data-ac="grp"]').click(); });
 await p.evaluate(()=>{ const c=[...document.querySelectorAll('#pjDb .acG [data-ac="sel"]')]; c.forEach(x=>x.click()); });
 ok(await p.evaluate(()=>document.querySelector('[data-acsel]').textContent==='2'),'sélection de plusieurs lignes');
 await p.click('#pjDb .acG [data-ac="choisirsel"]'); await p.waitForSelector('#acRoot'); await p.selectOption('#acType','Plan');
 ok(await p.evaluate(()=>!!document.querySelector('#acNiv')),'type Plan : niveau demandé');
 await p.click('#acRoot [data-cx="ok"]'); ok(await p.evaluate(()=>/Choisissez le niveau/.test(document.getElementById('acMsg').innerText)&&!!document.getElementById('acRoot')),'plan sans niveau valide : refusé');
 await p.selectOption('#acNiv','R+1'); await p.click('#acRoot [data-cx="ok"]'); await p.waitForFunction(()=>!document.getElementById('acRoot')); await p.waitForTimeout(500);
 ok(await p.evaluate(()=>{ const a=state.ged.find(x=>x.id==='GA'), c=state.ged.find(x=>x.id==='GC'); return a.type==='Plan'&&a.niveau==='RDC'&&c.type==='Plan'&&c.niveau==='R+1'&&a.typeChoisi&&c.typeChoisi; }),'plans classés : niveau existant gardé, niveau choisi pour l’autre');
 ok(await p.evaluate(()=>!document.querySelector('#pjDb .acG')),'plus rien à classer : le groupe disparaît');
 ok(errs.length===0,'0 erreur de page (4) : '+errs.join('|')); await p.close();

 /* 5. échec d'enregistrement : le dépôt s'arrête avec un message précis, rien n'est créé à moitié */
 ({p,errs}=await neuf(1100));
 const cas=[['coupure',"window.pjStoreFile=async()=>{ throw new TypeError('Failed to fetch'); }",/connexion/,/Failed to fetch/],['gros',"window.pjStoreFile=async()=>{ const e=new Error('« gros.pdf » fait 30,0 Mo : c’est trop pour cet espace. La limite est de 25 Mo pour les autres documents.'); e.gros=true; throw e; }",/30,0 Mo/,/xxxxx/],['vide',"window.pjStoreFile=async()=>null",/n’a pas pu être enregistré/,/xxxxx/],['absent',"window.pjStoreFile=undefined",/stockage des documents n’est pas disponible/,/xxxxx/]];
 for(const [nom,code,att,pas] of cas){
  await p.evaluate(code); await depot(p,[fichier('note-'+nom+'.pdf','application/pdf',PDF1)]); await p.selectOption('#dpwType','Note de calcul'); await p.click('#dpwRoot [data-dp="ok"]'); await p.waitForTimeout(700);
  const r=await p.evaluate(()=>({m:(document.querySelector('#dpwMsg')||{innerText:''}).innerText,open:!!document.getElementById('dpwRoot'),g:state.ged.length,pl:state.plans.length,ai:(document.querySelector('#dpwMsg')||{}).getAttribute&&document.querySelector('#dpwMsg').getAttribute('role')}));
  ok(att.test(r.m)&&!pas.test(r.m)&&r.open&&r.g===0&&r.pl===0&&r.ai==='alert','échec « '+nom+' » : message précis, fenêtre ouverte, rien créé : '+JSON.stringify(r));
  ok(!/Document déposé/.test(await p.evaluate(()=>document.body.innerText)),'échec « '+nom+' » : jamais « Document déposé »');
  await p.click('#dpwRoot [data-dp="annuler"]'); await p.waitForFunction(()=>!document.getElementById('dpwRoot'));
 }
 /* échec pour un plan : ni plan, ni ligne */
 await p.evaluate("window.pjStoreFile=async()=>{ throw new TypeError('Failed to fetch'); }"); await depot(p,[fichier('plan-ko.pdf','application/pdf',PDF1)]); await p.selectOption('#dpwType','Plan'); await p.selectOption('#dpwNiv','RDC'); await p.click('#dpwRoot [data-dp="ok"]'); await p.waitForTimeout(900);
 ok(await p.evaluate(()=>state.plans.length===0&&state.ged.length===0&&!!document.getElementById('dpwRoot')&&/connexion/.test(document.querySelector('#dpwMsg').innerText)),'échec d’un plan : ni plan ni ligne créés, message précis');
 await shot(p,'echec-1100'); await p.click('#dpwRoot [data-dp="annuler"]');
 ok(errs.length===0,'0 erreur de page (5) : '+errs.join('|')); await p.close();

 /* 6. messages honnêtes : formats, PDF protégé, ligne sans fichier, connexion */
 ({p,errs}=await neuf(1100));
 await depot(p,[fichier('coupe.dwg','application/octet-stream',Buffer.from('AC1015'))]);
 ok(await p.evaluate(()=>/DWG est rangé et téléchargeable, mais il ne s’affiche pas/.test(document.getElementById('dpwNote').innerText)&&/PDF/.test(document.getElementById('dpwNote').innerText)),'DWG au dépôt : « rangé et téléchargeable, pas affichable » + proposer le PDF');
 await p.selectOption('#dpwType','Plan'); await p.selectOption('#dpwNiv','RDC');
 ok(await p.evaluate(()=>!/peut être lu et rangé/.test(document.getElementById('dpwRoot').innerText)),'plus de « peut être lu et rangé » pour le DWG');
 await p.click('#dpwRoot [data-dp="ok"]'); await fini(p); await p.waitForTimeout(300);
 ok(await p.evaluate(()=>state.ged.length===1&&state.ged[0].type==='Plan'&&!!state.ged[0].fichier&&!state.ged[0].planId),'DWG rangé (type Plan, niveau) sans plan graphique');
 const lire=async(nom,type,buf)=>{ await p.evaluate(async({nom,type,b})=>{ const bin=atob(b), u=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i); window.depotDocument.lire({file:new File([u],nom,{type})}); },{nom,type,b:buf.toString('base64')}); await p.waitForFunction(()=>{ const m=document.querySelector('#dpvMain .dpvMsg'); return m&&!/Ouverture/.test(m.innerText); },null,{timeout:15000}); const t=await p.evaluate(()=>document.querySelector('#dpvMain .dpvMsg').innerText); await p.click('#dpvRoot [data-vc="fermer"]'); return t; };
 let t=await lire('coupe.dwg','',Buffer.from('AC1015')); ok(/DWG est rangé et téléchargeable, mais il ne s’affiche pas/.test(t)&&/PDF/.test(t),'lecteur DWG : message honnête : '+t);
 t=await lire('photo.heic','',Buffer.from('x')); ok(/HEIC est rangé/.test(t),'lecteur HEIC : '+t);
 t=await lire('scan.tif','',Buffer.from('x')); ok(/TIF est rangé/.test(t),'lecteur TIF : '+t);
 t=await lire('vieux.dwf','',Buffer.from('x')); ok(/DWF est rangé/.test(t),'lecteur DWF : '+t);
 t=await lire('blocs.dxf','',Buffer.from(DXF_BLOCS)); ok(/blocs, des courbes ou des hachures/.test(t)&&/déposez aussi le PDF/.test(t),'DXF à blocs : message clair, pas de page vide : '+t);
 t=await lire('protege.pdf','application/pdf',PDFENC); ok(/protégé par un mot de passe/.test(t),'PDF protégé : message : '+t);
 await p.selectOption('#dpwType','Plan').catch(()=>{});
 /* PDF protégé au dépôt d'un plan */
 await depot(p,[fichier('protege.pdf','application/pdf',PDFENC)]); await p.selectOption('#dpwType','Plan'); await p.waitForFunction(()=>/mot de passe/.test(document.getElementById('dpwNote').innerText),null,{timeout:8000}); await p.selectOption('#dpwNiv','RDC'); await p.click('#dpwRoot [data-dp="ok"]'); await p.waitForTimeout(500);
 ok(await p.evaluate(()=>/protégé par un mot de passe/.test(document.querySelector('#dpwMsg').innerText)&&state.plans.length===0&&state.ged.length===1),'plan en PDF protégé : dépôt arrêté avec message, rien créé');
 await p.click('#dpwRoot [data-dp="annuler"]');
 /* plan en PDF de plusieurs pages */
 await depot(p,[fichier('plan-11p.pdf','application/pdf',fs.readFileSync(PDF))]); await p.selectOption('#dpwType','Plan'); await p.waitForFunction(()=>/11 pages/.test(document.getElementById('dpwNote').innerText),null,{timeout:15000});
 ok(await p.evaluate(()=>/Lire le PDF d’origine/.test(document.getElementById('dpwNote').innerText)),'plan multi-pages : nombre de pages et lien « Lire le PDF d’origine » annoncés dès le dépôt');
 await p.selectOption('#dpwNiv','R+1'); await p.click('#dpwRoot [data-dp="ok"]'); await fini(p); await p.waitForTimeout(700); await ouvrirDocs(p);
 ok(await p.evaluate(()=>{ const g=state.ged.find(x=>x.nom==='plan-11p'); return !!g&&g.pages===11&&!!g.original&&!!document.querySelector('#pjDb tr[data-did="'+g.id+'"] .dpPg [data-dlire]')&&/11 pages/.test(document.querySelector('#pjDb tr[data-did="'+g.id+'"] .dpPg').innerText); }),'plan multi-pages : « 11 pages · Lire le PDF d’origine » visible dans la ligne');
 await shot(p,'multi-pages-1100');
 /* ligne sans fichier, connexion coupée, fichier retiré */
 await p.evaluate(()=>{ state.ged.push({id:'GN',niveau:'',corps:'',type:'Autre',typeChoisi:true,nom:'Vide',phase:'',indice:'0',date:'2026-10-01',statut:'avis',lien:''}); state.ged.push({id:'GR',niveau:'',corps:'',type:'Autre',typeChoisi:true,nom:'Réseau',phase:'',indice:'0',date:'2026-10-01',statut:'avis',lien:'',fichier:{id:'zz',name:'r.pdf',type:'application/pdf',size:5}}); persist(); });
 const lireId=async(id)=>{ await p.evaluate(i=>window.depotDocument.lire(i),id); await p.waitForFunction(()=>document.querySelector('#dpvMain .dpvMsg'),null,{timeout:8000}); const t=await p.evaluate(()=>document.querySelector('#dpvMain .dpvMsg').innerText); await p.click('#dpvRoot [data-vc="fermer"]'); return t; };
 t=await lireId('GN'); ok(/Aucun fichier sur cette ligne/.test(t),'ligne sans fichier : « Aucun fichier sur cette ligne. » : '+t);
 await p.evaluate(()=>{ window.PILOTAGE_BLOBS={fetch:async()=>{ throw new TypeError('Failed to fetch'); }}; });
 t=await lireId('GR'); ok(/connexion/.test(t)&&!/Failed to fetch/.test(t),'connexion coupée : message en français : '+t);
 await p.evaluate(()=>{ window.PILOTAGE_BLOBS={fetch:async()=>({ok:false})}; });
 t=await lireId('GR'); ok(/n’est plus disponible/.test(t),'fichier retiré du stockage : message précis : '+t);
 ok(errs.length===0,'0 erreur de page (6) : '+errs.join('|')); await p.close();

 /* 7. largeurs, thèmes, cibles tactiles, aucun débordement */
 for(const th of ['blanc','sombre']){
  for(const [w,h] of [[360,740],[390,844],[600,800],[820,1100],[1024,768],[1180,820],[844,390]]){
   ({p,errs}=await neuf(w,h,th));
   await p.evaluate(()=>{ state.ged.push({id:'GA',niveau:'RDC',corps:'Maçonnerie',type:'Plan de repérage',nom:'Plan RDC structure',phase:'',indice:'0',date:'2026-10-01',statut:'avis',lien:''}); state.ged.push({id:'GB',niveau:'',corps:'',type:'',nom:'Note de calcul poutre P1',phase:'',indice:'0',date:'2026-10-01',statut:'avis',lien:''}); persist(); }); await ouvrirDocs(p);
   await p.evaluate(()=>{ document.querySelector('#pjDb .acG [data-ac="grp"]').click(); document.querySelector('#pjDb .acG [data-ac="deplier"]').click(); });
   const pl=await plat(p); ok(pl.sw<=pl.iw+1,'À classer '+w+'×'+h+' '+th+' : pas de défilement horizontal ('+pl.sw+'/'+pl.iw+')');
   ok(await p.evaluate(()=>[...document.querySelectorAll('#pjDb .acG button, #pjDb .acG .acC')].filter(b=>b.offsetParent!==null).every(b=>b.getBoundingClientRect().height>=43.5&&b.getBoundingClientRect().width>=43.5)),'À classer '+w+' '+th+' : cibles ≥ 44 px');
   if(th==='blanc'||w===360||w===844) await shot(p,'a-classer-'+w+'x'+h+'-'+th);
   await p.click('.acR[data-acr="GA"] [data-ac="choisir"]'); await p.waitForSelector('#acRoot'); await p.selectOption('#acType','Plan');
   const bx=await p.evaluate(()=>{ const c=document.querySelector('#acRoot .dpw').getBoundingClientRect(); return {l:c.left,r:c.right,t:c.top,b:c.bottom,iw:innerWidth,ih:innerHeight,small:[...document.querySelectorAll('#acRoot button,#acRoot select')].filter(x=>x.getBoundingClientRect().height<43.5).length,sw:document.documentElement.scrollWidth}; });
   ok(bx.l>=-0.5&&bx.r<=bx.iw+0.5&&bx.t>=-0.5&&bx.b<=bx.ih+0.5&&bx.small===0&&bx.sw<=bx.iw+1,'fenêtre « Choisir le type » '+w+'×'+h+' '+th+' : dans l’écran, cibles ≥ 44 px : '+JSON.stringify(bx));
   if(w===360||w===844||w===1180) await shot(p,'choisir-type-'+w+'x'+h+'-'+th);
   await p.click('#acRoot [data-cx="fermer"]');
   await depot(p,[fichier('plan.pdf','application/pdf',PDF1)]); await p.selectOption('#dpwType','Plan');
   const d2=await p.evaluate(()=>{ const c=document.querySelector('#dpwRoot .dpw').getBoundingClientRect(); return {l:c.left,r:c.right,t:c.top,b:c.bottom,iw:innerWidth,ih:innerHeight,sw:document.documentElement.scrollWidth,btn:[...document.querySelectorAll('#dpwRoot .dpBt,#dpwRoot .dpI')].filter(x=>x.getBoundingClientRect().height<43.5||x.getBoundingClientRect().width<43.5).length}; });
   ok(d2.l>=-0.5&&d2.r<=d2.iw+0.5&&d2.b<=d2.ih+0.5&&d2.sw<=d2.iw+1&&d2.btn===0,'fenêtre de dépôt '+w+'×'+h+' '+th+' : dans l’écran, boutons ≥ 44 px : '+JSON.stringify(d2));
   if(w===360||w===844||w===1180) await shot(p,'depot-'+w+'x'+h+'-'+th);
   const pos1=await p.evaluate(()=>{ const r=document.querySelector('#dpwRoot .dpw').getBoundingClientRect(); return [r.left,r.top,r.width,r.height].join(); });
   await p.selectOption('#dpwType','Note de calcul'); await p.waitForTimeout(100);
   const pos2=await p.evaluate(()=>{ const r=document.querySelector('#dpwRoot .dpw').getBoundingClientRect(); return [r.left,r.top,r.width,r.height].join(); });
   ok(pos1===pos2,'cadre de la fenêtre de dépôt stable au changement de type '+w+' '+th+' : '+pos1+' / '+pos2);
   await p.click('#dpwRoot [data-dp="ajtype"]'); await p.waitForSelector('#dpAjRoot'); if(w===360||w===844) await shot(p,'ajout-type-'+w+'x'+h+'-'+th); await p.click('#dpAjRoot [data-aj="fermer"]');
   ok(errs.length===0,'0 erreur de page ('+w+' '+th+') : '+errs.join('|')); await p.close();
  }
 }
 console.log(n+' vérifications, '+bad+' échec(s)'); await b.close(); process.exit(bad?1:0);
})();
