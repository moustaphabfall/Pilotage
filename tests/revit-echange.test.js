/* Tests de l'échange de paramètres Revit ⇄ Bina (formats bina-revit-elements et bina-revit-resultats) : lit <script id="revitEchangeJs"> de index.html, sans navigateur.
   Lancer : node tests/revit-echange.test.js */
const fs=require('fs'), vm=require('vm'), path=require('path'), assert=require('assert');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const m=/<script id="revitEchangeJs">([\s\S]*?)<\/script>/.exec(html); if(!m){ console.error('script revitEchangeJs introuvable'); process.exit(1); }
/* le navigateur ajoute l'en-tête Origin ; ici on l'ajoute à la main */
const PAGE={origine:'https://been11.com'};
const fetchPage=(u,o)=>fetch(u,Object.assign({},o||{},{headers:Object.assign({Origin:PAGE.origine},(o&&o.headers)||{})}));
const sb={console,setTimeout,clearTimeout,fetch:fetchPage,AbortController,Promise}; sb.window=sb; vm.createContext(sb); vm.runInContext(m[1],sb,{timeout:3000});
const R=sb.RevitEchange; let n=0, bad=0;
function t(nom,fn){ n++; try{ fn(); }catch(e){ bad++; console.error('ECHEC : '+nom+' -> '+(e&&e.message)); } }
const clone=o=>JSON.parse(JSON.stringify(o));
const eq=(a,b,m)=>assert.strictEqual(JSON.stringify(a),JSON.stringify(b),m);
const exemple=()=>JSON.parse(fs.readFileSync(path.join(__dirname,'..','plugins','revit','exemple','exemple-elements.json'),'utf8'));
const ko=(doc,re)=>{ const r=R.check(doc); assert(!r.ok,'attendu refus'); assert(r.erreurs.some(e=>re.test(e)),'message attendu '+re+' dans '+JSON.stringify(r.erreurs)); return r; };
/* ---------- lecture et contrôle ---------- */
t('fichier exemple du plugin valide',()=>{ const r=R.check(exemple()); assert(r.ok,JSON.stringify(r.erreurs)); assert.strictEqual(r.stats.elements,4); assert.strictEqual(r.stats.categories,3); });
t('lecture texte, BOM accepté',()=>{ assert(R.read('﻿'+JSON.stringify(exemple())).ok); });
t('JSON illisible',()=>{ const r=R.read('{pas du json'); assert(!r.ok); assert(/JSON/.test(r.erreurs[0])); });
t('pas un objet',()=>{ ko([],/objet JSON/); ko(null,/objet JSON/); });
t('mauvais format',()=>{ const d=exemple(); d.format='bina-descente-charge'; ko(d,/format attendu/); });
t('version absente ou majeure inconnue',()=>{ const d=exemple(); delete d.version; ko(d,/version/i); const e=exemple(); e.version='2.0'; ko(e,/non prise en charge/); });
t('version mineure plus récente = avertissement',()=>{ const d=exemple(); d.version='1.9'; const r=R.check(d); assert(r.ok); assert(r.avertissements.some(a=>/1\.9/.test(a))); });
t('nom du projet obligatoire',()=>{ const d=exemple(); d.projet.nom=' '; ko(d,/nom du projet/); });
t('liste d éléments absente ou vide',()=>{ const d=exemple(); delete d.elements; ko(d,/elements/); const e=exemple(); e.elements=[]; ko(e,/aucun élément/); });
t('uid obligatoire et unique',()=>{ const d=exemple(); d.elements[0].uid=''; ko(d,/identifiant Revit \(uid\) absent/); const e=exemple(); e.elements[1].uid=e.elements[0].uid; ko(e,/en double/); });
t('catégorie obligatoire',()=>{ const d=exemple(); d.elements[0].categorie=''; ko(d,/catégorie absente/); });
t('valeur absente refusée : un champ vide ne s écrit pas',()=>{ const d=exemple(); d.elements[0].parametres[0].valeur=null; ko(d,/valeur absente/); const e=exemple(); e.elements[0].parametres[1].valeur=''; ko(e,/valeur absente/); });
t('nombre invalide, texte pour un nombre',()=>{ const d=exemple(); d.elements[0].parametres[0].valeur='abc'; ko(d,/doit être un nombre/); });
t('nombre avec virgule accepté',()=>{ const d=exemple(); d.elements[0].parametres[0].valeur='3,25'; const r=R.check(d); assert(r.ok); assert.strictEqual(r.doc.elements[0].parametres[0].valeur,3.25); });
t('oui_non doit être booléen',()=>{ const d=exemple(); d.elements[2].parametres[4].valeur='oui'; ko(d,/vrai ou faux/); });
t('portée et genre inconnus',()=>{ const d=exemple(); d.elements[0].parametres[0].portee='autre'; ko(d,/portée inconnue/); const e=exemple(); e.elements[0].parametres[0].genre='couleur'; ko(e,/genre inconnu/); });
t('caractéristique en double refusée, même nom en instance et type permis',()=>{ const d=exemple(); d.elements[0].parametres.push(clone(d.elements[0].parametres[2])); ko(d,/en double/); const e=exemple(); const p=clone(e.elements[0].parametres[2]); p.portee='instance'; e.elements[0].parametres.push(p); assert(R.check(e).ok); });
t('genre absent déduit de la valeur avec avertissement',()=>{ const d=exemple(); delete d.elements[0].parametres[0].genre; const r=R.check(d); assert(r.ok); assert(r.avertissements.some(a=>/sans genre/.test(a))); });
t('trop d éléments',()=>{ const d=exemple(); const e=d.elements[0]; d.elements=[]; for(let i=0;i<R.MAXE+1;i++){ const c=clone(e); c.uid='u'+i; d.elements.push(c); } ko(d,/Trop d’éléments/); });
t('rien d inventé : seuls les champs du fichier sont repris',()=>{ const r=R.check(exemple()); const e=r.doc.elements[3]; assert.strictEqual(e.batiment,''); const cs=R.caracsDe(e,r.doc); assert(!cs['identite|Identité|Bâtiment']); assert(cs['identite|Identité|Catégorie']); });
t('nettoyage des textes',()=>{ const d=exemple(); d.elements[0].nom='  P1 \n\t'; const r=R.check(d); assert.strictEqual(r.doc.elements[0].nom,'P1'); });
/* ---------- caractéristiques et profil ---------- */
const doc=()=>R.check(exemple()).doc;
t('catalogue regroupé, identité en premier',()=>{ const cat=R.catalogue(doc()); assert.strictEqual(cat[0].portee,'identite'); const g=R.groupes(cat); assert.strictEqual(g[0].portee,'identite'); assert(g.some(x=>x.titre==='Cotes')); assert.strictEqual(g[g.length-1].portee,'nomenclature'); });
t('catalogue : compte les éléments et garde l unité',()=>{ const cat=R.catalogue(doc()); const b=cat.find(c=>c.nom==='b'); assert.strictEqual(b.n,3); assert.strictEqual(b.unite,'m'); assert.strictEqual(b.portee,'type'); });
t('profil par défaut = les caractéristiques d identité',()=>{ const c=R.profilCles(null); assert(c.length>=5); assert(c.every(k=>/^identite\|Identité\|/.test(k))); });
t('profil enregistré et réutilisé, absents signalés',()=>{
 const cat=R.catalogue(doc()); const cles=['identite|Identité|Catégorie',cat.find(c=>c.nom==='b').cle,'instance|Cotes|Disparu'];
 const p=R.profilFabrique(cles,cat); eq(R.profilCles(p),cles);
 const ab=R.profilAbsentes(p,cat); assert.strictEqual(ab.length,1); assert.strictEqual(ab[0].nom,'Disparu');
 const p2=JSON.parse(JSON.stringify(p)); eq(R.profilCles(p2),cles);
});
/* ---------- éléments : options et filtres ---------- */
t('options de filtre avec comptes',()=>{ const o=R.options(doc()); eq(o.categories.map(x=>x.v+':'+x.n),['Ossature:1','Planchers:1','Poteaux porteurs:2']); assert.strictEqual(o.batiments.find(x=>x.v==='').n,1); });
t('filtre par catégorie, niveau, bâtiment, recherche sans accent ni casse',()=>{
 const d=doc();
 assert.strictEqual(R.filtrer(d,{categories:new Set(['Poteaux porteurs'])}).length,2);
 assert.strictEqual(R.filtrer(d,{niveaux:new Set(['RDC']),batiments:new Set(['Bâtiment A'])}).length,3);
 assert.strictEqual(R.filtrer(d,{q:'POUTRE beton'}).length,1);
 assert.strictEqual(R.filtrer(d,{q:'plancher'}).length,1);
 assert.strictEqual(R.filtrer(d,{q:'zzz'}).length,0);
 assert.strictEqual(R.filtrer(d,{q:''}).length,4);
});
t('type d ouvrage d après la catégorie',()=>{ const T=R.typeOuvrage; assert.strictEqual(T({categorie:'Poteaux porteurs',famille:'',type:''}),'poteau'); assert.strictEqual(T({categorie:'Ossature',famille:'',type:''}),'poutre'); assert.strictEqual(T({categorie:'Structural Framing',famille:'',type:''}),'poutre'); assert.strictEqual(T({categorie:'Planchers',famille:'',type:''}),'dalle'); assert.strictEqual(T({categorie:'Fondations',famille:'Pieu foré',type:''}),'pieu'); assert.strictEqual(T({categorie:'Fondations',famille:'Semelle isolée',type:''}),'semelle'); assert.strictEqual(T({categorie:'Murs',famille:'',type:''}),'voile'); assert.strictEqual(T({categorie:'Mobilier',famille:'',type:''}),null); });
/* ---------- plan d import, réimport sans doublon ---------- */
t('plan : tout est nouveau au premier import, noms uniques',()=>{
 const d=doc(); const cles=['identite|Identité|Catégorie','type|Cotes|b'];
 const p=R.plan(d,cles,d.elements.map(e=>e.uid),[],{nomsPris:['P1']});
 assert.strictEqual(p.nouveaux,4); assert.strictEqual(p.maj,0);
 const noms=p.lignes.map(l=>l.nom); assert.strictEqual(new Set(noms.map(R.key)).size,4);
 assert.notStrictEqual(p.lignes[0].nom,'P1'); assert(/P1 - RDC/.test(p.lignes[0].nom));
});
t('plan : seuls les éléments cochés',()=>{ const d=doc(); const p=R.plan(d,['identite|Identité|Catégorie'],[d.elements[0].uid],[],{}); assert.strictEqual(p.lignes.length,1); assert.strictEqual(p.lignes[0].uid,d.elements[0].uid); });
t('plan : seules les caractéristiques cochées sont gardées',()=>{ const d=doc(); const p=R.plan(d,['type|Cotes|b','identite|Identité|Niveau','instance|Cotes|Disparu'],[d.elements[0].uid],[],{}); eq(p.lignes[0].caracs.map(c=>c.nom).sort(),['Niveau','b']); });
function existantsDe(p,d){ return p.lignes.map(l=>({id:'T-'+l.uid,nom:l.nom,uid:l.uid,caracs:R.fiche(l,d,'2026-12-01').caracs})); }
t('réimport identique : aucun nouveau, aucun doublon, tout inchangé',()=>{
 const d=doc(), cles=['identite|Identité|Catégorie','type|Cotes|b','type|Cotes|h'], sel=d.elements.map(e=>e.uid);
 const p1=R.plan(d,cles,sel,[],{}); const ex=existantsDe(p1,d);
 const p2=R.plan(d,cles,sel,ex,{nomsPris:ex.map(x=>x.nom)});
 assert.strictEqual(p2.nouveaux,0); assert.strictEqual(p2.maj,0); assert.strictEqual(p2.inchanges,4);
 eq(p2.lignes.map(l=>l.nom),p1.lignes.map(l=>l.nom));
});
t('réimport avec une valeur modifiée : mise à jour avec avant/après, même ouvrage',()=>{
 const d=doc(), cles=['type|Cotes|b','type|Cotes|h'], sel=d.elements.map(e=>e.uid);
 const ex=existantsDe(R.plan(d,cles,sel,[],{}),d);
 const d2=clone(d); d2.elements[0].parametres.find(p=>p.nom==='b').valeur=0.35;
 const p=R.plan(d2,cles,sel,ex,{nomsPris:ex.map(x=>x.nom)});
 assert.strictEqual(p.nouveaux,0); assert.strictEqual(p.maj,1); assert.strictEqual(p.inchanges,3);
 const l=p.lignes.find(x=>x.statut==='maj'); assert.strictEqual(l.existantId,'T-'+d.elements[0].uid); assert.strictEqual(l.diff.length,1);
 assert.strictEqual(l.diff[0].nom,'b'); assert(/0,3/.test(l.diff[0].avant)); assert(/0,35/.test(l.diff[0].apres));
 assert.strictEqual(l.nom,ex[0].nom);
});
t('réimport avec un nouveau choix de caractéristiques : ajouts et retraits montrés',()=>{
 const d=doc(), sel=d.elements.map(e=>e.uid);
 const ex=existantsDe(R.plan(d,['type|Cotes|b','type|Cotes|h'],sel,[],{}),d);
 const p=R.plan(d,['type|Cotes|b','identite|Identité|Niveau'],sel,ex,{nomsPris:ex.map(x=>x.nom)});
 const l=p.lignes[0]; assert.strictEqual(l.statut,'maj'); assert(l.diff.some(x=>x.nom==='Niveau'&&x.avant===null)); assert(l.diff.some(x=>x.nom==='h'&&x.apres===null));
});
t('réimport : un ouvrage venu de la descente de charge (même UniqueId) est reconnu',()=>{
 const d=doc(); const ex=[{id:'T-9',nom:'Mon P1',uid:d.elements[0].uid,caracs:[]}];
 const p=R.plan(d,['identite|Identité|Catégorie'],[d.elements[0].uid],ex,{}); assert.strictEqual(p.nouveaux,0); assert.strictEqual(p.maj,1); assert.strictEqual(p.lignes[0].nom,'Mon P1');
});
t('fiche conservée avec l ouvrage : UniqueId, projet, valeurs, unités',()=>{
 const d=doc(); const p=R.plan(d,['type|Cotes|b','identite|Identité|Projet'],[d.elements[0].uid],[],{}); const f=R.fiche(p.lignes[0],d,'2026-12-01');
 assert.strictEqual(f.uid,d.elements[0].uid); assert.strictEqual(f.projet,'Exemple Revit'); assert.strictEqual(f.id_revit,1001); const b=f.caracs.find(c=>c.nom==='b'); assert.strictEqual(b.valeur,0.3); assert.strictEqual(b.unite,'m'); assert.strictEqual(f.version,'1.0');
});
t('fiche identique après aller-retour JSON',()=>{ const d=doc(); const p=R.plan(d,['type|Cotes|b'],[d.elements[0].uid],[],{}); const f=R.fiche(p.lignes[0],d,'x'); eq(JSON.parse(JSON.stringify(f)),f); });
/* ---------- préremplissage des fiches de calcul ---------- */
t('préremplissage poteau : b, h, L en cm et m, seulement ce qui est importé',()=>{
 const d=doc(); const p=R.plan(d,['type|Cotes|b','type|Cotes|h','instance|Contraintes|Hauteur non connectée'],[d.elements[0].uid],[],{});
 const task={revitV1:R.fiche(p.lignes[0],d,'x'),dimPT:{b_cm:30,h_cm:30,L_m:5,forme:'rect'}}; const fait=R.prefill(task,'dimPT'); eq(fait.sort(),['L_m','b_cm','h_cm']); assert.strictEqual(task.dimPT.b_cm,30); assert.strictEqual(task.dimPT.L_m,3);
 const p2=R.plan(d,['type|Cotes|b'],[d.elements[0].uid],[],{}); const t2={revitV1:R.fiche(p2.lignes[0],d,'x'),dimPT:{b_cm:99,h_cm:77,L_m:5,forme:'rect'}}; R.prefill(t2,'dimPT'); assert.strictEqual(t2.dimPT.b_cm,30); assert.strictEqual(t2.dimPT.h_cm,77); assert.strictEqual(t2.dimPT.L_m,5);
});
t('préremplissage poutre et dalle',()=>{
 const d=doc(); const pp=R.plan(d,['type|Cotes|b','type|Cotes|h','instance|Cotes|Longueur'],[d.elements[2].uid],[],{});
 const t1={revitV1:R.fiche(pp.lignes[0],d,'x'),dimPC:{b_cm:20,h_cm:50,travees:[{portee_m:6}]}}; R.prefill(t1,'dimPC'); assert.strictEqual(t1.dimPC.b_cm,25); assert.strictEqual(t1.dimPC.h_cm,45); assert.strictEqual(t1.dimPC.travees[0].portee_m,5);
 const pd=R.plan(d,['type|Construction|Épaisseur'],[d.elements[3].uid],[],{}); const t2={revitV1:R.fiche(pd.lignes[0],d,'x'),dimDL:{h_cm:30}}; R.prefill(t2,'dimDL'); assert.strictEqual(t2.dimDL.h_cm,20);
});
t('préremplissage : sans fiche Revit, rien ne change ; valeur hors bornes ignorée',()=>{
 const t1={dimPT:{b_cm:30}}; eq(R.prefill(t1,'dimPT'),[]); assert.strictEqual(t1.dimPT.b_cm,30);
 const t2={revitV1:{caracs:[{cle:'x',nom:'b',portee:'type',valeur:0.01,unite:'m'}]},dimPT:{b_cm:30,h_cm:30,L_m:3}}; R.prefill(t2,'dimPT'); assert.strictEqual(t2.dimPT.b_cm,30);
});
/* ---------- résultats vers Revit ---------- */
const tasks=()=>[
 {id:'T-1',quoi:'P1',niveau:'RDC',revitV1:{uid:'u-p1'},dimPT:{resultats:{AsTotal_cm2:11.0671,AsReelle_cm2:11.3097,lambda:20.4697}}},
 {id:'T-2',quoi:'PX1',niveau:'RDC',revitV1:{uid:'u-x1'},dimPC:{resultats:{ferraillage:{travees:[{ferrInf:{As:4.8345}},{ferrInf:{As:2.2201}}],appuis:[{i:0,ferrSup:{As:3.1}},{i:1,ferrSup:{As:6.6554}},{i:2}]}}}},
 {id:'T-3',quoi:'Semelle',niveau:'F',descenteV2:{origine:'Revit',id_externe:'u-s1'},dimSM:{resultats:{A:1.5,B:1.5,Ht:0.4,Ax_cm2:6.9223,Ay_cm2:6.7623}}},
 {id:'T-4',quoi:'Sans Revit',niveau:'RDC',dimPT:{resultats:{AsTotal_cm2:5}}},
 {id:'T-5',quoi:'Pas calculé',niveau:'RDC',revitV1:{uid:'u-5'},dimPT:{resultats:null}},
 {id:'T-6',quoi:'Valeur cassée',niveau:'RDC',revitV1:{uid:'u-6'},dimPT:{resultats:{AsTotal_cm2:NaN,AsReelle_cm2:'x'}}}
];
t('résultats disponibles : seulement calculés, finis, et d ouvrages Revit',()=>{
 const T=tasks();
 assert.strictEqual(R.resultatsOuvrage(T[0]).length,3); assert.strictEqual(R.resultatsOuvrage(T[1]).length,2); assert.strictEqual(R.resultatsOuvrage(T[2]).length,5);
 assert.strictEqual(R.resultatsOuvrage(T[3]).length,0); assert.strictEqual(R.resultatsOuvrage(T[4]).length,0); assert.strictEqual(R.resultatsOuvrage(T[5]).length,0);
 eq(R.ouvragesAvecResultats(T).map(x=>x.id),['T-1','T-2','T-3']);
});
t('valeurs : maximum des travées et des appuis, arrondi',()=>{ const r=R.resultatsOuvrage(tasks()[1]); assert.strictEqual(r.find(x=>x.id==='pc_asinf').valeur,4.83); assert.strictEqual(r.find(x=>x.id==='pc_assup').valeur,6.66); });
t('catalogue de résultats avec comptes',()=>{ const c=R.resultatsCatalogue(tasks()); assert.strictEqual(c.find(x=>x.id==='pt_asnec').n,1); assert(!c.find(x=>x.id==='dl_astx')); });
t('export : format, UniqueId, paramètre réservé, valeur, unité',()=>{
 const T=tasks(); const d=R.exporterResultats({tasks:T,choix:['pt_asnec','pt_asret','sm_a'],ouvrageIds:['T-1','T-3'],projetNom:'Exemple Revit',date:'2026-12-01T10:00:00Z'});
 assert.strictEqual(d.format,'bina-revit-resultats'); assert.strictEqual(d.version,'1.0'); assert.strictEqual(d.lignes.length,3);
 const l=d.lignes.find(x=>x.parametre==='Bina_As_requise_cm2'); eq(l,{uid:'u-p1',ouvrage:'P1',parametre:'Bina_As_requise_cm2',valeur:11.07,unite:'cm2'});
 assert.strictEqual(d.lignes.find(x=>x.parametre==='Bina_Semelle_A_m').uid,'u-s1');
 eq(R.verifierResultats(d),[]);
});
t('export : seuls les résultats et ouvrages choisis',()=>{ const d=R.exporterResultats({tasks:tasks(),choix:['pt_elanc'],ouvrageIds:['T-1'],projetNom:'X'}); assert.strictEqual(d.lignes.length,1); assert.strictEqual(d.lignes[0].parametre,'Bina_Elancement'); assert(!('unite' in d.lignes[0])); });
t('export : un ouvrage sans UniqueId Revit n est jamais exporté',()=>{ const d=R.exporterResultats({tasks:tasks(),choix:['pt_asnec'],ouvrageIds:['T-4'],projetNom:'X'}); assert.strictEqual(d.lignes.length,0); assert(R.verifierResultats(d).length>0); });
t('contrôle des résultats : paramètre non réservé, valeur invalide, doublon',()=>{
 const base=()=>R.exporterResultats({tasks:tasks(),choix:['pt_asnec'],ouvrageIds:['T-1'],projetNom:'X'});
 let d=base(); d.lignes[0].parametre='Largeur'; assert(R.verifierResultats(d).some(e=>/Bina_/.test(e)));
 d=base(); d.lignes[0].parametre='Bina_é'; assert(R.verifierResultats(d).length);
 d=base(); d.lignes[0].valeur=true; assert(R.verifierResultats(d).length);
 d=base(); d.lignes[0].valeur=Infinity; assert(R.verifierResultats(d).length);
 d=base(); d.lignes.push(clone(d.lignes[0])); assert(R.verifierResultats(d).some(e=>/deux fois/.test(e)));
 d=base(); d.lignes[0].uid=''; assert(R.verifierResultats(d).length);
});
t('exemple de résultats du plugin conforme',()=>{ const d=JSON.parse(fs.readFileSync(path.join(__dirname,'..','plugins','revit','exemple','exemple-resultats.json'),'utf8')); eq(R.verifierResultats(d),[]); });
t('tous les noms de paramètres du catalogue sont réservés et uniques',()=>{ const noms=R.RESULTATS.map(x=>x.param); assert(noms.every(x=>/^Bina_[A-Za-z0-9_]{1,56}$/.test(x))); assert.strictEqual(new Set(noms).size,noms.length); assert.strictEqual(new Set(R.RESULTATS.map(x=>x.id)).size,noms.length); });
/* ---------- textes français et anglais ---------- */
t('chaque texte de l écran a sa version anglaise',()=>{
 const u=/<script id="revitEchangeUiJs">([\s\S]*?)<\/script>/.exec(html)[1];
 const en=vm.runInNewContext('('+/var EN_=(\{[\s\S]*?\});\n var T0=/.exec(u)[1]+')');
 const manque=new Set(); let k;
 const rx=/T0?\('((?:[^'\\]|\\.)*)'\)/g; while((k=rx.exec(u))){ const s=k[1].replace(/\\'/g,"'"); if(!en[s]) manque.add(s); }
 const rb=/btn\('[a-z]+','((?:[^'\\]|\\.)*)'/g; while((k=rb.exec(u))){ const s=k[1].replace(/\\'/g,"'"); if(!en[s]) manque.add(s); }
 const rs=/sec\('[a-z.]+','((?:[^'\\]|\\.)*)'/g; while((k=rs.exec(u))){ const s=k[1].replace(/\\'/g,"'"); if(!en[s]) manque.add(s); }
 const re2=/entete\(T?\(?'((?:[^'\\]|\\.)*)'/g; while((k=re2.exec(u))){ const s=k[1].replace(/\\'/g,"'"); if(!en[s]) manque.add(s); }
 const rn=/note\('((?:[^'\\]|\\.)*)'/g; while((k=rn.exec(u))){ const s=k[1].replace(/\\'/g,"'"); if(!en[s]) manque.add(s); }
 R.RESULTATS.forEach(x=>{ if(!en[x.libelle]) manque.add(x.libelle); });
 assert.strictEqual(manque.size,0,'sans anglais : '+Array.from(manque).join(' | '));
});
t('aucune référence de source dans les textes',()=>{
 const u=/<script id="revitEchangeUiJs">([\s\S]*?)<\/script>/.exec(html)[1]+m[1];
 assert(!/(Pratique de l|Maîtrise p\.|classeur|Concrete Centre|guide p\.|p\.\d{2,3})/i.test(u));
});

/* ---------- hôtes et pont ---------- */
function pontFictif(reponses){
 const ecouteurs=[], envoyes=[];
 const cx={postMessage:m=>{ envoyes.push(m); const r=reponses(m); if(r) setTimeout(()=>ecouteurs.forEach(f=>f({data:r})),0); },addEventListener:(t,f)=>{ if(t==='message') ecouteurs.push(f); }};
 return {cx,envoyes};
}
t('sans pont : Revit par défaut, sans connexion',()=>{ sb.chrome=undefined; sb.binaHote=undefined; const h=R.hotesProposes(); assert.strictEqual(h.length,1); assert.strictEqual(h[0].id,'revit'); assert.strictEqual(h[0].nom,'Revit'); assert.strictEqual(h[0].pont,false); assert.strictEqual(R.hotesDetectes().length,0); });
t('hôte déclare nom, badge simple et capacités',()=>{ const h=R.hoteInfo('revit'); assert.strictEqual(h.badge,'R'); assert(h.capacites.indexOf('vues')>=0&&h.capacites.indexOf('resultats')>=0); const x=R.hoteInfo('inconnu'); assert.strictEqual(x.badge,'I'); });
t('hôte détecté seulement avec connexion ET annonce de la page hôte',()=>{
 const p=pontFictif(()=>null); sb.chrome={webview:p.cx}; sb.binaHote=undefined; assert.strictEqual(R.hotesDetectes().length,0);
 sb.binaHote={id:'revit',nom:'Revit',version_plugin:'0.3.0'}; const d=R.hotesDetectes(); assert.strictEqual(d.length,1); assert.strictEqual(d[0].pont,true); assert.strictEqual(R.hotesProposes()[0].pont,true);
});
t('plusieurs hôtes ouverts : tous listés, sans doublon ; un futur hôte s enregistre',()=>{
 R.enregistrerHote({id:'autocad',nom:'AutoCAD',badge:'A',capacites:['vues']});
 const p=pontFictif(()=>null); sb.chrome={webview:p.cx}; sb.binaHote={id:'revit',nom:'Revit'}; sb.binaHotes=[{id:'autocad',nom:'AutoCAD'},{id:'revit'}];
 const d=R.hotesDetectes(); assert.strictEqual(JSON.stringify(d.map(x=>x.id)),'["autocad","revit"]'); assert.strictEqual(d[0].badge,'A'); sb.binaHotes=undefined; sb.binaHote=undefined; sb.chrome=undefined;
});
let chaine=Promise.resolve();
function ta(nom,fn){ n++; chaine=chaine.then(()=>fn()).catch(e=>{ bad++; console.error('ECHEC : '+nom+' -> '+(e&&e.message)); }); }
ta('pont : vues puis éléments, réponses reprises dans l ordre',async()=>{
 const p=pontFictif(m=>m.type==='vues.liste'?{id:m.id,ok:true,data:{vues:[{id:'v1',nom:'N1'}]}}:(m.type==='elements.lire'?{id:m.id,ok:true,data:exemple()}:null));
 sb.chrome={webview:p.cx}; sb.binaHote={id:'revit'};
 const a=await R.pontDemander('vues.liste',{}); assert.strictEqual(a.vues[0].id,'v1');
 const b=await R.pontDemander('elements.lire',{vues:['v1']}); assert.strictEqual(b.format,'bina-revit-elements'); assert(R.check(b).ok);
 assert.strictEqual(p.envoyes.length,2); assert.notStrictEqual(p.envoyes[0].id,p.envoyes[1].id); assert.strictEqual(p.envoyes[1].vues[0],'v1');
});
ta('pont : une erreur du logiciel devient une erreur lisible',async()=>{
 const p=pontFictif(m=>({id:m.id,ok:false,erreur:'Vue introuvable'})); sb.chrome={webview:p.cx};
 let msg=''; try{ await R.pontDemander('elements.lire',{vues:['x']}); }catch(e){ msg=e.message; } assert.strictEqual(msg,'Vue introuvable');
});
ta('pont : réponse en texte JSON acceptée ; message étranger ignoré',async()=>{
 const p=pontFictif(m=>JSON.stringify({id:m.id,ok:true,data:{x:1}})); sb.chrome={webview:p.cx};
 const r=await R.pontDemander('hote.info',{}); assert.strictEqual(r.x,1);
});
ta('pont : délai dépassé',async()=>{
 const p=pontFictif(()=>null); sb.chrome={webview:p.cx}; let msg=''; try{ await R.pontDemander('vues.liste',{},30); }catch(e){ msg=e.message; } assert(/pas répondu/.test(msg));
});
ta('pont : sans connexion, refus clair',async()=>{ sb.chrome=undefined; let msg=''; try{ await R.pontDemander('vues.liste',{}); }catch(e){ msg=e.message; } assert(/connexion directe/.test(msg)); });
t('avertissements du plugin repris dans la lecture',()=>{ const d=exemple(); d.avertissements=['Unité non convertie : X']; const r=R.check(d); assert(r.ok); assert(r.avertissements.indexOf('Unité non convertie : X')>=0); });
t('fiche : hôte conservé avec l ouvrage',()=>{ const d=doc(); const p=R.plan(d,['type|Cotes|b'],[d.elements[0].uid],[],{}); assert.strictEqual(R.fiche(p.lignes[0],d,'x','autocad').hote,'autocad'); assert.strictEqual(R.fiche(p.lignes[0],d,'x').hote,'revit'); });


/* ---------- nom du projet : accord entre l'hôte et la mission ---------- */
t('noms de projet : comparaison tolérante (casse, accents, espaces, tirets)',()=>{
 const c=R.nomProjetCle; assert.strictEqual(c('Mise en conformité'),c('MISE  EN-CONFORMITE')); assert.strictEqual(c('Résidence_Les.Tilleuls'),c('residence les tilleuls')); assert.notStrictEqual(c('Tour A'),c('Tour B'));
});
t('noms de projet identiques : rien à demander, le nom de la mission est gardé',()=>{ const d=R.nomProjetDecision('MISE EN CONFORMITE','Mise en conformité',[]); assert.strictEqual(d.ok,true); assert.strictEqual(d.nom,'Mise en conformité'); assert.strictEqual(d.raison,'identique'); });
t('noms de projet différents ou vides : question avec les deux noms',()=>{
 let d=R.nomProjetDecision('Exemple Revit','Mise en conformité',[]); assert.strictEqual(d.ok,false); assert.strictEqual(d.options.mission,'Mise en conformité'); assert.strictEqual(d.options.revit,'Exemple Revit');
 d=R.nomProjetDecision('','Mise en conformité',[]); assert.strictEqual(d.ok,false); assert.strictEqual(d.options.revit,'');
 d=R.nomProjetDecision('Exemple Revit','',[]); assert.strictEqual(d.ok,false); assert.strictEqual(d.options.mission,'');
 d=R.nomProjetDecision('','',[]); assert.strictEqual(d.ok,false);
});
t('alias mémorisé : la même paire de noms n est plus redemandée, une autre paire l est',()=>{
 let al=R.aliasAjouter([], 'Exemple Revit','Mise en conformité','Résidence X');
 const d=R.nomProjetDecision('EXEMPLE-REVIT','mise en conformite',al); assert.strictEqual(d.ok,true); assert.strictEqual(d.nom,'Résidence X'); assert.strictEqual(d.raison,'alias');
 assert.strictEqual(R.nomProjetDecision('Exemple Revit','Autre mission',al).ok,false); assert.strictEqual(R.nomProjetDecision('Autre revit','Mise en conformité',al).ok,false);
 al=R.aliasAjouter(al,'Exemple Revit','Mise en conformité','Résidence Y'); assert.strictEqual(al.length,1); assert.strictEqual(R.nomProjetDecision('Exemple Revit','Mise en conformité',al).nom,'Résidence Y');
});
t('ouvrages importés sous un autre nom de projet : repérés par la mission',()=>{
 const tasks=[{id:'T1',quoi:'P1',mbf:{projet:'Exemple Revit'}},{id:'T2',quoi:'P2',mbf:{projet:'Mise en conformité'},missionId:'M1'},{id:'T3',quoi:'P3',mbf:{projet:'Mise en conformité'}},{id:'T4',quoi:'Autre',mbf:{projet:'X'}}];
 const m={id:'M1',projet:'Mise en conformité',ouvrages:[{taskId:'T1',hote:{id:'revit'}},{taskId:'T2',hote:{id:'revit'}},{taskId:'T3',hote:{id:'revit'}},{taskId:'T4'},{taskId:'T9',hote:{id:'revit'}}]};
 const o=R.orphelins(tasks,m); assert.strictEqual(JSON.stringify(o.map(x=>x.id)),'["T1","T3"]'); assert.strictEqual(o[0].projet,'Exemple Revit');
 assert.strictEqual(R.orphelins(tasks,{id:'M2',projet:'',ouvrages:m.ouvrages}).length,0);
});
/* ---------- passerelle locale (service simulé, vrai HTTP sur 127.0.0.1) ---------- */
const sim=require('./lib/passerelle-sim.js');
const brut=(url,opt)=>fetch(url,opt);
ta('passerelle : ping avec la bonne origine donne l hôte et le jeton ; sans origine, aucun jeton',async()=>{
 const S=await sim.demarrer({origines:['https://been11.com']});
 try{
  const a=await brut('http://127.0.0.1:'+S.port+'/ping',{headers:{Origin:'https://been11.com'}}); const j=await a.json(); assert.strictEqual(a.status,200); assert.strictEqual(j.hote,'revit'); assert.strictEqual(j.jeton,'jeton-sim');
  assert.strictEqual(a.headers.get('access-control-allow-origin'),'https://been11.com'); assert.strictEqual(a.headers.get('access-control-allow-private-network'),'true');
  const b=await brut('http://127.0.0.1:'+S.port+'/ping'); const t=await b.text(); assert.strictEqual(b.status,200); assert(t.indexOf('jeton-sim')<0);
 } finally{ await S.fermer(); }
});
ta('passerelle : mauvaise origine refusée, jamais de jeton ni de données',async()=>{
 const S=await sim.demarrer({origines:['https://been11.com']});
 try{
  for(const o of ['https://evil.example','http://been11.com','https://been11.com.evil.example']){
   const a=await brut('http://127.0.0.1:'+S.port+'/ping',{headers:{Origin:o}}); assert.strictEqual(a.status,403,o); assert.strictEqual(a.headers.get('access-control-allow-origin'),null); assert((await a.text()).indexOf('jeton-sim')<0);
   const p=await brut('http://127.0.0.1:'+S.port+'/pont',{method:'POST',headers:{Origin:o,Authorization:'Bearer jeton-sim','Content-Type':'application/json'},body:'{"id":1,"type":"vues.liste"}'}); assert.strictEqual(p.status,403,o);
  }
  assert.strictEqual(S.etat.demandes.length,0);
 } finally{ await S.fermer(); }
});
ta('passerelle : jeton faux refusé',async()=>{
 const S=await sim.demarrer({origines:['https://been11.com']});
 try{ for(const j of ['','Bearer x','Bearer jeton-sim2']){ const p=await brut('http://127.0.0.1:'+S.port+'/pont',{method:'POST',headers:{Origin:'https://been11.com',Authorization:j,'Content-Type':'application/json'},body:'{"id":1,"type":"vues.liste"}'}); assert.strictEqual(p.status,401); } assert.strictEqual(S.etat.demandes.length,0); } finally{ await S.fermer(); }
});
ta('passerelle : la page trouve Revit, lit les vues puis les éléments',async()=>{
 sb.chrome=undefined; sb.binaHote=undefined;
 const S=await sim.demarrer({origines:['https://been11.com'],doc:exemple()});
 try{
  const r=await R.rechercherHotes(); assert.strictEqual(r.hotes.length,1); const h=r.hotes[0]; assert.strictEqual(h.id,'revit'); assert.strictEqual(h.via,'local'); assert.strictEqual(h.port,S.port); assert(/Revit 2025/.test(h.libelle)&&/Maquette test/.test(h.libelle));
  const v=await R.pontDemander('vues.liste',{},5000,h); assert.strictEqual(v.vues.length,3);
  const e=await R.pontDemander('elements.lire',{vues:['v-n1']},5000,h); assert(R.check(e).ok); assert.strictEqual(S.etat.demandes.length,2);
 } finally{ await S.fermer(); }
});
ta('passerelle : rien d ouvert = aucun hôte, raison « absent »',async()=>{
 const r=await R.rechercherHotes(); assert.strictEqual(r.hotes.length,0); assert.strictEqual(JSON.stringify(r.raisons),'["absent"]');
});
ta('passerelle : adresse non autorisée = raison « origine » ; plugin trop ancien = raison « ancien »',async()=>{
 const S=await sim.demarrer({origines:['https://autre.example']});
 try{ const r=await R.rechercherHotes(); assert.strictEqual(r.hotes.length,0); assert.strictEqual(JSON.stringify(r.raisons),'["origine"]'); } finally{ await S.fermer(); }
 const S2=await sim.demarrer({origines:['https://been11.com'],ancien:true});
 try{ const r=await R.rechercherHotes(); assert.strictEqual(r.hotes.length,0); assert.strictEqual(JSON.stringify(r.raisons),'["ancien"]'); } finally{ await S2.fermer(); }
});
ta('passerelle : deux Revit ouverts = deux hôtes listés, noms distincts',async()=>{
 const A=await sim.demarrer({origines:['https://been11.com'],processus:1,info:{document:'Maquette A'}}), B=await sim.demarrer({origines:['https://been11.com'],processus:2,info:{document:'Maquette B'}});
 try{ const r=await R.rechercherHotes(); assert.strictEqual(r.hotes.length,2); assert.notStrictEqual(r.hotes[0].cle,r.hotes[1].cle); assert.notStrictEqual(r.hotes[0].libelle,r.hotes[1].libelle); } finally{ await A.fermer(); await B.fermer(); }
});
ta('passerelle : jeton changé (plugin redémarré) = nouvelle clé reprise automatiquement',async()=>{
 let courant='nouveau';
 const S=await sim.demarrer({origines:['https://been11.com'],jeton:'ancien',jetonCourant:()=>courant,info:{}});
 try{ courant='ancien'; const h=(await R.rechercherHotes()).hotes[0]; assert.strictEqual(h.jeton,'ancien'); h.jeton='perime'; const v=await R.pontDemander('vues.liste',{},5000,h); assert(v.vues.length>0); assert.strictEqual(h.jeton,'ancien'); } finally{ await S.fermer(); }
});
ta('passerelle : service arrêté pendant l usage = message clair',async()=>{
 const S=await sim.demarrer({origines:['https://been11.com']}); const h=(await R.rechercherHotes()).hotes[0]; await S.fermer();
 let msg=''; try{ await R.pontDemander('vues.liste',{},3000,h); }catch(e){ msg=e.message; } assert(/ne répond plus/.test(msg));
});
ta('passerelle : la fenêtre intégrée est préférée, sans balayage des ports',async()=>{
 const p=pontFictif(()=>null); sb.chrome={webview:p.cx}; sb.binaHote={id:'revit'};
 const S=await sim.demarrer({origines:['https://been11.com']});
 try{ const r=await R.rechercherHotes(); assert.strictEqual(r.hotes.length,1); assert.strictEqual(r.hotes[0].via,'webview'); } finally{ await S.fermer(); sb.chrome=undefined; sb.binaHote=undefined; }
});
chaine.then(()=>{ console.log(n+' tests, '+bad+' echec(s)'); process.exit(bad?1:0); });
