/* PlanDepot : lecture automatique d'un plan déposé (étape B) et mise en données.
   Point d'entrée par type de document : PDF (vectoriel ou scanné) = PlanVec.analyserPdf ; image seule, IFC, DXF, DWFX, DWG = pas encore (message clair, rien d'inventé).
   Écrit dans plan.vec (mètres, origine du haut-gauche de la feuille, Y vers le bas), crée les pièces proposées (statut « à valider »), JAMAIS validées automatiquement.
   Aucune saisie demandée : un plan sans échelle exploitable est signalé « non recalé ». */
(function(root){
'use strict';
const C = root.PlanPixiCore;
const REGL_DEFAUT = {porteMin:0.55, porteMax:1.15};

/* ---- types de documents ---- */
function typeDe(nom, mime){
  const n = String(nom||'').toLowerCase(), m = String(mime||'').toLowerCase();
  if(m==='application/pdf' || /\.pdf$/.test(n)) return 'pdf';
  if(/^image\//.test(m) || /\.(png|jpe?g|webp|bmp|tiff?)$/.test(n)) return 'image';
  if(/\.ifc$/.test(n)) return 'ifc'; if(/\.dxf$/.test(n)) return 'dxf'; if(/\.dwfx?$/.test(n)) return 'dwfx'; if(/\.dwg$/.test(n)) return 'dwg';
  return 'autre';
}
const ENTREES = {
  pdf:{libelle:'PDF', analyser:(src,opt)=>analyserPdf(src,opt)},
  image:{libelle:'Image', indisponible:'Image seule : la résolution de la feuille est inconnue, le plan n’est pas tracé automatiquement. Déposez le PDF du plan (vectoriel ou scanné) pour le tracé automatique.'},
  ifc:{libelle:'IFC', indisponible:'Bientôt disponible : lecture directe des fichiers IFC.'},
  dxf:{libelle:'DXF', indisponible:'Bientôt disponible : lecture directe des fichiers DXF.'},
  dwfx:{libelle:'DWFX', indisponible:'Bientôt disponible : lecture directe des fichiers DWFX.'},
  dwg:{libelle:'DWG', indisponible:'Format DWG : exportez le plan en DXF (lecture bientôt disponible) ou en PDF.'},
  autre:{libelle:'Autre', indisponible:'Type de document non reconnu pour le tracé automatique.'}
};

/* ---- réglages (Paramètres avancés) ---- */
function reglages(){ const s = (typeof state!=='undefined' && state.planReglages) || {}; return {porteMin:+s.porteMin>0?+s.porteMin:REGL_DEFAUT.porteMin, porteMax:+s.porteMax>0?+s.porteMax:REGL_DEFAUT.porteMax, saisi:!!(s.porteMin||s.porteMax), accepte:!!s.accepte}; }
function reglagesSet(min, max){ state.planReglages = Object.assign({}, state.planReglages||{}, {porteMin:min, porteMax:max}); persist(); }
function reglagesRetablir(){ delete state.planReglages; persist(); }

/* ---- compactage des traits : entiers en millimètres, hors du JSON de l'état (chaîne « data: » mise en mémoire annexe par l'application) ---- */
function pack(segs){
  const seen = new Set(), out = []; 
  for(const s of segs){ const a=[Math.round(s[0]*1000),Math.round(s[1]*1000),Math.round(s[2]*1000),Math.round(s[3]*1000)]; if(a[0]===a[2]&&a[1]===a[3]) continue; const k=a[0]<a[2]||(a[0]===a[2]&&a[1]<=a[3])?a.join(','):[a[2],a[3],a[0],a[1]].join(','); if(seen.has(k)) continue; seen.add(k); out.push(a); }
  const buf = new Int32Array(out.length*4); out.forEach((a,i)=>{ buf.set(a,i*4); });
  const u8 = new Uint8Array(buf.buffer); let bin = ''; const CH = 0x8000; for(let i=0;i<u8.length;i+=CH) bin += String.fromCharCode.apply(null, u8.subarray(i,i+CH));
  return {data:'data:application/octet-stream;base64,'+btoa(bin), n:out.length};
}
const _unp = new Map();
function unpack(str){
  if(!str) return []; const c=_unp.get(str); if(c) return c;
  const bin = atob(str.slice(str.indexOf(',')+1)), u8 = new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u8[i]=bin.charCodeAt(i);
  const buf = new Int32Array(u8.buffer, 0, Math.floor(u8.length/16)*4), out = new Array(buf.length/4);
  for(let i=0;i<out.length;i++) out[i]=[buf[i*4]/1000,buf[i*4+1]/1000,buf[i*4+2]/1000,buf[i*4+3]/1000];
  if(_unp.size>3) _unp.delete(_unp.keys().next().value); _unp.set(str,out); return out;
}

/* ---- chargement à la demande ---- */
function addScript(src, test){ return new Promise((ok,ko)=>{ if(test && test()) return ok(); const s=document.createElement('script'); s.src=src; s.onload=ok; s.onerror=()=>ko(new Error('chargement '+src)); document.head.appendChild(s); }); }
async function charger(){
  const lib = await loadPdfJs();
  await addScript('lib/planvec.js', ()=>root.PlanVec);
  try{ await addScript('ocr/tesseract.min.js', ()=>root.Tesseract); }catch(e){ /* sans OCR : seulement l'échelle écrite sur le plan est cherchée dans le PDF vectoriel */ }
  return lib;
}
async function analyserPdf(src, opt){
  const lib = await charger(); const R = reglages(); root.PlanVec.reglages.porteMin = R.porteMin; root.PlanVec.reglages.porteMax = R.porteMax;
  return root.PlanVec.analyserPdf(src.bytes, {pdfjs:lib, page:src.page||1});
}

/* ---- mise en données ---- */
const r3 = v=>Math.round(v*1000)/1000;
function versHaut(p, H){ return [r3(p[0]), r3(H-p[1])]; }   /* PlanVec : origine en bas ; l'application : origine en haut */
function appliquer(pl, out, opt){
  opt = opt||{}; const f = out.recale && out.echelle ? 1 : 1;   /* PlanVec rend déjà des mètres (ou des points PDF si non recalé) */
  const pg = out.page||{largeur:1,hauteur:1}; const ps = out.recale && out.echelle ? out.echelle.m_par_unite : 1;
  const Wm = pg.largeur*ps, Hm = pg.hauteur*ps;
  const vec = {unit:out.unit, recale:!!out.recale, vectoriel:!!out.vectoriel, origine:out.origine, echelle:out.echelle, page:{largeur:r3(Wm),hauteur:r3(Hm)},
    repere:{mpp:Wm/pl.w, ox:0, oy:0}, date:new Date().toISOString(), analyseMs:Math.round(out.ms||0), diagnostics:(out.diagnostics||[]).slice(0,20)};
  const P = pack((out.segments||[]).map(s=>[s[0],Hm-s[1],s[2],Hm-s[3]])); vec.segPack = P.data; vec.nSegments = P.n;
  vec.murs = (out.murs||[]).map(m=>({a:versHaut(m.a,Hm),b:versHaut(m.b,Hm),epaisseur:m.epaisseur,origine:m.origine}));
  vec.ouvertures = (out.ouvertures||[]).map(o=>({type:o.type,a:versHaut(o.a,Hm),b:versHaut(o.b,Hm),largeur:o.largeur,origine:o.origine,confiance:o.confiance}));
  pl.vec = vec;
  let nPieces = 0;
  if(!opt.garderPieces && !(state.zonesChantier||[]).some(z=>z.poly && z.poly.planId===pl.id)){
    let zone = pl.zoneId && zoneById(pl.zoneId) || (state.zonesChantier||[]).find(z=>z.niveau===pl.niveau && !z.poly);
    if(!zone && (out.pieces||[]).length){ zone = {id:uid('Z'), nom:'Zone '+pl.niveau, niveau:pl.niveau, parentId:null}; state.zonesChantier.push(zone); }
    const circ = new Set((out.circulations||[]).map(p=>p));
    let n = (state.zonesChantier||[]).filter(z=>z.poly && z.niveau===pl.niveau).length;
    (out.pieces||[]).forEach(p=>{
      const pts = p.pts.map(q=>versHaut(q,Hm)); if(pts.length<3) return; n++;
      const z = {id:uid('Z'), nom:(p.etiquette&&String(p.etiquette).trim())||('Pièce '+n), niveau:pl.niveau, parentId:zone.id,
        poly:{planId:pl.id, pts:pts.map(q=>[Math.round(q[0]/Wm*10000)/10000, Math.round(q[1]/Hm*10000)/10000]), vec:{unit:out.unit, pts, origine:out.origine, confiance:p.confiance}},
        validation:{statut:'a_valider', origine:out.origine, confiance:p.confiance, date:new Date().toISOString()}};
      if(circ.has(p)) z.type='circulation'; if(p.surface && out.recale) z.surface = p.surface;
      state.zonesChantier.push(z); nPieces++; try{ pacLier(z); }catch(e){ /* sans lien famille */ }
    });
  }
  return {nPieces, nSegments:P.n, nMurs:vec.murs.length, nOuvertures:vec.ouvertures.length};
}

/* ---- lancement ---- */
const ETAT = {};   /* planId -> {etat:'cours'|'ok'|'erreur'|'indisponible', msg} (affichage seulement, non enregistré) */
function etat(planId){ return ETAT[planId]||null; }
function notifier(){ try{ if(document.getElementById('page-plans').classList.contains('active')) renderPlans(true); }catch(e){} }
async function lancer(planId, src, opt){
  const pl = planById(planId); if(!pl) return null;
  const type = typeDe(src&&src.nom, src&&src.mime), E = ENTREES[type]||ENTREES.autre;
  if(E.indisponible){ ETAT[planId]={etat:'indisponible', msg:E.indisponible}; notifier(); return null; }
  ETAT[planId] = {etat:'cours', msg:'Lecture du plan en cours…'}; notifier();
  try{
    const out = await E.analyser(src, opt||{});
    const pl2 = planById(planId); if(!pl2) return null;
    if(!out || (!out.origine)){ ETAT[planId]={etat:'erreur', msg:'Lecture impossible : '+((out&&out.diagnostics&&out.diagnostics[0]&&out.diagnostics[0].msg)||'plan sans tracé exploitable')+'.'}; notifier(); return out; }
    const r = appliquer(pl2, out, opt); persist();
    const ech = out.recale ? 'échelle lue ('+(out.echelle&&out.echelle.source||'')+')' : 'non recalé (aucune échelle ni cote exploitable)';
    ETAT[planId] = {etat:'ok', msg:'Plan lu en '+Math.round((out.ms||0)/100)/10+' s : '+r.nPieces+' pièce(s) proposée(s) à valider, '+r.nMurs+' mur(s), '+r.nOuvertures+' ouverture(s) ; '+ech+(out.origine==='pdf-raster'?' ; plan scanné, confiance limitée':'')+'.', recale:!!out.recale};
    notifier(); try{ renderAll(); }catch(e){}
    return out;
  }catch(e){ console.error(e); ETAT[planId]={etat:'erreur', msg:'Lecture automatique impossible ('+(e&&e.message||'erreur')+').'}; notifier(); return null; }
}

/* ---- validation (jamais automatique) ---- */
function aValider(opt){ opt=opt||{}; return (state.zonesChantier||[]).filter(z=>z.poly && z.validation && z.validation.statut==='a_valider' && (!opt.niveau||z.niveau===opt.niveau) && (!opt.planId||z.poly.planId===opt.planId)); }
function valider(opt){ const L=aValider(opt); const d=new Date().toISOString(); L.forEach(z=>{ z.validation.statut='valide'; z.validation.dateValidation=d; }); if(L.length){ persist(); try{ renderAll(); }catch(e){} notifier(); } return L.length; }

root.PlanDepot = {typeDe, ENTREES, reglages, reglagesSet, reglagesRetablir, REGL_DEFAUT, pack, unpack, lancer, appliquer, etat, aValider, valider, charger};
})(window);
