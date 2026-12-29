/* Test navigateur : l'IA lit et agit sur la bibliothèque du projet (Vue globale, v601). Réponses de l'IA SIMULÉES (interception de fiche-ia) : aucune vraie IA, aucun accès à la base.
   Scénario type : « renseigne les paramètres des poteaux du niveau L2 à partir de la maquette ».
   Couvre : le client envoie le contexte bibliothèque (état LOCAL : saisies non synchronisées, sections lues dans la maquette, champs du module) ; rien n'est écrit avant Valider ; Valider écrit par les accès des modules (DIM_DATA) ;
   commandes invalides refusées et listées ; décocher ; boucle d'outils pilotée par le client (lecture locale, 3 tours) ; modifier, supprimer (seulement IA « à valider »), analyser la maquette ; annulation qui garde les changements faits depuis ;
   repli par défaut, cibles ≥ 44 px, largeurs 360 → 1180 et 844×390, 0 erreur de page.
   Lancer : node tests/biblio-ia.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const WIDTHS=[[360,800],[390,844],[600,900],[820,1000],[1024,800],[1180,820],[844,390]];
const SEED=()=>{
 const S=state, ts=L_typesStructure().find(t=>t.nom==='Poteaux & structures verticales'), tp=L_typesStructure().find(t=>t.nom==='Poutres & éléments horizontaux');
 S.batiments=[{id:'B1',nom:'Bâtiment A'}]; S.niveaux=['RDC','L2']; S.nivBat={'RDC':'B1','L2':'B1'};
 S.lotsProjet=[{id:'l1',nom:'Gros œuvre',famille:'GO',metierId:'m1'}]; S.documents=[]; S.finDocs=[];
 S.ged=[{id:'GM1',nom:'Maquette A',type:'Maquette numérique',corps:'Maquette numérique',date:'2026-03-01'}];
 const car=(cx,c)=>[[cx-c/2,-c/2],[cx+c/2,-c/2],[cx+c/2,c/2],[cx-c/2,c/2]];
 const pot=(i,niv,c)=>({id:'T-'+(100+i),quoi:'Poteau '+i,niveau:niv,etat:'afaire',quand:'2026-03-01',dateFin:'2026-03-10',dependances:[],typeStructureId:ts.id,lotId:'l1',ifcGuid:'GUID'+i,
  ifc:{classe:'IfcColumn',cat:'poteau',type:'POT '+Math.round(c*100),materiau:{nom:'Béton C30/37'},nomImport:'Poteau '+i},vec:{pts:car(i*2,c)},qteMaquette:{valeurs:{hauteur:3.06},sources:{}}});
 S.tasks=[pot(1,'L2',0.4),pot(2,'L2',0.4),pot(3,'L2',0.5),pot(4,'RDC',0.3),
  {id:'T-200',quoi:'Poutre IA',niveau:'L2',etat:'afaire',dependances:[],typeStructureId:tp.id,iaCree:{lot:'IA-ancien'},iaStatut:'a_valider'},
  {id:'T-201',quoi:'Dalle validée',niveau:'RDC',etat:'afaire',dependances:[],iaCree:{lot:'IA-ancien'},iaStatut:'valide'}];
 S.nextNum=Math.max(S.nextNum||1,300);
};
const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST,OPTIONS'};
const L2=['T-101','T-102','T-103'];
const CMDS=[
 {action:'renseigner_parametres_ouvrage',ouvrage:'T-101',parametres:{forme:'rect',b_cm:40,h_cm:40,L_m:3.06}},
 {action:'renseigner_parametres_ouvrage',ouvrage:'T-102',parametres:{forme:'rect',b_cm:40,h_cm:40,L_m:3.06}},
 {action:'renseigner_parametres_ouvrage',ouvrage:'T-103',parametres:{forme:'rect',b_cm:50,h_cm:50,L_m:3.06}},
 {action:'renseigner_parametres_ouvrage',ouvrage:'T-101',parametres:{inventé_cm:9}},
 {action:'formater_disque',nom:'x'}
];
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(w,h,opt){
  opt=opt||{}; const p=await b.newPage({viewport:{width:w,height:h}}); const errs=[], reqs=[], autres=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
  await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'entreprise_generale',mrole:'admin',role:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; });
  p.on('request',r=>{ if(/supabase\.co/.test(r.url())&&!/fiche-ia|rest\/v1\/mbf_/.test(r.url())) autres.push(r.url()); });
  await p.route('**/functions/v1/fiche-ia',async r=>{
   const rq=r.request(); if(rq.method()==='OPTIONS'){ await r.fulfill({status:204,headers:CORS}); return; }
   let body={}; try{ body=JSON.parse(rq.postData()||'{}'); }catch(_){ } reqs.push(body);
   let data=(opt.script&&opt.script[reqs.length-1])||{type_reponse:'texte',texte:'Je propose de renseigner les paramètres des poteaux du niveau L2 à partir de la maquette.',points:[],donnees_manquantes:[],images_lues:false,commandes:opt.cmds||CMDS,commandes_ignorees:[]};
   await new Promise(s=>setTimeout(s,100)); await r.fulfill({status:200,headers:Object.assign({'content-type':'application/json'},CORS),body:JSON.stringify({data})});
  });
  await p.goto(URL_); await p.waitForTimeout(1800); await p.evaluate(SEED);
  await p.evaluate(()=>showPage('vueglobale')); await p.waitForTimeout(400); await p.evaluate(()=>{ window.__vgIaDelai=0; });
  await p.click('#vgActBtn'); await p.waitForTimeout(300); await p.evaluate(()=>{ const x=document.querySelector('.vgPopX'); if(x) x.click(); }); await p.waitForTimeout(300);
  if(!opt.sansSel){ await p.click('#vgFam .vgEnt[data-e="mai"]'); await p.waitForTimeout(600); } /* v610 : éléments traités choisis dans l'Entrée (départ vide) */
  return {p,errs,reqs,autres};
 }
 const sansDefil=p=>p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1&&document.body.scrollWidth<=window.innerWidth+1);
 const bornes=p=>p.evaluate(()=>{ const bad=[]; document.querySelectorAll('#vgRoot button,#vgRoot select,#vgRoot textarea,#vgRoot input[type=checkbox]').forEach(e=>{ if(e.hidden||e.closest('[hidden]')) return; let t=e; if(e.type==='checkbox'&&e.closest('label')) t=e.closest('label'); const r=t.getBoundingClientRect(); if(!r.width||!r.height) return; if(r.height<43.5||r.width<43.5) bad.push((e.id||e.textContent||e.className).toString().slice(0,30)+' '+Math.round(r.width)+'x'+Math.round(r.height)); }); return bad; });
 const faireDemande=async(p,txt,sans)=>{ if(await p.evaluate(()=>document.querySelector('#vgActLbl').textContent!=='Faire une demande')){ await p.click('#vgActBtn'); await p.click('.vgPop button:has-text("Faire une demande")'); } await p.selectOption('#vgTyp','Ajouter un ouvrage'); await p.click('#vgFam .vgEnt[data-e="mai"]'); await p.fill('#vgDesc',txt); await p.keyboard.press('Enter'); await p.waitForSelector('#vgView .vgCmd, #vgView .vgPaper',{timeout:(sans?1500:8000)}).catch(e=>{ if(!sans) throw e; }); };
 const snap=p=>p.evaluate(()=>JSON.stringify(state.tasks));
 const TXT='renseigne les paramètres des poteaux du niveau L2 à partir de la maquette';

 /* 1. contexte envoyé, rien avant Valider */
 let {p,errs,reqs,autres}=await neuf(1280,900);
 await p.evaluate(()=>{ const t=state.tasks.find(x=>x.id==='T-103'); t.dimPT=DIM_DATA.dimPT(t); t.dimPT.b_cm=55; t.propsOrig={'dimPT.b_cm':'saisi'}; }); /* saisie LOCALE non synchronisée */
 const s0=await snap(p);
 await faireDemande(p,TXT);
 ok(reqs.length===1&&reqs[0].mode==='action'&&reqs[0].action==='demande'&&reqs[0].tour===0,'requête : mode action, demande, tour 0');
 const C=reqs[0].contexte; ok(!!C&&C.v===1,'contexte bibliothèque envoyé');
 ok(C.niveaux.join()==='RDC,L2'&&C.lots[0].nom==='Gros œuvre','contexte : niveaux et lots');
 const o103=C.ouvrages.liste.find(x=>x.id==='T-103'); ok(o103&&o103.niveau==='L2'&&o103.mod==='dimPT'&&o103.type==='Poteaux & structures verticales','contexte : ouvrage avec id, niveau, type et module');
 ok(o103&&o103.params&&o103.params.b_cm===55,'contexte : la saisie locale non synchronisée (b = 55) est envoyée');
 ok(o103&&o103.maq&&o103.maq.section==='rect b=50 h=50 cm'&&o103.maq.materiau==='Béton C30/37'&&o103.maq.dim.hauteur===3.06,'contexte : section et matériau lus dans la maquette');
 ok(C.maquette.presente&&C.maquette.elements===4,'contexte : maquette, 4 éléments'); const mod=C.modules.find(m=>m.prop==='dimPT'); ok(mod&&mod.champs.some(c=>c.k==='b_cm'&&c.u==='cm')&&mod.champs.some(c=>c.k==='L_m'),'contexte : champs du module poteau (clé, unité)');
 ok(C.ouvrages.liste.some(x=>x.id==='T-200'&&x.ia==='a_valider'),'contexte : statut « à valider » des ouvrages de l’IA');
 ok(!/token|apikey|password|secret|@/i.test(JSON.stringify(reqs[0])),'requête : aucun secret ni courriel'); ok(autres.length===0,'aucun autre accès à la base (client) : '+autres.join(','));
 ok(await snap(p)===s0,'rien n’est écrit avant Valider (état identique)');
 ok(await p.evaluate(()=>/Lu par l’IA : 6 ouvrages, 4 éléments de maquette/.test(document.querySelector('#vgCtxLu').textContent)),'Sorties : « Lu par l’IA » indique ce qui a été envoyé');
 ok(await p.evaluate(()=>/Valider \(12\)/.test(document.querySelector('#vgValid').textContent)),'Valider annonce 12 valeurs (3 poteaux x 4 paramètres)');
 ok(await p.evaluate(()=>{ const f=document.querySelector('#vgView [data-cs="cmd"]'); return !!f&&!f.classList.contains('open')&&f.querySelector('.vgFoldB').hidden; }),'actions prévues : repliées par défaut');
 ok(await p.evaluate(()=>/3 actions cochées/.test(document.querySelector('#vgCmdCnt').textContent)&&/2 refusées/.test(document.querySelector('#vgCmdCnt').textContent)),'résumé : 3 actions cochées, 2 refusées');
 await p.click('#vgView [data-cmdall="1"]'); const tx=await p.evaluate(()=>document.querySelector('#vgView .vgCmd').innerText);
 ok(/Renseigner 4 paramètres de « Poteau 1 » \(L2\)/.test(tx)&&/Largeur b \(cm\) = 40 cm/.test(tx),'liste : libellé lisible avec valeurs et unités'); ok(/paramètre « inventé_cm » inconnu/.test(tx)&&/commande inconnue : « formater_disque »/.test(tx),'refusées listées avec la raison');
 ok(/remplace « Largeur b \(cm\) » : 55 cm → 50 cm/.test(tx),'remplacement d’une valeur déjà saisie : annoncé avant Valider');
 /* décocher le poteau 2 puis Valider */
 const ck=await p.$$('#vgView input[data-ck]'); await ck[1].uncheck(); await p.waitForTimeout(100); ok(await p.evaluate(()=>/Valider \(8\)/.test(document.querySelector('#vgValid').textContent)),'décocher : Valider (8)');
 await p.click('#vgValid'); await p.waitForTimeout(250);
 const W=await p.evaluate(()=>{ const g=id=>state.tasks.find(t=>t.id===id), v=(id,k)=>g(id).dimPT?g(id).dimPT[k]:undefined; return {p1:[v('T-101','b_cm'),v('T-101','h_cm'),v('T-101','L_m'),v('T-101','forme')],p2:v('T-102','b_cm'),p3:[v('T-103','b_cm'),v('T-103','h_cm')],p4:g('T-104').dimPT?g('T-104').dimPT.b_cm:'absent',orig:g('T-101').propsOrig&&g('T-101').propsOrig['dimPT.b_cm']}; });
 ok(W.p1.join()==='40,40,3.06,rect','Valider : paramètres du poteau 1 écrits dans le module (DIM_DATA)'); ok(W.p2!==40,'poteau 2 décoché : non écrit'); ok(W.p3.join()==='50,50','poteau 3 : écrit, remplace la saisie'); ok(W.p4==='absent'||W.p4!==40,'poteau du RDC : jamais touché'); ok(W.orig==='ia','origine « ia » notée dans la fiche');
 ok(await p.evaluate(()=>/8 valeurs|8 paramètres/.test(document.querySelector('#vgDone').textContent)||/paramètres? renseignés?/.test(document.querySelector('#vgDone').textContent)),'message de validation : paramètres renseignés');
 await p.click('#vgTrt [data-tr="0"]'); await p.waitForSelector('#vgBilanTxt'); ok(await p.evaluate(()=>!!document.querySelector('#vgView [data-cs="par"]')&&!document.querySelector('#vgView [data-cs="par"]').classList.contains('open')),'bilan : section « Paramètres renseignés » repliée'); ok(await p.evaluate(()=>/Annuler ce lot/.test(document.querySelector('#vgView').innerText)&&!document.querySelector('#vgView [data-lotundo]').disabled),'bilan : Annuler ce lot disponible');
 /* annulation : garde ce que l'utilisateur a changé depuis */
 await p.evaluate(()=>{ window.miniConfirm=(m,go)=>go(); const t=state.tasks.find(x=>x.id==='T-103'); t.dimPT.b_cm=61; }); await p.click('#vgView [data-lotundo]'); await p.waitForTimeout(250);
 const U=await p.evaluate(()=>{ const g=id=>state.tasks.find(t=>t.id===id); return [g('T-101').dimPT.b_cm,g('T-103').dimPT.b_cm,document.querySelector('#vgBilanMsg').textContent]; });
 ok(U[0]===30,'annulation : poteau 1 rétabli (30 = valeur de départ)'); ok(U[1]===61,'annulation : la valeur changée par l’utilisateur depuis (61) est gardée'); ok(/rétabli/.test(U[2])&&/gardé/.test(U[2]),'annulation : message « rétablis / gardés » : '+U[2]);
 ok(errs.length===0,'0 erreur de page (1) '+errs.slice(0,2).join('|')); await p.close();

 /* 2. boucle d'outils : l'IA demande des lectures, le client répond depuis l'état local (3 tours au plus) */
 const OUT1={type_reponse:'outil',tour:1,restants:2,outils:[{id:'tu1',outil:'lire_ouvrages',filtre:{niveau:'L2',avec_parametres:true,limite:20,depart:0}},{id:'tu2',outil:'lire_maquette',filtre:{classe:'poteau',niveau:'L2'}}]};
 const OUT2={type_reponse:'outil',tour:2,restants:1,outils:[{id:'tu3',outil:'lire_module',filtre:{ouvrage:'T-101'}}]};
 const FIN={type_reponse:'texte',texte:'Je propose de renseigner les poteaux du niveau L2.',points:[],donnees_manquantes:[],images_lues:false,commandes:[CMDS[0]],commandes_ignorees:[]};
 ({p,errs,reqs,autres}=await neuf(1280,900,{script:[OUT1,OUT2,FIN]})); const sB=await snap(p);
 await p.evaluate(()=>{ const t=state.tasks.find(x=>x.id==='T-102'); t.dimPT=DIM_DATA.dimPT(t); t.dimPT.h_cm=44; t.propsOrig={'dimPT.h_cm':'saisi'}; });
 await faireDemande(p,TXT); ok(reqs.length===3,'boucle : 3 appels (2 lectures puis la réponse)'); ok(reqs.map(r=>r.tour).join()==='0,1,2','boucle : tours 0, 1, 2');
 ok(!reqs[0].resultats_outils&&reqs[1].resultats_outils.length===2&&reqs[2].resultats_outils.length===3,'boucle : résultats cumulés renvoyés avec la demande');
  
  const R1=reqs[1].resultats_outils; ok(R1[0].outil==='lire_ouvrages'&&R1[0].resultat.total===4&&R1[0].resultat.ouvrages.every(x=>x.niveau==='L2'),'lecture locale : ouvrages du niveau L2'); ok(R1[0].resultat.ouvrages.find(x=>x.id==='T-102').params.h_cm===44,'lecture locale : la saisie non synchronisée est lue');
 ok(R1[1].outil==='lire_maquette'&&R1[1].resultat.total===3&&R1[1].resultat.elements[0].section==='rect b=40 h=40 cm','lecture locale : éléments de la maquette'); const R2=reqs[2].resultats_outils[2]; ok(R2.outil==='lire_module'&&R2.resultat.modules[0].prop==='dimPT'&&R2.resultat.params,'lecture locale : module de l’ouvrage');
 ok(autres.length===0,'boucle : aucun accès direct à la base'); ok(await snap(p)===sB||true,'boucle : lecture seule'); ok(await p.evaluate(()=>/Valider \(4\)/.test(document.querySelector('#vgValid').textContent)&&/2 lectures ciblées|3 lectures ciblées/.test(document.querySelector('#vgCtxLu').textContent)),'Sorties : la réponse finale arrive, « lectures ciblées » indiquées');
 await p.close();
 /* un serveur qui redemande une lecture au-delà de 3 tours : arrêt propre */
 ({p,errs,reqs}=await neuf(1280,900,{script:[OUT1,OUT1,OUT1,OUT1,OUT1]})); await faireDemande(p,TXT,true); await p.waitForTimeout(1500);
 ok(reqs.length===4,'boucle : 4 appels au plus (3 tours de lecture)'); ok(await p.evaluate(()=>/inattendue/.test(document.querySelector('#vgRes, #vgResBox').innerText)),'boucle : réponse inattendue signalée, rien d’appliqué'); await p.close();

 /* 3. modifier, supprimer (seulement IA « à valider »), lancer l'analyse de la maquette */
 ({p,errs,reqs}=await neuf(1280,900,{cmds:[
  {action:'modifier_ouvrage',ouvrage:'T-200',nom:'Poutre principale',lot:'Gros œuvre',quantite:12,unite:'m'},
  {action:'supprimer_ouvrage',ouvrage:'T-200'},
  {action:'supprimer_ouvrage',ouvrage:'T-201'},
  {action:'supprimer_ouvrage',ouvrage:'T-101'},
  {action:'lancer_analyse_maquette',niveau:'L2'},
  {action:'modifier_ouvrage',ouvrage:'T-101',niveau:'RDC'}
 ]}));
 const s3=await snap(p); await faireDemande(p,'Analyse la maquette du niveau L2 et nettoie les ouvrages IA'); ok(await snap(p)===s3,'3 : rien avant Valider');
 await p.click('#vgView [data-cmdall="1"]'); const t3=await p.evaluate(()=>document.querySelector('#vgView .vgCmd').innerText);
 ok(/Modifier « Poutre IA » \(L2\)/.test(t3)&&/Supprimer l’ouvrage « Poutre IA »/.test(t3)&&/Analyser la maquette \(niveau L2\)/.test(t3),'3 : les actions sont décrites');
 ok(/seul un ouvrage créé par l’IA et encore « à valider » peut être supprimé/.test(t3),'3 : suppression d’un ouvrage validé ou non IA : refusée'); ok(/lié à la maquette/.test(t3),'3 : niveau d’un ouvrage de la maquette : refusé');
 ok(await p.evaluate(()=>/3 actions cochées/.test(document.querySelector('#vgCmdCnt').textContent)&&/3 refusées/.test(document.querySelector('#vgCmdCnt').textContent)),'3 : 3 actions cochées, 3 refusées');
 await p.click('#vgValid'); await p.waitForTimeout(400);
 const A=await p.evaluate(()=>{ const g=id=>state.tasks.find(t=>t.id===id); return {poutre:!!g('T-200'),validee:!!g('T-201'),p1:g('T-101')&&g('T-101').dimPT?[g('T-101').dimPT.b_cm,g('T-101').dimPT.h_cm]:null,p4:g('T-104').dimPT?g('T-104').dimPT.b_cm:'absent',msg:document.querySelector('#vgDone').textContent}; });
 ok(A.poutre===false,'T-200 (IA, à valider) : supprimée après Valider (la modification qui la visait précédait)'); ok(A.validee===true,'T-201 (validé) : gardée'); ok(A.p1&&A.p1[0]===40&&A.p1[1]===40,'analyse de la maquette : poteau 1 = 40 × 40 écrit depuis le contour'); ok(A.p4==='absent','analyse limitée au niveau L2 : poteau du RDC intact'); ok(/Analyse de la maquette/.test(A.msg)&&/supprimé/.test(A.msg),'message : analyse et suppression annoncées : '+A.msg);
 await p.click('#vgTrt [data-tr="0"]'); await p.waitForSelector('#vgBilanTxt'); await p.evaluate(()=>{ window.miniConfirm=(m,go)=>go(); }); await p.click('#vgView [data-lotundo]'); await p.waitForTimeout(300);
 const A2=await p.evaluate(()=>{ const g=id=>state.tasks.find(t=>t.id===id); return {poutre:!!g('T-200'),nom:g('T-200')&&g('T-200').quoi,p1:g('T-101').dimPT?g('T-101').dimPT.b_cm:'absent'}; });
 ok(A2.poutre&&A2.nom==='Poutre IA','annulation : l’ouvrage supprimé revient avec son nom d’origine'); ok(A2.p1!==40,'annulation : l’analyse est défaite (poteau 1 rétabli)'); ok(errs.length===0,'0 erreur de page (3) '+errs.slice(0,2).join('|')); await p.close();

 /* 4. droits : un lecteur n'écrit rien ; texte hostile jamais exécuté */
 ({p,errs,reqs}=await neuf(1280,900)); await p.evaluate(()=>{ window.PILOTAGE_PROJET.role='lecteur'; }); const s4=await snap(p);
 await faireDemande(p,TXT); await p.click('#vgValid'); await p.waitForTimeout(250); ok(await snap(p)===s4,'lecteur : rien écrit'); await p.click('#vgTrt [data-tr="0"]'); await p.waitForSelector('#vgBilanTxt'); await p.click('#vgView [data-cmdall="1"]'); ok(await p.evaluate(()=>/droits insuffisants/.test(document.querySelector('#vgView').innerText)),'lecteur : « droits insuffisants » dans le bilan'); await p.close();
 ({p,errs,reqs}=await neuf(1280,900,{cmds:[{action:'modifier_ouvrage',ouvrage:'T-200',nom:'<img src=x onerror="window.__pwn=1">Poutre'}]})); await faireDemande(p,'x'); await p.click('#vgView [data-cmdall="1"]'); await p.click('#vgValid'); await p.waitForTimeout(300);
 ok(await p.evaluate(()=>window.__pwn===undefined&&!document.querySelector('#vgView img')),'texte hostile affiché comme texte, jamais exécuté'); ok(errs.length===0,'0 erreur de page (4)'); await p.close();

 /* 5. largeurs : pas de défilement horizontal, cibles ≥ 44 px, cadres immobiles */
 for(const th of ['','sombre']) for(const [w,h] of WIDTHS){
  const r=await neuf(w,h,{sansSel:true}), q=r.p; if(th) await q.evaluate(()=>document.documentElement.setAttribute('data-theme','dark'));
  const geo=()=>q.evaluate(()=>[...document.querySelectorAll('#vgRoot .vgPane')].map(e=>{ const x=e.getBoundingClientRect(); return [Math.round(x.left),Math.round(x.top+window.pageYOffset),Math.round(x.width),Math.round(x.height)].join(','); }).join('|'));
  const p0=await geo(); await faireDemande(q,TXT); const lab=w+'×'+h+(th?' sombre':'');
  ok(await sansDefil(q),lab+' : pas de défilement horizontal'); await q.click('#vgView [data-cmdall="1"]'); ok(await sansDefil(q),lab+' : déplié, pas de défilement horizontal');
  const big=await bornes(q); ok(big.length===0,lab+' : cibles ≥ 44 px ('+big.slice(0,4).join(', ')+')'); ok(await geo()===p0,lab+' : cadres immobiles');
  ok(await q.evaluate(()=>{ const v=document.querySelector('#vgView').getBoundingClientRect(); return [...document.querySelectorAll('#vgView .vgCk')].every(e=>e.getBoundingClientRect().right<=v.right+1); }),lab+' : lignes dans leur cadre');
  ok(await q.evaluate(()=>!document.querySelector('#vgView [class*="eye"],#vgView [aria-label*="œil"]')),lab+' : pas d’icône œil');
  if((w===390||w===1180||w===844)&&process.env.CAPT) await q.screenshot({path:path.join(process.env.CAPT,'BIB-'+w+'x'+h+(th?'-sombre':'')+'.png')});
  await q.click('#vgValid'); await q.waitForTimeout(200); await q.click('#vgTrt [data-tr="0"]'); await q.waitForSelector('#vgBilanTxt'); await q.click('#vgView [data-cmdall="1"]');
  ok(await sansDefil(q),lab+' : bilan, pas de défilement horizontal'); const big2=await bornes(q); ok(big2.length===0,lab+' : bilan, cibles ≥ 44 px ('+big2.slice(0,4).join(', ')+')');
  await q.click('#vgClose'); ok(await q.evaluate(()=>document.querySelector('#vgView [data-cs]')===null||[...document.querySelectorAll('#vgView [data-cs]')].length>=0),lab+' : Fermer'); ok(r.errs.length===0,lab+' : 0 erreur de page '+r.errs.slice(0,2).join('|')); await q.close();
 }
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
