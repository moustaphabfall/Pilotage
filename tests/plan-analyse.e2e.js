/* Test navigateur de l'analyse de plan : dépôt d'un plan synthétique, contours collés aux murs, écran « Vérifier la superposition », correction d'un contour, détection sans agent.
   Aucun réseau : la fonction d'appel IA est remplacée par un double. Lancer : node tests/plan-analyse.e2e.js (playwright et chromium requis) */
const {chromium}=require('playwright'); const path=require('path'), fs=require('fs'), vm=require('vm');
const J=require('./plan-analyse-jeux.js');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const sb={console,setTimeout,Promise}; sb.window=sb; vm.createContext(sb); vm.runInContext(/<script id="planAnalyseJs">([\s\S]*?)<\/script>/.exec(html)[1],sb); const PA=sb.PlanAnalyse;
const plan=J.planRect(), W=plan.W, H=plan.H, B64=Buffer.from(plan.toile.g).toString('base64');
const jit=(force)=>plan.pieces.map((q,i)=>({nom:q.nom,polygone:J.tracerAgent(q.poly,W,H,i+3,force).map(v=>[v[0]/W,v[1]/H])}));
const LEC=()=>({message:'ok',lecture:{niveaux:[{nom:'RDC',cote_cm:0}],cotes_lues:plan.cotes,pieces:jit(1.8),legende:[{libelle:'Porte',type:'porte'},{libelle:'Fenêtre',type:'fenetre'},{libelle:'WC',type:'wc'}],legende_lisible:true,
 pastilles:plan.ouvrages.map((o,i)=>({nom:o.nom,type:o.type,lot:'architecture',forme:o.forme,x:(o.x+((i%3)-1)*14)/W,y:(o.y+((i%2)?10:-9))/H,dimensions_cm:o.forme==='rectangle'?{largeur:50,profondeur:50}:{longueur:90},rotation_deg:o.rot,legende:o.type==='porte'?'Porte':o.type==='fenetre'?'Fenêtre':'WC'}))}});
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(w,h){
  const p=await b.newPage({viewport:{width:w,height:h||900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.addInitScript(()=>{ try{ localStorage.setItem('planLectureAncienne','1'); }catch(e){} }); /* ces tests vérifient l'ancienne lecture, conservée en repli explicite ; la lecture par défaut est couverte par plan-traiter.e2e.js */ await p.goto(URL_); await p.waitForTimeout(1200);
  await p.evaluate(({B64,W,H})=>{ window.__corps=[]; window.__mode='ok';
   window.dimIaCall=function(corps){ window.__corps.push(JSON.parse(JSON.stringify(corps)));
    if(window.__mode==='ko') return Promise.resolve({resp:{ok:false},j:{}});
    return Promise.resolve({resp:{ok:true},j:{data:window.__lec}}); };
   window.__lec=null; setInterval(function(){ var b=document.querySelector('#depDlg [data-dta="apres"]'); if(b) b.click(); },100);
   window.deposer=function(){ var g=atob(B64), c=document.createElement('canvas'); c.width=W; c.height=H; var x=c.getContext('2d'), im=x.createImageData(W,H), i; for(i=0;i<W*H;i++){ var v=g.charCodeAt(i); im.data[i*4]=v; im.data[i*4+1]=v; im.data[i*4+2]=v; im.data[i*4+3]=255; } x.putImageData(im,0,0); var src=c.toDataURL('image/png'); openPlanForm(src,W,H,'Plan RDC synthétique'); savePlan(); return src; };
  },{B64,W,H});
  return {p,errs};
 }
 const set=(p,l)=>p.evaluate(x=>{ window.__lec=x; },l);
 const attendre=(p)=>p.waitForFunction(()=>{ var j=Object.values(window.__plpJobs||{}); return j.length&&j.every(function(x){ return x.etat!=='cours'; }); },null,{timeout:60000});
 const iouPieces=async(p,cle)=>p.evaluate(()=>{ var d=window.__plpState.draft; return d.pieces.map(function(e){ return {nom:e.nom,pn:e.poly_norm,an:e.analyse||null,st:e.statut}; }); });
 /* 1. dépôt avec agent : contours collés aux murs, ouvrages ajustés */
 let {p,errs}=await neuf(1100); await set(p,LEC());
 await p.evaluate(()=>window.deposer()); await attendre(p); await p.waitForTimeout(500);
 const pcs=await iouPieces(p); const verite={}; plan.pieces.forEach(q=>{ verite[q.nom]=q.poly; });
 let tot=0,cnt=0; pcs.forEach(e=>{ if(!verite[e.nom]||!e.pn) return; tot+=PA.iou(e.pn.map(v=>[v[0]*W,v[1]*H]),verite[e.nom]); cnt++; });
 ok(cnt>=6,'pièces lues '+cnt); ok(tot/cnt>0.97,'contours collés aux murs (recouvrement moyen '+(tot/Math.max(1,cnt)).toFixed(3)+')');
 ok(pcs.filter(e=>verite[e.nom]).every(e=>e.an&&e.an.contour==='colle'),'chaque contour marqué collé aux murs');
 ok(pcs.every(e=>e.st==='non_verifie'||e.st==='accepte'),'rien n’est accepté d’office'); const nbAppels=await p.evaluate(()=>window.__corps.length); ok(nbAppels===1,'un seul appel (seule l’image réduite part) '+nbAppels);
 const past=await p.evaluate(()=>window.__plpState.draft.pastilles.map(e=>({nom:e.nom,pn:e.pos_norm,dm:e.dimensions_cm,an:e.analyse||null})));
 const po=past.filter(e=>e.nom==='Fenêtre 1')[0]; ok(po&&po.an&&po.an.source==='ouverture'&&po.an.etat==='mesure','fenêtre mesurée sur l’ouverture du mur'); ok(po&&Math.abs(po.pn.x*W-265)<3&&Math.abs(po.pn.y*H-100)<3,'position de la fenêtre sur le mur'); ok(po&&Math.abs(po.dm.longueur-325)<12,'largeur de la fenêtre mesurée '+(po&&po.dm.longueur));
 ok(errs.length===0,'aucune erreur de page (1) '+errs.join('|'));
 /* 2. aucun écran de superposition : plus de bouton, plus de liste, plus de transparence ; boutons alignés ; pas de défilement horizontal */
 for(const [w,h] of [[1100,900],[390,844]]){
  ({p,errs}=await neuf(w,h)); await set(p,LEC()); await p.evaluate(()=>window.deposer()); await attendre(p); await p.waitForTimeout(400);
  await p.evaluate(()=>plpOpen({})); await p.waitForTimeout(400);
  ok(await p.evaluate(()=>!document.querySelector('[data-pl="verif_open"],[data-plp-vfop],.vfSvg,[data-plp-fl],#rtVerifBtn')),'aucun écran ni bouton de superposition ('+w+')');
  ok(!!await p.evaluate(()=>document.querySelector('[data-pl="detect_local"]')),'bouton « Détecter les pièces sans l’agent » présent ('+w+')');
  const lignes=await p.evaluate(()=>Array.from(document.querySelectorAll('.plpRoot .plpRow')).map(r=>r.querySelectorAll('.plpBw').length)); ok(lignes.every(x=>x<=3),'trois boutons par ligne au plus ('+w+') '+lignes.join(','));
  const sc=await p.evaluate(()=>({d:document.documentElement.scrollWidth,w:window.innerWidth})); ok(sc.d<=sc.w+1,'pas de défilement horizontal ('+w+')');
  if(w===1100){
   await p.evaluate(()=>docTrait.ouvrir('plan:'+state.plans[state.plans.length-1].id)); await p.waitForTimeout(300);
   ok(await p.evaluate(()=>!document.querySelector('[data-dta="verifier"]')),'registre : plus de bouton de vérification');
   const mention=await p.evaluate(()=>{ var d=window.__plpState.draft; return d.pieces.filter(e=>e.analyse&&e.analyse.contour==='colle').length; }); ok(mention>=6,'contours collés marqués dans les données ('+mention+')');
  }
  ok(errs.length===0,'aucune erreur de page ('+w+') '+errs.join('|')); await p.close();
 }
 /* 3. sans agent : phases 1, 3 et 6 seules, zones fermées sans nom, tout à vérifier */
 ({p,errs}=await neuf(1100)); await p.evaluate(()=>{ window.__mode='ko'; }); await p.evaluate(()=>{ window.__plpState.draft.plans={}; });
 await p.evaluate(()=>window.deposer()); await attendre(p); await p.waitForTimeout(300);
 ok(await p.evaluate(()=>window.__plpState.draft.pieces.length)===0,'agent indisponible : rien créé');
 await p.evaluate(()=>plpOpen({planId:state.plans[state.plans.length-1].id})); await p.waitForTimeout(300);
 await p.evaluate(()=>{ var b=document.querySelector('[data-pl="detect_local"]'); b.scrollIntoView(); b.click(); });
 await p.waitForFunction(()=>window.__plpState.draft.pieces.length>0,null,{timeout:60000}); await p.waitForTimeout(300);
 const loc=await p.evaluate(()=>({pieces:window.__plpState.draft.pieces.map(e=>({nom:e.nom,st:e.statut,an:e.analyse||null,g:e.genre||''})),msg:window.__plpState.msg}));
 ok(loc.pieces.length>=6,'zones fermées détectées sans agent ('+loc.pieces.length+')'); ok(loc.pieces.every(e=>e.st==='non_verifie'&&e.an&&e.an.sans_nom),'toutes sans nom et à vérifier'); ok(/sur votre appareil/.test(loc.msg||''),'message : analyse sur l’appareil '+loc.msg);
 ok(await p.evaluate(()=>window.__corps.length)===1,'aucun envoi au serveur pour la détection locale (un seul appel : l’essai échoué de l’agent)');
 ok(errs.length===0,'aucune erreur de page (sans agent) '+errs.join('|')); await p.close();
 /* 4. « Pièce auto » : les murs fins, les portes et les fenêtres sont pris en compte ; contour à l'axe des cloisons */
 ({p,errs}=await neuf(1100)); await p.evaluate(()=>{ window.__mode='ko'; });
 const centres=plan.pieces.map(q=>[(q.axe[0][0]+q.axe[2][0])/2,(q.axe[0][1]+q.axe[2][1])/2]);
 const pa=await p.evaluate(async({W,H,C})=>{ window.deposer(); const pl=state.plans[state.plans.length-1]; return await new Promise(res=>{ __apcxT.prep(pl,e=>{ res(C.map(c=>{ const g=__apcxT.region(e,c[0]/W,c[1]/H,Object.assign({},pl,{texts:[]})); return g&&g.ok?g.poly:null; })); }); }); },{W,H,C:centres});
 let pTrouvees=0, pIou=0; pa.forEach((poly,i)=>{ if(!poly) return; pTrouvees++; pIou+=PA.iou(poly.map(q=>[q[0]*W,q[1]*H]),plan.pieces[i].axe); });
 ok(pTrouvees===plan.pieces.length,'Pièce auto : toutes les pièces trouvées ('+pTrouvees+'/'+plan.pieces.length+')'); ok(pTrouvees&&pIou/pTrouvees>0.93,'Pièce auto : contour à l’axe des cloisons (recouvrement moyen '+(pTrouvees?(pIou/pTrouvees).toFixed(3):0)+')');
 ok(errs.length===0,'aucune erreur de page (Pièce auto) '+errs.join('|')); await p.close();
 await b.close(); console.log(n+' tests, '+bad+' echec(s)'); process.exit(bad?1:0);
})();
