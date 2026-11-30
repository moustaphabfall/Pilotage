/* Consultations : documents à fournir, comparatif, import de lignes, ouvrages liés (sans doublon), historique des pointages, projection. Lancer : node tests/consultation.test.js
   Lit les scripts <script id="sitJs"> et <script id="consJs"> de index.html, sans navigateur. */
const fs=require('fs'),path=require('path');
const h=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const get=id=>{const i=h.indexOf('<script id="'+id+'">'),j=h.indexOf('</script>',i);return h.slice(i+('<script id="'+id+'">').length,j);};
global.window={};new Function(get('sitJs'))();new Function(get('consJs'))();const C=window.consEng,S=window.sitEng;
let bad=0;const ok=(c,n)=>{console.log((c?'OK  ':'FAIL')+' '+n);if(!c){bad++;process.exitCode=1;}};
/* documents */
const d1={id:'D1',societe:'Alpha',montant:1000,docs:C.docsInit()};
ok(d1.docs.length===7&&d1.docs[0].label==='Devis détaillé','liste de documents par défaut (7)');
ok(C.docsEtat(d1).complet===false&&C.docsEtat(d1).manquants.length===7,'dossier incomplet au départ');
ok(C.docEtat(d1.docs[0])==='manquant','document manquant');d1.docs[0].demandeLe='2026-11-01';ok(C.docEtat(d1.docs[0])==='demande','document demandé');
d1.docs.forEach(x=>{x.file={name:'a.pdf',src:'data:x'};});ok(C.docsEtat(d1).complet&&C.docEtat(d1.docs[0])==='recu','tous reçus : dossier complet');
const d2={id:'D2',societe:'Beta',montant:1200,docs:C.docsInit(['Kbis'])};ok(d2.docs.length===8,'liste extensible');
const msg=C.messageManquants(d2,{titre:'Cloisons',lot:'Plâtrerie'},'Awa');ok(/Cloisons/.test(msg)&&/Assurance décennale/.test(msg)&&/Kbis/.test(msg)&&/Awa/.test(msg),'message des documents manquants');ok(C.messageManquants(d1,{},'')==='','pas de message si dossier complet');
ok(!/obligatoire|légal|\bloi\b/i.test(msg),'aucune obligation légale affirmée');
/* comparatif */
const cp=C.comparatif([d1,d2,{id:'D3',societe:'Gamma',montant:0,docs:[]}]);
ok(cp[0].moinsDisant&&cp[0].ecart===0&&cp[1].ecart===200&&cp[1].ecartPct===20&&cp[2].ecart===null,'comparatif : écart au moins-disant, devis sans montant exclu');
/* import */
let r=C.parseLignes('Code\tDésignation\tQuantité\tUnité\tPrix unitaire\nCL1\tCloison 72/48\t10\tm2\t45,50\nPE1\tPeinture\t20\tm2\t12\n\n');
ok(r.lignes.length===2&&r.lignes[0].pu==='45,50'&&r.lignes[1].code==='PE1'&&S.montantLigne(r.lignes[0])===455,'import collé depuis Excel (tabulation)');
r=C.parseLignes('code;designation;qte;unite;pu\nA1;"Dalle; béton";5;m3;100\n;;;;');ok(r.lignes.length===1&&r.lignes[0].libelle==='Dalle; béton'&&r.ignorees===1,'import CSV avec guillemets, ligne vide ignorée');
r=C.parseLignes('X1,Porte,2,u,300');ok(r.lignes.length===1&&r.lignes[0].qte==='2','import sans en-tête (code, désignation, quantité, unité, prix)');
r=C.parseLignes('code;libelle;qte;pu\nA;Truc;abc;xyz');ok(r.lignes[0].qte===''&&r.lignes[0].pu==='','valeurs non numériques : rien d’inventé');
/* ouvrages liés, sans doublon */
const dv={id:'DV',lignes:[{id:'L1',code:'CL1',libelle:'Cloison',liens:[]},{id:'L2',code:'',libelle:'Peinture',liens:[{tid:'T-EX'}]},{id:'L3',code:'DI',libelle:'Divers',liens:[]}]};
const taches=[{id:'T-EX',quoi:'Existant'}];
let pl=C.planOuvrages(dv,taches);ok(pl.creer.length===2&&pl.creer[0].quoi==='CL1 · Cloison'&&pl.maj.length===0,'un ouvrage par ligne sans lien (la ligne déjà liée est laissée)');
pl.creer.forEach((c,i)=>{const t={id:'T-N'+i,quoi:c.quoi,consultationRef:{devisId:'DV',ligneId:c.ligneId}};taches.push(t);dv.lignes.find(l=>l.id===c.ligneId).liens=[{tid:t.id,poids:1}];});
pl=C.planOuvrages(dv,taches);ok(pl.creer.length===0&&pl.maj.length===0,'deuxième passage : aucun doublon');
dv.lignes[0].libelle='Cloison 98/48';pl=C.planOuvrages(dv,taches);ok(pl.maj.length===1&&pl.maj[0].quoi==='CL1 · Cloison 98/48','modification propre : le nom suit la ligne');
/* historique */
const hist=[];const T=[{id:'a',__p:0},{id:'b',__p:0}];
ok(C.snap(hist,T,'2026-11-01')===2&&hist.length===2,'historique : première trace des ouvrages');
ok(C.snap(hist,T,'2026-11-02')===0&&hist.length===2,'pas de trace sans changement');
T[0].__p=50;C.snap(hist,T,'2026-11-02');ok(hist.length===3&&hist[2].d==='2026-11-02'&&hist[2].p===50,'trace à chaque changement');
T[0].__p=60;C.snap(hist,T,'2026-11-02');ok(hist.length===3&&hist[2].p===60,'même jour : la valeur du jour est mise à jour');
/* projection */
const pn={};const pctNow=id=>(id in pn)?pn[id]:null;
const dev={id:'D',societe:'Alpha',debut:'',fin:'',lignes:[{id:'A',code:'A',libelle:'Gros',montant:'1000',liens:[{tid:'t1',poids:1}]},{id:'B',code:'B',libelle:'Fin',montant:'1000',liens:[],pctManuel:'10'}]};
pn.t1=40;
const H=[{d:'2026-11-10',t:'t1',p:0},{d:'2026-11-20',t:'t1',p:20},{d:'2026-11-28',t:'t1',p:40}];
let pj=C.projDevis(dev,{today:'2026-11-28',cible:'2026-11-30',hist:H,pctNow,fenetre:14});
const lA=pj.lignes[0];ok(lA.methode==='observe'&&lA.pctNow===40,'avec historique : méthode rythme observé');
const rate=(40-20)/8;ok(Math.abs(lA.pctProj-(40+rate*2))<0.01,'projection = actuel + rythme × jours (45 %) : '+lA.pctProj);
ok(pj.lignes[1].methode==='impossible'&&pj.lignes[1].pctProj===null,'ligne pointée à la main : projection impossible, valeur actuelle gardée');
ok(pj.methode==='mixte'&&pj.acquis===500&&pj.projete===550,'devis : acquis 500 €, projeté 550 € (la ligne manuelle reste à 10 %)');
pj=C.projDevis(dev,{today:'2026-11-28',cible:'2026-12-31',hist:H,pctNow,fenetre:14});ok(pj.lignes[0].pctProj===Math.min(100,40+rate*33)&&pj.lignes[0].pctProj<=100,'date modifiée : projection plus loin, jamais au-dessus de 100 %');
pj=C.projDevis(dev,{today:'2026-11-28',cible:'2027-06-30',hist:H,pctNow,fenetre:14});ok(pj.lignes[0].pctProj===100,'très loin : plafonné à 100 %');
const devF=Object.assign({},dev,{fin:'2026-12-04'});pj=C.projDevis(devF,{today:'2026-11-28',cible:'2026-12-31',hist:H,pctNow,fenetre:14});ok(Math.abs(pj.lignes[0].pctProj-(40+rate*6))<0.01&&pj.lignes[0].plafonne,'borné par la date de fin prévue');
pj=C.projDevis(dev,{today:'2026-11-28',cible:'2026-11-30',hist:[],pctNow,fenetre:14});ok(pj.lignes[0].methode==='impossible'&&pj.methode==='impossible'&&pj.prochaineSituation===null,'sans historique : projection impossible, rien d’inventé');
const devP=Object.assign({},dev,{debut:'2026-11-01',fin:'2026-12-01'});pj=C.projDevis(devP,{today:'2026-11-28',cible:'2026-11-30',hist:[],pctNow,fenetre:14});ok(pj.lignes[0].methode==='plan'&&Math.abs(pj.lignes[0].pctProj-Math.max(40,29/30*100))<0.01,'sans historique mais début/fin saisis : rythme prévu linéaire');
pj=C.projDevis(dev,{today:'2026-11-28',cible:'2026-11-30',hist:[{d:'2026-11-28',t:'t1',p:40}],pctNow,fenetre:14});ok(pj.methode==='impossible','un seul pointage : impossible');
const Hs=[{d:'2026-11-10',t:'t1',p:40},{d:'2026-11-20',t:'t1',p:40}];pj=C.projDevis(dev,{today:'2026-11-28',cible:'2026-11-30',hist:Hs,pctNow,fenetre:14});ok(pj.lignes[0].methode==='observe'&&pj.lignes[0].pctProj===40,'aucun avancement observé : on garde la valeur actuelle');
pj=C.projDevis(dev,{today:'2026-11-28',cible:'2026-11-20',hist:H,pctNow,fenetre:14});ok(pj.lignes[0].methode==='passe'&&pj.lignes[0].pctProj===20,'date passée : valeur relevée à cette date');
ok(C.finMois('2026-11-28')==='2026-11-30'&&C.finMois('2026-02-03')==='2026-02-28'&&C.finMois('2028-02-03')==='2028-02-29','fin du mois par défaut');
/* prochaine situation */
const derniere=S.creer(dev,[],id=>id==='t1'?20:null,{});derniere.statut='validee';
const dv2={id:'D',societe:'Alpha',debut:'',fin:'',lignes:dev.lignes};
pj=C.projDevis(dv2,{today:'2026-11-28',cible:'2026-11-30',hist:H,pctNow,fenetre:14,derniere});
ok(pj.prochaineSituation===r2(pj.projete-derniere.totaux.cumulHT),'prochaine situation = projeté - cumul de la dernière situation validée : '+pj.prochaineSituation);
function r2(x){return Math.round(x*100)/100;}
/* total et export */
const t=C.somme([pj,pj]);ok(t.total===4000&&t.acquis===1000,'total sur plusieurs devis');
pj.devis=dv2;const csv=C.csvProjection([pj],'2026-11-30','2026-11-28');ok(/^﻿"Projection \(estimation\)"/.test(csv)&&/Prochaine situation projetée/.test(csv)&&/"550,00"/.test(csv),'export CSV (estimation, virgule décimale)');
ok(!/livre|page \d|classeur/i.test(JSON.stringify(C.METHODE)),'méthode expliquée sans source citée');
console.log(bad?bad+' échec(s)':'tous verts');
