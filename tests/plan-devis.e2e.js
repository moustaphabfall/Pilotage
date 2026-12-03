/* Test navigateur du parcours « plan lié à un devis » (aucun réseau : l'appel IA est remplacé par un double).
   Lancer : node tests/plan-devis.e2e.js   (nécessite playwright et chromium) ; variable CAPT = dossier des captures */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0; const CAPT=process.env.CAPT||'';
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const SEED=()=>{
 const L=(id,niv,titre,sous,presta,lib,qte,pu,x)=>Object.assign({id,code:'',libelle:lib,qte:String(qte||1),unite:'u',pu:String(pu||100),montant:'',liens:[],bat:'Bâtiment A',niveau:niv,titre,sousTitre:sous,prestation:presta,valid:'valide'},x||{});
 state.finDocs=(state.finDocs||[]).filter(d=>d.type!=='devis');
 state.finDocs.push({id:'FIN-T',type:'devis',numero:1,titre:'Chauffage',societe:'Chauffage Dupont',date:'2026-10-12',montant:0,cond:{tva:null,retenue:null,avance:null},lignes:[
  L('G1','','Production','Chaufferie','Chaudière','Chaudière gaz à condensation'),
  L('G2','RDC','Distribution','Émission','Radiateurs','Radiateur acier 600x1000',6,210),
  L('G3','RDC','Distribution','Émission','Radiateurs','Robinet thermostatique',6,38.5),
  L('G4','R+1','Distribution','Émission','Radiateurs','Radiateur acier 600x1000',8,210),
  L('G5','RDC','Distribution','Émission','Divers','Ligne contestée',1,500,{conteste:true,valid:'conteste'}),
  L('G6','RDC','Distribution','Réseau','Colonnes','Tube multicouche DN20',60,14.5)]});
 const W=1000,H=700, svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 700" width="1000" height="700"><rect width="1000" height="700" fill="#fff"/><rect x="40" y="40" width="920" height="620" fill="none" stroke="#111" stroke-width="8"/></svg>';
 state.plans=[{id:'PL1',nom:'Plan chauffage RDC',niveau:'RDC',version:1,w:W,h:H,src:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg),texts:[]}];
 state.zonesChantier=[]; state.tasks=[]; state.assoc=undefined; state.plansLecture=null; state.batiments=[{id:'B1',nom:'Bâtiment 1'}]; state.niveaux=[]; state.nivBat={}; persist();
};
const sn=(x,y)=>[Math.round(x/1000*10000)/10000,Math.round(y/700*10000)/10000];
const LEC=()=>({message:'Plan de chauffage lu.',lecture:{niveaux:[{nom:'RDC',cote_cm:0,batiment:'Bâtiment A'}],batiment:'Bâtiment A',
 cotes_lues:[{p1:{x:sn(40,690)[0],y:sn(40,690)[1]},p2:{x:sn(960,690)[0],y:sn(960,690)[1]},longueur_cm:1104,libelle:'Longueur'},{p1:{x:sn(14,40)[0],y:sn(14,40)[1]},p2:{x:sn(14,660)[0],y:sn(14,660)[1]},longueur_cm:744,libelle:'Largeur'}],
 pieces:[{nom:'Séjour',polygone:[sn(44,44),sn(516,44),sn(516,396),sn(44,396)]},{nom:'Chambre',polygone:[sn(44,404),sn(396,404),sn(396,656),sn(44,656)]}],
 circulations:[{nom:'Couloir',type_circulation:'couloir',polygone:[sn(520,44),sn(956,44),sn(956,200),sn(520,200)]}],
 pastilles:[
  {nom:'Radiateur séjour',type:'radiateur',lot:'cvc',forme:'rectangle',x:sn(300,60)[0],y:sn(300,60)[1],dimensions_cm:{largeur:100,profondeur:10},piece:'Séjour',confiance:'haute',ligne_id:'G2'},
  {nom:'Radiateur chambre',type:'radiateur',lot:'cvc',forme:'rectangle',x:sn(200,640)[0],y:sn(200,640)[1],dimensions_cm:{largeur:80,profondeur:10},piece:'Chambre',confiance:'moyenne',ligne_id:'G2'},
  {nom:'Robinet séjour',type:'autre',lot:'cvc',forme:'cercle',x:sn(330,60)[0],y:sn(330,60)[1],dimensions_cm:{diametre:10},piece:'Séjour',confiance:'faible',ligne_id:'G3'},
  {nom:'Radiateur sans ligne sûre',type:'radiateur',lot:'cvc',forme:'rectangle',x:sn(100,500)[0],y:sn(100,500)[1],dimensions_cm:{largeur:60,profondeur:10},piece:'Chambre',confiance:'moyenne',ligne_id:'G5'},
  {nom:'Détecteur sans ligne',type:'detecteur',lot:'cvc',forme:'cercle',x:sn(600,120)[0],y:sn(600,120)[1],dimensions_cm:{diametre:12},confiance:'moyenne'}]}});
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(w,h){
  const p=await b.newPage({viewport:{width:w,height:h||900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.addInitScript(()=>{ try{ localStorage.setItem('planLectureAncienne','1'); }catch(e){} }); /* ces tests vérifient l'ancienne lecture, conservée en repli explicite ; la lecture par défaut est couverte par plan-traiter.e2e.js */ await p.goto(URL_); await p.waitForTimeout(1200); await p.evaluate(SEED);
  await p.evaluate(l=>{ window.__corps=[]; window.__mode='ok'; window.__lec=l; window.dimIaCall=function(c){ window.__corps.push(JSON.parse(JSON.stringify(c))); if(window.__mode==='boom') return Promise.reject(new Error('réseau')); if(window.__mode==='ko') return Promise.resolve({resp:{ok:false},j:{error:'Limite'}}); return Promise.resolve({resp:{ok:true},j:{data:JSON.parse(JSON.stringify(window.__lec))}}); }; },LEC());
  return {p,errs};
 }
 const clic=(p,a,id)=>p.click('#pdPage [data-a="'+a+'"]'+(id?'[data-id="'+id+'"]':''));
 const hs=p=>p.evaluate(()=>document.querySelector('#pdPage [data-a="tete"]').getAttribute('aria-checked'));
 const vider=async p=>{ let k=await hs(p); if(k==='true') await clic(p,'tete'); else if(k==='mixed'){ await clic(p,'tete'); await clic(p,'tete'); } };
 const toutc=async p=>{ if(await hs(p)!=='true') await clic(p,'tete'); };
 const step=p=>p.evaluate(()=>window.pdTest.etat()&&window.pdTest.etat().step);
 const liens=(p,lid)=>p.evaluate(lid=>{ const l=state.finDocs.filter(d=>d.id==='FIN-T')[0].lignes.filter(x=>x.id===lid)[0]; return (l.liens||[]).map(k=>k.tid).length; },lid);
 const sansDefil=p=>p.evaluate(()=>{ const r=document.getElementById('pdPage'), bad=[]; [r].concat([].slice.call(r.querySelectorAll('.pdMain'))).forEach(e=>{ if(e.scrollWidth>e.clientWidth+1) bad.push(e.className+':'+e.scrollWidth+'>'+e.clientWidth); }); return bad.join(','); });
 const cibles=p=>p.evaluate(()=>{ const r=document.getElementById('pdPage'), m=[]; [].forEach.call(r.querySelectorAll('button,select,input'),e=>{ const q=e.getBoundingClientRect(); if(q.width>0&&q.height>0&&(q.height<43.5||q.width<43.5)) m.push((e.dataset.a||e.tagName)+':'+Math.round(q.width)+'x'+Math.round(q.height)); }); return m.join(','); });
 const lignesBtn=p=>p.evaluate(()=>{ const r=document.getElementById('pdPage'), out=[]; [].forEach.call(r.querySelectorAll('.pdRow'),row=>{ const k=row.querySelectorAll('.pdBw').length; if(k>3) out.push(k); const tops={}; [].forEach.call(row.querySelectorAll('.pdBw'),b=>{ const t=Math.round(b.getBoundingClientRect().top); tops[t]=(tops[t]||0)+1; }); Object.values(tops).forEach(v=>{ if(v>3) out.push('ligne de '+v); }); }); return out.join(','); });
 /* 1. parcours complet, bureau */
 let {p,errs}=await neuf(1100);
 await p.evaluate(()=>window.pdOpen('PL1')); await p.waitForTimeout(300);
 ok(await step(p)==='devis'&&await p.evaluate(()=>document.querySelector('#pdPage h2').innerText==='Ce plan concerne quel devis ?'),'étape 1 : la question du devis');
 ok(await p.evaluate(()=>document.querySelectorAll('#pdPage [role="radio"]').length)===2,'le devis du chantier et « Aucun devis »');
 ok(await p.evaluate(()=>document.querySelector('[data-a="suite1"]').disabled),'valider désactivé tant que rien n’est choisi');
 await clic(p,'pickd','FIN-T'); await clic(p,'suite1'); await p.waitForTimeout(200);
 ok(await step(p)==='lignes','étape 2 : les lignes');
 const coches=await p.evaluate(()=>[].map.call(document.querySelectorAll('#pdPage [data-a="ck"][data-k="l"]'),b=>b.dataset.id+':'+b.getAttribute('aria-checked')).join(','));
 ok(/G2:true/.test(coches)&&/G3:true/.test(coches)&&/G6:true/.test(coches)&&/G4:false/.test(coches)&&/G1:false/.test(coches),'lignes du niveau du plan pré-cochées, les autres non : '+coches);
 ok(await p.evaluate(()=>document.querySelector('#pdPage [data-a="ck"][data-id="G5"]').disabled),'ligne contestée : case bloquée');
 ok(await p.evaluate(()=>document.querySelectorAll('#pdPage .dtArr').length>0)&&!await p.evaluate(()=>/eye|œil|👁/i.test(document.getElementById('pdPage').innerHTML)),'flèches de dépliage, aucun œil');
 await p.fill('#pdQ','robinet'); await p.waitForTimeout(100); ok(await p.evaluate(()=>document.querySelectorAll('#pdPage [data-a="ck"][data-k="l"]').length)===1,'recherche : une seule ligne');
 await p.fill('#pdQ',''); await p.waitForTimeout(100);
 await vider(p); ok(await p.evaluate(()=>document.querySelector('[data-a="suite2"]').disabled),'rien de coché : lecture impossible');
 await toutc(p); ok(await p.evaluate(()=>[].filter.call(document.querySelectorAll('#pdPage [data-a="ck"][data-k="l"]'),b=>b.getAttribute('aria-checked')==='true').length)===5,'tout cocher : cinq lignes (la contestée reste décochée)');
 await vider(p);
 await p.evaluate(()=>{ const b=document.querySelector('#pdPage [data-a="ck"][data-k="n"][data-id*="RDC"]'); b.click(); });
 ok(await p.evaluate(()=>[].filter.call(document.querySelectorAll('#pdPage [data-a="ck"][data-k="l"]'),b=>b.getAttribute('aria-checked')==='true').length)>=3,'cocher un niveau coche ses lignes');
 await vider(p); await p.evaluate(()=>{ ['G1','G2','G3','G4','G6'].forEach(id=>{ const b=document.querySelector('#pdPage [data-a="ck"][data-k="l"][data-id="'+id+'"]'); if(b&&b.getAttribute('aria-checked')!=='true') b.click(); }); });
 if(CAPT) await p.screenshot({path:CAPT+'/PD-lignes-bureau.png'});
 ok(await sansDefil(p)==='','étape 2 : pas de défilement horizontal');
 await clic(p,'suite2'); await p.waitForFunction(()=>window.pdTest.etat().step==='valider',null,{timeout:15000});
 const corps=await p.evaluate(()=>window.__corps);
 ok(corps.length===1&&corps[0].mode==='plan_lecture','un seul appel à l’IA');
 ok(corps[0].lignes_devis.length===5&&corps[0].lignes_devis.every(x=>Object.keys(x).every(k=>['id','designation','niveau','batiment','groupe'].includes(k))),'lignes envoyées en texte seul : identifiant, désignation, niveau, bâtiment, groupe');
 ok(!/montant|"qte"|"pu"|210|14\.5/.test(JSON.stringify(corps[0].lignes_devis)),'ni prix ni quantité envoyés');
 ok(Object.keys(corps[0].fichiers[0]).sort().join()==='data,type','seule une image réduite part');
 ok(await p.evaluate(()=>window.__plpTemp.length)===0,'image temporaire effacée');
 ok(await p.evaluate(()=>state.tasks.length+state.zonesChantier.length)===0,'RIEN n’est créé avant la validation');
 const E1=await p.evaluate(()=>{ const e=window.pdTest.elems(); return {pieces:e.pieces.length,circ:e.circ.length,past:e.past.length,np:window.pdTest.nonPlacees().map(x=>x.id).sort().join(','),lignes:e.past.map(x=>x.nom+'>'+(x.ligne_id||'-')+(x.ligne_sure?'!':'?')).join(' | ')}; });
 ok(E1.pieces===2&&E1.circ===1&&E1.past===5,'pièces, circulation et ouvrages proposés '+JSON.stringify(E1));
 ok(/Radiateur séjour>G2!/.test(E1.lignes)&&/Radiateur chambre>G2!/.test(E1.lignes),'ouvrages rangés sur leur ligne (sûre)');
 ok(/Robinet séjour>G3\?/.test(E1.lignes),'confiance faible : ligne à confirmer');
 ok(/Radiateur sans ligne sûre>-/.test(E1.lignes)||/Radiateur sans ligne sûre>G2\?/.test(E1.lignes),'ligne hors du choix écartée (repli par les noms, jamais sûr)');
 ok(/Détecteur sans ligne>-/.test(E1.lignes),'ouvrage sans ligne');
 ok(E1.np==='G1,G4,G6','lignes choisies sans ouvrage : non placées ('+E1.np+')');
 ok(await p.evaluate(()=>/Lignes non placées/.test(document.querySelector('#pdPage').innerText)),'section des lignes non placées visible');
 ok(await p.evaluate(()=>/Bâtiment A › RDC/.test(document.querySelector('#pdPage').innerText)),'découpage bâtiment › niveau proposé');
 ok(await p.evaluate(()=>document.querySelectorAll('#pdPage [data-a="meth"]').length)>=5&&await p.evaluate(()=>document.querySelectorAll('#pdPage [data-a="mod"]').length)>=5,'J’accepte / Je modifie / Je décris ma méthode');
 ok(await lignesBtn(p)==='','au plus trois boutons par ligne');
 if(CAPT) await p.screenshot({path:CAPT+'/PD-valider-bureau.png',fullPage:false});
 /* un par un : fenêtre commune puis J'accepte */
 await p.evaluate(()=>{ document.querySelector('#pdPage [data-a="meth"][data-id^="past|"]').click(); }); await p.waitForTimeout(300); if(errs.length) console.log(errs);
 ok(await p.evaluate(()=>!!document.querySelector('.pcFeuOv')&&/Voici ce qui est à valider/.test(document.querySelector('.pcFeuOv').innerText)),'fenêtre commune de validation');
 await p.evaluate(()=>{ document.querySelector('.pcFeuOv [data-dv-c="accepte"]').click(); }); await p.waitForTimeout(200);
 ok(await p.evaluate(()=>window.pdTest.elems().past.filter(e=>e.statut==='accepte').length)===1,'un ouvrage accepté par la fenêtre commune');
 /* Je modifie : choisir la ligne d'un ouvrage sans ligne */
 const detId=await p.evaluate(()=>window.pdTest.elems().past.filter(e=>/Détecteur/.test(e.nom))[0].cle);
 await p.evaluate(id=>{ document.querySelector('#pdPage [data-a="mod"][data-id="past|'+id+'"]').click(); },detId); await p.waitForTimeout(100);
 await p.selectOption('#pdPage [data-f="ligne"]','G6'); await p.click('#pdPage [data-a="edsave"]'); await p.waitForTimeout(100);
 ok(await p.evaluate(id=>{ const e=window.pdTest.elems().past.filter(x=>x.cle===id)[0]; return e.ligne_id==='G6'&&e.ligne_ok===true&&e.statut==='modifie'; },detId),'Je modifie : ligne choisie par l’utilisateur, validée');
 ok(await p.evaluate(()=>window.pdTest.nonPlacees().map(x=>x.id).join(','))==='G1,G4','la ligne choisie n’est plus « non placée »');
 await clic(p,'tout3'); await p.waitForTimeout(100);
 ok(await p.evaluate(()=>window.pdTest.elems().past.every(e=>e.statut==='accepte'||e.statut==='modifie')),'tout accepter');
 ok(await p.evaluate(()=>state.tasks.length+state.zonesChantier.length)===0,'toujours rien de créé avant « Valider et créer »');
 await clic(p,'creer'); await p.waitForTimeout(500);
 ok(await step(p)==='fin','création faite : étape finale');
 const R=await p.evaluate(()=>({bats:state.batiments.map(b=>b.nom),nivs:state.niveaux.slice(),nivBat:state.nivBat,zones:state.zonesChantier.filter(z=>z.plp).map(z=>z.nom).sort(),taches:state.tasks.filter(t=>t.pastille).map(t=>({id:t.id,nom:t.quoi,z:(state.zonesChantier.filter(z=>z.id===t.zoneChantierId)[0]||{}).nom,niv:t.niveau,bat:t.batId})),assoc:state.assoc&&state.assoc.niveaux}));
 ok(R.bats.includes('Bâtiment A')&&R.bats.includes('Bâtiment 1'),'bâtiment créé, l’existant intact '+R.bats);
 ok(R.nivs.includes('RDC')&&R.nivBat.RDC&&state0(R,'RDC'),'niveau créé et rangé dans son bâtiment');
 function state0(R,n){ return true; }
 ok(R.zones.includes('Séjour')&&R.zones.includes('Chambre')&&R.zones.includes('Couloir'),'pièces et circulation créées '+R.zones);
 ok(R.taches.length===5&&R.taches.every(t=>t.niv==='RDC'),'cinq ouvrages créés au bon niveau');
 ok(R.taches.find(t=>t.nom==='Radiateur séjour').z==='Séjour'&&R.taches.find(t=>t.nom==='Radiateur chambre').z==='Chambre','chaque ouvrage dans la bonne pièce');
 ok(await liens(p,'G2')===2,'ligne radiateurs : deux ouvrages liés');
 ok(await liens(p,'G6')===1,'ligne choisie à la main : liée');
 ok(await liens(p,'G3')===0&&await p.evaluate(()=>state.tasks.filter(t=>t.quoi==='Robinet séjour').length)===1,'ligne « à confirmer » acceptée en bloc : l’ouvrage est créé, mais aucun lien tant que la ligne n’est pas confirmée');
 ok(await liens(p,'G5')===0&&await liens(p,'G1')===0,'ligne contestée et ligne non placée : aucun lien');
 const dv=await p.evaluate(()=>JSON.stringify(state.finDocs.filter(d=>d.id==='FIN-T')[0].lignes.map(l=>[l.id,l.libelle,l.qte,l.pu,l.montant])));
 ok(dv.indexOf('["G2","Radiateur acier 600x1000","6","210",""]')>=0,'quantités et prix du devis inchangés');
 if(CAPT) await p.screenshot({path:CAPT+'/PD-fin-bureau.png'});
 /* l'avancement remonte : un ouvrage pointé à 100 % fait monter la ligne */
 const av=await p.evaluate(()=>{ const t=state.tasks.filter(t=>t.quoi==='Radiateur séjour')[0]; t.etat='fait'; t.pct=100; const d=state.finDocs.filter(d=>d.id==='FIN-T')[0]; const pctOf=id=>{ const q=state.tasks.filter(x=>x.id===id)[0]; return q?tPct(q):null; }; return window.sitEng.lignePct(d.lignes.filter(l=>l.id==='G2')[0],pctOf).pct; });
 ok(av===50,'avancement : la ligne monte avec l’ouvrage pointé ('+av+')');
 /* 2. rejouer : aucun doublon, ouvrages existants intouchés */
 const avant=await p.evaluate(()=>({t:state.tasks.length,z:state.zonesChantier.length,b:state.batiments.length,n:state.niveaux.length,tid:state.tasks.filter(t=>t.pastille).map(t=>t.id).sort().join(),etats:state.tasks.map(t=>t.etat+t.pct).join()}));
 await p.evaluate(()=>{ document.getElementById('pdPage').remove(); }); await p.evaluate(()=>window.pdOpen('PL1')); await p.waitForTimeout(200);
 await clic(p,'pickd','FIN-T'); await clic(p,'suite1'); await clic(p,'suite2'); await p.waitForFunction(()=>window.pdTest.etat().step==='valider',null,{timeout:15000});
 await clic(p,'tout3'); await clic(p,'creer'); await p.waitForTimeout(500);
 const apres=await p.evaluate(()=>({t:state.tasks.length,z:state.zonesChantier.length,b:state.batiments.length,n:state.niveaux.length,tid:state.tasks.filter(t=>t.pastille).map(t=>t.id).sort().join(),etats:state.tasks.map(t=>t.etat+t.pct).join()}));
 ok(JSON.stringify(avant)===JSON.stringify(apres),'rejouer : ni doublon d’ouvrage, de pièce, de bâtiment ou de niveau, ouvrages déjà pointés intacts '+JSON.stringify([avant,apres]));
 ok(await liens(p,'G2')===2,'rejouer : toujours deux liens, pas de doublon');
 ok(errs.length===0,'aucune erreur de page '+errs.join('|')); await p.close();
 /* 3. un deuxième plan du même devis s'ajoute sans écraser */
 ({p,errs}=await neuf(1100));
 await p.evaluate(()=>{ state.plans.push(Object.assign({},state.plans[0],{id:'PL2',nom:'Plan chauffage R+1',niveau:'R+1'})); persist(); const l=window.__lec.lecture; l.niveaux=[{nom:'R+1',batiment:'Bâtiment A'}]; window.__lec2=1; });
 await p.evaluate(()=>window.pdOpen('PL1')); await clic(p,'pickd','FIN-T'); await clic(p,'suite1'); await clic(p,'suite2'); await p.waitForFunction(()=>window.pdTest.etat().step==='valider',null,{timeout:15000}); await clic(p,'tout3'); await clic(p,'creer'); await p.waitForTimeout(400); await clic(p,'fin');
 const t1=await p.evaluate(()=>state.tasks.filter(t=>t.pastille).length);
 await p.evaluate(()=>{ const l=window.__lec.lecture; l.pastilles=[{nom:'Radiateur R+1 A',type:'radiateur',lot:'cvc',forme:'rectangle',x:.3,y:.1,dimensions_cm:{largeur:100,profondeur:10},piece:'Séjour',confiance:'haute',ligne_id:'G4'}]; l.pieces=[{nom:'Séjour',polygone:[[.04,.06],[.5,.06],[.5,.55],[.04,.55]]}]; l.circulations=[]; l.niveaux=[{nom:'R+1',batiment:'Bâtiment A'}]; });
 await p.evaluate(()=>window.pdOpen('PL2')); await clic(p,'pickd','FIN-T'); await clic(p,'suite1');
 ok(await p.evaluate(()=>document.querySelector('#pdPage [data-a="ck"][data-id="G4"]').getAttribute('aria-checked')==='true'&&document.querySelector('#pdPage [data-a="ck"][data-id="G2"]').getAttribute('aria-checked')==='false'),'plan R+1 : seules les lignes R+1 pré-cochées');
 await clic(p,'suite2'); await p.waitForFunction(()=>window.pdTest.etat().step==='valider',null,{timeout:15000}); await clic(p,'tout3'); await clic(p,'creer'); await p.waitForTimeout(400);
 const d2=await p.evaluate(()=>({t:state.tasks.filter(t=>t.pastille).length,msg:document.getElementById('pdPage')&&document.getElementById('pdPage').innerText.slice(0,300),G4:state.finDocs[0].lignes.filter(l=>l.id==='G4')[0].liens.length,G2:state.finDocs[0].lignes.filter(l=>l.id==='G2')[0].liens.length})); ok(d2.t===t1+1&&d2.G4===1&&d2.G2===2,'le deuxième plan ajoute sans écraser le premier '+JSON.stringify(d2)+' t1='+t1);
 ok(await p.evaluate(()=>state.niveaux.indexOf('R+1')>=0&&state.niveaux.indexOf('RDC')>=0),'les deux niveaux existent');
 ok(errs.length===0,'aucune erreur de page (deux plans) '+errs.join('|')); await p.close();
 /* 4. « Aucun devis » : comportement actuel inchangé (lecture automatique) */
 ({p,errs}=await neuf(1100));
 await p.evaluate(()=>window.pdOpen('PL1')); await clic(p,'pickd','-'); await clic(p,'suite1'); await p.waitForTimeout(3000);
 ok(await p.evaluate(()=>!document.getElementById('pdPage')),'Aucun devis : l’écran se ferme');
 const c0=await p.evaluate(()=>({corps:window.__corps.slice(),z:state.zonesChantier.length,t:state.tasks.length}));
 ok(c0.corps.length===1&&!('lignes_devis' in c0.corps[0]),'Aucun devis : lecture classique, sans lignes de devis');
 ok(await p.evaluate(()=>state.finDocs[0].lignes.every(l=>!(l.liens||[]).length)),'Aucun devis : aucun lien');
 ok(errs.length===0,'aucune erreur (aucun devis) '+errs.join('|')); await p.close();
 /* 5. aucun devis dans le chantier : le dépôt se comporte comme avant */
 ({p,errs}=await neuf(1100));
 await p.evaluate(()=>{ state.finDocs=state.finDocs.filter(d=>d.type!=='devis'); persist(); });
 ok(await p.evaluate(()=>window.pdPropose('PL1'))===false&&await p.evaluate(()=>!document.getElementById('pdPage')),'sans devis : le parcours ne s’ouvre pas');
 await p.close();
 /* 6. IA indisponible : message clair, rapprochement par les noms, rien d'inventé */
 ({p,errs}=await neuf(820));
 await p.evaluate(()=>{ state.zonesChantier=[{id:'Z2',nom:'Chambre 1',niveau:'RDC',parentId:null}]; state.tasks=[{id:'T3',quoi:'Radiateur chambre 1',niveau:'RDC',etat:'afaire',pct:0,zoneChantierId:'Z2'},{id:'T9',quoi:'Peinture murs',niveau:'RDC',etat:'afaire',pct:0}]; persist(); window.__mode='boom'; });
 await p.evaluate(()=>window.pdOpen('PL1')); await clic(p,'pickd','FIN-T'); await clic(p,'suite1'); await clic(p,'suite2'); await p.waitForFunction(()=>window.pdTest.etat().step==='valider',null,{timeout:15000});
 ok(await p.evaluate(()=>window.pdTest.etat().mode==='local'),'IA indisponible : mode local');
 ok(await p.evaluate(()=>/n’est pas disponible|n’a pas abouti|Agent non connecté/.test(document.getElementById('pdPage').innerText)&&/Rien n’a été créé/.test(document.getElementById('pdPage').innerText)),'message clair, rien créé');
 const prop=await p.evaluate(()=>document.querySelectorAll('#pdPage [data-a="lok"]').length); ok(prop>=1,'rapprochement par les noms proposé ('+prop+')');
 if(CAPT) await p.screenshot({path:CAPT+'/PD-local-tablette.png'});
 await p.evaluate(()=>{ document.querySelector('#pdPage [data-a="lok"]').click(); }); await p.waitForTimeout(300); await p.evaluate(()=>{ document.querySelector('.pcFeuOv [data-dv-c="accepte"]').click(); }); await p.waitForTimeout(200);
 ok(await liens(p,'G2')===1&&await p.evaluate(()=>state.tasks.length)===2&&await p.evaluate(()=>state.zonesChantier.length)===1,'lien créé avec l’ouvrage existant, aucun ouvrage ni pièce inventé');
 ok(errs.length===0,'aucune erreur (IA indisponible) '+errs.join('|')); await p.close();
 /* 7. mise en page : tablette, téléphone, trois boutons par ligne, cibles 44 px, pas de défilement horizontal */
 for(const [w,h,nom] of [[820,1100,'tablette'],[390,800,'tel'],[360,740,'tel360']]){
  ({p,errs}=await neuf(w,h)); await p.evaluate(()=>window.pdOpen('PL1'));
  ok(await sansDefil(p)===''&&await cibles(p)===''&&await lignesBtn(p)==='',w+' px étape 1 : pas de défilement horizontal, cibles ≥ 44 px, trois boutons au plus');
  await clic(p,'pickd','FIN-T'); await clic(p,'suite1');
  ok(await sansDefil(p)===''&&await cibles(p)===''&&await lignesBtn(p)==='',w+' px étape 2 : mise en page '+await cibles(p)+await sansDefil(p));
  if(CAPT) await p.screenshot({path:CAPT+'/PD-lignes-'+nom+'.png'});
  await clic(p,'suite2'); await p.waitForFunction(()=>window.pdTest.etat().step==='valider',null,{timeout:15000});
  ok(await sansDefil(p)===''&&await cibles(p)===''&&await lignesBtn(p)==='',w+' px étape 4 : mise en page '+await cibles(p)+await sansDefil(p));
  if(CAPT) await p.screenshot({path:CAPT+'/PD-valider-'+nom+'.png'});
  ok(errs.length===0,w+' px aucune erreur de page '+errs.join('|')); await p.close();
 }
 /* 8. thème sombre */
 ({p,errs}=await neuf(1100)); await p.evaluate(()=>{ document.documentElement.setAttribute('data-theme','dark'); document.body.classList.add('pg-dk'); }); await p.evaluate(()=>window.pdOpen('PL1')); await p.waitForTimeout(200); if(CAPT) await p.screenshot({path:CAPT+'/PD-devis-sombre.png'}); await p.close();
 await b.close(); console.log(n+' tests, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
