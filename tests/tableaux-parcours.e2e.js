/* Test navigateur des tableaux du parcours de dépôt (devis, lignes, validation, dépôts en cours) (aucun réseau : l'appel IA est remplacé par un double).
   Lancer : node tests/tableaux-parcours.e2e.js   (nécessite playwright et chromium) ; variable CAPT = dossier des captures */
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
 const DBL=l=>{ window.__corps=[]; window.__mode='ok'; window.__lec=l; window.dimIaCall=function(c){ window.__corps.push(1); return Promise.resolve({resp:{ok:true},j:{data:JSON.parse(JSON.stringify(window.__lec))}}); }; };
 async function neuf(w,h){ const p=await b.newPage({viewport:{width:w,height:h||900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.addInitScript(()=>{ try{ localStorage.setItem('planLectureAncienne','1'); }catch(e){} }); /* test des tableaux de la procédure de dépôt avec l'ancienne lecture (repli explicite) */ await p.goto(URL_); await p.waitForTimeout(1200); await p.evaluate(SEED); await p.evaluate(DBL,LEC()); return {p,errs}; }
 const clic=(p,a,id)=>p.click('#pdPage [data-a="'+a+'"]'+(id?'[data-id="'+id+'"]':''));
 const step=p=>p.evaluate(()=>window.pdTest.etat()&&window.pdTest.etat().step);
 const ck=(p,id)=>p.evaluate(id=>{ const e=document.querySelector('#pdPage [data-a="ck"][data-k="l"][data-id="'+id+'"]'); return e&&e.getAttribute('aria-checked'); },id);
 const head_=p=>p.evaluate(()=>document.querySelector('#pdPage [data-a="tete"]').getAttribute('aria-checked'));
 const ordre=p=>p.evaluate(()=>[].map.call(document.querySelectorAll('#pdPage tbody tr:not(.dtG)[data-dt-id]'),r=>r.dataset.dtId).join(','));
 let {p,errs}=await neuf(1100);
 await p.evaluate(()=>window.pdOpen('PL1')); await p.waitForTimeout(200);
 /* étape 1 : tableau des devis */
 ok(await p.evaluate(()=>!!document.querySelector('#pdPage table[role="grid"]')&&document.querySelectorAll('#pdPage thead th').length===6),'étape 1 : un tableau (case, devis, société, date, montant, lignes)');
 ok(await p.evaluate(()=>document.querySelectorAll('#pdPage tbody [role="radio"]').length)===2,'une ligne par devis et « Aucun devis »');
 await p.click('#pdPage tr[data-dt-id="FIN-T"] td:nth-child(3)'); ok(await p.evaluate(()=>document.querySelector('#pdPage [data-a="pickd"][data-id="FIN-T"]').getAttribute('aria-checked'))==='true','clic sur toute la ligne : devis choisi');
 await clic(p,'suite1'); await p.waitForTimeout(200);
 /* étape 2 */
 const th=await p.evaluate(()=>[].map.call(document.querySelectorAll('#pdPage thead th'),t=>t.innerText.replace(/[▲▼\s]+$/,'').trim()).join('|')); ok(th==='|N°|Désignation|Niveau / Bâtiment|Unité|Quantité|PU|Montant','colonnes : '+th);
 ok(await p.evaluate(()=>!document.querySelector('#pdPage .pdCk')&&getComputedStyle(document.querySelector('#pdPage thead th')).position==='sticky'),'pas de gros carrés, en-tête figé');
 const box=await p.evaluate(()=>{ const c=document.querySelector('#pdPage tbody .dtCb'), x=c.querySelector('.dtBox').getBoundingClientRect(), r=c.getBoundingClientRect(); return [Math.round(x.width),Math.round(r.width),Math.round(r.height)]; }); ok(box[0]<=20&&box[1]>=44&&box[2]>=44,'petite case nette, zone de 44 px '+box);
 ok(await ck(p,'G5')===null||await p.evaluate(()=>document.querySelector('#pdPage [data-a="ck"][data-id="G5"]').disabled),'ligne contestée : case bloquée');
 ok(await p.evaluate(()=>/contestée/.test(document.querySelector('#pdPage tr[data-dt-id="G5"]').innerText)),'ligne contestée : raison visible');
 ok(/\d+ ligne\(s\) choisie\(s\) sur 5/.test(await p.evaluate(()=>document.querySelector('#pdPage [role="status"]').innerText)),'compteur « n ligne(s) choisie(s) sur 5 »');
 /* une, plusieurs, tout, rien */
 await p.evaluate(()=>{ document.querySelector('#pdPage [data-a="tete"]').click(); }); ok(await head_(p)==='true','case d’en-tête : tout coché');
 await clic(p,'tete'); ok(await head_(p)==='false','case d’en-tête : tout décoché');
 await p.click('#pdPage tr[data-dt-id="G2"] td:nth-child(3)'); ok(await ck(p,'G2')==='true'&&await head_(p)==='mixed','une ligne cochée par clic sur la ligne, en-tête partiel');
 await p.click('#pdPage [data-a="ck"][data-id="G3"]'); await p.click('#pdPage [data-a="ck"][data-id="G6"]');
 ok(await ck(p,'G3')==='true'&&await ck(p,'G6')==='true','plusieurs lignes');
 ok(/2\s?361/.test(await p.evaluate(()=>document.querySelector('#pdPage tfoot').innerText)),'pied : total des montants choisis');
 ok(/3 ligne\(s\) choisie\(s\) sur 5/.test(await p.evaluate(()=>document.querySelector('#pdPage [role="status"]').innerText)),'compteur à jour');
 /* titre : coche ses enfants */
 await clic(p,'tete'); await clic(p,'tete');
 const g=await p.evaluate(()=>{ const r=document.querySelector('#pdPage tr.dtG .dtCb[data-k="n"]'); return r?r.dataset.id:null; }); ok(!!g,'lignes titre présentes');
 await p.click('#pdPage tr.dtG .dtCb[data-k="n"]'); ok(await p.evaluate(()=>[].filter.call(document.querySelectorAll('#pdPage tbody tr:not(.dtG) [data-k="l"]'),b=>b.getAttribute('aria-checked')==='true').length)>=1,'la case d’un titre coche ses lignes');
 ok(await p.evaluate(()=>document.querySelectorAll('#pdPage tr.dtG .dtArr').length>0),'flèche de dépliage sur les titres');
 const ar=await p.evaluate(()=>{ const a=document.querySelector('#pdPage tr.dtG .dtArr'); return a.getAttribute('aria-expanded'); }); await p.click('#pdPage tr.dtG .dtArr'); ok(await p.evaluate(()=>document.querySelector('#pdPage tr.dtG .dtArr').getAttribute('aria-expanded'))!==ar,'la flèche plie et déplie');
 await p.click('#pdPage tr.dtG .dtArr');
 /* recherche et tri */
 await p.fill('#pdQ','robinet'); await p.waitForTimeout(100); ok(await p.evaluate(()=>document.querySelectorAll('#pdPage tbody tr:not(.dtG)[data-dt-id]').length)===1,'recherche : une seule ligne'); await p.fill('#pdQ',''); await p.waitForTimeout(100);
 const o0=await ordre(p); await p.click('#pdPage .dtSort[data-k="mont"]'); const o1=await ordre(p); await p.click('#pdPage .dtSort[data-k="mont"]'); const o2=await ordre(p);
 ok(o1!==o2&&(o0!==o1||o0!==o2),'tri croissant puis décroissant par colonne ('+o1+' | '+o2+')');
 ok(await p.evaluate(()=>document.querySelector('#pdPage [data-k="mont"].dtSort').closest('th').getAttribute('aria-sort'))==='descending','aria-sort');
 /* clavier */
 await vide(p); async function vide(p){ if(await head_(p)!=='false'){ await clic(p,'tete'); if(await head_(p)!=='false') await clic(p,'tete'); } }
 await p.focus('#pdPage tbody [data-a="ck"][data-k="l"]'); const f0=await p.evaluate(()=>document.activeElement.dataset.id); await p.keyboard.press('ArrowDown'); const f1=await p.evaluate(()=>document.activeElement.dataset.id); ok(f0!==f1,'flèche bas : case suivante ('+f0+' → '+f1+')');
 await p.keyboard.press('Space'); await p.waitForTimeout(100); ok(await p.evaluate(()=>document.querySelector('#pdPage tbody [data-a="ck"][aria-checked="true"]')!==null),'espace : coche la ligne');
 ok(!await p.evaluate(()=>/eye|œil|👁/i.test(document.getElementById('pdPage').innerHTML)),'aucun œil');
 /* reprise après rechargement */
 const ids0=await p.evaluate(()=>Object.keys(window.pdTest.etat().ids).sort().join()); await p.click('#pdPage [data-a="fermer"]'); await p.waitForTimeout(300); await p.reload(); await p.waitForTimeout(1800); await p.evaluate(DBL,LEC());
 await p.click('#depBandeau [data-dba="reprendre"]'); await p.waitForTimeout(300); ok(await step(p)==='lignes'&&await p.evaluate(()=>Object.keys(window.pdTest.etat().ids).sort().join())===ids0,'reprise après rechargement : mêmes lignes ('+ids0+')');
 /* validation : un tableau par catégorie */
 await clic(p,'tete'); await p.waitForTimeout(50); if(await head_(p)!=='true') await clic(p,'tete');
 await clic(p,'suite2'); await p.waitForFunction(()=>window.pdTest.etat().step==='valider',null,{timeout:15000}); await p.waitForTimeout(200);
 const tv=await p.evaluate(()=>[].map.call(document.querySelectorAll('#pdPage .pdSec'),s=>s.querySelector('.pdSecT').innerText.replace(/\s+/g,' ').trim()+':'+s.querySelectorAll('table').length).join(' | ')); ok(/Pièces[^|]*:1/.test(tv)&&/Ouvrages[^|]*:1/.test(tv),'un tableau par catégorie : '+tv);
 const thv=await p.evaluate(()=>[].map.call(document.querySelector('#pdPage [data-a="toutk"][data-k="past"]').closest('table').querySelectorAll('thead th'),t=>t.innerText.trim()).join('|')); ok(/Nom\|Niveau\|Pièce\|Ligne de devis liée\|Confiance\|État\|Actions/.test(thv),'colonnes des ouvrages : '+thv);
 const n0=await p.evaluate(()=>window.pdTest.elems().pieces.filter(e=>e.statut==='accepte').length); await p.click('#pdPage [data-a="toutk"][data-k="piece"]'); await p.waitForTimeout(100);
 ok(await p.evaluate(()=>window.pdTest.elems().pieces.every(e=>e.statut==='accepte'||!!e.statut&&e.statut!=='non_verifie'||(e.polygone_cm==null&&e.poly_norm==null)))&&n0===0,'« Tout accepter » en en-tête de catégorie');
 const one=await p.evaluate(()=>{ const e=window.pdTest.elems().past[0]; return e.cle; }); await p.click('#pdPage [data-a="ok"][data-id="past|'+one+'"]'); await p.waitForTimeout(100);
 ok(await p.evaluate(c=>window.pdTest.elems().past.filter(x=>x.cle===c)[0].statut==='accepte',one),'case d’acceptation par ligne');
 await p.click('#pdPage [data-a="ok"][data-id="past|'+one+'"]'); await p.waitForTimeout(100); ok(await p.evaluate(c=>window.pdTest.elems().past.filter(x=>x.cle===c)[0].statut!=='accepte',one),'décocher retire l’acceptation');
 ok(errs.length===0,'aucune erreur de page '+errs.join('|')); await p.close();
 /* dépôts en cours : tableau */
 ({p,errs}=await neuf(1100)); await p.evaluate(()=>{ window.pdOpen('PL1'); }); await p.click('#pdPage [data-a="fermer"]'); await p.evaluate(()=>window.depotsOuvrirListe()); await p.waitForTimeout(150);
 ok(await p.evaluate(()=>{ const t=document.querySelector('#depDlg table'); return !!t&&[].map.call(t.querySelectorAll('thead th'),x=>x.innerText.trim()).join('|')==='Plan|Devis lié|Étape|Dernière activité|Actions'; }),'« Dépôts en cours » : tableau');
 ok(errs.length===0,'aucune erreur de page (dépôts) '+errs.join('|')); await p.close();
 /* niveau du plan : lignes actives / inactives */
 ({p,errs}=await neuf(1100)); await p.evaluate(()=>{ state.niveaux=['RDC','R+1']; persist(); window.pdOpen('PL1'); }); await p.click('#pdPage tr[data-dt-id="FIN-T"] td:nth-child(3)'); await clic(p,'suite1'); await p.waitForTimeout(250);
 ok(await p.evaluate(()=>[].filter.call(document.querySelectorAll('#pdPage [data-a="ck"][data-k="l"]'),b=>b.getAttribute('aria-checked')==='true').map(b=>b.dataset.id).sort().join())==='G2,G3,G6','niveau reconnu : lignes du niveau précochées (G2, G3, G6)');
 ok(await p.evaluate(()=>/4 ligne\(s\) du niveau\s*RDC\s*sur 5/.test(document.getElementById('pdPage').innerText.replace(/\s+/g,' '))),'indicateur « 4 ligne(s) du niveau RDC »');
 ok(await p.evaluate(()=>document.querySelector('#pdPage tr[data-dt-id="G4"]').classList.contains('dtDim')&&!document.querySelector('#pdPage tr[data-dt-id="G2"]').classList.contains('dtDim')&&!document.querySelector('#pdPage tr[data-dt-id="G1"]').classList.contains('dtDim')),'ligne d’un autre niveau : inactive ; ligne du niveau et ligne sans niveau : actives');
 ok(await p.evaluate(()=>!document.querySelector('#pdPage [data-a="ck"][data-id="G4"]').disabled),'la case d’une ligne inactive reste cochable');
 await p.click('#pdPage [data-a="ck"][data-id="G4"]'); ok(await ck(p,'G4')==='true'&&await p.evaluate(()=>!document.querySelector('#pdPage tr[data-dt-id="G4"]').classList.contains('dtDim')),'ligne inactive cochée à la main : devient normale');
 await p.click('#pdPage [data-a="ck"][data-id="G4"]'); await clic(p,'solo'); ok(await p.evaluate(()=>!document.querySelector('#pdPage tr[data-dt-id="G4"]')&&!!document.querySelector('#pdPage tr[data-dt-id="G2"]')),'filtre : seulement les lignes du niveau');
 await p.click('#pdPage [data-a="ck"][data-id="G2"]'); await p.click('#pdPage [data-a="solo"]'); ok(await p.evaluate(()=>!!document.querySelector('#pdPage tr[data-dt-id="G4"]')),'filtre retiré : toutes les lignes reviennent');
 ok(errs.length===0,'aucune erreur de page (niveau) '+errs.join('|')); await p.close();
 ({p,errs}=await neuf(1100)); await p.evaluate(()=>{ state.niveaux=['RDC','R+1']; state.plans[0].niveau=''; state.plans[0].nom='Plan chauffage R+1'; persist(); window.pdOpen('PL1'); }); await p.click('#pdPage tr[data-dt-id="FIN-T"] td:nth-child(3)'); await clic(p,'suite1'); await p.waitForTimeout(250);
 ok(await ck(p,'G4')==='true'&&await ck(p,'G2')==='false','niveau lu dans le nom du plan (R+1) : ses lignes précochées');
 await p.close();
 ({p,errs}=await neuf(1100)); await p.evaluate(()=>{ state.plans[0].niveau=''; state.plans[0].nom='Plan chauffage'; persist(); window.pdOpen('PL1'); }); await p.click('#pdPage tr[data-dt-id="FIN-T"] td:nth-child(3)'); await clic(p,'suite1'); await p.waitForTimeout(250);
 ok(await p.evaluate(()=>!document.querySelector('#pdPage tr.dtDim')&&!document.querySelector('#pdPage [data-a="solo"]')&&![].some.call(document.querySelectorAll('#pdPage [data-a="ck"][data-k="l"]'),b=>b.getAttribute('aria-checked')==='true')),'niveau absent : aucune ligne inactive, aucun filtre, rien de précoché');
 await p.close();
 /* mobile 390 : défilement horizontal dans le tableau seulement */
 for(const w of [360,390,820]){ ({p,errs}=await neuf(w,800)); await p.evaluate(()=>window.pdOpen('PL1')); await p.click('#pdPage tr[data-dt-id="FIN-T"] td:nth-child(3)'); await clic(p,'suite1'); await p.waitForTimeout(200);
  const m=await p.evaluate(()=>{ const r=document.getElementById('pdPage'), wr=r.querySelector('.dtWrap'); return {page:r.scrollWidth>r.clientWidth+1,main:r.querySelector('.pdMain').scrollWidth>r.querySelector('.pdMain').clientWidth+1,wrap:wr.scrollWidth>wr.clientWidth,first:getComputedStyle(r.querySelector('tbody .dtSel')).position}; });
  ok(!m.page&&!m.main&&(w>=820||m.wrap)&&m.first==='sticky','largeur '+w+' : page sans défilement horizontal, tableau défilant, case figée '+JSON.stringify(m));
  if(CAPT) await p.screenshot({path:CAPT+'/TP-'+w+'.png'}); await p.close(); }
 await b.close(); console.log(n+' tests, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
