/* Association devis ↔ plans : liens dans les deux sens, relance, document remplacé, avancement qui remonte, propositions par les noms. Lancer : node tests/association.test.js
   Lit les scripts <script id="sitJs"> et <script id="assocJs"> de index.html, sans navigateur. */
const fs=require('fs'),path=require('path');
const h=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
function bloc(id){ const i=h.indexOf('<script id="'+id+'">'),j=h.indexOf('</script>',i); return h.slice(i+('<script id="'+id+'">').length,j); }
global.window={}; new Function(bloc('sitJs'))(); new Function(bloc('assocJs'))();
const A=window.assocEng;
let bad=0; const ok=(c,n)=>{ console.log((c?'OK  ':'FAIL')+' '+n); if(!c){ bad++; process.exitCode=1; } };
const T={T1:0,T2:0,T3:0,T4:0,T5:0}; const pctOf=id=>(id in T)?T[id]:null;
const devis=()=>({id:'D1',titre:'Chauffage',lignes:[
 {id:'L1',libelle:'Échangeur à plaques',niveau:'',titre:'Production',sousTitre:'Local technique',prestation:'Échangeur',montant:'3000',liens:[]},
 {id:'L2',libelle:'Radiateur acier 600x1000',niveau:'RDC',titre:'Distribution',sousTitre:'Émission',prestation:'Radiateurs',qte:'4',pu:'250',liens:[]},
 {id:'L3',libelle:'Distribution hydraulique',niveau:'RDC',titre:'Distribution',sousTitre:'Émission',prestation:'Réseau',montant:'1000',liens:[]},
 {id:'L4',libelle:'Ligne contestée',niveau:'RDC',titre:'Distribution',sousTitre:'Émission',montant:'500',conteste:true,liens:[]}]});
let d=devis();
/* liens dans les deux sens, sans doublon */
ok(A.lier(d.lignes[0],'T1')&&!A.lier(d.lignes[0],'T1'),'un lien se crée une fois');
ok(A.lier(d.lignes[0],'T2')&&d.lignes[0].liens.length===2,'une ligne peut avoir plusieurs ouvrages');
ok(A.lier(d.lignes[1],'T2'),'un ouvrage peut avoir plusieurs lignes');
ok(A.lignesDeOuvrage([d],'T2').length===2,'depuis l’ouvrage : ses deux lignes');
ok(!A.lier(d.lignes[3],'T3')&&d.lignes[3].liens.length===0,'ligne contestée : jamais liée');
ok(A.delier(d.lignes[0],'T2')&&d.lignes[0].liens.length===1&&d.lignes[1].liens.length===1,'un clic défait un seul lien');
/* avancement : 100 % et 75 % */
d=devis(); T.T1=100; T.T2=75; T.T3=0;
A.lier(d.lignes[0],'T1'); A.lier(d.lignes[1],'T2'); A.lier(d.lignes[2],'T3');
const av=A.avancement(d,pctOf);
ok(window.sitEng.lignePct(d.lignes[0],pctOf).pct===100&&window.sitEng.lignePct(d.lignes[1],pctOf).pct===75,'ouvrage 100 % → ligne 100 %, ouvrage 75 % → ligne 75 %');
const sans=av.noeuds.filter(n=>n.nom==='Production')[0], rdc=av.noeuds.filter(n=>n.nom==='RDC')[0], emis=rdc.enfants[0].enfants[0];
ok(sans.pct===100,'pièce sans niveau (échangeur) à 100 %');
ok(rdc.n===2&&emis.nom==='Émission'&&emis.pct===(window.sitEng.r2((1000*75+1000*0)/2000))&&rdc.pct===37.5,'pièce = moyenne pondérée par le montant (contestée exclue) : 37,5 %');
ok(av.pct===(window.sitEng.r2((3000*100+2000*37.5)/5000))||Math.abs(av.pct-75)<0.01,'devis = total pondéré');
const dS=Object.assign(devis(),{moyenne:'simple'}); dS.lignes.forEach((l,i)=>{ if(i<3) A.lier(l,['T1','T2','T3'][i]); });
const avS=A.avancement(dS,pctOf); ok(avS.pondere===false&&avS.noeuds.filter(n=>n.nom==='RDC')[0].pct===37.5&&avS.pct===68.75,'moyenne simple : moyenne des pièces (100 et 37,5)');
const L0=A.avancement(Object.assign(devis(),{}),pctOf); ok(L0.pct===0,'rien lié et rien pointé : 0 %, rien d’inventé');
/* pièce du projet : avancement */
const asso={pieces:{D1:{'RDC|Émission':'Z1'}}}; /* ancienne clé niveau|groupe : traduite en clé de l'arbre */
ok(A.avancementPiece([d],asso,'Z1',pctOf)===37.5&&A.avancementPiece([d],asso,'ZX',pctOf)===null,'avancement de la pièce rattachée, rien si aucun groupe rattaché');
/* propositions par les noms */
const taches=[{id:'T1',nom:'Échangeur chaufferie',niveau:'',piece:'Local technique'},{id:'T2',nom:'Radiateur chambre 1',niveau:'RDC',piece:'Chambre 1'},{id:'T3',nom:'Radiateur salon',niveau:'R+1',piece:'Salon'},{id:'T4',nom:'Peinture murs',niveau:'RDC',piece:''}];
let d2=devis(); let pr=A.proposer([d2],taches,{});
const pl=pr.filter(p=>p.ligneId==='L1')[0], pr2=pr.filter(p=>p.ligneId==='L2')[0];
ok(pl&&pl.tids.join()==='T1','échangeur ↔ échangeur chaufferie');
ok(pr2&&pr2.tids.join()==='T2','radiateur RDC ↔ radiateur du RDC seulement (R+1 écarté)');
ok(!pr.some(p=>p.ligneId==='L4'),'ligne contestée : aucune proposition');
ok(pr.every(p=>p.source==='noms'&&p.confiance),'chaque proposition porte sa confiance');
/* relance : le déjà lié ne bouge pas, seul le nouveau est proposé */
A.lier(d2.lignes[0],'T1');
const pr3=A.proposer([d2],taches,{});
ok(!pr3.some(p=>p.ligneId==='L1'&&p.tids.includes('T1')),'lien existant non reproposé');
ok(d2.lignes[0].liens.length===1,'les liens existants ne bougent pas');
ok(pr3.some(p=>p.ligneId==='L2'),'le nouveau reste à associer');
/* document remplacé : à revoir, jamais supprimé */
const ancien=devis(); A.lier(ancien.lignes[1],'T2'); const nouveau=devis(); nouveau.lignes.forEach((l,i)=>{ l.id='N'+i; });
ok(A.remplacerDevis(ancien,nouveau)===1&&nouveau.lignes[1].liens[0].revoir===true&&ancien.lignes[1].liens.length===1&&!ancien.lignes[1].liens[0].revoir,'devis remplacé : lien repris « à revoir », ancien intact');
ok(A.aRevoir(nouveau.lignes[1].liens[0],()=>true)&&!A.aRevoir({tid:'T2'},()=>true)&&A.aRevoir({tid:'T9'},id=>id==='T2'),'à revoir : marqué, ou ouvrage disparu');
ok(A.confirmer(nouveau.lignes[1],'T2')&&!nouveau.lignes[1].liens[0].revoir,'l’utilisateur confirme : le lien n’est plus à revoir');
const d3=devis(); A.lier(d3.lignes[0],'T1'); ok(A.marquerRevoir(d3,['T1'])===1&&d3.lignes[0].liens.length===1,'plan remplacé : liens marqués, jamais supprimés');
/* IA : identifiants inconnus écartés, lecture et corps */
const corps=A.corpsIA([devis()],taches,{niveaux:{}});
ok(corps.mode==='association_devis'&&corps.lignes.length===3&&corps.ouvrages.length===4,'corps IA : lignes non contestées, ouvrages libres');
const lu=A.lireIA([devis()],{associations:[{ligne_id:'L1',ouvrage_ids:['T1'],confiance:'haute',raison:'x'},{ligne_id:'XX',ouvrage_ids:['T1']},{ligne_id:'L2',ouvrage_ids:[]}]});
ok(lu.length===1&&lu[0].source==='ia','lecture IA : ligne inconnue ou vide écartée');
console.log(bad?bad+' echec(s)':'tous verts');
