/* Lecture du devis par l'IA et page « Validons le devis » : nettoyage de la réponse, parcours du plus gros au plus petit, cases à cocher, lignes modifiées, récapitulatif, devis du module Finance (lit <script id="devLecJs"> et <script id="sitJs"> de index.html, sans navigateur).
   Lancer : node tests/devis-validation.test.js */
const fs=require('fs'), vm=require('vm'), path=require('path'), assert=require('assert');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
function script(id){ const m=new RegExp('<script id="'+id+'">([\\s\\S]*?)<\\/script>').exec(html); if(!m){ console.error('script '+id+' introuvable'); process.exit(1); } return m[1]; }
const sb={console}; sb.window=sb; vm.createContext(sb); vm.runInContext(script('devLecJs'),sb,{timeout:3000}); vm.runInContext(script('sitJs'),sb,{timeout:3000});
const D=sb.DevisLecture, S=sb.sitEng, {lecture,L}=require('./devis-fixture.js'); let n=0, bad=0;
function t(nom,fn){ n++; try{ fn(); }catch(e){ bad++; console.error('ECHEC : '+nom+' -> '+(e&&e.message)); } }
const clone=o=>JSON.parse(JSON.stringify(o)); const same=(a,b)=>assert.strictEqual(JSON.stringify(a),JSON.stringify(b));
const nm=()=>D.normaliser(clone(lecture));
const brouillon=()=>({id:'B1',source:{docId:'G1',nom:'devis.pdf'},devis:nm().devis,etat:D.etatVide()});
/* ---- nettoyage de la réponse ---- */
t('devis reconnu : treize lignes, entreprise et titre',()=>{ const r=nm(); assert(r.ok&&r.estDevis==='oui'); assert.strictEqual(r.devis.lignes.length,13); assert.strictEqual(r.devis.entreprise,'Chauffage Dupont'); assert.strictEqual(r.devis.titre,'Production'); });
t('ligne sans aucun chiffre : à confirmer, jamais de zéro inventé',()=>{ const l=nm().devis.lignes[2]; assert(l.aConfirmer&&l.qte===null&&l.pu===null&&l.montant===null); assert.strictEqual(D.montant({qte:l.qte,pu:l.pu,montant:l.montant}),null); });
t('montant écrit qui ne colle pas à quantité x prix : à confirmer',()=>{ const x=clone(lecture); x.devis.lignes[0].montant=9999; const l=D.normaliser(x).devis.lignes[0]; assert(l.aConfirmer&&/ne correspond pas/.test(l.note)); });
t('ligne marquée incertaine par l’agent : à confirmer',()=>{ assert(nm().devis.lignes[12].aConfirmer); });
t('ligne sans désignation ignorée, texte nettoyé',()=>{ const x=clone(lecture); x.devis.lignes.push({designation:'   '},{designation:'<b>Piège</b>\u0000'}); const r=D.normaliser(x); assert.strictEqual(r.devis.lignes.length,14); assert(!/[<>]/.test(r.devis.lignes[13].designation)); });
t('nombres à la française lus',()=>{ assert.strictEqual(D.num('1 234,50'),1234.5); assert.strictEqual(D.num('abc'),null); assert.strictEqual(D.num(''),null); assert.strictEqual(D.num(null),null); });
t('document qui n’est pas un devis : aucune structure',()=>{ const r=D.normaliser({est_devis:'non',raison:'Facture',message:'x'}); assert(r.ok&&r.estDevis==='non'&&r.devis===null); });
t('hésitation de l’agent conservée avec sa raison',()=>{ const x=clone(lecture); x.est_devis='incertain'; x.raison='Pas de prix unitaires.'; const r=D.normaliser(x); assert(r.ok&&r.estDevis==='incertain'&&r.raison==='Pas de prix unitaires.'&&r.devis); });
t('devis sans ligne : erreur claire',()=>{ const r=D.normaliser({est_devis:'oui',devis:{lignes:[]}}); assert(!r.ok&&/Aucune ligne/.test(r.erreur)); });
t('réponse vide ou incohérente : pas de plantage',()=>{ assert(D.normaliser(null).estDevis==='non'); assert(D.normaliser({est_devis:'peut-être'}).estDevis==='non'); });
t('total écrit différent de la somme des lignes : avertissement',()=>{ const x=clone(lecture); x.devis.totaux.total_ht=20000; assert(D.normaliser(x).avertissements.length===1); assert.strictEqual(nm().avertissements.length,0); });
t('titre manquant sur une ligne : reprend le titre du devis',()=>{ const x=clone(lecture); x.devis.lignes[0].titre=''; assert.strictEqual(D.normaliser(x).devis.lignes[0].titre,'Production'); });
/* ---- parcours ---- */
t('parcours : du plus gros au plus petit, niveau absent sauté',()=>{ const p=D.pas(nm().devis.lignes); const seq=p.map(s=>s.k+':'+s.nom); same(seq.slice(0,6),['bat:Bâtiment A','titre:Production','sous:Chaufferie','presta:Chaudière gaz','niv:RDC','titre:Distribution']); });
t('parcours : bâtiment 1, niveau 1, titre, sous-titre, prestation, puis niveau suivant',()=>{ const p=D.pas(nm().devis.lignes); const k=p.map(s=>s.k).join(' '); assert.strictEqual(k,'bat titre sous presta niv titre sous presta sous presta niv titre sous presta sous presta'); });
t('parcours : une prestation porte toutes ses lignes',()=>{ const p=D.pas(nm().devis.lignes), pr=p.filter(s=>s.k==='presta'); same(pr.map(s=>s.lignes.length),[3,2,3,3,2]); assert.strictEqual(pr.reduce((a,s)=>a+s.lignes.length,0),13); });
t('parcours : même nom de niveau dans deux bâtiments = deux étapes',()=>{ const x=clone(lecture); x.devis.lignes.push(L('Bâtiment B','RDC','Distribution','Émission','Radiateurs','Radiateur','u',2,100,200)); const p=D.pas(D.normaliser(x).devis.lignes); assert.strictEqual(p.filter(s=>s.k==='niv'&&s.nom==='RDC').length,2); assert.strictEqual(p.filter(s=>s.k==='bat').length,2); });
t('parcours : devis sans bâtiment ni niveau commence par le titre',()=>{ const x={est_devis:'oui',devis:{lot_ou_systeme:'Plomberie',lignes:[{designation:'Tube',quantite:1,prix_unitaire:10}]}}; const p=D.pas(D.normaliser(x).devis.lignes); same(p.map(s=>s.k),['titre','presta']); });
t('arbre de structure conservé',()=>{ const a=D.arbre(nm().devis); assert.strictEqual(a.length,1); same(a[0].enfants.map(x=>x.nom),['Production','RDC','R+1']); });
/* ---- état, cases, modifications ---- */
t('par défaut : tout est coché (d’accord), rien n’est modifié ni validé',()=>{ const b=brouillon(); const v=D.valeur(b.devis.lignes[0],b.etat); assert(v.ok&&!v.modifie); const r=D.recap(b.devis,b.etat); assert.strictEqual(r.passe,13); assert.strictEqual(r.valide+r.modifie+r.conteste,0); });
t('valider tout : lignes validées',()=>{ const b=brouillon(); D.pas(b.devis.lignes).filter(s=>s.k==='presta').forEach(s=>{ b.etat.dec[s.id]='valide'; }); const r=D.recap(b.devis,b.etat); assert.strictEqual(r.valide,13); assert.strictEqual(r.passe,0); });
t('case décochée : ligne contestée, gardée dans le devis',()=>{ const b=brouillon(); D.pas(b.devis.lignes).filter(s=>s.k==='presta').forEach(s=>{ b.etat.dec[s.id]='valide'; }); b.etat.lg.L4={ok:false}; const r=D.recap(b.devis,b.etat); assert.strictEqual(r.conteste,1); assert.strictEqual(r.valide,12); assert.strictEqual(r.total,13); });
t('contestée même si la prestation est passée',()=>{ const b=brouillon(); const pr=D.pas(b.devis.lignes).filter(s=>s.k==='presta')[0]; b.etat.dec[pr.id]='passe'; b.etat.lg.L1={ok:false}; const r=D.recap(b.devis,b.etat); assert.strictEqual(r.conteste,1); assert.strictEqual(r.passe,12); });
t('ligne modifiée repérée, montant recalculé',()=>{ const b=brouillon(); const pr=D.pas(b.devis.lignes).filter(s=>s.k==='presta')[2]; b.etat.dec[pr.id]='valide'; const id=pr.lignes[0]; b.etat.lg[id]={qte:'7'}; const l=b.devis.lignes.filter(x=>x.id===id)[0], v=D.valeur(l,b.etat); assert(v.modifie); assert.strictEqual(v.total,1470); assert.strictEqual(D.statut(l,b.etat,D.leafDe(D.pas(b.devis.lignes))),'modifie'); });
t('valeur remise comme l’original : plus modifiée',()=>{ const b=brouillon(); const l=b.devis.lignes[5]; b.etat.lg[l.id]={qte:'6,0',pu:'210'}; assert(!D.valeur(l,b.etat).modifie); b.etat.lg[l.id]={designation:l.designation+' '}; assert(D.valeur(l,b.etat).modifie); });
t('renommer un bâtiment, un niveau ou un titre change toutes ses lignes',()=>{ const b=brouillon(); const p=D.pas(b.devis.lignes); assert(D.renommer(b.devis,p.filter(s=>s.k==='niv'&&s.nom==='RDC')[0],'Rez-de-chaussée')); assert.strictEqual(b.devis.lignes.filter(l=>l.niv==='Rez-de-chaussée').length,5); assert(D.renommer(b.devis,p[0],'Bât. A')); assert(b.devis.lignes.every(l=>l.bat==='Bât. A')); assert(!D.renommer(b.devis,p[0],'  ')); });
t('compteur d’étapes stable après renommage',()=>{ const b=brouillon(); const a=D.pas(b.devis.lignes).length; D.renommer(b.devis,D.pas(b.devis.lignes)[1],'Production eau chaude'); assert.strictEqual(D.pas(b.devis.lignes).length,a); });
/* ---- devis du module Finance ---- */
t('devis Finance : type devis, société, lignes compatibles avec les situations',()=>{
  const b=brouillon(); D.pas(b.devis.lignes).filter(s=>s.k==='presta').forEach(s=>{ b.etat.dec[s.id]='valide'; }); b.etat.lg.L4={ok:false}; b.etat.lg.L6={qte:'7'};
  let k=0; const d=D.construire(b,{uid:p=>p+'-'+(++k),numero:3,today:'2026-11-30',lotsConnus:['Plomberie','production']});
  assert.strictEqual(d.type,'devis'); assert.strictEqual(d.societe,'Chauffage Dupont'); assert.strictEqual(d.numero,3); assert.strictEqual(d.lignes.length,13); assert.strictEqual(d.lot,'production'); assert.strictEqual(d.date,'2026-10-12');
  assert(d.lignes.every(l=>l.id&&Array.isArray(l.liens)&&'libelle' in l&&'qte' in l&&'pu' in l)); assert.strictEqual(S.totalDevis(d),d.montant);
  const c=d.lignes.filter(l=>l.conteste); assert.strictEqual(c.length,1); assert.strictEqual(c[0].valid,'conteste'); assert(c[0].bat==='Bâtiment A'&&c[0].niveau==='RDC'&&c[0].prestation==='Colonnes');
  const m=d.lignes.filter(l=>l.valid==='modifie'); assert.strictEqual(m.length,1); assert.strictEqual(m[0].origine.qte,'6'); assert.strictEqual(m[0].qte,'7');
  assert.strictEqual(d.lecture.recap.conteste,1); assert.strictEqual(d.lecture.recap.modifie,1); assert.strictEqual(d.lecture.docSourceId,'G1');
  assert(d.structure.length===1&&d.structure[0].nom==='Bâtiment A');
});
t('devis Finance : lignes passées et à confirmer marquées, rien perdu',()=>{ const b=brouillon(); const d=D.construire(b,{uid:p=>p+Math.random(),numero:1,today:'2026-11-30'}); assert.strictEqual(d.lignes.length,13); assert(d.lignes.every(l=>l.valid==='passe')); assert(d.lignes[2].aConfirmer); assert.strictEqual(d.lot,''); });
t('devis Finance : ligne sans prix gardée avec montant vide, pas de zéro',()=>{ const b=brouillon(); const d=D.construire(b,{uid:p=>p+Math.random(),numero:1,today:'x'}); assert.strictEqual(d.lignes[2].qte,''); assert.strictEqual(d.lignes[2].pu,''); assert.strictEqual(d.lignes[2].montant,''); });
t('devis indépendant des plans et des ouvrages : aucun lien créé',()=>{ const b=brouillon(); const d=D.construire(b,{uid:p=>p+Math.random(),numero:1,today:'x'}); assert(d.lignes.every(l=>l.liens.length===0)); assert(!('devisId' in d)&&!('consultationId' in d)); });
t('aucun texte du moteur ne cite une source',()=>{ const src=script('devLecJs')+script('devLecUi'); assert(!/(guide|classeur|Concrete Centre|Pratique de l|Maîtrise)\b/i.test(src.replace(/Guide/g,'')) ); });
console.log(n+' tests, '+bad+' echec(s)'); process.exit(bad?1:0);
