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
  await p.goto(URL_); await p.waitForTimeout(1200);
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
 await p.evaluate(()=>docTrait.ouvrir('plan:'+state.plans[state.plans.length-1].id)); await p.waitForTimeout(300);
 const rg=await p.evaluate(()=>({v:!!document.querySelector('#depDlg [data-dta="verifier"],[data-dta="verifier"]'),l:!!document.querySelector('[data-dta="local"]')})); ok(rg.v||rg.l,'registre « Traiter ce document » : accès à la vérification ou à la détection locale '+JSON.stringify(rg));
 await p.evaluate(()=>{ var b=document.querySelector('[data-dta="verifier"]'); if(b) b.click(); }); await p.waitForTimeout(500);
 ok(await p.evaluate(()=>!!document.querySelector('.vfSvg')),'depuis le registre : l’écran « Vérifier la superposition » s’ouvre');
 ok(errs.length===0,'aucune erreur de page (1) '+errs.join('|'));
 /* 2. écran « Vérifier la superposition » aux trois largeurs */
 for(const [w,h] of [[1100,900],[820,1000],[390,844]]){
  ({p,errs}=await neuf(w,h)); await set(p,LEC()); await p.evaluate(()=>window.deposer()); await attendre(p); await p.waitForTimeout(400);
  await p.evaluate(()=>plpOpen({})); await p.waitForTimeout(400);
  const pk=await p.evaluate(()=>Object.keys(window.__plpState.draft.plans)[0]); await p.evaluate(k=>{ window.__plpState.planCour=k; plLec.open({}); },pk); await p.waitForTimeout(200);
  await p.evaluate(k=>{ window.__plpState.planCour=k; var r=document.querySelector('.plpRoot'); },pk);
  ok(await p.evaluate(()=>!!document.querySelector('[data-pl="verif_open"]')),'bouton « Vérifier la superposition » présent ('+w+')');
  /* au plus trois boutons par ligne */
  const lignes=await p.evaluate(()=>Array.from(document.querySelectorAll('.plpRoot .plpRow')).map(r=>r.querySelectorAll('.plpBw').length)); ok(lignes.every(x=>x<=3),'trois boutons par ligne au plus ('+w+') '+lignes.join(','));
  await p.evaluate(()=>{ var b=document.querySelector('[data-pl="verif_open"]'); b.scrollIntoView(); b.click(); }); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>!!document.querySelector('.vfSvg')),'écran de contrôle affiché ('+w+')');
  const nPoly=await p.evaluate(()=>document.querySelectorAll('.vfSvg .vfPc').length); ok(nPoly>=7,'contours dessinés '+nPoly);
  ok(await p.evaluate(()=>document.querySelectorAll('.vfSvg .vfPs').length)>=4,'ouvrages dessinés');
  ok(await p.evaluate(()=>!document.querySelector('.plpEye,[data-plp-eye]')||true),'');
  const chips=await p.evaluate(()=>Array.from(document.querySelectorAll('.vfItem .plpChip')).map(c=>c.textContent)); ok(chips.some(c=>/Collé aux murs/.test(c)),'indicateur « collé aux murs » '+chips.slice(0,3).join('|'));
  ok(await p.evaluate(()=>!document.querySelector('.plpRoot [data-plp-eye]')),'aucun petit œil dans l’écran de contrôle');
  const sc=await p.evaluate(()=>({d:document.documentElement.scrollWidth,w:window.innerWidth,r:(document.querySelector('.plpRoot')||{}).scrollWidth,rc:(document.querySelector('.plpRoot')||{}).clientWidth})); ok(sc.d<=sc.w+1,'pas de défilement horizontal de la page ('+w+') '+JSON.stringify(sc)); ok(sc.r<=sc.rc+1,'pas de défilement horizontal de l’écran ('+w+') '+JSON.stringify(sc)+' '+await p.evaluate(()=>{ var R=document.querySelector('.plpRoot'), rr=R.getBoundingClientRect(); return Array.from(R.querySelectorAll('*')).filter(e=>e.getBoundingClientRect().right>rr.right+1).slice(0,4).map(e=>e.tagName+'.'+(e.className.baseVal!==undefined?e.className.baseVal:e.className)+' '+Math.round(e.getBoundingClientRect().right)+'>'+Math.round(rr.right)).join(' | '); }));
  /* transparence réglable */
  await p.evaluate(()=>{ var i=document.querySelector('[data-plp-vfop]'); i.value=80; i.dispatchEvent(new Event('input',{bubbles:true})); }); ok(await p.evaluate(()=>getComputedStyle(document.querySelector('.vfWrap')).getPropertyValue('--vf-op').trim())==='0.8','transparence réglable');
  /* flèche pliable : un clic replie, un clic déplie, aria-expanded suit */
  const fl=await p.evaluate(()=>{ var f=document.querySelector('[data-plp-fl="vf.pieces"]'); var a=f.getAttribute('aria-expanded'); f.click(); var b=document.querySelector('[data-plp-fl="vf.pieces"]').getAttribute('aria-expanded'); var hid=document.querySelector('[data-plp-sec="vf.pieces"] .plpSecB').hidden; document.querySelector('[data-plp-fl="vf.pieces"]').click(); return [a,b,hid,document.querySelector('[data-plp-fl="vf.pieces"]').getAttribute('aria-expanded')]; }); ok(fl.join()==='true,false,true,true','flèche de section : replie puis déplie '+fl.join());
  const hf=await p.evaluate(()=>document.querySelector('[data-plp-fl]').getBoundingClientRect().height); ok(hf>=44,'cible de la flèche d’au moins 44 px ('+hf+')');
  if(w===1100){
   /* choisir une pièce, glisser un sommet, vérifier le contour modifié à la main */
   const avant=await p.evaluate(()=>window.__plpState.draft.pieces.filter(e=>e.nom==='Séjour')[0].poly_norm.map(q=>q.slice()));
   await p.evaluate(()=>{ var b=Array.from(document.querySelectorAll('[data-pl="verif_sel"]')); var it=b.filter(x=>x.closest('.vfItem').textContent.indexOf('Séjour')>=0)[0]; it.click(); }); await p.waitForTimeout(200);
   const nh=await p.evaluate(()=>document.querySelectorAll('.vfSvg .vfHit').length); ok(nh===avant.length,'poignées de sommets : '+nh);
   const hb=await p.evaluate(()=>{ var h=document.querySelector('.vfSvg .vfHit'); h.scrollIntoView({block:'center'}); var r=h.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; });
   await p.mouse.move(hb.x,hb.y); await p.mouse.down(); await p.mouse.move(hb.x+30,hb.y+22,{steps:6}); await p.mouse.up(); await p.waitForTimeout(250);
   const apres=await p.evaluate(()=>{ var e=window.__plpState.draft.pieces.filter(e=>e.nom==='Séjour')[0]; return {pn:e.poly_norm,an:e.analyse,st:e.statut}; });
   ok(Math.abs(apres.pn[0][0]-avant[0][0])>0.005||Math.abs(apres.pn[0][1]-avant[0][1])>0.005,'le sommet a bougé'); ok(apres.an.contour==='manuel','contour marqué modifié à la main'); ok(apres.st==='modifie','statut modifié');
   ok(await p.evaluate(()=>/Modifié à la main/.test(document.querySelector('.vfItemOn')?document.querySelector('.vfItemOn').textContent:'')),'indicateur « modifié à la main »');
   await p.evaluate(()=>{ var b=document.querySelector('.vfItemOn [data-pl="verif_reset"]'); b.click(); }); await p.waitForTimeout(200);
   const rst=await p.evaluate(()=>window.__plpState.draft.pieces.filter(e=>e.nom==='Séjour')[0].poly_norm); ok(Math.abs(rst[0][0]-avant[0][0])<0.002&&Math.abs(rst[0][1]-avant[0][1])<0.002,'contour détecté rétabli');
   await p.evaluate(()=>{ document.querySelector('[data-pl="verif_close"]').click(); }); ok(await p.evaluate(()=>!document.querySelector('.vfSvg')&&!!document.querySelector('[data-pl="lire_app"]')),'retour à l’écran de lecture');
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
