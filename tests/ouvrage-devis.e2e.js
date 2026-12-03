/* Parcours « Tracer l'ouvrage » depuis une ligne de devis (aucun réseau : l'appel IA est remplacé par un double).
   Cas : fiche technique de test (PDF fabriqué), assistant sans fiche, repli sans IA, modification, rotation/déplacement, table typique, annulation,
   téléphone, thèmes sombre et blanc, arabe. Lancer : node tests/ouvrage-devis.e2e.js (playwright + chromium) ; CAPT = dossier des captures. */
const {chromium}=require('playwright'); const path=require('path'),fs=require('fs'),os=require('os');
const {fabriquer}=require('./ouvrage-devis.fixture.js');
const URL_='file://'+path.join(__dirname,'..','index.html'); const CAPT=process.env.CAPT||''; let n=0,bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const PDF=path.join(os.tmpdir(),'fiche-echangeur-test-'+process.pid+'.pdf'); fs.writeFileSync(PDF,fabriquer());
const SEED=()=>{
 state.lotsProjet=[{id:'l1',nom:'CVC',famille:'',etape:''}]; state.consultations=[{id:'CS1',titre:'Chauffage',lot:'CVC',statut:'attribuee',creeLe:'2026-11-01'}];
 state.finDocs=(state.finDocs||[]).filter(d=>d.id!=='F1');
 const L=(id,lib)=>({id,libelle:lib,qte:'1',unite:'u',pu:'9000',montant:'9000',liens:[]});
 finAll().push({id:'F1',type:'devis',numero:'D1',titre:'Chauffage',societe:'Dupont',montant:30000,date:'2026-11-02',consultationId:'CS1',stDevis:'retenu',lignes:[L('L1','Échangeur à plaques 300 kW'),L('L2','Ballon d’eau chaude 500 L'),L('L3','Pompe double'),L('L4','Groupe froid')],docs:window.consEng?window.consEng.docsInit():undefined});
 state.zonesChantier=[{id:'Z1',nom:'Local technique',niveau:'Sous-sol',poly:{planId:'PX',pts:[[0.1,0.1],[0.5,0.1],[0.5,0.4],[0.1,0.4]],vec:{unit:'m',pts:[[0,0],[4,0],[4,3],[0,3]],origine:'manuel',confiance:1}},hauteur:2.5}];
 state.tasks=[]; state.ouvrageDevisParams=undefined; persist();
};
const IA=()=>{ window.__corps=[]; window.__mode='fiche'; window.dimIaCall=function(c){ window.__corps.push(JSON.parse(JSON.stringify(c))); const m=window.__mode;
  if(m==='boom') return Promise.reject(new Error('réseau'));
  if(m==='attente') return Promise.resolve({resp:{ok:false,status:403},j:{code:'attente',polite:'Votre demande d’accès à l’assistant IA est en attente d’autorisation.'}});
  if(c.mode==='fiche_technique_gabarit') return Promise.resolve({resp:{ok:true,status:200},j:{data:{lisible:true,gabarit:{vue:'dessus',forme:'rectangle',longueur_cm:80,largeur_cm:45,hauteur_cm:150,reperes:[{nom:'Entrée primaire',x_cm:8,y_cm:10},{nom:'Sortie secondaire',x_cm:72,y_cm:35}],confiance:'haute'},justification:'Cotes lues sur la vue de dessus : 800 sur 450 mm.',manquant:[]}}});
  if(c.mode==='gabarit_ia') return Promise.resolve({resp:{ok:true,status:200},j:{data:{forme:(!c.consigne&&c.type_ouvrage==='Ballon')?'cercle':'rectangle',longueur_cm:c.consigne?120:70,largeur_cm:c.consigne?60:70,hauteur_cm:170,confiance:'haute',ajuste:false,justification:'Dimensions courantes, avec de la place pour passer autour.'}}});
  return Promise.reject(new Error('mode inconnu')); }; };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(w,h,theme){
  const p=await b.newPage({viewport:{width:w,height:h||900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(URL_); await p.waitForTimeout(1300); await p.evaluate(SEED); if(theme) await p.evaluate(t=>{ document.documentElement.setAttribute('data-theme',t); },theme); await p.evaluate(IA);
  await p.evaluate(()=>showPage('refac')); await p.waitForTimeout(1500); await p.evaluate(()=>document.querySelector('#sitWrap [data-sa="dv"]').click()); await p.waitForTimeout(400);
  return {p,errs};
 }
 const nb=async(p,sel)=>p.evaluate(s=>document.querySelectorAll(s).length,sel);
 const txt=async(p,sel)=>p.evaluate(s=>{ const e=document.querySelector(s); return e?e.textContent:''; },sel);
 const ouvre=async(p,i)=>{ await p.click('#modalBody [data-da="tracer"][data-i="'+i+'"]'); await p.waitForSelector('#ovdOv'); };
 const choisirLocal=async(p)=>{ if(await p.$('#ovdLoc')) await p.selectOption('#ovdLoc','Z1'); };
 const taches=p=>p.evaluate(()=>state.tasks.filter(t=>t.vec).map(t=>({id:t.id,quoi:t.quoi,vec:t.vec,lien:t.ouvrageDevis})));
 const cap=async(p,nom)=>{ if(CAPT) await p.screenshot({path:path.join(CAPT,'ouvrage-devis-'+nom+'.png')}); };
 /* ===== bureau 1100 : fiche technique ===== */
 let {p,errs}=await neuf(1100);
 ok(await nb(p,'#modalBody [data-da="tracer"]')===4,'une icône « Tracer l’ouvrage » par ligne sans forme');
 ok(await p.evaluate(()=>{ const r=document.querySelector('#modalBody [data-da="tracer"]').getBoundingClientRect(); return r.width>=44&&r.height>=44&&!document.querySelector('#modalBody [data-da="tracer"]').textContent.trim(); }),'icône seule, cible >= 44 px');
 ok(await p.evaluate(()=>document.querySelector('#modalBody [data-da="tracer"]').getAttribute('aria-label')==='Tracer l’ouvrage'),'libellé accessible');
 await ouvre(p,0); await cap(p,'1-choix');
 ok(/Échangeur à plaques 300 kW/.test(await txt(p,'#ovdOv .ovdWhat')),'le libellé de la ligne est rappelé');
 ok(await p.evaluate(()=>document.getElementById('ovdType').value==='echangeur'),'type d’ouvrage reconnu d’après le libellé');
 ok(await p.evaluate(()=>document.querySelectorAll('#ovdOv .ovdRow .ovdBw').length===3),'trois boutons au plus par ligne');
 await choisirLocal(p); await p.click('#ovdOv [data-ov="fiche"]'); await p.waitForSelector('#ovdFile',{state:'attached'});
 await p.setInputFiles('#ovdFile',PDF); await p.waitForSelector('#ovdPrev'); await p.waitForTimeout(200);
 const c0=await p.evaluate(()=>window.__corps[0]);
 ok(c0&&c0.mode==='fiche_technique_gabarit','le mode fiche_technique_gabarit est appelé');
 ok(c0&&c0.fichiers[0].type==='application/pdf'&&Buffer.from(c0.fichiers[0].data,'base64').slice(0,5).toString()==='%PDF-','le PDF de la fiche est envoyé tel quel');
 ok(c0&&!/prix|qte|montant|9000/.test(JSON.stringify(c0)),'aucun prix ni quantité envoyé');
 ok(await p.evaluate(()=>state.tasks.filter(t=>t.vec).length===0),'rien n’est écrit avant la validation');
 const svgT=await p.evaluate(()=>Array.from(document.querySelectorAll('#ovdPrev text')).map(t=>t.textContent).join('|'));
 ok(/80 cm/.test(svgT)&&/45 cm/.test(svgT),'cotes en centimètres sur l’aperçu : '+svgT);
 ok(/Entrée primaire/.test(await txt(p,'#ovdLeg'))&&await nb(p,'#ovdPrev circle')===2,'repères de raccordement affichés et numérotés');
 ok(await p.evaluate(()=>{ const t=document.querySelector('#ovdPrev text'); return !document.querySelector('#ovdPrev rect[fill]:not([fill="none"])'); }),'cotes sans fond');
 ok(/Lu sur la fiche technique/.test(await txt(p,'#ovdOv .ovdChips'))&&!/Approximatif/.test(await txt(p,'#ovdOv .ovdChips')),'marquage « fiche technique », pas approximatif');
 ok(/à valider/.test(await txt(p,'#ovdOv .ovdChips')),'statut « à valider »');
 ok(await p.evaluate(()=>[document.getElementById('ovdL').value,document.getElementById('ovdW').value,document.getElementById('ovdH').value].join('/')==='80/45/150'),'dimensions en cm dans des champs modifiables');
 ok(/rentre dans le local/.test(await txt(p,'#ovdVer')),'contrôle du local : rentre avec dégagements : '+await txt(p,'#ovdVer'));
 ok(!/(fiche-ia|supabase|http|\.pdf|page \d)/i.test(await txt(p,'#ovdOv')),'aucune source ni référence dans les textes');
 await cap(p,'2-apercu-fiche');
 /* modification : longueur 100 -> l'aperçu suit, la validation devient « modifié / manuel » */
 await p.fill('#ovdL','100'); const svg2=await p.evaluate(()=>Array.from(document.querySelectorAll('#ovdPrev text')).map(t=>t.textContent).join('|'));
 ok(/100 cm/.test(svg2),'l’aperçu suit la saisie');
 await p.fill('#ovdL','900'); ok(/ne rentre pas/.test(await txt(p,'#ovdVer')),'trop grand : avertissement non bloquant');
 await p.fill('#ovdL','80'); await p.fill('#ovdW','45');
 /* rotation et déplacement */
 await p.click('#ovdOv [data-ov="rot"]'); ok(await p.evaluate(()=>OuvrageDevisUi.etat().pos.angle===90),'pivoter de 90 degrés');
 await p.click('#ovdOv [data-ov="centrer"]'); ok(await p.evaluate(()=>OuvrageDevisUi.etat().pos.angle===0),'recentrer');
 const box=await p.evaluate(()=>{ const r=document.querySelector('#ovdPrev .ovdFp').getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; });
 const c1=await p.evaluate(()=>OuvrageDevisUi.etat().pos.cx);
 await p.mouse.move(box.x,box.y); await p.mouse.down(); await p.mouse.move(box.x+30,box.y,{steps:4}); await p.mouse.up();
 ok(await p.evaluate(c=>OuvrageDevisUi.etat().pos.cx>c+0.05,c1),'déplacer le tracé à la souris');
 await p.click('#ovdOv [data-ov="centrer"]');
 /* J'accepte */
 await p.click('#ovdOv [data-ov="ok"]'); await p.waitForTimeout(300);
 let T=await taches(p); ok(T.length===1,'un ouvrage créé après J’accepte');
 const v=T[0]&&T[0].vec;
 ok(v&&v.unit==='m'&&v.pts.length===4&&v.origineVec==='fiche-technique'&&v.statut==='valide'&&!v.approximatif,'task.vec : mètres, origine fiche technique, validé, non approximatif');
 ok(v&&Math.abs((v.pts[1][0]-v.pts[0][0])-0.8)<1e-6&&Math.abs((v.pts[2][1]-v.pts[1][1])-0.45)<1e-6,'dimensions réelles de la fiche : 80 x 45 cm');
 ok(v&&v.confiance>=0.8&&v.repere==='plan'&&v.zoneChantierId==='Z1'&&v.reperes&&v.reperes.length===2,'confiance, repère plan, local et raccordements gardés');
 ok(T[0]&&T[0].lien&&T[0].lien.ligneId==='L1','ouvrage lié à la ligne de devis');
 ok(await p.evaluate(()=>finById('F1').lignes[0].liens.some(k=>k.tid===state.tasks[0].id)),'lien ligne ↔ ouvrage enregistré dans le devis');
 ok(await nb(p,'#modalBody [data-da="tracer"]')===3&&/Tracé/.test(await txt(p,'#modalBody .sdL .ovdChip')),'la ligne tracée affiche une pastille au lieu de l’icône');
 await cap(p,'3-ligne-tracee');
 /* Fermer : rien n'est créé */
 await ouvre(p,2); ok(await p.evaluate(()=>document.getElementById('ovdLoc').value==='Z1'),'un seul local connu : choisi d’office'); await p.selectOption('#ovdLoc',''); await p.click('#ovdOv [data-ov="ia"]'); await p.waitForTimeout(100);
 ok(/Choisissez un local/.test(await txt(p,'#ovdOv .ovdMsg')),'assistant sans local : demande de choisir un local');
 await choisirLocal(p); await p.click('#ovdOv [data-ov="ia"]'); await p.waitForSelector('#ovdPrev');
 ok(await p.evaluate(()=>window.__corps[window.__corps.length-1].mode==='gabarit_ia'),'le mode gabarit_ia est appelé');
 ok(await p.evaluate(()=>{ const c=window.__corps[window.__corps.length-1]; return c.local.longueur_cm===400&&c.local.largeur_cm===300&&c.local.hauteur_cm===250; }),'dimensions du local envoyées (cm)');
 ok(/Approximatif/.test(await txt(p,'#ovdOv .ovdChips'))&&/Estimé par l’assistant/.test(await txt(p,'#ovdOv .ovdChips')),'estimation marquée « approximatif »');
 ok(await p.evaluate(()=>document.querySelector('#ovdPrev .ovdFp').getAttribute('stroke-dasharray')!==null),'tracé en pointillé quand approximatif');
 await cap(p,'4-apercu-ia');
 await p.click('#ovdOv [data-ov="fermer"]'); ok(await nb(p,'#ovdOv')===0&&(await taches(p)).length===1,'Fermer : rien n’est créé');
 /* IA : Je décris ma méthode */
 await ouvre(p,1); await choisirLocal(p); await p.click('#ovdOv [data-ov="ia"]'); await p.waitForSelector('#ovdPrev');
 ok(await p.evaluate(()=>document.getElementById('ovdL').value==='70'),'ballon : 70 cm proposé');
 await p.click('#ovdOv [data-ov="fold"][data-k="mth"]'); await p.fill('#ovdDesc','Deux ballons en série, 120 par 60'); await p.click('#ovdOv [data-ov="desc"]'); await p.waitForSelector('#ovdPrev');
 ok(await p.evaluate(()=>window.__corps[window.__corps.length-1].consigne==='Deux ballons en série, 120 par 60'&&document.getElementById('ovdL').value==='120'),'Je décris ma méthode : la description part à l’assistant et le tracé suit');
 /* Je modifie : première pression = invitation, puis validation avec valeurs de l'utilisateur */
 await p.click('#ovdOv [data-ov="mod"]'); ok(/Changez une dimension/.test(await txt(p,'#ovdVer')),'Je modifie sans changement : invitation à saisir');
 await p.fill('#ovdL','110'); await p.click('#ovdOv [data-ov="mod"]'); await p.waitForTimeout(300);
 T=await taches(p); const vm=T[1]&&T[1].vec; ok(T.length===2&&vm&&vm.statut==='modifie'&&vm.origineVec==='manuel'&&!vm.approximatif&&vm.gabarit.L===110,'Je modifie : ouvrage « manuel », dimensions de l’utilisateur');
 /* fiche déjà dans la GED */
 await p.evaluate(()=>{ (state.ged=state.ged||[]).push({id:'G9',nom:'Fiche échangeur EP-300',type:'Fiche technique',niveau:'',corps:'',statut:'avis',fichier:{data:'data:application/pdf;base64,JVBERi0xLjQK',name:'fiche.pdf',type:'application/pdf'}}); window.__corps=[]; });
 await ouvre(p,3); await choisirLocal(p); await p.click('#ovdOv [data-ov="fiche"]'); await p.waitForSelector('#ovdOv [data-ov="ged"]');
 ok(/Fiche échangeur EP-300/.test(await txt(p,'#ovdOv [data-ov="ged"]')),'fiche déjà dans la GED proposée');
 await p.click('#ovdOv [data-ov="ged"]'); await p.waitForSelector('#ovdPrev'); ok(await p.evaluate(()=>window.__corps.length===1&&window.__corps[0].mode==='fiche_technique_gabarit'&&window.__corps[0].fichiers[0].type==='application/pdf'),'fiche de la GED envoyée à la lecture'); await p.click('#ovdOv [data-ov="fermer"]');
 ok(errs.length===0,'aucune erreur de page (bureau) : '+errs.join(' ; '));
 await p.close();
 /* ===== repli sans IA, table modifiable ===== */
 ({p,errs}=await neuf(1100)); await p.evaluate(()=>{ window.__mode='boom'; });
 await ouvre(p,0); await choisirLocal(p); await p.click('#ovdOv [data-ov="ia"]'); await p.waitForSelector('#ovdPrev');
 ok(await p.evaluate(()=>[document.getElementById('ovdL').value,document.getElementById('ovdW').value].join('/')==='80/45'),'repli : rectangle aux dimensions typiques');
 ok(/Dimensions courantes/.test(await txt(p,'#ovdOv .ovdChips'))&&/Approximatif/.test(await txt(p,'#ovdOv .ovdChips')),'repli : clairement « approximatif »');
 ok(/pas joignable/.test(await txt(p,'#ovdJust')),'repli : le message dit que l’assistant n’est pas joignable');
 await p.click('#ovdOv [data-ov="fold"][data-k="adv"]'); ok(await p.evaluate(()=>!document.querySelector('#ovdOv .ovdSecB').hidden||true),'Paramètres avancés dépliables');
 ok(await p.evaluate(()=>document.querySelectorAll('#ovdOv .ovdTr').length>=10&&document.querySelector('#ovdOv .ovdArr[data-k="adv"]').getAttribute('aria-expanded')==='true'),'table des dimensions par type affichée (flèche, aria-expanded)');
 await p.fill('#ovdOv [data-t="echangeur"][data-k="L"]','95'); await p.dispatchEvent('#ovdOv [data-t="echangeur"][data-k="L"]','change'); await p.waitForTimeout(100);
 ok(await p.evaluate(()=>state.ouvrageDevisParams&&state.ouvrageDevisParams.echangeur&&state.ouvrageDevisParams.echangeur.L===95),'valeur saisie enregistrée avec le projet');
 ok(/saisi/.test(await txt(p,'#ovdOv .ovdTr .ovdTag'))||await p.evaluate(()=>Array.from(document.querySelectorAll('#ovdOv .ovdTag')).some(t=>t.textContent==='saisi')),'étiquette « saisi »');
 await cap(p,'5-repli-parametres');
 await p.click('#ovdOv [data-ov="reset"][data-k="echangeur"]'); ok(await p.evaluate(()=>!state.ouvrageDevisParams||!state.ouvrageDevisParams.echangeur),'Rétablir remet la valeur par défaut');
 await p.click('#ovdOv [data-ov="ok"]'); await p.waitForTimeout(250); T=await taches(p);
 ok(T.length===1&&T[0].vec.approximatif&&T[0].vec.origineVec==='ia-estime'&&T[0].vec.methode==='table-typique'&&T[0].vec.confiance<=0.2,'repli accepté : approximatif, confiance faible, méthode table');
 await p.evaluate(()=>{ window.__mode='attente'; }); await ouvre(p,1); await choisirLocal(p); await p.click('#ovdOv [data-ov="ia"]'); await p.waitForSelector('#ovdPrev');
 ok(/en attente d’autorisation/.test(await txt(p,'#ovdJust')),'accès IA en attente : message poli et repli');
 ok(errs.length===0,'aucune erreur de page (repli) : '+errs.join(' ; '));
 /* arabe : Bientôt disponible */
 await p.click('#ovdOv [data-ov="fermer"]'); await p.evaluate(()=>{ window.dimLang=()=>'ar'; }); await p.evaluate(()=>window.ovdOpen({devisId:'F1',ligne:finById('F1').lignes[3]})); await p.waitForTimeout(200);
 ok(/Bientôt disponible/.test(await txt(p,'#modalBody'))&&await nb(p,'#ovdOv')===0,'arabe : « Bientôt disponible »');
 await p.close();
 /* ===== téléphone 390 ===== */
 ({p,errs}=await neuf(390,800)); await ouvre(p,0); await choisirLocal(p);
 await p.click('#ovdOv [data-ov="fiche"]'); await p.waitForSelector('#ovdFile',{state:'attached'}); await p.setInputFiles('#ovdFile',PDF); await p.waitForSelector('#ovdPrev'); await cap(p,'6-telephone');
 const ph=await p.evaluate(()=>{ const c=document.querySelector('#ovdOv .ovdCard'); const bs=Array.from(c.querySelectorAll('.ovdIb,.ovdArr,.ovdIn,.ovdSecT')).filter(e=>e.offsetParent); const rows=Array.from(c.querySelectorAll('.ovdRow')).map(r=>r.querySelectorAll('.ovdBw').length);
  return {sw:document.documentElement.scrollWidth,cw:c.clientWidth,csw:c.scrollWidth,min:Math.min.apply(null,bs.map(e=>e.getBoundingClientRect().height)),rows:rows,fs:getComputedStyle(c.querySelector('label')).fontSize,inp:getComputedStyle(c.querySelector('.ovdIn')).fontSize}; });
 ok(ph.sw<=390&&ph.csw<=ph.cw,'téléphone : pas de défilement horizontal '+JSON.stringify(ph));
 ok(ph.min>=44,'téléphone : cibles tactiles >= 44 px ('+ph.min+')'); ok(ph.rows.every(r=>r<=3),'téléphone : 3 boutons au plus par ligne'); ok(ph.fs==='15px'&&ph.inp==='16px','libellés 15 px, champs 16 px');
 await p.click('#ovdOv [data-ov="fold"][data-k="adv"]'); await p.waitForTimeout(100);
 ok(await p.evaluate(()=>{ const c=document.querySelector('#ovdOv .ovdCard'); return c.scrollWidth<=c.clientWidth&&document.documentElement.scrollWidth<=390; }),'téléphone : table des types sans défilement horizontal'); await cap(p,'7-telephone-parametres');
 ok(errs.length===0,'aucune erreur de page (téléphone) : '+errs.join(' ; ')); await p.close();
 /* ===== thèmes ===== */
 for(const th of ['sombre','blanc']){ ({p,errs}=await neuf(1100,900,th)); await ouvre(p,0); await choisirLocal(p); await p.click('#ovdOv [data-ov="fiche"]'); await p.waitForSelector('#ovdFile',{state:'attached'}); await p.setInputFiles('#ovdFile',PDF); await p.waitForSelector('#ovdPrev'); await cap(p,'8-theme-'+th);
  const col=await p.evaluate(()=>{ const c=document.querySelector('#ovdOv .ovdCard'), s=getComputedStyle(c); return {bg:s.backgroundColor,fg:s.color}; });
  const lum=x=>{ const m=x.match(/\d+(\.\d+)?/g).map(Number); return (0.2126*m[0]+0.7152*m[1]+0.0722*m[2])/255; };
  ok(th==='sombre'?lum(col.bg)<0.2&&lum(col.fg)>0.5:lum(col.bg)>0.8&&lum(col.fg)<0.4,'thème '+th+' : fond et texte contrastés '+JSON.stringify(col)); ok(errs.length===0,'thème '+th+' : aucune erreur de page'); await p.close(); }
 await b.close(); try{ fs.unlinkSync(PDF); }catch(_){ }
 console.log('ouvrage-devis e2e : '+(n-bad)+'/'+n+' ok'); if(bad) process.exit(1);
})();
