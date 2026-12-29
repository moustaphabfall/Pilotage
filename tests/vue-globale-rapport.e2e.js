/* Test navigateur de « Faire un rapport » (Vue globale, espace EG) avec l'IA : l'appel réseau est SIMULÉ (interception), aucun vrai appel.
   Couvre : type « Rapport d’inspection », succès, erreur 404 (IA non activée), délai, annulation, Modifier puis nouvel essai, Valider → Demandes traitées,
   le projet n'est jamais modifié, photos jointes, exports Word / Excel / PDF, largeurs 360 → 1180 et 844×390, clair / sombre.
   Lancer : node tests/vue-globale-rapport.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const WIDTHS=[[360,800],[390,844],[600,900],[820,1000],[1024,800],[1180,820],[844,390]];
const SEED=()=>{
 const S=state;
 S.batiments=[{id:'B1',nom:'Bâtiment A'}]; S.niveaux=['RDC','R+1']; S.nivBat={'RDC':'B1','R+1':'B1'};
 S.lotsProjet=[{id:'l1',nom:'Gros œuvre',famille:'GO',metierId:'m1'},{id:'l2',nom:'Électricité',famille:'CET',metierId:'m2'}];
 S.documents=[{id:'D1',nom:'PGC du projet',docType:'PGC',indice:'B',format:'PDF',date:'2026-03-15'},{id:'D3',nom:'CCTP gros œuvre',docType:'Document technique',discipline:'Gros œuvre',indice:'A',format:'PDF',date:'2026-03-28'}];
 S.finDocs=[{id:'F1',type:'devis',numero:1,lot:'Gros œuvre',societe:'Fall Construction',montant:128450,date:'2026-04-02'}];
 S.tasks=[{id:'T1',quoi:'Terrassement',niveau:'RDC',quand:'2026-03-01',dateFin:'2026-03-10',dependances:[],etat:'fait'},{id:'T2',quoi:'Fondations',niveau:'RDC',quand:'2026-03-11',dateFin:'2026-03-30',dependances:['T1'],etat:'encours'},{id:'T4',quoi:'Sans date',niveau:'R+1',quand:'',dependances:[],etat:'afaire'}];
};
const REP={data:{titre:'Rapport d’inspection du chantier',resume:'Le chantier avance. Deux écarts à traiter.',sections:[{titre:'Avancement par zone',texte:'RDC : fondations en cours.',tableau:{entetes:['Zone','État'],lignes:[['RDC','En cours'],['R+1','À faire']]}},{titre:'Points de contrôle',points:['Garde-corps conformes','Zone de stockage à ranger']}],ecarts:[{gravite:'Mineur',zone:'RDC',constat:'Stockage encombré',action:'Ranger'},{gravite:'Critique',zone:'R+1',constat:'Garde-corps manquant',action:'Poser avant lundi'}],actions:[{action:'Poser le garde-corps',responsable:'Chef de chantier',echeance:'2026-12-14'}],conclusion:'Chantier à reprendre sous huit jours.',images_lues:false}};
const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST,OPTIONS'};
const PNG=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC','base64');
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 /* mode : 'ok' | '404' | '400champ' | 'lent' | 'attente' | 'fige' (réponse tardive) */
 async function neuf(w,h,theme,mode,opt){
  opt=opt||{}; const p=await b.newPage({viewport:{width:w,height:h},acceptDownloads:true}); const errs=[], reqs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
  await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'entreprise_generale',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; });
  await p.route('**/functions/v1/fiche-ia',async r=>{
   const rq=r.request(); if(rq.method()==='OPTIONS'){ await r.fulfill({status:204,headers:CORS}); return; }
   let body={}; try{ body=JSON.parse(rq.postData()||'{}'); }catch(_){ } reqs.push({body,headers:rq.headers()});
   const f=(status,j)=>r.fulfill({status,headers:Object.assign({'content-type':'application/json'},CORS),body:JSON.stringify(j)});
   if(mode==='404') return f(404,{error:'Not found'});
   if(mode==='400champ') return f(400,{error:'Aucun champ à remplir sur cette fiche.'});
   if(mode==='attente') return f(403,{code:'attente'});
   if(mode==='lent'||mode==='fige'){ await new Promise(s=>setTimeout(s,mode==='lent'?2500:900)); return f(200,mode==='fige'?REP:REP); }
   if(mode==='texte') return f(200,{data:{type_reponse:'texte',texte:'Il y a 3 tâches : 1 faite, 1 en cours.',points:['Fondations en cours'],donnees_manquantes:['Aucun planning daté'],images_lues:false}});
   if(mode==='img'){ return f(200,{data:Object.assign({},REP.data,{images_lues:true})}); }
   await new Promise(s=>setTimeout(s,opt.delai||350)); return f(200,REP);
  });
  await p.goto(URL_); await p.waitForTimeout(1800); await p.evaluate(SEED);
  if(theme) await p.evaluate(t=>document.documentElement.setAttribute('data-theme',t),theme);
  await p.evaluate(()=>showPage('vueglobale')); await p.waitForTimeout(400);
  await p.evaluate(()=>{ window.__vgIaDelai=0; });
  await p.click('#vgFam .vgEnt[data-e="pla"]'); await p.waitForTimeout(250); /* v610 : les éléments traités se choisissent dans l'Entrée (départ vide) */
  return {p,errs,reqs};
 }
 const snap=p=>p.evaluate(()=>JSON.stringify([state.documents,state.finDocs,state.tasks,state.ifcImports,state.ged,state.lotsProjet],(k,v)=>k==='_ptSig'?undefined:v)); /* _ptSig : marque interne d'un autre module, hors Vue globale */
 const sansDefil=p=>p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1&&document.body.scrollWidth<=window.innerWidth+1);
 const bornes=p=>p.evaluate(()=>{ const bad=[]; document.querySelectorAll('#vgRoot button,#vgRoot select,#vgRoot textarea').forEach(e=>{ if(e.hidden||e.closest('[hidden]')) return; const r=e.getBoundingClientRect(); if(!r.width||!r.height) return; if(r.height<43.5||r.width<43.5) bad.push((e.id||e.textContent||e.className).toString().slice(0,30)+' '+Math.round(r.width)+'x'+Math.round(r.height)); }); return bad; });
 const choisirInsp=async p=>{ await p.selectOption('#vgTyp','Rapport d’inspection'); };
 const txt=(p,s)=>p.evaluate(s=>document.querySelector(s).innerText,s);

 /* 1. types + succès */
 let {p,errs,reqs}=await neuf(1280,900,'','ok');
 const types=await p.evaluate(()=>[...document.querySelectorAll('#vgTyp option')].map(o=>o.textContent));
 ok(types.includes('Rapport d’inspection')&&types.includes('Rapport d’avancement')&&types.includes('Rapport de sécurité')&&types.some(t=>/Export Word/.test(t)),'types de rapport : avancement, sécurité, inspection, export ('+types.join(' | ')+')');
 ok(await p.evaluate(()=>document.querySelector('#vgActLbl').textContent==='Faire un rapport'),'action par défaut : Faire un rapport');
 await choisirInsp(p);
 ok(await p.evaluate(()=>/constats par zone/i.test(document.querySelector('#vgDesc').placeholder)),'inspection : aide à la saisie');
 const avant=await snap(p);
 const pos=()=>p.evaluate(()=>[...document.querySelectorAll('#vgRoot .vgPane')].map(e=>{ const r=e.getBoundingClientRect(); return [Math.round(r.left),Math.round(r.top+window.pageYOffset),Math.round(r.width),Math.round(r.height)].join(','); }).join('|'));
 await p.click('#vgFam .vgEnt[data-e="pla"]'); await p.click('#vgFam .vgEnt[data-e="bud"]',{modifiers:['Control']}); await p.click('#vgFam .vgEnt[data-e="sec"]',{modifiers:['Control']});
 await p.selectOption('#vgLot','Gros œuvre'); await p.click('#vgActBtn'); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
 const pos0=await pos(); /* le menu latéral se range de lui-même au premier clic : position relevée après */
 await p.fill('#vgDesc','Inspection du RDC : garde-corps à vérifier'); await p.setInputFiles('#vgFile',{name:'photo-rdc.png',mimeType:'image/png',buffer:PNG}); await p.waitForTimeout(100);
 ok(await p.evaluate(()=>/photo-rdc\.png/.test(document.querySelector('#vgFiles').textContent)),'photo jointe affichée');
 await p.click('#vgDesc'); await p.keyboard.press('Enter');
 await p.waitForTimeout(120);
 ok(await p.evaluate(()=>!!document.querySelector('#vgResBox .vgSpin')&&/rédige votre rapport/.test(document.querySelector('#vgResBox').textContent)),'chargement : indicateur « L’IA rédige votre rapport »');
 ok(await p.evaluate(()=>!document.querySelector('#vgCancel').hidden&&document.querySelector('#vgValid').hidden&&document.querySelector('#vgLaunch').disabled),'chargement : Annuler visible, Valider caché, Envoyer bloqué (pas de double envoi)');
 await p.waitForSelector('#vgView .vgRp, #vgView .vgFiche',{timeout:8000});
 ok(reqs.length===1,'un seul appel IA ('+reqs.length+')');
 const B=reqs[0].body;
 ok(B.mode==='action'&&B.action==='rapport'&&B.type==='Rapport d’inspection'&&B.domaines.join()==='Planning,Budget,Sécurité'&&B.perimetre.lot==='Gros œuvre'&&/garde-corps/.test(B.description),'requête : mode action (rapport), type, domaines, lot, description');
 ok(!('donnees' in B)&&!!B.contexte&&!/@[a-z0-9-]+\.[a-z]/i.test(JSON.stringify(B.contexte)),'requête : le client envoie un contexte bibliothèque local (sans email), pas de champ donnees');
 ok(B.photos&&B.photos.length===1&&B.photos[0].type==='image/jpeg'&&B.photos[0].data.length>50&&B.pieces.join()==='photo-rdc.png','requête : la photo jointe est envoyée');
 ok(!/token|secret|password|service_role/i.test(JSON.stringify(B)),'requête : aucun secret');
 ok(await p.evaluate(()=>/Rapport rédigé par l’IA/.test(document.querySelector('#vgResBox').textContent)),'Sorties : rapport de l’IA (sans bloc de résumé)');
 ok(await p.evaluate(()=>[...document.querySelectorAll('#vgView table tbody tr')].some(r=>r.cells[0].textContent==='RDC')),'rapport lisible : tableaux');
 ok(await p.evaluate(()=>{ const l=[...document.querySelectorAll('#vgView .vgCs')]; return !!document.querySelector('#vgView .vgFiche')&&l.length===2&&/Garde-corps manquant/.test(l[0].textContent)&&l[0].querySelector('.vgNum').textContent==='1'&&l[1].querySelector('.vgNum').textContent==='2'; }),'fiche d’inspection : constats numérotés, critique en premier');
 ok(await p.evaluate(()=>[...document.querySelectorAll('#vgView select[data-cs] option')].map(o=>o.textContent).slice(0,3).join()==='À traiter,En cours,Traité'&&document.querySelectorAll('#vgView .vgStL').length===2),'statuts avec libellé texte : À traiter, En cours, Traité');
 ok(await p.evaluate(()=>[...document.querySelectorAll('#vgView [data-vgv]')].filter(b=>b.disabled).length===5&&!document.querySelector('#vgView [data-vgv="Fiche"]').disabled&&/Vues 3D : disponibles avec la maquette/.test(document.querySelector('#vgView .vgFiche').textContent)),'vues 3D inactives, message affiché, fiche seule');
 await p.click('#vgView .vgTh'); ok(await p.evaluate(()=>!!document.querySelector('#vgPhoto img.vgBig')&&!!document.querySelector('#vgPhoto [data-phx]')),'photo ouvrable en grand, avec Fermer'); await p.click('#vgPhoto [data-phx]'); ok(await p.evaluate(()=>!document.querySelector('#vgPhoto')),'Fermer ferme la photo');
 ok(await p.evaluate(()=>/Garde-corps manquant/.test(document.querySelector('#vgView').textContent)&&/Chantier à reprendre/.test(document.querySelector('#vgView').textContent)&&/photo-rdc/.test(document.querySelector('#vgView').textContent)),'rapport : constats, conclusion, pièces jointes');
 ok(await p.evaluate(()=>/sans analyse/.test(document.querySelector('#vgView').textContent)&&document.querySelectorAll('#vgView .vgThumbs img').length===1),'photos : « sans analyse par l’IA » dit clairement + miniature');
 ok(await p.evaluate(()=>!document.querySelector('#vgValid').hidden&&!document.querySelector('#vgRej').hidden&&!document.querySelector('#vgExp').hidden&&document.querySelector('#vgCancel').hidden),'boutons : Valider, Modifier, Exporter');
 await p.click('#vgView [data-rf="0"]'); ok(await p.evaluate(()=>document.querySelector('#vgView [data-rs="0"] .vgFoldB').hidden&&document.querySelector('#vgView [data-rf="0"]').getAttribute('aria-expanded')==='false'),'section repliable (flèche)'); await p.click('#vgView [data-rf="0"]');
 ok(await p.evaluate(()=>document.querySelectorAll('.vgFoldH .vgArr').length>0&&!/👁/.test(document.body.innerText)),'flèches, pas d’œil');
 { const p1=await pos(); ok(p1===pos0,'cadres immobiles après réponse '+(p1===pos0?'':pos0+' => '+p1)); }
 /* formats */
 await p.selectOption('#vgFmt','w'); let [d1]=await Promise.all([p.waitForEvent('download',{timeout:8000}),p.click('#vgExp')]); ok(/^rapport-.*\.doc$/.test(d1.suggestedFilename()),'Word : fichier .doc ('+d1.suggestedFilename()+')');
 await p.selectOption('#vgFmt','x'); [d1]=await Promise.all([p.waitForEvent('download',{timeout:8000}),p.click('#vgExp')]); ok(/\.csv$/.test(d1.suggestedFilename()),'Excel : fichier .csv');
 ok(await p.evaluate(()=>/Garde-corps manquant/.test(document.querySelector('#vgView').textContent)),'Excel : aperçu tableau');
 await p.selectOption('#vgFmt','pdf'); [d1]=await Promise.all([p.waitForEvent('download',{timeout:20000}),p.click('#vgExp')]); ok(/\.pdf$/.test(d1.suggestedFilename()),'PDF : fichier .pdf (jsPDF local)');
 await p.selectOption('#vgFmt','maq'); await p.click('#vgExp'); await p.waitForTimeout(100); ok(await p.evaluate(()=>/Bientôt disponible/.test(document.querySelector('#vgView').textContent+document.body.innerText)),'MAQ : Bientôt disponible');
 /* Modifier -> nouvel essai */
 await p.click('#vgRej'); ok(await p.evaluate(()=>document.querySelector('#vgDesc').value.includes('garde-corps')&&!document.querySelector('#vgView .vgRp, #vgView .vgFiche')&&document.querySelectorAll('#vgFiles span').length===1),'Modifier : retour aux Actions, texte et photo conservés');
 await p.fill('#vgDesc','Inspection du RDC : garde-corps et stockage'); await p.click('#vgLaunch'); await p.waitForSelector('#vgView .vgRp, #vgView .vgFiche',{timeout:8000});
 ok(await p.evaluate(()=>!!document.querySelector('#vgView .vgRp, #vgView .vgFiche')),'nouvel essai : nouvelle réponse affichée'); ok(reqs.length===2,'second appel');
 await p.selectOption('#vgView select[data-cs="0"]','Traité'); ok(await p.evaluate(()=>document.querySelector('#vgView .vgCs').classList.contains('s2')),'statut modifiable : Traité');
 await p.click('#vgView [data-cadd]'); await p.click('#vgView [data-cok]'); ok(await p.evaluate(()=>/Décrivez le constat/.test(document.querySelector('#vgCe').textContent)),'constat vide refusé');
 await p.fill('#vgCz','Façade nord'); await p.fill('#vgCc','Fissure fine au-dessus de la porte'); await p.selectOption('#vgCg','Majeur'); await p.click('#vgView [data-cok]');
 ok(await p.evaluate(()=>document.querySelectorAll('#vgView .vgCs').length===3&&/ajouté par vous/.test(document.querySelector('#vgView .vgCsL').textContent)),'ajout d’un constat dans la fiche (fait partie du rapport en cours)');
 ok(await snap(p)===avant,'le projet n’est pas modifié par le rapport (documents, devis, tâches, maquette)');
 await p.click('#vgValid'); await p.waitForTimeout(150);
 ok(await p.evaluate(()=>document.querySelector('#vgNbTr').textContent==='1'&&/Rapport/.test(document.querySelector('#vgTrt').textContent)),'Valider : classé dans Demandes traitées');
 ok(await snap(p)===avant,'Valider ne modifie pas le projet');
 ok(await p.evaluate(()=>(r=>r.constats.length===3&&r.constats[0].statut==='Traité'&&r.constats[2].manuel===true)(JSON.parse(localStorage.getItem('vg_trt_TEST'))[0].rap)),'rapport conservé dans l’historique de l’appareil');
 await p.click('#vgTrt [data-tr="0"]'); ok(await p.evaluate(()=>!!document.querySelector('#vgView .vgRp, #vgView .vgFiche')&&!document.querySelector('#vgClose').hidden&&document.querySelector('#vgValid').hidden),'historique : rapport relu avec Fermer'); await p.click('#vgClose'); ok(await p.evaluate(()=>!document.querySelector('#vgView .vgRp, #vgView .vgFiche')),'Fermer');
 ok(errs.length===0,'0 erreur de page (succès) '+errs.slice(0,2).join('|')); await p.close();

 /* 1b. avec maquette : la barre de vues reste inactive (le lecteur 3D existant sera raccordé par la branche du cadre Projet) ; fiche complète, projet intact */
 ({p,errs}=await neuf(1280,900,'','ok')); await p.evaluate(()=>{ state.ifcImports=[{id:'IFC1',date:'2026-03-12',fichier:{nom:'maison.ifc',taille:1000,schema:'IFC4'},indice:'A',niveaux:{g1:'RDC'}}]; showPage('vueglobale'); });
 await choisirInsp(p); await p.fill('#vgDesc','Inspection'); await p.keyboard.press('Enter'); await p.waitForSelector('#vgView .vgFiche',{timeout:8000});
 const av2=await snap(p);
 ok(await p.evaluate(()=>[...document.querySelectorAll('#vgView [data-vgv]')].filter(b=>b.disabled).length===5&&/Vues 3D : disponibles avec la maquette/.test(document.querySelector('#vgView .vgFiche').textContent)),'vues 3D : inactives avec le message « disponibles avec la maquette »');
 ok(await p.evaluate(()=>!document.querySelector('#vgBody .vgPins')),'le cadre Projet n’est pas touché par la fiche');
 await p.selectOption('#vgView select[data-cs="0"]','En cours'); ok(await p.evaluate(()=>document.querySelector('#vgView .vgCs').classList.contains('s1')),'statut En cours');
 ok(await sansDefil(p),'fiche : pas de défilement horizontal'); ok(await snap(p)===av2,'le projet n’est pas modifié'); ok(errs.length===0,'maquette : 0 erreur '+errs.slice(0,2).join('|')); await p.close();
 /* 1c. Désordres / Cotes : bascules réservées au rapport d'inspection ; fenêtre d'observation ; liste publiée pour l'agent Projet ; fiche */
 ({p,errs}=await neuf(1280,900,'','ok'));
 ok(await p.evaluate(()=>document.querySelector('#vgTg').hidden),'Désordres / Cotes masqués pour un autre type');
 await choisirInsp(p); ok(await p.evaluate(()=>!document.querySelector('#vgTg').hidden&&document.querySelector('#vgTgD').textContent==='Désordres'&&document.querySelector('#vgTgC').textContent==='Cotes'),'type inspection : bascules Désordres et Cotes visibles');
 const av3=await snap(p);
 await p.evaluate(()=>window.dispatchEvent(new CustomEvent('bina:observation-pose',{detail:{x:40,y:60,vue:'3D',point:[1,2,3],niveau:'RDC',bat:'Bâtiment A',lot:'Gros œuvre'}}))); await p.waitForTimeout(150);
 ok(await p.evaluate(()=>!document.querySelector('#vgObs')),'observation refusée tant que Désordres est désactivé');
 await p.evaluate(()=>{ window.__act=[]; window.addEventListener('bina:desordres-actif',e=>window.__act.push(e.detail.actif)); });
 await p.click('#vgTgD'); ok(await p.evaluate(()=>window.__act.join()==='true'),'événement bina:desordres-actif {actif:true}'); ok(await p.evaluate(()=>document.querySelector('#vgTgD').getAttribute('aria-pressed')==='true'&&window.binaDesordresActif===true&&Array.isArray(window.binaDesordres)),'Désordres activé : état publié');
 await p.click('#vgTgC'); ok(await p.evaluate(()=>document.querySelector('#vgTgC').getAttribute('aria-pressed')==='true'),'Cotes activé');
 await p.evaluate(()=>{ window.__ev=0; window.addEventListener('bina:desordres',()=>window.__ev++); window.dispatchEvent(new CustomEvent('bina:observation-pose',{detail:{x:40,y:60,vue:'3D',point:[1,2,3],niveau:'RDC',bat:'Bâtiment A',lot:'Gros œuvre'}})); }); await p.waitForTimeout(150);
 ok(await p.evaluate(()=>!!document.querySelector('#vgObs [data-ob="x"]')&&[...document.querySelectorAll('#vgObs button')].every(b=>b.getBoundingClientRect().height>=43.5)),'fenêtre d’observation : Envoyer et Fermer, cibles ≥ 44 px');
 await p.click('#vgObs [data-ob="ok"]'); ok(await p.evaluate(()=>/Ajoutez une photo/.test(document.querySelector('#vgObE').textContent)&&window.binaDesordres.length===0),'observation vide refusée');
 await p.setInputFiles('#vgObFile',{name:'fissure.png',mimeType:'image/png',buffer:PNG}); await p.fill('#vgObT','Fissure au-dessus de la porte'); await p.click('#vgObs [data-ob="ok"]'); await p.waitForTimeout(300);
 ok(await p.evaluate(()=>{ const d=window.binaDesordres; return d.length===1&&d[0].n===1&&d[0].vue==='3D'&&d[0].x===40&&d[0].y===60&&d[0].niveau==='RDC'&&d[0].lot==='Gros œuvre'&&d[0].point.length===3&&d[0].texte==='Fissure au-dessus de la porte'&&d[0].statut==='À traiter'&&d[0].pj.nom==='fissure.png'&&!document.querySelector('#vgObs')&&window.__ev>=1; }),'désordre enregistré {n, vue, x, y, texte, pièce jointe, statut À traiter} et publié (événement bina:desordres)');
 await p.evaluate(()=>window.dispatchEvent(new CustomEvent('bina:observation-pose',{detail:{x:10,y:20,vue:'Dessus'}}))); await p.click('#vgObs [data-ob="x"]'); ok(await p.evaluate(()=>!document.querySelector('#vgObs')&&window.binaDesordres.length===1),'Fermer ferme la fenêtre sans rien ajouter');
 await p.selectOption('#vgTyp','Rapport d’avancement'); ok(await p.evaluate(()=>window.binaDesordresActif===false&&window.__act.slice(-1)[0]===false),'changement de type : désordres inactifs, événement {actif:false}'); await choisirInsp(p); ok(await p.evaluate(()=>window.binaDesordresActif===true),'retour au type inspection : actif');
 await p.fill('#vgDesc','Inspection'); await p.keyboard.press('Enter'); await p.waitForSelector('#vgView .vgFiche',{timeout:8000});
 ok(await p.evaluate(()=>/Désordres posés dans Projet/.test(document.querySelector('#vgView').textContent)&&/Fissure au-dessus de la porte/.test(document.querySelector('#vgView').textContent)&&document.querySelectorAll('#vgView select[data-ds]').length===1),'fiche : liste des désordres (numéro, texte, statut)');
 ok(await p.evaluate(()=>!!document.querySelector('#vgView .vgMini .vgPinD')&&parseFloat(document.querySelector('#vgView .vgMini .vgPinD').style.left)===40&&/Position 40 % · 60 %/.test(document.querySelector('#vgView').textContent)&&/Cotes/.test(document.querySelector('#vgView').textContent)),'fiche : mini-vue avec épingle numérotée à la position du désordre, position en texte, section Cotes');
 await p.click('#vgTgD'); ok(await p.evaluate(()=>!/Désordres posés dans Projet/.test(document.querySelector('#vgView').textContent)),'Désordres désactivé : la fiche ne les inclut plus'); await p.click('#vgTgD'); await p.selectOption('#vgView select[data-ds="0"]','Traité'); ok(await p.evaluate(()=>window.binaDesordres[0].statut==='Traité'),'statut du désordre modifiable, liste publiée mise à jour');
 ok(await snap(p)===av3,'désordres : documents, devis, tâches et maquette inchangés'); ok(errs.length===0,'désordres : 0 erreur '+errs.slice(0,2).join('|')); await p.close();
 /* 2. erreur 404 / 400 : message clair, rien d'inventé */
 for(const m of ['404','400champ']){
  ({p,errs,reqs}=await neuf(1100,860,'',m)); await p.fill('#vgDesc','Rapport avancement'); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
  ok(await p.evaluate(()=>/L’IA n’est pas encore activée pour les rapports/.test(document.querySelector('#vgResBox').textContent)),m+' : message « pas encore activée »');
  ok(await p.evaluate(()=>!document.querySelector('#vgView .vgRp, #vgView .vgFiche')&&document.querySelector('#vgValid').hidden&&!document.querySelector('#vgRetry').hidden&&!document.querySelector('#vgRej').hidden&&document.querySelector('#vgExp').hidden),m+' : aucun rapport affiché, Réessayer + Modifier');
  if(m==='404'){ await p.click('#vgRetry'); await p.waitForTimeout(500); ok(reqs.length===2,'Réessayer : nouvel essai (2)'); }
  ok(errs.length===0,m+' : 0 erreur de page'); await p.close();
 }
 /* 3. délai */
 ({p,errs}=await neuf(1100,860,'','lent')); await p.evaluate(()=>{ window.__vgIaDelai=700; }); await p.fill('#vgDesc','Rapport lent'); await p.keyboard.press('Enter'); await p.waitForTimeout(1100);
 ok(await p.evaluate(()=>/délai est dépassé/.test(document.querySelector('#vgResBox').textContent)&&!document.querySelector('#vgView .vgRp, #vgView .vgFiche')),'délai dépassé : message, rien d’affiché');
 await p.waitForTimeout(2200); ok(await p.evaluate(()=>!document.querySelector('#vgView .vgRp, #vgView .vgFiche')),'réponse tardive ignorée après le délai'); ok(errs.length===0,'délai : 0 erreur'); await p.close();
 /* 4. annulation */
 ({p,errs}=await neuf(1100,860,'','fige')); await p.fill('#vgDesc','Rapport à annuler'); await p.keyboard.press('Enter'); await p.waitForTimeout(150); await p.click('#vgCancel'); await p.waitForTimeout(1300);
 ok(await p.evaluate(()=>document.querySelector('#vgDesc').value==='Rapport à annuler'&&!document.querySelector('#vgView .vgRp, #vgView .vgFiche')&&/annulé/.test(document.querySelector('#vgDone').textContent)),'Annuler : texte conservé, la réponse tardive n’apparaît pas'); ok(errs.length===0,'annulation : 0 erreur'); await p.close();
 /* 5. accès en attente (message poli de l'IA existante) + photos lues */
 ({p,errs}=await neuf(1100,860,'','attente')); await p.fill('#vgDesc','Rapport'); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
 ok(await p.evaluate(()=>/en attente d'autorisation/.test(document.querySelector('#vgResBox').textContent)),'accès en attente : message poli de l’IA existante'); await p.close();
 ({p,errs}=await neuf(1100,860,'','img')); await choisirInsp(p); await p.setInputFiles('#vgFile',{name:'p.png',mimeType:'image/png',buffer:PNG}); await p.fill('#vgDesc','Photos'); await p.keyboard.press('Enter'); await p.waitForSelector('#vgView .vgRp, #vgView .vgFiche',{timeout:8000});
 ok(await p.evaluate(()=>/Photos analysées par l’IA/.test(document.querySelector('#vgView').textContent)),'photos lues par l’IA : indiqué'); await p.close();
 /* 6. suivi et demande : même chemin IA (mode action), réponse en texte ou en document ; Valider / Modifier / Fermer ; le projet n'est jamais modifié */
 ({p,errs,reqs}=await neuf(1100,860,'','texte')); const av6=await snap(p); await p.click('#vgActBtn'); await p.click('.vgPop button[data-i="1"]'); await p.fill('#vgDesc','Combien de tâches ?'); await p.keyboard.press('Enter'); await p.waitForSelector('#vgView .vgRp',{timeout:8000});
 ok(reqs.length===1&&reqs[0].body.mode==='action'&&reqs[0].body.action==='suivi'&&reqs[0].body.description==='Combien de tâches ?'&&!('donnees' in reqs[0].body),'suivi : appel mode action, sans données du projet');
 ok(await p.evaluate(()=>/Il y a 3 tâches/.test(document.querySelector('#vgView').textContent)&&/Fondations en cours/.test(document.querySelector('#vgView').textContent)&&/Aucun planning daté/.test(document.querySelector('#vgView').textContent)&&!document.querySelector('#vgView .vgFoldH')),'suivi texte : texte affiché tel quel, points et données manquantes, sans sections repliables');
 ok(await p.evaluate(()=>!document.querySelector('#vgValid').hidden&&!document.querySelector('#vgRej').hidden&&/suivi/i.test(document.querySelector('#vgResBox').textContent)),'suivi : Valider et Modifier visibles');
 await p.click('#vgValid'); await p.waitForTimeout(150); ok(await p.evaluate(()=>document.querySelector('#vgNbTr').textContent==='1'),'suivi validé : classé dans Demandes traitées'); ok(await snap(p)===av6,'suivi : projet non modifié');
 await p.click('#vgTrt [data-tr="0"]'); ok(await p.evaluate(()=>/Il y a 3 tâches/.test(document.querySelector('#vgView').textContent)&&!document.querySelector('#vgClose').hidden),'suivi : relu dans l’historique avec Fermer'); ok(errs.length===0,'suivi : 0 erreur'); await p.close();
 ({p,errs,reqs}=await neuf(1100,860,'','ok')); const av6b=await snap(p); await p.click('#vgActBtn'); await p.click('.vgPop button[data-i="2"]'); await p.fill('#vgDesc','Décaler les fondations'); await p.keyboard.press('Enter'); await p.waitForSelector('#vgView .vgRp, #vgView .vgFiche',{timeout:8000});
 ok(reqs.length===1&&reqs[0].body.action==='demande','demande : appel mode action');
 ok(await p.evaluate(()=>/L’IA propose seulement/.test(document.querySelector('#vgResBox').textContent)&&/Garde-corps manquant|Chantier à reprendre/.test(document.querySelector('#vgView').textContent)),'demande document : l’IA propose seulement, document affiché');
 ok(await snap(p)===av6b,'demande : projet non modifié avant Valider'); await p.click('#vgValid'); await p.waitForTimeout(150); ok(await snap(p)===av6b,'demande validée : classée, projet non modifié par le client'); await p.close();
 ({p,errs,reqs}=await neuf(1100,860,'','404')); await p.click('#vgActBtn'); await p.click('.vgPop button[data-i="1"]'); await p.fill('#vgDesc','Suivi'); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
 ok(await p.evaluate(()=>/L’IA n’est pas encore activée pour les suivis/.test(document.querySelector('#vgResBox').textContent)&&!document.querySelector('#vgRetry').hidden),'suivi 404 : message clair et Réessayer'); await p.close();
 ({p,errs,reqs}=await neuf(1100,860,'','400champ')); await p.click('#vgActBtn'); await p.click('.vgPop button[data-i="2"]'); await p.fill('#vgDesc','Demande'); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
 ok(await p.evaluate(()=>/L’IA n’est pas encore activée pour les demandes/.test(document.querySelector('#vgResBox').textContent)),'demande 400 (ancien serveur) : message clair'); await p.close();
 /* 7. largeurs, clair / sombre : rapport affiché */
 for(const th of ['','sombre']) for(const [w,h] of WIDTHS){
  const r=await neuf(w,h,th,'ok',{delai:50}), q=r.p; const p0=await q.evaluate(()=>[...document.querySelectorAll('#vgRoot .vgPane')].map(e=>{ const x=e.getBoundingClientRect(); return [Math.round(x.left),Math.round(x.top+window.pageYOffset),Math.round(x.width),Math.round(x.height)].join(','); }).join('|'));
  await q.selectOption('#vgTyp','Rapport d’inspection'); await q.fill('#vgDesc','Inspection'); await q.keyboard.press('Enter'); await q.waitForSelector('#vgView .vgRp, #vgView .vgFiche',{timeout:8000});
  const lab=w+'×'+h+(th?' sombre':'');
  ok(await sansDefil(q),lab+' : pas de défilement horizontal');
  const big=await bornes(q); ok(big.length===0,lab+' : cibles ≥ 44 px ('+big.slice(0,4).join(', ')+')');
  ok(await q.evaluate(()=>[...document.querySelectorAll('#vgRoot .vgPane')].map(e=>{ const x=e.getBoundingClientRect(); return [Math.round(x.left),Math.round(x.top+window.pageYOffset),Math.round(x.width),Math.round(x.height)].join(','); }).join('|'))===p0,lab+' : cadres immobiles');
  ok(await q.evaluate(()=>{ const v=document.querySelector('#vgView'),vr=v.getBoundingClientRect(); const t=document.querySelector('#vgView table'); return !t||t.closest('.vgTw').getBoundingClientRect().right<=vr.right+1; }),lab+' : tableau dans son cadre');
  if((w===390||w===1180||w===844)&&process.env.CAPT) await q.screenshot({path:path.join(process.env.CAPT,'RAP-'+w+'x'+h+(th?'-sombre':'')+'.png')});
  ok(r.errs.length===0,lab+' : 0 erreur de page '+r.errs.slice(0,2).join('|')); await q.close();
 }
 await b.close();
 console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
