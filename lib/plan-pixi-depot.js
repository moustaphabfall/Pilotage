/* PlanDepot : lecture automatique d'un plan et mise en données (étape B), pour TOUS les chemins d'arrivée d'un plan.
   Fonction publique unique : PlanDepot.traiter(planId, opts) -> Promise<résultat>.
     opts : {source:{bytes,page,nom,mime}  (sinon le PDF conservé avec le plan),
             devisIds:[...]                (lignes de devis à rapprocher APRÈS la validation),
             creerOuvrages:true            (défaut : propose aussi les ouvrages reconnus sur le plan),
             force:false                   (relit même si le plan a déjà été lu),
             afficher:true                 (ouvre le plan redessiné en vectoriel, mode Vectoriel),
             garderPieces:false}           (mise à jour d'un plan : ne repropose pas ce qui est déjà créé)
     résultat : {ok, etat:'ok'|'sans_source'|'indisponible'|'erreur', planId, recale, origine, nPieces, nOuvrages, nSegments, msg}
   Écrit plan.vec (mètres, origine en haut à gauche de la feuille, Y vers le bas) : traits (bloc compact), murs, ouvertures, et plan.vec.propositions
   (pièces et ouvrages « à valider »). RIEN n'est créé dans state.zonesChantier / state.tasks avant la validation par l'utilisateur
   (PlanDepot.valider) : pièces avec poly.vec, ouvrages avec task.vec, rattachés à leur pièce et à leur niveau, classés par famille de base
   (sol, mur, plafond, structure, ouverture). Aucune saisie demandée : un plan sans échelle exploitable est « non recalé » et s'affiche en unités du PDF. */
(function(root){
'use strict';
const REGL_DEFAUT = {porteMin:0.55, porteMax:1.15};
const r3 = v=>Math.round(v*1000)/1000;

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
  image:{libelle:'Image', indisponible:'Image seule : la résolution de la feuille est inconnue, le plan n’est pas redessiné automatiquement. Déposez le PDF du plan (vectoriel ou scanné).'},
  ifc:{libelle:'IFC', indisponible:'Les maquettes IFC se lisent par « Lire une maquette ».'},
  dxf:{libelle:'DXF', indisponible:'Bientôt disponible : lecture directe des fichiers DXF.'},
  dwfx:{libelle:'DWFX', indisponible:'Les fichiers DWFX se lisent par « Lire une maquette ».'},
  dwg:{libelle:'DWG', indisponible:'Format DWG : exportez le plan en DXF (lecture bientôt disponible) ou en PDF.'},
  autre:{libelle:'Autre', indisponible:'Type de document non reconnu pour le tracé automatique.'}
};

/* ---- réglages (Paramètres avancés) ---- */
function reglages(){ const s = (typeof state!=='undefined' && state.planReglages) || {}; return {porteMin:+s.porteMin>0?+s.porteMin:REGL_DEFAUT.porteMin, porteMax:+s.porteMax>0?+s.porteMax:REGL_DEFAUT.porteMax, saisi:!!(s.porteMin||s.porteMax), accepte:!!s.accepte}; }
function reglagesSet(min, max){ state.planReglages = Object.assign({}, state.planReglages||{}, {porteMin:min, porteMax:max}); persist(); }
function reglagesRetablir(){ delete state.planReglages; persist(); }

/* ---- compactage des traits : entiers en millimètres, chaîne « data: » mise hors du JSON de l'état par l'application ---- */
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
function bytesDepuisDataUrl(s){ const bin = atob(s.slice(s.indexOf(',')+1)), u8 = new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u8[i]=bin.charCodeAt(i); return u8; }

/* ---- chargement à la demande ---- */
function addScript(src, test){ return new Promise((ok,ko)=>{ if(test && test()) return ok(); const s=document.createElement('script'); s.src=src; s.onload=ok; s.onerror=()=>ko(new Error('chargement '+src)); document.head.appendChild(s); }); }
async function charger(){
  const lib = await loadPdfJs();
  await addScript('lib/planvec.js', ()=>root.PlanVec);
  try{ await addScript('ocr/tesseract.min.js', ()=>root.Tesseract); }catch(e){ /* sans OCR : seulement l'échelle écrite dans le PDF vectoriel */ }
  return lib;
}
async function analyserPdf(src, opt){
  const lib = await charger(); const R = reglages(); root.PlanVec.reglages.porteMin = R.porteMin; root.PlanVec.reglages.porteMax = R.porteMax;
  const out = await root.PlanVec.analyserPdf(src.bytes, {pdfjs:lib, page:src.page||1});
  /* plans de structure : poteaux, voiles, noyaux (seulement si une grille d'axes est reconnue ; jamais deviné autrement) */
  if(out && out.vectoriel && out.recale && opt && opt.creerOuvrages!==false){
    try{ const doc = await lib.getDocument({data:src.bytes.slice(), verbosity:0, isEvalSupported:false}).promise, pg = await doc.getPage(src.page||1);
      const st = await root.PlanVec.analyserStructure(lib, pg, {});
      if(st && st._mpp && st._axes && st._axes.length>=4 && st.elements && st.elements.detail) out.structure = {mpp:st._mpp, grille:st._axes.length, elements:st.elements.detail}; }catch(e){ /* sans structure */ }
  }
  return out;
}

/* ---- propositions : pièces et ouvrages reconnus, tous « à valider » (fonction pure, testable) ---- */
function dansPoly(p, P){ let c=false; for(let i=0,j=P.length-1;i<P.length;j=i++){ const a=P[i], b=P[j]; if(((a[1]>p[1])!==(b[1]>p[1])) && (p[0] < (b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])) c=!c; } return c; }
function distBord(p, P){ let m=Infinity; for(let i=0;i<P.length;i++){ const a=P[i], b=P[(i+1)%P.length], dx=b[0]-a[0], dy=b[1]-a[1], l2=dx*dx+dy*dy; let t=l2>0?((p[0]-a[0])*dx+(p[1]-a[1])*dy)/l2:0; t=t<0?0:t>1?1:t; const d=Math.hypot(p[0]-a[0]-t*dx, p[1]-a[1]-t*dy); if(d<m) m=d; } return m; }
function pieceAutour(p, pieces, tol){ let best=null, bd=Infinity; for(const z of pieces){ if(dansPoly(p,z.pts)) return z.id; const d=distBord(p,z.pts); if(d<=tol && d<bd){ bd=d; best=z.id; } } return best; }
const LIBELLE = {porte:'Porte', fenetre:'Fenêtre', mur:'Mur', cloison:'Cloison', poteau:'Poteau', voile:'Voile', noyau:'Noyau'};
const FAMILLE = {porte:'ft-base-ouvertures', fenetre:'ft-base-ouvertures', mur:'ft-base-murs', cloison:'ft-base-murs', poteau:'ft-base-structure', voile:'ft-base-structure', noyau:'ft-base-structure'};
const SUPPORT = {porte:'ouverture', fenetre:'ouverture', mur:'mur', cloison:'mur', poteau:'structure', voile:'structure', noyau:'structure'};
/* out : résultat PlanVec ; Hm : hauteur de la feuille (m) ; renvoie {pieces, ouvrages} avec des coordonnées en mètres, origine en haut */
function propositionsDepuis(out, Hm, opt){
  opt = opt||{}; const hau = p=>[r3(p[0]), r3(Hm-p[1])]; const ps = out.recale && out.echelle ? 1 : 1;
  const circ = new Set(out.circulations||[]);
  const pieces = (out.pieces||[]).filter(p=>p.pts&&p.pts.length>=3).map((p,i)=>({id:'P'+(i+1), nom:(p.etiquette&&String(p.etiquette).trim())||('Pièce '+(i+1)), pts:p.pts.map(hau), surface:out.recale?p.surface:null, confiance:p.confiance, origine:p.origine||out.origine, circulation:circ.has(p), statut:'a_valider'}));
  const ouvrages = []; let n = {porte:0,fenetre:0,mur:0,cloison:0,poteau:0,voile:0,noyau:0};
  const MAX = opt.max||1500;
  const add = (type, o)=>{ if(ouvrages.length>=MAX) return; n[type]++; const mid = o.a&&o.b ? [(o.a[0]+o.b[0])/2,(o.a[1]+o.b[1])/2] : o.centre; const pid = pieceAutour(mid, pieces, o.tol||0.6); const pz = pid && pieces.filter(z=>z.id===pid)[0];
    ouvrages.push(Object.assign({id:'O'+(ouvrages.length+1), type, nom:LIBELLE[type]+' '+n[type]+(pz?' — '+pz.nom:''), pieceId:pid||null, statut:'a_valider', origine:out.origine}, o)); };
  /* sans échelle les dimensions n'ont pas de sens (épaisseur, largeur) : aucun ouvrage n'est proposé, seuls les contours le sont */
  if(opt.ouvrages!==false && out.recale!==false){
    (out.ouvertures||[]).forEach(o=>{ if(!o.a||!o.b) return; add(o.type==='fenetre'?'fenetre':'porte', {a:hau(o.a), b:hau(o.b), largeur:o.largeur, confiance:o.confiance, tol:0.7}); });
    (out.murs||[]).forEach(m=>{ if(!m.a||!m.b) return; const L=Math.hypot(m.b[0]-m.a[0], m.b[1]-m.a[1]); if(L<0.3) return; add(m.epaisseur&&m.epaisseur<=0.12?'cloison':'mur', {a:hau(m.a), b:hau(m.b), epaisseur:m.epaisseur, longueur:r3(L), confiance:out.origine==='pdf-vecteur'?0.8:0.5, tol:0.5}); });
    if(out.structure){ const k=out.structure.mpp, el=out.structure.elements||{};
      [['poteau',el.poteaux],['voile',el.voiles],['noyau',el.noyaux]].forEach(([t,L])=>(L||[]).forEach(e=>{ if(!e.centre||!e.dims) return; add(t, {centre:hau([e.centre[0]*k, e.centre[1]*k]), dims:e.dims, confiance:0.6, tol:0.3}); })); }
  }
  return {pieces, ouvrages};
}

/* ---- mise en données du plan lu ---- */
function appliquerPlan(pl, out, opt){
  opt = opt||{}; const pg = out.page||{largeur:1,hauteur:1}; const ps = out.recale && out.echelle ? out.echelle.m_par_unite : 1;
  const Wm = pg.largeur*ps, Hm = pg.hauteur*ps;
  const vec = {unit:out.unit, recale:!!out.recale, vectoriel:!!out.vectoriel, origine:out.origine, echelle:out.echelle, page:{largeur:r3(Wm),hauteur:r3(Hm)},
    repere:{mpp:Wm/pl.w, ox:0, oy:0}, date:new Date().toISOString(), analyseMs:Math.round(out.ms||0), diagnostics:(out.diagnostics||[]).slice(0,20)};
  const P = pack((out.segments||[]).map(s=>[s[0],Hm-s[1],s[2],Hm-s[3]])); vec.segPack = P.data; vec.nSegments = P.n;
  vec.murs = (out.murs||[]).map(m=>({a:[r3(m.a[0]),r3(Hm-m.a[1])],b:[r3(m.b[0]),r3(Hm-m.b[1])],epaisseur:m.epaisseur,origine:m.origine}));
  vec.ouvertures = (out.ouvertures||[]).map(o=>({type:o.type,a:[r3(o.a[0]),r3(Hm-o.a[1])],b:[r3(o.b[0]),r3(Hm-o.b[1])],largeur:o.largeur,origine:o.origine,confiance:o.confiance}));
  if(opt.devisIds && opt.devisIds.length) vec.devisIds = opt.devisIds.slice();
  /* propositions : on garde ce qui a déjà été validé ou écarté (mise à jour d'un plan), on ne repropose pas ce qui existe */
  const prop = propositionsDepuis(out, Hm, {ouvrages:opt.creerOuvrages!==false});
  /* ce qui existe déjà pour ce plan (pièces tracées, ouvrages créés par une lecture précédente) n'est jamais reproposé */
  if((state.zonesChantier||[]).some(z=>z.poly && z.poly.planId===pl.id)) prop.pieces = [];
  if((state.tasks||[]).some(t=>t.vec && t.vec.planId===pl.id)) prop.ouvrages = [];
  vec.propositions = {version:1, date:vec.date, pieces:prop.pieces, ouvrages:prop.ouvrages};
  pl.vec = vec;
  return {nPieces:prop.pieces.length, nOuvrages:prop.ouvrages.length, nSegments:P.n, nMurs:vec.murs.length, nOuvertures:vec.ouvertures.length};
}

/* ---- état de traitement (affichage seulement, non enregistré) ---- */
const ETAT = {};
function etat(planId){ return ETAT[planId]||null; }
function notifier(){ try{ if(document.getElementById('page-plans').classList.contains('active')) renderPlans(true); }catch(e){} }
const EN_COURS = {};

/* ---- fonction publique unique ---- */
async function traiter(planId, opt){
  opt = opt||{};
  const pl = planById(planId); if(!pl) return {ok:false, etat:'erreur', planId, msg:'Plan introuvable.'};
  if(EN_COURS[planId]) return EN_COURS[planId];
  const p = (async()=>{
    /* déjà lu : rien à refaire (sauf force), mais les lignes de devis demandées sont mémorisées pour la validation */
    if(pl.vec && pl.vec.propositions && !opt.force){
      if(opt.devisIds && opt.devisIds.length) pl.vec.devisIds = opt.devisIds.slice();
      if(opt.afficher!==false) afficher(planId);
      const pr = pl.vec.propositions; return {ok:true, etat:'ok', planId, deja:true, recale:!!pl.vec.recale, origine:pl.vec.origine, nPieces:pr.pieces.filter(x=>x.statut==='a_valider').length, nOuvrages:pr.ouvrages.filter(x=>x.statut==='a_valider').length, nSegments:pl.vec.nSegments||0, msg:'Plan déjà lu.'};
    }
    let src = opt.source || null;
    if(!src && pl.pdfSrc){ try{ src = {bytes:bytesDepuisDataUrl(pl.pdfSrc), page:pl.pdfPage||1, nom:(pl.nom||'')+'.pdf', mime:'application/pdf'}; }catch(e){ src=null; } }
    if(!src){ const m='Le PDF d’origine de ce plan n’est pas conservé : redéposez-le (« Mettre à jour ») pour le redessiner en vectoriel.'; ETAT[planId]={etat:'sans_source', msg:m}; notifier(); return {ok:false, etat:'sans_source', planId, msg:m}; }
    const type = typeDe(src.nom, src.mime), E = ENTREES[type]||ENTREES.autre;
    if(E.indisponible){ ETAT[planId]={etat:'indisponible', msg:E.indisponible}; notifier(); return {ok:false, etat:'indisponible', planId, msg:E.indisponible}; }
    ETAT[planId] = {etat:'cours', msg:'Le plan est lu et redessiné en vectoriel…'}; notifier();
    try{
      const out = await E.analyser(src, opt);
      const pl2 = planById(planId); if(!pl2) return {ok:false, etat:'erreur', planId, msg:'Plan introuvable.'};
      if(!out || !out.origine){ const m='Lecture impossible : '+((out&&out.diagnostics&&out.diagnostics[0]&&out.diagnostics[0].msg)||'plan sans tracé exploitable')+'.'; ETAT[planId]={etat:'erreur', msg:m}; notifier(); return {ok:false, etat:'erreur', planId, msg:m}; }
      const r = appliquerPlan(pl2, out, opt); persist();
      const ech = out.recale ? 'échelle lue ('+(out.echelle&&out.echelle.source||'')+')' : 'non recalé : tracé affiché en unités du PDF, sans mesures';
      const msg = 'Plan redessiné en vectoriel en '+Math.round((out.ms||0)/100)/10+' s : '+r.nSegments+' traits, '+r.nMurs+' mur(s), '+r.nOuvertures+' ouverture(s) ; '+r.nPieces+' pièce(s) et '+r.nOuvrages+' ouvrage(s) à valider ; '+ech+(out.origine==='pdf-raster'?' ; plan scanné, confiance limitée':'')+'.';
      ETAT[planId] = {etat:'ok', msg, recale:!!out.recale};
      try{ if(window.pdDepAuto) window.pdDepAuto.fin(planId,{etat:'ok'}); }catch(e){}   /* le bandeau « traitement en attente » disparaît : le plan est lu */
      if(opt.afficher!==false) afficher(planId); else notifier();
      try{ renderAll(); }catch(e){}
      return {ok:true, etat:'ok', planId, recale:!!out.recale, origine:out.origine, nPieces:r.nPieces, nOuvrages:r.nOuvrages, nSegments:r.nSegments, msg};
    }catch(e){ console.error(e); const m='Lecture automatique impossible ('+(e&&e.message||'erreur')+').'; ETAT[planId]={etat:'erreur', msg:m}; notifier(); return {ok:false, etat:'erreur', planId, msg:m}; }
  })();
  EN_COURS[planId] = p; try{ return await p; } finally { delete EN_COURS[planId]; }
}
/* ouvre le plan redessiné, toujours en mode Vectoriel après le traitement */
function afficher(planId){
  try{ planRender='vec'; localStorage.setItem('planRender','vec'); }catch(e){}
  try{ planSel = planId; planPoly=[]; planPieceSel=null; if(typeof planMode!=='undefined') planMode='pieces'; showPage('plans'); renderPlans(true); }catch(e){ console.error(e); }
}

/* ---- validation par l'utilisateur : création des pièces et des ouvrages ---- */
function propositionsDe(opt){
  opt = opt||{}; const out = []; (state.plans||[]).forEach(pl=>{ const pr = pl.vec && pl.vec.propositions; if(!pr) return; if(opt.planId && pl.id!==opt.planId) return; if(opt.niveau && pl.niveau!==opt.niveau) return; out.push({pl, pr}); }); return out;
}
function aValider(opt){ opt=opt||{}; let n=0; propositionsDe(opt).forEach(({pr})=>{ n += pr.pieces.filter(p=>p.statut==='a_valider').length + (opt.piecesSeules?0:pr.ouvrages.filter(o=>o.statut==='a_valider').length); }); return n; }
function nbPiecesAValider(opt){ let n=0; propositionsDe(opt).forEach(({pr})=>{ n += pr.pieces.filter(p=>p.statut==='a_valider').length; }); return n; }
function basculer(planId, propId){
  const pl = planById(planId), pr = pl && pl.vec && pl.vec.propositions; if(!pr) return false;
  const x = pr.pieces.concat(pr.ouvrages).filter(e=>e.id===propId)[0]; if(!x || (x.statut!=='a_valider' && x.statut!=='ecarte')) return false;
  x.statut = x.statut==='ecarte' ? 'a_valider' : 'ecarte'; persist(); return true;
}
function zoneRacine(pl){ let zone = pl.zoneId && zoneById(pl.zoneId) || (state.zonesChantier||[]).find(z=>z.niveau===pl.niveau && !z.poly); if(!zone){ zone = {id:uid('Z'), nom:'Zone '+pl.niveau, niveau:pl.niveau, parentId:null}; state.zonesChantier.push(zone); } return zone; }
function creerPiece(pl, p){
  const Wm = pl.vec.page.largeur, Hm = pl.vec.page.hauteur, zone = zoneRacine(pl);
  const z = {id:uid('Z'), nom:p.nom, niveau:pl.niveau, parentId:zone.id,
    poly:{planId:pl.id, pts:p.pts.map(q=>[Math.round(q[0]/Wm*10000)/10000, Math.round(q[1]/Hm*10000)/10000]), vec:{unit:pl.vec.unit, pts:p.pts.map(q=>[q[0],q[1]]), origine:p.origine, confiance:p.confiance}},
    validation:{statut:'valide', propId:p.id, origine:p.origine, confiance:p.confiance, dateValidation:new Date().toISOString()}};
  if(p.circulation) z.type='circulation'; if(p.surface && pl.vec.recale) z.surface = p.surface;
  state.zonesChantier.push(z); try{ pacLier(z); }catch(e){ /* sans lien famille */ }
  p.statut = 'valide'; p.creeId = z.id; return z;
}
function creerOuvrage(pl, o, piecesCreees){
  const ft = familleTypeById(FAMILLE[o.type]) || (state.familleTypes||[]).find(f=>f.estBase) || state.familleTypes[0]; if(!ft) return null;
  const Wm = pl.vec.page.largeur, Hm = pl.vec.page.hauteur, zid = o.pieceId && piecesCreees[o.pieceId] || null;
  const zf = ensureZoneFamille(ft, zid, pl.niveau);
  const mid = o.a&&o.b ? [(o.a[0]+o.b[0])/2,(o.a[1]+o.b[1])/2] : o.centre;
  const t = taskBase(nextTaskId(), o.nom, pl.niveau, {zoneFamilleId:zf.id, support:SUPPORT[o.type], etat:'afaire', pct:0, quand:(typeof todayISO==='function'?todayISO():''), dureeEstimee:1});
  if(zid){ t.zoneChantierId = zid; t.zoneChantierIds = [zid]; }
  t.vec = {unit:pl.vec.unit, type:o.type, a:o.a||undefined, b:o.b||undefined, centre:o.centre||undefined, dims:o.dims||undefined, largeur:o.largeur, epaisseur:o.epaisseur, longueur:o.longueur, origine:o.origine, confiance:o.confiance, planId:pl.id};
  t.pos = {planId:pl.id, x:Math.round(mid[0]/Wm*10000)/10000, y:Math.round(mid[1]/Hm*10000)/10000};
  t.validation = {statut:'valide', propId:o.id, dateValidation:new Date().toISOString()};
  state.tasks.unshift(t); o.statut='valide'; o.creeId=t.id; return t;
}
/* opt : {planId?, niveau?, portee:'tout'|'pieces'|'niveau'} ; seules les propositions encore « à valider » (non écartées) sont créées */
function valider(opt){
  opt = opt||{}; const portee = opt.portee||'tout'; let nP=0, nO=0; const plans=[];
  propositionsDe(portee==='niveau' && opt.niveau ? {niveau:opt.niveau, planId:opt.planId} : {planId:opt.planId}).forEach(({pl,pr})=>{
    const cree = {}; pr.pieces.filter(p=>p.creeId && zoneById(p.creeId)).forEach(p=>{ cree[p.id]=p.creeId; });
    pr.pieces.filter(p=>p.statut==='a_valider').forEach(p=>{ const z=creerPiece(pl,p); cree[p.id]=z.id; nP++; });
    if(portee!=='pieces') pr.ouvrages.filter(o=>o.statut==='a_valider').forEach(o=>{ if(creerOuvrage(pl,o,cree)) nO++; });
    plans.push(pl);
  });
  /* pièces proposées par la version précédente (déjà dans les données, « à valider ») */
  (state.zonesChantier||[]).filter(z=>z.poly && z.validation && z.validation.statut==='a_valider' && (!opt.planId||z.poly.planId===opt.planId) && (portee!=='niveau'||!opt.niveau||z.niveau===opt.niveau)).forEach(z=>{ z.validation.statut='valide'; z.validation.dateValidation=new Date().toISOString(); nP++; });
  if(nP||nO){
    try{ if(typeof nbApplyOrder==='function') nbApplyOrder(); }catch(e){}
    persist(); try{ renderAll(); }catch(e){} notifier();
    /* rapprochement avec les devis, une fois les ouvrages créés */
    try{ if(nO && typeof window.pdLierApres==='function') window.pdLierApres(); }catch(e){}
    try{ if(nO && typeof window.devisPlanDepot==='function' && plans[0]) window.devisPlanDepot(plans[0].id); }catch(e){}
  }
  return {nPieces:nP, nOuvrages:nO};
}

root.PlanDepot = {typeDe, ENTREES, reglages, reglagesSet, reglagesRetablir, REGL_DEFAUT, pack, unpack, traiter, lancer:traiter, afficher, etat, valider, aValider, nbPiecesAValider, basculer, propositionsDe, propositionsDepuis, FAMILLE, SUPPORT, LIBELLE, charger, version:3};
if(typeof module!=='undefined' && module.exports) module.exports = root.PlanDepot;
})(typeof window!=='undefined'?window:globalThis);
