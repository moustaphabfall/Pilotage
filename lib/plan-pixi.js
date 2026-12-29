/* PlanPixi : moteur d'affichage et d'édition 2D (PixiJS v8, WebGL), indépendant du Plan.
   PixiJS n'a AUCUN état métier : tout vient de l'adaptateur de données (opts.data) et toute édition est une commande renvoyée à cet adaptateur.
   Interface : PlanPixi.createView(host, opts) -> Promise<view>   (voir la documentation dans le rapport / le commentaire de createView). */
(function(root){
'use strict';
const C = root.PlanPixiCore || (typeof require==='function' ? require('./plan-pixi-core.js') : null);

var cssDone = false;
function injectCss(){
  if(cssDone || typeof document==='undefined') return; cssDone = true;
  const s = document.createElement('style'); s.setAttribute('data-ppx','1');
  s.textContent = '.ppx-host{position:relative;width:100%;height:100%;min-height:200px;overflow:hidden;background:var(--ppx-bg,var(--paper,#F3F5F2));touch-action:none;outline:none;user-select:none;-webkit-user-select:none}'
  + '.ppx-host canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}'
  + '.ppx-ctl{position:absolute;display:flex;gap:6px;z-index:3}.ppx-br{right:max(10px,var(--sa-r,0px));top:calc(10px + 44px + 8px);flex-direction:column}.ppx-bl{left:max(10px,var(--sa-l,0px));bottom:10px;flex-wrap:wrap;max-width:calc(100% - 20px)}'
  + '.ppx-btn{min-width:44px;min-height:44px;padding:0 10px;display:inline-flex;align-items:center;justify-content:center;gap:6px;border:1px solid var(--line,#D6DAD3);border-radius:10px;background:var(--panel,#fff);color:var(--ink,#16232B);font:500 13px/1.1 system-ui,sans-serif;cursor:pointer;box-shadow:0 1px 3px rgba(0,0,0,.12)}'
  + '.ppx-btn svg{width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.ppx-btn[aria-pressed=true]{background:var(--blueprint,#CC5F00);color:#fff;border-color:var(--blueprint-dark,#A04A00)}'
  + '.ppx-lay{position:absolute;right:10px;top:10px;z-index:3;max-width:min(260px,calc(100% - 20px));background:var(--panel,#fff);color:var(--ink,#16232B);border:1px solid var(--line,#D6DAD3);border-radius:10px;box-shadow:0 1px 3px rgba(0,0,0,.12);font:13px/1.25 system-ui,sans-serif}'
  + '.ppx-lay>button{display:flex;align-items:center;gap:6px;width:100%;min-height:44px;padding:0 12px;border:0;background:none;color:inherit;font:600 13px system-ui,sans-serif;cursor:pointer;text-align:left}'
  + '.ppx-lay .ppx-arr{display:inline-block;transition:transform .15s}.ppx-lay[data-open="1"] .ppx-arr{transform:rotate(90deg)}'
  + '.ppx-lay-b{display:none;padding:2px 8px 8px 8px;max-height:min(50vh,360px);overflow:auto}.ppx-lay[data-open="1"] .ppx-lay-b{display:block}'
  + '.ppx-ly{display:flex;align-items:center;gap:4px;min-height:36px}.ppx-ly label{display:flex;align-items:center;gap:8px;flex:1;min-height:36px;cursor:pointer}.ppx-ly input{width:18px;height:18px}'
  + '.ppx-ly .ppx-fold{width:36px;height:36px;border:0;background:none;color:inherit;cursor:pointer;padding:0}.ppx-ly .ppx-fold[aria-expanded=true] span{display:inline-block;transform:rotate(90deg)}'
  + '.ppx-sub{padding-left:22px}.ppx-hint{position:absolute;left:50%;top:8px;transform:translateX(-50%);z-index:2;background:var(--panel,#fff);color:var(--ink-soft,#3E4E56);border:1px solid var(--line,#D6DAD3);border-radius:999px;padding:4px 12px;font:12px system-ui,sans-serif;pointer-events:none;max-width:70%;text-align:center}'
  + '.ppx-msg{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;color:var(--ink,#16232B);font:14px/1.4 system-ui,sans-serif}';
  document.head.appendChild(s);
}
const SVG = {
  plus:'<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>', minus:'<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>',
  fit:'<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>', snap:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/></svg>',
  rect:'<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="14" stroke-dasharray="3 3"/></svg>'
};
function cssNum(c, fb){
  if(typeof c==='number') return c; if(!c) return fb;
  let m=/^#([0-9a-f]{6})$/i.exec(c); if(m) return parseInt(m[1],16);
  m=/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(c); if(m) return parseInt(m[1]+m[1]+m[2]+m[2]+m[3]+m[3],16);
  m=/rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/i.exec(c); if(m) return (+m[1]<<16)|(+m[2]<<8)|(+m[3]); return fb;
}
function el(tag, cls, html){ const e=document.createElement(tag); if(cls) e.className=cls; if(html!=null) e.innerHTML=html; return e; }

/* ---- Documentation de l'interface ----
   createView(host, opts) : host = élément DOM (rempli à 100 %, ResizeObserver) ; opts :
     PIXI            objet PixiJS v8 (défaut : window.PIXI)
     data            {lire(), appliquer(cmd, entites)} ; lire() -> {entites:[{id,kind:'poly'|'path'|'point',pts:[[x,y]..],layer,rank,label,type,radius?,color?}], segments:[...], repere?, fond?:{src,x,y,w,h}}
                     appliquer(cmd, entites) -> boolean (écrit dans les données de l'application ; le moteur se redessine ensuite depuis lire())
     style(e, etat)  {fill,fillAlpha,stroke,strokeAlpha,width,radius} par entité (etat = {sel, hover}) ; optionnel
     theme()         {ink,soft,trace,bg} couleurs CSS ; optionnel
     layers()        arbre de calques [{id,label,children?:[...]}] ; optionnel (sinon déduit des entités)
     getTool()       'select' (sélection/édition) | 'draw' (un appui = onDraw) | 'none' ; défaut 'select'
     onDraw(w,snap,ev)    point monde (déjà accroché) ; onSelect(ids) ; onDblClick(entite) ; onLayers(visible) ; onCamera(cam) ; preview() -> {pts,closed}|null
     layerPanel      false = ne pas afficher le panneau de calques dans le canevas ; view.layersEl est alors l'élément à monter dans une palette de l'espace de travail
     layerColor(id)  couleur CSS d'un calque de tracé ; drawBelow(g, ctx) / drawAbove(g, ctx) : dessin libre (Graphics PixiJS en coordonnées écran) sous / sur les éléments ; onDelete(entités) : touche Suppr
     entité.click(e) : action au clic (au lieu de la sélection) ; entité.tip : info-bulle au survol ; segments {pts, calque, fill}
     canEdit(e) -> bool ; canDelete(e) -> bool ; labelOf(e) -> texte ; hint() -> texte d'aide
   view : refresh() · renderNow() · fit() · zoomBy(f) · setCamera(c)/getCamera() · select(ids)/getSelection() · setLayerVisible(id,b)/getLayerVisible() · setBackground(img|null,alpha)
          setSnap(b) · setMarquee(b) · setTool() · stats() · syncGPU() · destroy() · attach(newHost) · el (conteneur) · canvas */
async function createView(host, opts){
  injectCss(); opts = opts||{}; const PIXI = opts.PIXI || root.PIXI; if(!PIXI) throw new Error('PixiJS absent');
  const wrap = el('div','ppx-host'); wrap.tabIndex = 0; wrap.setAttribute('role','application'); wrap.setAttribute('aria-label', opts.ariaLabel||'Plan'); host.appendChild(wrap);
  const app = new PIXI.Application();
  const coarse = !!(root.matchMedia && root.matchMedia('(pointer:coarse)').matches);
  const dpr = Math.min(root.devicePixelRatio||1, opts.maxDpr || (coarse ? 1.5 : 2));
  try{ await app.init({width:Math.max(50,wrap.clientWidth||600), height:Math.max(50,wrap.clientHeight||400), backgroundAlpha:0, antialias:(root.__AA!==undefined?root.__AA:(opts.antialias!==undefined?opts.antialias:!coarse)), resolution:dpr, autoDensity:true, preference:'webgl', autoStart:false, powerPreference:'high-performance'}); }catch(err){ wrap.remove(); throw new Error('WebGL indisponible : '+(err&&err.message||err)); }
  if(!(app.renderer && app.renderer.gl)){ try{ app.destroy(true); }catch(_){} wrap.remove(); throw new Error('WebGL indisponible'); }
  if(app.ticker) app.ticker.stop();
  const canvas = app.canvas; wrap.appendChild(canvas);

  /* ---- scène : monde (fond + tracé), ouvrages et étiquettes en coordonnées écran, surcouche ---- */
  const worldC = new PIXI.Container(), bgC = new PIXI.Container(), traceC = new PIXI.Container();
  worldC.addChild(bgC, traceC);
  const belowG = new PIXI.Graphics(), itemsG = new PIXI.Graphics(), aboveG = new PIXI.Graphics(), labelsC = new PIXI.Container(), overG = new PIXI.Graphics();
  app.stage.addChild(worldC, belowG, itemsG, aboveG, labelsC, overG);

  const V = {auto:true, cam: C.cam(0,0,1), W: wrap.clientWidth||600, H: wrap.clientHeight||400, ents: [], idx: null, segs: null, rep: null, fond: null,
    sel: new Set(), hover: null, layerVis: {}, snapOn: true, marquee: false, tool: 'select', drag: null, snapInd: null, cur: null,
    frames: 0, dirty: false, raf: 0, destroyed: false, labels: new Map(), tiles: null, bgSprite: null, bgAlpha: 0.35, override: null, dragMarq: null, inertia: null, lastBounds: null};
  const theme = ()=>{ const t = (opts.theme&&opts.theme())||{}; return {ink: cssNum(t.ink, 0x16232B), soft: cssNum(t.soft, 0x3E4E56), trace: cssNum(t.trace, cssNum(t.ink,0x2B2F33)), accent: cssNum(t.accent, 0xCC5F00), bg: t.bg}; };

  /* ---- données ---- */
  function layerOf(e){ return e.layer||'defaut'; }
  function layerVisible(id){ if(id==null) return true; if(V.layerVis[id]===false) return false; const par = V.layerParent && V.layerParent[id]; return par ? layerVisible(par) : true; }
  function entVisible(e){ return layerVisible(layerOf(e)) && (!e.layers2 || e.layers2.every(layerVisible)); }
  function loadData(){
    const _t0=performance.now();
    const d = opts.data.lire(); V.ents = d.entites||[]; V.rep = d.repere||null; V.fond = d.fond||null;
    V.idx = C.buildIndex(V.ents); const sg=d.segments||[]; if(sg!==V.segSrc || sg.length!==V.segLen){ V.segSrc=sg; V.segLen=sg.length; buildTiles(sg); }
    const keep = new Set(); V.ents.forEach(e=>{ if(V.sel.has(e.id)) keep.add(e.id); }); V.sel = keep;
    V.override = null; buildLayers(); V.tLoad=performance.now()-_t0;
  }

  /* ---- tracé : segments en tuiles, détail selon le zoom, géométries Pixi en cache ---- */
  function normSeg(s){
    if(s && !Array.isArray(s) && s.pts) return {p:s.pts, c:s.calque||s.layer, f:!!s.fill};
    if(Array.isArray(s)){ if(s.length>=4 && typeof s[0]==='number') return {p:[[s[0],s[1]],[s[2],s[3]]], c:s[4]}; if(Array.isArray(s[0])) return {p:s}; return null; }
    if(s && s.a && s.b) return {p:[s.a,s.b], c:s.calque||s.layer}; return null;
  }
  function buildTiles(segments){
    V.tiles && V.tiles.list.forEach(t=>t.cache.forEach(g=>{ g.parent&&g.parent.removeChild(g); g.destroy(); })); traceC.removeChildren();
    const paths = []; let b = null;
    for(let i=0;i<segments.length;i++){ const s=normSeg(segments[i]); if(!s||!s.p||s.p.length<2) continue; const bb=C.bboxOf(s.p); b=C.bboxUnion(b,bb); paths.push({p:s.p,c:s.c?'c:'+s.c:'trace',bb,f:s.f}); }
    if(!paths.length){ V.tiles=null; V.segLayers=[]; return; }
    const G = Math.max(1, Math.min(48, Math.ceil(Math.sqrt(paths.length/1200)))), w=(b.x1-b.x0)||1, h=(b.y1-b.y0)||1, cells = new Map(), layers = new Set();
    for(const q of paths){ const cx=Math.min(G-1,Math.floor((q.bb.x0-b.x0)/w*G)), cy=Math.min(G-1,Math.floor((q.bb.y0-b.y0)/h*G)), key=cx+','+cy+','+q.c; let t=cells.get(key);
      if(!t){ t={layer:q.c,paths:[],bb:null,cache:new Map()}; cells.set(key,t); } t.paths.push(q); t.bb=C.bboxUnion(t.bb,q.bb); layers.add(q.c); }
    V.tiles={list:[...cells.values()], bounds:b, n:paths.length}; V.segLayers=[...layers];
  }
  function tileGfx(t, bucket, color){
    const key = bucket+':'+color; let g = t.cache.get(key); if(g) return g;
    const kL = Math.pow(2,bucket), minLen = 0.8/kL, eps = 0.7/kL; g = new PIXI.Graphics(); let any = false, anyF = false;
    for(const q of t.paths){
      const bb=q.bb; if(Math.max(bb.x1-bb.x0,bb.y1-bb.y0) < minLen) continue;
      if(q.f){ const fl=[]; q.p.forEach(p=>fl.push(p[0],p[1])); g.poly(fl,true); anyF = true; continue; }
      const P = q.p.length>2 ? C.douglasPeucker(q.p, eps) : q.p; g.moveTo(P[0][0],P[0][1]); for(let i=1;i<P.length;i++) g.lineTo(P[i][0],P[i][1]); any = true;
    }
    if(anyF) g.fill({color, alpha:0.9});
    if(any) g.stroke({color, width:1, pixelLine:true, alpha:0.9});
    g.visible = false; traceC.addChild(g); t.cache.set(key,g);
    if(t.cache.size>4){ for(const [k,old] of t.cache){ if(old!==g && !k.startsWith(bucket+':')){ old.parent&&old.parent.removeChild(old); old.destroy(); t.cache.delete(k); } } }
    return g;
  }

  /* ---- calques ---- */
  function buildLayers(){
    let tree = opts.layers ? opts.layers({segLayers:(V.segLayers||[]).filter(x=>x!=='trace').map(x=>x.slice(2))}) : null;
    if(!tree){ const ids = new Set(); V.ents.forEach(e=>ids.add(layerOf(e))); (V.segLayers||[]).forEach(i=>ids.add(i)); tree = [...ids].map(i=>({id:i,label:i})); }
    V.layerTree = tree; V.layerParent = {}; const walk=(a,p)=>a.forEach(n=>{ if(p) V.layerParent[n.id]=p; if(n.children) walk(n.children,n.id); }); walk(tree,null);
    renderLayerPanel();
  }
  const layPanel = el('div','ppx-lay'); layPanel.setAttribute('data-open','0');
  const layBtn = el('button',null,'<span class="ppx-arr">&#9656;</span><span>Calques</span>'); layBtn.type='button'; layBtn.setAttribute('aria-expanded','false'); const layBody = el('div','ppx-lay-b');
  layPanel.append(layBtn, layBody); if(opts.layerPanel!==false) wrap.appendChild(layPanel); else { layPanel.setAttribute('data-open','1'); layBtn.style.display='none'; layPanel.style.cssText='position:static;max-width:none;border:0;box-shadow:none'; }
  layBtn.onclick = ()=>{ const o = layPanel.getAttribute('data-open')==='1'; layPanel.setAttribute('data-open',o?'0':'1'); layBtn.setAttribute('aria-expanded',o?'false':'true'); };
  const folded = {};
  function renderLayerPanel(){
    layBody.innerHTML = '';
    const row=(n,depth)=>{
      const r = el('div','ppx-ly'+(depth?' ppx-sub':'')); r.dataset.layer = n.id;
      if(n.children&&n.children.length){ const f = el('button','ppx-fold','<span>&#9656;</span>'); f.type='button'; f.setAttribute('aria-expanded', folded[n.id]===false?'true':'false'); f.setAttribute('aria-label','Replier ou déplier '+n.label); f.onclick=()=>{ folded[n.id] = folded[n.id]===false; renderLayerPanel(); }; r.appendChild(f); }
      const lb = el('label'); const cb = el('input'); cb.type='checkbox'; cb.checked = V.layerVis[n.id]!==false; cb.setAttribute('aria-label','Afficher '+n.label);
      cb.onchange = ()=>{ api.setLayerVisible(n.id, cb.checked); }; lb.append(cb, document.createTextNode(n.label)); r.appendChild(lb); layBody.appendChild(r);
      if(n.children && folded[n.id]===false) n.children.forEach(c=>row(c,depth+1));
    };
    (V.layerTree||[]).forEach(n=>{ if(folded[n.id]===undefined && n.children) folded[n.id] = true; row(n,0); });
  }

  /* ---- contrôles flottants ---- */
  const ctlBR = el('div','ppx-ctl ppx-br'), ctlBL = el('div','ppx-ctl ppx-bl');
  const mk=(svg,label,fn,pressed)=>{ const b=el('button','ppx-btn',svg); b.type='button'; b.setAttribute('aria-label',label); b.title=label; if(pressed!==undefined) b.setAttribute('aria-pressed',String(pressed)); b.onclick=fn; return b; };
  const bPlus = mk(SVG.plus,'Zoom avant',()=>api.zoomBy(1.4)), bMinus = mk(SVG.minus,'Zoom arrière',()=>api.zoomBy(1/1.4));
  const bFit = mk(SVG.fit,'Recentrer',()=>api.fit()), bSnap = mk(SVG.snap,'Accroche aux points',()=>api.setSnap(!V.snapOn),true), bRect = mk(SVG.rect,'Sélection par rectangle',()=>api.setMarquee(!V.marquee),false);
  bPlus.dataset.act='zoom-in'; bMinus.dataset.act='zoom-out'; bFit.dataset.act='fit'; bSnap.dataset.act='snap'; bRect.dataset.act='marquee';
  ctlBR.append(bPlus,bMinus); ctlBL.append(bFit); wrap.append(ctlBR,ctlBL); /* accroche : bouton dans la barre d'outils de l'application (api.setSnap) ; sélection par rectangle : retirée de l'interface */
  const hint = el('div','ppx-hint'); hint.style.display='none'; wrap.appendChild(hint);

  /* ---- rendu ---- */
  function req(){ if(V.dirty||V.destroyed) return; V.dirty = true; V.raf = (root.requestAnimationFrame||setTimeout)(()=>{ V.dirty=false; renderNow(); }); }
  function entPts(e){ return (V.override && V.override[e.id]) || e.pts; }
  function styleOf(e){
    const sel = V.sel.has(e.id), hov = V.hover===e.id, T = theme();
    const d = opts.style ? opts.style(e,{sel,hover:hov}) : null; if(d) return d;
    return e.kind==='poly' ? {fill:T.accent, fillAlpha:sel?0.28:0.14, stroke:T.accent, strokeAlpha:1, width:sel?3:1.6}
      : e.kind==='path' ? {stroke:T.ink, strokeAlpha:1, width:sel?5:3} : {fill:T.accent, fillAlpha:1, stroke:T.ink, strokeAlpha:1, width:1, radius:6};
  }
  function renderNow(){
    if(V.destroyed) return; const c = V.cam, T = theme();
    worldC.scale.set(c.k); worldC.position.set(-c.x*c.k, -c.y*c.k);
    const vb = C.viewBounds(c, V.W, V.H); V.lastBounds = vb;
    /* fond */
    if(V.bgSprite){ const f=V.fond; V.bgSprite.visible = layerVisible('fond') && V.bgAlpha>0 && !!f; V.bgSprite.alpha = V.bgAlpha; }
    /* tracé */
    if(V.tiles){
      const bucket = Math.floor(Math.log2(Math.max(c.k,1e-9))), vis = layerVisible('trace'); let nv = 0;
      traceC.visible = vis;
      if(vis) V.tiles.list.forEach(t=>{
        const show = layerVisible(t.layer==='trace'?'trace':t.layer) && C.bboxInter(t.bb, vb);
        if(show){ const g = tileGfx(t, bucket, opts.layerColor ? cssNum(opts.layerColor(t.layer), T.trace) : T.trace); t.cache.forEach(o=>{ o.visible = (o===g); }); nv++; } else t.cache.forEach(o=>{ o.visible=false; });
      });
      V.visTiles = nv;
    }
    /* ouvrages (écran) */
    belowG.clear(); aboveG.clear(); itemsG.clear(); let drawn = 0; const labelIds = new Set();
    const dctx = {cam:c, k:c.k, W:V.W, H:V.H, bounds:vb, w2s:(x,y)=>C.w2s(c,x,y), cssNum, theme:T, sel:V.sel};
    if(opts.drawBelow) try{ opts.drawBelow(belowG, dctx); }catch(e){ console.error(e); }
    const cand = V.idx ? V.idx.q.search(vb) : []; const list = cand.map(id=>V.idx.byId.get(id)).filter(e=>e&&entVisible(e)).sort((a,b)=>(a.rank||0)-(b.rank||0));
    const ovr = V.override, pushLabel = [];
    for(const e of list){
      const P = entPts(e), S = P.map(p=>C.w2s(c,p[0],p[1])), st = styleOf(e); drawn++;
      if(e.kind==='point'){ const r=st.radius||6; itemsG.circle(S[0][0],S[0][1],r).fill({color:cssNum(e.color,st.fill),alpha:st.fillAlpha==null?1:st.fillAlpha}).stroke({width:st.width||1,color:st.stroke,alpha:st.strokeAlpha==null?1:st.strokeAlpha}); }
      else {
        const flat=[]; for(const s of S) flat.push(s[0],s[1]);
        if(e.kind==='poly'){ itemsG.poly(flat,true); if(st.fill!=null) itemsG.fill({color:st.fill,alpha:st.fillAlpha}); itemsG.stroke({width:st.width||1.5,color:st.stroke,alpha:st.strokeAlpha==null?1:st.strokeAlpha,join:'round'}); }
        else { itemsG.poly(flat,false).stroke({width:st.width||2,color:st.stroke,alpha:st.strokeAlpha==null?1:st.strokeAlpha,cap:'round',join:'round'}); }
      }
      if(e.label){ const bb=C.entityBBox({kind:e.kind,pts:P}); if(e.kind==='point' ? c.k>=2 : C.labelVisible(bb,c.k,48)) pushLabel.push([e,bb]); }
    }
    V.drawn = drawn;
    if(opts.drawAbove) try{ opts.drawAbove(aboveG, dctx); }catch(e){ console.error(e); }
    /* étiquettes (réutilisées, plafonnées) */
    let nl = 0; for(const [e,bb] of pushLabel){ if(nl>=250) break; nl++; labelIds.add(e.id);
      let t = V.labels.get(e.id); if(!t){ t = new PIXI.Text({text:e.label, style:{fontFamily:'system-ui,sans-serif',fontSize:12,fill:T.ink,align:'center'}}); t.anchor.set(0.5); V.labels.set(e.id,t); labelsC.addChild(t); }
      if(t.text!==e.label) t.text = e.label; t.style.fill = T.ink;
      /* l'étiquette d'une zone reste proportionnée à la zone : réduite pour tenir dans sa largeur (jamais agrandie), masquée si elle devient illisible */
      if(e.kind==='poly'){ t.scale.set(1); const bw=(bb.x1-bb.x0)*c.k, tw=Math.max(1,t.width), sc=Math.max(0.6,Math.min(1,bw*0.92/tw)); t.scale.set(sc); t.__tropPetit = bw*0.92 < tw*0.6; } else { t.__tropPetit=false; }
      const ctr = e.kind==='poly' ? C.centroid(entPts(e)) : [(bb.x0+bb.x1)/2,(bb.y0+bb.y1)/2], s = C.w2s(c,ctr[0],ctr[1]); t.position.set(s[0], s[1]+(e.kind==='point'?-12:0)); t.visible = !t.__tropPetit && !(opts.labelBlocked && opts.labelBlocked(e,s[0],s[1],t.width,t.height)); }
    V.labels.forEach((t,id)=>{ if(!labelIds.has(id)){ t.visible=false; if(!V.idx||!V.idx.byId.has(id)){ labelsC.removeChild(t); t.destroy(); V.labels.delete(id); } } });
    drawOverlay(T);
    app.renderer.render(app.stage); V.frames++;
    if(hint){ const h = V.tip || (opts.hint ? opts.hint() : ''); hint.textContent = h||''; hint.style.display = h ? '' : 'none'; }
  }
  /* ---- poignées et surcouche ---- */
  function selEnts(){ return V.ents.filter(e=>V.sel.has(e.id) && entVisible(e)); }
  function selBBox(){ let b=null; selEnts().forEach(e=>{ b=C.bboxUnion(b,C.entityBBox({kind:e.kind,pts:entPts(e)})); }); return b; }
  function editable(e){ return opts.canEdit ? opts.canEdit(e) : true; }
  function handles(){
    const out = []; if(V.tool!=='select') return out; const sel = selEnts().filter(editable); if(!sel.length) return out; const c=V.cam;
    if(sel.length===1 && sel[0].kind!=='point'){
      const e=sel[0], P=entPts(e), n=P.length, m=e.kind==='poly'?n:n-1;
      P.forEach((p,i)=>{ const s=C.w2s(c,p[0],p[1]); out.push({t:'v',i,id:e.id,x:s[0],y:s[1],r:7}); });
      for(let i=0;i<m;i++){ const a=P[i], b=P[(i+1)%n], s=C.w2s(c,(a[0]+b[0])/2,(a[1]+b[1])/2); out.push({t:'m',i,id:e.id,x:s[0],y:s[1],r:6}); }
    }
    const b = selBBox(); if(b){
      const tl=C.w2s(c,b.x0,b.y0), br=C.w2s(c,b.x1,b.y1), w=br[0]-tl[0], h=br[1]-tl[1];
      if(sel.length>1 || sel[0].kind!=='point' || true){
        if(!(sel.length===1 && sel[0].kind==='point')){
          for(const k in C.HANDLES){ const f=C.HANDLES[k]; out.push({t:'r',h:k,x:tl[0]+f[0]*w,y:tl[1]+f[1]*h,r:5}); }
          out.push({t:'rot',x:tl[0]+w/2,y:tl[1]-30,r:8,cx:(b.x0+b.x1)/2,cy:(b.y0+b.y1)/2,top:[tl[0]+w/2,tl[1]]});
        }
      }
    }
    return out;
  }
  function drawOverlay(T){
    overG.clear(); const c=V.cam, acc = T.accent;
    selEnts().forEach(e=>{ const P=entPts(e).map(p=>C.w2s(c,p[0],p[1])); if(e.kind==='point'){ overG.circle(P[0][0],P[0][1],11).stroke({width:2,color:0xFFFFFF}).circle(P[0][0],P[0][1],12.5).stroke({width:1.5,color:acc}); } else { const f=[]; P.forEach(p=>f.push(p[0],p[1])); overG.poly(f,e.kind==='poly').stroke({width:1.5,color:0xFFFFFF,alpha:.9}); } });
    const b = selBBox(); if(b && V.tool==='select' && selEnts().length>1){ const tl=C.w2s(c,b.x0,b.y0), br=C.w2s(c,b.x1,b.y1); overG.rect(tl[0],tl[1],br[0]-tl[0],br[1]-tl[1]).stroke({width:1,color:acc,alpha:.9}); }
    handles().forEach(h=>{
      if(h.t==='v') overG.rect(h.x-h.r/1.4,h.y-h.r/1.4,h.r*1.4,h.r*1.4).fill(0xFFFFFF).stroke({width:2,color:acc});
      else if(h.t==='m'){ overG.poly([h.x,h.y-h.r,h.x+h.r,h.y,h.x,h.y+h.r,h.x-h.r,h.y],true).fill({color:acc,alpha:.35}).stroke({width:1.5,color:acc}); }
      else if(h.t==='r') overG.rect(h.x-h.r,h.y-h.r,h.r*2,h.r*2).fill(0xFFFFFF).stroke({width:1.5,color:acc});
      else if(h.t==='rot'){ overG.moveTo(h.top[0],h.top[1]).lineTo(h.x,h.y+h.r).stroke({width:1,color:acc}); overG.circle(h.x,h.y,h.r).fill(0xFFFFFF).stroke({width:1.5,color:acc}); }
    });
    if(V.dragMarq){ const m=V.dragMarq, x=Math.min(m.x0,m.x1), y=Math.min(m.y0,m.y1); overG.rect(x,y,Math.abs(m.x1-m.x0),Math.abs(m.y1-m.y0)).fill({color:acc,alpha:.12}).stroke({width:1,color:acc}); }
    const pv = opts.preview && opts.preview();
    if(pv && pv.pts && pv.pts.length){ const S=pv.pts.map(p=>C.w2s(c,p[0],p[1])); const f=[]; S.forEach(p=>f.push(p[0],p[1])); if(V.cur && opts.getTool && opts.getTool()==='draw'){ const q=V.snapInd?C.w2s(c,V.snapInd.x,V.snapInd.y):V.cur; f.push(q[0],q[1]); }
      overG.poly(f,false).stroke({width:2,color:acc,alpha:.95}); S.forEach((p,i)=>{ overG.circle(p[0],p[1],i===0?6:4).fill(i===0?0xFFFFFF:acc).stroke({width:1.5,color:acc}); }); }
    const s = V.snapInd; if(s){ const p=C.w2s(c,s.x,s.y); const col=0x16A34A; 
      if(s.kind==='sommet') overG.rect(p[0]-7,p[1]-7,14,14).stroke({width:2,color:col});
      else if(s.kind==='milieu') overG.poly([p[0],p[1]-8,p[0]+8,p[1]+7,p[0]-8,p[1]+7],true).stroke({width:2,color:col});
      else if(s.kind==='intersection'){ overG.moveTo(p[0]-7,p[1]-7).lineTo(p[0]+7,p[1]+7).moveTo(p[0]+7,p[1]-7).lineTo(p[0]-7,p[1]+7).stroke({width:2,color:col}); }
      else if(s.kind==='bord'){ overG.moveTo(p[0]-8,p[1]).lineTo(p[0]+8,p[1]).stroke({width:2,color:col}); overG.circle(p[0],p[1],3).fill(col); }
      else overG.circle(p[0],p[1],5).stroke({width:2,color:col}); }
  }

  /* ---- fond (image) ---- */
  function setBackground(img, alpha){
    if(V.bgSprite){ bgC.removeChild(V.bgSprite); V.bgSprite.destroy(); V.bgSprite = null; }
    if(alpha!=null) V.bgAlpha = alpha; if(!img || !V.fond){ req(); return; }
    try{ const tex = PIXI.Texture.from(img); const sp = new PIXI.Sprite(tex); sp.x=V.fond.x; sp.y=V.fond.y; sp.width=V.fond.w; sp.height=V.fond.h; bgC.addChild(sp); V.bgSprite = sp; }catch(e){ console.warn('fond', e); }
    req();
  }

  /* ---- interactions ---- */
  const ptrs = new Map(); let pinch = null;
  const rectOf = ()=>canvas.getBoundingClientRect();
  const toLocal = e=>{ const r=rectOf(); return [e.clientX-r.left, e.clientY-r.top]; };
  const tolPx = e=> (e && e.pointerType==='touch') ? 16 : 8;
  function snapAt(wx,wy,e,skipIds){
    if(!V.snapOn || (e&&e.altKey)) return null; const tol = (e&&e.pointerType==='touch'?16:10)/V.cam.k;
    return C.snapPoint(V.idx,wx,wy,tol,{visible:entVisible,skip:x=>skipIds&&skipIds.has(x.id),grid:opts.grid?opts.grid(V.cam):0,kinds:{sommet:1,milieu:1,intersection:1,bord:1,grille:!!opts.grid}});
  }
  function pickHandle(sx,sy,e){ const r=(e.pointerType==='touch'?10:0), PR={v:0,m:1,rot:2,r:3}; let best=null; for(const h of handles()){ const d=Math.hypot(sx-h.x,sy-h.y); if(d>h.r+4+r) continue; const pr=PR[h.t]; if(!best||pr<best.pr||(pr===best.pr&&d<best.d)) best={h,d,pr}; } return best&&best.h; }
  function setSel(ids,notify){ V.sel = new Set(ids); if(notify!==false && opts.onSelect) opts.onSelect([...V.sel]); req(); }
  function setSelLater(ids){ V.sel = new Set(ids); V.pendSel = true; req(); }
  function curTool(){ return opts.getTool ? opts.getTool() : 'select'; }

  canvas.addEventListener('pointerdown', e=>{
    /* toute action de l'utilisateur sur le plan (tracé, sélection, déplacement) fige la vue : plus d'ajustement automatique */
    if(V.auto){ V.auto=false; if(opts.onCamera) opts.onCamera(V.cam,false); }
    if(e.pointerType==='mouse' && e.button===2) return; wrap.focus({preventScroll:true});
    if(V.follow){ endFollow(true); return; }
    try{ canvas.setPointerCapture(e.pointerId); }catch(_){}
    const [sx,sy] = toLocal(e); ptrs.set(e.pointerId,{x:sx,y:sy,t:e.pointerType}); V.inertia = null;
    if(ptrs.size===2){ cancelDrag(); const a=[...ptrs.values()]; pinch={d:Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y)||1, cam:{...V.cam}, cx:(a[0].x+a[1].x)/2, cy:(a[0].y+a[1].y)/2}; return; }
    if(ptrs.size>2) return;
    V.tool = curTool(); const w = C.s2w(V.cam,sx,sy), d = {id:e.pointerId,sx,sy,w0:w,moved:false,mode:'pan',cam0:{...V.cam},ev:{pointerType:e.pointerType,shiftKey:e.shiftKey,ctrlKey:e.ctrlKey||e.metaKey,altKey:e.altKey,button:e.button},t0:performance.now(),samples:[[performance.now(),sx,sy]]};
    const pan = e.button===1 || (e.pointerType==='mouse' && e.button!==0) || V.spaceDown;
    if(!pan && V.tool==='select'){
      const h = pickHandle(sx,sy,e);
      if(h && h.t==='m' && (e.ctrlKey||e.metaKey) && opts.data.appliquer({t:'supprimerSommet',id:h.id,i:h.i},V.ents)){ api.refresh(); return; }
      if(h){ d.mode = h.t==='v'?'vertex':h.t==='m'?'mid':h.t==='rot'?'rot':'resize'; d.h=h; d.bb=selBBox(); d.orig=selEnts().map(x=>({e:x,pts:x.pts.map(p=>p.slice())})); if(d.mode==='rot'){ d.a0=Math.atan2(w[1]-h.cy,w[0]-h.cx); } V.drag=d; req(); return; }
      const hits = C.hitTest(V.idx,w[0],w[1],tolPx(e)/V.cam.k,{visible:entVisible});
      if(hits.length){
        const id = hits[0].id;
        const he0=hits[0].e; if(he0.click){ d.mode='none'; d.clickEnt=he0; V.drag=d; return; }
        if(e.shiftKey||e.ctrlKey||e.metaKey){ const s=new Set(V.sel); if(s.has(id)) s.delete(id); else s.add(id); setSelLater(s); d.mode='none'; }
        else { if(!V.sel.has(id)) setSelLater([id]); else d.reselect=id; d.mode = editable(V.idx.byId.get(id)) ? 'move' : 'pan'; d.orig=selEnts().filter(editable).map(x=>({e:x,pts:x.pts.map(p=>p.slice())})); }
        V.drag=d; return;
      }
      if(V.marquee || e.shiftKey){ d.mode='marquee'; V.dragMarq={x0:sx,y0:sy,x1:sx,y1:sy}; V.drag=d; return; }
      d.mode='pan'; d.emptyClick=true; V.drag=d; return;
    }
    if(!pan && V.tool==='draw'){ d.mode='pan'; d.drawClick=true; V.drag=d; return; }
    d.mode='pan'; V.drag=d;
  });
  function cancelDrag(){ if(V.drag){ V.override=null; V.dragMarq=null; V.snapInd=null; V.drag=null; req(); } }
  function overrideFor(list,fn){ V.override={}; list.forEach(o=>{ V.override[o.e.id]=fn(o); }); }
  canvas.addEventListener('pointermove', e=>{
    const [sx,sy]=toLocal(e); V.cur=[sx,sy];
    if(ptrs.has(e.pointerId)) ptrs.set(e.pointerId,{x:sx,y:sy,t:e.pointerType});
    if(pinch && ptrs.size>=2){
      const a=[...ptrs.values()], d=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y)||1, cx=(a[0].x+a[1].x)/2, cy=(a[0].y+a[1].y)/2;
      const k = Math.max(minK(),Math.min(maxK(),pinch.cam.k*d/pinch.d)), w0=C.s2w(pinch.cam,pinch.cx,pinch.cy);
      V.cam = {k, x:w0[0]-cx/k, y:w0[1]-cy/k}; camChanged(); return;
    }
    if(V.follow){ const f=V.follow, w=C.s2w(V.cam,sx,sy); let dx=w[0]-f.w0[0], dy=w[1]-f.w0[1]; const own=new Set(f.orig.map(o=>o.e.id)); V.snapInd=null;
      if(V.snapOn && !e.altKey){ let best=null; f.orig.forEach(o=>o.pts.slice(0,40).forEach(p=>{ const s2=snapAt(p[0]+dx,p[1]+dy,e,own); if(s2){ const dd=Math.hypot(s2.x-(p[0]+dx),s2.y-(p[1]+dy)); if(!best||dd<best.dd) best={s:s2,dd,p}; } })); if(best){ dx=best.s.x-best.p[0]; dy=best.s.y-best.p[1]; V.snapInd=best.s; } }
      f.delta=[dx,dy]; overrideFor(f.orig,o=>C.translatePts(o.pts,dx,dy)); req(); return; }
    const d=V.drag;
    if(!d || d.id!==e.pointerId){
      if(!ptrs.size || true){ /* survol : accroche (outil dessin) et surbrillance */
        const w=C.s2w(V.cam,sx,sy), tool=curTool();
        if(tool==='draw'){ V.snapInd = snapAt(w[0],w[1],e); req(); }
        else if(tool==='select' && e.pointerType==='mouse'){ const h=C.hitTest(V.idx,w[0],w[1],tolPx(e)/V.cam.k,{visible:entVisible}); const id=h.length?h[0].id:null; if(id!==V.hover){ V.hover=id; canvas.style.cursor=id?'pointer':''; const he=id&&V.idx.byId.get(id); V.tip=(he&&he.tip)||''; req(); } }
      }
      return;
    }
    const dx=sx-d.sx, dy=sy-d.sy, thr = e.pointerType==='touch'?8:4; if(!d.moved && Math.hypot(dx,dy)<thr) return; d.moved=true;
    const w=C.s2w(V.cam,sx,sy);
    if(d.mode==='pan'){ V.cam = C.panBy(d.cam0,dx,dy); d.samples.push([performance.now(),sx,sy]); if(d.samples.length>6) d.samples.shift(); camChanged(); canvas.style.cursor='grabbing'; }
    else if(d.mode==='marquee'){ V.dragMarq.x1=sx; V.dragMarq.y1=sy; req(); }
    else if(d.mode==='move'){
      let ddx=w[0]-d.w0[0], ddy=w[1]-d.w0[1]; const own=new Set(d.orig.map(o=>o.e.id)); V.snapInd=null;
      if(V.snapOn && !e.altKey){ let best=null; d.orig.forEach(o=>o.pts.slice(0,40).forEach(p=>{ const s=snapAt(p[0]+ddx,p[1]+ddy,e,own); if(s){ const dd=Math.hypot(s.x-(p[0]+ddx),s.y-(p[1]+ddy)); if(!best||dd<best.dd) best={s,dd,p}; } })); if(best){ ddx=best.s.x-best.p[0]; ddy=best.s.y-best.p[1]; V.snapInd=best.s; } }
      d.delta=[ddx,ddy]; overrideFor(d.orig,o=>C.translatePts(o.pts,ddx,ddy)); req(); canvas.style.cursor='move';
    }
    else if(d.mode==='vertex'||d.mode==='mid'){
      const h=d.h, e0=V.idx.byId.get(h.id); if(!e0) return; const own=new Set([h.id]); let q=w; const s=snapAt(w[0],w[1],e,own); V.snapInd=s; if(s) q=[s.x,s.y];
      if(d.mode==='mid' && !d.inserted){ d.inserted=true; d.base=e0.pts.map(p=>p.slice()); d.base.splice(h.i+1,0,[q[0],q[1]]); d.vi=h.i+1; } else if(d.mode==='vertex'){ d.base=d.base||e0.pts.map(p=>p.slice()); d.vi=h.i; }
      const P=d.base.map(p=>p.slice()); P[d.vi]=[q[0],q[1]];
      /* rectangle (4 sommets à angles droits) : l'angle déplacé entraîne ses deux voisins, sauf avec Maj */
      if(d.mode==='vertex' && !e.shiftKey && e0.kind==='poly' && P.length===4 && isRect(d.base)){ const i=d.vi, O=d.base[(i+2)%4], A=d.base[(i+1)%4], B=d.base[(i+3)%4]; const ux=A[0]-O[0],uy=A[1]-O[1],vx=B[0]-O[0],vy=B[1]-O[1], lu=Math.hypot(ux,uy), lv=Math.hypot(vx,vy); const px=q[0]-O[0],py=q[1]-O[1]; const a=(px*ux+py*uy)/lu, b=(px*vx+py*vy)/lv;
        P[(i+1)%4]=[O[0]+ux/lu*a,O[1]+uy/lu*a]; P[(i+3)%4]=[O[0]+vx/lv*b,O[1]+vy/lv*b]; P[i]=[O[0]+ux/lu*a+vx/lv*b,O[1]+uy/lu*a+vy/lv*b]; }
      V.override={}; V.override[h.id]=P; d.result=P; req();
    }
    else if(d.mode==='resize'){
      const s=snapAt(w[0],w[1],e,new Set(d.orig.map(o=>o.e.id))); V.snapInd=s; const q=s?[s.x,s.y]:w; const r=C.resizeFromHandle(d.bb,d.h.h,q[0],q[1],e.shiftKey||d.orig.some(o=>o.e.kind==='point')); d.r=r;
      overrideFor(d.orig,o=>C.scalePts(o.pts,r.ax,r.ay,r.sx,r.sy)); req();
    }
    else if(d.mode==='rot'){
      let ang=Math.atan2(w[1]-d.h.cy,w[0]-d.h.cx)-d.a0; if(e.shiftKey) ang=C.snapAngle(ang,Math.PI/12); d.ang=ang; d.deg=Math.round(ang*180/Math.PI);
      overrideFor(d.orig,o=>C.rotatePts(o.pts,d.h.cx,d.h.cy,ang)); req();
    }
  });
  function isRect(P){ for(let k=0;k<4;k++){ const a=P[k],b=P[(k+1)%4],c=P[(k+2)%4]; const ux=b[0]-a[0],uy=b[1]-a[1],vx=c[0]-b[0],vy=c[1]-b[1]; const l1=Math.hypot(ux,uy),l2=Math.hypot(vx,vy); if(l1<1e-9||l2<1e-9||Math.abs(ux*vx+uy*vy)/(l1*l2)>0.03) return false; } return true; }
  function minK(){ return opts.minK || 0.02; } function maxK(){ return opts.maxK || 4000; }
  function end(e){
    const had = ptrs.delete(e.pointerId); try{ canvas.releasePointerCapture(e.pointerId); }catch(_){}
    if(pinch){ if(ptrs.size<2) pinch=null; return; }
    const d=V.drag; if(!d||d.id!==e.pointerId||!had) return; V.drag=null; canvas.style.cursor='';
    const T = e.type==='pointercancel';
    if(V.pendSel){ V.pendSel=false; if(!T && opts.onSelect) opts.onSelect([...V.sel]); }
    if(!d.moved){
      if(T){ cancelDrag(); return; }
      const [sx,sy]=toLocal(e), w=C.s2w(V.cam,sx,sy);
      if(d.drawClick && opts.onDraw){ const s=snapAt(w[0],w[1],e); const p=s?[s.x,s.y]:w; opts.onDraw({x:p[0],y:p[1]}, s, {pointerType:e.pointerType,shiftKey:e.shiftKey,ctrlKey:e.ctrlKey}); req(); return; }
      if(d.clickEnt){ d.clickEnt.click(d.clickEnt); return; }
      if(d.emptyClick){ if(V.sel.size) setSel([]); return; }
      if(d.mode==='mid'){ const e0=V.idx.byId.get(d.h.id), P=e0.pts, a=P[d.h.i], b=P[(d.h.i+1)%P.length]; if(opts.data.appliquer({t:'inserer',id:d.h.id,i:d.h.i,x:(a[0]+b[0])/2,y:(a[1]+b[1])/2},V.ents)) api.refresh(); return; }
      if(d.reselect && opts.onSelect){ opts.onSelect([...V.sel], {again:d.reselect}); }
      return;
    }
    if(d.mode==='pan'){ /* inertie légère */
      const s=d.samples; if(s.length>=2){ const a=s[0], b=s[s.length-1], dt=b[0]-a[0]; if(dt>0 && performance.now()-b[0]<80){ const vx=(b[1]-a[1])/dt*16, vy=(b[2]-a[2])/dt*16; if(Math.hypot(vx,vy)>1.5) startInertia(vx,vy); } }
      return; }
    if(d.mode==='marquee'){ const m=V.dragMarq; V.dragMarq=null; const a=C.s2w(V.cam,Math.min(m.x0,m.x1),Math.min(m.y0,m.y1)), b=C.s2w(V.cam,Math.max(m.x0,m.x1),Math.max(m.y0,m.y1)); const r={x0:a[0],y0:a[1],x1:b[0],y1:b[1]};
      const ids=C.hitRect(V.idx,r,{contain:!(m.x1<m.x0),visible:entVisible}).map(x=>x.id); const base = (e.ctrlKey||e.metaKey)?[...V.sel]:[]; setSel([...new Set(base.concat(ids))]); return; }
    /* édition : commande appliquée aux données, puis redessin depuis les données */
    const ents=V.ents; let cmd=null;
    if(d.mode==='move' && d.delta) cmd={t:'deplacer',ids:d.orig.map(o=>o.e.id),dx:d.delta[0],dy:d.delta[1]};
    else if(d.mode==='vertex' && d.result) cmd={t:'sommet',id:d.h.id,i:d.h.i,x:d.result[d.h.i][0],y:d.result[d.h.i][1],all:d.result};
    else if(d.mode==='mid' && d.result) cmd={t:'inserer',id:d.h.id,i:d.h.i,x:d.result[d.vi][0],y:d.result[d.vi][1]};
    else if(d.mode==='resize' && d.r) cmd={t:'echelle',ids:d.orig.map(o=>o.e.id),ax:d.r.ax,ay:d.r.ay,sx:d.r.sx,sy:d.r.sy};
    else if(d.mode==='rot' && d.ang) cmd={t:'rotation',ids:d.orig.map(o=>o.e.id),cx:d.h.cx,cy:d.h.cy,angle:d.ang};
    V.override=null; V.snapInd=null;
    if(cmd && !T){ const ok = opts.data.appliquer(cmd, ents); if(ok){ api.refresh(); } else req(); } else req();
  }
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', ()=>{ if(!V.drag){ V.snapInd=null; V.hover=null; req(); } });
  canvas.addEventListener('dblclick', e=>{
    const [sx,sy]=toLocal(e), w=C.s2w(V.cam,sx,sy); if(curTool()!=='select') return;
    const h = pickHandle(sx,sy,{pointerType:'mouse'});
    if(h && h.t==='v'){ const ent=V.idx.byId.get(h.id); if(ent && opts.data.appliquer({t:'supprimerSommet',id:h.id,i:h.i},V.ents)) api.refresh(); else if(opts.onRefuse) opts.onRefuse('Un élément doit garder son nombre minimal de sommets.'); return; }
    const hits=C.hitTest(V.idx,w[0],w[1],tolPx(e)/V.cam.k,{visible:entVisible}); if(hits.length && opts.onDblClick) opts.onDblClick(hits[0].e);
  });
  canvas.addEventListener('contextmenu', e=>e.preventDefault());
  canvas.addEventListener('wheel', e=>{
    e.preventDefault(); const [sx,sy]=toLocal(e), dy=e.deltaY*(e.deltaMode===1?16:1); V.inertia=null;
    V.cam = C.zoomAround(V.cam,sx,sy,Math.exp(-dy*(e.ctrlKey?0.012:0.0016)),minK(),maxK()); camChanged();
  }, {passive:false});
  wrap.addEventListener('keydown', e=>{
    const tag=(e.target&&e.target.tagName)||''; if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT') return;
    if(e.key===' '){ e.preventDefault(); if(e.repeat) return;
      if(V.follow){ endFollow(true); return; }
      const sel=selEnts().filter(editable); if(sel.length && curTool()==='select' && V.cur){ const w=C.s2w(V.cam,V.cur[0],V.cur[1]); V.follow={w0:w,orig:sel.map(x=>({e:x,pts:x.pts.map(p=>p.slice())})),delta:[0,0]}; canvas.style.cursor='move'; req(); } else V.spaceDown=true;
      return; }
    if(e.key==='Escape'){ if(V.follow){ endFollow(false); } else if(V.drag){ cancelDrag(); } else if(V.sel.size){ setSel([]); } return; }
    if((e.ctrlKey||e.metaKey) && (e.key==='a'||e.key==='A') && curTool()==='select'){ e.preventDefault(); setSel(V.ents.filter(x=>entVisible(x)&&editable(x)&&x.kind!=='point').map(x=>x.id)); return; }
    if((e.key==='Delete'||e.key==='Backspace') && V.sel.size && opts.onDelete){ const es=selEnts().filter(x=>!opts.canDelete||opts.canDelete(x)); if(es.length){ e.preventDefault(); opts.onDelete(es); return; } }
    if((e.key==='Delete'||e.key==='Backspace') && V.sel.size){ const ids=selEnts().filter(x=>opts.canDelete&&opts.canDelete(x)).map(x=>x.id); if(ids.length){ e.preventDefault(); if(opts.data.appliquer({t:'supprimer',ids},V.ents)){ V.sel=new Set(); api.refresh(); if(opts.onSelect) opts.onSelect([]); } } return; }
    if(e.key==='+'||e.key==='=') api.zoomBy(1.25); else if(e.key==='-') api.zoomBy(0.8); else if(e.key==='0') api.fit();
  });
  wrap.addEventListener('keyup', e=>{ if(e.key===' ') V.spaceDown=false; });
  function endFollow(commit){ const f=V.follow; V.follow=null; V.override=null; V.snapInd=null; canvas.style.cursor=''; if(commit && f && (f.delta[0]||f.delta[1])){ if(opts.data.appliquer({t:'deplacer',ids:f.orig.map(o=>o.e.id),dx:f.delta[0],dy:f.delta[1]},V.ents)) api.refresh(); } else req(); }
  function startInertia(vx,vy){
    V.inertia={vx,vy}; const step=()=>{ const i=V.inertia; if(!i||V.destroyed) return; i.vx*=0.92; i.vy*=0.92; if(Math.hypot(i.vx,i.vy)<0.3){ V.inertia=null; return; } V.cam=C.panBy(V.cam,i.vx,i.vy); camChanged(); (root.requestAnimationFrame||setTimeout)(step); };
    (root.requestAnimationFrame||setTimeout)(step);
  }
  /* auto = vrai tant que la vue est celle de l'ajustement automatique (aucun zoom ni déplacement de l'utilisateur) : elle suit alors la taille de la zone et la fin du chargement */
  function camChanged(auto){ V.auto=auto===true; if(opts.onCamera) opts.onCamera(V.cam,V.auto); req(); }
  function fitNow(b){ if(!b){ b = V.tiles ? V.tiles.bounds : null; V.ents.forEach(e=>{ b=C.bboxUnion(b,C.entityBBox(e)); }); if(V.fond) b=C.bboxUnion(b,{x0:V.fond.x,y0:V.fond.y,x1:V.fond.x+V.fond.w,y1:V.fond.y+V.fond.h}); } if(!b) return false; /* sur téléphone la zone du plan dépasse le bas de l'écran : l'ajustement ne compte que la partie visible */ let hv=V.H; try{ const r=wrap.getBoundingClientRect(), vh=root.innerHeight||0; if(vh&&r.height>0) hv=Math.max(Math.min(V.H,120),Math.min(V.H,vh-Math.max(0,r.top)-8)); }catch(e){} const ins=(opts.fitInset&&opts.fitInset())||{}, il=ins.l||0, it=ins.t||0, f=C.fit(b,Math.max(60,V.W-il-(ins.r||0)),Math.max(60,hv-it-(ins.b||0)),24); V.cam={k:f.k,x:f.x-il/f.k,y:f.y-it/f.k}; return true; }

  /* ---- taille ---- */
  function resize(){
    const w=Math.max(50,wrap.clientWidth), h=Math.max(50,wrap.clientHeight); if(w===V.W && h===V.H) return;
    const cx=V.cam.x+V.W/2/V.cam.k, cy=V.cam.y+V.H/2/V.cam.k; V.W=w; V.H=h; app.renderer.resize(w,h); V.cam={k:V.cam.k,x:cx-w/2/V.cam.k,y:cy-h/2/V.cam.k}; if(V.auto && fitNow()) camChanged(true); req();
  }
  let mo=null; if(root.MutationObserver && typeof document!=='undefined'){ mo=new MutationObserver(()=>req()); mo.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme','class','style']}); }
  const ro = root.ResizeObserver ? new root.ResizeObserver(()=>resize()) : null; if(ro) ro.observe(wrap);

  const api = {
    el: wrap, canvas, app, layersEl: layPanel,
    refresh(){ loadData(); if(V.auto && fitNow()) camChanged(true); req(); }, renderNow, resize,
    fit(b){ resize(); if(!fitNow(b)) return; camChanged(!b); },
    isAuto:()=>V.auto,
    redraw(){ req(); },
    zoomBy(f){ V.cam=C.zoomAround(V.cam,V.W/2,V.H/2,f,minK(),maxK()); camChanged(); },
    setCamera(c){ V.cam={x:c.x,y:c.y,k:c.k}; camChanged(); }, getCamera(){ return {...V.cam}; },
    select(ids){ setSel(ids,false); }, getSelection(){ return [...V.sel]; },
    focus(ids){ const es=V.ents.filter(e=>ids.includes(e.id)); if(!es.length) return; setSel(ids,false); let b=null; es.forEach(e=>{ b=C.bboxUnion(b,C.entityBBox(e)); }); const m=Math.min(V.W,V.H)*0.3; const f=C.fit(b,V.W,V.H,m); f.k=Math.min(f.k, maxK(), 60); const cx=(b.x0+b.x1)/2, cy=(b.y0+b.y1)/2; V.cam={k:f.k,x:cx-V.W/(2*f.k),y:cy-V.H/(2*f.k)}; camChanged(); },
    setLayerVisible(id,b){ V.layerVis[id]=!!b; if(opts.onLayers) opts.onLayers({...V.layerVis}); const cb=layBody.querySelector('[data-layer="'+id+'"] input'); if(cb) cb.checked=!!b; req(); },
    getLayerVisible(){ return {...V.layerVis}; }, setLayerState(m){ V.layerVis = Object.assign({}, m||{}); renderLayerPanel(); req(); },
    setBackground, setSnap(b){ V.snapOn=!!b; bSnap.setAttribute('aria-pressed',String(V.snapOn)); if(!V.snapOn) V.snapInd=null; req(); },
    setMarquee(b){ V.marquee=!!b; bRect.setAttribute('aria-pressed',String(V.marquee)); req(); }, setTool(t){ V.tool=t; req(); },
    isSnap:()=>V.snapOn, handles, entities:()=>V.ents,
    worldToScreen:(x,y)=>C.w2s(V.cam,x,y), screenToWorld:(x,y)=>C.s2w(V.cam,x,y),
    stats(){ return {tLoad:Math.round(V.tLoad||0),tFirst:Math.round(V.tFirst||0),frames:V.frames,drawn:V.drawn,tiles:V.tiles?V.tiles.list.length:0,visTiles:V.visTiles||0,segments:V.tiles?V.tiles.n:0,entites:V.ents.length,k:V.cam.k,dpr}; },
    syncGPU(){ try{ const gl=app.renderer.gl; if(gl){ const px=new Uint8Array(4); gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px); } }catch(_){} },
    attach(newHost){ if(wrap.parentNode!==newHost) newHost.appendChild(wrap); resize(); req(); },
    destroy(){ V.destroyed=true; if(ro) ro.disconnect(); if(mo) mo.disconnect(); try{ app.destroy(true,{children:true,texture:true}); }catch(_){} wrap.remove(); }
  };
  loadData(); api.fit(); { const t=performance.now(); renderNow(); V.tFirst=performance.now()-t; }
  return api;
}
function webglOk(){ try{ const c=document.createElement('canvas'); return !!(c.getContext('webgl2')||c.getContext('webgl')); }catch(e){ return false; } }
root.PlanPixi = {createView, webglOk, cssNum};
if(typeof module==='object' && module.exports) module.exports = root.PlanPixi;
})(typeof self!=='undefined'?self:this);
