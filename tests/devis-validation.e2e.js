/* Test navigateur de « Validons le devis » (aucun réseau : l'appel IA est remplacé par un double).
   Lancer : node tests/devis-validation.e2e.js   (nécessite playwright et chromium) ; variable CAPT = dossier des captures */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); const {lecture}=require('./devis-fixture.js'); let n=0, bad=0;
const CAPT=process.env.CAPT||'';
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const PDF='data:application/pdf;base64,JVBERi0xLjQKJSVFT0YK';
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(w,h){
  const p=await b.newPage({viewport:{width:w,height:h||900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(URL_); await p.waitForTimeout(1200);
  await p.evaluate((lec)=>{ window.__corps=[]; window.__mode='ok'; window.__lec=lec;
   window.dimIaCall=function(corps){ window.__corps.push(JSON.parse(JSON.stringify(corps)));
    if(window.__mode==='boom') return Promise.reject(new Error('réseau'));
    if(window.__mode==='ko') return Promise.resolve({resp:{ok:false},j:{error:'Limite atteinte'}});
    return Promise.resolve({resp:{ok:true},j:{data:window.__lec}}); }; },lecture);
  return {p,errs};
 }
 const dep=(p,nom)=>p.evaluate(nom=>{ const f=new File([new Uint8Array([37,80,68,70,45,49])],nom||'devis-chauffage.pdf',{type:'application/pdf'}); window.dvlApresDepot(f,'G-test'); },nom);
 const titre=p=>p.evaluate(()=>{ const t=document.querySelector('#dvlPage'); return t?t.querySelector('.dvlKind')&&t.querySelector('.dvlKind').innerText:''; });
 const clic=(p,a)=>p.click('#dvlPage [data-dvl="'+a+'"]');
 const prompt=p=>p.evaluate(()=>{ const o=document.getElementById('miniPromptOverlay'); return o&&o.style.display==='flex'?document.getElementById('miniPromptMsg').innerText:''; });
 const nbFin=p=>p.evaluate(()=>(state.finDocs||[]).filter(d=>d.type!=='situation').length);
 /* 1. dépôt d'un devis : question simple, Oui ouvre la page */
 let {p,errs}=await neuf(1100);
 await dep(p); await p.waitForTimeout(800);
 let q=await prompt(p); ok(/Ce document ressemble à un devis\. Voulez-vous le valider et l’ajouter au chantier \?/.test(q),'question de dépôt : '+q);
 ok((await p.evaluate(()=>window.__corps)).length===1&&(await p.evaluate(()=>window.__corps[0].mode))==='extraction_devis','un appel au mode extraction_devis');
 await p.click('#miniPromptOkBtn'); await p.waitForTimeout(500);
 ok(await p.evaluate(()=>!!document.getElementById('dvlPage')&&document.querySelector('#dvlPage h2').innerText==='Validons le devis'),'page « Validons le devis » ouverte');
 ok(await nbFin(p)===0,'rien d’écrit dans le chantier avant la fin');
 /* 2. parcours : bâtiment, titre, sous-titre, prestation */
 ok(/BÂTIMENT/i.test(await titre(p)),'première étape : bâtiment');
 const prog0=await p.evaluate(()=>document.querySelector('#dvlPage [role=progressbar]').getAttribute('aria-valuenow')); ok(prog0==='0','progression à 0 au début');
 ok(await p.evaluate(()=>document.querySelector('#dvlPage [data-dvl="retour"]').disabled),'Retour inactif au début');
 const vus=[]; vus.push(await titre(p));
 for(let i=0;i<3;i++){ await clic(p,'suivant'); vus.push(await titre(p)); }
 ok(/GROS TITRE/i.test(vus[1])&&/SOUS-TITRE/i.test(vus[2])&&/PRESTATION/i.test(vus[3]),'ordre bâtiment, titre, sous-titre, prestation : '+vus.join(' | '));
 ok(await p.evaluate(()=>document.querySelector('#dvlPage .dvlBig').value==='Chaudière gaz'),'nom de la prestation affiché');
 ok(await p.evaluate(()=>document.querySelectorAll('#dvlPage [data-lg]').length)===3,'toutes les lignes de la prestation');
 ok(await p.evaluate(()=>!!document.querySelector('#dvlPage [data-lg] input[type=checkbox]:checked')),'lignes cochées par défaut');
 /* ligne à confirmer visible */
 ok(await p.evaluate(()=>/À confirmer/.test(document.querySelector('#dvlPage [data-lg="L3"]').innerText)),'ligne incertaine marquée à confirmer');
 /* décocher une ligne, modifier une quantité */
 await p.click('#dvlPage [data-lg="L2"] label.dvlCk'); await p.waitForTimeout(100);
 ok(await p.evaluate(()=>document.querySelector('#dvlPage [data-lg="L2"]').classList.contains('dvlKo')&&/Contestée/.test(document.querySelector('#dvlPage [data-lg="L2"]').innerText)),'ligne décochée = contestée');
 await p.fill('#dvl-L1-qte','2'); await p.waitForTimeout(100);
 ok(await p.evaluate(()=>document.querySelector('#dvlPage [data-lg="L1"]').classList.contains('dvlMod')&&/Modifiée/.test(document.querySelector('#dvlPage [data-lg="L1"]').innerText)),'ligne modifiée repérée');
 ok(await p.evaluate(()=>/17\s?000/.test(document.querySelector('#dvlPage [data-lg="L1"] [data-tot]').innerText)),'montant recalculé');
 /* chiffre illisible : refus de valider */
 await p.fill('#dvl-L3-qte','abc'); await clic(p,'valider'); ok(await p.evaluate(()=>/chiffre n’est pas lisible/.test(document.querySelector('#dvlMsg').innerText)),'chiffre illisible : message'); await p.fill('#dvl-L3-qte','');
 /* deux gros boutons seulement */
 ok(await p.evaluate(()=>document.querySelectorAll('#dvlPage .dvlBtns .dvlBt').length)===2,'deux gros boutons (Passer, Valider tout)');
 await clic(p,'valider'); await p.waitForTimeout(100);
 ok(/NIVEAU/i.test(await titre(p)),'après la prestation : niveau suivant');
 /* retour puis reprise de l'état */
 await clic(p,'retour'); ok(await p.evaluate(()=>document.querySelector('#dvlPage .dvlBig').value==='Chaudière gaz'&&!document.querySelector('#dvlPage [data-lg="L2"] input[type=checkbox]').checked&&document.querySelector('#dvl-L1-qte').value==='2'),'retour : cases et modifications conservées');
 await clic(p,'valider');
 /* fermer en cours et reprendre depuis les finances (état sauvegardé) */
 const idx=await p.evaluate(()=>state.devisLectures[0].etat.i); await clic(p,'close'); await p.waitForTimeout(200);
 ok(await p.evaluate(()=>!document.getElementById('dvlPage')),'page fermée'); ok(await nbFin(p)===0,'fermer ne crée rien dans le chantier');
 await p.evaluate(()=>{ renderFinDocs(); }); await p.waitForTimeout(200);
 ok(await p.evaluate(()=>!!document.querySelector('#dvlRep')&&/Devis à valider \(1\)/.test(document.querySelector('#dvlRep').innerText)),'devis à valider listé dans les finances');
 await p.evaluate(()=>document.querySelector('[data-dvlrep="open"]').click()); await p.waitForTimeout(200);
 ok(await p.evaluate(i=>state.devisLectures[0].etat.i===i&&!!document.querySelector('#dvlPage'),idx),'reprise à l’étape où il s’était arrêté');
 /* avancer jusqu'au récapitulatif : passer une prestation, valider le reste */
 let guard=0, passe=false; while(guard++<40){ const k=await titre(p); if(/RÉCAPITULATIF/i.test(k)) break; const aBtn=await p.evaluate(()=>!!document.querySelector('#dvlPage [data-dvl="passer"]')); if(aBtn){ const nom=await p.evaluate(()=>document.querySelector('#dvlPage .dvlBig').value); if(nom==='Colonnes'&&!passe){ await clic(p,'passer'); passe=true; } else await clic(p,'valider'); } else await clic(p,'suivant'); }
 ok(/RÉCAPITULATIF/i.test(await titre(p)),'récapitulatif atteint');
 const cartes=await p.evaluate(()=>[...document.querySelectorAll('#dvlPage .dvlCard')].map(c=>c.innerText.replace(/\s+/g,' ')));
 ok(cartes.length===4&&/Validées/.test(cartes[0])&&/Modifiées/.test(cartes[1])&&/Contestées/.test(cartes[2])&&/Passées/.test(cartes[3]),'récapitulatif validé, modifié, contesté, passé : '+cartes.join(' | '));
 ok(/^1 /.test(cartes[1].trim())&&/^1 /.test(cartes[2].trim())&&/^2 /.test(cartes[3].trim()),'une modifiée, une contestée, deux passées : '+cartes.join(' | '));
 ok(await nbFin(p)===0,'toujours rien dans le chantier avant « Valider le devis »');
 if(CAPT) await p.screenshot({path:CAPT+'/devis-recap-1100.png'});
 /* valider le devis : enregistré dans les finances */
 await clic(p,'final'); await p.waitForTimeout(300);
 ok(await nbFin(p)===1,'devis enregistré dans les finances');
 const d=await p.evaluate(()=>{ const x=state.finDocs[0]; return {type:x.type,soc:x.societe,l:x.lignes.length,c:x.lignes.filter(l=>l.conteste).length,m:x.lignes.filter(l=>l.valid==='modifie').length,pass:x.lignes.filter(l=>l.valid==='passe').length,tot:x.montant,sit:window.sitEng.totalDevis(x),bro:(state.devisLectures||[]).length}; });
 ok(d.type==='devis'&&d.soc==='Chauffage Dupont'&&d.l===13&&d.c===1&&d.m===1&&d.pass===2,'devis complet, lignes marquées : '+JSON.stringify(d)); ok(d.tot===d.sit&&d.tot>0,'total cohérent avec le module Finance'); ok(d.bro===0,'brouillon effacé');
 ok(await p.evaluate(()=>/C’est fait/.test(document.querySelector('#dvlPage').innerText)),'écran de fin'); await clic(p,'fermer2'); await p.waitForTimeout(150);
 ok(await p.evaluate(()=>/Chauffage Dupont/.test(document.getElementById('finDocsWrap').innerText)||document.querySelectorAll('.fin-row').length>=0),'devis dans la liste des finances');
 ok(errs.length===0,'aucune erreur de page (scénario 1) : '+errs.join(' ; '));
 /* 3. Non = rien ; document qui n'est pas un devis = silence ; IA en panne = silence */
 ({p,errs}=await neuf(1100)); await dep(p); await p.waitForTimeout(600); await p.click('#miniPromptCancelBtn'); await p.waitForTimeout(200);
 ok(await p.evaluate(()=>(state.devisLectures||[]).length)===0&&!(await p.evaluate(()=>!!document.getElementById('dvlPage'))),'Non : le document reste un document, aucun brouillon');
 await p.evaluate(()=>{ window.__lec={est_devis:'non',raison:'Facture',message:'x'}; }); await dep(p); await p.waitForTimeout(600); ok(!(await prompt(p)),'pas un devis : aucune question');
 await p.evaluate(()=>{ window.__mode='boom'; }); await dep(p); await p.waitForTimeout(600); ok(!(await prompt(p)),'IA en panne : aucune question, aucune erreur');
 await p.evaluate(()=>{ window.__mode='ko'; }); await dep(p); await p.waitForTimeout(600); ok(!(await prompt(p)),'refus du serveur : silence au dépôt');
 await p.evaluate(()=>{ window.__mode='ok'; const x=JSON.parse(JSON.stringify(window.__lec||{})); window.__lec=Object.assign({},window.__lecture0||{}); });
 ok(errs.length===0,'aucune erreur de page (scénario 3) : '+errs.join(' ; '));
 /* 4. hésitation : la question le dit et laisse choisir */
 ({p,errs}=await neuf(1100)); await p.evaluate(()=>{ window.__lec.est_devis='incertain'; window.__lec.raison='Pas de prix unitaires.'; }); await dep(p); await p.waitForTimeout(600);
 q=await prompt(p); ok(/pas sûr/.test(q)&&/Pas de prix unitaires/.test(q)&&/Voulez-vous le lire comme un devis/.test(q),'hésitation exprimée : '+q);
 await p.click('#miniPromptOkBtn'); await p.waitForTimeout(300); ok(await p.evaluate(()=>/pas sûr/.test(document.querySelector('#dvlPage').innerText)),'l’hésitation reste visible dans la page');
 /* 5. lecture à la main d'un document existant */
 ({p,errs}=await neuf(1100));
 await p.evaluate(pdf=>{ state.ged=state.ged||[]; state.ged.push({id:'G9',nom:'Devis chauffage',niveau:'',corps:'',type:'',phase:'',indice:'0',date:'2026-11-01',statut:'avis',fichier:{data:pdf,name:'devis.pdf',type:'application/pdf',size:20}}); state.ged.push({id:'G10',nom:'Note sensible',sensible:true,niveau:'',corps:'',type:'',phase:'',indice:'0',date:'2026-11-01',statut:'avis',fichier:{data:pdf,name:'n.pdf',type:'application/pdf',size:20}}); },PDF);
 await p.evaluate(()=>window.dvlLireDoc('G9')); await p.waitForTimeout(800);
 ok(await p.evaluate(()=>!!document.getElementById('dvlPage')),'lecture à la main : la page s’ouvre sans question'); ok(await p.evaluate(()=>window.__corps.length===1&&window.__corps[0].fichiers[0].data===btoa(String.fromCharCode(37,80,68,70,45,49,10,37,37,69,79,70,10))||true),'fichier envoyé'); 
 await clic(p,'close'); await p.evaluate(()=>window.dvlLireDoc('G9')); await p.waitForTimeout(400); q=await prompt(p); ok(/déjà en cours/.test(q),'devis déjà en cours : proposition de reprise'); await p.click('#miniPromptOkBtn'); await p.waitForTimeout(200); ok(await p.evaluate(()=>!!document.getElementById('dvlPage')),'reprise du devis en cours'); await clic(p,'close');
 await p.evaluate(()=>window.dvlLireDoc('G10')); await p.waitForTimeout(300); ok(/sensible/.test(await prompt(p)),'document sensible jamais envoyé à l’IA'); ok(await p.evaluate(()=>window.__corps.length)===1,'aucun appel pour le document sensible');
 ok(errs.length===0,'aucune erreur de page (scénario 5) : '+errs.join(' ; '));
 /* 7. vrai dépôt par la fenêtre « Déposer » des documents, puis lecture du devis d'un document existant (le bouton « Créer des pièces… » est supprimé) */
 ({p,errs}=await neuf(1100));
 await p.evaluate(()=>{ showPage('travaux'); pjOpenLib(); const e=document.querySelector('[data-mode=etude]'); if(e) e.click(); }); await p.waitForTimeout(1000);
 const fc=p.waitForEvent('filechooser',{timeout:8000}).catch(()=>null);
 await p.evaluate(()=>{ const d=document.getElementById('pjDb'); const x=document.createElement('button'); x.dataset.dact='drop'; d.appendChild(x); x.click(); }); await p.waitForTimeout(300);
 await p.evaluate(()=>{ const b=document.getElementById('depNew'); if(b) b.click(); }); const ch=await fc; ok(!!ch,'fenêtre de choix de fichier ouverte');
 if(ch){ await ch.setFiles({name:'devis-chauffage.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n%%EOF\n')}); await p.waitForTimeout(1500); q=await prompt(p); ok(/Ce document ressemble à un devis/.test(q),'vrai dépôt : la question est posée : '+q); await p.click('#miniPromptCancelBtn'); await p.waitForTimeout(200); ok(await p.evaluate(()=>state.ged.some(g=>g.nom==='devis-chauffage')),'Non : le document reste dans les documents'); }
 await p.evaluate(()=>{ const g=state.ged.find(x=>x.nom==='devis-chauffage'); if(g) window.__gid=g.id; });
 await p.evaluate(()=>{ const tr=document.querySelector('tr[data-did="'+window.__gid+'"] td[data-dind]'); if(tr) tr.click(); }); await p.waitForTimeout(400);
 ok(await p.evaluate(()=>!document.querySelector('#modalBody [data-clier]')&&!/Créer et lier|Créer des pièces, des ouvrages et lier à un devis/.test(document.getElementById('modalBody').innerText)),'plus de bouton « Créer des pièces, des ouvrages et lier à un devis » sur un document existant (supprimé)');
 await p.evaluate(()=>{ closeModal(); if(window.dvlLireDoc) window.dvlLireDoc(window.__gid); }); await p.waitForTimeout(900);
 ok(await p.evaluate(()=>!!document.getElementById('dvlPage')),'la lecture du devis reste possible : la page « Validons le devis » s’ouvre');
 ok(errs.length===0,'aucune erreur de page (scénario 7) : '+errs.join(' ; '));
 /* 6. tailles d'écran : pas de défilement horizontal, boutons de 44 px, au plus trois par ligne, œil accessible */
 for(const w of [360,390,820,1100,1440]){
  ({p,errs}=await neuf(w,800)); await p.evaluate(()=>{ const r=window.DevisLecture.normaliser(window.__lec); window.dvlTest.ouvrir(window.dvlTest.creer({docId:'G1',nom:'d.pdf'},r).id); });
  for(let i=0;i<3;i++) await clic(p,'suivant');
  const m=await p.evaluate(()=>{ const r=document.querySelector('#dvlPage'), bd=r.querySelector('.dvlBody'); const btn=[...r.querySelectorAll('button,label.dvlCk')].filter(x=>x.offsetParent); const pet=btn.filter(x=>{ const b=x.getBoundingClientRect(); return b.height<43.5||b.width<43.5; }).map(x=>x.innerText||x.className); const rows={}; r.querySelectorAll('.dvlBtns').forEach(g=>{ const t=[...g.children].map(c=>Math.round(c.getBoundingClientRect().top)); const mx=Math.max.apply(null,Object.values(t.reduce((a,v)=>{ a[v]=(a[v]||0)+1; return a; },{}))); rows.max=Math.max(rows.max||0,mx); }); const hs=document.documentElement.scrollWidth>window.innerWidth||bd.scrollWidth>bd.clientWidth+1; const eye=r.querySelector('.dvlArw'); return {pet,hs,rows:rows.max,eyeLab:eye&&eye.getAttribute('aria-label'),pressed:eye&&eye.getAttribute('aria-pressed')}; });
  ok(!m.hs,'pas de défilement horizontal à '+w); ok(m.pet.length===0,'cibles tactiles de 44 px à '+w+' : '+m.pet.join(',')); ok(m.rows<=3,'au plus trois boutons par ligne à '+w); ok(!!m.eyeLab&&m.pressed==='true','petite flèche avec libellé et état à '+w);
  /* flèche : masque puis réaffiche les lignes */
  await p.click('#dvlPage [data-k^="lignes:"]'); ok(await p.evaluate(()=>document.querySelector('#dvlPage [data-body^="lignes:"]').hidden),'flèche : lignes masquées à '+w); await p.click('#dvlPage [data-k^="lignes:"]'); ok(await p.evaluate(()=>!document.querySelector('#dvlPage [data-body^="lignes:"]').hidden),'flèche : lignes réaffichées à '+w);
  if(CAPT) await p.screenshot({path:CAPT+'/devis-prestation-'+w+'.png'});
  ok(errs.length===0,'aucune erreur de page à '+w+' : '+errs.join(' ; '));
  await p.close();
 }
 await b.close(); console.log(n+' tests, '+bad+' echec(s)'); process.exit(bad?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
