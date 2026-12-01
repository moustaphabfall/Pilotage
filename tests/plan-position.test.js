/* Tests du positionnement automatique de deux plans (translation, rotation, échelle) par appariement des murs.
   Lancer : node tests/plan-position.test.js */
const fs=require('fs'), path=require('path'), assert=require('assert');
const J=require('./plan-analyse-jeux.js');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const src=/<script id="planAnalyseJs">([\s\S]*?)<\/script>/.exec(html)[1];
global.window=global; new Function(src).call(global); const PA=global.PlanAnalyse; let n=0, bad=0;
function masque(toile){ const img=toile.rgba(), P=PA.preparer(img), m=PA.murs(P,{gmax:80}); return {mask:m.mask,W:img.width,H:img.height}; }
/* erreur (en pixels de B) du recalage estimé : un point de A, passé dans le repère de B par la vraie transformation, doit retomber sur lui-même */
function erreur(r,sc,ang,tx,ty){ let m=0; [[300,300],[900,200],[500,700]].forEach(([x,y])=>{ const P=PA.appliquerTransfo(r,x,y); const bx=sc*(Math.cos(ang)*P[0]-Math.sin(ang)*P[1])+tx, by=sc*(Math.sin(ang)*P[0]+Math.cos(ang)*P[1])+ty; m=Math.max(m,Math.hypot(bx-x,by-y)); }); return m; }
function t(nom,fn){ n++; try{ fn(); }catch(e){ bad++; console.error('ECHEC : '+nom+' -> '+(e&&e.message)); } }
const A=J.planL(), MA=masque(A.toile);
[[1,0,0,0],[1,0.12,60,-40],[0.8,0.2,-80,70],[1,Math.PI/2,1000,100],[1,Math.PI,1300,1000]].forEach(([sc,ang,tx,ty])=>{
 t('plan décalé / tourné / à autre échelle : aligné avec certitude (échelle connue) '+[sc,ang.toFixed(2),tx,ty],()=>{ const MB=masque(A.toile.transformer(sc,ang,tx,ty)); const r=PA.aligner(MA,MB,{echelle:1/sc}); assert(r.ok&&r.sure,'pas sûr '+JSON.stringify(r)); const e=erreur(r,sc,ang,tx,ty); assert(e<6,'erreur '+e); });
});
t('échelle inconnue : retrouvée par les murs',()=>{ const sc=0.8,ang=0.2,tx=-80,ty=70; const MB=masque(A.toile.transformer(sc,ang,tx,ty)); const r=PA.aligner(MA,MB,{}); assert(r.ok&&r.sure,'pas sûr'); assert(erreur(r,sc,ang,tx,ty)<4); near(r.echelle,1/sc,0.03); });
t('rotation et échelle estimées',()=>{ const MB=masque(A.toile.transformer(0.8,0.2,-80,70)); const r=PA.aligner(MA,MB,{echelle:1.25}); near(r.angle,-0.2*180/Math.PI,1.2); near(r.echelle,1.25,0.03); });
t('plan sans rapport : non aligné (reste en place)',()=>{ const R=J.planRect(); const r=PA.aligner(MA,masque(R.toile),{}); assert(!r.sure,'faux accord '+JSON.stringify(r)); });
t('plan presque vide : non aligné',()=>{ const T=new J.Toile(1400,1000); T.rect(300,300,330,700,20); const r=PA.aligner(MA,masque(T),{}); assert(!r.ok||!r.sure); });
t('plan identique : identité',()=>{ const r=PA.aligner(MA,masque(A.toile),{echelle:1}); assert(r.sure); near(r.a,1,0.01); near(r.b,0,0.01); near(r.tx,0,3); near(r.ty,0,3); });
t('plans de tailles d’image différentes : la transformation est exprimée en pixels d’origine',()=>{ const B=A.toile.transformer(1,0.1,40,30,1000,800); const MB=masque(B); const r=PA.aligner(MA,MB,{echelle:1}); assert(r.sure); assert(erreur(r,1,0.1,40,30)<4); });
t('module local : aucun réseau',()=>{ ['fetch(','XMLHttpRequest','WebSocket','new Worker'].forEach(w=>assert(src.indexOf(w)<0)); });
function near(a,b,e){ assert(Math.abs(a-b)<=e,a+' != '+b); }
console.log(n+' tests, '+bad+' echec(s)'); process.exit(bad?1:0);
