/* Devis sous-traitant ↔ ouvrages du plan par ensembles : ouvrageIds, statuts (quantité du devis contre NOMBRE d'ouvrages, jamais de fusion), lignes globales multi-niveaux, propositions de devis pour un plan. Lancer : node tests/achats.test.js
   Lit les scripts sitJs, assocJs et achatsJs de index.html, sans navigateur. */
const fs=require('fs'),path=require('path');
const h=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
function bloc(id){ const i=h.indexOf('<script id="'+id+'">'),j=h.indexOf('</script>',i); return h.slice(i+('<script id="'+id+'">').length,j); }
global.window={}; new Function(bloc('sitJs'))(); new Function(bloc('assocJs'))(); new Function(bloc('achatsJs'))();
const A=window.assocEng, X=window.achatsEng;
let bad=0; const ok=(c,n)=>{ console.log((c?'OK  ':'FAIL')+' '+n); if(!c){ bad++; process.exitCode=1; } };
const L=(id,lib,qte,x)=>Object.assign({id,libelle:lib,qte:qte==null?'':String(qte),unite:'u',pu:'100',liens:[],niveau:'RDC',titre:'Distribution',sousTitre:'Émission'},x||{});
const O=(id,nom,x)=>Object.assign({id,nom,niveau:'RDC',famille:'',lot:'',piece:''},x||{});
const D=lignes=>({id:'D1',titre:'Chauffage',lignes});
ok(JSON.stringify(X.STATUTS)===JSON.stringify(['Conforme','À compléter','Hors devis','À vérifier','Non localisé']),'cinq statuts, plus de « Sans objet »');
let l=L('L1','Radiateur acier 600x1000',4);
A.lier(l,'T1'); A.lier(l,'T2');
ok(JSON.stringify(l.ouvrageIds)==='["T1","T2"]','ouvrageIds = ensemble des ouvrages liés');
A.delier(l,'T1'); ok(JSON.stringify(l.ouvrageIds)==='["T2"]','un lien défait sort de l’ensemble');
const di=D([L('I1','Radiateur',2,{ouvrageIds:['T1','T9']}),L('I2','Autre',1,{ouvrageIds:['T1']})]); delete di.lignes[0].liens; di.lignes[1].liens=[];
ok(X.integrer(di,id=>id==='T1')===1&&di.lignes[0].liens.length===1&&di.lignes[0].liens[0].revoir===true,'ouvrageIds importé : lien « à revoir », ouvrage inconnu écarté');
ok(di.lignes[1].liens.length===0,'ouvrageIds périmé ne ressuscite jamais un lien');
/* quantités = nombre d'ouvrages */
const T=['T1','T2','T3','T4','T5'].map(i=>O(i,'Radiateur '+i,{longueur_m:30,surface:12,quantite:99}));
const ens=(id,lib,q,tids,x)=>{ const z=L(id,lib,q,x); tids.forEach(t=>A.lier(z,t)); return z; };
let d,R; const par=id=>R.lignes.filter(x=>x.ligne.id===id)[0];
d=D([ens('E1','Radiateurs',4,['T1','T2','T3','T4'])]); R=X.rapprocher([d],T,{});
ok(par('E1').statut==='Conforme'&&par('E1').qteDevis===4&&par('E1').qtePlan===4,'4 contre 4 ouvrages : Conforme, côte à côte');
ok(par('E1').base===undefined&&par('E1').qtePlan===4,'longueur, surface et quantité saisie des ouvrages ignorées : seul le nombre compte');
d=D([ens('E1','Radiateurs',3,['T1','T2','T3','T4'])]); R=X.rapprocher([d],T,{});
ok(par('E1').statut==='À compléter'&&d.lignes[0].qte==='3','4 ouvrages pour 3 au devis : À compléter, devis intact');
d=D([ens('E1','Radiateurs',6,['T1','T2'])]); R=X.rapprocher([d],T,{}); ok(par('E1').statut==='À vérifier','devis 6 pour 2 ouvrages : À vérifier');
d=D([ens('E1','Radiateurs',20,['T1','T2','T3','T4','T5'].concat([]))]); R=X.rapprocher([d],T,{tol:50}); ok(par('E1').statut==='À vérifier','écart trop grand même à 50 %');
d=D([ens('E1','Radiateurs',10,['T1','T2','T3','T4','T5','T6'].slice(0,5))]); R=X.rapprocher([d],T,{tol:50}); ok(par('E1').statut==='Conforme','5 pour 10 avec 50 % : Conforme');
d=D([ens('E1','Radiateurs',21,Array.from({length:20},(_,i)=>'U'+i))]); const T20=Array.from({length:20},(_,i)=>O('U'+i,'R'+i)); R=X.rapprocher([d],T20,{}); ok(par('E1').statut==='Conforme','20 pour 21 : dans la tolérance par défaut');
R=X.rapprocher([d],T20,{tol:0}); ok(par('E1').statut==='À vérifier','tolérance 0 : À vérifier');
ok(X.tolOk(99)===X.TOL_DEF&&X.tolOk(-1)===X.TOL_DEF&&X.tolOk('x')===X.TOL_DEF&&X.tolOk(0)===0,'une seule tolérance, bornes 0 à 50, sinon valeur par défaut');
d=D([L('S1','Dépose',1),ens('S4','Radiateurs',2,['T1','T2']),L('S5','Sans quantité',null,{liens:[{tid:'T5'}]}),L('S3','Contestée',1,{conteste:true})]); R=X.rapprocher([d],T,{});
ok(par('S1').statut==='Non localisé','ligne sans ouvrage : Non localisé');
ok(par('S5').statut==='À vérifier','ligne sans quantité : À vérifier');
ok(!par('S3'),'ligne contestée : laissée de côté, jamais un statut');
ok(R.hors.map(t=>t.id).join()==='T3,T4'&&R.compte['Hors devis']===2,'ouvrages sans ligne : Hors devis');
R=X.rapprocher([d],T,{perimetre:t=>t.id!=='T4'}); ok(R.hors.length===1,'Hors devis limité au périmètre');
d=D([ens('P1','Radiateur',1,['T1']),ens('P2','Robinet',1,['T1'])]); R=X.rapprocher([d],T,{});
ok(par('P1').statut==='À vérifier'&&par('P2').partage===true&&R.hors.every(t=>t.id!=='T1'),'un ouvrage sur deux lignes : à vérifier, jamais Hors devis');
const d2=D([ens('Q1','Radiateur',1,['T1'])]); d2.id='D2'; const d3=D([ens('Q2','Radiateur',1,['T2'])]); d3.id='D3';
R=X.rapprocher([d2,d3],T,{}); ok(R.lignes.every(x=>x.statut==='Conforme'),'deux devis : le partage ne compte que dans un même devis');
d=D([L('H1','Radiateurs',2)]); const nd=A.arbre(d).items.filter(it=>it.n)[0].n; A.lierNoeud(d,nd.cle,'T1'); A.lierNoeud(d,nd.cle,'T2'); R=X.rapprocher([d],T,{}); ok(par('H1').herite===true&&par('H1').ids.length===2&&par('H1').statut==='Conforme','ouvrages hérités de la pièce');
/* une ligne porte des ouvrages de plusieurs niveaux et bâtiments */
const TM=[O('M1','Radiateur chambre',{niveau:'RDC',batiment:'A'}),O('M2','Radiateur chambre',{niveau:'R+1',batiment:'A'}),O('M3','Radiateur chambre',{niveau:'R+1',batiment:'B'})];
d=D([ens('M',' Radiateur',3,['M1','M2','M3'],{niveau:''})]); R=X.rapprocher([d],TM,{}); ok(par('M').statut==='Conforme'&&par('M').ids.length===3,'une ligne, trois ouvrages de deux niveaux et deux bâtiments : Conforme');
/* propositions */
const TP=[O('A1','Radiateur acier 600x1000',{famille:'Radiateurs',lot:'Chauffage'}),O('A2','Radiateur acier 600x1000',{famille:'Radiateurs',lot:'Chauffage'}),O('A3','Radiateur acier 600x1000',{famille:'Radiateurs',lot:'Chauffage',niveau:'R+1'}),O('A4','Radiateur acier 600x600',{famille:'Radiateurs',lot:'Chauffage'}),O('A5','Radiateur acier 600x1000',{famille:'Radiateurs',lot:'Plomberie'}),O('A6','Tube multicouche DN20',{famille:'Réseau',lot:'Chauffage'})];
d=D([L('R1','Radiateur acier 600x1000',4,{lot:'Chauffage'}),L('R2','Ligne sans équivalent XYZ',1)]);
const P=X.proposerEnsembles([d],TP,{});
ok(P.length===1&&P[0].ligneId==='R1'&&P[0].tids.join()==='A1,A2','ensemble proposé : même famille, lot, niveau indiqué, dimensions');
ok(P[0].statut==='a_valider'&&d.lignes[0].liens.length===0,'proposition à valider, aucun lien posé');
const G=D([L('R1','Radiateur acier 600x1000',4,{lot:'Chauffage',niveau:'',titre:'',sousTitre:''})]);
ok(X.proposerEnsembles([G],TP,{})[0].tids.join()==='A1,A2,A3','ligne globale (sans niveau) : ouvrages de tous les niveaux');
A.lier(d.lignes[0],'A1'); ok(X.proposerEnsembles([d],TP,{})[0].tids.join()==='A2','relance : seul le nouveau est proposé');
ok(X.proposerEnsembles([D([L('C1','Radiateur acier 600x1000',1,{conteste:true})])],TP,{}).length===0,'ligne contestée : jamais proposée');
/* devis proposés pour un plan déposé */
const dA=D([L('R1','Radiateur acier 600x1000',4)]); dA.id='DA'; dA.societe='Chauffage Dupont';
const dB=D([L('B1','Peinture murs blancs',100)]); dB.id='DB'; dB.societe='Peintre Martin';
const PD=X.proposerDevis({id:'PL1',nom:'Plan RDC',lot:'Chauffage'},[dB,dA],TP,{lotsDe:d=>d.id==='DA'?['Chauffage']:['Peinture']});
ok(PD.length===1&&PD[0].devisId==='DA'&&PD[0].lot===true,'devis du bon lot et aux lignes retrouvées : proposé ; l’autre : écarté');
ok(X.proposerDevis({id:'PL1',nom:'Plan',lot:''},[dA],TP,{}).length===1,'plan sans lot : proposé par les lignes retrouvées');
console.log(bad?('\n'+bad+' échec(s)'):'\nTout est vert.');
