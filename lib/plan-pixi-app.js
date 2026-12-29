/* PlanPixiApp : branchement du moteur PlanPixi sur l'espace Plan de l'application (chargé à la demande).
   Les données de l'application (state.zonesChantier, state.cloisons, state.objets, state.plans[].vec) restent la seule source de vérité :
   ce fichier ne garde AUCUN état métier ; il lit via PlanData (lire) et écrit via PlanData (appliquer). */
(function(root){
'use strict';
const C = root.PlanPixiCore, P = root.PlanPixi; let view = null, viewPlan = null, creating = null, camMem = (function(){ try{ return JSON.parse(root.localStorage.getItem('planPixi.cam')||'{}')||{}; }catch(e){ return {}; } })(), bgKey = '';
let camT=0;
function camSave(){ if(camT) return; camT=setTimeout(()=>{ camT=0; try{ const k=Object.keys(camMem); if(k.length>30) delete camMem[k[0]]; root.localStorage.setItem('planPixi.cam',JSON.stringify(camMem)); }catch(e){} },400); }
const LS = 'planPixi.calques';
function lsGet(){ try{ return JSON.parse(localStorage.getItem(LS)||'{}')||{}; }catch(e){ return {}; } }
function lsSet(v){ try{ localStorage.setItem(LS, JSON.stringify(v)); }catch(e){} }
const curPlan = ()=>planById(planSel);
const famId = o=>{ const c=collById(o.collId); return (c&&c.familleTypeId)||'none'; };

const env = {
  planOf: id=>planById(id),
  piecesOf: pl=>piecesOfNiveau(pl.niveau),
  cloisonsOf: pl=>cloList().filter(c=>c.planId===pl.id && !(pzView.mur && c.segKey)),
  objetsOf: pl=>(state.objets||[]).filter(o=>o.planId===pl.id).filter(o=>{ if(!planFilterFt) return true; const c=collById(o.collId); return c && c.familleTypeId===planFilterFt; }).map(o=>{ const c=collById(o.collId); return {ref:o.id,type:'objet',x:o.x,y:o.y,data:o,layer:'fam:'+famId(o),color:c?c.color:'#CC5F00',label:'',radius:0}; }),
  persist: ()=>{},
  after: ()=>{ try{ pzAfterEdit(); }catch(e){ console.error(e); } },
  /* murs d'une pièce : ajouter ou retirer un sommet met à jour les ouvrages « mur » (comme avant) */
  avantInserer: (e,i)=>{ if(e.type==='piece' && window.pzWallEdit) pzWallEdit('add', e.data, i); },
  avantSupprimerSommet: (e,i)=>{ if(e.type==='piece' && window.pzWallEdit) pzWallEdit('delv', e.data, i); },
  supprimer: e=>{ state.objets = (state.objets||[]).filter(o=>o.id!==e.ref); try{ renderTravaux(); }catch(_){} }
};
const PD = C.makePlanData(env);

function cssVar(n,fb){ try{ const v=getComputedStyle(document.documentElement).getPropertyValue(n).trim(); return v||fb; }catch(e){ return fb; } }
function layersTree(info){
  const objFam = []; const seen = new Set(); (state.objets||[]).filter(o=>curPlan()&&o.planId===curPlan().id).forEach(o=>{ const f=famId(o); if(!seen.has(f)){ seen.add(f); const ft=(f!=='none')&&familleTypeById(f); objFam.push({id:'fam:'+f,label:ft?ft.nom:'Sans famille'}); } });
  const tr = [{id:'fond',label:'Fond du plan'}];
  if((info.segLayers||[]).length) tr.push({id:'trace',label:'Plan vectoriel',children:info.segLayers.map(n=>({id:'c:'+n,label:n}))});
  if(curPlan() && curPlan().vec && curPlan().vec.propositions) tr.push({id:'propositions',label:'Propositions à valider'});
  tr.push({id:'pieces',label:'Pièces'},{id:'cloisons',label:'Cloisons'},{id:'objets',label:'Ouvrages',children:objFam});
  const lots = ouvLots(); if(lots.length) tr.push({id:'ouvrages',label:'Ouvrages associés ('+lots.reduce((a,l)=>a+l.n,0)+')',children:lots.map(l=>({id:'ouv:'+l.id,label:l.nom+' ('+l.n+')'}))});
  return tr;
}
/* Ouvrages associés au plan (rattachés au plan, à ses pièces, ou positionnés dessus), un calque par lot */
function ouvLots(){ try{ return window.planOuvLots ? window.planOuvLots(curPlan()) : []; }catch(e){ return []; } }
function ouvEntites(pl, R){
  const out=[]; if(!pl || !window.planOuvragesDe) return out;
  if(window.pesHideOuv) return out;
  const col={}; ouvLots().forEach(l=>col[l.id]=l.couleur);
  window.planOuvragesDe(pl).forEach(t=>{
    const L = window.planOuvLot(t), c = col[L.id]||'#CC5F00', lab = (t.quoi||t.nom||'Ouvrage');
    const base = {id:'ov:'+t.id, ref:t.id, type:'ouvrage', layer:'ouv:'+L.id, rank:3, color:c, label:'', tip:lab+' — '+L.nom, data:t};
    let w=null; const v=t.vec;
    if(t.pos && t.pos.planId===pl.id && typeof t.pos.x==='number') w=C.toWorld(R,t.pos.x,t.pos.y);
    else if(v && v.planId===pl.id && v.centre) w=[v.centre[0],v.centre[1]];
    else if(v && v.planId===pl.id && v.a && v.b) w=[(v.a[0]+v.b[0])/2,(v.a[1]+v.b[1])/2];
    else { try{ const z=zoneById(t.zoneChantierId); if(z&&z.poly&&z.poly.planId===pl.id&&z.poly.pts&&z.poly.pts.length>=3){ const ce=polyCentroid(z.poly.pts); w=C.toWorld(R,ce[0],ce[1]); } }catch(e){} }
    if(!w) return;
    if(v && v.planId===pl.id && v.a && v.b && !(t.pos&&t.pos.planId===pl.id)) out.push(Object.assign(base,{kind:'path',pts:[[v.a[0],v.a[1]],[v.b[0],v.b[1]]]}));
    else out.push(Object.assign(base,{kind:'point',pts:[w],radius:0}));
  });
  return out;
}
function ctxPoly(){ return (typeof planPoly!=='undefined' && planPoly) || []; }

/* Tracé vectoriel du plan (plan.vec : traits, murs, portes, fenêtres) : liste unique mise en cache, une seule construction par version des données */
const vecMemo = new WeakMap();
function vecSegments(pl){
  const v = pl && pl.vec; if(!v) return [];
  const key = (v.segments||[]).length+'|'+(v.segPack||'').length+'|'+(v.murs||[]).length+'|'+(v.ouvertures||[]).length; const m = vecMemo.get(v); if(m && m.key===key) return m.list;
  const out = [];
  const base = v.segments || (v.segPack ? unpackSegs(v.segPack) : []);
  base.forEach(q=>{ if(Array.isArray(q) && q.length>=4 && typeof q[0]==='number') out.push([q[0],q[1],q[2],q[3],'Traits']); else if(q && q.pts) out.push({pts:q.pts,calque:q.calque||'Traits',fill:!!q.fill}); else out.push(q); });
  (v.murs||[]).forEach(w=>{ if(w&&w.a&&w.b) out.push({pts:C.thickQuad(w.a,w.b,Math.max(+w.epaisseur||0.1,0.06)),calque:'Murs',fill:true}); });
  (v.ouvertures||[]).forEach(o=>{ if(o&&o.a&&o.b) out.push({pts:[o.a,o.b],calque:o.type==='fenetre'?'Fenêtres':'Portes'}); });
  vecMemo.set(v,{key,list:out}); return out;
}
function unpackSegs(str){ const bin=atob(str.slice(str.indexOf(',')+1)), u8=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u8[i]=bin.charCodeAt(i); const buf=new Int32Array(u8.buffer,0,Math.floor(u8.length/16)*4), o=new Array(buf.length/4); for(let i=0;i<o.length;i++) o[i]=[buf[i*4]/1000,buf[i*4+1]/1000,buf[i*4+2]/1000,buf[i*4+3]/1000]; return o; }
const supT = (z,sup)=>(state.tasks||[]).find(t=>t.zoneChantierId===z.id && t.support===sup && !t.globale);
const MOT = {carrelage:['grid',0x7a6a55],dalles:['grid',0x555555],pierre:['grid',0x6f6a60],resine:['fill',0xb8c4cc],parquet:['h',0x9a6b32],bois:['h',0x9a6b32],moquette:['h',0x8a7a99],vinyle:['h',0x8a7a99],beton:['h',0x777777],brut:['h',0x777777],ouvert:['h',0x777777],peinture:['fill',0xc9c1a8],ba13:['fill',0xd8d8d0],tendu:['fill',0xd8d8d0],metal:['grid',0x666666]};
let LAST = {ents:[],pl:null,R:null,regions:[],splits:[]};
function lire(){
  const pl = curPlan(); const d = PD.lire(pl?pl.id:null); const R = d.repere; d.fond = {x:R.ox,y:R.oy,w:R.W,h:R.H};
  const ents = d.entites; LAST = {ents,pl,R,regions:[],splits:[]};
  const ce = !!pzView.ceil, anyView = !!(pzView.ceil||pzView.sol||pzView.mur);
  const sel = (typeof jrSel!=='undefined'&&jrSel) ? taskById(jrSel) : null;
  ents.filter(e=>e.type==='piece').forEach(e=>{
    const z = e.data, st = pieceStats(z); e.st = st; e.av = pieceAvSup(st);
    const av0 = z.validation && z.validation.statut==='a_valider'; e.aValider = av0;
    const espace = typeof document!=='undefined' && document.body && document.body.classList.contains('plan-esp-on');
    e.label = (z.nom||'') + (st.ts.length && !espace ? '\n'+st.pct+' %' : '') + (av0 ? '\nà valider' : '');
    e.tip = (z.nom||'') + (av0 ? ' — à valider (confiance '+Math.round(((z.validation&&z.validation.confiance)||0)*100)+' %)' : '') + (st.ts.length ? ' — '+st.pct+' %' : '') + (R.connu ? ' — '+(C.polyArea(e.pts)).toFixed(1).replace('.',',')+' m²' : '') + ' (cliquer de nouveau : renommer)';
    const so = (ce||pzView.sol) ? supT(z, ce?'plafond':'sol') : null; e.motif = so && so.motif && so.motif.key || null; e.motifKind = ce?'plafond':'sol';
    e.hl = !!(sel && sel.zoneChantierId===z.id && (sel.support==='sol'||sel.support==='plafond'));
    e.anyView = anyView;
  });
  if(pzView.mur){
    ents.filter(e=>e.type==='piece').forEach(pe=>{ const z=pe.data; pieceWallSegs(z).forEach((sg,k)=>{ const t = pzWallTask(z,sg,k); const a=C.toWorld(R,sg.a[0],sg.a[1]), b=C.toWorld(R,sg.b[0],sg.b[1]);
      ents.push({id:'mu:'+z.id+':'+k, ref:z.id, type:'mur', kind:'path', pts:[a,b], layer:'pieces', rank:4, label:'M'+(k+1), tip:'Mur '+(k+1)+' — '+(z.nom||'')+(t?' : '+(t.quoi||''):' (clic : passer en mode exé)'), click:()=>pzWallClick(z.id,k), wall:{t,k}}); }); });
  }
  ouvEntites(pl,R).forEach(e=>ents.push(e));
  const pr = pl && pl.vec && pl.vec.propositions;
  if(pr){
    const Wm = pl.vec.page ? pl.vec.page.largeur : R.W;
    pr.pieces.filter(x=>x.statut==='a_valider').forEach(x=>ents.push({id:'pp:'+x.id, ref:x.id, type:'prop-piece', kind:'poly', pts:x.pts.map(q=>[q[0],q[1]]), layer:'propositions', rank:1, label:x.nom+'\nà valider', tip:x.nom+' — proposée, à valider'+(x.surface?' — '+String(x.surface).replace('.',',')+' m²':''), click:e=>focusRow(e.id)}));
    pr.ouvrages.filter(x=>x.statut==='a_valider').forEach(x=>{
      const base = {id:'po:'+x.id, ref:x.id, type:'prop-ouv', sub:x.type, layer:'propositions', rank:3, tip:x.nom+' — proposé, à valider', click:e=>focusRow(e.id)};
      if(x.a&&x.b) ents.push(Object.assign(base,{kind:'path', pts:[[x.a[0],x.a[1]],[x.b[0],x.b[1]]]}));
      else if(x.centre){ const w=(x.dims&&x.dims[0]||0.4)/2, h=(x.dims&&x.dims[1]||0.4)/2, c=x.centre; ents.push(Object.assign(base,{kind:'poly', pts:[[c[0]-w,c[1]-h],[c[0]+w,c[1]-h],[c[0]+w,c[1]+h],[c[0]-w,c[1]+h]]})); }
    });
  }
  if(pl){
    (state.zonesChantier||[]).filter(z=>z.region && z.region.planId===pl.id && z.region.pts.length>=3).forEach(z=>LAST.regions.push(z.region.pts.map(p=>C.toWorld(R,p[0],p[1]))));
    (state.zoneSplits||[]).filter(x=>x.planId===pl.id).forEach(sp=>sp.lines.forEach(L=>{ try{ LAST.splits.push(zoneExtend(L).map(p=>C.toWorld(R,p[0],p[1]))); }catch(e){} }));
  }
  d.segments = vecSegments(pl);
  return d;
}
const cssN = P.cssNum;
function drawBelow(g, x){
  const k = x.k, pts = x.bounds, toS = p=>x.w2s(p[0],p[1]);
  const path = (P,close)=>{ const f=[]; P.forEach(p=>{ const q=toS(p); f.push(q[0],q[1]); }); g.poly(f,close); };
  try{ if(window.pesAutoPaint) window.pesAutoPaint(g,x,C); }catch(e){ console.error(e); }
  LAST.regions.forEach(P=>{ path(P,true); g.fill({color:0x9CBFAF,alpha:.07}); g.stroke({width:2,color:0x9CBFAF,alpha:.9}); });
  LAST.splits.forEach(P=>{ path(P,false); g.stroke({width:2,color:0x2F8F5B,alpha:.9}); });
  const lines = (segs,col,al,w)=>{ if(!segs.length) return; segs.forEach(sg=>{ const a=x.w2s(sg[0],sg[1]), b=x.w2s(sg[2],sg[3]); g.moveTo(a[0],a[1]).lineTo(b[0],b[1]); }); g.stroke({width:w||1,color:col,alpha:al}); };
  LAST.ents.forEach(e=>{
    if(e.type==='piece'){
      const bb = C.bboxOf(e.pts); if(!C.bboxInter(bb, x.bounds)) return; const sp = 7/k;
      if(e.motif && MOT[e.motif]){ const m = MOT[e.motif]; if(m[0]==='fill'){ path(e.pts,true); g.fill({color:m[1],alpha:.35}); } else { const big=12/k; if(m[0]==='grid'){ lines(C.hatchLines(e.pts,'h',big,1),m[1],.7,1); lines(C.hatchLines(e.pts,'v',big,1),m[1],.7,1); } else lines(C.hatchLines(e.pts,'h',sp*1.2,1),m[1],.7,1); } }
      if(e.hl){ path(e.pts,true); g.fill({color:0xF2A900,alpha:.22}); g.stroke({width:4,color:0xF2A900,alpha:1}); }
      const av = e.av||{};
      if(pzView.sol && av.sol!=null) lines(C.hatchLines(e.pts,'h',sp,av.sol/100),0x8B5E4B,.75,1);
      if(pzView.ceil && av.plafond!=null) lines(C.hatchLines(e.pts,'v',sp,av.plafond/100),0x5B4B8A,.75,1);
      if(pzView.mur && av.mur!=null){ path(e.pts,true); g.stroke({width:5,color:0x9AA5AB,alpha:.55}); if(av.mur>0){ path(C.perimPortion(e.pts,av.mur),false); g.stroke({width:5,color:0xB4432D,alpha:1,cap:'round',join:'round'}); } }
    } else if(e.type==='mur'){
      const t = e.wall.t; if(!t) return; const a=toS(e.pts[0]), b=toS(e.pts[1]);
      const sc = t.structure && window.pzStructCol && pzStructCol(t.structure.key); if(sc){ g.moveTo(a[0],a[1]).lineTo(b[0],b[1]).stroke({width:12,color:cssN(sc,0x888888),alpha:1}); }
      if(typeof jrSel!=='undefined' && jrSel===t.id){ g.moveTo(a[0],a[1]).lineTo(b[0],b[1]).stroke({width:12,color:0xF2A900,alpha:.6,cap:'round'}); }
    }
  });
}
function opts(){ return {
  PIXI: root.PIXI, ariaLabel:'Plan',
  data:{ lire, appliquer:(cmd,ents)=>{ const pl=curPlan(); return pl ? PD.appliquer(cmd,ents,pl.id) : false; } },
  layers: layersTree,
  layerColor: id=> id==='c:Portes' ? cssVar('--blueprint','#CC5F00') : id==='c:Fenêtres' ? '#2F7FD0' : null,
  drawBelow,
  getTool:()=> planMode==='pieces' ? 'select' : 'draw',
  canEdit:e=>e.type!=='mur' && e.type!=='prop-piece' && e.type!=='prop-ouv' && e.type!=='ouvrage', canDelete:e=>e.type==='objet',
  theme:()=>({ink:'#16232B', trace:'#16232B', accent:cssVar('--blueprint','#CC5F00')}),
  style:(e,st)=>{
    const avOn = !!(pzView.ceil||pzView.sol||pzView.mur);
    if(e.type==='piece'){ const z=e.data, col=cssN(pieceColor(e.st||pieceStats(z)),0xCC5F00); return {fill:col,fillAlpha:pzView.mur?0:(avOn?(st.sel?.38:.22):(st.sel?.26:(st.hover?.16:.07))),stroke:col,strokeAlpha:pzView.mur?0:1,width:st.sel?3:1.8}; }
    if(e.type==='cloison'){ const t=cloisonTask(e.data), et=t?t.etat:'afaire', col=cssN(CLO_COL[et]||CLO_COL.afaire,0xC0392B); return {stroke:col,strokeAlpha:1,width:st.sel?6:(st.hover?5:4)}; }
    if(e.type==='ouvrage'){ const c=cssN(e.color,0xCC5F00); return e.kind==='path' ? {stroke:c,strokeAlpha:1,width:st.sel?6:4} : {fill:c,fillAlpha:1,stroke:0xFFFFFF,strokeAlpha:1,width:st.sel?3:1.5,radius:st.sel?9:6}; }
    if(e.type==='prop-piece'){ return {fill:0xF2A900,fillAlpha:st.sel?.30:(st.hover?.2:.12),stroke:0xF2A900,strokeAlpha:1,width:st.sel?4:2}; }
    if(e.type==='prop-ouv'){ const COL={porte:0xCC5F00,fenetre:0x2F7FD0,mur:0x555555,cloison:0x8A8A8A,poteau:0x7B3FA0,voile:0x7B3FA0,noyau:0x7B3FA0}, c=COL[e.sub]||0xCC5F00, W={porte:5,fenetre:5,mur:4,cloison:3}[e.sub]||3; return {fill:c,fillAlpha:.55,stroke:c,strokeAlpha:1,width:(st.sel?3:0)+W}; }
    if(e.type==='mur'){ const t=e.wall.t, col=t?cssN((({afaire:'#C0392B',encours:'#E8B500',fait:'#4C7A5B'})[t.etat])||'#C0392B',0xC0392B):0x6F7B82; return {stroke:col,strokeAlpha:1,width:t?5:3.5}; }
    return {fill:cssN(e.color,0xCC5F00),fillAlpha:1,stroke:0xFFFFFF,strokeAlpha:1,width:1.5,radius:7};
  },
  preview:()=>{ const pl=curPlan(); if(!pl||!['piece','cloison','zline'].includes(planMode)) return null; const R=C.repereOf(pl); const pts=ctxPoly().map(p=>C.toWorld(R,p[0],p[1])); return pts.length?{pts}:null; },
  hint:()=>{ const pl=curPlan(); const nr = pl&&pl.vec&&pl.vec.recale===false ? 'Plan non recalé (échelle non lue). ' : '';
    return nr + (planMode==='auto' ? 'Pièce auto : touchez une zone fermée, son contour est proposé' : planMode==='contour' ? 'Contour : cliquez les points du tracé' : planMode==='cloison' ? 'Cloison : cliquez le 1er point, puis le 2e' : planMode==='piece' ? 'Pièce : cliquez les sommets, re-cliquez le 1er point pour fermer' : planMode==='pieces' ? '' : 'Cliquez pour placer'); },
  onDraw:(w)=>{ const pl=curPlan(); if(!pl) return; const R=C.repereOf(pl), n=C.toNorm(R,w.x,w.y); const nx=Math.max(0,Math.min(1,n[0])), ny=Math.max(0,Math.min(1,n[1]));
    if(window.pesAutoDraw && window.pesAutoDraw(nx,ny)) return;
    const k=view.getCamera().k, Wp=R.W*k, Hp=R.H*k, rect={left:0,top:0,width:Wp,height:Hp};
    planClick({currentTarget:{getBoundingClientRect:()=>rect},clientX:nx*Wp,clientY:ny*Hp,stopPropagation(){},preventDefault(){}}); },
  onSelect:(ids,info)=>{
    const one = ids.length===1 ? ids[0] : null;
    if(one && one.startsWith('pc:')){ const id=one.slice(3); if(info&&info.again){ return; } if(planPieceSel!==id){ planPieceSel=id; planCloSel=null; if(window.pesSoft) pesSoft(); else renderPlans(true); } return; }
    if(one && one.startsWith('cl:')){ const id=one.slice(3); if(planCloSel!==id){ planCloisonSelect(id); } return; }
    if(!ids.length && (planPieceSel||planCloSel)){ planPieceSel=null; planCloSel=null; renderPlans(true); }
  },
  onDblClick:e=>{ if(e.type==='cloison') planCloisonRename(e.ref); else if(e.type==='piece' && window.pesAjouterOuvrage) pesAjouterOuvrage(e.ref); },
  onLayers:m=>{ const all=lsGet(); all.vis=m; lsSet(all); },
  onCamera:(c,auto)=>{ const pl=curPlan(); if(pl) camMem[pl.id]={x:c.x,y:c.y,k:c.k,auto:!!auto}; camSave(); },
  /* sur téléphone la palette d'outils recouvre le bord gauche du plan : l'ajustement automatique laisse cette place */
  fitInset:()=>{ const n=typeof document!=='undefined'&&document.body&&document.body.classList.contains('plan-esp-on'); return {l:(n&&window.innerWidth<700)?80:0}; },
  labelBlocked:(e,sx,sy,w,h)=>{ if(e.type!=='piece'||!window._pesPts||!window._pesPts.length) return false; return window._pesPts.some(q=>{ const dx=Math.max(Math.abs(sx-q.x)-w/2,0), dy=Math.max(Math.abs(sy-q.y)-h/2,0); return dx*dx+dy*dy<q.r*q.r; }); },
  onRefuse:msg=>{ try{ if(typeof miniAlert==='function') miniAlert(msg); }catch(e){} }
}; }

function loadImg(src){ return new Promise(res=>{ if(!src){ res(null); return; } const im=new Image(); im.onload=()=>res(im); im.onerror=()=>res(null); im.src=src; }); }
async function syncBackground(pl, mode){
  const alpha = mode==='brut' ? 1 : mode==='pdf' ? 0.35 : 0, key = pl.id+'|'+mode+'|'+(pl.src||'').length;
  if(key===bgKey) return; bgKey = key;
  if(mode!=='pdf' && mode!=='brut'){ view.setBackground(null,0); return; }
  const im = await loadImg(planSrcView(pl)); if(bgKey!==key) return; view.setBackground(im, alpha);
}
function applySelection(){
  let want = []; if(planPieceSel) want=['pc:'+planPieceSel]; else if(planCloSel) want=['cl:'+planCloSel];
  const cur = view.getSelection(); if(want.length){ if(cur.length!==1||cur[0]!==want[0]) view.select(want); } else if(cur.length===1 && /^(pc|cl):/.test(cur[0])) view.select([]);
}
const vkMem = {};
function vecKey(pl){ return pl.vec ? (pl.vec.date||'')+'|'+(pl.vec.nSegments||0) : ''; }
async function afterRender(pl, mode, host){
  if(!view){
    if(!creating) creating = P.createView(host, opts()).then(v=>{ view=v; const st=lsGet(); if(st.vis) view.setLayerState(st.vis); return v; });
    try{ await creating; }catch(e){ creating=null; throw e; }
    viewPlan = pl.id; vkMem[pl.id]=vecKey(pl); const c=camMem[pl.id]; if(c&&!c.auto) view.setCamera(c); else view.fit();
  } else {
    view.attach(host);
    const changed = viewPlan!==pl.id; if(changed){ viewPlan=pl.id; bgKey=''; }
    const vk = vecKey(pl), vkChanged = vkMem[pl.id]!==undefined && vkMem[pl.id]!==vk; vkMem[pl.id]=vk; if(vkChanged) delete camMem[pl.id];
    view.refresh(); if(changed||vkChanged){ const c=camMem[pl.id]; if(c&&!c.auto) view.setCamera(c); else view.fit(); } else if(view.isAuto&&view.isAuto()) view.fit();
  }
  applySelection(); await syncBackground(pl, mode);
}
function focusRow(id){
  const pid = String(id).slice(3); document.querySelectorAll('.ppx-tr.sel').forEach(x=>x.classList.remove('sel'));
  const row = document.querySelector('.ppx-tr[data-prop="'+pid+'"]'); if(view) view.select([id]);
  if(row){ row.classList.add('sel'); let d=row.parentElement; while(d){ if(d.tagName==='DETAILS') d.open=true; d=d.parentElement; } try{ row.scrollIntoView({block:'nearest'}); }catch(e){} }
}
/* clic dans l'arbre : sélectionne l'élément sur le plan et le centre */
function focus(propId){
  if(!view) return; const e = view.entities().find(x=>x.id==='pp:'+propId || x.id==='po:'+propId); if(!e) return;
  document.querySelectorAll('.ppx-tr.sel').forEach(x=>x.classList.remove('sel')); const row=document.querySelector('.ppx-tr[data-prop="'+propId+'"]'); if(row) row.classList.add('sel');
  view.focus([e.id]);
}
function recentrer(){ if(view) view.fit(); }
function detach(){ if(view && view.el.parentNode){ view.el.remove(); } }
root.PlanPixiApp = {afterRender, recentrer, focus, detach, getView:()=>view, data:PD, env};
})(window);
