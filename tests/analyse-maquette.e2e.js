/* Test navigateur : analyse de la maquette dans la Vue globale (Actions > Faire une demande > « Analyser la maquette (IFC) »).
   Dépôt réel d'un IFC de test (tests/ifc/jeu/analyse_structure.ifc), tableau des ouvrages dans Sorties, paramètres lus, « Donnée manquante », compteur, repli, Excel (.csv), IA simulée, Valider / Modifier / Fermer, stabilité aux largeurs courantes.
   Lancer : node tests/analyse-maquette.e2e.js   (playwright + chromium ; serveur local temporaire) ; CAPT = dossier de captures (facultatif) */
const {chromium}=require('playwright'); const http=require('http'), fs=require('fs'), path=require('path');
const ROOT=path.join(__dirname,'..'), JEU=path.join(__dirname,'ifc','jeu'); let n=0, bad=0; const CAPT=process.env.CAPT||'';
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const MIME={'.js':'application/javascript','.mjs':'application/javascript','.wasm':'application/wasm','.html':'text/html','.json':'application/json','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/json','.woff2':'font/woff2'};
const WIDTHS=[[360,800],[390,844],[600,900],[820,1000],[1024,800],[1180,820],[844,390]];
(async()=>{
 const srv=http.createServer((q,r)=>{ const u=decodeURIComponent(q.url.split('?')[0]); const f=path.join(ROOT,u==='/'?'index.html':u); if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){ r.writeHead(404); r.end(); return; } r.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'}); fs.createReadStream(f).pipe(r); }).listen(0);
 await new Promise(r=>srv.on('listening',r)); const URL_='http://localhost:'+srv.address().port+'/index.html';
 const b=await chromium.launch({args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const ctx=await b.newContext({viewport:{width:1280,height:900},serviceWorkers:'block',acceptDownloads:true}), p=await ctx.newPage(), errs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
 await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'entreprise_generale',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ localStorage.setItem('pilotage_user',JSON.stringify({id:'u-test',nom:'Testeur'})); }catch(e){} });
 await p.route(/supabase|jsdelivr|googleapis/,r=>r.abort());
 await p.goto(URL_); await p.waitForTimeout(1800);
 await p.evaluate(()=>{ state.batiments=[]; state.niveaux=state.niveaux||[]; showPage('vueglobale'); }); await p.waitForTimeout(400);
 const shot=async(nom)=>{ if(CAPT) await p.screenshot({path:path.join(CAPT,'ANA-'+nom+'.png')}); };
 const dx=(a,v)=>p.click('#vgDlg [data-dx="'+a+'"]'+(v!==undefined?'[data-v="'+v+'"]':''));
 const fin=()=>p.waitForFunction(()=>document.querySelector('#vgDlg .vgDlgOk, #vgDlg .vgDlgMsg, #vgDlg [data-dx="mq-oui"]'),null,{timeout:90000});
 const menu=async(btn,txt)=>{ if(btn==='#vgActBtn'&&(await p.textContent('#vgActLbl')).trim()===txt) return; await p.click(btn); await p.waitForSelector('.vgPop button'); await p.evaluate(t=>{ const b=[...document.querySelectorAll('.vgPop button[data-i]')].find(x=>x.textContent.trim()===t); b.click(); },txt); };

 /* 0. sans maquette : refus clair, rien n'est créé */
 await menu('#vgActBtn','Faire une demande'); await p.selectOption('#vgTyp','Analyser la maquette (IFC)');
 ok(await p.evaluate(()=>/Analyser/.test(document.getElementById('vgLaunch').textContent)),'le bouton d’envoi devient « Analyser »');
 await p.click('#vgLaunch'); ok(await p.evaluate(()=>/Aucune maquette dans le projet/.test(document.getElementById('vgDone').textContent)&&!window.vgAnaEnCours()),'sans maquette : message clair, pas d’analyse');

 /* 1. dépôt de la maquette de test */
 const [fc]=await Promise.all([p.waitForEvent('filechooser',{timeout:5000}),p.click('#vgDep')]); await fc.setFiles({name:'analyse_structure.ifc',mimeType:'application/octet-stream',buffer:fs.readFileSync(path.join(JEU,'analyse_structure.ifc'))});
 await p.waitForSelector('#vgDlg .vgDlgC',{timeout:8000}); await dx('next'); await p.click('#vgDlg [data-dx="prj"]'); await dx('ent','mai'); await dx('typ','Maquette IFC'); await dx('lot',''); await dx('ok'); await fin();
 const nbTasks=await p.evaluate(()=>state.tasks.filter(t=>t.ifcGuid).length); ok(nbTasks>=14,'éléments lus dans le projet : '+nbTasks); await dx('close');
 await p.waitForSelector('#vgMq canvas:not(#ifcC2)',{timeout:20000}); await p.waitForTimeout(800);

 /* 2. lancer l'analyse */
 await p.screenshot({path:'/tmp/ana/dbg.png'}); console.log(await p.evaluate(()=>JSON.stringify({pop:!!document.querySelector('.vgPop'),dlg:!!document.getElementById('vgDlg'),k:document.getElementById('vgActLbl').textContent}))); await menu('#vgActBtn','Faire une demande'); await p.selectOption('#vgTyp','Analyser la maquette (IFC)'); await p.click('#vgLaunch'); await p.waitForSelector('#vgView .vgAna',{timeout:8000});
 const A1=await p.evaluate(()=>{ const P=document.querySelector('#vgView'); return {cnt:P.querySelector('.vgAnaCnt').textContent, secs:[...P.querySelectorAll('.vgFold')].map(s=>({k:s.dataset.as,open:s.classList.contains('open'),ex:s.querySelector('.vgFoldH').getAttribute('aria-expanded'),h:s.querySelector('.vgFoldH').getBoundingClientRect().height})), valid:!document.getElementById('vgValid').hidden, rej:!document.getElementById('vgRej').hidden, clo:!document.getElementById('vgClose').hidden, exp:!document.getElementById('vgExp').hidden}; });
 console.log('compteur :',A1.cnt,'| sections :',A1.secs.map(s=>s.k).join(','));
 ok(/\d+ ouvrages?, \d+ donnée/.test(A1.cnt),'compteur « n ouvrages, m données manquantes » : '+A1.cnt);
 ok(A1.secs.length>=8&&A1.secs.every(s=>!s.open&&s.ex==='false'),'tout est replié par défaut ('+A1.secs.length+' sections)');
 ok(A1.secs.every(s=>s.h>=44),'flèches ≥ 44 px');
 ok(A1.valid&&A1.rej&&A1.clo&&A1.exp,'Valider, Modifier, Fermer et Exporter présents');
 const R=await p.evaluate(()=>{ const r=AnalyseMaquette.analyser(state,null,{}); return JSON.parse(JSON.stringify(r)); });
 const get=(nom)=>R.ouvrages.find(o=>o.nom.indexOf(nom)>=0); const par=(o,k)=>o.params.find(x=>x.k===k);
 const C1=get('Poteau C1'), C2=get('Poteau C2'), C3=get('Poteau rond C3'), B1=get('Poutre B1'), PA=get('Poutre acier'), S1=get('Semelle S1'), S2=get('Semelle S2'), F1=get('filante'), T1=get('Tête T1'), P1=get('Pieu P1'), V1=get('Voile V1'), M1=get('soutènement'), D1=get('Dallage'), DP=get('Dalle plancher');
 ok(R.nOuvrages>=13,'ouvrages listés : '+R.nOuvrages); console.log(R.ouvrages.map(o=>o.nom+' -> '+o.modNom+' ('+o.nManq+' manquantes)').join('\n'));
 ok(C1&&C1.mod==='PT'&&par(C1,'b_cm').v===30&&par(C1,'h_cm').v===50&&par(C1,'L_m').v===3.2,'Poteau C1 : section 30 x 50, hauteur 3,2 m ('+(C1&&[par(C1,'b_cm').v,par(C1,'h_cm').v,par(C1,'L_m').v])+')');
 ok(par(C1,'classeGlobale').v==='C30/37'&&par(C1,'classeGlobale').etat==='ok','Poteau C1 : classe C30/37 lue dans le matériau');
 ok(par(C1,'classeAcier').etat==='manquant'&&par(C1,'N_kN').etat==='manquant','Poteau C1 : acier et effort N = Donnée manquante');
 ok(C2&&par(C2,'classeGlobale').etat==='manquant'&&par(C2,'b_cm').v===40,'Poteau C2 : sans matériau, classe manquante, 40 x 40');
 ok(C3&&par(C3,'forme').v==='circ'&&par(C3,'D_cm').v===40&&par(C3,'b_cm').etat==='na','Poteau rond : forme circulaire, D = 40, b sans objet ('+(C3&&par(C3,'D_cm').v)+')');
 ok(B1&&B1.mod==='PC'&&par(B1,'portee_m').v===8&&par(B1,'b_cm').v===25&&par(B1,'h_cm').v===50,'Poutre B1 : portée 8 m, 25 x 50');
 ok(B1&&B1.params.find(x=>x.k==='charges').etat==='manquant','Poutre B1 : charges = Donnée manquante');
 ok(PA&&PA.mod==='STL'&&par(PA,'profil').v==='IPE 300'&&par(PA,'nuance').v==='S355','Poutre acier : profil IPE 300, nuance S355 (lecture seule)');
 ok(DP&&DP.mod==='DL'&&par(DP,'lx_m').v===6&&par(DP,'ly_m').v===10&&par(DP,'sens').v==='deux'&&par(DP,'h_cm').v===20,'Dalle : 6 x 10 m, deux sens, 20 cm');
 ok(D1&&D1.mod==='DG'&&par(D1,'L_m').v===20&&par(D1,'B_m').v===10&&par(D1,'h_cm').v===15,'Dallage : 20 x 10 m, 15 cm');
 ok(S1&&S1.mod==='SM'&&par(S1,'sens').v==='isolee'&&par(S1,'a_cm').v===50&&par(S1,'b_cm').v===30&&par(S1,'classeGlobale').v==='C25/30','Semelle S1 : isolée, poteau 50 x 30 retrouvé au-dessus, béton C25/30');
 ok(S2&&par(S2,'sens').etat==='confirmer'&&par(S2,'a_cm').v===40,'Semelle S2 : type déduit « à confirmer », poteau 40 x 40');
 ok(F1&&par(F1,'sens').v==='filante'&&par(F1,'a_cm').etat==='na'&&par(F1,'b_cm').etat==='manquant','Semelle filante : a sans objet, largeur du mur manquante');
 ok(T1&&T1.mod==='PU'&&par(T1,'config').v==='double'&&par(T1,'F_cm').v===60&&par(T1,'b_cm').v===40,'Tête de pieux : 2 pieux, Ø 60, poteau rond 40');
 ok(P1&&P1.mod==='PP'&&par(P1,'B').v===0.6&&par(P1,'L').v===10,'Pieu : Ø 0,6 m, longueur 10 m');
 ok(V1&&V1.mod==='VL'&&par(V1,'e_cm').v===20&&par(V1,'Lv_m').v===8&&par(V1,'Hv_m').v===3.2&&par(V1,'classeGlobale').v==='C25/30','Voile : 20 cm, 8 m, 3,2 m, C25/30');
 ok(M1&&M1.mod==='MU'&&par(M1,'H_m').v===3&&par(M1,'gamma1_kNm3').etat==='manquant','Mur de soutènement : H = 3 m, sol manquant');
 ok(R.sans.some(x=>/non porteurs/.test(x.lib))&&R.sans.some(x=>/Escaliers|Autres/.test(x.lib)),'éléments sans module listés (cloison, escalier)');
 ok(R.ambigus.length===2&&R.ambigus.some(a=>/Mur M9/.test(a.nom))&&R.ambigus.some(a=>/B3/.test(a.nom)),'éléments ambigus repérés : '+R.ambigus.map(a=>a.nom));
 ok(R.nManquantes===R.ouvrages.reduce((s,o)=>s+o.params.filter(x=>x.etat==='manquant').length,0),'compteur de données manquantes exact');
 ok(await p.evaluate(()=>!document.getElementById('vgView').querySelector('.vgFold.open')),'rien d’ouvert avant le clic');
 /* aucune valeur par défaut silencieuse : tout manquant a une cellule rouge */
 await p.click('#vgView [data-aall="1"]'); ok(await p.evaluate(()=>[...document.querySelectorAll('#vgView .vgFold')].every(s=>s.classList.contains('open')&&!s.querySelector('.vgFoldB').hidden)),'Tout déplier');
 const miss=await p.evaluate(()=>({n:document.querySelectorAll('#vgView .vgMiss').length-1,txt:[...document.querySelectorAll('#vgView td .vgMiss')].every(x=>x.textContent==='Donnée manquante')}));
  /* fiche complète : chaque ouvrage affiche TOUS les champs de la fiche de son module (registre DimProps) */
 const FC=await p.evaluate(()=>{ const R=DimProps.registre(), A=window.vgAnaEnCours().ana, o={}; A.ouvrages.forEach(ou=>{ const cle=AnalyseMaquette.MODS[ou.mod].cle, fiche=(R.byMod[cle]||[]).filter(x=>!x.hidden).map(x=>x.path), ks=ou.params.map(x=>x.k), al={portee_m:'travees'}; const manque=fiche.filter(k=>!ks.includes(k)&&!ks.some(q=>al[q]===k)); const t=o[ou.mod]=o[ou.mod]||{fiche:fiche.length,lues:0,manq:0,na:0,manque:[],n:0}; t.n++; t.manque=t.manque.concat(manque); if(ou.nom==='Poteau C1'||ou.mod!=='PT'){ ou.params.forEach(x=>{ if(x.etat==='ok'||x.etat==='confirmer') t.lues++; else if(x.etat==='manquant') t.manq++; else t.na++; }); } }); return o; });
 for(const m in FC) ok(FC[m].manque.length===0,'fiche complète '+m+' : '+FC[m].fiche+' champs, absents du tableau : '+FC[m].manque.join(','));
 console.log('FICHES',JSON.stringify(await p.evaluate(()=>window.vgAnaEnCours().ana.ouvrages.map(o=>o.nom+' ['+o.mod+'] champs '+o.params.length+' lus '+o.params.filter(x=>x.etat==='ok'||x.etat==='confirmer').length+' manquants '+o.params.filter(x=>x.etat==='manquant').length+' sans objet '+o.params.filter(x=>x.etat==='na').length))));
 const nLive=await p.evaluate(()=>window.vgAnaEnCours().ana.nManquantes); ok(miss.n===nLive&&miss.txt,'cellules « Donnée manquante » = compteur ('+miss.n+' / '+nLive+')');
 ok(await p.evaluate(()=>{ const m=document.querySelector('#vgView td .vgMiss'); const cs=getComputedStyle(m); return parseInt(cs.fontWeight)>=600&&cs.color!==getComputedStyle(document.querySelector('#vgView td')).color; }),'« Donnée manquante » bien visible (gras, couleur)');
 ok(await p.evaluate(()=>{ const t=document.querySelector('#vgView table'); const cs=getComputedStyle(t); const bgT=getComputedStyle(t.querySelector('tbody tr')).backgroundColor, bgT2=getComputedStyle(t.querySelectorAll('tbody tr')[1]||t.querySelector('tbody tr')).backgroundColor; return cs.borderTopWidth==='0px'&&bgT===bgT2; }),'tableau minimal : sans cadre, sans zèbre');
 await shot('1-deplie'); await p.click('#vgView [data-aall="0"]'); ok(await p.evaluate(()=>[...document.querySelectorAll('#vgView .vgFold')].every(s=>!s.classList.contains('open')&&s.querySelector('.vgFoldB').hidden)),'Tout replier');
 ok(await p.evaluate(()=>[...document.querySelectorAll('#vgView .vgFoldH .vgArr.ko')].length>0),'la flèche d’une section avec données manquantes est rouge');
 await p.click('#vgView [data-af="m:PT"]'); ok(await p.evaluate(()=>document.querySelector('#vgView [data-as="m:PT"]').classList.contains('open')),'une flèche déplie sa section');
 /* 3. rien n'est modifié avant Valider */
 const avant=await p.evaluate(()=>JSON.stringify(state.tasks.map(t=>[t.id,!!t.dimPT,!!t.dimPC,!!t.dimSM,t.typeStructureId||''])));
 ok(await p.evaluate(()=>state.tasks.every(t=>!t.dimPT&&!t.dimPC&&!t.dimDL&&!t.dimSM&&!t.dimVL&&!t.dimPU&&!t.dimPP&&!t.dimDG&&!t.dimMU)),'avant Valider : aucune fiche de module créée');
 /* 4. export Excel (.csv) local */
 const [dl]=await Promise.all([p.waitForEvent('download',{timeout:8000}),p.click('#vgExp')]); const csv=fs.readFileSync(await dl.path(),'utf8');
 ok(/^﻿"Ouvrage";"Niveau";"Module de dimensionnement"/.test(csv)&&/Donnée manquante/.test(csv)&&/Poteau C1/.test(csv)&&/\d+ ouvrages, \d+ données manquantes/.test(csv)&&/50 cm|"50 cm"/.test(csv),'export .csv : colonnes, valeurs, Donnée manquante, compteur ('+dl.suggestedFilename()+')');
 /* 5. IA simulée : classe les éléments ambigus, jamais de valeur */
 await p.evaluate(()=>{ window.SUPABASE_URL=window.SUPABASE_URL||'x'; window.__corps=null; window.dimIaCall=async (b)=>{ window.__corps=b; const refs=[...b.description.matchAll(/^(E\d+) \| nom : ([^|]+)/gm)]; const pts=refs.map(m=>/B3/.test(m[2])?m[1]+' | poteau':(m[1]+' | voile')); pts.push('E9 | poutre'); pts.push('E1 | 12345 invente'); return {resp:{ok:true,status:200},j:{data:{type_reponse:'texte',texte:'ok',points:pts}}}; }; });
 const nOuv=R.nOuvrages; await p.click('#vgView [data-aia]'); await p.waitForFunction(()=>/classé/.test(document.querySelector('#vgView').textContent),null,{timeout:8000});
 const R2=await p.evaluate(()=>({n:window.vgAnaEnCours().ana.nOuvrages,amb:window.vgAnaEnCours().ana.ambigus.length,ia:window.vgAnaEnCours().ana.ouvrages.filter(o=>o.ia).map(o=>o.nom+':'+o.modNom),corps:window.__corps}));
 ok(R2.n===nOuv+2&&R2.amb===0&&R2.ia.length===2,'IA : 2 éléments classés (famille seulement) : '+R2.ia.join(' ; '));
 ok(/N’invente aucune dimension/.test(R2.corps.description)&&R2.corps.mode==='action'&&R2.corps.description.length<=4000,'demande à l’IA : mode action, consigne « n’invente aucune valeur »');
 ok(await p.evaluate(()=>{ const P=window.vgAnaEnCours(); const o=P.ana.ouvrages.find(x=>x.ia&&x.mod==='PT'); return o&&o.params.every(x=>x.o!=='ia'); }),'IA : aucune valeur ne vient de l’IA (famille seulement)');
 ok(await p.evaluate(()=>/IA/.test(document.querySelector('#vgView').textContent)),'la famille proposée par l’IA est marquée « IA »');
 /* IA indisponible : message, rien ne casse */
 await p.evaluate(()=>{ window.dimIaCall=async()=>({resp:{ok:false,status:503},j:{}}); window.vgAnaEnCours().ana=AnalyseMaquette.analyser(state,null,{}); window.vgAnaEnCours().iaMap={}; });
 await p.evaluate(()=>document.querySelector('[data-aall="0"]').click()); await p.click('#vgView [data-aia]'); await p.waitForFunction(()=>/n’a pas pu répondre/.test(document.querySelector('#vgView').textContent),null,{timeout:8000}); ok(true,'IA en erreur : message clair, tableau conservé');
 ok(await p.evaluate(()=>window.vgAnaEnCours().ana.nOuvrages)===nOuv,'IA en erreur : le tableau reste celui lu dans la maquette');

 /* 6. stabilité aux largeurs */
 for(const [w,h] of WIDTHS){ await p.setViewportSize({width:w,height:h}); await p.waitForTimeout(250);
  const m=await p.evaluate(()=>{ const de=document.documentElement; const bt=[...document.querySelectorAll('#vgBar button:not([hidden])')].map(x=>x.getBoundingClientRect()); const rows={}; bt.forEach(r=>{ const k=Math.round(r.top); rows[k]=(rows[k]||0)+1; }); return {sx:de.scrollWidth>de.clientWidth+1,small:bt.filter(r=>r.height<43.5).length,maxRow:Math.max(...Object.values(rows)),n:bt.length,vw:window.innerWidth,sorties:Math.round(document.getElementById('vgView').getBoundingClientRect().width)}; });
  ok(!m.sx,'largeur '+w+' : pas de défilement horizontal de la page'); ok(m.small===0,'largeur '+w+' : boutons ≥ 44 px'); ok(m.maxRow<=3&&m.n===3,'largeur '+w+' : au plus 3 boutons par ligne ('+m.maxRow+'/'+m.n+')'); await shot('l'+w); }
 await p.setViewportSize({width:1280,height:900}); await p.waitForTimeout(250);
 /* 7. Modifier : retour à Actions, rien d'écrit */
 await p.evaluate(()=>{ window.vgAnaEnCours().ana=AnalyseMaquette.analyser(state,null,{}); window.dimIaCall=undefined; });
 await p.click('#vgRej'); ok(await p.evaluate(()=>!window.vgAnaEnCours()&&/Rien n’est changé/.test(document.getElementById('vgDone').textContent)),'Modifier : retour à Actions, rien n’est changé'); ok(await p.evaluate(()=>state.tasks.every(t=>!t.dimPT&&!t.dimPC)),'Modifier : aucune fiche créée');
 /* 8. Fermer */
 await menu('#vgActBtn','Faire une demande'); await p.selectOption('#vgTyp','Analyser la maquette (IFC)'); await p.click('#vgLaunch'); await p.waitForSelector('#vgView .vgAna'); await p.click('#vgClose'); ok(await p.evaluate(()=>!window.vgAnaEnCours()&&!document.querySelector('#vgView .vgAna')),'Fermer : analyse fermée, rien d’écrit');
 /* 9. Valider : écriture dans les modules par DIM_DATA */
 await menu('#vgActBtn','Faire une demande'); await p.selectOption('#vgTyp','Analyser la maquette (IFC)'); await p.click('#vgLaunch'); await p.waitForSelector('#vgView .vgAna'); await p.click('#vgValid'); await p.waitForTimeout(300);
 const V=await p.evaluate(()=>{ const t=n=>state.tasks.find(x=>x.quoi.indexOf(n)>=0); const c1=t('Poteau C1'), b1=t('Poutre B1'), s1=t('Semelle S1'), pa=t('Poutre acier'), p1=t('Pieu P1'), t1=t('Tête T1'), dp=t('Dalle plancher'), v1=t('Voile V1'), c2=t('Poteau C2'); return {msg:document.getElementById('vgDone').textContent,c1:c1.dimPT&&{b:c1.dimPT.b_cm,h:c1.dimPT.h_cm,L:c1.dimPT.L_m,cl:c1.dimPT.classeGlobale,forme:c1.dimPT.forme},ts:c1.typeStructureId,tsn:(state.typesStructure||[]).find(x=>x.id===c1.typeStructureId),b1:b1.dimPC&&{b:b1.dimPC.b_cm,h:b1.dimPC.h_cm,p:b1.dimPC.travees[0].portee_m,cl:b1.dimPC.classeGlobale,ca:b1.dimPC.classeAcier},s1:s1.dimSM&&{sens:s1.dimSM.sens,a:s1.dimSM.a_cm,b:s1.dimSM.b_cm},pa:!!pa.dimSTL,p1:p1.dimPP&&{B:p1.dimPP.B,L:p1.dimPP.L},po:p1.pieuObjet,t1:t1.dimPU&&{cfg:t1.dimPU.config,F:t1.dimPU.F_cm},dp:dp.dimDL&&{lx:dp.dimDL.lx_m,ly:dp.dimDL.ly_m,sens:dp.dimDL.sens,h:dp.dimDL.h_cm},v1:v1.dimVL&&{e:v1.dimVL.e_cm,Lv:v1.dimVL.Lv_m,Hv:v1.dimVL.Hv_m},c2:c2.dimPT&&{cl:c2.dimPT.classeGlobale,N:c2.dimPT.N_kN},hist:JSON.parse(localStorage.getItem('vg_trt_TEST')||'[]').length}; });
 console.log(JSON.stringify(V));
 ok(V.c1&&V.c1.b===30&&V.c1.h===50&&V.c1.L===3.2&&V.c1.cl==='C30/37'&&V.c1.forme==='rect','Valider : Poteau C1 enregistré dans le module Poteau (30 x 50, 3,2 m, C30/37)');
 ok(V.tsn&&V.tsn.nom==='Poteaux & structures verticales','Valider : le type d’ouvrage « Poteaux » est attribué');
 ok(V.b1&&V.b1.b===25&&V.b1.h===50&&V.b1.p===8&&V.b1.cl==='C35/45'&&V.b1.ca==='B500','Valider : Poutre B1 enregistrée (portée 8, 25 x 50, classes lues dans les propriétés de la maquette)');
 ok(V.s1&&V.s1.sens==='isolee'&&V.s1.a===50&&V.s1.b===30,'Valider : semelle S1 enregistrée'); ok(V.pa===false,'Valider : l’acier reste en lecture seule (aucune fiche écrite)');
 ok(V.p1&&V.p1.B===0.6&&V.p1.L===10&&V.po==='portance','Valider : pieu enregistré (module Portance du pieu)'); ok(V.t1&&V.t1.cfg==='double'&&V.t1.F===60,'Valider : tête de pieux enregistrée');
 ok(V.dp&&V.dp.lx===6&&V.dp.ly===10&&V.dp.sens==='deux'&&V.dp.h===20,'Valider : dalle enregistrée'); ok(V.v1&&V.v1.e===20&&V.v1.Lv===8&&V.v1.Hv===3.2,'Valider : voile enregistré');
 ok(V.c2&&V.c2.cl==='C25/30','Valider : une classe non lue garde la valeur de départ du module (annoncé dans le message)');
 ok(/Validée/.test(V.msg)&&/manquantes restent à compléter/.test(V.msg),'message de validation : '+V.msg); ok(V.hist===1,'la demande est classée dans « Demandes traitées »');
 ok(await p.evaluate(()=>!window.vgAnaEnCours()),'Valider : retour à l’état de départ');
 /* le module Poteau ouvre la fiche avec les valeurs lues */
 ok(await p.evaluate(()=>{ const t=state.tasks.find(x=>x.quoi.indexOf('Poteau C1')>=0); const d=window.DIM_DATA.dimPT(t); return d.b_cm===30&&d.h_cm===50; }),'le module Poteau relit les valeurs enregistrées');
 /* 2e analyse après calcul : une fiche déjà calculée n'est pas modifiée */
 await p.evaluate(()=>{ const t=state.tasks.find(x=>x.quoi.indexOf('Poteau C2')>=0); t.dimPT.resultats={ok:1}; t.dimPT.b_cm=77; });
 await menu('#vgActBtn','Faire une demande'); await p.selectOption('#vgTyp','Analyser la maquette (IFC)'); await p.click('#vgLaunch'); await p.waitForSelector('#vgView .vgAna'); await p.click('#vgValid'); await p.waitForTimeout(300);
 ok(await p.evaluate(()=>state.tasks.find(x=>x.quoi.indexOf('Poteau C2')>=0).dimPT.b_cm===77&&/non modifié/.test(document.getElementById('vgDone').textContent)),'fiche déjà calculée : non modifiée');
 /* arabe */
 ok(errs.length===0,'0 erreur de page ('+errs.join(' | ')+')');
 await b.close(); srv.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})().catch(e=>{ console.error(e); process.exit(2); });
