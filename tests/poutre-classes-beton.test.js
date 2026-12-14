/* Poutre continue : fiche « classes de béton, d'acier et d'exposition » (source : fiche du propriétaire).
   Vérifie : gamme des classes de béton proposées (celles qui ont des valeurs normatives seulement), persistance,
   anciennes valeurs inchangées (résultats identiques à origin/main), valeurs inconnues ramenées au défaut,
   refus des classes non calculables (C55/67, LC) côté fiche IA, descriptions d'exposition (XF et XA en information),
   libellés de ductilité (A normale, B haute, C très haute), B400A/B/C, blocs repliés avec « Fermer » (44 px),
   rendu aux 7 largeurs (360, 390, 600, 820, 1024, 1180 et 844×390 : pas de défilement horizontal).
   Lancer : node tests/poutre-classes-beton.test.js   (playwright et chromium requis ; copies de test écrites hors du dépôt) */
const {chromium}=require('playwright'); const fs=require('fs'), path=require('path'), os=require('os'), {execSync}=require('child_process');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pcb-')); let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const A="  function pcData(t){";
function copie(src,nom,mine){ if(src.indexOf(A)<0) throw new Error('ancre pcData'); const h=src.replace(A,"  window.__T=Object.assign(window.__T||{},{pcCompute:pcCompute,pcData:pcData,pcE:pcE"+(mine?",pcWizardHtml:pcWizardHtml,pcIaSanitize:pcIaSanitize,PC_EXPO:PC_EXPO,pcEnrobageNom:pcEnrobageNom":"")+"});\n"+A); const f=path.join(dir,nom); fs.writeFileSync(f,h); return f; }
const CLASSES_BASE=['C20/25','C25/30','C30/37','C35/45','C40/50'], NOUVELLES=['C12/15','C16/20','C45/55','C50/60'], TOUTES=['C12/15','C16/20','C20/25','C25/30','C30/37','C35/45','C40/50','C45/55','C50/60'];
const ACT=(args)=>{
 const T=window.__T, o={}, r=x=>(typeof x==='number'?+x.toFixed(6):x), ap=()=>({raideur_kN_m:null,blocage_rotation:false});
 const mk=(classe,acier,expo)=>{ const t={nom:'p',quoi:'p',id:'t1'}; const dp=T.pcData(t);
  Object.assign(dp,{b_cm:25,h_cm:50,travees:[{portee_m:5},{portee_m:4}],appuis:[ap(),ap(),ap()],charges:[{type:'G',forme:'repartie',repere:'global',nu_gauche_m:0,valeur_gauche:20},{type:'Q',forme:'repartie',repere:'global',nu_gauche_m:0,valeur_gauche:10}]});
  if(classe!==undefined) dp.classeGlobale=classe; if(acier!==undefined) dp.classeAcier=acier; if(expo!==undefined) dp.classeExposition=expo;
  T.pcData(t); const res=T.pcCompute(t)||t.dimPC.resultats; const fr=(t.dimPC.resultats||res).ferraillage;
  return {t,dp:t.dimPC,fr}; };
 const sig=c=>({as:c.fr.travees.map(x=>r(x.ferrInf.As)).concat(c.fr.appuis.map(x=>x.ferrSup.As==null?null:r(x.ferrSup.As))),fck:c.fr.materiaux.fck,fyk:c.fr.materiaux.fyk,nv:c.fr.verifs.length,ko:c.fr.verifs.filter(v=>v.etat==='ko').length,enr:c.dp.enrobageNomMin_cm});
 o.ref={}; args.base.forEach(k=>{ o.ref[k]=sig(mk(k,'B500')); });
 if(!args.mine) return o;
 o.defaut=sig(mk());
 o.cl={}; args.toutes.forEach(k=>{ const c=mk(k,'B500'); o.cl[k]={sig:sig(c),E:T.pcE(k,'court'),Ediff:T.pcE(k,'differe',2)}; });
 /* persistance */
 o.persist={}; args.toutes.forEach(k=>{ const c=mk(k); const copy=JSON.parse(JSON.stringify(c.t)); const dp2=T.pcData(copy); const h=T.pcWizardHtml('t1',c.t,2); o.persist[k]={garde:dp2.classeGlobale===k,sel:new RegExp('<option value="'+k.replace('/','\\/')+'" selected').test(h)}; });
 /* valeurs inconnues */
 o.inconnues={}; ['C55/67','C60/75','LC25/28','C28/35','X','',null,undefined,'C25'].forEach(v=>{ const t={nom:'p',quoi:'p'}; const dp=T.pcData(t); dp.classeGlobale=v; const dp2=T.pcData(t); const c=mk(v); o.inconnues[String(v)]={cl:dp2.classeGlobale,same:JSON.stringify(sig(c))===JSON.stringify(o.defaut)}; });
 /* formulaire */
 const h=T.pcWizardHtml('t1',mk('C25/30').t,2); const sel=(re)=>((h.match(re)||[''])[0].match(/<option value="[^"]+"/g)||[]).map(s=>s.replace('<option value="','').replace('"',''));
 o.optBeton=sel(/<select data-pc="classeGlobale">[\s\S]*?<\/select>/); o.optAcier=sel(/<select data-pc="classeAcier">[\s\S]*?<\/select>/); o.optExpo=sel(/<select data-pc="classeExposition">[\s\S]*?<\/select>/);
 o.optExpoTxt=((h.match(/<select data-pc="classeExposition">[\s\S]*?<\/select>/)||[''])[0].match(/<option [^>]*>[^<]*<\/option>/g)||[]).map(x=>x.replace(/<[^>]+>/g,''));
 o.optAcierTxt=((h.match(/<select data-pc="classeAcier">[\s\S]*?<\/select>/)||[''])[0].match(/<option [^>]*>[^<]*<\/option>/g)||[]).map(x=>x.replace(/<[^>]+>/g,''));
 const box=document.createElement('div'); box.innerHTML=h;
 const det=[...box.querySelectorAll('details.pcFiche')];
 o.fiches=det.map(d=>({id:d.getAttribute('data-fiche'),ouvert:d.hasAttribute('open'),fermer:!!d.querySelector('button.pcFicheClose')&&/Fermer/.test(d.textContent),texte:d.textContent}));
 o.barre=/Tout déplier/.test(h)&&/Tout replier/.test(h);
 o.usage=(box.querySelector('.pcBetonUsage')||{}).textContent||'';
 o.expoDesc=(box.querySelector('.pcExpoDesc')||{}).textContent||'';
 /* description par classe d'exposition et enrobage inchangé */
 o.expo={}; Object.keys(T.PC_EXPO).forEach(k=>{ const c=mk('C25/30','B500',k); const hh=T.pcWizardHtml('t1',c.t,2); const b2=document.createElement('div'); b2.innerHTML=hh; o.expo[k]={desc:(b2.querySelector('.pcExpoDesc')||{}).textContent||'',cnom:T.pcEnrobageNom(c.dp).cnomCm,sel:c.dp.classeExposition}; });
 { const c=mk('C25/30','B500','XF2'); o.xf={classe:c.dp.classeExposition,cnom:T.pcEnrobageNom(c.dp).cnomCm}; const c2=mk('C25/30','B500','XA1'); o.xa=c2.dp.classeExposition; }
 /* fiche IA */
 { const dp=T.pcData({nom:'p',quoi:'p'}); o.ia={}; args.toutes.concat(['C55/67','C60/75','LC25/28','C8/10','C28/35']).forEach(k=>{ const s=T.pcIaSanitize({classeGlobale:k},dp); o.ia[k]=s.patch.classeGlobale===k; }); const s2=T.pcIaSanitize({classeGlobale:'LC25/28'},dp); o.iaRej=s2.rejected.join('|'); }
 /* avertissement doux sur les bétons de propreté */
 o.avert={}; args.toutes.forEach(k=>{ o.avert[k]=/pcBetonWarn/.test(T.pcWizardHtml('t1',mk(k).t,2)); });
 return o;
};
const LARGEURS=[[360,800],[390,844],[600,900],[820,1180],[1024,768],[1180,820],[844,390]];
(async()=>{
 const racine=path.join(__dirname,'..');
 const base=execSync('git show origin/main:index.html',{cwd:racine,maxBuffer:1<<28}).toString('utf8');
 const mine=fs.readFileSync(path.join(racine,'index.html'),'utf8');
 const fm=copie(mine,'mine.html',true), fb=copie(base,'base.html',false);
 const b=await chromium.launch({args:['--no-sandbox']}); const R={}; const E={};
 for(const [nom,f] of [['base',fb],['mine',fm]]){ const p=await b.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.goto('file://'+f); await p.waitForTimeout(1500);
  R[nom]=await p.evaluate(ACT,{base:CLASSES_BASE,toutes:TOUTES,mine:nom==='mine'}); E[nom]=errs; await p.close(); }
 /* rendu aux 7 largeurs */
 const rendu=[]; {
  const p=await b.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.goto('file://'+fm); await p.waitForTimeout(1500);
  for(const [w,hh] of LARGEURS){ await p.setViewportSize({width:w,height:hh});
   const r=await p.evaluate(()=>{ const T=window.__T; const t={nom:'p',quoi:'p',id:'t1'}; T.pcData(t); let ov=document.getElementById('__ov'); if(ov) ov.remove(); ov=document.createElement('div'); ov.id='__ov'; ov.style.cssText='position:fixed;inset:0;overflow:auto;z-index:99999;background:#fff;color:#000;padding:0 16px';
     ov.innerHTML='<div class="pjBeamRoot"><div class="pcPanel">'+T.pcWizardHtml('t1',t,2)+'</div></div>'; document.body.appendChild(ov); return true; });
   const mesure=async(etat)=>p.evaluate(({etat,w})=>{ const ov=document.getElementById('__ov'); const d=[...ov.querySelectorAll('details.pcFiche')];
     const hors=[...ov.querySelectorAll('select,button,summary,p,label,li')].filter(e=>{ const b=e.getBoundingClientRect(); return b.width>0&&(b.right>w+1||b.left<-1); }).map(e=>e.tagName+'.'+(e.className||'')).slice(0,5);
     const petits=[...ov.querySelectorAll('.pcFiche summary,.pcFiche button,.pcFicheBar button,select')].filter(e=>{ const b=e.getBoundingClientRect(); return b.width>0&&b.height<43.5; }).map(e=>e.tagName+':'+(e.textContent||'').slice(0,20)).slice(0,5);
     return {etat,w,debord:ov.scrollWidth>ov.clientWidth+1,pageDebord:document.documentElement.scrollWidth>document.documentElement.clientWidth+1,hors,petits,nOuverts:d.filter(x=>x.open).length,nFiches:d.length}; },{etat,w});
   const m0=await mesure('replie'); await p.evaluate(()=>document.querySelector('#__ov .pcFicheAll').click()); await p.waitForTimeout(100); const m1=await mesure('deplie');
   await p.evaluate(()=>document.querySelector('#__ov .pcFicheNone').click()); await p.waitForTimeout(100); const m2=await mesure('replie2');
   await p.evaluate(()=>{ const d=document.querySelector('#__ov details.pcFiche'); d.open=true; }); await p.waitForTimeout(100); const ouvertAvant=await p.evaluate(()=>document.querySelectorAll('#__ov details.pcFiche[open]').length);
   await p.evaluate(()=>document.querySelector('#__ov details.pcFiche[open] .pcFicheClose').click()); await p.waitForTimeout(100); const ouvertApres=await p.evaluate(()=>document.querySelectorAll('#__ov details.pcFiche[open]').length);
   rendu.push({w,hh,m0,m1,m2,fermer:ouvertAvant===1&&ouvertApres===0}); }
  rendu.errs=errs; await p.close(); }
 await b.close();
 const M=R.mine, B=R.base;
 ok(E.mine.length===0&&E.base.length===0,'aucune erreur de page : '+E.mine.concat(E.base));
 /* anciennes valeurs : résultats identiques à origin/main */
 CLASSES_BASE.forEach(k=>{ ok(JSON.stringify(M.ref[k])===JSON.stringify(B.ref[k]),k+' + B500 : résultats identiques à origin/main '+JSON.stringify(M.ref[k])+' / '+JSON.stringify(B.ref[k])); });
 ok(M.defaut.fck===25&&M.defaut.fyk===500,'défaut : C25/30 + B500');
 /* gamme proposée */
 ok(JSON.stringify(M.optBeton)===JSON.stringify(TOUTES),'sélecteur de béton : '+M.optBeton);
 ok(!M.optBeton.some(c=>/LC|C55|C60|C70|C80|C90/.test(c)),'aucune classe sans ligne de calcul dans le sélecteur');
 TOUTES.forEach(k=>{ const x=M.cl[k], fck=+k.slice(1).split('/')[0]; ok(x&&x.sig.fck===fck,k+' : fck = '+fck+' dans le calcul ('+(x&&x.sig.fck)+')'); ok(x&&x.sig.nv>0&&x.sig.as[0]!=null,k+' : le calcul donne des sections d\'acier'); });
 const EC2={'C12/15':27000,'C16/20':29000,'C20/25':30000,'C25/30':31000,'C30/37':33000,'C35/45':34000,'C40/50':35000,'C45/55':36000,'C50/60':37000};
 TOUTES.forEach(k=>{ ok(M.cl[k].E===EC2[k],k+' : E_cm = '+EC2[k]+' MPa (EC2 tableau 3.1), obtenu '+M.cl[k].E); ok(Math.abs(M.cl[k].Ediff-EC2[k]/3)<1e-6,k+' : module différé E/(1+φ), φ = 2'); });
 NOUVELLES.forEach(k=>{ ok(M.cl[k].sig.as[0]>0,k+' : A_s travée 1 > 0'); });
 ok(M.cl['C12/15'].sig.as[0]>=M.cl['C25/30'].sig.as[0]-1e-9,'C12/15 demande au moins autant d\'acier que C25/30 (cohérence)');
 TOUTES.forEach(k=>{ const q=M.persist[k]; ok(q&&q.garde,k+' : conservée après enregistrement / relecture'); ok(q&&q.sel,k+' : sélectionnée dans le formulaire'); });
 /* valeurs inconnues */
 Object.keys(M.inconnues).forEach(v=>{ const q=M.inconnues[v]; ok(q.cl==='C25/30'&&q.same,'valeur inconnue « '+v+' » : ramenée à C25/30 sans erreur ('+q.cl+')'); });
 /* fiche IA (côté client) */
 TOUTES.forEach(k=>ok(M.ia[k]===true,'fiche IA : '+k+' acceptée'));
 ['C55/67','C60/75','LC25/28','C8/10','C28/35'].forEach(k=>ok(M.ia[k]===false,'fiche IA : '+k+' refusée (pas de ligne de calcul)'));
 ok(/béton LC25\/28/.test(M.iaRej),'fiche IA : le refus est expliqué ('+M.iaRej+')');
 /* blocs repliés */
 ['beton','expo','acier'].forEach(id=>{ const f=M.fiches.find(x=>x.id===id); ok(f&&!f.ouvert,'bloc « '+id+' » replié par défaut'); ok(f&&f.fermer,'bloc « '+id+' » : bouton Fermer'); });
 ok(M.barre,'« Tout déplier » et « Tout replier » présents');
 const fb_=M.fiches.find(x=>x.id==='beton'), fe=M.fiches.find(x=>x.id==='expo'), fa=M.fiches.find(x=>x.id==='acier');
 ok(/Fiche : classes de béton/.test(fb_.texte)&&/cylindrique/.test(fb_.texte)&&/cubique/.test(fb_.texte)&&/LC25\/28/.test(fb_.texte)&&/bétons légers/.test(fb_.texte),'fiche béton : C X/Y (cylindre, cube) et note LC');
 ok(/Non calculable ici/.test(fb_.texte)&&/C55\/67/.test(fb_.texte),'fiche béton : rubrique « non calculable ici »');
 [['C12/15','propreté'],['C16/20','propreté'],['C20/25','Maçonnerie'],['C25/30','Standard du bâtiment'],['C30/37','génie civil'],['C35/45','génie civil'],['C50/60','Hautes Performances|hautes performances']].forEach(([c,mot])=>ok(new RegExp(c.replace('/','\\/')+' : [^\\n]*('+mot+')').test(fb_.texte)||fb_.texte.indexOf(c)>=0&&new RegExp(mot).test(fb_.texte),'fiche béton : usage de '+c));
 ok(/XC1 à XC4[^]*carbonatation/.test(fe.texte)&&/XD1 à XD3[^]*chlorures/.test(fe.texte)&&/XS1 à XS3[^]*eau de mer/.test(fe.texte)&&/X0 :[^]*Aucun risque/.test(fe.texte),'fiche exposition : X0, XC, XD, XS décrites');
 ok(/XF1 à XF4[^]*gel et de dégel/.test(fe.texte)&&/XA1 à XA3[^]*Attaques chimiques/.test(fe.texte)&&/non prise? en compte dans le calcul de l'enrobage/.test(fe.texte),'fiche exposition : XF et XA en information, non prises en compte dans l\'enrobage');
 ok(/A = normale, B = haute, C = très haute/.test(fa.texte)&&/B500B[^]*référence/.test(fa.texte)&&/B500A[^]*treillis/.test(fa.texte)&&/B500C[^]*zones sismiques/.test(fa.texte)&&/B400 \(A, B ou C\)[^]*400 MPa/.test(fa.texte),'bloc acier : ductilité et usages de la fiche');
 ok(!/faible|\bélevée\b/.test(fa.texte)&&!/classe B \(ductilité normale\)/.test(fa.texte),'bloc acier : anciens libellés disparus');
 ok(/sismique/.test(fa.texte)&&!/alerte|⚠[^]*sismi/.test(fa.texte),'pas d\'alerte sismique (le module n\'a pas de zone sismique)');
 ok(/Maçonnerie|Standard du bâtiment/.test(M.usage)&&/MPa sur cylindre/.test(M.usage),'usage de la classe choisie affiché sous le sélecteur : '+M.usage);
 TOUTES.forEach(k=>ok(M.avert[k]===(k==='C12/15'||k==='C16/20'),'avertissement doux seulement pour C12/15 et C16/20 ('+k+')'));
 /* exposition */
 ok(JSON.stringify(M.optExpo)===JSON.stringify(['X0','XC1','XC2','XC3','XC4','XD1','XD2','XD3','XS1','XS2','XS3']),'sélecteur d\'exposition : mêmes valeurs qu\'avant, sans XF ni XA : '+M.optExpo);
 M.optExpoTxt.forEach(t=>ok(/ · /.test(t),'libellé d\'exposition avec description : '+t));
 Object.keys(M.expo).forEach(k=>{ const q=M.expo[k]; ok(q.desc.length>20&&q.sel===k,k+' : description affichée ('+q.desc.slice(0,40)+')'); });
 ok(/Aucun risque/.test(M.expo.X0.desc)&&/carbonatation/.test(M.expo.XC3.desc)&&/non marine/.test(M.expo.XD2.desc)&&/eau de mer/.test(M.expo.XS3.desc),'descriptions de la fiche pour X0, XC, XD, XS');
 const cn={X0:2,XC1:2.5,XC2:3.5,XC3:3.5,XC4:4,XD1:4.5,XD2:5,XD3:5.5,XS1:4.5,XS2:5,XS3:5.5}; Object.keys(cn).forEach(k=>ok(Math.abs(M.expo[k].cnom-cn[k])<1e-9,k+' : enrobage nominal inchangé ('+M.expo[k].cnom+')'));
 ok(M.xf.classe==='XC1'&&M.xa==='XC1','XF / XA saisies directement : ramenées à XC1, jamais d\'enrobage inventé');
 /* acier */
 ok(JSON.stringify(M.optAcier)===JSON.stringify(['B500','B500A','B500B','B500C','B400','B400A','B400B','B400C']),'sélecteur d\'acier : '+M.optAcier);
 ok(M.optAcierTxt.some(t=>/^B400 · classe A \(ductilité normale\) \(fyk=400 MPa\)/.test(t))&&M.optAcierTxt.some(t=>/^B400 · classe B \(ductilité haute\)/.test(t))&&M.optAcierTxt.some(t=>/^B400 · classe C \(ductilité très haute\)/.test(t)),'menu : B400 A normale, B haute, C très haute : '+M.optAcierTxt);
 /* rendu */
 ok(rendu.errs.length===0,'rendu : aucune erreur de page '+rendu.errs);
 rendu.forEach(r=>{ const lib=r.w+'×'+r.hh;
  [r.m0,r.m1,r.m2].forEach(m=>{ ok(!m.debord&&!m.pageDebord,lib+' ('+m.etat+') : pas de défilement horizontal'); ok(m.hors.length===0,lib+' ('+m.etat+') : rien ne sort de l\'écran '+m.hors); ok(m.petits.length===0,lib+' ('+m.etat+') : cibles tactiles ≥ 44 px '+m.petits); });
  ok(r.m0.nFiches===3&&r.m0.nOuverts===0,lib+' : trois fiches repliées par défaut'); ok(r.m1.nOuverts===3,lib+' : « Tout déplier » ouvre les trois ('+r.m1.nOuverts+')'); ok(r.m2.nOuverts===0,lib+' : « Tout replier » les ferme'); ok(r.fermer,lib+' : « Fermer » ferme le bloc'); });
 console.log(n+' vérifications, '+bad+' échec(s)'); fs.rmSync(dir,{recursive:true,force:true}); process.exit(bad?1:0);
})();
