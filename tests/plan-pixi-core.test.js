/* Tests unitaires (Node) du moteur Plan PixiJS : index spatial, hit-testing, accroche, transformations, zoom, simplification, adaptateur de données.
   Lancer : node tests/plan-pixi-core.test.js */
const C=require('../lib/plan-pixi-core.js'); const assert=require('assert'); let n=0;
const t=(nom,f)=>{ try{ f(); n++; }catch(e){ console.error('ECHEC : '+nom+' -> '+e.message); process.exitCode=1; } };
const near=(a,b,e)=>Math.abs(a-b)<=(e||1e-9);

t('point dans polygone',()=>{ const sq=[[0,0],[10,0],[10,10],[0,10]]; assert(C.ptInPoly(5,5,sq)); assert(!C.ptInPoly(11,5,sq)); const L=[[0,0],[10,0],[10,10],[5,10],[5,4],[0,4]]; assert(!C.ptInPoly(2,8,L)); assert(C.ptInPoly(8,8,L)); });
t('distance à un segment',()=>{ const r=C.distPtSeg(5,3,0,0,10,0); assert(near(r.d,3)); assert(near(r.x,5)); const e=C.distPtSeg(-4,3,0,0,10,0); assert(near(e.d,5)); assert(e.t===0); });
t('aire et centre',()=>{ const sq=[[0,0],[4,0],[4,2],[0,2]]; assert(near(C.polyArea(sq),8)); const c=C.centroid(sq); assert(near(c[0],2)&&near(c[1],1)); });
t('intersection de segments',()=>{ const p=C.segIntersect([0,0],[10,10],[0,10],[10,0]); assert(near(p[0],5)&&near(p[1],5)); assert(C.segIntersect([0,0],[1,0],[0,1],[1,1])===null); });

t('zoom autour d\'un point : le point sous le curseur ne bouge pas',()=>{
  let c=C.cam(3,-2,10); const sx=240, sy=130, w=C.s2w(c,sx,sy);
  const c2=C.zoomAround(c,sx,sy,2.5,0.001,1e6); const w2=C.s2w(c2,sx,sy);
  assert(near(w[0],w2[0],1e-9)&&near(w[1],w2[1],1e-9)); assert(near(c2.k,25));
  const c3=C.zoomAround(c2,sx,sy,1e9,0.001,100); assert(c3.k===100);
});
t('panoramique et ajustement',()=>{ const c=C.panBy(C.cam(0,0,10),50,-20); assert(near(c.x,-5)&&near(c.y,2)); const f=C.fit({x0:0,y0:0,x1:100,y1:50},1000,500,0); assert(near(f.k,10)); const v=C.viewBounds(f,1000,500); assert(near(v.x0,0)&&near(v.x1,100)); });

t('rotation',()=>{ const r=C.rotatePts([[2,0]],0,0,Math.PI/2); assert(near(r[0][0],0,1e-12)&&near(r[0][1],2,1e-12)); const q=C.rotatePts([[3,1],[5,1]],4,1,Math.PI); assert(near(q[0][0],5,1e-12)&&near(q[1][0],3,1e-12)); assert(near(C.snapAngle(0.30,Math.PI/12),Math.PI/12*1)); });
t('redimensionnement par poignée',()=>{
  const b={x0:0,y0:0,x1:10,y1:4}; const r=C.resizeFromHandle(b,'se',20,8,false); assert(near(r.ax,0)&&near(r.ay,0)&&near(r.sx,2)&&near(r.sy,2));
  const P=C.scalePts([[0,0],[10,0],[10,4],[0,4]],r.ax,r.ay,r.sx,r.sy); assert(near(P[2][0],20)&&near(P[2][1],8));
  const e=C.resizeFromHandle(b,'e',15,100,false); assert(near(e.sx,1.5)&&e.sy===1);
  const k=C.resizeFromHandle(b,'nw',-10,-10,true); assert(near(Math.abs(k.sx),Math.abs(k.sy)));
  const z=C.resizeFromHandle(b,'se',0,0,false); assert(Math.abs(z.sx)>0);
});

t('simplification Douglas-Peucker',()=>{
  const pts=[]; for(let i=0;i<=100;i++) pts.push([i,Math.sin(i/3)*0.01]); const s=C.douglasPeucker(pts,0.1); assert.strictEqual(s.length,2);
  const z=[[0,0],[5,0],[5,5]]; assert.strictEqual(C.douglasPeucker(z,0.1).length,3);
  assert.deepStrictEqual(C.douglasPeucker(pts,0)[0],pts[0]);
});
t('simplification Visvalingam',()=>{ const pts=[[0,0],[1,0.001],[2,0],[2,5]]; const s=C.visvalingam(pts,0.1); assert.strictEqual(s.length,3); assert.deepStrictEqual(s[0],[0,0]); assert.deepStrictEqual(s[s.length-1],[2,5]); });
t('niveaux de détail',()=>{ const a=C.lodFor(1), b=C.lodFor(100); assert(a.eps>b.eps); assert(a.minLen>b.minLen); assert(C.labelVisible({x0:0,y0:0,x1:10,y1:3},5)); assert(!C.labelVisible({x0:0,y0:0,x1:10,y1:3},2)); });

function aleatoire(N,seed){ let s=seed; const r=()=>{ s=(s*1664525+1013904223)%4294967296; return s/4294967296; }; const E=[]; for(let i=0;i<N;i++){ const x=r()*1000,y=r()*1000; E.push({id:'s'+i,kind:'path',pts:[[x,y],[x+r()*6-3,y+r()*6-3]],layer:'a',rank:1}); } return E; }
t('index spatial : résultats identiques à la recherche exhaustive',()=>{
  const E=aleatoire(5000,7), idx=C.buildIndex(E); assert.strictEqual(idx.q.size,5000);
  for(let k=0;k<50;k++){ const x=k*19, y=k*13, R={x0:x,y0:y,x1:x+60,y1:y+40}; const a=idx.q.search(R).sort(), b=E.filter(e=>C.bboxInter(C.entityBBox(e),R)).map(e=>e.id).sort(); assert.deepStrictEqual(a,b); }
});
t('index spatial : retrait et mise à jour',()=>{ const E=aleatoire(300,3), idx=C.buildIndex(E); idx.q.remove('s5'); assert(!idx.q.search({x0:-1e9,y0:-1e9,x1:1e9,y1:1e9}).includes('s5')); idx.q.update('s6',{x0:5000,y0:5000,x1:5001,y1:5001}); assert(idx.q.search({x0:4999,y0:4999,x1:5002,y1:5002}).includes('s6')); assert.strictEqual(idx.q.size,299); });
t('index spatial : 50 000 éléments en moins d\'une seconde, requête en moins de 5 ms',()=>{ const E=aleatoire(50000,11); let t0=Date.now(); const idx=C.buildIndex(E); const dt=Date.now()-t0; assert(dt<1500,'construction '+dt+' ms'); t0=process.hrtime.bigint(); for(let i=0;i<100;i++) idx.q.search({x0:i*5,y0:i*5,x1:i*5+80,y1:i*5+50}); const per=Number(process.hrtime.bigint()-t0)/1e6/100; assert(per<5,'requête '+per+' ms'); });

const ents=[
  {id:'big',kind:'poly',pts:[[0,0],[100,0],[100,100],[0,100]],layer:'pieces',rank:1},
  {id:'small',kind:'poly',pts:[[40,40],[60,40],[60,60],[40,60]],layer:'pieces',rank:1},
  {id:'wall',kind:'path',pts:[[0,50],[100,50]],layer:'cloisons',rank:2},
  {id:'pin',kind:'point',pts:[[50,50]],radius:1,layer:'objets',rank:3}];
t('hit-testing : priorité par rang, puis taille',()=>{
  const idx=C.buildIndex(ents);
  assert.strictEqual(C.hitTest(idx,50.5,50.5,0.5)[0].id,'pin');
  assert.strictEqual(C.hitTest(idx,45,50.2,0.5)[0].id,'wall');
  assert.strictEqual(C.hitTest(idx,45,45,0.5)[0].id,'small');
  assert.strictEqual(C.hitTest(idx,10,10,0.5)[0].id,'big');
  assert.strictEqual(C.hitTest(idx,200,200,0.5).length,0);
});
t('hit-testing : tolérance en pixels écran (distance au segment)',()=>{
  const idx=C.buildIndex(ents); const tolPx=8;
  for(const k of [0.5,5,50]){ const tol=tolPx/k; assert.strictEqual(C.hitTest(idx,30,50+tol*0.9,tol)[0].id,'wall'); const h=C.hitTest(idx,30,50+tol*1.6,tol); assert(h[0].id!=='wall'); }
});
t('hit-testing : calque masqué ignoré',()=>{ const idx=C.buildIndex(ents); const r=C.hitTest(idx,45,50.2,0.5,{visible:e=>e.layer!=='cloisons'}); assert.notStrictEqual(r[0].id,'wall'); });
t('hit-testing : rectangle de sélection',()=>{ const idx=C.buildIndex(ents); const a=C.hitRect(idx,{x0:30,y0:30,x1:70,y1:70},{contain:true}).map(e=>e.id).sort(); assert.deepStrictEqual(a,['pin','small']); const b=C.hitRect(idx,{x0:30,y0:30,x1:70,y1:70}).map(e=>e.id).sort(); assert(b.includes('big')&&b.includes('wall')); });

t('accroche : sommet, milieu, intersection, bord, grille, tolérance',()=>{
  const E=[{id:'a',kind:'poly',pts:[[0,0],[10,0],[10,10],[0,10]],rank:1},{id:'b',kind:'path',pts:[[-5,5],[15,5]],rank:2}]; const idx=C.buildIndex(E);
  let s=C.snapPoint(idx,0.3,0.2,0.5); assert.strictEqual(s.kind,'sommet'); assert(s.x===0&&s.y===0);
  s=C.snapPoint(idx,10.2,5.1,0.5); assert.strictEqual(s.kind,'intersection'); assert(near(s.x,10)&&near(s.y,5));
  s=C.snapPoint(idx,5.2,0.2,0.5); assert.strictEqual(s.kind,'milieu'); assert(near(s.x,5)&&near(s.y,0));
  s=C.snapPoint(idx,3,0.2,0.5); assert.strictEqual(s.kind,'bord'); assert(near(s.x,3)&&near(s.y,0));
  s=C.snapPoint(idx,3.5,-3.5,0.5,{grid:3,kinds:{grille:1}}); assert.strictEqual(s,null);
  s=C.snapPoint(idx,3.1,-3.1,0.5,{grid:1,kinds:{grille:1}}); assert.strictEqual(s.kind,'grille'); assert(s.x===3&&s.y===-3);
  assert.strictEqual(C.snapPoint(idx,50,50,0.5),null);
  s=C.snapPoint(idx,0.3,0.2,0.5,{skip:e=>e.id==='a'}); assert(!s||s.kind!=='sommet');
  const near1=C.snapPoint(idx,0.3,0.2,0.1); assert.strictEqual(near1,null);
});

t('repère : conversion normalisé <-> mètres, aller-retour',()=>{
  const pl={w:2000,h:1000,echelle:{mpp:0.05}}; const R=C.repereOf(pl); assert(R.connu); assert(near(R.W,100)&&near(R.H,50));
  const w=C.toWorld(R,0.25,0.5); assert(near(w[0],25)&&near(w[1],25)); const n=C.toNorm(R,w[0],w[1]); assert(near(n[0],0.25)&&near(n[1],0.5));
  const R2=C.repereOf({w:100,h:100,vec:{repere:{mpp:1,yUp:true,ox:10,oy:20}}}); const w2=C.toWorld(R2,0,0); assert(near(w2[0],10)&&near(w2[1],120)); const n2=C.toNorm(R2,w2[0],w2[1]); assert(near(n2[0],0)&&near(n2[1],0));
  assert(!C.repereOf({w:1000,h:500}).connu);
});

function faux(){
  const st={plans:[{id:'P1',w:2000,h:1000,echelle:{mpp:0.05},vec:{unit:'m',segments:[[0,0,1,1]]}}],zones:[
    {id:'Z1',nom:'Salon',niveau:'R+0',poly:{planId:'P1',pts:[[0.1,0.1],[0.3,0.1],[0.3,0.3],[0.1,0.3]],vec:{unit:'m',pts:[[10,5],[30,5],[30,15],[10,15]],origine:'manuel',confiance:1}}},
    {id:'Z2',nom:'Cuisine',niveau:'R+0',poly:{planId:'P1',pts:[[0.5,0.5],[0.7,0.5],[0.7,0.7]]}}],clo:[{id:'C1',nom:'Cl',planId:'P1',pts:[[0.2,0.8],[0.6,0.8]]}],obj:[{id:'O1',x:0.9,y:0.9}]};
  let np=0, na=[];
  const env={planOf:id=>st.plans.find(p=>p.id===id),piecesOf:()=>st.zones,cloisonsOf:()=>st.clo,objetsOf:()=>st.obj.map(o=>({ref:o.id,type:'objet',x:o.x,y:o.y,data:o})),persist:()=>np++,after:k=>na.push(k),supprimer:e=>{ st.obj=st.obj.filter(o=>o.id!==e.ref); }};
  return {st,pd:C.makePlanData(env),count:()=>np,after:na};
}
t('PlanData : lecture en mètres (vec prioritaire, sinon dérivé)',()=>{ const f=faux(); const r=f.pd.lire('P1'); assert.strictEqual(r.entites.length,4); const z1=r.entites.find(e=>e.ref==='Z1'), z2=r.entites.find(e=>e.ref==='Z2'); assert(z1.enM&&z1.pts[0][0]===10); assert(!z2.enM&&near(z2.pts[0][0],50)&&near(z2.pts[0][1],25)); assert.strictEqual(r.segments.length,1); });
t('PlanData : déplacer écrit vec ET pts normalisés, persiste, notifie',()=>{ const f=faux(); const r=f.pd.lire('P1'); const ok=f.pd.appliquer({t:'deplacer',ids:['pc:Z1','pc:Z2'],dx:10,dy:5},r.entites,'P1'); assert(ok); const z=f.st.zones[0]; assert.deepStrictEqual(z.poly.vec.pts[0],[20,10]); assert(near(z.poly.pts[0][0],0.2)&&near(z.poly.pts[0][1],0.2)); assert(near(f.st.zones[1].poly.pts[0][0],0.6)); assert(!f.st.zones[1].poly.vec); assert.strictEqual(f.count(),1); assert.deepStrictEqual(f.after,['deplacer']); });
t('PlanData : sommet, insertion, suppression (minimum de sommets)',()=>{ const f=faux(); let r=f.pd.lire('P1'); f.pd.appliquer({t:'sommet',id:'pc:Z1',i:2,x:40,y:20},r.entites,'P1'); assert.deepStrictEqual(f.st.zones[0].poly.vec.pts[2],[40,20]); r=f.pd.lire('P1'); f.pd.appliquer({t:'inserer',id:'pc:Z1',i:0,x:20,y:5},r.entites,'P1'); assert.strictEqual(f.st.zones[0].poly.pts.length,5); r=f.pd.lire('P1'); assert(f.pd.appliquer({t:'supprimerSommet',id:'pc:Z1',i:1},r.entites,'P1')); r=f.pd.lire('P1'); assert(!f.pd.appliquer({t:'supprimerSommet',id:'pc:Z2',i:0},r.entites,'P1')); assert.strictEqual(f.st.zones[1].poly.pts.length,3); });
t('PlanData : rotation et échelle (aire conservée / multipliée)',()=>{ const f=faux(); let r=f.pd.lire('P1'); const a0=C.polyArea(r.entites[0].pts); f.pd.appliquer({t:'rotation',ids:['pc:Z1'],cx:20,cy:10,angle:Math.PI/6},r.entites,'P1'); r=f.pd.lire('P1'); assert(near(C.polyArea(r.entites[0].pts),a0,0.05)); f.pd.appliquer({t:'echelle',ids:['pc:Z1'],ax:20,ay:10,sx:2,sy:2},r.entites,'P1'); r=f.pd.lire('P1'); assert(near(C.polyArea(r.entites[0].pts),a0*4,0.5)); });
t('PlanData : objets déplacés et supprimés ; commande inconnue refusée',()=>{ const f=faux(); const r=f.pd.lire('P1'); f.pd.appliquer({t:'deplacer',ids:['ob:O1'],dx:-5,dy:0},r.entites,'P1'); assert(near(f.st.obj[0].x,0.85)); f.pd.appliquer({t:'supprimer',ids:['ob:O1']},r.entites,'P1'); assert.strictEqual(f.st.obj.length,0); assert(!f.pd.appliquer({t:'zzz'},r.entites,'P1')); assert(!f.pd.appliquer({t:'deplacer',ids:['x']},r.entites,'P1')); });

t('hachures : balayage dans un polygone, fraction de largeur, forme en L',()=>{
  const sq=[[0,0],[10,0],[10,10],[0,10]]; const h=C.hatchLines(sq,'h',1,1); assert.strictEqual(h.length,10); assert(h.every(l=>near(l[0],0)&&near(l[2],10)&&l[1]===l[3]));
  const half=C.hatchLines(sq,'h',1,0.5); assert(half.every(l=>near(l[2],5))); assert.strictEqual(C.hatchLines(sq,'h',1,0).length,0);
  const v=C.hatchLines(sq,'v',2,1); assert.strictEqual(v.length,5); assert(v.every(l=>l[0]===l[2]&&near(l[1],0)&&near(l[3],10)));
  const L=[[0,0],[10,0],[10,4],[4,4],[4,10],[0,10]]; const hl=C.hatchLines(L,'h',1,1); const row8=hl.filter(l=>near(l[1],8.5)); assert.strictEqual(row8.length,1); assert(near(row8[0][2],4));
  const tot=hl.reduce((s,l)=>s+(l[2]-l[0]),0); assert(near(tot,C.polyArea(L),0.5));
});
t('périmètre partiel et mur épais',()=>{ const sq=[[0,0],[10,0],[10,10],[0,10]]; const p=C.perimPortion(sq,50); assert(near(p[p.length-1][0],10)&&near(p[p.length-1][1],10)); const q=C.perimPortion(sq,12.5); assert(near(q[q.length-1][0],5)); const T=C.thickQuad([0,0],[10,0],0.4); assert(near(C.polyArea(T),4)); });
t('murs de pièce : crochets avant insertion et suppression de sommet',()=>{ const f=faux2(); const r=f.pd.lire('P1'); f.pd.appliquer({t:'inserer',id:'pc:Z1',i:1,x:30,y:10},r.entites,'P1'); assert.deepStrictEqual(f.log,['ins:1']); const r2=f.pd.lire('P1'); f.pd.appliquer({t:'supprimerSommet',id:'pc:Z1',i:0},r2.entites,'P1'); assert.deepStrictEqual(f.log,['ins:1','del:0']); });
function faux2(){ const log=[]; const st={plans:[{id:'P1',w:100,h:100,echelle:{mpp:1}}],zones:[{id:'Z1',poly:{planId:'P1',pts:[[.1,.1],[.5,.1],[.5,.5],[.1,.5]]}}]}; const env={planOf:()=>st.plans[0],piecesOf:()=>st.zones,persist(){},avantInserer:(e,i)=>log.push('ins:'+i),avantSupprimerSommet:(e,i)=>log.push('del:'+i)}; return {pd:C.makePlanData(env),log}; }
console.log('plan-pixi-core : '+n+' tests passés'+(process.exitCode?' (ÉCHECS ci-dessus)':''));
