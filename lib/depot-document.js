/*DEPOT-BEGIN*/
/* Dépôt de document, lecteur de pièce jointe, état « sans devis / sans ouvrage ».
   Point d'entrée unique : window.depotDocument
     ouvrir(opts)        clic sur « + Document » : explorateur de fichiers du système, puis fenêtre de dépôt
     lire(source)        lecteur intégré (fichier local, id de document, ref de stockage, {planId})
     etat(ligne)         état d'un document : {applicable, devis, ouvrages, sansDevis, sansOuvrage, titre}
     marqueur(ligne)     petit marqueur « ! » rouge pastel à poser dans la ligne du tableau (chaîne HTML, vide si tout va bien)
     legende()           légende à poser au-dessus du tableau (chaîne HTML)
     boutonLire(id)      bouton « Lire le document » de la fiche
     pourquoi(ids)       explication en français simple quand « Créer des pièces… » ne peut pas agir
   Aucune dépendance de build : JavaScript simple, pas de CDN. */
(function(){
 'use strict';
 var W0=window;
 var T=function(s){ try{ return W0.dimT?W0.dimT(s):s; }catch(_){ return s; } };
 var E=function(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
 var S=function(){ return (typeof state!=='undefined'&&state)?state:{}; };
 var AR=function(){ try{ return !!(W0.dimLang&&W0.dimLang()==='ar'); }catch(_){ return false; } };
 var nk=function(s){ return String(s==null?'':s).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim(); };
 function toast(m){ try{ if(typeof clipToast==='function') clipToast(m); }catch(_){ } }
 function alerte(m){ try{ if(typeof miniAlert==='function') miniAlert(m); else alert(m); }catch(_){ } }
 function rafraichir(){ try{ if(typeof W0.pjDbRender==='function') W0.pjDbRender(); else if(typeof dbRender==='function') dbRender(); }catch(_){ } }
 function persistir(){ try{ if(typeof persist==='function') persist(); }catch(_){ } }
 function ext(nom){ var m=/\.([A-Za-z0-9]+)$/.exec(String(nom||'')); return m?m[1].toLowerCase():''; }
 function fmtEuro(n){ n=+n; if(!isFinite(n)) return ''; try{ return n.toLocaleString('fr-FR',{maximumFractionDigits:0})+' €'; }catch(_){ return Math.round(n)+' €'; } }
 function fmtDate(d){ if(!d) return ''; var m=/^(\d{4})-(\d{2})-(\d{2})/.exec(d); return m?(m[3]+'/'+m[2]+'/'+m[1]):String(d); }
 var CORPS_CODE={CEA:'Architecture',GO:'Structure',CC:'Clos et couvert',CET:'CET'};
 var ICO={
  fermer:'<path d="M6 6l12 12M18 6L6 18"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  moins:'<path d="M5 12h14"/>',
  ajuster:'<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  tourner:'<path d="M20 12a8 8 0 1 1-2.5-5.8"/><path d="M20 4v5h-5"/>',
  haut:'<path d="M6 15l6-6 6 6"/>',
  bas:'<path d="M6 9l6 6 6-6"/>',
  loupe:'<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
  telecharger:'<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  plein:'<path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/>',
  oeilnon:'',
  fleche:'<path d="M9 6l6 6-6 6"/>'
 };
 function svg(n,sz){ return '<svg viewBox="0 0 24 24" width="'+(sz||22)+'" height="'+(sz||22)+'" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+(ICO[n]||'')+'</svg>'; }

 /* ====================================================================
    DONNÉES : corps d'état, lots, types, devis
    ==================================================================== */
 function lotsApi(){ return W0.lotsApi||null; }
 function corpsListe(){ var A=lotsApi(); var F=(A&&A.FAM)?A.FAM:[['CEA','Gestion des CEA','Corps d’état architecturaux','🎨'],['GO','Gestion du GO','Gros œuvre / Structure','🏗️'],['CC','Gestion du clos et couvert','Clos et couvert','🏠'],['CET','Gestion des CET','Corps d’état techniques','⚙️']]; return F.map(function(f){ return {code:f[0],nom:f[2]||f[1],court:f[0],icone:f[3]||''}; }); }
 function lotsDeCorps(code){ var A=lotsApi(), L=[]; try{ L=A?A.ensure():[]; }catch(_){ L=[]; } return L.filter(function(l){ var f=l.famille||(A&&A.famOf?A.famOf(l.nom):''); return f===code; }); }
 var PLAN_RX=/^(plan|coupe|d[ée]tail|synoptique|sch[ée]ma|perspective|[ée]l[ée]vation|fa[cç]ade)\b/i;
 function estTypePlan(t){ return !!t&&PLAN_RX.test(String(t).trim()); }
 /* le type PLAN : le seul qui s'affiche dans l'espace graphique ; les autres types ouvrent la visionneuse de documents */
 var TYPE_PLAN='Plan', TYPE_AUTRE='Autre';
 var TYPES_BASE=['Plan','Note de calcul','Synoptique','Tableau','Document technique','Devis','Planning','Photo','Compte rendu','PV de réception','Autre'];
 var LIB_TYPE={'Document technique':'Document technique (CCTP)'};
 function libType(t){ return LIB_TYPE[t]||t; }
 /* types ajoutés par l'utilisateur : rangés dans l'état du projet (donc en base avec le reste), jamais dans le navigateur */
 function typesUtil(){ var s=S(); if(!Array.isArray(s.typesDocUtil)) s.typesDocUtil=[]; return s.typesDocUtil; }
 function typesListe(){ var out=[], vus={}; var add=function(t){ var k=nk(t); if(k&&!vus[k]){ vus[k]=1; out.push(t); } };
  TYPES_BASE.slice(0,-1).forEach(add); typesUtil().forEach(add); add(TYPE_AUTRE); return out; }
 function typeExiste(nom){ var k=nk(nom); if(k==='cctp') return 'Document technique'; return typesListe().filter(function(x){ return nk(x)===k||nk(libType(x))===k; })[0]||''; }
 function ajouterType(nom){
  nom=String(nom==null?'':nom).replace(/\s+/g,' ').trim();
  if(nom.length<2) return {ok:false,raison:'Le nom du type est trop court (2 lettres au moins).'};
  if(nom.length>60) return {ok:false,raison:'Le nom du type est trop long (60 lettres au plus).'};
  var ex=typeExiste(nom); if(ex) return {ok:false,doublon:true,type:ex,raison:'Ce type existe déjà : « '+libType(ex)+' ». Choisissez-le dans la liste.'};
  typesUtil().push(nom); persistir(); injecterTypes();
  return {ok:true,doublon:false,type:nom}; }
 /* les types ajoutés sont aussi proposés dans les listes de types déjà présentes dans l'application */
 function injecterTypes(){
  try{ var U=typesUtil(); if(!U.length) return;
   var A=lotsApi(); if(A&&A.TYPES) Object.keys(A.TYPES).forEach(function(c){ var L=A.TYPES[c]; if(!Array.isArray(L)) return; U.forEach(function(t){ if(!L.some(function(x){ return nk(x)===nk(t); })) L.push(t); }); });
   if(typeof GED_TYPES!=='undefined'&&Array.isArray(GED_TYPES)) U.forEach(function(t){ if(!GED_TYPES.some(function(x){ return nk(x)===nk(t); })) GED_TYPES.push(t); }); }catch(_){ } }
 function typesMaquette(){ var M=W0.IFC_TYPES_MAQUETTE; return Array.isArray(M)&&M.length?M.slice():['Maquette IFC','Maquette DWFX','Autre maquette']; }
 /* un document est « classé » quand son type a été choisi par l'utilisateur (ou fait partie de la liste officielle) ; sinon il va dans « À classer » */
 function typeDe(r){ if(!r) return ''; var g=r._g||r; return String(r.docType||g.type||g.docType||''); }
 function estClasse(r){ if(!r) return true; var g=r._g||r; if(r.planning||g.planning||r.auto||g.auto||r.snapSrc||g.snapSrc||r.contenuHtml||g.contenuHtml||r.ouvrageTaskId||g.ouvrageTaskId||r.ifcImport||g.ifcImport) return true; if(r.typeChoisi||g.typeChoisi) return true; var t=typeDe(r); if((r.planId||g.planId)&&estTypePlan(t)) return true; if(!t) return false; if(/^Maquette\b/i.test(t)) return true; return !!typeExiste(t); }
 /* proposition de type d'après le nom : jamais appliquée sans validation de l'utilisateur */
 function typeProbable(nom,typeActuel,fichier){
  var n=nk(String(nom||'')+' '+String(typeActuel||'')), x=ext(fichier||nom||'');
  if(/\b(note de calcul|notes de calcul|ndc|calcul|dimensionnement)\b/.test(n)) return 'Note de calcul';
  if(/\b(cctp|ccap|cctg|descriptif|notice|memoire technique)\b/.test(n)) return 'Document technique';
  if(/\b(devis|dpgf|bpu|dqe|offre)\b/.test(n)) return 'Devis';
  if(/\b(pv|reception|opr|reserves)\b/.test(n)) return 'PV de réception';
  if(/\b(compte rendu|cr|reunion)\b/.test(n)) return 'Compte rendu';
  if(/\b(planning|calendrier|gantt)\b/.test(n)) return 'Planning';
  if(/\b(synoptique|schema de principe)\b/.test(n)) return 'Synoptique';
  if(/\b(tableau|bordereau|quantitatif)\b/.test(n)||/^(xlsx?|csv|ods)$/.test(x)) return 'Tableau';
  if(/\b(plan|niveau|rdc|r\+\d|r-\d|etage|coupe|facade|reperage|implantation|coffrage|ferraillage|fondations?)\b/.test(n)||/^(dxf|dwg)$/.test(x)) return 'Plan';
  if(/\bphoto\b/.test(n)||/^(jpe?g|heic|heif)$/.test(x)) return 'Photo';
  return ''; }

 function devisTous(){ var L=[]; try{ L=(typeof finAll==='function'?finAll():(S().finDocs||[])).filter(function(d){ return d&&d.type==='devis'&&(typeof finVisible!=='function'||finVisible(d)); }); }catch(_){ L=[]; } return L; }
 function montantDevis(d){ var m=+d.montant; if(m>0) return m; var s=0; (d.lignes||[]).forEach(function(l){ var x=+String(l.montant==null?'':l.montant).replace(',','.'); if(!(x>0)){ var q=+String(l.qte==null?'':l.qte).replace(',','.'), p=+String(l.pu==null?'':l.pu).replace(',','.'); x=(q>0&&p>0)?q*p:0; } s+=x; }); return s; }
 function lotsDuDevis(d){ var out=[], ajoute=function(x){ if(x&&out.indexOf(x)<0) out.push(x); }; ajoute(d.lot); try{ var L=(S().entrepriseLots||{})[d.societe]; if(Array.isArray(L)) L.forEach(ajoute); }catch(_){ } (d.lignes||[]).forEach(function(l){ ajoute(l.lot); }); return out; }
 function devisPourLots(lotsSel,code){
  var all=devisTous(), sel=(lotsSel||[]).map(nk), codeLots=code?lotsDeCorps(code).map(function(l){ return nk(l.nom); }):[];
  return all.filter(function(d){ var L=lotsDuDevis(d).map(nk); if(!L.length) return true; if(sel.length) return L.some(function(x){ return sel.indexOf(x)>=0; }); if(codeLots.length) return L.some(function(x){ return codeLots.indexOf(x)>=0; }); return true; }); }
 /* documents auxquels un devis est déjà associé */
 function docsDuDevis(did){ var out=[]; try{ (S().ged||[]).forEach(function(g){ if(Array.isArray(g.devisIds)&&g.devisIds.indexOf(did)>=0) out.push(g.nom||g.id); }); (S().documents||[]).forEach(function(g){ if(Array.isArray(g.devisIds)&&g.devisIds.indexOf(did)>=0) out.push(g.nom||g.id); }); }catch(_){ } return out; }

 /* ====================================================================
    ÉTAT D'UN DOCUMENT : sans devis, sans ouvrage
    ==================================================================== */
 function ligneBrute(x){
  if(!x) return null; if(typeof x==='object') return x;
  var s=S(), g=(s.ged||[]).filter(function(q){ return q.id===x; })[0]; if(g) return {id:g.id,ged:true,_g:g,docType:g.type,nom:g.nom};
  var d=(s.documents||[]).filter(function(q){ return q.id===x; })[0]; return d?Object.assign({},d,{ged:false,_d:d}):null; }
 function planDe(l){ var s=S(), g=l.ged?(l._g||null):null; if(!g){ var d0=l._d||l; if(d0&&d0.planId) return (s.plans||[]).filter(function(p){ return p.id===d0.planId; })[0]||null; return null; } try{ if(typeof gedPlanOf==='function') return gedPlanOf(g)||null; }catch(_){ } return g.planId?((s.plans||[]).filter(function(p){ return p.id===g.planId; })[0]||null):null; }
 function natureLigne(l){ var t=l.docType||(l._g&&l._g.type)||''; var g=l._g; if(g&&/^Maquette\b/i.test(g.type||'')) return 'maquette'; if(/^Maquette\b/i.test(t)) return 'maquette'; if(planDe(l)) return 'plan'; if(estTypePlan(t)) return 'plan'; return 'autre'; }
 function etat(x){
  var l=ligneBrute(x), r={applicable:false,devis:0,ouvrages:0,sansDevis:false,sansOuvrage:false,titre:'',nature:'autre'};
  if(!l) return r;
  try{
   var nat=natureLigne(l); r.nature=nat; if(nat==='autre') return r;
   var s=S(), g=l._g||l._d||{}, pl=planDe(l), ids={};
   if(Array.isArray(g.devisIds)) g.devisIds.forEach(function(i){ ids[i]=1; });
   if(pl&&Array.isArray(pl.devisIds)) pl.devisIds.forEach(function(i){ ids[i]=1; });
   var tids={};
   (s.tasks||[]).forEach(function(t){ if(!t) return; if(pl&&t.pos&&t.pos.planId===pl.id) tids[t.id]=1; else if(nat==='maquette'&&g.ifcImport&&t.ifcImport===g.ifcImport) tids[t.id]=1; });
   devisTous().forEach(function(d){ (d.lignes||[]).forEach(function(li){ (li.liens||[]).forEach(function(k){ if(k&&tids[k.tid]) ids[d.id]=1; }); }); });
   r.devis=Object.keys(ids).length; r.ouvrages=Object.keys(tids).length; r.applicable=true; r.sansDevis=!r.devis; r.sansOuvrage=!r.ouvrages;
   r.titre=(r.sansDevis&&r.sansOuvrage)?T('Aucun devis associé et aucun ouvrage associé'):(r.sansDevis?T('Aucun devis associé'):(r.sansOuvrage?T('Aucun ouvrage associé'):''));
  }catch(e){ console.error(e); }
  return r; }
 function marqueur(x){
  var e=etat(x); if(!e.applicable||(!e.sansDevis&&!e.sansOuvrage)) return '';
  return '<span class="dpm" role="img" tabindex="0" data-dpm="1" title="'+E(e.titre)+'" aria-label="'+E(e.titre)+'"><b aria-hidden="true">!</b></span>'; }
 function legende(){ return '<p class="dpl" data-dpl="1"><span class="dpm dpmL" aria-hidden="true"><b>!</b></span><span>'+E(T('Document sans ouvrage associé ou sans devis'))+'</span></p>'; }

 /* ====================================================================
    STYLES
    ==================================================================== */
 var CSS=[
 '.dpm{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;margin-inline-end:6px;border-radius:50%;background:#F7C9C4;color:#7A1F16;font:700 12px/1 system-ui,sans-serif;vertical-align:middle;flex:0 0 auto;cursor:help}',
 '.dpm b{font-weight:800}',
 ':root[data-theme="sombre"] .dpm{background:#5B2823;color:#FFD4CE;outline:1px solid #E4796F}',
 ':root[data-theme="blanc"] .dpm{background:#F7C9C4;color:#7A1F16;outline:1px solid #B4432D}',
 '.dpl{display:flex;align-items:center;gap:8px;margin:6px 0;font-size:12.5px;color:var(--ds-ink-soft,#5f6a66)}',
 '.dpl .dpm{cursor:default;margin:0}',
 '#dpwRoot,#dpvRoot{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;font-family:var(--ds-font,system-ui,sans-serif);color:var(--ds-ink,#16232B)}',
 '#dpwRoot{z-index:9500;background:rgba(0,0,0,.45);padding:12px;padding-top:max(12px,env(safe-area-inset-top));padding-bottom:max(12px,env(safe-area-inset-bottom))}',
 '#dpvRoot{z-index:99000;background:var(--ds-bg,#fff);align-items:stretch;justify-content:stretch}',
 '#dpwRoot *,#dpvRoot *{box-sizing:border-box}',
 '.dpw{width:min(1100px,100%);max-height:100%;display:flex;flex-direction:column;background:var(--ds-bg,#fff);color:var(--ds-ink,#16232B);border:1.5px solid var(--ds-line,#DAD8D1);border-radius:12px;font-size:13px;overflow:hidden}',
 '.dpwH{display:flex;align-items:center;gap:8px;padding:8px 12px;border-bottom:1px solid var(--ds-line,#DAD8D1);min-height:48px}',
 '.dpwH h2{margin:0;font:700 15px/1.2 var(--ds-font-title,system-ui,sans-serif);flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
 '.dpwH small{color:var(--ds-ink-soft,#5f6a66);font-size:12px}',
 '.dpI{appearance:none;-webkit-appearance:none;border:0;background:transparent;color:inherit;min-width:44px;min-height:44px;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:0 8px;cursor:pointer;font:inherit;border-radius:8px}',
 '.dpI:hover{background:rgba(255,196,0,.18)}',
 '.dpI[aria-disabled="true"]{opacity:.45}',
 '.dpwBar{display:flex;align-items:center;justify-content:flex-end;gap:4px;padding:2px 8px;border-bottom:1px solid var(--ds-line,#DAD8D1);min-height:44px;flex-wrap:wrap}',
 '.dpwBody{display:grid;grid-template-columns:190px minmax(180px,1fr) minmax(240px,1.3fr);min-height:0;flex:1;overflow:hidden}',
 '.dpwCol{display:flex;flex-direction:column;min-height:0;min-width:0;border-inline-end:1px solid var(--ds-line,#DAD8D1)}',
 '.dpwCol:last-child{border-inline-end:0}',
 '#dpwRoot section.dpwCol{border-top:0!important;border-bottom:0!important;border-inline-start:0!important;box-shadow:none!important;border-radius:0!important;background:transparent!important;margin:0!important}',
 '.dpwCol>h3{margin:0;padding:8px 12px;font:600 12px/1.2 var(--ds-font,system-ui,sans-serif);color:var(--ds-ink-soft,#5f6a66);text-transform:uppercase;letter-spacing:.04em}',
 '.dpwList{overflow:auto;flex:1;min-height:0;padding:0 4px 8px;border:0!important;outline:0;background:transparent!important;box-shadow:none!important}',
 '#dpwRoot .dpwIt,#dpwRoot .dpI,#dpvRoot .dpI{border:0!important;box-shadow:none!important;background:transparent;border-radius:6px}',
 '#dpwRoot .dpwIt:hover,#dpwRoot .dpI:hover,#dpvRoot .dpI:hover{background:rgba(255,196,0,.18)}',
 '#dpwRoot .dpwIt.on{background:rgba(255,196,0,.32)}',
 '#dpwRoot .dpwIt:focus-visible,#dpwRoot .dpI:focus-visible,#dpvRoot .dpI:focus-visible{outline:2px solid var(--ds-focus,#16232B);outline-offset:-2px}',
 '.dpwIt{display:flex;align-items:center;gap:8px;width:100%;min-height:36px;padding:4px 8px;border:0;background:transparent;color:inherit;text-align:start;font:inherit;cursor:pointer;border-radius:6px}',
 '.dpwIt:hover{background:rgba(255,196,0,.14)}',
 '.dpwIt.on{background:rgba(255,196,0,.32);font-weight:600}',
 '.dpwIt .dpTx{flex:1;min-width:0;overflow-wrap:anywhere}',
 '.dpwIt .dpSub{display:block;font-size:11.5px;color:var(--ds-ink-soft,#5f6a66);font-weight:400}',
 '.dpwIt input[type=checkbox]{width:18px;height:18px;flex:0 0 auto;accent-color:#FFC400}',
 '.dpwIt .dpAmt{font-variant-numeric:tabular-nums;white-space:nowrap;font-size:12px}',
 '.dpTag{font-size:11px;padding:1px 6px;border-radius:999px;background:rgba(255,196,0,.28);white-space:nowrap}',
 '.dpwEmpty{padding:12px;color:var(--ds-ink-soft,#5f6a66);font-size:12.5px}',
 '.dpwF{display:grid;grid-template-columns:minmax(120px,170px) 1fr;gap:6px 10px;align-items:center;padding:8px 12px;border-top:1px solid var(--ds-line,#DAD8D1)}',
 '.dpwF label{font-size:12.5px;color:var(--ds-ink-soft,#5f6a66)}',
 '.dpwF input[type=text],.dpwF select{width:100%;min-height:36px;padding:4px 8px;border:1px solid var(--ds-line,#DAD8D1);border-radius:6px;background:transparent;color:inherit;font:inherit}',
 '.dpwF select option{color:#16232B;background:#fff}',
 '.dpwFoot{display:flex;align-items:center;gap:12px;padding:8px 12px;border-top:1px solid var(--ds-line,#DAD8D1);flex-wrap:wrap}',
 '.dpwChk{display:flex;align-items:center;gap:8px;min-height:44px;flex:1;min-width:200px;cursor:pointer}',
 '.dpwChk input{width:20px;height:20px;accent-color:#FFC400;flex:0 0 auto}',
 '.dpwChk.off{opacity:.55}',
 '.dpwBtns{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;flex:0 1 420px;min-width:260px}',
 '.dpBt{min-height:44px;padding:0 12px;border:1.5px solid var(--ds-line,#DAD8D1);border-radius:10px;background:transparent;color:inherit;font:600 13px var(--ds-font,system-ui,sans-serif);cursor:pointer;white-space:normal;text-align:center}',
 '.dpBt:hover{background:rgba(255,196,0,.18)}',
 '.dpBt.pri{background:#FFC400;color:#000;border-color:#FFC400}',
 '.dpwF{max-height:46vh;overflow:auto}',
 '.dpwF input[list]{width:100%;min-height:44px}',
 '.dpwChap>summary{display:flex;align-items:center;gap:8px;min-height:44px;cursor:pointer;font-size:13px;font-weight:600}',
 '.dpwChap>summary.err{color:var(--ds-danger,#B4432D)}',
 '.dpwChap textarea{width:100%;min-height:120px;max-height:30vh;padding:8px;border:1px solid var(--ds-line,#DAD8D1);border-radius:6px;background:transparent;color:inherit;font:inherit;font-size:16px;resize:vertical;box-sizing:border-box}',
 '.dpwChapAide{margin:2px 0 6px;font-size:12.5px;color:var(--ds-ink-soft,#5f6a66)}',
 '.dpMsg{padding:4px 12px;font-size:12.5px;color:var(--ds-danger,#B4432D)}',
 '@media (min-width:821px){ .dpw{height:min(720px,100%)} }',
 '@media (max-width:820px){',
 ' #dpwRoot{padding:0;align-items:stretch}',
 ' .dpw{width:100%;border-radius:0;border-width:0}',
 ' .dpwBody{grid-template-columns:1fr;overflow:auto;display:block}',
 ' .dpwCol{border-inline-end:0;border-bottom:1px solid var(--ds-line,#DAD8D1)}',
 ' .dpwList{max-height:34vh}',
 ' .dpwCol.corps .dpwList{display:flex;flex-wrap:wrap;gap:4px;max-height:none;padding:0 8px 8px}',
 ' .dpwCol.corps .dpwIt{width:auto;flex:1 1 44%;min-height:44px}',
 ' .dpwIt{min-height:44px}',
 ' .dpwF{grid-template-columns:1fr}',
 ' .dpwBtns{flex:1 1 100%;min-width:0}',
 '}',
 '.dpvTop{position:absolute;inset-block-start:0;inset-inline:0;height:44px;display:flex;align-items:center;gap:8px;padding:0 8px 0 58px;border-bottom:1px solid var(--ds-line,#DAD8D1);background:var(--ds-bg,#fff);z-index:2}',
 '.dpvTop b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px}',
 '.dpvCmd{position:absolute;inset-block:44px 0;inset-inline-start:0;width:52px;display:flex;flex-direction:column;align-items:center;gap:2px;padding:6px 0;overflow-y:auto;border-inline-end:1px solid var(--ds-line,#DAD8D1);background:var(--ds-bg,#fff);z-index:2;padding-bottom:max(6px,env(safe-area-inset-bottom))}',
 '.dpvCmd .dpI{min-width:44px;padding:0}',
 '.dpvCmd small{font-size:11px;text-align:center;line-height:1.1;color:var(--ds-ink-soft,#5f6a66);max-width:50px}',
 '.dpvX{position:absolute;inset-block-start:0;inset-inline-start:0;z-index:3;min-width:52px;min-height:44px}',
 '.dpvMain{position:absolute;inset-block:44px 0;inset-inline:52px 0;overflow:auto;background:rgba(127,127,127,.12);touch-action:pan-x pan-y;-webkit-overflow-scrolling:touch}',
 '.dpvMain.pz{overflow:hidden;touch-action:none;cursor:grab}',
 '.dpvMain.pz.drag{cursor:grabbing}',
 '.dpvPg{position:relative;margin:8px auto;background:#fff;box-shadow:0 1px 6px rgba(0,0,0,.25);width:max-content}',
 '.dpvPg canvas{display:block}',
 '.dpvHit{position:absolute;background:rgba(255,196,0,.45);outline:1px solid #C58F00;pointer-events:none}',
 '.dpvTxt{margin:0;padding:12px;font:13px/1.45 ui-monospace,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere;color:var(--ds-ink,#16232B)}',
 '.dpvMsg{max-width:520px;margin:48px auto;padding:0 16px;text-align:center;font-size:15px;line-height:1.5}',
 '.dpvMsg .dpBt{display:inline-flex;align-items:center;justify-content:center;margin-top:12px;text-decoration:none;color:inherit;padding:0 18px}',
 '.dpvQ{display:flex;align-items:center;gap:4px;padding:0 4px}',
 '.dpvQ input{width:150px;max-width:34vw;min-height:36px;padding:2px 8px;border:1px solid var(--ds-line,#DAD8D1);border-radius:6px;background:transparent;color:inherit;font:inherit}',
 '.dpvPz{position:absolute;inset:0;transform-origin:0 0;will-change:transform}',
 '.dpvPz img,.dpvPz svg{display:block;max-width:none}',
 '.dpvMedia{display:block;margin:24px auto;max-width:96%;max-height:calc(100% - 48px)}',
 '#dpAjRoot,#acRoot{position:fixed;inset:0;z-index:9700;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.45);padding:12px;padding-top:max(12px,env(safe-area-inset-top));padding-bottom:max(12px,env(safe-area-inset-bottom));font-family:var(--ds-font,system-ui,sans-serif);color:var(--ds-ink,#16232B)}',
 '#acRoot{z-index:9600}',
 '#dpAjRoot *,#acRoot *{box-sizing:border-box}',
 '.dpCard{width:min(460px,100%);height:auto!important;max-height:100%;overflow:auto}',
 '.dpAjB{display:flex;flex-direction:column;gap:8px;padding:12px}',
 '.dpAjB label{font-size:13px;color:var(--ds-ink-soft,#5f6a66)}',
 '.dpAjB input[type=text],.dpAjB select{width:100%;min-height:44px;padding:4px 10px;border:1px solid var(--ds-line,#DAD8D1);border-radius:8px;background:transparent;color:inherit;font:inherit;font-size:16px}',
 '.dpAjB select option{color:#16232B;background:#fff}',
 '.dpAjB .dpMsg{padding:0;min-height:18px}',
 '.dpFix{margin:0;font-size:13px;color:var(--ds-ink,#16232B)}',
 '.dpNote{grid-column:1/-1;margin:0;display:flex;flex-direction:column;gap:4px;font-size:12.5px;color:var(--ds-ink-soft,#5f6a66)}',
 '.dpNote[hidden]{display:none}',
 '.dpPg{display:inline-flex;align-items:center;gap:4px;font-size:12px;color:var(--ds-ink-soft,#5f6a66)}',
 '.dpLk{appearance:none;border:0;background:transparent;color:inherit;text-decoration:underline;font:inherit;cursor:pointer;min-height:44px;padding:0 6px}',
 '.acG{margin:8px 0;border:1.5px solid var(--ds-accent,#FFC400);border-radius:12px;background:transparent;color:var(--ds-ink,#16232B)}',
 '.acGH,.acSH{display:flex;align-items:center;gap:4px}',
 '.acT{appearance:none;-webkit-appearance:none;flex:1;min-width:0;display:flex;align-items:center;gap:8px;min-height:48px;padding:0 12px;border:0;background:transparent;color:inherit;font:600 15px var(--ds-font,system-ui,sans-serif);text-align:start;cursor:pointer;border-radius:10px}',
 '.acT:hover{background:rgba(255,196,0,.14)}',
 '.acT:focus-visible,.acNom:focus-visible,.dpLk:focus-visible{outline:2px solid var(--ds-focus,#16232B);outline-offset:-2px}',
 '.acArw{flex:0 0 auto;transition:transform .12s}',
 '.acT[aria-expanded="true"] .acArw{transform:rotate(90deg)}',
 '.acTx{flex:1;min-width:0;overflow-wrap:anywhere}',
 '.acN{flex:0 0 auto;min-width:26px;padding:1px 8px;border-radius:999px;background:rgba(255,196,0,.35);font:700 12px var(--ds-font,system-ui,sans-serif);text-align:center}',
 '.acBody{padding:0 8px 8px}',
 '.acBody[hidden],.acRows[hidden]{display:none}',
 '.acAide{margin:0 4px 8px;font-size:12.5px;color:var(--ds-ink-soft,#5f6a66)}',
 '.acBar{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:0 4px 8px}',
 '.acBar .dpBt{padding:0 8px}',
 '.acBar .dpBt[aria-disabled="true"]{opacity:.5}',
 '.acS{border-top:1px solid var(--ds-line,#DAD8D1)}',
 '.acC{display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;cursor:pointer;flex:0 0 auto}',
 '.acC input{width:20px;height:20px;accent-color:#FFC400}',
 '.acRows{padding:0 0 4px}',
 '.acR{display:grid;grid-template-columns:44px minmax(0,1fr) auto;align-items:center;gap:4px 8px;padding:2px 4px;border-top:1px solid rgba(127,127,127,.18)}',
 '.acM{display:flex;flex-direction:column;min-width:0}',
 '.acNom{appearance:none;border:0;background:transparent;color:inherit;font:600 14px var(--ds-font,system-ui,sans-serif);text-align:start;cursor:pointer;min-height:44px;padding:0 4px;overflow-wrap:anywhere;border-radius:6px}',
 '.acSub{font-size:12px;color:var(--ds-ink-soft,#5f6a66);overflow-wrap:anywhere;padding:0 4px 4px}',
 '.acB{white-space:nowrap}',
 '@media (max-width:620px){ .acR{grid-template-columns:44px minmax(0,1fr)} .acB{grid-column:2;justify-self:stretch} .acBar{grid-template-columns:1fr} }',
 '#pjDb .acG button,.acG button{box-shadow:none!important;text-transform:none!important;letter-spacing:0!important;font-family:var(--ds-font,system-ui,sans-serif)!important}',
 '#pjDb .acG .acT,#pjDb .acG .acNom,#pjDb .acG .dpLk{background:transparent!important;color:var(--ds-ink,#16232B)!important;border:0!important;width:auto;height:auto}',
 '#pjDb .acG .acT{flex:1;font-size:15px!important;font-weight:600!important}',
 '#pjDb .acG .acT:hover{background:rgba(255,196,0,.14)!important}',
 '#pjDb .acG .dpBt{background:transparent!important;color:var(--ds-ink,#16232B)!important;border:1.5px solid var(--ds-line,#DAD8D1)!important;min-height:44px;width:auto;border-radius:10px}',
 '#pjDb .acG .dpBt.pri{background:#FFC400!important;color:#000!important;border-color:#FFC400!important}',
 '#pjDb .acG .dpBt:hover{background:rgba(255,196,0,.18)!important}',
 '#pjDb .acG .dpBt.pri:hover{background:#FFD23F!important}',
 '#pjDb .acG .dpBt[aria-disabled="true"]{opacity:.5}',
 '#pjDb .acG .acN{background:rgba(255,196,0,.35)!important;color:var(--ds-ink,#16232B)!important;border:0!important}',
 '@media (max-width:820px){ .dpvQ input{width:110px} }'
 ].join('\n');
 function injecterCss(){ if(document.getElementById('dpCss')) return; var s=document.createElement('style'); s.id='dpCss'; s.textContent=CSS; (document.head||document.documentElement).appendChild(s); }

 /* ====================================================================
    LECTEUR DE PIÈCE JOINTE
    ==================================================================== */
 var V=null;
 var MIME_IMG=/^(png|jpe?g|gif|webp|bmp|svg|avif)$/, EXT_TXT=/^(txt|csv|tsv|json|md|xml|log|ini|yml|yaml|html?)$/, EXT_OFF=/^(docx?|xlsx?|pptx?|odt|ods|odp|rtf|dotx?|xlsm)$/, EXT_MED=/^(mp4|webm|mov|m4v|ogv|mp3|ogg|wav|m4a|aac)$/, EXT_MAQ=/^(ifc|dwfx)$/;
 function typeLecture(nom,mime){
  var x=ext(nom), m=String(mime||'');
  if(x==='pdf'||/pdf/i.test(m)) return 'pdf';
  if(MIME_IMG.test(x)||/^image\//.test(m)) return 'image';
  if(x==='dxf') return 'dxf';
  if(EXT_MAQ.test(x)) return 'maquette';
  if(/^(dwg|dwf|heic|heif|tif|tiff)$/.test(x)) return 'nonaff';
  if(EXT_TXT.test(x)||/^text\//.test(m)) return 'texte';
  if(EXT_MED.test(x)||/^(video|audio)\//.test(m)) return /^audio\//.test(m)||/^(mp3|ogg|wav|m4a|aac)$/.test(x)?'audio':'video';
  if(EXT_OFF.test(x)) return 'office';
  return 'inconnu'; }

 function fetchRef(ref){
  var CNX='Le fichier n’a pas pu être récupéré : la connexion est coupée ou instable. Réessayez quand elle sera revenue.';
  return new Promise(function(res,rej){
   if(!ref){ rej(erreurFr('Aucun fichier sur cette ligne.')); return; }
   var rcnx=function(e){ rej(erreurFr(/Failed to fetch|NetworkError|Load failed|network/i.test(String(e&&e.message||''))||(typeof navigator!=='undefined'&&navigator.onLine===false)?CNX:'Le fichier n’a pas pu être relu : il est abîmé ou n’est plus lisible sur cet appareil.')); };
   if(typeof ref==='string'){ fetch(ref).then(function(r){ return r.blob(); }).then(res,rcnx); return; }
   if(ref.data){ fetch(ref.data).then(function(r){ return r.blob(); }).then(function(b){ res(ref.type&&!b.type?new Blob([b],{type:ref.type}):b); },rcnx); return; }
   /* stockage par morceaux (fichiers volumineux) : le moteur dédié, s'il est présent, sait relire un manifeste */
   if(ref.manifeste||ref.manifest||ref.morceaux||ref.chunks){ var G=W0.GrosFichiers||W0.pgGrosFichiers; var f=G&&(G.lire||G.lireBlob||G.read); if(f){ Promise.resolve(f.call(G,ref)).then(function(b){ res(b); },rcnx); return; } rej(erreurFr('Ce fichier volumineux est stocké par morceaux et ne peut pas être relu ici.')); return; }
   if(ref.id&&W0.PILOTAGE_BLOBS){ W0.PILOTAGE_BLOBS.fetch(ref.id).then(function(o){ if(!o||!o.ok){ rej(erreurFr('Le fichier n’est plus disponible dans le stockage du projet : il a peut-être été supprimé. Déposez-le de nouveau.')); return; } return o.blob(); }).then(function(b){ if(b) res(ref.type&&!b.type?new Blob([b],{type:ref.type}):b); },rcnx); return; }
   if(ref.id&&W0.pgAccueilLocalGet){ Promise.resolve(W0.pgAccueilLocalGet(ref)).then(res,rcnx); return; }
   rej(erreurFr('Ce fichier est enregistré en ligne : il ne peut pas être relu hors connexion sur cet appareil.')); }); }
 /* source → {blob, nom, type} */
 function resoudre(src){
  return new Promise(function(res,rej){
   if(!src){ rej(erreurFr('Aucun document à lire.')); return; }
   if(typeof Blob!=='undefined'&&src instanceof Blob){ res({blob:src,nom:src.name||'document',type:src.type||''}); return; }
   if(src.file&&typeof Blob!=='undefined'&&src.file instanceof Blob){ res({blob:src.file,nom:src.file.name||src.nom||'document',type:src.file.type||''}); return; }
   var s=S();
   if(src.planId&&!src.ref){ var p0=(s.plans||[]).filter(function(p){ return p.id===src.planId; })[0]; if(p0){ var g0=(s.ged||[]).filter(function(g){ return g.planId===p0.id; })[0]; if(g0&&(g0.original||g0.fichier)) return resoudre({ref:g0.original||g0.fichier,nom:g0.nom}).then(res,rej); var u0=typeof planSrc==='function'?planSrc(p0):p0.src; if(u0){ fetchRef(u0).then(function(b){ res({blob:b,nom:(p0.nom||'plan')+'.'+(/png/.test(b.type)?'png':'jpg'),type:b.type}); },rej); return; } } rej(erreurFr('Ce plan n’a pas d’image lisible : aucun fichier n’est associé à cette ligne.')); return; }
   if(src.ref){ var nom=src.nom||src.ref.name||'document'; fetchRef(src.ref).then(function(b){ res({blob:b,nom:src.ref.name||nom,type:b.type||src.ref.type||''}); },function(e){ rej(e); }); return; }
   var id=typeof src==='string'?src:src.id;
   var g=(s.ged||[]).filter(function(q){ return q.id===id; })[0], d=(s.documents||[]).filter(function(q){ return q.id===id; })[0];
   if(g){ var ref=g.original||g.fichier; if(ref) return resoudre({ref:ref,nom:g.nom}).then(res,rej); if(g.planId) return resoudre({planId:g.planId}).then(res,rej); rej(erreurFr('Aucun fichier sur cette ligne.')); return; }
   if(d){ var r2=d.fichierRef; if(r2&&typeof r2==='object') return resoudre({ref:r2,nom:d.fichier||d.nom}).then(res,rej); if(d.contenuHtml){ res({blob:new Blob([d.contenuHtml],{type:'text/html'}),nom:(d.nom||'document')+'.html',type:'text/html'}); return; } rej(erreurFr('Aucun fichier sur cette ligne.')); return; }
   rej(erreurFr('Ce document est introuvable : il a peut-être été supprimé.')); }); }

 function fermerLecteur(){ if(!V) return; try{ V.nettoyer&&V.nettoyer(); }catch(_){ } try{ document.removeEventListener('keydown',V.clavier,true); }catch(_){ } if(V.url){ try{ URL.revokeObjectURL(V.url); }catch(_){ } } if(V.root&&V.root.parentNode) V.root.parentNode.removeChild(V.root); var back=V.retour; V=null; if(back&&back.focus){ try{ back.focus(); }catch(_){ } } }
 function btnCmd(a,ico,lib,extra){ return '<button type="button" class="dpI" data-vc="'+a+'" aria-label="'+E(T(lib))+'" title="'+E(T(lib))+'"'+(extra||'')+'>'+svg(ico)+'</button>'; }
 function lire(src,opts){
  injecterCss(); if(V) fermerLecteur(); opts=opts||{};
  var root=document.createElement('div'); root.id='dpvRoot'; root.setAttribute('role','dialog'); root.setAttribute('aria-modal','true'); root.setAttribute('aria-label',T('Lecteur de document'));
  root.innerHTML='<div class="dpvTop"><b id="dpvNom">'+E(T('Lecture du document'))+'</b><span id="dpvOut"></span></div><button type="button" class="dpI dpvX" data-vc="fermer" aria-label="'+E(T('Fermer le lecteur'))+'" title="'+E(T('Fermer (Échap)'))+'">'+svg('fermer')+'</button><div class="dpvCmd" id="dpvCmd"></div><div class="dpvMain" id="dpvMain" tabindex="0"><p class="dpvMsg" role="status">'+E(T('Ouverture du document…'))+'</p></div>';
  document.body.appendChild(root);
  V={root:root,retour:document.activeElement,url:null,clavier:null,etat:{},tapis:null};
  V.clavier=function(e){ if(!V) return; if(e.key==='Escape'){ var t=e.target; if(t&&t.tagName==='INPUT'&&t.value&&t.dataset.vq){ t.value=''; V.cherche&&V.cherche(''); e.stopPropagation(); return; } e.stopPropagation(); e.preventDefault(); fermerLecteur(); return; }
   if(V.touche) V.touche(e); };
  document.addEventListener('keydown',V.clavier,true);
  root.addEventListener('click',function(e){ var b=e.target.closest&&e.target.closest('[data-vc]'); if(!b||!V) return; var a=b.dataset.vc; if(a==='fermer'){ fermerLecteur(); return; } if(a==='plein'){ var el=root; try{ if(document.fullscreenElement){ document.exitFullscreen(); } else if(el.requestFullscreen){ el.requestFullscreen(); } else toast(T('Le plein écran n’est pas disponible sur cet appareil. Le lecteur occupe déjà tout l’écran.')); }catch(_){ } return; } if(V.cmd) V.cmd(a,b); });
  var xb=root.querySelector('.dpvX'); if(xb) try{ xb.focus(); }catch(_){ }
  resoudre(src).then(function(r){ if(!V||V.root!==root) return; ouvrirContenu(r,opts); },function(e){ if(!V||V.root!==root) return; message(T(messageLecture(e)),null); });
  return true; }
 function messageLecture(e){ var m=String(e&&e.message||''); if(e&&e.fr) return m; if(/Failed to fetch|NetworkError|Load failed|network/i.test(m)||(typeof navigator!=='undefined'&&navigator.onLine===false)) return 'Le fichier n’a pas pu être récupéré : la connexion est coupée ou instable. Réessayez quand elle sera revenue.'; return 'Ce fichier n’a pas pu être ouvert. Il est peut-être abîmé ou n’est plus disponible : déposez-le de nouveau.'; }
 function message(txt,tel){ var m=V&&V.root.querySelector('#dpvMain'); if(!m) return; m.className='dpvMain'; m.innerHTML='<div class="dpvMsg" role="status"><p>'+E(txt)+'</p>'+(tel?'<a class="dpBt" id="dpvDl" role="button">'+E(T('Télécharger le fichier'))+'</a>':'')+'</div>'; if(tel){ var a=m.querySelector('#dpvDl'); a.href=tel.url; a.download=tel.nom; } cmdsMini(tel); }
 function cmdsMini(tel){ var c=V&&V.root.querySelector('#dpvCmd'); if(!c) return; c.innerHTML=btnCmd('plein','plein','Plein écran')+(tel?'<a class="dpI" href="'+E(tel.url)+'" download="'+E(tel.nom)+'" aria-label="'+E(T('Télécharger'))+'" title="'+E(T('Télécharger'))+'">'+svg('telecharger')+'</a>':''); V.cmd=null; V.touche=null; }
 function ouvrirContenu(r,opts){
  var nom=r.nom||'document', tp=typeLecture(nom,r.type), nm=V.root.querySelector('#dpvNom'); if(nm) nm.textContent=nom;
  V.url=URL.createObjectURL(r.blob); var tel={url:V.url,nom:nom};
  var dl=V.root.querySelector('#dpvOut'); if(dl) dl.innerHTML='';
  V.type=tp;
  if(tp==='pdf') return lirePdf(r,tel,opts);
  if(tp==='image') return lireImage(r,tel);
  if(tp==='dxf') return lireDxf(r,tel);
  if(tp==='texte') return lireTexte(r,tel);
  if(tp==='video'||tp==='audio') return lireMedia(r,tel,tp);
  if(tp==='maquette'){ var f=new File([r.blob],nom,{type:r.type||''}); fermerLecteur(); if(typeof ifcOuvrir==='function'){ ifcOuvrir(f); } else alerte(T('Le lecteur de maquette n’est pas disponible.')); return; }
  if(tp==='office'){ message(T('Ce fichier Office ne peut pas être affiché dans l’application. Téléchargez-le pour l’ouvrir avec Word, Excel ou PowerPoint.'),tel); return; }
  if(tp==='nonaff'){ var X=ext(nom).toUpperCase(); message(T('Le format '+X+' est rangé et téléchargeable, mais il ne s’affiche pas dans l’application. Déposez aussi le PDF (ou une image PNG ou JPG) du document pour pouvoir le lire ici.'),tel); return; }
  message(T('Ce format ne peut pas être affiché ici. Il est rangé et téléchargeable : utilisez le bouton Télécharger.'),tel); }

 /* ---- zoom / déplacement à la souris, au doigt (glisser, pincer) et au clavier ---- */
 function panzoom(main,tapis,larg,haut){
  var st={s:1,x:0,y:0,rot:0,w:larg,h:haut}; main.classList.add('pz');
  function appliquer(){ tapis.style.transform='translate('+st.x+'px,'+st.y+'px) scale('+st.s+') rotate('+st.rot+'deg)'; var z=V&&V.root.querySelector('[data-vz]'); if(z) z.textContent=Math.round(st.s*100)+' %'; }
  function ajuster(){ var bw=main.clientWidth, bh=main.clientHeight, w=st.w, h=st.h; if(st.rot%180){ var t=w; w=h; h=t; } var s=Math.min(bw/w,bh/h)*0.96; if(!isFinite(s)||s<=0) s=1; st.s=s; var cx=(bw-w*s)/2, cy=(bh-h*s)/2; if(st.rot===0){ st.x=cx; st.y=cy; } else { /* rotation autour du centre du tapis */ st.x=bw/2-0; st.y=bh/2-0; } centrer(); appliquer(); }
  function centrer(){ var bw=main.clientWidth, bh=main.clientHeight; var r=st.rot%360; var w=st.w*st.s, h=st.h*st.s; /* origine = coin haut gauche, rotation autour de ce coin : on recale pour centrer */ var p=boite(); st.x+= (bw-p.w)/2-p.x; st.y+=(bh-p.h)/2-p.y; }
  function boite(){ var a=st.rot*Math.PI/180, c=Math.cos(a), s=Math.sin(a), w=st.w*st.s, h=st.h*st.s; var X=[0,w*c,-h*s,w*c-h*s].map(function(v){ return v+st.x; }), Y=[0,w*s,h*c,w*s+h*c].map(function(v){ return v+st.y; }); var x0=Math.min.apply(null,X), x1=Math.max.apply(null,X), y0=Math.min.apply(null,Y), y1=Math.max.apply(null,Y); return {x:x0,y:y0,w:x1-x0,h:y1-y0}; }
  function zoomer(f,cx,cy){ var ns=Math.max(0.02,Math.min(400,st.s*f)); f=ns/st.s; var bx=cx==null?main.clientWidth/2:cx, by=cy==null?main.clientHeight/2:cy; st.x=bx-(bx-st.x)*f; st.y=by-(by-st.y)*f; st.s=ns; appliquer(); }
  function tourner(){ var p0=boite(), cx=p0.x+p0.w/2, cy=p0.y+p0.h/2; st.rot=(st.rot+90)%360; var p1=boite(); st.x+=cx-(p1.x+p1.w/2); st.y+=cy-(p1.y+p1.h/2); appliquer(); }
  main.addEventListener('wheel',function(e){ e.preventDefault(); var r=main.getBoundingClientRect(); zoomer(e.deltaY<0?1.15:1/1.15,e.clientX-r.left,e.clientY-r.top); },{passive:false});
  var P={}, last=null;
  main.addEventListener('pointerdown',function(e){ P[e.pointerId]={x:e.clientX,y:e.clientY}; try{ main.setPointerCapture(e.pointerId); }catch(_){ } main.classList.add('drag'); last=null; });
  main.addEventListener('pointermove',function(e){ var p=P[e.pointerId]; if(!p) return; var ids=Object.keys(P);
   if(ids.length===2){ var o=P[ids.filter(function(i){ return +i!==e.pointerId; })[0]]; var d0=Math.hypot(p.x-o.x,p.y-o.y); p.x=e.clientX; p.y=e.clientY; var d1=Math.hypot(p.x-o.x,p.y-o.y); if(d0>0){ var r=main.getBoundingClientRect(); zoomer(d1/d0,(p.x+o.x)/2-r.left,(p.y+o.y)/2-r.top); } return; }
   st.x+=e.clientX-p.x; st.y+=e.clientY-p.y; p.x=e.clientX; p.y=e.clientY; appliquer(); });
  var fin=function(e){ delete P[e.pointerId]; if(!Object.keys(P).length) main.classList.remove('drag'); };
  main.addEventListener('pointerup',fin); main.addEventListener('pointercancel',fin);
  main.addEventListener('dblclick',function(e){ var r=main.getBoundingClientRect(); if(st.s>1.5*Math.min(main.clientWidth/st.w,main.clientHeight/st.h)) ajuster(); else zoomer(2.2,e.clientX-r.left,e.clientY-r.top); });
  V.touche=function(e){ var t=e.target; if(t&&t.tagName==='INPUT') return; var k=e.key; if(k==='+'||k==='='){ zoomer(1.25); e.preventDefault(); } else if(k==='-'){ zoomer(1/1.25); e.preventDefault(); } else if(k==='0'){ ajuster(); e.preventDefault(); } else if(k==='r'||k==='R'){ tourner(); } else if(k==='ArrowLeft'){ st.x+=60; appliquer(); e.preventDefault(); } else if(k==='ArrowRight'){ st.x-=60; appliquer(); e.preventDefault(); } else if(k==='ArrowUp'){ st.y+=60; appliquer(); e.preventDefault(); } else if(k==='ArrowDown'){ st.y-=60; appliquer(); e.preventDefault(); } };
  V.cmd=function(a){ if(a==='zp') zoomer(1.25); else if(a==='zm') zoomer(1/1.25); else if(a==='fit') ajuster(); else if(a==='rot') tourner(); };
  V.etat.pz=st; V.etat.ajuster=ajuster;
  setTimeout(ajuster,0); window.addEventListener('resize',V.redim=function(){ if(V&&V.etat.ajuster) V.etat.ajuster(); });
  V.nettoyer=function(){ try{ window.removeEventListener('resize',V.redim); }catch(_){ } };
  return st; }
 function cmdsZoom(tel,avecRot){ var c=V.root.querySelector('#dpvCmd'); c.innerHTML=btnCmd('zp','plus','Zoom avant (+)')+'<small data-vz>100 %</small>'+btnCmd('zm','moins','Zoom arrière (-)')+btnCmd('fit','ajuster','Ajuster à la fenêtre (0)')+(avecRot?btnCmd('rot','tourner','Pivoter de 90 degrés (R)'):'')+btnCmd('plein','plein','Plein écran')+'<a class="dpI" href="'+E(tel.url)+'" download="'+E(tel.nom)+'" aria-label="'+E(T('Télécharger'))+'" title="'+E(T('Télécharger'))+'">'+svg('telecharger')+'</a>'; }

 /* ---- image ---- */
 function lireImage(r,tel){
  var main=V.root.querySelector('#dpvMain'); main.innerHTML=''; var tapis=document.createElement('div'); tapis.className='dpvPz'; var img=new Image(); img.alt=r.nom||''; img.draggable=false; tapis.appendChild(img); main.appendChild(tapis);
  cmdsZoom(tel,true);
  img.onload=function(){ if(!V) return; img.style.width=img.naturalWidth+'px'; img.style.height=img.naturalHeight+'px'; tapis.style.width=img.naturalWidth+'px'; tapis.style.height=img.naturalHeight+'px'; panzoom(main,tapis,img.naturalWidth,img.naturalHeight); };
  img.onerror=function(){ message(T('Cette image n’a pas pu être affichée.'),tel); };
  img.src=tel.url; }

 /* ---- texte ---- */
 function lireTexte(r,tel){
  var main=V.root.querySelector('#dpvMain'); cmdsMini(tel);
  r.blob.slice(0,2*1024*1024).text().then(function(t){ if(!V) return; main.className='dpvMain'; main.innerHTML='<pre class="dpvTxt"></pre>'; main.firstChild.textContent=t+(r.blob.size>2*1024*1024?'\n\n['+T('Fichier tronqué : téléchargez-le pour tout lire.')+']':''); },function(){ message(T('Ce texte n’a pas pu être lu.'),tel); }); }

 /* ---- audio, vidéo ---- */
 function lireMedia(r,tel,tp){
  var main=V.root.querySelector('#dpvMain'); cmdsMini(tel); main.className='dpvMain'; main.innerHTML='';
  var el=document.createElement(tp==='audio'?'audio':'video'); el.className='dpvMedia'; el.controls=true; el.setAttribute('playsinline',''); el.src=tel.url;
  el.onerror=function(){ message(T('Votre navigateur ne sait pas lire ce fichier audio ou vidéo. Vous pouvez le télécharger.'),tel); };
  main.appendChild(el); }

 /* ---- DXF : affichage vectoriel simple (lignes, polylignes, cercles, arcs, textes) ---- */
 function analyserDxf(txt){
  var L=String(txt).split(/\r?\n/), i=0, n=L.length, nonLus=0, section='', ents=[], cur=null, poly=null, bornes={x0:1e300,y0:1e300,x1:-1e300,y1:-1e300};
  function b(x,y){ if(!isFinite(x)||!isFinite(y)) return; if(x<bornes.x0) bornes.x0=x; if(x>bornes.x1) bornes.x1=x; if(y<bornes.y0) bornes.y0=y; if(y>bornes.y1) bornes.y1=y; }
  function fin(){ if(!cur) return; var e=cur; cur=null;
   if(e.t==='LINE'&&e.v[10]!=null&&e.v[11]!=null){ ents.push({k:'L',a:[e.v[10],e.v[20]],b:[e.v[11],e.v[21]]}); b(e.v[10],e.v[20]); b(e.v[11],e.v[21]); }
   else if(e.t==='LWPOLYLINE'){ var P=e.pts||[]; if(P.length>1){ ents.push({k:'P',p:P,c:!!((e.v[70]||0)&1)}); P.forEach(function(q){ b(q[0],q[1]); }); } }
   else if(e.t==='POLYLINE'){ poly={v:e.v,pts:[]}; }
   else if(e.t==='VERTEX'&&poly){ poly.pts.push([e.v[10],e.v[20]]); }
   else if(e.t==='SEQEND'&&poly){ if(poly.pts.length>1){ ents.push({k:'P',p:poly.pts,c:!!((poly.v[70]||0)&1)}); poly.pts.forEach(function(q){ b(q[0],q[1]); }); } poly=null; }
   else if(e.t==='CIRCLE'&&e.v[10]!=null){ ents.push({k:'C',c:[e.v[10],e.v[20]],r:e.v[40]}); b(e.v[10]-e.v[40],e.v[20]-e.v[40]); b(e.v[10]+e.v[40],e.v[20]+e.v[40]); }
   else if(e.t==='ARC'&&e.v[10]!=null){ ents.push({k:'A',c:[e.v[10],e.v[20]],r:e.v[40],a0:e.v[50]||0,a1:e.v[51]||0}); b(e.v[10]-e.v[40],e.v[20]-e.v[40]); b(e.v[10]+e.v[40],e.v[20]+e.v[40]); }
   else if((e.t==='TEXT'||e.t==='MTEXT')&&e.v[10]!=null&&e.s){ ents.push({k:'T',p:[e.v[10],e.v[20]],h:e.v[40]||1,s:e.s}); b(e.v[10],e.v[20]); }
   else if(e.t!=='VERTEX'&&e.t!=='SEQEND'&&e.t!=='POLYLINE'&&e.t!=='LWPOLYLINE'&&e.t!=='LINE'&&e.t!=='CIRCLE'&&e.t!=='ARC'&&e.t!=='TEXT'&&e.t!=='MTEXT') nonLus++; }
  while(i+1<n&&ents.length<400000){
   var code=parseInt(String(L[i]).trim(),10), val=String(L[i+1]).replace(/\s+$/,''); i+=2;
   if(isNaN(code)) continue;
   if(code===0){ fin(); if(val==='SECTION'){ continue; } if(val==='ENDSEC'){ section=''; continue; } if(val==='EOF') break; if(section==='ENTITIES') cur={t:val,v:{},pts:[],s:''}; continue; }
   if(code===2&&!cur&&!section){ section=val; continue; }
   if(!cur) continue;
   if(cur.t==='LWPOLYLINE'&&code===10){ cur.pts.push([parseFloat(val),0]); continue; }
   if(cur.t==='LWPOLYLINE'&&code===20&&cur.pts.length){ cur.pts[cur.pts.length-1][1]=parseFloat(val); continue; }
   if(code===1||code===3){ cur.s+=val; continue; }
   if(code>=10&&code<=59||code===70) cur.v[code]=parseFloat(val); }
  fin();
  return {ents:ents,b:bornes,nonLus:nonLus}; }
 function dxfVersSvg(D){
  var B=D.b; if(!D.ents.length||B.x1<B.x0) return null; var w=B.x1-B.x0||1, h=B.y1-B.y0||1, m=Math.max(w,h)*0.02, y=function(v){ return B.y1-v; }, x=function(v){ return v-B.x0; }, f=function(v){ return Math.round(v*1000)/1000; };
  var path=[], txt=[], cir=[];
  D.ents.forEach(function(e){
   if(e.k==='L') path.push('M'+f(x(e.a[0]))+' '+f(y(e.a[1]))+'L'+f(x(e.b[0]))+' '+f(y(e.b[1])));
   else if(e.k==='P') path.push('M'+e.p.map(function(q){ return f(x(q[0]))+' '+f(y(q[1])); }).join('L')+(e.c?'Z':''));
   else if(e.k==='C') cir.push('<circle cx="'+f(x(e.c[0]))+'" cy="'+f(y(e.c[1]))+'" r="'+f(e.r)+'"/>');
   else if(e.k==='A'){ var a0=e.a0*Math.PI/180, a1=e.a1*Math.PI/180; if(a1<=a0) a1+=Math.PI*2; var xs=e.c[0]+e.r*Math.cos(a0), ys=e.c[1]+e.r*Math.sin(a0), xe=e.c[0]+e.r*Math.cos(a1), ye=e.c[1]+e.r*Math.sin(a1); path.push('M'+f(x(xs))+' '+f(y(ys))+'A'+f(e.r)+' '+f(e.r)+' 0 '+((a1-a0)>Math.PI?1:0)+' 0 '+f(x(xe))+' '+f(y(ye))); }
   else if(e.k==='T') txt.push('<text x="'+f(x(e.p[0]))+'" y="'+f(y(e.p[1]))+'" font-size="'+f(e.h)+'" fill="currentColor" stroke="none">'+E(e.s)+'</text>'); });
  return {w:w+2*m,h:h+2*m,svg:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+f(-m)+' '+f(-m)+' '+f(w+2*m)+' '+f(h+2*m)+'" width="'+f(w+2*m)+'" height="'+f(h+2*m)+'" fill="none" stroke="currentColor" stroke-width="1.2" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round" style="color:var(--ds-ink,#16232B);background:var(--ds-bg,#fff)" role="img" aria-label="'+E(T('Dessin DXF'))+'"><style>path,circle{vector-effect:non-scaling-stroke}</style><path d="'+path.join('')+'"/>'+cir.join('')+txt.join('')+'</svg>'}; }
 function lireDxf(r,tel){
  var main=V.root.querySelector('#dpvMain'); cmdsMini(tel);
  r.blob.text().then(function(t){ if(!V) return; var dl2=V.root.querySelector('#dpvOut'); var D=analyserDxf(t), S2=dxfVersSvg(D); if(!S2){ message(T(D.nonLus?'Ce dessin DXF utilise des blocs, des courbes ou des hachures que le lecteur ne sait pas afficher. Il est rangé et téléchargeable : déposez aussi le PDF du plan pour le lire ici.':'Ce fichier DXF ne contient aucun dessin que le lecteur sache afficher (lignes, polylignes, cercles, arcs, textes). Il est rangé et téléchargeable.'),tel); return; }
   main.innerHTML=''; var tapis=document.createElement('div'); tapis.className='dpvPz'; tapis.innerHTML=S2.svg; tapis.style.width=S2.w+'px'; tapis.style.height=S2.h+'px'; var sv=tapis.firstChild; sv.style.width='100%'; sv.style.height='100%'; main.appendChild(tapis); cmdsZoom(tel,true); panzoom(main,tapis,S2.w,S2.h); V.dxf={entites:D.ents.length,nonLus:D.nonLus}; if(D.nonLus&&dl2){ dl2.textContent=T('Dessin incomplet : '+D.nonLus+' élément(s) (blocs, courbes, hachures) ne sont pas affichés.'); } },function(){ message(T('Ce fichier DXF n’a pas pu être lu.'),tel); }); }

 /* ---- PDF (pdf.js local) : pages, zoom, recherche de texte ---- */
 function chargerPdfJs(){ if(W0.pdfjsLib) return Promise.resolve(W0.pdfjsLib); if(typeof loadPdfJs==='function') return loadPdfJs(); return new Promise(function(ok,ko){ var s=document.createElement('script'); s.src='lib/pdf.min.js'; s.onload=function(){ try{ W0.pdfjsLib.GlobalWorkerOptions.workerSrc='lib/pdf.worker.min.js'; }catch(_){ } ok(W0.pdfjsLib); }; s.onerror=function(){ ko(new Error('pdfjs')); }; document.head.appendChild(s); }); }
 function lirePdf(r,tel,opts){
  var main=V.root.querySelector('#dpvMain'); cmdsMini(tel);
  var etat={page:1,n:0,zoom:0,fit:true,rot:0,doc:null,rendu:0,q:'',hits:[],hitI:-1,textes:{}};
  V.etat.pdf=etat;
  chargerPdfJs().then(function(lib){ return r.blob.arrayBuffer().then(function(buf){ return lib.getDocument({data:buf}).promise; }); }).then(function(doc){
   if(!V) return; etat.doc=doc; etat.n=doc.numPages; construirePdf(main,tel,etat); rendrePdf(etat); },function(e){ if(!V) return; if(!(e&&e.name==='PasswordException')) console.error(e); if(e&&(e.name==='PasswordException'||/password/i.test(String(e.message||'')))) message(T('Ce PDF est protégé par un mot de passe : il ne peut pas être affiché ici. Retirez la protection puis déposez-le de nouveau. Vous pouvez le télécharger tel quel.'),tel); else message(T('Ce PDF n’a pas pu être ouvert (fichier abîmé ou format non pris en charge). Vous pouvez le télécharger.'),tel); }); }
 function construirePdf(main,tel,etat){
  main.className='dpvMain'; main.innerHTML='<div class="dpvPg" id="dpvPg"><canvas id="dpvCv"></canvas><div id="dpvHits"></div></div>';
  var c=V.root.querySelector('#dpvCmd');
  c.innerHTML=btnCmd('pp','haut','Page précédente')+'<small data-vp>1 / '+etat.n+'</small>'+btnCmd('pn','bas','Page suivante')+btnCmd('zp','plus','Zoom avant (+)')+'<small data-vz>100 %</small>'+btnCmd('zm','moins','Zoom arrière (-)')+btnCmd('fit','ajuster','Ajuster à la largeur (0)')+btnCmd('rot','tourner','Pivoter de 90 degrés (R)')+btnCmd('plein','plein','Plein écran')+'<a class="dpI" href="'+E(tel.url)+'" download="'+E(tel.nom)+'" aria-label="'+E(T('Télécharger'))+'" title="'+E(T('Télécharger'))+'">'+svg('telecharger')+'</a>';
  var out=V.root.querySelector('#dpvOut'); out.className='dpvQ'; out.innerHTML='<input type="search" data-vq="1" placeholder="'+E(T('Rechercher dans le texte'))+'" aria-label="'+E(T('Rechercher dans le texte'))+'"><button type="button" class="dpI" data-vc="qp" aria-label="'+E(T('Résultat précédent'))+'" title="'+E(T('Résultat précédent'))+'">'+svg('haut')+'</button><button type="button" class="dpI" data-vc="qn" aria-label="'+E(T('Résultat suivant'))+'" title="'+E(T('Résultat suivant'))+'">'+svg('bas')+'</button><small data-vh aria-live="polite"></small>';
  var qi=out.querySelector('input'); var minuteur=null; qi.addEventListener('input',function(){ clearTimeout(minuteur); minuteur=setTimeout(function(){ cherche(qi.value); },250); }); qi.addEventListener('keydown',function(e){ if(e.key==='Enter'){ e.preventDefault(); clearTimeout(minuteur); if(qi.value!==etat.q) cherche(qi.value); else saut(e.shiftKey?-1:1); } });
  V.cherche=cherche;
  function maj(){ var p=V.root.querySelector('[data-vp]'); if(p) p.textContent=etat.page+' / '+etat.n; }
  function aller(p){ p=Math.max(1,Math.min(etat.n,p)); if(p===etat.page) return; etat.page=p; main.scrollTop=0; maj(); rendrePdf(etat); }
  function zoomer(f){ var cur=etat.zoom||etat.echelle||1; etat.fit=false; etat.zoom=Math.max(0.2,Math.min(8,cur*f)); rendrePdf(etat); }
  function saut(d){ if(!etat.hits.length) return; etat.hitI=(etat.hitI+d+etat.hits.length)%etat.hits.length; var h=etat.hits[etat.hitI]; var hh=V.root.querySelector('[data-vh]'); if(hh) hh.textContent=(etat.hitI+1)+' / '+etat.hits.length; if(h.page!==etat.page){ etat.page=h.page; maj(); rendrePdf(etat); } else surligner(etat); }
  function cherche(q){ etat.q=String(q||''); etat.hits=[]; etat.hitI=-1; var hh=V.root.querySelector('[data-vh]'); if(!etat.q.trim()){ if(hh) hh.textContent=''; surligner(etat); return; } if(hh) hh.textContent=T('Recherche…');
   var nq=nk(etat.q), chaine=Promise.resolve(), i;
   for(i=1;i<=etat.n;i++){ (function(p){ chaine=chaine.then(function(){ return texte(etat,p).then(function(items){ items.forEach(function(it,j){ if(nk(it.str).indexOf(nq)>=0) etat.hits.push({page:p,i:j}); }); }); }); })(i); }
   chaine.then(function(){ if(!V) return; if(!etat.hits.length){ if(hh) hh.textContent=T('Aucun résultat'); surligner(etat); return; } var k=etat.hits.findIndex(function(h){ return h.page>=etat.page; }); etat.hitI=(k<0?0:k)-1; saut(1); }); }
  V.cmd=function(a){ if(a==='pp') aller(etat.page-1); else if(a==='pn') aller(etat.page+1); else if(a==='zp') zoomer(1.25); else if(a==='zm') zoomer(1/1.25); else if(a==='fit'){ etat.fit=true; etat.zoom=0; rendrePdf(etat); } else if(a==='rot'){ etat.rot=(etat.rot+90)%360; rendrePdf(etat); } else if(a==='qn') saut(1); else if(a==='qp') saut(-1); };
  V.touche=function(e){ var t=e.target; if(t&&t.tagName==='INPUT') return; var k=e.key; if(k==='PageDown'||k==='ArrowRight'){ aller(etat.page+1); e.preventDefault(); } else if(k==='PageUp'||k==='ArrowLeft'){ aller(etat.page-1); e.preventDefault(); } else if(k==='+'||k==='='){ zoomer(1.25); e.preventDefault(); } else if(k==='-'){ zoomer(1/1.25); e.preventDefault(); } else if(k==='0'){ V.cmd('fit'); e.preventDefault(); } else if(k==='r'||k==='R'){ V.cmd('rot'); } else if(k==='f'&&(e.ctrlKey||e.metaKey)){ e.preventDefault(); qi.focus(); } };
  /* pincer pour zoomer (deux doigts) */
  var P={}, d0=0; main.addEventListener('pointerdown',function(e){ P[e.pointerId]={x:e.clientX,y:e.clientY}; var ids=Object.keys(P); if(ids.length===2){ var a=P[ids[0]],b=P[ids[1]]; d0=Math.hypot(a.x-b.x,a.y-b.y); } });
  main.addEventListener('pointermove',function(e){ if(!P[e.pointerId]) return; P[e.pointerId]={x:e.clientX,y:e.clientY}; var ids=Object.keys(P); if(ids.length===2&&d0>0){ var a=P[ids[0]],b=P[ids[1]], d=Math.hypot(a.x-b.x,a.y-b.y); if(d/d0>1.18||d/d0<0.85){ zoomer(d/d0); d0=d; } } });
  var f2=function(e){ delete P[e.pointerId]; d0=0; }; main.addEventListener('pointerup',f2); main.addEventListener('pointercancel',f2);
  main.addEventListener('wheel',function(e){ if(e.ctrlKey||e.metaKey){ e.preventDefault(); zoomer(e.deltaY<0?1.12:1/1.12); } },{passive:false});
  window.addEventListener('resize',V.redim=function(){ if(V&&etat.fit) rendrePdf(etat); }); V.nettoyer=function(){ try{ window.removeEventListener('resize',V.redim); }catch(_){ } try{ etat.doc&&etat.doc.destroy&&etat.doc.destroy(); }catch(_){ } }; }
 function texte(etat,p){ if(etat.textes[p]) return Promise.resolve(etat.textes[p]); return etat.doc.getPage(p).then(function(pg){ return pg.getTextContent().then(function(tc){ etat.textes[p]=tc.items.filter(function(it){ return it.str; }); return etat.textes[p]; }); }); }
 function rendrePdf(etat){
  var id=++etat.rendu; if(!V||!etat.doc) return;
  etat.doc.getPage(etat.page).then(function(pg){
   if(!V||id!==etat.rendu) return; var main=V.root.querySelector('#dpvMain'), cv=V.root.querySelector('#dpvCv'); if(!cv) return;
   var v1=pg.getViewport({scale:1,rotation:(pg.rotate+etat.rot)%360}), avail=Math.max(120,main.clientWidth-24); etat.echelle=avail/v1.width;
   var sc=etat.fit?etat.echelle:(etat.zoom||etat.echelle); etat.zoom=sc; var dpr=Math.min(2.5,window.devicePixelRatio||1), vp=pg.getViewport({scale:sc,rotation:(pg.rotate+etat.rot)%360}), vd=pg.getViewport({scale:sc*dpr,rotation:(pg.rotate+etat.rot)%360});
   cv.width=Math.floor(vd.width); cv.height=Math.floor(vd.height); cv.style.width=Math.floor(vp.width)+'px'; cv.style.height=Math.floor(vp.height)+'px';
   var z=V.root.querySelector('[data-vz]'); if(z) z.textContent=Math.round(sc/etat.echelle*100)+' %';
   etat.vp=vp; var g=cv.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,cv.width,cv.height);
   if(etat.tache){ try{ etat.tache.cancel(); }catch(_){ } }
   etat.tache=pg.render({canvasContext:g,viewport:vd}); etat.tache.promise.then(function(){ if(V&&id===etat.rendu){ V.etat.pdfPret=(V.etat.pdfPret||0)+1; surligner(etat); } },function(){ }); },function(e){ console.error(e); }); }
 function surligner(etat){
  var h=V&&V.root.querySelector('#dpvHits'); if(!h) return; h.innerHTML=''; if(!etat.q||!etat.vp||!etat.hits.length) return;
  var nq=nk(etat.q); texte(etat,etat.page).then(function(items){ if(!V) return; var U=W0.pdfjsLib.Util, vp=etat.vp, cur=etat.hits[etat.hitI], html='';
   etat.hits.forEach(function(ht,k){ if(ht.page!==etat.page) return; var it=items[ht.i]; if(!it) return; var m=U.transform(vp.transform,it.transform), hh=Math.hypot(m[2],m[3]), w=(it.width||0)*vp.scale;
    html+='<div class="dpvHit" style="left:'+m[4].toFixed(1)+'px;top:'+(m[5]-hh).toFixed(1)+'px;width:'+Math.max(4,w).toFixed(1)+'px;height:'+hh.toFixed(1)+'px'+(cur&&cur===ht?';background:rgba(255,160,0,.65)':'')+'"></div>'; });
   h.innerHTML=html; var main=V.root.querySelector('#dpvMain'), act=h.querySelector('.dpvHit[style*="255,160,0"]'); if(act&&main){ var r=act.getBoundingClientRect(), mr=main.getBoundingClientRect(); if(r.top<mr.top||r.bottom>mr.bottom) main.scrollTop+=r.top-mr.top-mr.height/3; } }); }

 /* ====================================================================
    FENÊTRE DE DÉPÔT
    ==================================================================== */
 var D=null;

 /* la nature du traitement vient du TYPE choisi par l'utilisateur, jamais du nom du fichier : seul le type « Plan » ouvre l'espace graphique */
 function estPlan(t){ return !!t&&nk(t)===nk(TYPE_PLAN); }
 function natureFichier(f,type){
  var x=ext(f.name), m=f.type||'';
  if(EXT_MAQ.test(x)||/^(rvt|rfa|rte)$/.test(x)) return 'maquette';
  if(type&&estPlan(type)&&(x==='pdf'||/pdf/i.test(m)||MIME_IMG.test(x)||/^image\//.test(m)||x==='dxf'||x==='dwg')) return 'plan';
  return 'autre'; }
 var EXT_NONAFF=/^(dwg|dwf|heic|heif|tif|tiff)$/;
 function noteFormat(f){ var x=ext(f.name);
  if(EXT_NONAFF.test(x)) return 'Le format '+x.toUpperCase()+' est rangé et téléchargeable, mais il ne s’affiche pas dans l’application. Déposez aussi le PDF (ou une image PNG ou JPG) du document pour pouvoir le lire ici.';
  if(x==='dxf') return 'Le format DXF est rangé et téléchargeable. Il s’affiche seulement s’il contient des lignes, des courbes simples ou des textes ; sinon déposez aussi le PDF.';
  return ''; }

 function peutLireOuvrages(f,nature){
  var x=ext(f.name);
  if(nature==='maquette'){ if(/^(rvt|rfa|rte)$/.test(x)) return {ok:false,raison:'Format de maquette non pris en charge : exportez-la en IFC ou DWFX depuis Revit.'}; return {ok:true}; }
  if(nature==='plan'){ if(x==='dxf'||x==='dwg') return {ok:false,raison:'Ce plan est un fichier de dessin ('+x.toUpperCase()+') : il est rangé et téléchargeable, mais il ne s’affiche pas comme un plan et les pièces et les ouvrages ne se créent pas à partir de lui. Déposez aussi le PDF ou l’image du plan.'}; return {ok:true}; }
  return {ok:false,raison:'Ce document n’est pas un plan : il ne peut pas être associé à un devis. Choisissez le type « Plan » pour le déposer comme plan.'}; }
 function selecteurFichiers(opts){
  var inp=document.createElement('input'); inp.type='file'; inp.multiple=true; inp.setAttribute('data-ifc-ok','1'); inp.setAttribute('data-depot','1'); inp.style.cssText='position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0'; document.body.appendChild(inp);
  var fait=false; var fin=function(){ if(inp.parentNode) inp.parentNode.removeChild(inp); };
  inp.addEventListener('change',function(){ if(fait) return; fait=true; var L=Array.prototype.slice.call(inp.files||[]); fin(); if(L.length) ouvrirFenetre(L,opts); });
  inp.addEventListener('cancel',function(){ fait=true; fin(); });
  inp.click(); return inp; }
 function ouvrir(opts){ if(W0.PILOTAGE_RO){ alerte(T('Ce projet est en lecture seule : on ne peut pas y déposer de document.')); return false; } injecterCss(); injecterTypes(); selecteurFichiers(opts||{}); return true; }
 function nomSansExt(n){ return String(n||'').replace(/\.[A-Za-z0-9]+$/,''); }

 function ouvrirFenetre(files,opts){
  if(D) fermerFenetre(true); injecterCss(); injecterTypes();
  opts=opts||{}; var pre=opts.preselection||{};
  D={files:files,i:0,corps:pre.corps||'',lots:(pre.lots||[]).slice(),devis:(pre.devis||[]).slice(),creer:!!pre.creer,type:'',niveau:'',nom:'',msg:'',occupe:false,nature:'autre',retour:document.activeElement,fait:0,opts:opts,ajoutes:[],pdf:null,infos:[]};
  if(opts.lot&&!D.lots.length) D.lots=[String(opts.lot)];
  if(!D.corps){ try{ var F=(typeof FL!=='undefined'&&FL&&FL.coord&&FL.coord[0])||''; var C=corpsListe().filter(function(c){ return c.code===F||c.nom===F; })[0]; if(C) D.corps=C.code; }catch(_){ } }
  prepareFichier(); if(String(opts.type||'')==='plan'&&D.nature==='autre'&&!D.type){ D.type=TYPE_PLAN; D.nature=natureFichier(fichierCourant(),D.type)||'autre'; lancerInfoPdf(); }
  if(opts.niveau&&niveauxProjet().indexOf(String(opts.niveau))>=0) D.niveau=String(opts.niveau);
  construire(); return D; }
 function fichierCourant(){ return D&&D.files[D.i]; }

 function prepareFichier(){ var f=fichierCourant(); D.nom=nomSansExt(f.name); D.type=typeParDefaut(f); D.niveau=''; D.nature=natureFichier(f,D.type); if(!D.nature) D.nature='autre'; D.msg=''; D.sousType=''; D.chap=null; D.chapOuvert=false; D.pdf=null; }
 /* niveaux du projet : une liste, jamais de saisie libre */
 function niveauxProjet(){ var L=[]; try{ L=(typeof nbOrder==='function'?nbOrder():null)||[]; }catch(_){ L=[]; } if(!L||!L.length) L=S().niveaux||[]; return (L||[]).filter(function(x){ return typeof x==='string'&&x; }); }
 /* lecture du PDF : nombre de pages, protégé par mot de passe, illisible */
 function infoPdf(f){
  return chargerPdfJs().then(function(lib){ return f.arrayBuffer().then(function(buf){ return lib.getDocument({data:buf}).promise; }); }).then(function(doc){ var n=doc.numPages; try{ doc.destroy(); }catch(_){ } return {etat:'ok',n:n}; },function(e){ if(e&&(e.name==='PasswordException'||/password/i.test(String(e.message||'')))) return {etat:'protege',n:0}; return {etat:'erreur',n:0}; }); }
 function estPdfFichier(f){ return ext(f.name)==='pdf'||/pdf/i.test(f.type||''); }
 function lancerInfoPdf(){ var f=fichierCourant(); if(!D||!f||!estPdfFichier(f)||!estPlan(D.type)) return; if(D.pdf&&D.pdf.idx===D.i) return; var c={idx:D.i,etat:'lecture',n:0}; D.pdf=c;
  infoPdf(f).then(function(r){ if(!D||D.pdf!==c) return; c.etat=r.etat; c.n=r.n; majNote(); }); }
 function texteNote(){ if(!D) return []; var f=fichierCourant(), t=[]; if(!f) return t;
  var nf=noteFormat(f); if(nf) t.push(nf);
  if(estPlan(D.type)&&D.nature!=='maquette'){
   if(estPdfFichier(f)){ var p=D.pdf;
    if(p&&p.etat==='protege') t.push('Ce PDF est protégé par un mot de passe : il ne peut pas devenir un plan. Retirez la protection puis déposez-le de nouveau.');
    else if(p&&p.etat==='erreur') t.push('Ce PDF ne peut pas être lu (fichier abîmé ou format non pris en charge). Il ne peut pas devenir un plan.');
    else if(p&&p.etat==='ok'&&p.n>1) t.push('Ce PDF a '+p.n+' pages. Un plan est une feuille : la page 1 est ouverte dans l’espace Plan et le PDF complet reste lisible avec « Lire le PDF d’origine ». Pour un plan par feuille, déposez chaque feuille séparément.');
    else if(p&&p.etat==='lecture') t.push('Lecture du PDF…'); }
   else if(D.nature!=='plan') t.push('Ce fichier ne peut pas s’afficher comme un plan : il sera rangé comme simple document.'); }
  return t; }
 function majNote(){ var n=document.getElementById('dpwNote'); if(!n||!D) return; n.innerHTML=texteNote().map(function(x){ return '<span>'+E(T(x))+'</span>'; }).join(''); n.hidden=!n.firstChild; }
 function typeParDefaut(f){ var x=ext(f.name); if(x==='ifc') return 'Maquette IFC'; if(x==='dwfx') return 'Maquette DWFX'; return ''; }
 function fermerFenetre(silencieux){ if(!D) return; var r=document.getElementById('dpwRoot'); if(r&&r.parentNode) r.parentNode.removeChild(r); document.removeEventListener('keydown',clavierFenetre,true); var back=D.retour; D=null; if(!silencieux&&back&&back.focus){ try{ back.focus(); }catch(_){ } } }

 function clavierFenetre(e){ if(!D) return; if(V) return; if(e.key==='Escape'){ var t=e.target; if(document.getElementById('miniPromptOverlay')&&document.getElementById('miniPromptOverlay').style.display==='flex') return; e.stopPropagation(); e.preventDefault(); if(document.getElementById('dpAjRoot')) return; annuler(); } }
 function titreType(){ return D.nature==='maquette'?'Type de maquette':'Type du document'; }

 function construire(){
  if(!D) return; var f=fichierCourant(), ar=AR();
  var prev=document.getElementById('dpwRoot'), sc={}; if(prev){ ['.dpwCol.corps .dpwList','.dpwCol.lots .dpwList','.dpwCol.devis .dpwList'].forEach(function(q){ var e=prev.querySelector(q); if(e) sc[q]=e.scrollTop; }); }
  var root=prev||document.createElement('div'); root.id='dpwRoot'; root.setAttribute('role','dialog'); root.setAttribute('aria-modal','true'); root.setAttribute('aria-labelledby','dpwT');
  if(ar){ root.innerHTML='<div class="dpw"><div class="dpwH"><h2 id="dpwT">'+E(T('Déposer un document'))+'</h2><button type="button" class="dpI" data-dp="annuler" aria-label="'+E(T('Fermer'))+'">'+svg('fermer')+'</button></div><p class="dpwEmpty" style="padding:24px;text-align:center;font-size:16px">Bientôt disponible</p></div>'; if(!prev) document.body.appendChild(root); bind(root); return; }
  var corps=corpsListe(), lots=D.corps?lotsDeCorps(D.corps):[], dv=devisPourLots(D.lots,D.corps), nb=D.files.length, maq=D.nature==='maquette';
  var lo=peutLireOuvrages(f,D.nature), niv=niveauxProjet();
  var tc='<div class="dpwList" role="listbox" aria-label="'+E(T('Corps d’état'))+'">'+corps.map(function(c){ return '<button type="button" role="option" class="dpwIt'+(D.corps===c.code?' on':'')+'" aria-selected="'+(D.corps===c.code)+'" data-corps="'+E(c.code)+'"><span aria-hidden="true">'+E(c.icone)+'</span><span class="dpTx"><b>'+E(c.court)+'</b><span class="dpSub">'+E(T(c.nom))+'</span></span></button>'; }).join('')+'</div>';
  var tl; if(!D.corps) tl='<p class="dpwEmpty">'+E(T('Choisissez un corps d’état pour voir ses lots.'))+'</p>'; else if(!lots.length) tl='<p class="dpwEmpty">'+E(T('Aucun lot de ce corps d’état dans le projet.'))+'</p>'; else tl='<div class="dpwList" role="listbox" aria-multiselectable="true" aria-label="'+E(T('Lots'))+'">'+lots.map(function(l){ var on=D.lots.indexOf(l.nom)>=0; return '<div role="option" tabindex="0" class="dpwIt'+(on?' on':'')+'" aria-selected="'+on+'" data-lot="'+E(l.nom)+'"><input type="checkbox" tabindex="-1" aria-label="'+E(l.nom)+'"'+(on?' checked':'')+'><span class="dpTx">'+E(l.nom)+'</span></div>'; }).join('')+'</div>';
  var td; if(!dv.length) td='<p class="dpwEmpty">'+E(T(D.lots.length?'Aucun devis pour ces lots.':'Aucun devis dans le projet.'))+'</p>'; else td='<div class="dpwList" role="listbox" aria-multiselectable="true" aria-label="'+E(T('Devis'))+'">'+dv.map(function(d){ var on=D.devis.indexOf(d.id)>=0, ja=docsDuDevis(d.id), m=montantDevis(d); return '<div role="option" tabindex="0" class="dpwIt'+(on?' on':'')+'" aria-selected="'+on+'" data-devis="'+E(d.id)+'"><input type="checkbox" tabindex="-1" aria-label="'+E(d.societe||d.titre||d.id)+'"'+(on?' checked':'')+'><span class="dpTx"><b>'+E(d.societe||d.titre||T('Devis'))+'</b><span class="dpSub">'+E((d.numero!=null&&d.numero!==''?'N° '+d.numero:'')+(d.titre&&d.societe?' · '+d.titre:'')+(d.date?' · '+fmtDate(d.date):''))+(ja.length?'<br><span class="dpTag" title="'+E(ja.join(', '))+'">'+E(T('Déjà associé'))+'</span>':'')+'</span></span><span class="dpAmt">'+E(m?fmtEuro(m):'')+'</span></div>'; }).join('')+'</div>';
  /* le type se choisit dans une liste, à chaque dépôt ; une maquette (IFC, DWFX) a son type imposé par le format */
  var champType; if(maq){ champType='<label>'+E(T('Type de maquette'))+'</label><p class="dpFix">'+E(D.type||'—')+'</p>'; }
  else { var TL=typesListe(); champType='<label for="dpwType">'+E(T('Type du document'))+'</label><select id="dpwType" data-dp-type="1" required><option value="">'+E(T('— Choisir le type —'))+'</option>'+TL.map(function(t){ return '<option value="'+E(t)+'"'+(t===D.type?' selected':'')+'>'+E(T(libType(t)))+'</option>'; }).join('')+(D.type&&TL.indexOf(D.type)<0?'<option value="'+E(D.type)+'" selected>'+E(D.type)+'</option>':'')+'</select>'; }
  var champNiv=''; if(!maq&&estPlan(D.type)){ champNiv=niv.length?'<label for="dpwNiv">'+E(T('Niveau du plan'))+'</label><select id="dpwNiv" data-dp-niv="1" required><option value="">'+E(T('— Choisir le niveau —'))+'</option>'+niv.map(function(n){ return '<option value="'+E(n)+'"'+(n===D.niveau?' selected':'')+'>'+E(n)+'</option>'; }).join('')+'</select>':'<label>'+E(T('Niveau du plan'))+'</label><p class="dpFix">'+E(T('Aucun niveau dans le projet : ajoutez-les dans les paramètres du projet. Le plan sera déposé sans niveau.'))+'</p>'; }
  var ajout=maq?'':'<button type="button" class="dpI" data-dp="ajtype" aria-label="'+E(T('Ajouter un type'))+'">'+svg('plus',18)+'<span>'+E(T('Ajouter un type'))+'</span></button>';
  var notes=texteNote().map(function(x){ return '<span>'+E(T(x))+'</span>'; }).join('');
  root.innerHTML='<div class="dpw" data-nature="'+D.nature+'"><div class="dpwH"><h2 id="dpwT">'+E(T('Déposer un document'))+'</h2>'+(nb>1?'<small>'+E(T('Fichier')+' '+(D.i+1)+' / '+nb)+'</small>':'')+'<button type="button" class="dpI" data-dp="annuler" aria-label="'+E(T('Fermer'))+'" title="'+E(T('Fermer (Échap)'))+'">'+svg('fermer')+'</button></div>'
   +'<div class="dpwBar">'+ajout+'</div>'
   +'<div class="dpwBody"><section class="dpwCol corps" aria-label="'+E(T('Corps d’état'))+'"><h3>'+E(T('Corps d’état'))+'</h3>'+tc+'</section><section class="dpwCol lots" aria-label="'+E(T('Lots'))+'"><h3>'+E(T('Lots'))+'</h3>'+tl+'</section><section class="dpwCol devis" aria-label="'+E(T('Devis'))+'"><h3>'+E(T('Devis'))+'</h3>'+td+'</section></div>'
   +'<div class="dpwF"><label for="dpwNom">'+E(T('Nom du document'))+'</label><input type="text" id="dpwNom" data-dp-nom="1" value="'+E(D.nom)+'" autocomplete="off">'+champType+champNiv+chapHtml()+'<p class="dpNote" id="dpwNote" role="status"'+(notes?'':' hidden')+'>'+notes+'</p></div>'
   +(D.msg?'<p class="dpMsg" role="alert" id="dpwMsg">'+E(D.msg)+'</p>':'')
   +'<div class="dpwFoot">'+(maq?'<label class="dpwChk'+(lo.ok?'':' off')+'"><input type="checkbox" data-dp="creer"'+(D.creer&&lo.ok?' checked':'')+(lo.ok?'':' aria-disabled="true"')+'><span>'+E(T('Créer les ouvrages associés'))+'</span></label>':'')+'<div class="dpwBtns"><button type="button" class="dpBt" data-dp="prev">'+E(T('Prévisualiser'))+'</button><button type="button" class="dpBt pri" data-dp="ok"'+(D.occupe?' aria-disabled="true"':'')+'>'+E(T(D.occupe?'Dépôt…':'Déposer'))+'</button><button type="button" class="dpBt" data-dp="annuler">'+E(T('Annuler'))+'</button></div></div></div>';
  if(!prev){ document.body.appendChild(root); bind(root); document.addEventListener('keydown',clavierFenetre,true); var ni=root.querySelector('#dpwNom'); if(ni) try{ ni.focus(); ni.select(); }catch(_){ } }
  Object.keys(sc).forEach(function(q){ var e=root.querySelector(q); if(e) e.scrollTop=sc[q]; }); }
 var dernierLot=null;

 function bind(root){
  if(root._dp) return; root._dp=1;
  /* un clic à l'extérieur de la carte ne ferme rien : une saisie en cours n'est jamais perdue */
  root.addEventListener('click',function(e){
   var t=e.target; if(!D) return;
   var b=t.closest&&t.closest('[data-dp]'); if(b){ var a=b.dataset.dp; if(a==='annuler') annuler(); else if(a==='ok') valider(); else if(a==='prev') previsualiser(); else if(a==='ajtype') ajoutType(); else if(a==='creer'){ var lo=peutLireOuvrages(fichierCourant(),D.nature); if(!lo.ok){ e.preventDefault(); alerte(T(lo.raison)); } else D.creer=b.checked; } return; }
   var c=t.closest&&t.closest('[data-corps]'); if(c){ D.corps=c.dataset.corps; D.lots=D.lots.filter(function(n){ return lotsDeCorps(D.corps).some(function(l){ return l.nom===n; }); }); construire(); return; }
   var l=t.closest&&t.closest('[data-lot]'); if(l){ basculer(D.lots,l.dataset.lot,e,'lot'); construire(); return; }
   var d=t.closest&&t.closest('[data-devis]'); if(d){ basculer(D.devis,d.dataset.devis,e,'devis'); construire(); return; } });
  root.addEventListener('keydown',function(e){ var t=e.target; if((e.key==='Enter'||e.key===' ')&&t&&t.getAttribute&&t.getAttribute('role')==='option'&&t.tagName!=='BUTTON'){ e.preventDefault(); t.click(); } });
  root.addEventListener('input',function(e){ var t=e.target; if(!t||!t.dataset||!D) return; if(t.dataset.dpNom!==undefined){ D.nom=t.value; } else if(t.dataset.dpSous!==undefined){ D.sousType=t.value; } else if(t.dataset.dpChap!==undefined&&D.chap){ D.chap.txt=t.value; D.chap.touche=true; if(D.chap.etat==='lecture') D.chap.etat='ok'; majChapitres(); } });
  root.addEventListener('toggle',function(e){ var t=e.target; if(D&&t&&t.classList&&t.classList.contains('dpwChap')) D.chapOuvert=t.open; },true);
  root.addEventListener('change',function(e){ var t=e.target; if(!t||!t.dataset||!D) return;
   if(t.dataset.dpNiv!==undefined){ D.niveau=t.value; D.msg=''; var m0=root.querySelector('#dpwMsg'); if(m0) m0.remove(); return; }
   if(t.dataset.dpType!==undefined){ var avant=D.type; D.type=t.value; D.msg=''; if(D.type===TYPE_DT&&avant!==TYPE_DT){ lancerExtraction(); } else if(avant===TYPE_DT&&D.type!==TYPE_DT){ D.chap=null; }
    D.nature=natureFichier(fichierCourant(),D.type); if(!peutLireOuvrages(fichierCourant(),D.nature).ok) D.creer=false; if(!estPlan(D.type)) D.niveau=''; lancerInfoPdf(); construire(); } }); }
 function majTypeApresCorps(){ /* le type ne dépend plus du corps d’état */ }
 /* plusieurs lignes : clic simple = bascule, Maj = plage, Ctrl/Cmd = ajout (la case suffit aussi) */
 function basculer(liste,val,e,kind){
  var i=liste.indexOf(val);
  if(e&&e.shiftKey&&dernierLot&&dernierLot.k===kind){ var tous=Array.prototype.map.call(document.querySelectorAll('#dpwRoot [data-'+kind+']'),function(x){ return x.dataset[kind]; }); var a=tous.indexOf(dernierLot.v), b=tous.indexOf(val); if(a>=0&&b>=0){ tous.slice(Math.min(a,b),Math.max(a,b)+1).forEach(function(v){ if(liste.indexOf(v)<0) liste.push(v); }); dernierLot={k:kind,v:val}; return; } }
  if(i>=0) liste.splice(i,1); else liste.push(val); dernierLot={k:kind,v:val};
  if(kind==='lot'){ /* les devis choisis qui ne correspondent plus aux lots affichés sont retirés du choix */ var ok=devisPourLots(D.lots,D.corps).map(function(d){ return d.id; }); D.devis=D.devis.filter(function(x){ return ok.indexOf(x)>=0; }); } }


 function ajoutType(){ if(!D||D.nature==='maquette') return; ouvrirAjoutType(function(t){ if(!D) return; D.type=t; D.nature=natureFichier(fichierCourant(),D.type); lancerInfoPdf(); construire(); },document.getElementById('dpwRoot')); }
 function previsualiser(){ var f=fichierCourant(); if(!f) return; lire({file:f}); }
 function annuler(){ if(!D) return; var reste=D.files.length-D.i-1; fermerFenetre(); }
 /* ---- validation : le flux de dépôt existant reste la mécanique sous la fenêtre ---- */

 function champsPlan(){ var fam=D.corps, ce=CORPS_CODE[fam]||'Architecture', nom=String(D.nom||'').trim()||nomSansExt(fichierCourant().name);
  return {nom:nom,typeDoc:D.type||TYPE_PLAN,ce:ce,batiment:'',niveau:D.niveau||'',zoneId:null,lot:D.lots[0]||''}; }
 function attendrePlan(n0,delai){ return new Promise(function(res){ var t0=Date.now(); (function boucle(){ var L=S().plans||[]; if(L.length>n0){ res(L[L.length-1]); return; } if(Date.now()-t0>delai){ res(null); return; } setTimeout(boucle,120); })(); }); }

 function rangDocument(planId,f,ref,pages){ try{ if(typeof gedSyncPlans==='function') gedSyncPlans(); }catch(_){ } var g=(S().ged||[]).filter(function(x){ return x.planId===planId; })[0]; if(!g) return null;
  g.nom=String(D.nom||'').trim()||g.nom; g.type=D.type||TYPE_PLAN; g.typeChoisi=true; if(D.niveau) g.niveau=D.niveau; if(D.lots.length){ g.corps=D.lots[0]; g.lots=D.lots.slice(); } g.devisIds=D.devis.slice(); if(D.corps) g.corpsEtat=D.corps; if(ref) g.original=ref; if(pages>1) g.pages=pages; return g; }

 function erreurFr(m){ var e=new Error(m); e.fr=true; return e; }
 /* message en français pour chaque cas d'échec : jamais de texte technique anglais */
 function messageErreur(e){ var m=String(e&&e.message||'');
  if(e&&e.gros) return m+' '+T('Rien n’a été déposé.');
  if(e&&e.fr) return m;
  if(/quota/i.test(m)) return T('L’espace de stockage de cet appareil est plein : le fichier n’a pas pu être enregistré. Rien n’a été déposé. Libérez de la place puis recommencez.');
  if(/Failed to fetch|NetworkError|Load failed|network|fetch|timeout|abort|offline/i.test(m)||(typeof navigator!=='undefined'&&navigator.onLine===false)) return T('La connexion est coupée ou instable : le fichier n’a pas pu être enregistré. Rien n’a été déposé. Vérifiez la connexion puis recommencez.');
  return T('Le fichier n’a pas pu être enregistré. Rien n’a été déposé. Réessayez ; si le problème continue, déposez un fichier plus léger.'); }
 /* enregistrement du fichier : si cela échoue, le dépôt s'arrête avec un message précis et rien n'est créé */
 async function stocker(f){
  if(typeof W0.pjStoreFile!=='function') throw erreurFr(T('Le stockage des documents n’est pas disponible sur cet appareil. Rien n’a été déposé.'));
  var ref; try{ ref=await W0.pjStoreFile(f); }catch(e){ if(e&&e.gros) throw e; throw erreurFr(messageErreur(e)); }
  if(!ref) throw erreurFr(T('Le fichier n’a pas pu être enregistré. Rien n’a été déposé. Réessayez ; si le problème continue, déposez un fichier plus léger.'));
  return ref; }

 async function valider(){
  if(!D||D.occupe) return; var f=fichierCourant(), nom=String(D.nom||'').trim(), maq=D.nature==='maquette';
  var dire=function(m,sel){ D.msg=T(m); construire(); var el=sel&&document.querySelector(sel); if(el) try{ el.focus(); }catch(_){ } };
  if(!nom) return dire('Donnez un nom au document.','#dpwNom');
  if(!maq&&!D.type) return dire('Choisissez le type du document dans la liste.','#dpwType');
  if(!maq&&estPlan(D.type)&&niveauxProjet().length&&!D.niveau) return dire('Choisissez le niveau du plan dans la liste.','#dpwNiv');
  D.occupe=true; D.msg=''; construire();
  var nature=D.nature, lo=peutLireOuvrages(f,nature), creer=!!(D.creer&&lo.ok), res=null;
  try{
   if(nature==='plan'&&lo.ok) res=await deposerPlan(f,creer);
   else if(nature==='maquette') res=await deposerMaquette(f,creer);
   else res=await deposerSimple(f);
  }catch(e){ console.error(e); if(D) D.msg=messageErreur(e); res=null; }
  if(!D){ return; }
  D.occupe=false; if(res&&res.ok) D.fait++;
  if(!res||!res.ok){ if(!D.msg) D.msg=T('Le document n’a pas été déposé.'); construire(); var m=document.querySelector('#dpwMsg'); if(m) try{ m.scrollIntoView({block:'nearest'}); }catch(_){ } return; }
  suite(); }

 function suite(){ if(!D) return; var inf=D.infos.slice(); D.infos=[]; if(D.i<D.files.length-1){ D.i++; prepareFichier(); construire(); toast(T('Document déposé. Fichier suivant.')+(inf.length?' '+inf.join(' '):'')); return; } var n=D.fait; fermerFenetre(); rafraichir(); toast((n>1?(n+' '+T('documents déposés')):T('Document déposé'))+(inf.length?'. '+inf.join(' '):'')); }

 async function deposerPlan(f,creer){
  var n0=(S().plans||[]).length, devis=D.devis.slice(), corps=D.corps, lotsSel=D.lots.slice(), ref=null, pages=0;
  var x=ext(f.name), isPdf=x==='pdf'||/pdf/i.test(f.type||'');
  if(isPdf){ var inf=(D.pdf&&D.pdf.idx===D.i&&D.pdf.etat!=='lecture')?D.pdf:await infoPdf(f);
   if(inf.etat==='protege') throw erreurFr(T('Ce PDF est protégé par un mot de passe : il ne peut pas devenir un plan. Retirez la protection puis déposez-le de nouveau. Rien n’a été déposé.'));
   if(inf.etat==='erreur') throw erreurFr(T('Ce PDF ne peut pas être lu (fichier abîmé ou format non pris en charge). Rien n’a été déposé.'));
   pages=inf.n; }
  /* d'abord le fichier : s'il ne peut pas être enregistré, aucun plan ni aucune ligne n'est créé */
  ref=await stocker(f);
  W0._depotChamps=champsPlan();
  try{
   if(isPdf&&typeof planFromPdf==='function') planFromPdf(f,1); else if(typeof planFromImage==='function') planFromImage(f); else throw erreurFr(T('La lecture des plans n’est pas disponible. Rien n’a été déposé.'));
   var pl=await attendrePlan(n0,45000);
   if(!pl){ W0._depotChamps=null; throw erreurFr(T('Le plan n’a pas pu être lu. Rien n’a été déposé. Essayez avec une image (PNG ou JPG) du plan.')); }
   if(!Array.isArray(pl.devisIds)) pl.devisIds=[]; devis.forEach(function(d){ if(pl.devisIds.indexOf(d)<0) pl.devisIds.push(d); }); if(corps) pl.corpsEtat=corps;
   var g=rangDocument(pl.id,f,ref,pages); persistir();
   rafraichir();
   W0._depotChamps=null;
   if(pages>1) D.infos.push(T('Ce PDF a')+' '+pages+' '+T('pages : la page 1 est ouverte comme plan, le PDF complet reste lisible avec « Lire le PDF d’origine ».'));
   /* création automatique de pièces et d'ouvrages à partir du plan déposé : supprimée ; le plan reste simplement affiché, les pièces et ouvrages se créent à la main dans l'espace Plan */
   return {ok:true,planId:pl.id,gedId:g&&g.id};
  } finally { W0._depotChamps=null; } }
 function lancerLecture(planId,devis,lots,corps){
  /* contrat avec le moteur de plan : PlanDepot.traiter lit le plan, le redessine en vectoriel, propose pièces puis ouvrages « à valider », puis l'association aux devis */
  var charge=(typeof planVecLoad==='function'&&!W0.PlanDepot)?planVecLoad().catch(function(){ }):Promise.resolve();
  charge.then(function(){ try{ if(W0.PlanDepot&&typeof W0.PlanDepot.traiter==='function'){ W0.PlanDepot.traiter(planId,{devisIds:(devis||[]).slice(),creerOuvrages:true,lots:(lots||[]).slice(),corpsEtat:corps||''}); return; } }catch(e){ console.error(e); } lancerLectureActuelle(planId,devis); }); }
 function lancerLectureActuelle(planId,devis){
  try{ if(devis&&devis.length&&typeof W0.pdOpen==='function'){ var ok=W0.pdOpen(planId,{devisId:devis[0],devisIds:devis}); if(ok!==false){ if(devis.length>1) toast(T('Le premier devis est lu maintenant. Les autres sont associés au plan et pourront être rapprochés ensuite.')); return true; } }
   if(W0.plpAuto&&W0.plpAuto.lancer){ W0.plpAuto.lancer(planId,false); return true; }
  }catch(e){ console.error(e); }
  toast(T('Le plan est déposé. La lecture n’a pas pu démarrer : ouvrez-le dans l’espace Plan.')); return false; }

 async function deposerMaquette(f,creer){
  var x=ext(f.name); if(/^(rvt|rfa|rte)$/.test(x)){ throw erreurFr(T('Format de maquette non pris en charge : exportez-la en IFC ou DWFX depuis Revit.')); }
  var ref=await stocker(f);
  var s=S(); s.ged=s.ged||[]; var gid='G'+Date.now().toString(36)+Math.random().toString(36).slice(2,5), t=(typeof todayISO==='function'?todayISO():'');
  var corpsM=(W0.IFC_CORPS_MAQUETTE)||'Maquette numérique';
  var g={id:gid,niveau:'',corps:corpsM,type:D.type||(x==='ifc'?'Maquette IFC':'Maquette DWFX'),typeChoisi:true,nom:String(D.nom||'').trim()||nomSansExt(f.name),phase:'',indice:'0',date:t,statut:'avis',lien:'',devisIds:D.devis.slice(),lots:D.lots.slice(),corpsEtat:D.corps||''};
  if(ref) g.fichier=ref; s.ged.push(g); persistir();
  if(creer){ setTimeout(function(){ if(typeof ifcOuvrir==='function') ifcOuvrir(f); },200); }
  return {ok:true,gedId:gid}; }

 /* ====================================================================
    DOCUMENT TECHNIQUE (CCTP et autres pièces écrites) : chapitres lus localement, sans IA, sans réseau
    ==================================================================== */
 var TYPE_DT='Document technique';
 var CH_MAX=300;
 function netLigne(s){ return String(s==null?'':s).replace(/[ \s]+/g,' ').trim(); }
 /* une ligne de texte est-elle un titre de chapitre ? retourne {num,titre,fort} ou null ; « fort » = numérotation reconnue */
 function ligneChapitre(brut){
  var s=netLigne(brut); if(s.length<4||s.length>130) return null;
  s=s.replace(/\s*[.·…_\-–]{3,}\s*\d{0,4}\s*$/,'').trim(); if(s.length<4) return null;
  var m=/^(?:chapitre|article|titre|section|partie)\s+(\d+(?:\.\d+)*|[IVX]+)\s*[:.)\-–—]?\s*(.*)$/i.exec(s);
  if(m){ var t0=(m[2]||'').trim(); return {num:m[1],titre:t0||s,fort:true}; }
  m=/^(\d{1,2}(?:\.\d{1,2}){0,3})\.?[)\s]\s*([A-ZÀ-ÝŒ][^.!?;]{2,90})$/.exec(s);
  if(m&&m[2].split(' ').length<=14&&!/[,]$/.test(m[2])) return {num:m[1],titre:m[2].trim(),fort:true};
  m=/^([IVX]{1,5})\s*[.)\-–—]\s+([A-ZÀ-ÝŒ].{2,90})$/.exec(s);
  if(m) return {num:m[1],titre:m[2].trim(),fort:true};
  if(/^[A-ZÀ-ÝŒ0-9 '’\-–\/&(),.:]{5,80}$/.test(s)&&(s.match(/[A-ZÀ-ÝŒ]/g)||[]).length>=5&&!/^[\d\s.,]+$/.test(s)&&s.split(' ').length<=10) return {num:'',titre:s,fort:false};
  return null; }
 /* lignes [{t,p}] -> chapitres [{num,titre,page}] (doublons du sommaire retirés, en-têtes répétés ignorés) */
 function chapitresDeLignes(L){
  var forts=[], faibles=[], vus={}, pagesDe={};
  (L||[]).forEach(function(x){ var r=ligneChapitre(x&&x.t); if(!r) return; var k=r.num+'|'+nk(r.titre); if(!k) return; r.page=x.p||0;
   if(!r.fort){ var kk=nk(r.titre); (pagesDe[kk]=pagesDe[kk]||{})[r.page]=1; }
   var i=vus[k]; if(i!==undefined){ var cible=r.fort?forts:faibles; cible[i.i].page=r.page||cible[i.i].page; return; }
   var cible2=r.fort?forts:faibles; vus[k]={i:cible2.length}; cible2.push(r); });
  var out=forts.length>=2?forts:forts.concat(faibles.filter(function(r){ return Object.keys(pagesDe[nk(r.titre)]||{}).length<=3; }));
  return out.slice(0,CH_MAX).map(function(r){ return {num:r.num,titre:r.titre,page:r.page||0}; }); }
 function chapVersTexte(C){ return (C||[]).map(function(c){ return (c.num?c.num+' ':'')+c.titre; }).join('\n'); }
 /* texte saisi (une ligne = un chapitre) -> chapitres ; pages gardées si la ligne n'a pas été changée */
 function texteVersChap(txt,pages){
  var out=[]; String(txt||'').split(/\r?\n/).forEach(function(l){ l=netLigne(l); if(!l||out.length>=CH_MAX) return;
   var m=/^((?:\d+(?:\.\d+)*|[IVX]+)[.)]?)\s+(.+)$/.exec(l); var num=m?m[1].replace(/[.)]$/,''):'', titre=m?m[2]:l;
   out.push({id:'k'+(out.length+1),num:num,titre:titre.slice(0,160),page:(pages&&pages[l])||0}); });
  return out; }
 function chargerPdfLocal(){ if(W0.pdfjsLib) return Promise.resolve(W0.pdfjsLib); return new Promise(function(ok,ko){ var s=document.createElement('script'); s.src='lib/pdf.min.js'; s.onload=function(){ try{ W0.pdfjsLib.GlobalWorkerOptions.workerSrc='lib/pdf.worker.min.js'; }catch(_){ } ok(W0.pdfjsLib); }; s.onerror=function(){ ko(new Error('pdfjs')); }; document.head.appendChild(s); }); }
 async function lignesDuFichier(f){
  var x=ext(f.name), m=f.type||'';
  if(x==='txt'||x==='md'||/^text\//.test(m)){ if(f.size>20e6) throw new Error('trop gros'); var t=await f.text(); return {src:'texte',L:t.split(/\r?\n/).map(function(l){ return {t:l,p:0}; })}; }
  if(x==='pdf'||/pdf/i.test(m)){
   if(f.size>60e6) throw new Error('trop gros');
   var lib=await chargerPdfLocal(), pdf=await lib.getDocument({data:new Uint8Array(await f.arrayBuffer())}).promise, L=[], n=Math.min(pdf.numPages,400);
   for(var p=1;p<=n;p++){ var pg=await pdf.getPage(p), tc=await pg.getTextContent(), lg={};
    (tc.items||[]).forEach(function(it){ if(!it||!it.str) return; var y=Math.round((it.transform&&it.transform[5])||0), xx=(it.transform&&it.transform[4])||0; (lg[y]=lg[y]||[]).push({x:xx,s:it.str}); });
    Object.keys(lg).map(Number).sort(function(a,b){ return b-a; }).forEach(function(y){ L.push({t:lg[y].sort(function(a,b){ return a.x-b.x; }).map(function(i){ return i.s; }).join(' '),p:p}); }); }
   return {src:'pdf',L:L}; }
  throw new Error('format'); }
 async function extraireChapitres(f){ var r=await lignesDuFichier(f); return {src:r.src,chap:chapitresDeLignes(r.L)}; }
 function majChapitres(){
  var root=document.getElementById('dpwRoot'); if(!root||!D||!D.chap) return; var c=D.chap;
  var d=root.querySelector('.dpwChap'); if(!d) return; var sm=d.querySelector('summary'); if(sm){ sm.innerHTML=chapResume(); sm.classList.toggle('err',c.etat==='echec'); }
  var ta=d.querySelector('#dpwChapTxt'); if(ta&&!c.touche&&ta.value!==c.txt) ta.value=c.txt;
  var a=d.querySelector('.dpwChapAide'); if(a) a.textContent=chapAide(); }
 function chapNb(){ return D&&D.chap?texteVersChap(D.chap.txt).length:0; }
 function chapResume(){ var c=D.chap, n=chapNb(); return E(T('Chapitres du document'))+' <span class="dpTag">'+E(c.etat==='lecture'?T('Lecture…'):(n+' '+(n>1?T('chapitres'):T('chapitre'))))+'</span>'; }
 function chapAide(){ var c=D.chap; if(c.etat==='lecture') return T('Lecture des titres de chapitres dans le fichier…'); if(c.etat==='echec') return T('Les chapitres n’ont pas pu être lus dans ce fichier. Saisissez-les à la main, un par ligne (par exemple « 3.2 Béton armé »).'); return T('Un chapitre par ligne. Vous pouvez corriger, ajouter ou retirer des lignes.'); }
 function chapHtml(){
  if(!D||D.type!==TYPE_DT) return '';
  if(!D.chap) D.chap={etat:'echec',txt:'',pages:{},touche:false,src:'manuel'};
  var c=D.chap;
  return '<label for="dpwSous">'+E(T('Sous-type de pièce écrite'))+'</label><input type="text" id="dpwSous" data-dp-sous="1" list="dpwSousL" maxlength="60" placeholder="'+E(T('Ex. : CCTP'))+'" value="'+E(D.sousType||'')+'" autocomplete="off"><datalist id="dpwSousL"><option value="CCTP"></option><option value="CCAP"></option><option value="Notice descriptive"></option><option value="Mémoire technique"></option></datalist>'
   +'<details class="dpwChap" style="grid-column:1/-1"'+(D.chapOuvert?' open':'')+'><summary class="'+(c.etat==='echec'?'err':'')+'">'+chapResume()+'</summary><p class="dpwChapAide">'+E(chapAide())+'</p><textarea id="dpwChapTxt" data-dp-chap="1" rows="6" aria-label="'+E(T('Chapitres du document'))+'" spellcheck="false">'+E(c.txt||'')+'</textarea></details>'; }
 function lancerExtraction(){
  var f=fichierCourant(); if(!f||!D) return; var c={etat:'lecture',txt:'',pages:{},touche:false,src:'manuel',fichier:f}; D.chap=c;
  extraireChapitres(f).then(function(r){ if(!D||D.chap!==c) return; c.src=r.src; c.pages={}; r.chap.forEach(function(h){ c.pages[netLigne((h.num?h.num+' ':'')+h.titre)]=h.page; });
   if(!c.touche) c.txt=chapVersTexte(r.chap); c.etat=r.chap.length?'ok':'echec'; majChapitres(); })
  .catch(function(){ if(!D||D.chap!==c) return; c.etat='echec'; majChapitres(); }); }

 async function deposerSimple(f){
  var ref=await stocker(f);
  var s=S(); s.ged=s.ged||[]; var gid='G'+Date.now().toString(36)+Math.random().toString(36).slice(2,5), t=(typeof todayISO==='function'?todayISO():'');
  var g={id:gid,niveau:D.niveau||'',corps:D.lots[0]||'',type:D.type||'',typeChoisi:true,nom:String(D.nom||'').trim()||nomSansExt(f.name),phase:'',indice:'0',date:t,statut:'avis',lien:'',fichier:ref,devisIds:D.devis.slice(),lots:D.lots.slice(),corpsEtat:D.corps||''};
  var dt=(D.type===TYPE_DT);
  if(dt){ g.sousType=String(D.sousType||'').trim().slice(0,60); var ch=texteVersChap(D.chap?D.chap.txt:'',D.chap?D.chap.pages:null); g.cctp={chap:ch,src:(D.chap&&D.chap.touche)?'manuel':((D.chap&&D.chap.src)||'manuel')}; }
  s.ged.push(g); persistir();
  var x=ext(f.name); if(EXT_NONAFF.test(x)) D.infos.push(T('Ce format est rangé et téléchargeable, mais ne s’affiche pas : déposez aussi le PDF pour le lire ici.'));
  /* un document technique n'est jamais envoyé à l'IA */
  try{ if(!dt&&W0.dvlApresDepot) W0.dvlApresDepot(f,gid); }catch(_){ }
  return {ok:true,gedId:gid}; }

 /* ====================================================================
    AJOUTER UN TYPE (fenêtre du site, nom unique, rangé dans le projet)
    ==================================================================== */
 function ouvrirAjoutType(cb){
  injecterCss(); var ex=document.getElementById('dpAjRoot'); if(ex&&ex.parentNode) ex.parentNode.removeChild(ex);
  var back=document.activeElement, r=document.createElement('div'); r.id='dpAjRoot'; r.setAttribute('role','dialog'); r.setAttribute('aria-modal','true'); r.setAttribute('aria-labelledby','dpAjT');
  r.innerHTML='<div class="dpw dpCard"><div class="dpwH"><h2 id="dpAjT">'+E(T('Ajouter un type'))+'</h2><button type="button" class="dpI" data-aj="fermer" aria-label="'+E(T('Fermer'))+'" title="'+E(T('Fermer (Échap)'))+'">'+svg('fermer')+'</button></div><div class="dpAjB"><label for="dpAjNom">'+E(T('Nom du nouveau type'))+'</label><input type="text" id="dpAjNom" maxlength="60" autocomplete="off" placeholder="'+E(T('Ex. : Fiche technique'))+'"><p class="dpMsg" id="dpAjMsg" role="alert"></p><p class="dpwEmpty" style="padding:0">'+E(T('Le type est ajouté à la liste de ce projet. Chaque nom est unique.'))+'</p><div class="dpwBtns dpAjBtns"><button type="button" class="dpBt pri" data-aj="ok">'+E(T('Ajouter'))+'</button><button type="button" class="dpBt" data-aj="fermer">'+E(T('Fermer'))+'</button></div></div></div>';
  document.body.appendChild(r);
  var kd=null, fermer=function(){ if(kd) document.removeEventListener('keydown',kd,true); if(r.parentNode) r.parentNode.removeChild(r); if(back&&back.focus&&document.contains(back)){ try{ back.focus(); }catch(_){ } } };
  var valider=function(){ var inp=r.querySelector('#dpAjNom'), m=r.querySelector('#dpAjMsg'), res=ajouterType(inp.value); if(!res.ok){ m.textContent=T(res.raison); try{ inp.focus(); }catch(_){ } return; } fermer(); toast(T('Type ajouté.')); if(cb) cb(res.type); };
  kd=function(e){ if(e.key==='Escape'){ e.stopPropagation(); e.preventDefault(); fermer(); } else if(e.key==='Enter'&&e.target&&e.target.id==='dpAjNom'){ e.preventDefault(); e.stopPropagation(); valider(); } };
  document.addEventListener('keydown',kd,true);
  r.addEventListener('click',function(e){ var b=e.target.closest&&e.target.closest('[data-aj]'); if(!b) return; if(b.dataset.aj==='ok') valider(); else fermer(); });
  var inp0=r.querySelector('#dpAjNom'); if(inp0) try{ inp0.focus(); }catch(_){ }
  return r; }

 /* ====================================================================
    « À CLASSER » : les documents déposés avant le choix du type. Rien n'est supprimé ni renommé ; le type proposé n'est appliqué qu'après validation.
    ==================================================================== */
 var AC_SEL={}, AC_OPEN={g:false,s:{}};
 function acLire(){ try{ var o=JSON.parse(localStorage.getItem('pj_ac_open')||'null'); if(o&&typeof o==='object'&&o.s) AC_OPEN=o; }catch(_){ } }
 function acEcrire(){ try{ localStorage.setItem('pj_ac_open',JSON.stringify(AC_OPEN)); }catch(_){ } }
 var ARW='<svg class="acArw" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M9 6l6 6-6 6"/></svg>';
 function champLigne(l,k){ var g=l.ged?(l._g||{}):(l._d||l); return g?g[k]:''; }
 function acCle(pr){ return pr||'_sans'; }
 function classerHtml(rows){
  injecterCss(); rows=(rows||[]).filter(function(r){ return r&&!estClasse(r); }); if(!rows.length) return '';
  acLire(); var by={}, ordre=[], TL=typesListe();
  rows.forEach(function(r){ var pr=typeProbable(r.nom,typeDe(r),r.fichier||''); var k=acCle(pr); if(!by[k]){ by[k]={pr:pr,rows:[]}; ordre.push(k); } by[k].rows.push(r); });
  ordre.sort(function(a,b){ if(a==='_sans') return 1; if(b==='_sans') return -1; return TL.indexOf(by[a].pr)-TL.indexOf(by[b].pr); });
  var nsel=rows.filter(function(r){ return AC_SEL[r.id]; }).length;
  var sg=ordre.map(function(k){ var G=by[k], ouvert=!!AC_OPEN.s[k], ids=G.rows.map(function(r){ return r.id; }), tous=G.rows.every(function(r){ return AC_SEL[r.id]; });
   var titre=G.pr?(T('Proposition')+' : '+T(libType(G.pr))):T('Sans proposition');
   return '<section class="acS" data-acs="'+E(k)+'"><div class="acSH"><button type="button" class="acT" data-ac="sub" data-k="'+E(k)+'" aria-expanded="'+ouvert+'">'+ARW+'<span class="acTx">'+E(titre)+'</span><span class="acN">'+G.rows.length+'</span></button><label class="acC" title="'+E(T('Tout sélectionner dans ce groupe'))+'"><input type="checkbox" data-ac="selgrp" data-k="'+E(k)+'"'+(tous?' checked':'')+' aria-label="'+E(T('Tout sélectionner dans ce groupe'))+'"></label></div>'
    +'<div class="acRows"'+(ouvert?'':' hidden')+'>'+G.rows.map(function(r){
      var niv=champLigne(r,'niveau'), lot=r.discipline||champLigne(r,'corps')||'', cur=typeDe(r), fic=r.fichier||'';
      var sub=[cur?(T('Type actuel')+' : '+cur):T('Aucun type'),niv?(T('Niveau')+' '+niv):'',lot,fic].filter(Boolean).join(' · ');
      return '<div class="acR" data-acr="'+E(r.id)+'"><label class="acC"><input type="checkbox" data-ac="sel" data-id="'+E(r.id)+'"'+(AC_SEL[r.id]?' checked':'')+' aria-label="'+E(T('Sélectionner')+' '+(r.nom||''))+'"></label><div class="acM"><button type="button" class="acNom" data-dlire="'+E(r.id)+'" title="'+E(T('Lire le document'))+'">'+E(r.nom||'—')+'</button><span class="acSub">'+E(sub)+'</span></div><button type="button" class="dpBt acB" data-ac="choisir" data-id="'+E(r.id)+'">'+E(T('Choisir le type'))+'</button></div>'; }).join('')+'</div></section>'; }).join('');
  return '<section class="acG" data-acg="1" aria-label="'+E(T('À classer'))+'"><div class="acGH"><button type="button" class="acT" data-ac="grp" aria-expanded="'+(!!AC_OPEN.g)+'">'+ARW+'<span class="acTx">'+E(T('À classer'))+'</span><span class="acN" data-acn="1">'+rows.length+'</span></button></div>'
   +'<div class="acBody"'+(AC_OPEN.g?'':' hidden')+'><p class="acAide">'+E(T('Ces documents n’ont pas de type choisi. Rien n’est modifié, supprimé ni renommé : choisissez leur type pour les classer. Le type proposé d’après le nom n’est appliqué qu’après votre validation.'))+'</p>'
   +'<div class="acBar"><button type="button" class="dpBt" data-ac="deplier">'+E(T('Tout déplier'))+'</button><button type="button" class="dpBt" data-ac="replier">'+E(T('Tout replier'))+'</button><button type="button" class="dpBt pri" data-ac="choisirsel"'+(nsel?'':' aria-disabled="true"')+'>'+E(T('Choisir le type'))+' (<span data-acsel="1">'+nsel+'</span>)</button></div>'
   +sg+'</div></section>'; }
 function acMaj(root){ if(!root) return; var g=root.querySelector('.acG'); if(!g) return;
  var bg=g.querySelector('[data-ac="grp"]'); if(bg) bg.setAttribute('aria-expanded',String(!!AC_OPEN.g)); var bd=g.querySelector('.acBody'); if(bd) bd.hidden=!AC_OPEN.g;
  g.querySelectorAll('.acS').forEach(function(sx){ var k=sx.dataset.acs, o=!!AC_OPEN.s[k]; var b=sx.querySelector('[data-ac="sub"]'); if(b) b.setAttribute('aria-expanded',String(o)); var rr=sx.querySelector('.acRows'); if(rr) rr.hidden=!o; });
  var n=Object.keys(AC_SEL).filter(function(i){ return AC_SEL[i]; }).length; var sn=g.querySelector('[data-acsel]'); if(sn) sn.textContent=n; var bs=g.querySelector('[data-ac="choisirsel"]'); if(bs) bs.setAttribute('aria-disabled',n?'false':'true'); }
 function acTous(){ var o={}; return Array.prototype.map.call(document.querySelectorAll('.acG .acS'),function(sx){ return sx.dataset.acs; }); }
 function acClic(e){
  var b=e.target&&e.target.closest&&e.target.closest('[data-ac]'); if(!b) return; var a=b.dataset.ac, g=b.closest('.acG'), root=g&&g.parentNode;
  if(a==='sel'||a==='selgrp'){ e.stopPropagation(); if(a==='sel'){ AC_SEL[b.dataset.id]=b.checked; } else { var sx=b.closest('.acS'); sx.querySelectorAll('[data-ac="sel"]').forEach(function(c){ c.checked=b.checked; AC_SEL[c.dataset.id]=b.checked; }); } acMaj(root); return; }
  e.preventDefault(); e.stopPropagation();
  if(a==='grp'){ AC_OPEN.g=!AC_OPEN.g; acEcrire(); acMaj(root); }
  else if(a==='sub'){ var k=b.dataset.k; AC_OPEN.s[k]=!AC_OPEN.s[k]; acEcrire(); acMaj(root); }
  else if(a==='deplier'){ AC_OPEN.g=true; acTous().forEach(function(k){ AC_OPEN.s[k]=true; }); acEcrire(); acMaj(root); }
  else if(a==='replier'){ acTous().forEach(function(k){ AC_OPEN.s[k]=false; }); acEcrire(); acMaj(root); }
  else if(a==='choisir'){ ouvrirChoisirType([b.dataset.id]); }
  else if(a==='choisirsel'){ var ids=Object.keys(AC_SEL).filter(function(i){ return AC_SEL[i]&&ligneBrute(i); }); if(!ids.length){ toast(T('Cochez d’abord un ou plusieurs documents à classer.')); return; } ouvrirChoisirType(ids); } }
 document.addEventListener('click',acClic,true);

 function niveauValide(n){ return !!n&&niveauxProjet().indexOf(String(n))>=0; }
 function ouvrirChoisirType(ids){
  injecterCss(); var L=ids.map(ligneBrute).filter(Boolean); if(!L.length) return;
  var ex=document.getElementById('acRoot'); if(ex&&ex.parentNode) ex.parentNode.removeChild(ex);
  var back=document.activeElement, r=document.createElement('div'); r.id='acRoot'; r.setAttribute('role','dialog'); r.setAttribute('aria-modal','true'); r.setAttribute('aria-labelledby','acT');
  var prop=L.map(function(l){ return typeProbable(l.nom,typeDe(l),(l.ged?(l._g.fichier&&l._g.fichier.name):l.fichier)||''); }), commun=prop.every(function(x){ return x&&x===prop[0]; })?prop[0]:'';
  var st={type:commun,niveau:'',msg:''};
  var noms=L.slice(0,3).map(function(l){ return '« '+(l.nom||'—')+' »'; }).join(', ')+(L.length>3?' … (+'+(L.length-3)+')':'');
  var fermer=function(){ document.removeEventListener('keydown',kd,true); if(r.parentNode) r.parentNode.removeChild(r); if(back&&back.focus&&document.contains(back)){ try{ back.focus(); }catch(_){ } } };
  var rendre=function(){ var TL=typesListe(), NV=niveauxProjet(), plan=estPlan(st.type);
   var sansNiv=L.filter(function(l){ return !niveauValide(champLigne(l,'niveau')); }).length;
   r.innerHTML='<div class="dpw dpCard"><div class="dpwH"><h2 id="acT">'+E(T('Choisir le type'))+'</h2><button type="button" class="dpI" data-cx="fermer" aria-label="'+E(T('Fermer'))+'" title="'+E(T('Fermer (Échap)'))+'">'+svg('fermer')+'</button></div><div class="dpAjB"><p class="dpwEmpty" style="padding:0">'+E(L.length+' '+T(L.length>1?'documents':'document'))+' : '+E(noms)+'</p>'
    +'<label for="acType">'+E(T('Type du document'))+'</label><select id="acType" data-cx="type"><option value="">'+E(T('— Choisir le type —'))+'</option>'+TL.map(function(t){ return '<option value="'+E(t)+'"'+(t===st.type?' selected':'')+'>'+E(T(libType(t)))+'</option>'; }).join('')+'</select>'
    +(commun?'<p class="dpwEmpty" style="padding:0">'+E(T('Type proposé d’après le nom : à valider avec le bouton « Classer ».'))+'</p>':'')
    +(plan?(NV.length?'<label for="acNiv">'+E(T(sansNiv<L.length?'Niveau (pour les plans sans niveau valide)':'Niveau du plan'))+'</label><select id="acNiv" data-cx="niv"><option value="">'+E(T('— Choisir le niveau —'))+'</option>'+NV.map(function(n){ return '<option value="'+E(n)+'"'+(n===st.niveau?' selected':'')+'>'+E(n)+'</option>'; }).join('')+'</select>':'<p class="dpwEmpty" style="padding:0">'+E(T('Aucun niveau dans le projet : les plans seront classés sans niveau.'))+'</p>'):'')
    +'<p class="dpMsg" id="acMsg" role="alert">'+E(st.msg)+'</p><div class="dpwBtns"><button type="button" class="dpBt pri" data-cx="ok">'+E(T('Classer'))+'</button><button type="button" class="dpBt" data-cx="ajtype">'+E(T('Ajouter un type'))+'</button><button type="button" class="dpBt" data-cx="fermer">'+E(T('Fermer'))+'</button></div></div></div>'; };
  var kd=function(e){ if(e.key==='Escape'){ if(document.getElementById('dpAjRoot')) return; e.stopPropagation(); e.preventDefault(); fermer(); } };
  document.addEventListener('keydown',kd,true);
  r.addEventListener('change',function(e){ var t=e.target; if(!t||!t.dataset) return; if(t.dataset.cx==='type'){ st.type=t.value; st.msg=''; rendre(); } else if(t.dataset.cx==='niv'){ st.niveau=t.value; st.msg=''; var m=r.querySelector('#acMsg'); if(m) m.textContent=''; } });
  r.addEventListener('click',function(e){ var b=e.target.closest&&e.target.closest('[data-cx]'); if(!b||b.tagName==='SELECT') return; var a=b.dataset.cx;
   if(a==='fermer') fermer();
   else if(a==='ajtype') ouvrirAjoutType(function(t){ st.type=t; st.msg=''; rendre(); });
   else if(a==='ok'){ if(!st.type){ st.msg=T('Choisissez le type du document dans la liste.'); rendre(); return; }
    if(estPlan(st.type)&&niveauxProjet().length){ var manque=L.some(function(l){ return !niveauValide(champLigne(l,'niveau')); }); if(manque&&!st.niveau){ st.msg=T('Choisissez le niveau du plan dans la liste.'); rendre(); return; } }
    var ids2=L.map(function(l){ return l.id; }), ty=st.type, nv=st.niveau; fermer(); appliquerType(ids2,ty,nv); } });
  rendre(); document.body.appendChild(r); var s0=r.querySelector('#acType'); if(s0) try{ s0.focus(); }catch(_){ }
  return r; }
 /* applique le type choisi (jamais avant la validation) ; un plan reçoit son niveau ; un fichier PDF ou image classé « Plan » devient lisible dans l'espace graphique */
 async function appliquerType(ids,type,niveau){
  var s=S(), faits=0, aConv=[];
  ids.forEach(function(id){ var l=ligneBrute(id); if(!l) return; var g=l.ged?l._g:l._d; if(!g) return;
   if(l.ged) g.type=type; else g.docType=type; g.typeChoisi=true;
   if(estPlan(type)){ var nv=niveauValide(g.niveau)?g.niveau:(niveau||g.niveau||''); g.niveau=nv; var pl=g.planId?(s.plans||[]).filter(function(p){ return p.id===g.planId; })[0]:null; if(pl&&!pl.niveau&&nv) pl.niveau=nv; if(!pl&&!g.planId&&convertible(id)) aConv.push(id); }
   faits++; });
  persistir(); rafraichir();
  toast(faits+' '+T(faits>1?'documents classés':'document classé')+' : « '+libType(type)+' »');
  var ko=0; for(var i=0;i<aConv.length;i++){ try{ toast(T('Lecture du plan')+' '+(i+1)+' / '+aConv.length+'…'); await convertirEnPlan(aConv[i]); }catch(e){ console.error(e); ko++; } }
  if(aConv.length){ persistir(); rafraichir(); if(ko) toast(ko+' '+T(ko>1?'plans n’ont pas pu être lus pour l’espace Plan : le type est classé et le fichier reste lisible.':'plan n’a pas pu être lu pour l’espace Plan : le type est classé et le fichier reste lisible.')); }
  AC_SEL={}; }
 /* petite mention sous le nom : nombre de pages d'un plan tiré d'un PDF, et lien « Lire le PDF d'origine » */
 function notePages(r){ var g=r&&(r._g||r); if(!g||!(g.pages>1)||!g.original) return ''; return '<span class="dpPg"><span>'+g.pages+' '+E(T('pages'))+'</span> · <button type="button" class="dpLk" data-dlire="'+E(r.id)+'">'+E(T('Lire le PDF d’origine'))+'</button></span>'; }

 /* ====================================================================
    POINTS D'ACCROCHE
    ==================================================================== */
 function pourquoi(ids){
  if(!ids||!ids.length) return T('Cochez d’abord un document dans la liste, puis touchez ce bouton.');
  var l=ids.map(ligneBrute).filter(Boolean); if(!l.length) return T('Ce document est introuvable.');
  var nat=l.map(natureLigne); if(nat.every(function(n){ return n==='autre'; })) return T('Ce document n’est pas un plan : il ne peut pas être associé à un devis. Vous pouvez changer son type (choisissez un type de plan dans la fiche du document) ou choisir un plan à la place.');
  return ''; }
 /* pièce jointe d'un document : {ref, nom} ou null */
 function pieceJointe(id){ var s=S(), g=(s.ged||[]).filter(function(q){ return q.id===id; })[0], d=(s.documents||[]).filter(function(q){ return q.id===id; })[0];
  if(g){ var r=g.original||g.fichier; if(r&&(r.name||r.id||r.data||r.manifeste||r.manifest||r.chunks||r.morceaux||typeof r==='string')) return {ref:r,nom:g.nom||''}; if(g.planId) return {planId:g.planId,nom:g.nom||''}; return null; }
  if(d){ if(d.contenuHtml) return null; var r2=d.fichierRef; if(r2&&typeof r2==='object') return {ref:r2,nom:d.fichier||d.nom||''}; return null; }
  return null; }
 function aPieceJointe(id){ return !!pieceJointe(id); }
 function convertible(id){ var pj=pieceJointe(id); if(!pj||pj.planId) return false; var nom=(pj.ref&&pj.ref.name)||pj.nom||'', ty=(pj.ref&&pj.ref.type)||''; var x=ext(nom); if(!x){ var d=(S().documents||[]).filter(function(q){ return q.id===id; })[0]; x=ext(d&&d.fichier); } return x==='pdf'||/pdf/i.test(ty)||MIME_IMG.test(x)||/^image\//.test(ty); }
 /* « Traiter comme un plan » : crée l'entrée de plan (image + vectoriel) à partir du fichier stocké et la lie à la ligne du document */
 async function convertirEnPlan(id){
  var s=S(), pj=pieceJointe(id); if(!pj) throw new Error('Ce document n’a pas de pièce jointe à lire.');
  var r=await resoudre({id:id}); var nomF=r.nom||'plan.pdf'; var f=new File([r.blob],nomF,{type:r.type||(ext(nomF)==='pdf'?'application/pdf':'')});
  var g=(s.ged||[]).filter(function(q){ return q.id===id; })[0], d=(s.documents||[]).filter(function(q){ return q.id===id; })[0], row=g||d||{};
  var type=g?g.type:(d&&d.docType); if(!estTypePlan(type)) type=TYPE_PLAN;
  var lot=(g?g.corps:(d&&d.discipline))||'', fam=''; try{ var A=lotsApi(); var e=A&&A.ensure().filter(function(l){ return nk(l.nom)===nk(lot); })[0]; fam=(e&&e.famille)||(A&&lot?A.famOf(lot):''); }catch(_){ }
  var nom=String(row.nom||'').trim()||nomSansExt(nomF), niv=row.niveau||''; if(!niv){ try{ niv=(typeof planNiveauFromName==='function'?planNiveauFromName(nom):'')||(typeof travauxNiveauActif!=='undefined'&&travauxNiveauActif)||((s.niveaux||[])[0])||''; }catch(_){ niv=((s.niveaux||[])[0])||''; } }
  var n0=(s.plans||[]).length;
  W0._depotChamps={nom:nom,typeDoc:type,ce:CORPS_CODE[fam]||'Architecture',batiment:'',niveau:niv,zoneId:null,lot:lot}; if(g) W0._gedLink=g.id;
  try{
   var isPdf=ext(nomF)==='pdf'||/pdf/i.test(f.type||'');
   if(isPdf) planFromPdf(f,1); else planFromImage(f);
   var pl=await attendrePlan(n0,45000);
   if(!pl) throw new Error('Le fichier n’a pas pu être lu comme un plan. Essayez avec une image (PNG ou JPG) du plan.');
   if(!g&&d){ d.planId=pl.id; s.gedMasques=s.gedMasques||[]; if(s.gedMasques.indexOf(pl.id)<0) s.gedMasques.push(pl.id); }
   persistir(); rafraichir();
   return pl.id;
  } finally { W0._depotChamps=null; W0._gedLink=null; } }
 function boutonLire(id){ return '<button type="button" class="pjd-chg" data-dlire="'+E(id)+'">'+E(T('Lire le document'))+'</button>'; }
 document.addEventListener('click',function(e){ var b=e.target&&e.target.closest&&e.target.closest('[data-dlire]'); if(!b) return; e.preventDefault(); e.stopPropagation(); var id=b.dataset.dlire; if(!id){ var tr=b.closest('tr[data-did],tr[data-id]'); id=tr&&(tr.dataset.did||tr.dataset.id); } if(!id) return; lire(id); },true);
 setTimeout(function(){ try{ injecterTypes(); }catch(_){ } },1500);
 W0.depotDocument=Object.assign(function(opts){ return ouvrir(opts||{}); },{ouvrir:ouvrir,ouvrirFenetre:ouvrirFenetre,lire:lire,fermerLecteur:fermerLecteur,etat:etat,marqueur:marqueur,legende:legende,boutonLire:boutonLire,pourquoi:pourquoi,aPieceJointe:aPieceJointe,pieceJointe:pieceJointe,convertible:convertible,convertirEnPlan:convertirEnPlan,resoudre:resoudre,typesListe:typesListe,libType:libType,ajouterType:ajouterType,ouvrirAjoutType:ouvrirAjoutType,estClasse:estClasse,typeProbable:typeProbable,classerHtml:classerHtml,ouvrirChoisirType:ouvrirChoisirType,appliquerType:appliquerType,notePages:notePages,niveauxProjet:niveauxProjet,messageErreur:messageErreur,infoPdf:infoPdf,noteFormat:noteFormat,TYPE_PLAN:TYPE_PLAN,estPlan:estPlan,corps:corpsListe,lotsDeCorps:lotsDeCorps,devisPourLots:devisPourLots,peutLireOuvrages:peutLireOuvrages,natureFichier:natureFichier,analyserDxf:analyserDxf,typeLecture:typeLecture,css:injecterCss,chapitresDeLignes:chapitresDeLignes,ligneChapitre:ligneChapitre,texteVersChap:texteVersChap,extraireChapitres:extraireChapitres,TYPE_DT:TYPE_DT,etatFenetre:function(){ return D; },etatLecteur:function(){ return V; }});
 /* la fiche de document ouvre la pièce jointe dans ce lecteur */
 if(typeof W0.docLecteurOuvrir!=='function') W0.docLecteurOuvrir=function(id){ return W0.depotDocument.lire(id); };
})();
/*DEPOT-END*/
