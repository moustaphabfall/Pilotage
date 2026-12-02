/* Non-régression : les calculs ne changent pas. Compare la poutre 5 + 4 m et 180 poteaux (valeurs par défaut) entre la version de référence (origin/main) et cette version.
   Lancer : node tests/dim-props-nonreg.js   (playwright et chromium requis ; copies de test écrites hors du dépôt) */
const {chromium}=require('playwright'); const fs=require('fs'), path=require('path'), os=require('os'), {execSync}=require('child_process');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dpnr-')); let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
function copie(src,nom){ let h=src; h=h.replace("  function pcData(t){","  window.__T=Object.assign(window.__T||{},{pcCompute:pcCompute,pcData:pcData});\n  function pcData(t){"); h=h.replace("  function ptData(t){","  window.__T=Object.assign(window.__T||{},{ptCompute:ptCompute,ptData:ptData});\n  function ptData(t){"); const f=path.join(dir,nom); fs.writeFileSync(f,h); return f; }
const ACT=()=>{
 const T=window.__T, o={}, r=x=>(typeof x==='number'?+x.toFixed(6):x);
 const t={nom:'p',quoi:'p'}; const dp=T.pcData(t); const ap=()=>({raideur_kN_m:null,blocage_rotation:false});
 Object.assign(dp,{b_cm:25,h_cm:50,classeGlobale:'C25/30',classeAcier:'B500',travees:[{portee_m:5},{portee_m:4}],appuis:[ap(),ap(),ap()],charges:[{type:'G',forme:'repartie',repere:'global',nu_gauche_m:0,valeur_gauche:20},{type:'Q',forme:'repartie',repere:'global',nu_gauche_m:0,valeur_gauche:10}]});
 const res=T.pcCompute(t)||dp.resultats||t.dimPC.resultats; const fr=(t.dimPC.resultats||res).ferraillage;
 o.poutre=fr.travees.map(x=>r(x.ferrInf.As));
 const cl=['C25/30','C30/37','C35/45','C40/50','C20/25']; let k=0; const out=[];
 for(const c of cl) for(const b of [25,30,40]) for(const L of [2.5,3,4]) for(const N of [300,800,1500,2500]) { const tt={nom:'x',quoi:'x'}; const d=T.ptData(tt); Object.assign(d,{forme:'rect',b_cm:b,h_cm:b,L_m:L,N_kN:N,classeGlobale:c}); try{ const rs=T.ptCompute(tt); const q=tt.dimPT.resultats||rs; out.push([q&&r(q.AsTotal_cm2),q&&r(q.lambda)]); }catch(e){ out.push('ERR '+String(e.message).slice(0,40)); } k++; }
 o.nPoteaux=k; o.poteaux=out; return o;
};
(async()=>{
 const base=execSync('git show origin/main:index.html',{cwd:path.join(__dirname,'..'),maxBuffer:1<<28}).toString('utf8');
 const mine=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
 const fb=copie(base,'base.html'), fm=copie(mine,'mine.html');
 const b=await chromium.launch({args:['--no-sandbox']}); const R={};
 for(const [nom,f] of [['base',fb],['mine',fm]]){ const p=await b.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.goto('file://'+f); await p.waitForTimeout(1500); R[nom]=await p.evaluate(ACT); R[nom].errs=errs; await p.close(); }
 await b.close();
 ok(R.mine.nPoteaux===180,'180 cas de poteaux ('+R.mine.nPoteaux+')');
 ok(JSON.stringify(R.mine.poutre)===JSON.stringify(R.base.poutre),'poutre 5 + 4 m identique : '+JSON.stringify(R.mine.poutre));
 ok(Math.abs(R.mine.poutre[0]-4.83)<0.01&&Math.abs(R.mine.poutre[1]-2.22)<0.01,'poutre 5 + 4 m : 4,83 et 2,22 cm2 ('+R.mine.poutre+')');
 ok(JSON.stringify(R.mine.poteaux)===JSON.stringify(R.base.poteaux),'180 poteaux identiques à la version de référence');
 ok(R.mine.poteaux.every(x=>Array.isArray(x)&&x[0]!=null),'les 180 poteaux sont calculés');
 ok(R.mine.errs.length===0&&R.base.errs.length===0,'aucune erreur de page');
 console.log(n+' vérifications, '+bad+' échec(s)'); fs.rmSync(dir,{recursive:true,force:true}); process.exit(bad?1:0);
})();
