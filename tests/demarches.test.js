/* Tests du module Démarches administratives (lit <script id="demAdmJs"> de index.html, sans navigateur) : statuts, retard, rappels, compteurs, modèles, droits, export.
   Lancer : node tests/demarches.test.js */
const fs=require('fs'), vm=require('vm'), path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const m=/<script id="demAdmJs">([\s\S]*?)<\/script>/.exec(html); if(!m){ console.error('script demAdmJs introuvable'); process.exit(1); }
const sb={module:{exports:{}},console}; sb.globalThis=sb; vm.createContext(sb); vm.runInContext(m[1],sb);
const D=sb.module.exports; let n=0,ko=0; const eq=(a,b,t)=>{ n++; if(JSON.stringify(a)!==JSON.stringify(b)){ ko++; console.log('ECHEC',t,'attendu',JSON.stringify(b),'recu',JSON.stringify(a)); } };
const A='2026-06-15';
/* création : valeurs par défaut */
const d=D.normaliser({id:'1',titre:'Prolongation'}); eq([d.statut,d.priorite,d.type,d.rappelJ,d.pjs.length,d.historique.length],['afaire','normale','Autre',3,0,0],'valeurs par défaut');
eq(D.TYPES_BASE.length,10,'dix types de base'); eq(D.STATUTS.map(x=>x[0]),['afaire','envoyee','attente','complement','accordee','refusee','cloturee'],'sept statuts');
/* changement de statut : historique daté */
D.appliquerStatut(d,'envoyee','2026-06-10','Moi'); eq([d.statut,d.historique.length,d.historique[0].date,/À faire → Envoyée/.test(d.historique[0].txt)],['envoyee',1,'2026-06-10',true],'statut change et historique');
D.appliquerStatut(d,'envoyee','2026-06-11','Moi'); eq(d.historique.length,1,'même statut : rien ajouté'); D.appliquerStatut(d,'inconnu','2026-06-11'); eq(d.statut,'envoyee','statut inconnu refusé');
/* retard et rappel */
const mk=(st,ech,r)=>D.normaliser({id:'x',statut:st,echeance:ech,rappelJ:r});
eq(D.enRetard(mk('attente','2026-06-14'),A),true,'échéance dépassée = en retard'); eq(D.enRetard(mk('attente',A),A),false,'échéance aujourd\'hui : pas en retard'); eq(D.enRetard(mk('accordee','2026-01-01'),A),false,'terminée : jamais en retard'); eq(D.enRetard(mk('afaire',''),A),false,'sans échéance');
eq(D.bientot(mk('afaire','2026-06-18'),A),true,'dans 3 jours : bientôt'); eq(D.bientot(mk('afaire','2026-06-19'),A),false,'dans 4 jours : pas encore'); eq(D.bientot(mk('afaire','2026-06-19',5),A),true,'rappel personnalisé 5 jours'); eq(D.bientot(mk('afaire','2026-06-10'),A),false,'passé = retard, pas bientôt');
eq([D.alerte(mk('afaire','2026-06-14'),A),D.alerte(mk('afaire','2026-06-16'),A),D.alerte(mk('cloturee','2026-06-14'),A)],['retard','bientot',''],'alerte');
eq(D.ajoutJours('2026-06-28',5),'2026-07-03','délai + jours'); eq(D.jours('2026-06-15','2026-06-18'),3,'jours entre');
/* compteurs, filtrés par bâtiment */
const L=[{id:'a',statut:'afaire',echeance:'2026-06-10',batId:'B1'},{id:'b',statut:'attente',echeance:'2026-06-16',batId:'B1'},{id:'c',statut:'envoyee',echeance:'2026-07-20',batId:'B2'},{id:'d',statut:'complement',batId:'B2'},{id:'e',statut:'accordee',batId:'B1'},{id:'f',statut:'cloturee',batId:'B2'}];
const c=D.compteurs(L,A); eq([c.total,c.ouvertes,c.afaire,c.attente,c.retard,c.bientot,c.clotures,c.prochaine],[6,4,2,2,1,1,2,'2026-06-16'],'compteurs globaux'); const c1=D.compteurs(L,A,{batId:'B1'}); eq([c1.total,c1.retard,c1.clotures],[3,1,1],'compteurs bâtiment B1');
const pb=D.parBatiment(L,A,[{id:'B1'},{id:'B2'}]); eq([pb.B1.total,pb.B2.total],[3,3],'par bâtiment');
/* rappels dus : seulement le responsable, une fois par jour */
const R=[{id:'r1',statut:'afaire',echeance:'2026-06-14',responsable:{nom:'Moi'}},{id:'r2',statut:'afaire',echeance:'2026-06-14',responsable:{nom:'Autre'}},{id:'r3',statut:'afaire',echeance:'2026-06-17',responsable:{nom:'Moi'}}].map(D.normaliser); const moi=x=>x.responsable.nom==='Moi';
eq(D.rappelsDus(R,A,moi,{}).map(x=>x.id),['r1','r3'],'rappels du responsable'); eq(D.rappelsDus(R,A,moi,{r1:A}).map(x=>x.id),['r3'],'déjà signalé aujourd\'hui : pas répété'); eq(D.rappelsDus(R,'2026-06-16',moi,{r1:A}).map(x=>x.id),['r1','r3'],'le lendemain : de nouveau');
/* droits */
const can=k=>!/^demarches\.edit$/.test(k); eq(D.droits({role:'editeur'},()=>true),{voir:true,modifier:true},'gestion : voir et modifier'); eq(D.droits({role:'lecteur'},()=>true),{voir:true,modifier:false},'lecteur : consultation'); eq(D.droits({role:'editeur'},can),{voir:true,modifier:false},'sans droit de modifier : consultation'); eq(D.droits({role:'editeur'},k=>false),{voir:false,modifier:false},'sans droit : rien');
/* le préréglage des rôles : clients, agents, élèves sans accès ; chef de chantier en consultation */
const pr=/const PG_ROLE_PRESETS=\{([\s\S]*?)\n  \};/.exec(html)[1]; const no=r=>{ const x=new RegExp("'"+r+"':\\{no:\\[([^\\]]*)\\]").exec(pr); return x?x[1]:''; };
['Client','Agent','Élève stagiaire','Poseur'].forEach(r=>eq(/'demarches'/.test(no(r)),true,r+' sans accès')); eq([/'demarches\.edit'/.test(no('Chef de chantier')),/'demarches'/.test(no('Chef de chantier'))],[true,false],'chef de chantier : consultation'); eq(/demarches/.test(no('Directeur de travaux')+no('Conducteur de travaux')),false,'directeur et conducteur : créer et modifier');
/* modèles : champs de fusion, aucun texte juridique, marqués à relire */
eq(D.MODELES.length>=8,true,'au moins huit modèles'); const ctx={chantier:'Les Pins',adresse:'12 rue X',date:'15/06/2026',destinataire:'Mairie',entreprise:'ACME',responsable:'Awa',echeance:'30/06/2026',titre:'T',reference:'',date_depot:''};
const mo=D.MODELES.find(x=>x.id==='prolongation'); const k=D.courrier(mo,ctx,{nouvelle_date:'01/09/2026'}); eq([/Les Pins/.test(k.objet),/12 rue X/.test(k.corps),/01\/09\/2026/.test(k.corps),k.manque],[true,true,true,['motif']],'fusion : champs connus remplacés, motif à compléter');
eq(/\[à compléter : motif\]/.test(k.corps),true,'champ vide visible, jamais inventé'); eq(/\{\{/.test(k.objet+k.corps),false,'plus d\'accolades');
const txt=JSON.stringify(D.MODELES); eq(/article\s+[LR]\.|code de la|décret|loi n°|arrêté du/i.test(txt),false,'aucune référence juridique'); eq(/relire/.test(D.RELIRE),true,'mention à relire');
D.MODELES.forEach(x=>{ const kk=D.courrier(x,ctx,{}); eq([typeof x.objet,x.corps.length>40,kk.objet.length>0],['string',true,true],'modèle '+x.id); });
eq(D.fusion('{{a}} {{b}}',{a:'1',b:'  '}).manque,['b'],'espaces seuls = vide');
/* export Word : échappé, marqué à relire ; PDF : caractères sûrs */
const w=D.motWord('Objet <b>','Ligne 1\nA & B'); eq([/&lt;b&gt;/.test(w),/A &amp; B/.test(w),/relire/.test(w),/^﻿<html/.test(w)],[true,true,true,true],'Word compatible'); eq(D.pdfTxt('l’œuvre — « ok » ✓'),"l'oeuvre - « ok » ?",'texte PDF sans caractères hors latin1');
/* PDF : un faux jsPDF vérifie que le texte arrive page par page */
const calls=[]; function FJ(){ const o={addPage:()=>calls.push('P'),setFont(){},setFontSize(){},setTextColor(){},splitTextToSize:(t,w)=>[t],text:(t)=>calls.push(t),output:()=>'BLOB'}; return o; }
eq(D.pdfCourrier(FJ,'Objet X','a\nb'),'BLOB','PDF rendu'); eq(calls.slice(0,3),['Objet : Objet X','a','b'],'PDF : objet puis lignes'); eq(calls.some(x=>/relire/.test(x)),true,'PDF : mention à relire');
console.log(n-ko+'/'+n+' tests'+(ko?' ECHECS '+ko:' ok')); process.exit(ko?1:0);
