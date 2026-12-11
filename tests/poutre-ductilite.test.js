/* Poutre continue : classes de ductilité de l'acier (B500, B500A, B500B, B500C, B400, B400A, B400B, B400C ; libellés de la fiche : A normale, B haute, C très haute).
   Vérifie : classes proposées et conservées, B500 par défaut sans changement de résultat (comparé à origin/main),
   avertissements de redistribution (classe A : δ ≥ 0,8 ; B et C : δ ≥ 0,7, EC2 §5.5(6)), acceptation par la fiche IA (côté client).
   Lancer : node tests/poutre-ductilite.test.js   (playwright et chromium requis ; copies de test écrites hors du dépôt) */
const {chromium}=require('playwright'); const fs=require('fs'), path=require('path'), os=require('os'), {execSync}=require('child_process');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pduct-')); let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
function copie(src,nom){ let h=src; const a="  function pcData(t){"; if(h.indexOf(a)<0) throw new Error('ancre pcData'); h=h.replace(a,"  window.__T=Object.assign(window.__T||{},{pcCompute:pcCompute,pcData:pcData,pcWizardHtml:pcWizardHtml,pcIaSanitize:pcIaSanitize,pcNoteCalculHtml:(typeof pcNoteCalculHtml0==='function'?pcNoteCalculHtml0:null),PC_ACIERS:(typeof PC_ACIERS==='undefined'?null:PC_ACIERS)});\n"+a); const f=path.join(dir,nom); fs.writeFileSync(f,h); return f; }
const ACT=()=>{
 const T=window.__T, o={}, r=x=>(typeof x==='number'?+x.toFixed(6):x);
 const ap=()=>({raideur_kN_m:null,blocage_rotation:false});
 const mk=(classe,delta)=>{ const t={nom:'p',quoi:'p',id:'t1'}; const dp=T.pcData(t);
  Object.assign(dp,{b_cm:25,h_cm:50,classeGlobale:'C25/30',travees:[{portee_m:5},{portee_m:4}],appuis:[ap(),ap(),ap()],charges:[{type:'G',forme:'repartie',repere:'global',nu_gauche_m:0,valeur_gauche:20},{type:'Q',forme:'repartie',repere:'global',nu_gauche_m:0,valeur_gauche:10}]});
  if(classe!==undefined) dp.classeAcier=classe; if(delta!==undefined) dp.delta=delta;
  const res=T.pcCompute(t)||dp.resultats||t.dimPC.resultats; const fr=(t.dimPC.resultats||res).ferraillage; return {t,dp,fr,res:t.dimPC.resultats||res}; };
 const sig=c=>({as:c.fr.travees.map(x=>r(x.ferrInf.As)).concat(c.fr.appuis.map(x=>x.ferrSup.As==null?null:r(x.ferrSup.As))),fyk:c.fr.materiaux.fyk,nv:c.fr.verifs.length,ko:c.fr.verifs.filter(v=>v.etat==='ko').length});
 const red=c=>c.fr.verifs.filter(v=>/ductilité de l'acier/.test(v.nom));
 o.defaut=sig(mk()); o.b500=sig(mk('B500'));
 o.classes={}; ['B500','B500A','B500B','B500C','B400','B400A','B400B','B400C'].forEach(k=>{ const c=mk(k,1); o.classes[k]=sig(c); });
 o.delta={}; ['B500','B500A','B500B','B500C'].forEach(k=>[1,0.9,0.8,0.75,0.7].forEach(d=>{ const c=mk(k,d); const rr=red(c); o.delta[k+'|'+d]=rr.map(v=>v.etat); }));
 /* persistance et formulaire */
 o.persist={}; ['B500','B500A','B500B','B500C','B400','B400A','B400B','B400C'].forEach(k=>{ const c=mk(k,1); const copy=JSON.parse(JSON.stringify(c.t)); const dp2=T.pcData(copy); const h=T.pcWizardHtml('t1',c.t,2); o.persist[k]={garde:dp2.classeAcier===k,selected:new RegExp('<option value="'+k+'" selected').test(h),details:/<details class="[^"]*pcDuct/.test(h)&&/Fermer/.test(h)}; });
 { const t={nom:'p',quoi:'p'}; const dp=T.pcData(t); dp.classeAcier='B999'; const dp2=T.pcData(t); o.inconnue=dp2.classeAcier; }
 const h2=T.pcWizardHtml('t1',mk('B500',1).t,2); o.labels=((h2.match(/<select data-pc="classeAcier">[\s\S]*?<\/select>/)||[''])[0].match(/<option [^>]*>[^<]*<\/option>/g)||[]).map(x=>x.replace(/<[^>]+>/g,'')); o.options=(h2.match(/<select data-pc="classeAcier">[\s\S]*?<\/select>/)||[''])[0].match(/<option value="[^"]+"/g)||[];
 { const c=mk('B500A',0.75); o.warnA=/Classe A : la redistribution/.test(T.pcWizardHtml('t1',c.t,2)); const c2=mk('B500B',0.75); o.warnB=/Classe A : la redistribution/.test(T.pcWizardHtml('t1',c2.t,2)); const c3=mk('B500A',0.85); o.warnA85=/Classe A : la redistribution/.test(T.pcWizardHtml('t1',c3.t,2)); }
 /* fiche IA : valeurs acceptées / refusées */
 { const dp=T.pcData({nom:'p',quoi:'p'}); o.ia={}; ['B500','B500A','B500B','B500C','B400','B400A','B400B','B400C','B600','X'].forEach(k=>{ const s=T.pcIaSanitize({classeAcier:k},dp); o.ia[k]=s.patch.classeAcier===k; }); }
 /* note de calcul */
 { const c=mk('B500C',0.8); const h=T.pcNoteCalculHtml?T.pcNoteCalculHtml(c.t,c.dp,c.res):''; o.noteC=/Ductilité de l'acier/.test(h)&&/classe C|Classe C/.test(h)&&/5\.6\.2|5\.5/.test(h)||/§5\.5\(6\)/.test(h); const c0=mk('B500',1); const h0=T.pcNoteCalculHtml?T.pcNoteCalculHtml(c0.t,c0.dp,c0.res):''; o.note0=/Ductilité de l'acier/.test(h0); }
 return o;
};
(async()=>{
 const base=execSync('git show origin/main:index.html',{cwd:path.join(__dirname,'..'),maxBuffer:1<<28}).toString('utf8');
 const mine=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
 const fm=copie(mine,'mine.html'); const fbSrc=base.replace("  function pcData(t){","  window.__T=Object.assign(window.__T||{},{pcCompute:pcCompute,pcData:pcData});\n  function pcData(t){"); const fb=path.join(dir,'base.html'); fs.writeFileSync(fb,fbSrc);
 const b=await chromium.launch({args:['--no-sandbox']}); const R={};
 for(const [nom,f] of [['mine',fm]]){ const p=await b.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.goto('file://'+f); await p.waitForTimeout(1500); R[nom]=await p.evaluate(ACT); R[nom].errs=errs; await p.close(); }
 { const p=await b.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.goto('file://'+fb); await p.waitForTimeout(1500);
   R.base=await p.evaluate(()=>{ const T=window.__T, ap=()=>({raideur_kN_m:null,blocage_rotation:false}); const t={nom:'p',quoi:'p'}; const dp=T.pcData(t);
    Object.assign(dp,{b_cm:25,h_cm:50,classeGlobale:'C25/30',classeAcier:'B500',travees:[{portee_m:5},{portee_m:4}],appuis:[ap(),ap(),ap()],charges:[{type:'G',forme:'repartie',repere:'global',nu_gauche_m:0,valeur_gauche:20},{type:'Q',forme:'repartie',repere:'global',nu_gauche_m:0,valeur_gauche:10}]});
    const res=T.pcCompute(t)||t.dimPC.resultats; const fr=(t.dimPC.resultats||res).ferraillage; const r=x=>(typeof x==='number'?+x.toFixed(6):x);
    return {as:fr.travees.map(x=>r(x.ferrInf.As)).concat(fr.appuis.map(x=>x.ferrSup.As==null?null:r(x.ferrSup.As))),fyk:fr.materiaux.fyk,nv:fr.verifs.length,ko:fr.verifs.filter(v=>v.etat==='ko').length}; });
   R.baseErrs=errs; await p.close(); }
 await b.close();
 const M=R.mine;
 ok(M.errs.length===0&&R.baseErrs.length===0,'aucune erreur de page : '+M.errs.concat(R.baseErrs));
 ok(JSON.stringify(M.defaut)===JSON.stringify(R.base),'B500 par défaut : résultats et nombre de vérifications identiques à origin/main '+JSON.stringify(M.defaut)+' / '+JSON.stringify(R.base));
 ok(JSON.stringify(M.b500)===JSON.stringify(R.base),'B500 explicite identique à origin/main');
 ok(M.defaut.as[0]!=null&&Math.abs(M.defaut.as[0]-4.83)<0.01,'poutre 5 + 4 m : 4,83 cm² en travée 1 ('+M.defaut.as[0]+')');
 ['B500A','B500B','B500C'].forEach(k=>{ ok(JSON.stringify(M.classes[k])===JSON.stringify(M.classes.B500),k+' : sans redistribution, mêmes sections d\'acier que B500 (fyk = 500)'); });
 ok(M.classes.B400.fyk===400&&M.classes.B400.as[0]>M.classes.B500.as[0],'B400 : fyk = 400 MPa, section d\'acier plus grande');
 ['B500','B500A','B500B','B500C','B400','B400A','B400B','B400C'].forEach(k=>{ const q=M.persist[k]; ok(q&&q.garde,k+' : classe conservée après enregistrement/relecture'); ok(q&&q.selected,k+' : sélectionnée dans le formulaire'); ok(q&&q.details,k+' : bloc « Ductilité de l\'acier » replié avec bouton Fermer'); });
 ok(M.inconnue==='B500','classe inconnue ramenée à B500 ('+M.inconnue+')');
 ok(JSON.stringify(M.options.map(s=>s.replace('<option value="','').replace('"','')))===JSON.stringify(['B500','B500A','B500B','B500C','B400','B400A','B400B','B400C']),'liste du sélecteur : '+M.options);
 /* redistribution : états de la ligne « Redistribution — ductilité de l'acier » */
 const D=M.delta;
 ok(D['B500|1'].length===0&&D['B500A|1'].length===0&&D['B500B|1'].length===0,'δ = 1 : aucune ligne de redistribution');
 ['0.9','0.8'].forEach(d=>{ ok(D['B500A|'+d][0]==='ok'||D['B500A|'+d][0]==='ko','A '+d+' : ligne présente'); });
 ok(D['B500A|0.9'][0]==='ok'&&D['B500A|0.8'][0]==='ok','classe A : δ = 0,9 et 0,8 conformes');
 ok(D['B500A|0.75'][0]==='ko'&&D['B500A|0.7'][0]==='ko','classe A : δ = 0,75 et 0,7 → non conforme (avertissement)');
 ['B500B','B500C'].forEach(k=>['0.9','0.8','0.75','0.7'].forEach(d=>ok(D[k+'|'+d][0]==='ok',k+' : δ = '+d+' conforme')));
 ok(D['B500|0.8'][0]==='nf'&&D['B500|0.7'][0]==='nf','B500 sans classe : δ ≥ 0,7 « non vérifié » (à confirmer)');
 ok(M.warnA===true&&M.warnB===false&&M.warnA85===false,'avertissement du formulaire : classe A avec δ = 0,75 seulement');
 ['B500','B500A','B500B','B500C','B400','B400A','B400B','B400C'].forEach(k=>ok(M.ia[k]===true,'fiche IA : '+k+' accepté'));
 ok(M.labels.some(l=>/^B500 · classe A \(ductilité normale\)/.test(l))&&M.labels.some(l=>/^B500 · classe B \(ductilité haute\)/.test(l))&&M.labels.some(l=>/^B500 · classe C \(ductilité très haute\)/.test(l)),'libellés du menu : A normale, B haute, C très haute '+M.labels);
 ok(!M.labels.some(l=>/faible|élevée|\(ductilité normale\)/.test(l)&&/classe B/.test(l)),'ancien libellé « B normale » disparu');
 ok(M.classes.B400A.fyk===400&&M.classes.B400B.fyk===400&&M.classes.B400C.fyk===400&&JSON.stringify(M.classes.B400A)===JSON.stringify(M.classes.B400),'B400A/B/C : fyk = 400, même résultat que B400 sans redistribution');
 ok(M.ia.B600===false&&M.ia.X===false,'fiche IA : valeurs inconnues refusées');
 ok(M.noteC===true,'note de calcul : ligne « Ductilité de l\'acier » pour la classe C');
 ok(M.note0===false,'note de calcul : B500 sans ligne supplémentaire');
 console.log(n+' vérifications, '+bad+' échec(s)'); fs.rmSync(dir,{recursive:true,force:true}); process.exit(bad?1:0);
})();
