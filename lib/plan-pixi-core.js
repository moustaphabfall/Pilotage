/* PlanPixiCore : briques pures (sans navigateur, sans PixiJS) du moteur d'affichage et d'édition 2D.
   Réutilisable hors du Plan (schémas des modules de calcul). Unité du monde : le mètre (ou toute unité, le moteur n'en suppose aucune).
   Contenu : géométrie, caméra (zoom autour d'un point), transformations, simplification (Douglas-Peucker, Visvalingam),
   index spatial (quadtree), hit-testing, accroche, adaptateur de données PlanData (lecture + appliquer(commande)). */
(function(root, factory){ if(typeof module==='object' && module.exports) module.exports = factory(); else root.PlanPixiCore = factory(); })(typeof self!=='undefined'?self:this, function(){
'use strict';

/* ===== Géométrie ===== */
function bboxOf(pts){
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(let i=0;i<pts.length;i++){ const p=pts[i]; if(p[0]<x0)x0=p[0]; if(p[0]>x1)x1=p[0]; if(p[1]<y0)y0=p[1]; if(p[1]>y1)y1=p[1]; }
  return {x0,y0,x1,y1};
}
function bboxUnion(a,b){ if(!a) return b; if(!b) return a; return {x0:Math.min(a.x0,b.x0),y0:Math.min(a.y0,b.y0),x1:Math.max(a.x1,b.x1),y1:Math.max(a.y1,b.y1)}; }
function bboxInter(a,b){ return !(a.x1<b.x0 || a.x0>b.x1 || a.y1<b.y0 || a.y0>b.y1); }
function bboxGrow(b,m){ return {x0:b.x0-m,y0:b.y0-m,x1:b.x1+m,y1:b.y1+m}; }
function ptInPoly(x,y,pts){
  let c=false;
  for(let i=0,j=pts.length-1;i<pts.length;j=i++){
    const a=pts[i], b=pts[j];
    if(((a[1]>y)!==(b[1]>y)) && (x < (b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])) c=!c;
  }
  return c;
}
function distPtSeg(px,py,ax,ay,bx,by){
  const dx=bx-ax, dy=by-ay, l2=dx*dx+dy*dy;
  let t = l2>0 ? ((px-ax)*dx+(py-ay)*dy)/l2 : 0; t = t<0?0:t>1?1:t;
  const x=ax+t*dx, y=ay+t*dy;
  return {d:Math.hypot(px-x,py-y), t, x, y};
}
function distToPath(px,py,pts,closed){
  let best={d:Infinity,i:-1,t:0,x:0,y:0}; const n=pts.length, m=closed?n:n-1;
  for(let i=0;i<m;i++){ const a=pts[i], b=pts[(i+1)%n]; const r=distPtSeg(px,py,a[0],a[1],b[0],b[1]); if(r.d<best.d) best={d:r.d,i,t:r.t,x:r.x,y:r.y}; }
  return best;
}
function polyArea(pts){ let s=0; for(let i=0;i<pts.length;i++){ const a=pts[i], b=pts[(i+1)%pts.length]; s+=a[0]*b[1]-b[0]*a[1]; } return Math.abs(s)/2; }
function centroid(pts){
  let a=0,cx=0,cy=0;
  for(let i=0;i<pts.length;i++){ const p=pts[i], q=pts[(i+1)%pts.length]; const f=p[0]*q[1]-q[0]*p[1]; a+=f; cx+=(p[0]+q[0])*f; cy+=(p[1]+q[1])*f; }
  if(Math.abs(a)<1e-12){ const b=bboxOf(pts); return [(b.x0+b.x1)/2,(b.y0+b.y1)/2]; }
  return [cx/(3*a), cy/(3*a)];
}
function segIntersect(a,b,c,d){
  const r0=b[0]-a[0], r1=b[1]-a[1], s0=d[0]-c[0], s1=d[1]-c[1], den=r0*s1-r1*s0;
  if(Math.abs(den)<1e-12) return null;
  const t=((c[0]-a[0])*s1-(c[1]-a[1])*s0)/den, u=((c[0]-a[0])*r1-(c[1]-a[1])*r0)/den;
  if(t<0||t>1||u<0||u>1) return null;
  return [a[0]+t*r0, a[1]+t*r1];
}

/* ===== Caméra : écran = (monde - origine) * k ===== */
function cam(x,y,k){ return {x:x||0,y:y||0,k:k||1}; }
function w2s(c,wx,wy){ return [(wx-c.x)*c.k,(wy-c.y)*c.k]; }
function s2w(c,sx,sy){ return [sx/c.k+c.x, sy/c.k+c.y]; }
function zoomAround(c,sx,sy,f,kmin,kmax){
  const k=Math.max(kmin||1e-6, Math.min(kmax||1e9, c.k*f)); const w=s2w(c,sx,sy);
  return {x:w[0]-sx/k, y:w[1]-sy/k, k};
}
function panBy(c,dsx,dsy){ return {x:c.x-dsx/c.k, y:c.y-dsy/c.k, k:c.k}; }
function fit(b,vw,vh,margin){
  margin = margin==null?24:margin; const w=Math.max(1e-9,b.x1-b.x0), h=Math.max(1e-9,b.y1-b.y0);
  const k=Math.max(1e-9, Math.min((vw-2*margin)/w,(vh-2*margin)/h));
  return {k, x:(b.x0+b.x1)/2-vw/(2*k), y:(b.y0+b.y1)/2-vh/(2*k)};
}
function viewBounds(c,vw,vh){ return {x0:c.x,y0:c.y,x1:c.x+vw/c.k,y1:c.y+vh/c.k}; }

/* ===== Transformations (tableaux de points [x,y]) ===== */
function translatePts(pts,dx,dy){ return pts.map(p=>[p[0]+dx,p[1]+dy]); }
function rotatePts(pts,cx,cy,ang){
  const c=Math.cos(ang), s=Math.sin(ang);
  return pts.map(p=>{ const x=p[0]-cx, y=p[1]-cy; return [cx+x*c-y*s, cy+x*s+y*c]; });
}
function scalePts(pts,ax,ay,sx,sy){ return pts.map(p=>[ax+(p[0]-ax)*sx, ay+(p[1]-ay)*sy]); }
function snapAngle(ang,step){ return Math.round(ang/step)*step; }
/* Poignées de redimensionnement : renvoie l'ancre (coin ou milieu opposé) et les facteurs, d'après la nouvelle position (wx,wy) de la poignée. */
const HANDLES = {nw:[0,0],n:[.5,0],ne:[1,0],e:[1,.5],se:[1,1],s:[.5,1],sw:[0,1],w:[0,.5]};
function resizeFromHandle(b,h,wx,wy,keepRatio){
  const fx=HANDLES[h][0], fy=HANDLES[h][1], ax=b.x0+(1-fx)*(b.x1-b.x0), ay=b.y0+(1-fy)*(b.y1-b.y0);
  const w0=b.x1-b.x0, h0=b.y1-b.y0;
  let sx=1, sy=1;
  if(fx!==.5 && w0>1e-12) sx=(wx-ax)/((fx?b.x1:b.x0)-ax);
  if(fy!==.5 && h0>1e-12) sy=(wy-ay)/((fy?b.y1:b.y0)-ay);
  if(keepRatio){ if(fx===.5) sx=sy; else if(fy===.5) sy=sx; else { const m=Math.abs(sx)>Math.abs(sy)?sx:sy; sx=m; sy=m; } }
  const MIN=0.02; if(Math.abs(sx)<MIN) sx=MIN*(sx<0?-1:1); if(Math.abs(sy)<MIN) sy=MIN*(sy<0?-1:1);
  return {ax,ay,sx,sy};
}

/* ===== Hachures et périmètre (vues sol, plafonds, murs) ===== */
/* Hachures d'un polygone par balayage : orient 'h' (traits horizontaux) ou 'v' ; seule la fraction frac (0..1) de la largeur (h) ou de la hauteur (v) est couverte. Renvoie [[x1,y1,x2,y2]..] */
function hatchLines(pts,orient,spacing,frac){
  const b=bboxOf(pts), out=[]; if(!(spacing>0)||pts.length<3) return out; frac=frac==null?1:Math.max(0,Math.min(1,frac));
  const h=orient==='h', lo=h?b.y0:b.x0, hi=h?b.y1:b.x1, cl0=h?b.x0:b.y0, cl1=cl0+((h?b.x1-b.x0:b.y1-b.y0))*frac;
  if(frac<=0) return out;
  for(let c=lo+spacing/2;c<hi;c+=spacing){
    const xs=[]; const n=pts.length;
    for(let i=0;i<n;i++){ const a=pts[i], d=pts[(i+1)%n]; const a1=h?a[1]:a[0], d1=h?d[1]:d[0]; if((a1>c)!==(d1>c)){ const t=(c-a1)/(d1-a1); xs.push(h?a[0]+t*(d[0]-a[0]):a[1]+t*(d[1]-a[1])); } }
    xs.sort((p,q)=>p-q);
    for(let i=0;i+1<xs.length;i+=2){ const s0=Math.max(xs[i],cl0), s1=Math.min(xs[i+1],cl1); if(s1>s0) out.push(h?[s0,c,s1,c]:[c,s0,c,s1]); }
  }
  return out;
}
/* Portion pct (0..100) du périmètre, en partant du premier sommet : polyligne */
function perimPortion(pts,pct){
  const n=pts.length, L=pts.map((p,i)=>{ const q=pts[(i+1)%n]; return Math.hypot(q[0]-p[0],q[1]-p[1]); }), tot=L.reduce((a,b)=>a+b,0); let rest=tot*pct/100; const out=[pts[0]];
  for(let i=0;i<n&&rest>0;i++){ const a=pts[i], b=pts[(i+1)%n]; if(rest>=L[i]){ out.push(b); rest-=L[i]; } else { const f=rest/L[i]; out.push([a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]); rest=0; } }
  return out;
}
/* Rectangle épais (mur) autour du segment a-b, épaisseur ep : 4 sommets */
function thickQuad(a,b,ep){
  const dx=b[0]-a[0], dy=b[1]-a[1], l=Math.hypot(dx,dy)||1e-9, nx=-dy/l*ep/2, ny=dx/l*ep/2;
  return [[a[0]+nx,a[1]+ny],[b[0]+nx,b[1]+ny],[b[0]-nx,b[1]-ny],[a[0]-nx,a[1]-ny]];
}

/* ===== Simplification ===== */
function douglasPeucker(pts,eps){
  const n=pts.length; if(n<=2||eps<=0) return pts.slice();
  const keep=new Uint8Array(n); keep[0]=keep[n-1]=1; const st=[[0,n-1]];
  while(st.length){
    const [i,j]=st.pop(); let md=-1, mi=-1; const a=pts[i], b=pts[j];
    for(let k=i+1;k<j;k++){ const d=distPtSeg(pts[k][0],pts[k][1],a[0],a[1],b[0],b[1]).d; if(d>md){ md=d; mi=k; } }
    if(md>eps){ keep[mi]=1; st.push([i,mi],[mi,j]); }
  }
  const out=[]; for(let i=0;i<n;i++) if(keep[i]) out.push(pts[i]); return out;
}
function triArea(a,b,c){ return Math.abs((a[0]*(b[1]-c[1])+b[0]*(c[1]-a[1])+c[0]*(a[1]-b[1]))/2); }
function visvalingam(pts,minArea){
  if(pts.length<=2||minArea<=0) return pts.slice();
  let P=pts.slice();
  for(;;){
    if(P.length<=2) break; let mi=-1, ma=Infinity;
    for(let i=1;i<P.length-1;i++){ const a=triArea(P[i-1],P[i],P[i+1]); if(a<ma){ ma=a; mi=i; } }
    if(ma>=minArea) break; P.splice(mi,1);
  }
  return P;
}
/* Niveaux de détail d'après le zoom k (pixels par unité) */
function lodFor(k){
  return {
    eps: 0.7/k,                 /* tolérance de simplification : 0,7 px */
    minLen: 0.8/k,              /* un trait plus court que 0,8 px n'est pas dessiné */
    bucket: Math.floor(Math.log2(Math.max(k,1e-9))),
    texts: k >= 0,              /* décidé par pièce selon sa taille écran (voir labelVisible) */
  };
}
function labelVisible(bboxWorld,k,minPx){ return Math.max(bboxWorld.x1-bboxWorld.x0, bboxWorld.y1-bboxWorld.y0)*k >= (minPx||40); }

/* ===== Index spatial : quadtree d'étiquettes rectangulaires ===== */
class Quadtree {
  constructor(bounds,maxItems,maxDepth){
    this.root={b:bounds,items:new Map(),kids:null,depth:0}; this.maxItems=maxItems||16; this.maxDepth=maxDepth||12; this.where=new Map(); this.size=0;
  }
  _contains(b,r){ return r.x0>=b.x0 && r.x1<=b.x1 && r.y0>=b.y0 && r.y1<=b.y1; }
  _split(n){
    const b=n.b, mx=(b.x0+b.x1)/2, my=(b.y0+b.y1)/2;
    n.kids=[{b:{x0:b.x0,y0:b.y0,x1:mx,y1:my},items:new Map(),kids:null,depth:n.depth+1},{b:{x0:mx,y0:b.y0,x1:b.x1,y1:my},items:new Map(),kids:null,depth:n.depth+1},
            {b:{x0:b.x0,y0:my,x1:mx,y1:b.y1},items:new Map(),kids:null,depth:n.depth+1},{b:{x0:mx,y0:my,x1:b.x1,y1:b.y1},items:new Map(),kids:null,depth:n.depth+1}];
    const mv=[...n.items]; n.items=new Map();
    for(const [id,r] of mv){ const k=n.kids.find(c=>this._contains(c.b,r)); if(k){ k.items.set(id,r); this.where.set(id,k); } else { n.items.set(id,r); this.where.set(id,n); } }
  }
  insert(id,r){
    if(this.where.has(id)) this.remove(id);
    let n=this.root;
    if(!this._contains(n.b,r)){ n.items.set(id,r); this.where.set(id,n); this.size++; return; }
    for(;;){
      if(n.kids){ const k=n.kids.find(c=>this._contains(c.b,r)); if(k){ n=k; continue; } break; }
      if(n.items.size>=this.maxItems && n.depth<this.maxDepth){ this._split(n); continue; }
      break;
    }
    n.items.set(id,r); this.where.set(id,n); this.size++;
  }
  remove(id){ const n=this.where.get(id); if(!n) return false; n.items.delete(id); this.where.delete(id); this.size--; return true; }
  update(id,r){ this.insert(id,r); }
  search(r,out){
    out=out||[]; const st=[this.root];
    while(st.length){ const n=st.pop(); if(n!==this.root && !bboxInter(n.b,r)) continue;
      for(const [id,b] of n.items) if(bboxInter(b,r)) out.push(id);
      if(n.kids) for(const k of n.kids) st.push(k); }
    return out;
  }
  clear(){ this.root.items=new Map(); this.root.kids=null; this.where=new Map(); this.size=0; }
}

/* ===== Entités : {id, kind:'poly'|'path'|'point', pts, layer, rank, ...} =====
   rank = priorité d'affichage et de sélection (plus grand = au-dessus). */
function entityBBox(e){
  if(e.kind==='point') return {x0:e.pts[0][0],y0:e.pts[0][1],x1:e.pts[0][0],y1:e.pts[0][1]};
  return bboxOf(e.pts);
}
function buildIndex(entities,bounds){
  let b=bounds; if(!b){ entities.forEach(e=>{ b=bboxUnion(b,entityBBox(e)); }); b=b?bboxGrow(b,1):{x0:0,y0:0,x1:1,y1:1}; }
  const q=new Quadtree(b,16,12); const byId=new Map();
  entities.forEach(e=>{ q.insert(e.id,entityBBox(e)); byId.set(e.id,e); });
  return {q,byId,bounds:b};
}

/* ===== Hit-testing =====
   tol = tolérance en unités du monde (pixels écran / k). Renvoie la liste triée : rang décroissant, puis proximité, puis petite surface d'abord. */
function hitTest(idx,wx,wy,tol,opt){
  opt=opt||{}; const isVis=opt.visible||(()=>true), res=[];
  const ids=idx.q.search({x0:wx-tol,y0:wy-tol,x1:wx+tol,y1:wy+tol});
  for(const id of ids){
    const e=idx.byId.get(id); if(!e||!isVis(e)) continue;
    let d=Infinity, inside=false, area=0;
    if(e.kind==='point'){ const r=(e.radius||0)+tol; d=Math.hypot(wx-e.pts[0][0],wy-e.pts[0][1]); if(d>r) continue; d=Math.max(0,d-(e.radius||0)); }
    else if(e.kind==='path'){ d=distToPath(wx,wy,e.pts,false).d; if(d>tol) continue; }
    else {
      inside=ptInPoly(wx,wy,e.pts); d=inside?0:distToPath(wx,wy,e.pts,true).d;
      if(!inside && d>tol) continue; area=polyArea(e.pts);
      if(inside && opt.edgesOnly) continue;
    }
    res.push({id,e,d,area,inside});
  }
  res.sort((a,b)=> (b.e.rank||0)-(a.e.rank||0) || (a.d-b.d) || (a.area-b.area));
  return res;
}
function hitRect(idx,r,opt){
  opt=opt||{}; const isVis=opt.visible||(()=>true), out=[]; const contain=!!opt.contain;
  for(const id of idx.q.search(r)){
    const e=idx.byId.get(id); if(!e||!isVis(e)) continue; const b=entityBBox(e);
    if(contain ? (b.x0>=r.x0&&b.x1<=r.x1&&b.y0>=r.y0&&b.y1<=r.y1) : true) out.push(e);
  }
  return out;
}

/* ===== Accroche : sommet > intersection > milieu > bord > grille ===== */
function snapPoint(idx,wx,wy,tol,opt){
  opt=opt||{}; const isVis=opt.visible||(()=>true), skip=opt.skip||(()=>false), kinds=opt.kinds||{sommet:1,milieu:1,intersection:1,bord:1,grille:1};
  const cand=idx.q.search({x0:wx-tol,y0:wy-tol,x1:wx+tol,y1:wy+tol}); const best={};
  const keep=(kind,x,y,e)=>{ const d=Math.hypot(wx-x,wy-y); if(d<=tol && (!best[kind]||d<best[kind].d)) best[kind]={kind,x,y,d,id:e&&e.id}; };
  const segs=[];
  for(const id of cand){
    const e=idx.byId.get(id); if(!e||!isVis(e)||skip(e)) continue;
    if(e.kind==='point'){ if(kinds.sommet) keep('sommet',e.pts[0][0],e.pts[0][1],e); continue; }
    const P=e.pts, n=P.length, m=e.kind==='poly'?n:n-1;
    for(let i=0;i<n;i++) if(kinds.sommet) keep('sommet',P[i][0],P[i][1],e);
    for(let i=0;i<m;i++){
      const a=P[i], b=P[(i+1)%n];
      if(kinds.milieu) keep('milieu',(a[0]+b[0])/2,(a[1]+b[1])/2,e);
      if(kinds.bord){ const r=distPtSeg(wx,wy,a[0],a[1],b[0],b[1]); if(r.d<=tol && (!best.bord||r.d<best.bord.d)) best.bord={kind:'bord',x:r.x,y:r.y,d:r.d,id:e.id}; }
      if(segs.length<80) segs.push([a,b,e.id]);
    }
  }
  if(kinds.intersection){
    for(let i=0;i<segs.length;i++) for(let j=i+1;j<segs.length;j++){
      if(segs[i][2]===segs[j][2] && Math.abs(i-j)<2) continue;
      const p=segIntersect(segs[i][0],segs[i][1],segs[j][0],segs[j][1]); if(p) keep('intersection',p[0],p[1],{id:segs[i][2]});
    }
  }
  for(const k of ['sommet','intersection','milieu','bord']) if(best[k]) return best[k];
  if(kinds.grille && opt.grid>0){ const g=opt.grid, x=Math.round(wx/g)*g, y=Math.round(wy/g)*g; if(Math.hypot(wx-x,wy-y)<=tol) return {kind:'grille',x,y,d:Math.hypot(wx-x,wy-y)}; }
  return null;
}

/* ===== Repère : conversion entre les coordonnées normalisées de l'image (0..1, héritées de l'application) et le monde en mètres =====
   repere = {mpp, ox, oy, yUp, W, H, connu}. W,H = taille de l'image en unités du monde. */
function repereOf(pl){
  const v=pl&&pl.vec&&pl.vec.repere||{}; const w=(pl&&pl.w)||1000, h=(pl&&pl.h)||700;
  let mpp=v.mpp>0?v.mpp:(pl&&pl.echelle&&pl.echelle.mpp>0)?pl.echelle.mpp:(pl&&pl.cm_par_px>0)?pl.cm_par_px/100:0;
  const connu=mpp>0 && !(pl&&pl.vec&&pl.vec.recale===false); if(!(mpp>0)) mpp=50/w;      /* échelle inconnue : l'image fait 50 m de large (affichage seulement) */
  return {mpp, ox:+v.ox||0, oy:+v.oy||0, yUp:!!v.yUp, W:w*mpp, H:h*mpp, connu};
}
function toWorld(r,nx,ny){ return [r.ox+nx*r.W, r.oy+(r.yUp?(1-ny):ny)*r.H]; }
function toNorm(r,wx,wy){ const ny=(wy-r.oy)/r.H; return [(wx-r.ox)/r.W, r.yUp?1-ny:ny]; }
const round4=v=>Math.round(v*10000)/10000, round3=v=>Math.round(v*1000)/1000;

/* ===== Adaptateur de données PlanData =====
   env = {getState, planOf(id), piecesOf(plan), cloisonsOf(plan), persist(), after(kind), uid(prefix)}
   Les données de l'application restent la seule source de vérité. lire() produit des entités (en mètres) ; appliquer(commande) écrit dans les données
   (pts normalisés pour le reste de l'application, et vec en mètres quand il existe), puis persist() et after(). Aucun état métier côté affichage. */
function makePlanData(env){
  const journal=[];
  function lire(planId){
    const pl=env.planOf(planId); if(!pl) return {entites:[],segments:[],repere:repereOf(null),plan:null};
    const R=repereOf(pl), ents=[];
    (env.piecesOf?env.piecesOf(pl):[]).forEach(z=>{
      const vec=z.poly&&z.poly.vec&&z.poly.vec.unit==='m'&&z.poly.vec.pts&&z.poly.vec.pts.length>=3?z.poly.vec.pts:null;
      const pts=vec?vec.map(p=>[p[0],p[1]]):z.poly.pts.map(p=>toWorld(R,p[0],p[1]));
      ents.push({id:'pc:'+z.id,ref:z.id,type:'piece',kind:'poly',pts,layer:'pieces',rank:1,label:z.nom||'',data:z,enM:!!vec});
    });
    (env.cloisonsOf?env.cloisonsOf(pl):[]).forEach(c=>{
      const vec=c.vec&&c.vec.unit==='m'&&c.vec.pts&&c.vec.pts.length>=2?c.vec.pts:null;
      ents.push({id:'cl:'+c.id,ref:c.id,type:'cloison',kind:'path',pts:vec?vec.map(p=>[p[0],p[1]]):c.pts.map(p=>toWorld(R,p[0],p[1])),layer:'cloisons',rank:2,label:c.nom||'',data:c,enM:!!vec});
    });
    (env.objetsOf?env.objetsOf(pl):[]).forEach(o=>{
      ents.push({id:'ob:'+o.ref,ref:o.ref,type:o.type||'objet',kind:'point',pts:[toWorld(R,o.x,o.y)],layer:o.layer||'objets',rank:3,radius:o.radius||0,label:o.label||'',color:o.color,data:o.data});
    });
    const vs=pl.vec&&pl.vec.segments||[];
    return {entites:ents,segments:vs,repere:R,plan:pl};
  }
  function ecrireEntite(e,pts,R){
    const z=e.data;
    if(e.type==='piece'){
      z.poly.pts=pts.map(p=>{const n=toNorm(R,p[0],p[1]); return [round4(n[0]),round4(n[1])];});
      if(z.poly.vec&&z.poly.vec.unit==='m') z.poly.vec.pts=pts.map(p=>[round3(p[0]),round3(p[1])]);
    } else if(e.type==='cloison'){
      z.pts=pts.map(p=>{const n=toNorm(R,p[0],p[1]); return [round4(n[0]),round4(n[1])];});
      if(z.vec&&z.vec.unit==='m') z.vec.pts=pts.map(p=>[round3(p[0]),round3(p[1])]);
    } else if(e.type==='objet'||e.type==='tache'){
      const n=toNorm(R,pts[0][0],pts[0][1]); env.setObjetPos?env.setObjetPos(e,round4(n[0]),round4(n[1])):(z.x=round4(n[0]),z.y=round4(n[1]));
    }
  }
  /* commandes :
     {t:'sommet', id, i, x, y}  {t:'inserer', id, i, x, y}  {t:'supprimerSommet', id, i}
     {t:'deplacer', ids, dx, dy}  {t:'rotation', ids, cx, cy, angle}  {t:'echelle', ids, ax, ay, sx, sy}  {t:'supprimer', ids} */
  function appliquer(cmd,entites,planId){
    const pl=env.planOf(planId); if(!pl) return false; const R=repereOf(pl); const by=new Map(entites.map(e=>[e.id,e]));
    const touche=[];
    const bornes=p=>p; /* aucune limite : le monde est libre */
    switch(cmd.t){
      case 'sommet':{ const e=by.get(cmd.id); if(!e||e.kind==='point') return false; const P=(cmd.all&&cmd.all.length===e.pts.length?cmd.all:e.pts).map(p=>p.slice()); P[cmd.i]=[cmd.x,cmd.y]; ecrireEntite(e,P,R); touche.push(e); break; }
      case 'inserer':{ const e=by.get(cmd.id); if(!e||e.kind==='point') return false; if(env.avantInserer) env.avantInserer(e,cmd.i); const P=e.pts.map(p=>p.slice()); P.splice(cmd.i+1,0,[cmd.x,cmd.y]); ecrireEntite(e,P,R); touche.push(e); break; }
      case 'supprimerSommet':{ const e=by.get(cmd.id); if(!e||e.kind==='point') return false; const mn=e.kind==='poly'?3:2; if(e.pts.length<=mn) return false; if(env.avantSupprimerSommet) env.avantSupprimerSommet(e,cmd.i); const P=e.pts.map(p=>p.slice()); P.splice(cmd.i,1); ecrireEntite(e,P,R); touche.push(e); break; }
      case 'deplacer': cmd.ids.forEach(id=>{ const e=by.get(id); if(!e) return; ecrireEntite(e,translatePts(e.pts,cmd.dx,cmd.dy),R); touche.push(e); }); break;
      case 'rotation': cmd.ids.forEach(id=>{ const e=by.get(id); if(!e||e.kind==='point') { if(e) { ecrireEntite(e,rotatePts(e.pts,cmd.cx,cmd.cy,cmd.angle),R); touche.push(e);} return; } ecrireEntite(e,rotatePts(e.pts,cmd.cx,cmd.cy,cmd.angle),R); touche.push(e); }); break;
      case 'echelle': cmd.ids.forEach(id=>{ const e=by.get(id); if(!e) return; ecrireEntite(e,scalePts(e.pts,cmd.ax,cmd.ay,cmd.sx,cmd.sy),R); touche.push(e); }); break;
      case 'supprimer': if(!env.supprimer) return false; cmd.ids.forEach(id=>{ const e=by.get(id); if(e){ env.supprimer(e); touche.push(e); } }); break;
      default: return false;
    }
    if(!touche.length) return false;
    journal.push({cmd,n:touche.length,at:Date.now()}); if(journal.length>200) journal.shift();
    if(env.persist) env.persist(); if(env.after) env.after(cmd.t,touche);
    return true;
  }
  return {lire,appliquer,journal};
}

return {bboxOf,bboxUnion,bboxInter,bboxGrow,ptInPoly,distPtSeg,distToPath,polyArea,centroid,segIntersect,
  cam,w2s,s2w,zoomAround,panBy,fit,viewBounds,
  translatePts,rotatePts,scalePts,snapAngle,resizeFromHandle,HANDLES,
  douglasPeucker,visvalingam,lodFor,labelVisible,hatchLines,perimPortion,thickQuad,
  Quadtree,entityBBox,buildIndex,hitTest,hitRect,snapPoint,
  repereOf,toWorld,toNorm,makePlanData};
});
