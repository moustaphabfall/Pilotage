/*PROX-BEGIN*/
/* Extraction fidèle des documents pour le fichier .pro — window.BeenProX
   Un seul modèle de données par document (le JSON) ; le Markdown est GÉNÉRÉ à partir de ce JSON (jamais écrit à part).
   Tout est local : pdf.js (lib/), Tesseract (ocr/) pour l'OCR en dernier recours ; aucun service externe, aucune IA.
   Ordre de lecture et colonnes reconstruits à partir des positions du texte (comme « pdftotext -layout »),
   tableaux en vraies lignes/colonnes, valeurs typées (dates ISO + texte d'origine, nombres, montants, codes),
   champs-clés par règles simples, objet « planning » pour un planning (tâches, jalons, liens FS/SS/FF + décalage signé),
   contrôle qualité par page (texte abîmé, symboles perdus, tableaux), provenance de chaque valeur (page + méthode).
   Ce qui est incertain n'est jamais deviné : valeur vide + « a_verifier » + page signalée dans la qualité. */
(function(){
 'use strict';
 var G=window, VERSION_EXTRACTION='2.0';
 var enc=new TextEncoder(), dec=new TextDecoder('utf-8');

 /* ---------------- outils ---------------- */
 function norm(s){ return String(s==null?'':s).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/\s+/g,' ').trim(); }
 function mdEsc(s){ return String(s==null?'':s).replace(/\|/g,'\\|').replace(/\r?\n/g,' '); }
 async function sha256(buf){ var h=await crypto.subtle.digest('SHA-256',buf); return Array.from(new Uint8Array(h)).map(function(b){ return b.toString(16).padStart(2,'0'); }).join(''); }
 function limite(n){ var actifs=0, file=[]; function suivant(){ if(actifs>=n||!file.length) return; actifs++; var t=file.shift(); Promise.resolve().then(t.f).then(t.ok,t.ko).finally(function(){ actifs--; suivant(); }); } return function(f){ return new Promise(function(ok,ko){ file.push({f:f,ok:ok,ko:ko}); suivant(); }); }; }
 var COEURS=Math.max(1,Math.min(8,(navigator.hardwareConcurrency||4)));

 /* ---------------- valeurs typées ---------------- */
 var MOIS={janvier:1,janv:1,jan:1,fevrier:2,fevr:2,fev:2,mars:3,mar:3,avril:4,avr:4,mai:5,juin:6,juillet:7,juil:7,aout:8,septembre:9,sept:9,sep:9,octobre:10,oct:10,novembre:11,nov:11,decembre:12,dec:12};
 function iso(a,m,j){ if(a<100) a+=2000; if(m<1||m>12||j<1||j>31) return null; var d=new Date(Date.UTC(a,m-1,j)); if(d.getUTCMonth()!==m-1) return null; return d.toISOString().slice(0,10); }
 var RE_DATE_NUM=/\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4}|\d{2})\b/;
 var RE_DATE_TXT=/\b(\d{1,2})(?:er)?[\s\-]+(janvier|janv\.?|f[ée]vrier|f[ée]vr\.?|mars|avril|avr\.?|mai|juin|juillet|juil\.?|ao[uû]t|septembre|sept\.?|octobre|oct\.?|novembre|nov\.?|d[ée]cembre|d[ée]c\.?)[\s\-]+(\d{4}|\d{2})\b/i;
 function lireDate(t){ var s=String(t||''), m=RE_DATE_NUM.exec(s); if(m) return iso(+m[3],+m[2],+m[1]); m=RE_DATE_TXT.exec(s); if(m){ var k=norm(m[2]).replace(/\./g,''); return iso(+m[3],MOIS[k]||0,+m[1]); } return null; }
 function lireNombre(t){ var s=String(t==null?'':t).trim().replace(/[   ](?=\d{3}\b)/g,'').replace(/−/g,'-'); var m=/^([+\-]?\d+(?:[.,]\d+)?)\s*(j|jo|jc|jours?|sem|h|%)?\.?$/i.exec(s); if(!m) return null; return +m[1].replace(',','.'); }
 var RE_MONTANT=/([+\-]?\d{1,3}(?:[   ]\d{3})+(?:[.,]\d+)?|[+\-]?\d+(?:[.,]\d+)?)\s*(Mds?|M|k|K)?\s*(F\s?CFA|FCFA|XOF|€|EUR|euros?)\s*(HT|TTC|H\.T\.|T\.T\.C\.)?/g;
 function lireMontants(t){ var out=[], m; RE_MONTANT.lastIndex=0; while((m=RE_MONTANT.exec(String(t||'')))){ var v=+m[1].replace(/[   ]/g,'').replace(',','.'), e=m[2]?({M:1e6,Md:1e9,Mds:1e9,k:1e3,K:1e3}[m[2]]||1):1;
   out.push({texte:m[0].trim(),valeur:v,echelle:e,montant:Math.round(v*e*100)/100,unite:/€|eur/i.test(m[3])?'EUR':'FCFA',taxe:m[4]?(/T\.?T\.?C/i.test(m[4])?'TTC':'HT'):null}); } return out; }
 var RE_CODE=/^(?:[A-Z]{1,5}[\-_.]?\d{1,4}[A-Z]?|[A-Z]{2,5})$/;
 /* type d'une cellule d'après le texte, sans rien deviner : si rien ne correspond, c'est du texte */
 function typer(t,typeCol){
  var s=String(t==null?'':t).trim(); if(!s) return {t:'',v:null,type:'vide'};
  if(typeCol==='code'||(!typeCol&&RE_CODE.test(s))) return {t:s,v:s,type:'code'};
  var d=lireDate(s); if(d&&(typeCol==='date'||!typeCol)) return {t:s,v:d,type:'date'};
  if(typeCol==='date') return {t:s,v:null,type:'date',a_verifier:true};
  var mt=lireMontants(s); if(mt.length===1&&mt[0].texte.length>=s.length-1) return {t:s,v:mt[0].montant,type:'montant',unite:mt[0].unite,taxe:mt[0].taxe};
  var n=lireNombre(s); if(n!==null&&(typeCol==='nombre'||!typeCol)) return {t:s,v:n,type:'nombre'};
  if(typeCol==='nombre') return {t:s,v:null,type:'nombre',a_verifier:true};
  return {t:s,v:s,type:'texte'};
 }

 /* ---------------- texte abîmé ? ---------------- */
 function qualiteTexte(t){
  var s=String(t||''), mots=s.split(/\s+/).filter(Boolean); if(!mots.length) return {vide:true,abime:false,score:0};
  var un=mots.filter(function(w){ return /^\p{L}$/u.test(w); }).length, ratio=un/mots.length;
  var eclate=(s.match(/(?:\b\p{L} ){4,}\p{L}\b/gu)||[]).length, remp=(s.match(/�/g)||[]).length;
  var abime=ratio>0.25||eclate>0||remp>0;
  return {vide:false,abime:abime,ratio_lettres_isolees:Math.round(ratio*100)/100,suites_eclatees:eclate,remplacements:remp,score:abime?Math.max(0,60-Math.round(ratio*100)-eclate*5-remp*5):100};
 }
 var SYMBOLES=/[+\-−×÷±≤≥°²³µØ%\/→œ€'’–]/g;
 function compteSymboles(s){ var o={}; (String(s||'').match(SYMBOLES)||[]).forEach(function(c){ o[c]=(o[c]||0)+1; }); return o; }

 /* ============================================================
    PDF : reconstruction de la mise en page à partir des positions (pdf.js)
    ============================================================ */
 function itemsVersLignes(items,styles){
  /* items : {str, transform[a,b,c,d,e,f], width, height, fontName} — coordonnées PDF (y vers le haut) */
  var L=[];
  items.forEach(function(it){ if(!it||typeof it.str!=='string') return; var tr=it.transform||[1,0,0,1,0,0], fs=Math.hypot(tr[2],tr[3])||it.height||10, x=tr[4], y=tr[5], w=it.width||0;
   if(!it.str.length) return; var f=styles&&styles[it.fontName]||{}; L.push({s:it.str,x:x,y:y,w:w,fs:fs,gras:/bold|black|heavy|semibold|demi/i.test((f.fontFamily||'')+' '+(it.fontName||'')),police:it.fontName}); });
  /* regroupement en lignes : même ligne de base (tolérance proportionnelle à la taille) */
  L.sort(function(a,b){ return b.y-a.y||a.x-b.x; });
  var lignes=[];
  L.forEach(function(g){ var l=lignes.length?lignes[lignes.length-1]:null; if(l&&Math.abs(l.y-g.y)<=Math.max(1.5,0.35*Math.min(l.fs,g.fs))){ l.g.push(g); l.fs=Math.max(l.fs,g.fs); } else lignes.push({y:g.y,fs:g.fs,g:[g]}); });
  /* dans chaque ligne : glyphes triés par x, assemblés en mots puis en segments (un grand vide = changement de colonne) */
  lignes.forEach(function(l){
   l.g.sort(function(a,b){ return a.x-b.x; });
   var segs=[], seg=null, prev=null;
   l.g.forEach(function(g){
    var txt=g.s;
    if(prev){ var gap=g.x-(prev.x+prev.w), fs=Math.min(prev.fs,g.fs);
     if(gap>Math.max(2.2*fs,12)){ seg=null; }
     else if(seg){ if(gap>0.18*fs&&!/\s$/.test(seg.t)&&!/^\s/.test(txt)) seg.t+=' '; } }
    if(!seg){ seg={t:'',x0:g.x,x1:g.x,fs:g.fs,gras:0,n:0}; segs.push(seg); txt=txt.replace(/^\s+/,''); }
    seg.t+=txt; seg.x1=Math.max(seg.x1,g.x+g.w); seg.n+=txt.length; if(g.gras) seg.gras+=txt.length; seg.fs=Math.max(seg.fs,g.fs);
    prev=g; });
   l.segs=segs.map(function(s){ return {t:s.t.replace(/\s+/g,' ').trim(),x0:s.x0,x1:s.x1,fs:s.fs,gras:s.n>0&&s.gras/s.n>0.6}; }).filter(function(s){ return s.t; });
   l.x0=l.segs.length?l.segs[0].x0:0; l.texte=l.segs.map(function(s){ return s.t; }).join('   ');
  });
  return lignes.filter(function(l){ return l.segs.length; });
 }
 /* assemble des glyphes (triés par x) en texte : espace seulement s'il y a un vrai blanc entre deux glyphes */
 function assembler(gs){ var t='', prev=null; gs.forEach(function(g){ var s=g.s; if(prev){ var gap=g.x-(prev.x+prev.w); if(gap>0.18*Math.min(prev.fs,g.fs)&&!/\s$/.test(t)&&!/^\s/.test(s)) t+=' '; } t+=s; prev=g; }); return t.replace(/\s+/g,' ').trim(); }
 /* régions : lignes consécutives, proches verticalement, de même taille de police */
 function regions(lignes){ var R=[], cur=null; lignes.forEach(function(l){ var p=cur&&cur[cur.length-1];
   if(p&&Math.abs(p.y-l.y)<2.6*Math.max(p.fs,l.fs)&&l.fs/p.fs<1.25&&p.fs/l.fs<1.25) cur.push(l); else { cur=[l]; R.push(cur); } }); return R; }
 /* séparateurs de colonnes : bandes verticales vides sur TOUTES les lignes de la région (comme « pdftotext -layout ») */
 function separateurs(reg){
  var x0=1e9, x1=-1e9, fs=0; reg.forEach(function(l){ l.g.forEach(function(g){ if(!g.s.trim()) return; x0=Math.min(x0,g.x); x1=Math.max(x1,g.x+g.w); fs=Math.max(fs,g.fs); }); });
  if(x1<=x0) return []; var n=Math.ceil(x1-x0)+1, cov=new Uint8Array(n);
  reg.forEach(function(l){ l.g.forEach(function(g){ if(!g.s.trim()) return; for(var x=Math.floor(g.x-x0);x<Math.ceil(g.x+g.w-x0)&&x<n;x++) if(x>=0) cov[x]=1; }); });
  var seps=[], min=Math.max(3,0.45*fs), i=0; while(i<n){ if(!cov[i]){ var j=i; while(j<n&&!cov[j]) j++; if(j-i>=min&&i>0&&j<n) seps.push(x0+(i+j)/2); i=j; } else i++; }
  return seps;
 }
 function cellules(l,seps){ var c=new Array(seps.length+1).fill(null).map(function(){ return []; }); l.g.forEach(function(g){ var cx=g.x+g.w/2, k=0; while(k<seps.length&&cx>seps[k]) k++; c[k].push(g); }); return c.map(assembler); }
 /* découpe une page en blocs : tableaux (≥ 3 colonnes, ≥ 3 lignes remplies sur ≥ 3 colonnes) et texte */
 function blocsPage(lignes,page,methode,fsMed){
  var out=[];
  regions(lignes).forEach(function(reg){
   if(reg.length>=3){ var seps=separateurs(reg);
    if(seps.length>=2){ var grille=reg.map(function(l){ return {cel:cellules(l,seps),gras:l.segs.every(function(s){ return s.gras; })}; });
     if(grille.filter(function(r){ return r.cel.filter(Boolean).length>=3; }).length>=3){ out.push(tableauDepuis(grille,seps,page,methode)); return; } } }
   reg.forEach(function(l){ out.push(texteDepuis(l,page,methode,fsMed)); }); });
  return fusionTextes(out);
 }
 function tableauDepuis(grille,seps,page,methode){
  var rangs=[];
  grille.forEach(function(r){ var present=r.cel.map(Boolean);
   /* ligne de suite (texte d'une cellule étroite passé à la ligne) : 1re colonne vide → on complète la rangée précédente */
   if(rangs.length&&!present[0]&&present.some(Boolean)&&!rangs[rangs.length-1].entete){ var p=rangs[rangs.length-1]; r.cel.forEach(function(v,k){ if(v) p.c[k]=p.c[k]?p.c[k]+' '+v:v; }); }
   else rangs.push({c:r.cel.slice(),gras:r.gras}); });
  var entete=null;
  if(rangs.length&&(rangs[0].gras||rangs[0].c.every(function(v){ return v&&!/\d{2}[\/.]\d{2}/.test(v)&&lireNombre(v)===null; }))) entete=rangs.shift().c;
  return {type:'tableau',page:page,methode:methode,entetes:entete,brut:rangs.map(function(r){ return r.c; }),cols:seps.map(function(x){ return [Math.round(x),Math.round(x)]; })};
 }
 function texteDepuis(l,page,methode,fsMed){
  var t=l.segs.map(function(s){ return s.gras&&l.segs.length>1?'**'+s.t+'**':s.t; }).join('   '), brut=l.segs.map(function(s){ return s.t; }).join('   ');
  var gras=l.segs.every(function(s){ return s.gras; });
  if(l.fs>=fsMed*1.6) return {type:'titre',niveau:1,texte:brut,page:page,methode:methode};
  if(l.fs>=fsMed*1.25||(gras&&brut.length<80&&!/[.;:]$/.test(brut))) return {type:'titre',niveau:l.fs>=fsMed*1.25?2:3,texte:brut,page:page,methode:methode};
  var m=/^\s*(?:[-•–·▪◦*]|(\d{1,3}|[a-z])[.)])\s+(.*)$/.exec(brut);
  if(m) return {type:'liste',numerotee:!!m[1],items:[{texte:m[2],num:m[1]||null}],page:page,methode:methode};
  return {type:'paragraphe',texte:brut,texte_md:t,page:page,methode:methode};
 }
 function fusionTextes(bl){ var out=[]; bl.forEach(function(b){ var p=out[out.length-1];
   if(p&&p.type==='liste'&&b.type==='liste'&&p.numerotee===b.numerotee&&p.page===b.page){ p.items=p.items.concat(b.items); return; }
   if(p&&p.type==='paragraphe'&&b.type==='paragraphe'&&p.page===b.page&&!/[.:;!?]$/.test(p.texte)&&b.texte.length>0&&/^[a-zà-ÿ(]/.test(b.texte)){ p.texte+=' '+b.texte; p.texte_md+=' '+b.texte_md; return; }
   out.push(b); }); return out; }
 /* un tableau qui continue sur la page suivante (même nombre de colonnes, mêmes positions) garde ses en-têtes */
 function relierTableaux(blocs){
  var dernier=null;
  blocs.forEach(function(b){ if(b.type!=='tableau'){ if(b.type!=='titre') dernier=dernier; return; }
   if(dernier&&b.page===dernier.page+(dernier.pages?dernier.pages.length-1:0)+1&&b.brut[0]&&b.brut[0].length===dernier.brut[0].length&&memesColonnes(b.cols,dernier.cols)){
    if(b.entetes&&dernier.entetes&&norm(b.entetes.join('|'))!==norm(dernier.entetes.join('|'))){ b.brut.unshift(b.entetes); }
    dernier.brut=dernier.brut.concat(b.brut); dernier.pages=(dernier.pages||[dernier.page]).concat([b.page]); dernier.lignes_par_page=(dernier.lignes_par_page||[[dernier.page,dernier.brut.length-b.brut.length]]).concat([[b.page,b.brut.length]]); b.fusionne=true; return; }
   if(!b.entetes&&dernier&&b.brut[0]&&b.brut[0].length===dernier.brut[0].length&&memesColonnes(b.cols,dernier.cols)) b.entetes=dernier.entetes;
   dernier=b; });
  return blocs.filter(function(b){ return !b.fusionne; });
 }
 function memesColonnes(a,b){ if(!a||!b||a.length!==b.length) return false; for(var i=0;i<a.length;i++) if(Math.abs(a[i][0]-b[i][0])>25) return false; return true; }

 /* ---------------- OCR (dernier recours, pages sans texte ou abîmées) ---------------- */
 var tessP=null;
 function tesseract(){ if(tessP) return tessP; tessP=new Promise(function(ok,ko){ if(G.Tesseract) return ok(G.Tesseract); var s=document.createElement('script'); s.src=new URL((G.OCR_LOCAL||'ocr/')+'tesseract.min.js',location.href).href; s.onload=function(){ ok(G.Tesseract); }; s.onerror=function(){ tessP=null; ko(new Error('OCR indisponible')); }; document.head.appendChild(s); }); return tessP; }
 var ocrW=null, ocrFile=Promise.resolve();
 function ocrCanvas(cv){ var r=ocrFile.then(async function(){ var T=await tesseract(), B=new URL(G.OCR_LOCAL||'ocr/',location.href).href;
   if(!ocrW) ocrW=await T.createWorker('fra',1,{workerPath:B+'worker.min.js',corePath:B,langPath:B,gzip:true,workerBlobURL:false});
   var x=await ocrW.recognize(cv); return {texte:x.data.text||'',confiance:Math.round(x.data.confidence||0)}; }); ocrFile=r.catch(function(){}); return r; }
 function ocrFin(){ var w=ocrW; ocrW=null; if(w) ocrFile=ocrFile.then(function(){ return w.terminate(); }).catch(function(){}); }
 function pause(){ return new Promise(function(r){ setTimeout(r,0); }); }
 function canvas(w,h){ var c=document.createElement('canvas'); c.width=w; c.height=h; return c; }
 function blobDe(c,type){ return new Promise(function(r){ c.toBlob(r,type||'image/png'); }); }

 /* ---------------- PDF ---------------- */
 async function lirePdf(buf,opt){
  if(typeof G.loadPdfJs!=='function') throw new Error('Lecteur PDF indisponible');
  var lib=await G.loadPdfJs(), pdf=await lib.getDocument({data:new Uint8Array(buf)}).promise, OPS=lib.OPS||{}, N=pdf.numPages, pages=new Array(N), lim=limite(2), nOcr=0, MAX_OCR=opt.maxOcr||100000, nCap=0, MAX_CAP=opt.maxCaptures||6, nImg=0, MAX_IMG=opt.maxImages||200, prog=opt.progres||function(){};
  var fait=0;
  await Promise.all(Array.from({length:N},function(_,k){ return lim(async function(){
   var p=k+1, pg=await pdf.getPage(p), tc=await pg.getTextContent({disableCombineTextItems:false}), brut=tc.items.map(function(i){ return i.str; }).join('');
   var lignes=itemsVersLignes(tc.items,tc.styles), texte=lignes.map(function(l){ return l.texte; }).join('\n'), q=qualiteTexte(texte), methode='texte natif';
   var res={n:p,lignes:lignes,texte:texte,methode:methode,qualite:q,symboles_source:compteSymboles(brut),images:[],dessin:null};
   /* dessins et images de la page */
   try{ var ol=await pg.getOperatorList(), rect=0, chemins=0, imgs=[];
    for(var i=0;i<ol.fnArray.length;i++){ var fn=ol.fnArray[i]; if(fn===OPS.constructPath){ chemins++; var a=ol.argsArray[i]; if(a&&a[0]&&Array.prototype.indexOf.call(a[0],OPS.rectangle)>=0) rect++; } else if(fn===OPS.paintImageXObject||fn===OPS.paintJpegXObject) imgs.push(ol.argsArray[i][0]); }
    res.dessin={chemins:chemins,rectangles:rect}; res.imgNoms=imgs; }catch(_){ }
   /* texte absent ou abîmé → OCR de la page (rendue en image), on note la méthode retenue */
   if((q.vide||q.abime)&&opt.ocr!==false&&nOcr<MAX_OCR){ nOcr++; try{ var v0=pg.getViewport({scale:1}), sc=Math.min(2.5,1800/Math.max(v0.width,v0.height)), v=pg.getViewport({scale:sc}), cv=canvas(Math.round(v.width),Math.round(v.height)); await pg.render({canvasContext:cv.getContext('2d'),viewport:v}).promise; var o=await ocrCanvas(cv), q2=qualiteTexte(o.texte); cv.width=cv.height=0;
     if(!q2.vide&&(q.vide||q2.score>q.score)){ res.texte=o.texte.trim(); res.lignes=null; res.methode='OCR (confiance '+o.confiance+' %)'; res.qualite=q2; res.ocr_confiance=o.confiance; } }catch(e){ res.ocr_erreur=String(e&&e.message||e); } }
   /* page surtout dessinée (diagramme, plan, schéma) : capture en image */
   if(res.dessin&&res.dessin.chemins>=25&&String(res.texte||'').replace(/\s/g,'').length<600&&opt.captures!==false&&nCap<MAX_CAP){ nCap++; try{ var w0=pg.getViewport({scale:1}), s2=Math.min(1.5,1400/Math.max(w0.width,w0.height)), w2=pg.getViewport({scale:s2}), c2=canvas(Math.round(w2.width),Math.round(w2.height)); await pg.render({canvasContext:c2.getContext('2d'),viewport:w2}).promise; res.capture=await blobDe(c2); c2.width=c2.height=0; }catch(_){ } }
   /* images intégrées */
   if(opt.images!==false&&res.imgNoms&&res.imgNoms.length){ var vus={}; for(var j=0;j<res.imgNoms.length&&nImg<MAX_IMG;j++){ var nm=res.imgNoms[j]; if(vus[nm]) continue; vus[nm]=1; try{ var ob=await objPdf(pg,nm), b=await imgVersBlob(ob); if(b){ res.images.push(b); nImg++; } }catch(_){ } await pause(); } }
   /* marqueur de lecture de la page : lue en entier ou non, et pourquoi */
   var fq=res.qualite||{}; res.lue=!res.ocr_erreur&&!(fq.abime&&!(res.methode||'').startsWith('OCR'));
   if(!res.lue) res.manque=res.ocr_erreur?'OCR impossible : '+res.ocr_erreur:(q.vide||q.abime)&&nOcr>=MAX_OCR?'OCR non fait':'texte abîmé, non relu';
   if(res.imgNoms&&res.imgNoms.length&&nImg>=MAX_IMG){ res.images_manquantes=true; }
   pages[k]=res; try{ pg.cleanup(); }catch(_){ } prog(++fait,N); await pause();
  }); }));
  /* blocs (titres, paragraphes, listes, tableaux) — taille de police médiane du document comme référence */
  var tailles=[]; pages.forEach(function(p){ (p.lignes||[]).forEach(function(l){ tailles.push(l.fs); }); }); tailles.sort(function(a,b){ return a-b; }); var fsMed=tailles.length?tailles[Math.floor(tailles.length/2)]:10;
  var blocs=[]; pages.forEach(function(p){
   if(p.lignes) blocs=blocs.concat(blocsPage(p.lignes,p.n,p.methode,fsMed));
   else String(p.texte||'').split(/\n{2,}/).forEach(function(par){ if(par.trim()) blocs.push({type:'paragraphe',texte:par.replace(/\n/g,' ').trim(),texte_md:par.replace(/\n/g,' ').trim(),page:p.n,methode:p.methode}); });
   if(p.capture) blocs.push({type:'dessin',page:p.n,methode:'dessin vectoriel',chemins:p.dessin.chemins,rectangles:p.dessin.rectangles,capture:!!p.capture});
  });
  blocs=relierTableaux(blocs); ocrFin(); try{ pdf.destroy(); }catch(_){ }
  return {genre:'pdf',nbPages:N,pages:pages,blocs:blocs};
 }
 function objPdf(page,nom){ return new Promise(function(res){ var fini=false, t=setTimeout(function(){ if(!fini){ fini=true; res(null); } },4000); var st=/^g_/.test(nom)?page.commonObjs:page.objs; try{ st.get(nom,function(o){ if(!fini){ fini=true; clearTimeout(t); res(o); } }); }catch(_){ clearTimeout(t); res(null); } }); }
 async function imgVersBlob(o){ if(!o) return null; var w=o.width, h=o.height; if(!w||!h||w<48||h<48||w*h>25e6) return null; var c=canvas(w,h), x=c.getContext('2d');
  if(o.bitmap) x.drawImage(o.bitmap,0,0); else if(o.data){ var d=o.data, r; if(d.length===w*h*4) r=new Uint8ClampedArray(d); else if(d.length===w*h*3){ r=new Uint8ClampedArray(w*h*4); for(var i=0,j=0;i<d.length;i+=3,j+=4){ r[j]=d[i]; r[j+1]=d[i+1]; r[j+2]=d[i+2]; r[j+3]=255; } } else if(d.length===w*h){ r=new Uint8ClampedArray(w*h*4); for(var k=0,m=0;k<d.length;k++,m+=4){ r[m]=r[m+1]=r[m+2]=d[k]; r[m+3]=255; } } else return null; x.putImageData(new ImageData(r,w,h),0,0); } else return null;
  return await blobDe(c); }

 /* ---------------- zip (lecture) ---------------- */
 async function inflate(u8){ var ds=new DecompressionStream('deflate-raw'), w=ds.writable.getWriter(); w.write(u8); w.close(); return new Uint8Array(await new Response(ds.readable).arrayBuffer()); }
 async function zipLire(buf){ var u=new Uint8Array(buf), v=new DataView(u.buffer,u.byteOffset,u.byteLength), i=u.length-22; while(i>=0&&v.getUint32(i,true)!==0x06054b50) i--; if(i<0) throw new Error('Fichier zip illisible');
  var n=v.getUint16(i+10,true), p=v.getUint32(i+16,true), out={};
  for(var k=0;k<n;k++){ var meth=v.getUint16(p+10,true), tc=v.getUint32(p+20,true), ln=v.getUint16(p+28,true), le=v.getUint16(p+30,true), lc=v.getUint16(p+32,true), lo=v.getUint32(p+42,true), nom=dec.decode(u.subarray(p+46,p+46+ln)), d0=lo+30+v.getUint16(lo+26,true)+v.getUint16(lo+28,true), raw=u.subarray(d0,d0+tc); out[nom]=meth===0?raw.slice():await inflate(raw); p+=46+ln+le+lc; }
  return out; }
 function xmlTxt(s){ return String(s).replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&#x([0-9a-f]+);/gi,function(_,h){ return String.fromCodePoint(parseInt(h,16)); }).replace(/&#(\d+);/g,function(_,n){ return String.fromCodePoint(+n); }).replace(/&amp;/g,'&'); }

 /* ---------------- Word (.docx) : styles de titres, listes, tableaux, gras, images à leur place ---------------- */
 async function lireDocx(buf){
  var z=await zipLire(buf), x=z['word/document.xml']; if(!x) throw new Error('Fichier Word sans texte lisible');
  var rels={}; if(z['word/_rels/document.xml.rels']) dec.decode(z['word/_rels/document.xml.rels']).replace(/<Relationship\b[^>]*>/g,function(t){ var id=/Id="([^"]+)"/.exec(t), tg=/Target="([^"]+)"/.exec(t); if(id&&tg) rels[id[1]]=tg[1]; return t; });
  var styles={}; if(z['word/styles.xml']) dec.decode(z['word/styles.xml']).replace(/<w:style\b[^>]*w:styleId="([^"]+)"[^>]*>([\s\S]*?)<\/w:style>/g,function(_,id,c){ var nm=/<w:name w:val="([^"]+)"/.exec(c), ol=/<w:outlineLvl w:val="(\d)"/.exec(c), ni=/<w:numId w:val="(\d+)"/.exec(c); styles[id]={nom:nm?nm[1]:id,niveau:ol?+ol[1]+1:null,numId:ni?ni[1]:null}; return ''; });
  /* numérotation : numId → format (puce ou numéro) par niveau */
  var absFmt={}, numAbs={}; if(z['word/numbering.xml']){ var nx=dec.decode(z['word/numbering.xml']); nx.replace(/<w:abstractNum\b[^>]*w:abstractNumId="(\d+)"[^>]*>([\s\S]*?)<\/w:abstractNum>/g,function(_,id,c){ absFmt[id]={}; c.replace(/<w:lvl\b[^>]*w:ilvl="(\d+)"[^>]*>([\s\S]*?)<\/w:lvl>/g,function(_,lv,l){ var f=/<w:numFmt w:val="([^"]+)"/.exec(l); absFmt[id][lv]=f?f[1]:'bullet'; return ''; }); return ''; }); nx.replace(/<w:num\b[^>]*w:numId="(\d+)"[^>]*>[\s\S]*?<w:abstractNumId w:val="(\d+)"/g,function(_,n,a){ numAbs[n]=a; return ''; }); }
  function formatListe(numId,lvl,sty){ var a=numAbs[numId], f=a&&absFmt[a]?absFmt[a][lvl||0]:null; if(f) return f!=='bullet'&&f!=='none'; return /number|num[ée]ro/i.test(sty||''); }
  var images=[], vusImg={}, blocs=[], s=dec.decode(x);
  function niveauTitre(sty){ if(!sty) return null; var st=styles[sty]||{nom:sty}; if(st.niveau) return Math.min(6,st.niveau); var m=/^(?:heading|titre|title)\s*(\d)?$/i.exec(String(st.nom).replace(/\s+/g,' ')); if(m) return m[1]?Math.min(6,+m[1]):1; m=/^(?:Heading|Titre)(\d)$/.exec(sty); return m?+m[1]:null; }
  function runs(p){ var out='', plain=''; p.replace(/<w:r\b[\s\S]*?<\/w:r>|<w:hyperlink\b[\s\S]*?<\/w:hyperlink>/g,function(r){
    if(/^<w:hyperlink/.test(r)){ var sub=runs(r.replace(/^<w:hyperlink[^>]*>|<\/w:hyperlink>$/g,'')); out+=sub.md; plain+=sub.t; return ''; }
    var gras=/<w:b\/>|<w:b w:val="(?:1|true|on)"\/>/.test(r), t='';
    r.replace(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\/>|<w:br\/>|<a:blip\b[^>]*r:embed="([^"]+)"/g,function(m,tx,emb){ if(tx!=null) t+=xmlTxt(tx); else if(/w:tab/.test(m)) t+='\t'; else if(/w:br/.test(m)) t+='\n'; else if(emb){ var tg=rels[emb]; if(tg){ var ch='word/'+tg.replace(/^\.?\//,'').replace(/^word\//,''); if(vusImg[ch]==null&&z[ch]){ images.push({donnees:z[ch],ext:(/\.(\w+)$/.exec(ch)||[,'png'])[1].toLowerCase()}); vusImg[ch]=images.length-1; } if(vusImg[ch]!=null) t+='\u0001IMG'+vusImg[ch]+'\u0001'; } } return ''; });
    plain+=t; out+=gras&&t.trim()&&!/\u0001/.test(t)?'**'+t.trim()+'**'+(/\s$/.test(t)?' ':''):t; return ''; });
   return {md:out,t:plain}; }
  var corps=/<w:body>([\s\S]*)<\/w:body>/.exec(s); corps=corps?corps[1]:s;
  corps.replace(/<w:tbl>[\s\S]*?<\/w:tbl>|<w:p\b[\s\S]*?<\/w:p>|<w:p\b[^>]*\/>/g,function(el){
   if(/^<w:tbl>/.test(el)){ var lignes=[];
    el.replace(/<w:tr\b[\s\S]*?<\/w:tr>/g,function(tr){ var cel=[]; tr.replace(/<w:tc\b[\s\S]*?<\/w:tc>/g,function(tc){ var span=/<w:gridSpan w:val="(\d+)"/.exec(tc), txt=[]; tc.replace(/<w:p\b[\s\S]*?<\/w:p>/g,function(p){ var r=runs(p).t.trim(); if(r) txt.push(r); return ''; }); cel.push(txt.join(' ')); for(var k=1;span&&k<+span[1];k++) cel.push(''); return ''; }); lignes.push(cel); return ''; });
    var n=Math.max.apply(null,lignes.map(function(l){ return l.length; }).concat([0])); lignes.forEach(function(l){ while(l.length<n) l.push(''); });
    if(lignes.length) blocs.push({type:'tableau',page:null,methode:'structure Word',entetes:lignes.shift(),brut:lignes}); return ''; }
   var pPr=/<w:pPr>([\s\S]*?)<\/w:pPr>/.exec(el), sty=pPr&&/<w:pStyle w:val="([^"]+)"/.exec(pPr[1]), num=pPr&&/<w:numPr>/.test(pPr[1]), r=runs(el), t=r.t.replace(/\u0001IMG\d+\u0001/g,'').trim();
   var imgs=[]; r.t.replace(/\u0001IMG(\d+)\u0001/g,function(_,k){ imgs.push(+k); return ''; });
   if(t){ var nv=niveauTitre(sty&&sty[1]);
    if(nv) blocs.push({type:'titre',niveau:nv,texte:t,page:null,methode:'structure Word'});
    else if(num||(sty&&styles[sty[1]]&&styles[sty[1]].numId)||/^(?:liste|list)/i.test(sty?(styles[sty[1]]||{}).nom||'':'')){ var lv=pPr&&/<w:ilvl w:val="(\d+)"/.exec(pPr[1]), ni=pPr&&/<w:numId w:val="(\d+)"/.exec(pPr[1]), st2=sty?styles[sty[1]]||{}:{}, numId=ni?ni[1]:st2.numId;
     var b={type:'liste',numerotee:formatListe(numId,lv?lv[1]:'0',st2.nom||(sty&&sty[1])),items:[{texte:t,texte_md:r.md.replace(/\u0001IMG\d+\u0001/g,'').trim(),niveau:lv?+lv[1]:0}],page:null,methode:'structure Word'}; var pr=blocs[blocs.length-1]; if(pr&&pr.type==='liste'&&pr.numerotee===b.numerotee) pr.items=pr.items.concat(b.items); else blocs.push(b); }
    else blocs.push({type:'paragraphe',texte:t,texte_md:r.md.replace(/\u0001IMG\d+\u0001/g,'').trim(),page:null,methode:'structure Word'}); }
   imgs.forEach(function(k){ blocs.push({type:'image',image:k,page:null,methode:'structure Word'}); });
   return ''; });
  var texte=blocs.map(function(b){ return b.texte||(b.items?b.items.map(function(i){ return i.texte; }).join('\n'):'')||(b.brut?[b.entetes].concat(b.brut).map(function(l){ return l.join(' '); }).join('\n'):''); }).filter(Boolean).join('\n');
  return {genre:'docx',nbPages:null,pages:[{n:1,texte:texte,methode:'structure Word',qualite:qualiteTexte(texte)}],blocs:blocs,images:images.map(function(i){ return new Blob([i.donnees]); })};
 }

 /* ---------------- Excel (.xlsx) : une feuille = une section ; valeurs (pas les formules), cellules fusionnées, dates ---------------- */
 async function lireXlsx(buf){
  var z=await zipLire(buf), sst=[];
  if(z['xl/sharedStrings.xml']) dec.decode(z['xl/sharedStrings.xml']).replace(/<si>([\s\S]*?)<\/si>/g,function(_,c){ sst.push(xmlTxt(c.replace(/<rPh[\s\S]*?<\/rPh>/g,'').replace(/<[^>]+>/g,''))); return ''; });
  var fmtDate={}, xfs=[]; if(z['xl/styles.xml']){ var st=dec.decode(z['xl/styles.xml']); st.replace(/<numFmt\b[^>]*numFmtId="(\d+)"[^>]*formatCode="([^"]*)"/g,function(_,id,f){ fmtDate[id]=/[dmy]/i.test(f.replace(/"[^"]*"|\[[^\]]*\]/g,'')); return ''; }); var cx=/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(st); if(cx) cx[1].replace(/<xf\b[^>]*numFmtId="(\d+)"/g,function(_,id){ xfs.push(+id); return ''; }); }
  function estDate(s){ var id=xfs[+s]; if(id==null) return false; return (id>=14&&id<=22)||(id>=45&&id<=47)||!!fmtDate[id]; }
  function serieVersIso(n){ var d=new Date(Date.UTC(1899,11,30)+Math.round(n*86400000)); return d.toISOString().slice(0,10); }
  var noms=[], rid=[]; if(z['xl/workbook.xml']) dec.decode(z['xl/workbook.xml']).replace(/<sheet\b[^>]*>/g,function(t){ var n=/name="([^"]+)"/.exec(t), r=/r:id="([^"]+)"/.exec(t); if(n){ noms.push(xmlTxt(n[1])); rid.push(r?r[1]:null); } return t; });
  var rl={}; if(z['xl/_rels/workbook.xml.rels']) dec.decode(z['xl/_rels/workbook.xml.rels']).replace(/<Relationship\b[^>]*>/g,function(t){ var id=/Id="([^"]+)"/.exec(t), tg=/Target="([^"]+)"/.exec(t); if(id&&tg) rl[id[1]]='xl/'+tg[1].replace(/^\/?xl\//,''); return t; });
  var feuilles=noms.length?noms.map(function(n,i){ return {nom:n,chemin:(rid[i]&&rl[rid[i]])||('xl/worksheets/sheet'+(i+1)+'.xml')}; }):Object.keys(z).filter(function(k){ return /^xl\/worksheets\/sheet\d+\.xml$/.test(k); }).sort().map(function(k,i){ return {nom:'Feuille '+(i+1),chemin:k}; });
  var blocs=[], textes=[];
  feuilles.forEach(function(f,fi){ var x=f.chemin&&z[f.chemin]; if(!x) return; x=dec.decode(x); var grille=[], maxC=0;
   function col(ref){ var c=0; for(var q=0;q<ref.length;q++) c=c*26+ref.charCodeAt(q)-64; return c-1; }
   x.replace(/<row\b[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g,function(_,rn,r){ var ri=+rn-1, ligne=grille[ri]=grille[ri]||[];
    r.replace(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g,function(_,a,c){ var ref=/r="([A-Z]+)(\d+)"/.exec(a); if(!ref) return ''; var ci=col(ref[1]), t=/t="([^"]+)"/.exec(a), s=/s="(\d+)"/.exec(a), v=c&&/<v>([\s\S]*?)<\/v>/.exec(c), is=c&&/<is>([\s\S]*?)<\/is>/.exec(c), val='';
     if(t&&t[1]==='s'&&v) val=sst[+v[1]]||''; else if(t&&t[1]==='inlineStr'&&is) val=xmlTxt(is[1].replace(/<[^>]+>/g,'')); else if(t&&t[1]==='b'&&v) val=v[1]==='1'?'VRAI':'FAUX'; else if(t&&t[1]==='str'&&v) val=xmlTxt(v[1]); else if(v){ val=xmlTxt(v[1]); if(s&&estDate(s[1])&&isFinite(+val)){ var d=serieVersIso(+val); val=d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(0,4); } else if(isFinite(+val)) val=String(+(+val).toPrecision(15)).replace('.',','); }
     ligne[ci]=String(val).replace(/\s+/g,' ').trim(); maxC=Math.max(maxC,ci+1); return ''; }); return ''; });
   /* cellules fusionnées : la valeur de la cellule d'origine est reportée sur toute la zone */
   x.replace(/<mergeCell ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/g,function(_,c1,r1,c2,r2){ var v=(grille[+r1-1]||[])[col(c1)]; if(v==null||v==='') return ''; for(var r=+r1-1;r<=+r2-1;r++){ grille[r]=grille[r]||[]; for(var c=col(c1);c<=col(c2);c++) if(!grille[r][c]) grille[r][c]=v; } return ''; });
   var L=grille.filter(function(l){ return l&&l.some(Boolean); }).map(function(l){ var o=[]; for(var c=0;c<maxC;c++) o.push(l[c]||''); return o; });
   /* colonnes entièrement vides retirées */
   var garder=[]; for(var c=0;c<maxC;c++) if(L.some(function(l){ return l[c]; })) garder.push(c); L=L.map(function(l){ return garder.map(function(c){ return l[c]; }); });
   blocs.push({type:'titre',niveau:1,texte:f.nom,page:fi+1,methode:'structure Excel'});
   if(L.length){ var ent=L[0].every(function(v){ return v&&lireNombre(v)===null&&!lireDate(v); })?L.shift():null; blocs.push({type:'tableau',page:fi+1,methode:'structure Excel',entetes:ent,brut:L,feuille:f.nom}); }
   textes.push({n:fi+1,texte:f.nom+'\n'+(L.map(function(l){ return l.join('\t'); }).join('\n')),methode:'structure Excel'}); });
  textes.forEach(function(p){ p.qualite=qualiteTexte(p.texte); });
  return {genre:'xlsx',nbPages:feuilles.length,pages:textes,blocs:blocs};
 }

 /* ---------------- PowerPoint (.pptx) : titres, textes, tableaux, notes de diapositives ---------------- */
 async function lirePptx(buf){
  var z=await zipLire(buf), diapos=Object.keys(z).filter(function(k){ return /^ppt\/slides\/slide\d+\.xml$/.test(k); }).sort(function(a,b){ return (+/(\d+)\.xml$/.exec(a)[1])-(+/(\d+)\.xml$/.exec(b)[1]); });
  var blocs=[], pages=[], images=[];
  diapos.forEach(function(k,i){ var n=i+1, x=dec.decode(z[k]), titre='', autres=[], tabs=[];
   x.replace(/<p:sp\b[\s\S]*?<\/p:sp>/g,function(sp){ var ph=/<p:ph\b[^>]*type="(title|ctrTitle)"/.test(sp), paras=[]; sp.replace(/<a:p\b[\s\S]*?<\/a:p>/g,function(p){ var t=''; p.replace(/<a:t>([\s\S]*?)<\/a:t>/g,function(_,v){ t+=xmlTxt(v); return ''; }); if(t.trim()) paras.push(t.trim()); return ''; }); if(ph&&!titre) titre=paras.join(' '); else autres=autres.concat(paras); return ''; });
   x.replace(/<a:tbl>[\s\S]*?<\/a:tbl>/g,function(tb){ var L=[]; tb.replace(/<a:tr\b[\s\S]*?<\/a:tr>/g,function(tr){ var c=[]; tr.replace(/<a:tc\b[\s\S]*?<\/a:tc>/g,function(tc){ var t=[]; tc.replace(/<a:t>([\s\S]*?)<\/a:t>/g,function(_,v){ t.push(xmlTxt(v)); return ''; }); c.push(t.join(' ').trim()); return ''; }); L.push(c); return ''; }); if(L.length) tabs.push(L); return ''; });
   var notes=''; var rels=z['ppt/slides/_rels/slide'+/(\d+)\.xml$/.exec(k)[1]+'.xml.rels']; if(rels){ var m=/Target="\.\.\/notesSlides\/(notesSlide\d+\.xml)"/.exec(dec.decode(rels)); if(m&&z['ppt/notesSlides/'+m[1]]){ var nx=dec.decode(z['ppt/notesSlides/'+m[1]]), np=[]; nx.replace(/<a:p\b[\s\S]*?<\/a:p>/g,function(p){ var t=''; p.replace(/<a:t>([\s\S]*?)<\/a:t>/g,function(_,v){ t+=xmlTxt(v); return ''; }); if(t.trim()&&!/^\d+$/.test(t.trim())) np.push(t.trim()); return ''; }); notes=np.join('\n'); } }
   blocs.push({type:'titre',niveau:1,texte:'Diapositive '+n+(titre?' : '+titre:''),page:n,methode:'structure PowerPoint'});
   if(autres.length) blocs.push({type:'liste',numerotee:false,items:autres.map(function(t){ return {texte:t}; }),page:n,methode:'structure PowerPoint'});
   tabs.forEach(function(L){ blocs.push({type:'tableau',page:n,methode:'structure PowerPoint',entetes:L.shift(),brut:L}); });
   if(notes) blocs.push({type:'notes',texte:notes,page:n,methode:'notes de la diapositive'});
   var tx=[titre].concat(autres).concat(tabs.map(function(L){ return L.map(function(l){ return l.join(' '); }).join('\n'); })).concat(notes?['Notes : '+notes]:[]).filter(Boolean).join('\n');
   pages.push({n:n,texte:tx,methode:'structure PowerPoint',qualite:qualiteTexte(tx)}); });
  Object.keys(z).filter(function(k){ return /^ppt\/media\/.+\.(png|jpe?g|gif|bmp)$/i.test(k); }).forEach(function(k){ images.push(new Blob([z[k]])); });
  return {genre:'pptx',nbPages:diapos.length,pages:pages,blocs:blocs,images:images};
 }

 /* ---------------- images, scans, photos : OCR français + une ligne de description factuelle ---------------- */
 async function lireImage(blob,opt){
  var bm=await createImageBitmap(blob), k=Math.min(1,2200/Math.max(bm.width,bm.height)), c=canvas(Math.round(bm.width*k),Math.round(bm.height*k)); c.getContext('2d').drawImage(bm,0,0,c.width,c.height);
  var o={texte:'',confiance:0}, err=null; if(opt.ocr!==false){ try{ o=await ocrCanvas(c); }catch(e){ err=String(e&&e.message||e); } ocrFin(); }
  var t=o.texte.trim(), mots=t?t.split(/\s+/).length:0, desc='Image de '+bm.width+' × '+bm.height+' px'+(mots?', texte reconnu : '+mots+' mot'+(mots>1?'s':''):', aucun texte reconnu')+'.';
  var blocs=[{type:'image',image:0,page:1,methode:'image',description:desc}];
  if(t) t.split(/\n{2,}/).forEach(function(p){ if(p.trim()) blocs.push({type:'paragraphe',texte:p.replace(/\n/g,' ').trim(),texte_md:p.replace(/\n/g,' ').trim(),page:1,methode:'OCR (confiance '+o.confiance+' %)'}); });
  return {genre:'image',nbPages:1,pages:[{n:1,texte:t,methode:t?'OCR (confiance '+o.confiance+' %)':'image',qualite:qualiteTexte(t),ocr_erreur:err,lue:!err,manque:err?'OCR impossible : '+err:null}],blocs:blocs,images:[blob]};
 }

 /* ---------------- texte brut ---------------- */
 function lireTexteBrut(t){ var blocs=[]; String(t).split(/\n{2,}/).forEach(function(p){ var s=p.trim(); if(!s) return; var m=/^(#{1,6})\s+(.*)$/.exec(s); if(m) blocs.push({type:'titre',niveau:m[1].length,texte:m[2],page:1,methode:'texte'}); else if(/^\s*[-•*]\s+/.test(s)) blocs.push({type:'liste',numerotee:false,items:s.split(/\n/).map(function(l){ return {texte:l.replace(/^\s*[-•*]\s+/,'')}; }),page:1,methode:'texte'}); else blocs.push({type:'paragraphe',texte:s.replace(/\n/g,' '),texte_md:s.replace(/\n/g,' '),page:1,methode:'texte'}); });
  return {genre:'texte',nbPages:1,pages:[{n:1,texte:String(t),methode:'texte',qualite:qualiteTexte(t)}],blocs:blocs}; }

 /* ============================================================
    Tableaux typés, champs-clés, planning
    ============================================================ */
 var CLES_COL=[
  ['code',/^(code|n°|no|num|id|ref|repere|wbs)\b/],
  ['antecedents',/(antecedent|predecesseur|lien|depend)/],
  ['titulaire',/(titulaire|entreprise|responsable|intervenant|societe|attributaire|lot titulaire)/],
  ['duree',/^(duree|dur\.?)/],
  ['marge',/(marge|flottement|float)/],
  ['debut_tard',/(debut|deb\.?)\s*(au plus )?tard/],['fin_tard',/fin\s*(au plus )?tard/],
  ['debut_tot',/(debut|deb\.?)\s*(au plus )?tot|^debut$|^deb\.?$|^date de debut/],['fin_tot',/fin\s*(au plus )?tot|^fin$|^date de fin/],
  ['titre',/(tache|libelle|designation|activite|nom|intitule|ouvrage|description)/]
 ];
 function roleColonne(h){ var n=norm(h); for(var i=0;i<CLES_COL.length;i++) if(CLES_COL[i][1].test(n)) return CLES_COL[i][0]; return null; }
 var TYPE_ROLE={code:'code',duree:'nombre',marge:'nombre',debut_tot:'date',fin_tot:'date',debut_tard:'date',fin_tard:'date'};
 function nomColonne(h,i,pris){ var b=norm(h).replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'')||('colonne_'+(i+1)), n=b, k=2; while(pris[n]) n=b+'_'+(k++); pris[n]=1; return n; }
 function typerTableau(b,idTab){
  var ent=b.entetes||b.brut[0].map(function(_,i){ return 'Colonne '+(i+1); }), pris={}, roles=ent.map(roleColonne);
  /* deux colonnes « Début » sans précision : la 1re = au plus tôt, la 2de = au plus tard (idem Fin) */
  ['debut_tot','fin_tot'].forEach(function(r){ var idx=roles.map(function(x,i){ return x===r?i:-1; }).filter(function(i){ return i>=0; }); if(idx.length===2) roles[idx[1]]=r.replace('tot','tard'); });
  var colonnes=ent.map(function(h,i){ var types={}; b.brut.forEach(function(l){ var c=typer(l[i]); types[c.type]=(types[c.type]||0)+1; }); delete types.vide; var dom=Object.keys(types).sort(function(a,c){ return types[c]-types[a]; })[0]||'texte';
   return {nom:nomColonne(h,i,pris),titre:h,role:roles[i],type:TYPE_ROLE[roles[i]]||(dom==='code'&&(types.code||0)<b.brut.length*0.6?'texte':dom)}; });
  var lignes=b.brut.map(function(l,ri){ var o={}; colonnes.forEach(function(c,i){ var v=typer(l[i],c.type==='texte'?'texte':c.type); if(c.type==='texte'&&v.type!=='vide'){ v={t:v.t,v:v.t,type:'texte'}; } o[c.nom]=v; }); return o; });
  return {id:idTab,type:'tableau',page:b.page,pages:b.pages||(b.page!=null?[b.page]:[]),methode:b.methode,feuille:b.feuille||null,colonnes:colonnes,lignes:lignes,lignes_par_page:b.lignes_par_page||null};
 }
 var RE_LIEN=/([A-Za-z][A-Za-z0-9_.\-]*?)\s*(FS|SS|FF|SF|FD|DD|DF)?\s*([+\-−]\s*\d+(?:[.,]\d+)?)?\s*(?:j(?:o|c|ours?)?|d|days?)?$/i;
 var TYPE_FR={FD:'FS',DD:'SS',FF:'FF',DF:'SF',FS:'FS',SS:'SS',SF:'SF'};
 function lireLiens(t){ var s=String(t||'').trim(); if(!s) return {liens:[],a_verifier:false}; var out=[], douteux=false;
  s.split(/\s*[;,]\s*/).forEach(function(p){ if(!p) return; var m=RE_LIEN.exec(p.replace(/\s+/g,' ')); if(!m||!/^[A-Z]/i.test(m[1])||m[1].length>12){ douteux=true; out.push({texte:p,tache:null,type:null,decalage:null,a_verifier:true}); return; }
   var typ=m[2]?TYPE_FR[m[2].toUpperCase()]:'FS', dec=m[3]?+m[3].replace(/\s/g,'').replace('−','-').replace(',','.'):0;
   out.push({texte:p,tache:m[1].toUpperCase(),type:typ,decalage:dec}); });
  return {liens:out,a_verifier:douteux}; }
 function extrairePlanning(tables,docId){
  var best=null; tables.forEach(function(t){ var r={}; t.colonnes.forEach(function(c){ if(c.role) r[c.role]=c.nom; }); var score=['code','titre','duree','debut_tot','fin_tot'].filter(function(k){ return r[k]; }).length; if(score>=4&&(!best||score>best.score)) best={t:t,r:r,score:score}; });
  if(!best) return null;
  var t=best.t, r=best.r, taches=[], verifs=[];
  t.lignes.forEach(function(l,i){ var g=function(k){ return r[k]?l[r[k]]:null; }, code=g('code'), titre=g('titre');
   if(!code||!code.t) return;
   var page=pageDeLigne(t,i), dur=g('duree'), mg=g('marge'), lk=lireLiens(g('antecedents')&&g('antecedents').t);
   var o={code:code.t,titre:titre?titre.t:'',titulaire:g('titulaire')?g('titulaire').t:'',duree:dur?dur.v:null,debut_tot:g('debut_tot')?g('debut_tot').v:null,fin_tot:g('fin_tot')?g('fin_tot').v:null,debut_tard:g('debut_tard')?g('debut_tard').v:null,fin_tard:g('fin_tard')?g('fin_tard').v:null,marge:mg?mg.v:null,antecedents:lk.liens,provenance:{document:docId,page:page,methode:t.methode,tableau:t.id,ligne:i+1}};
   o.genre=/jalon/i.test(o.titre)?'jalon':(o.duree===0?'evenement':'tache');
   var manque=['duree','debut_tot','fin_tot'].filter(function(k){ return o[k]===null; }); if(manque.length||lk.a_verifier){ o.a_verifier=manque.concat(lk.a_verifier?['antecedents']:[]); verifs.push({page:page,raison:'Planning, tâche '+o.code+' : à vérifier ('+o.a_verifier.join(', ')+')'}); }
   taches.push(o); });
  var p={tableau:t.id,taches:taches,jalons:taches.filter(function(x){ return x.genre==='jalon'; }).map(function(x){ return x.code; }),nb_taches:taches.filter(function(x){ return x.genre==='tache'; }).length,nb_jalons:taches.filter(function(x){ return x.genre==='jalon'; }).length,a_verifier:verifs};
  p.controle=verifierPlanning(p); return p;
 }
 function pageDeLigne(t,i){ if(!t.lignes_par_page) return t.page; var k=0; for(var j=0;j<t.lignes_par_page.length;j++){ k+=t.lignes_par_page[j][1]; if(i<k) return t.lignes_par_page[j][0]; } return t.page; }
 /* contrôle sans IA : début + durée = fin (convention détectée), marge = écart entre tôt et tard */
 function jours(a,b){ return Math.round((Date.parse(b)-Date.parse(a))/86400000); }
 function ouvres(a,b,samedi){ var d=new Date(a+'T00:00:00Z'), f=new Date(b+'T00:00:00Z'), n=0, s=d<=f?1:-1; while((s>0?d<f:d>f)){ d.setUTCDate(d.getUTCDate()+s); var w=d.getUTCDay(); if(w!==0&&(samedi||w!==6)) n+=s; } return n; }
 var CONVENTIONS={
  'calendaire, fin incluse':function(t){ return jours(t.debut_tot,t.fin_tot)===Math.max(t.duree-1,0); },
  'calendaire, fin exclue':function(t){ return jours(t.debut_tot,t.fin_tot)===t.duree; },
  'jours ouvrés (lun–ven), fin incluse':function(t){ return ouvres(t.debut_tot,t.fin_tot,false)===Math.max(t.duree-1,0); },
  'jours ouvrés (lun–sam), fin incluse':function(t){ return ouvres(t.debut_tot,t.fin_tot,true)===Math.max(t.duree-1,0); }
 };
 function verifierPlanning(p){
  var T=p.taches.filter(function(t){ return t.duree!=null&&t.debut_tot&&t.fin_tot; }), best=null;
  Object.keys(CONVENTIONS).forEach(function(k){ var n=T.filter(function(t){ return t.duree===0?t.debut_tot===t.fin_tot||jours(t.debut_tot,t.fin_tot)===0:CONVENTIONS[k](t); }).length; if(!best||n>best.n) best={k:k,n:n}; });
  var f=best?CONVENTIONS[best.k]:null, ecarts=[];
  var res=p.taches.map(function(t){ var r={code:t.code};
   if(f&&t.duree!=null&&t.debut_tot&&t.fin_tot) r.duree_ok=t.duree===0?jours(t.debut_tot,t.fin_tot)===0:f(t);
   if(t.debut_tot&&t.debut_tard){ r.marge_calculee=jours(t.debut_tot,t.debut_tard); r.marge_ok=t.marge==null?null:r.marge_calculee===t.marge; }
   if(r.duree_ok===false||r.marge_ok===false) ecarts.push({code:t.code,page:t.provenance.page,duree_ok:r.duree_ok,marge_ok:r.marge_ok}); return r; });
  return {convention:best?best.k:null,taches_controlees:T.length,coherentes:best?best.n:0,ecarts:ecarts,detail:res};
 }
 /* champs-clés par règles simples (pas d'IA) */
 var RE_ENT=/\b([A-ZÀ-Ý][\wÀ-ÿ&'’.\- ]{1,60}?\s(?:SARL|SAS|SASU|SA|SUARL|GIE|EURL|SNC|& Fils|et Fils))\b/g, RE_REF=/\b(?:[A-Z]{2,6}[_\-]){2,}[A-Z0-9_\-]{2,}\b|\b(?:réf\.?|référence|n°)\s*[:.]?\s*([A-Z0-9][A-Z0-9\/._\-]{2,})/gi;
 function champs(doc){
  var dates=[], montants=[], ents={}, codes={}, refs=[];
  doc.pages.forEach(function(p){ var t=p.texte||'', m;
   var re=new RegExp(RE_DATE_NUM.source,'g'); while((m=re.exec(t))){ var d=iso(+m[3],+m[2],+m[1]); dates.push({texte:m[0],iso:d,page:p.n,methode:p.methode,a_verifier:!d||undefined}); }
   re=new RegExp(RE_DATE_TXT.source,'gi'); while((m=re.exec(t))){ var d2=lireDate(m[0]); dates.push({texte:m[0],iso:d2,page:p.n,methode:p.methode,a_verifier:!d2||undefined}); }
   lireMontants(t).forEach(function(x){ montants.push(Object.assign(x,{page:p.n,methode:p.methode})); });
   RE_ENT.lastIndex=0; while((m=RE_ENT.exec(t))){ var e=m[1].replace(/\s+/g,' ').trim(); ents[e]=ents[e]||{nom:e,pages:[]}; if(ents[e].pages.indexOf(p.n)<0) ents[e].pages.push(p.n); }
   RE_REF.lastIndex=0; while((m=RE_REF.exec(t))){ refs.push({texte:m[0].trim(),page:p.n}); }
   (t.match(/\b(?:[A-Z]{1,4}\d{1,4}|EXE\d*|PRO\d*|DCE\d*|APS|APD)\b/g)||[]).forEach(function(c){ codes[c]=codes[c]||{code:c,pages:[]}; if(codes[c].pages.indexOf(p.n)<0) codes[c].pages.push(p.n); }); });
  (doc.tableaux||[]).forEach(function(t){ t.colonnes.forEach(function(c){ if(c.role==='titulaire') t.lignes.forEach(function(l){ var v=l[c.nom]&&l[c.nom].t; if(v){ ents[v]=ents[v]||{nom:v,pages:[]}; } }); }); });
  return {dates:dates,montants:montants,entreprises:Object.keys(ents).map(function(k){ return ents[k]; }),codes:Object.keys(codes).map(function(k){ return codes[k]; }),references:refs};
 }

 /* ---------------- qualité ---------------- */
 function noter(doc,src){
  var douteuses=[], lisible=100, sym=100, tabs=100;
  doc.pages.forEach(function(p){ var q=p.qualite||qualiteTexte(p.texte); if(q.abime){ douteuses.push({page:p.n,raison:'texte abîmé (lettres isolées '+(q.ratio_lettres_isolees||0)+', suites éclatées '+(q.suites_eclatees||0)+')'}); lisible=Math.min(lisible,q.score); }
   if(q.vide&&doc.genre==='pdf'&&!(p.methode||'').startsWith('OCR')) douteuses.push({page:p.n,raison:'page sans texte'+(p.ocr_erreur?' (OCR impossible : '+p.ocr_erreur+')':'')});
   if(p.ocr_confiance!=null&&p.ocr_confiance<70) douteuses.push({page:p.n,raison:'OCR peu sûr ('+p.ocr_confiance+' %)'}); });
  /* symboles : chaque symbole présent dans la source doit se retrouver dans le texte produit */
  if(src&&src.symboles){ var out=compteSymboles(doc._md||''); Object.keys(src.symboles).forEach(function(c){ if(c===' ') return; if((out[c]||0)<src.symboles[c]){ sym=Math.min(sym,Math.round(100*(out[c]||0)/src.symboles[c])); douteuses.push({page:null,raison:'symbole « '+c+' » : '+(out[c]||0)+' sur '+src.symboles[c]+' conservés'}); } }); }
  (doc.tableaux||[]).forEach(function(t){ var vides=0, total=0; t.lignes.forEach(function(l){ t.colonnes.forEach(function(c){ total++; if(l[c.nom].type==='vide') vides++; if(l[c.nom].a_verifier) douteuses.push({page:t.page,raison:'tableau '+t.id+', colonne « '+c.titre+' » : valeur à vérifier ('+l[c.nom].t+')'}); }); }); if(total&&vides/total>0.5){ tabs=Math.min(tabs,60); douteuses.push({page:t.page,raison:'tableau '+t.id+' très incomplet'}); } });
  if(doc.planning) doc.planning.a_verifier.forEach(function(v){ douteuses.push(v); });
  var note=Math.round((lisible*0.5)+(sym*0.25)+(tabs*0.25));
  return {note:note,texte_lisible:lisible,symboles_conserves:sym,tableaux_conserves:tabs,pages_douteuses:douteuses};
 }


 /* ---------------- évolution entre deux versions d'un même document (relu en entier, comparé à la version précédente) ---------------- */
 function comparer(av,ap){
  var det=[], nt=function(t){ return String(t||'').replace(/\s+/g,' ').trim(); };
  var pa=av.pages||[], pb=ap.pages||[];
  if(pa.length!==pb.length) det.push({quoi:'pages',texte:'Nombre de pages : '+pa.length+' → '+pb.length});
  var modP=[]; for(var i=0;i<Math.min(pa.length,pb.length);i++) if(nt(pa[i].texte)!==nt(pb[i].texte)) modP.push(pb[i].n);
  if(modP.length) det.push({quoi:'pages',texte:'Texte modifié page'+(modP.length>1?'s ':' ')+modP.join(', ')});
  var cle=function(t,l){ var c=t.colonnes[0]; return c&&l[c.nom]?nt(l[c.nom].t):''; };
  (ap.tableaux||[]).forEach(function(tb,k){ var ta=(av.tableaux||[])[k]; if(!ta){ det.push({quoi:'tableau',texte:'Nouveau tableau '+tb.id+' ('+tb.lignes.length+' lignes)'}); return; }
   var A={}, B={}; ta.lignes.forEach(function(l){ A[cle(ta,l)]=l; }); tb.lignes.forEach(function(l){ B[cle(tb,l)]=l; });
   var plus=Object.keys(B).filter(function(x){ return x&&!A[x]; }), moins=Object.keys(A).filter(function(x){ return x&&!B[x]; }), mod=[];
   Object.keys(B).forEach(function(x){ if(!x||!A[x]) return; var ch=[]; tb.colonnes.forEach(function(c){ var o=A[x][c.nom], n=B[x][c.nom]; if(nt(o&&o.t)!==nt(n&&n.t)) ch.push(c.titre+' : '+(nt(o&&o.t)||'—')+' → '+(nt(n&&n.t)||'—')); }); if(ch.length) mod.push(x+' ('+ch.join(' ; ')+')'); });
   if(plus.length) det.push({quoi:'tableau',texte:'Tableau '+tb.id+' — ligne'+(plus.length>1?'s':'')+' ajoutée'+(plus.length>1?'s':'')+' : '+plus.join(', ')});
   if(moins.length) det.push({quoi:'tableau',texte:'Tableau '+tb.id+' — ligne'+(moins.length>1?'s':'')+' retirée'+(moins.length>1?'s':'')+' : '+moins.join(', ')});
   mod.forEach(function(m){ det.push({quoi:'tableau',texte:'Tableau '+tb.id+' — modifié : '+m}); }); });
  if((av.tableaux||[]).length>(ap.tableaux||[]).length) det.push({quoi:'tableau',texte:'Tableaux retirés : '+(av.tableaux.length-ap.tableaux.length)});
  var ma=(av.champs&&av.champs.montants||[]).map(function(m){ return m.texte; }), mb=(ap.champs&&ap.champs.montants||[]).map(function(m){ return m.texte; });
  var mp=mb.filter(function(x){ return ma.indexOf(x)<0; }), mm=ma.filter(function(x){ return mb.indexOf(x)<0; });
  if(mp.length||mm.length) det.push({quoi:'montants',texte:'Montants : '+(mm.length?'retiré '+mm.join(', '):'')+(mm.length&&mp.length?' ; ':'')+(mp.length?'ajouté '+mp.join(', '):'')});
  if(ap.planning&&av.planning){ var n1=ap.planning.nb_taches-av.planning.nb_taches, j1=ap.planning.nb_jalons-av.planning.nb_jalons; if(n1||j1) det.push({quoi:'planning',texte:'Planning : '+av.planning.nb_taches+' → '+ap.planning.nb_taches+' tâches, '+av.planning.nb_jalons+' → '+ap.planning.nb_jalons+' jalons'}); }
  var resume=det.length?det.length+' changement'+(det.length>1?'s':'')+' : '+det.slice(0,3).map(function(d){ return d.texte; }).join(' · ')+(det.length>3?' · …':''):'Aucun changement de contenu (fichier ré-enregistré).';
  return {depuis:av.id,resume:resume,details:det,le:new Date().toISOString()};
 }
 /* ============================================================
    Document → JSON (source unique) → Markdown (généré)
    ============================================================ */
 async function extraireDocument(file,meta,opt){
  opt=opt||{}; var t0=performance.now(), buf=await file.arrayBuffer(), hash=await sha256(buf), genre=meta.genre;
  var r;
  if(genre==='pdf') r=await lirePdf(buf,opt);
  else if(genre==='docx') r=await lireDocx(buf);
  else if(genre==='xlsx') r=await lireXlsx(buf);
  else if(genre==='pptx') r=await lirePptx(buf);
  else if(genre==='image') r=await lireImage(file,opt);
  else if(genre==='texte') r=lireTexteBrut(dec.decode(buf));
  else r={genre:genre,nbPages:null,pages:[],blocs:[]};
  var id=meta.id, nT=0, symSrc={};
  (r.pages||[]).forEach(function(p){ var s=p.symboles_source||compteSymboles(p.texte); Object.keys(s).forEach(function(c){ symSrc[c]=(symSrc[c]||0)+s[c]; }); });
  var tableaux=[], blocs=[];
  (r.blocs||[]).forEach(function(b){ if(b.type==='tableau'&&b.brut&&!b.brut.length&&b.entetes){ b.brut=[b.entetes]; b.entetes=null; }
   if(b.type==='tableau'&&b.brut&&b.brut.length){ var tt=typerTableau(b,'T'+(++nT)); tableaux.push(tt); blocs.push({type:'tableau',ref:tt.id,page:tt.page}); } else if(b.type!=='tableau') blocs.push(b); });
  var methodes={}; (r.pages||[]).forEach(function(p){ methodes[p.methode]=(methodes[p.methode]||0)+1; });
  var doc={format:'been11-doc',version:VERSION_EXTRACTION,id:id,
   source:{nom:meta.nom,type:meta.type||'',sous_type:meta.sousType||'',lot:meta.lot||'',rubrique:meta.rubrique,genre:r.genre,mime:file.type||'',taille:buf.byteLength,sha256:hash,depose_le:meta.depose_le,par:meta.par||null},
   extraction:{version:VERSION_EXTRACTION,methode:Object.keys(methodes).join(' + ')||genre,methodes_par_page:(r.pages||[]).map(function(p){ return {page:p.n,methode:p.methode}; }),duree_ms:0,ia:false},
   pages:(r.pages||[]).map(function(p){ return {n:p.n,texte:p.texte||'',methode:p.methode}; }),
   blocs:blocs,tableaux:tableaux,images:[],planning:null,champs:null,qualite:null,ia:null};
  doc.genre=r.genre; doc.nbPages=r.nbPages;
  /* dessins : description factuelle ; renvoi vers un tableau du document quand il porte les mêmes données */
  var tabDates=tableaux.filter(function(t){ return t.colonnes.some(function(c){ return c.type==='date'; }); })[0];
  doc.blocs.forEach(function(b){ if(b.type==='dessin'){ b.description='Dessin vectoriel'+(b.rectangles>=10?' composé de barres et de formes ('+b.chemins+' tracés)':' ('+b.chemins+' tracés)')+(tabDates?'. Les données correspondantes sont dans le tableau '+tabDates.id+' (page '+tabDates.page+').':'. Aucune valeur n’est lue sur ce dessin.'); } });
  doc.planning=(meta.ent==='pla'||/planning/i.test(meta.type||'')||tableaux.some(function(t){ return t.colonnes.some(function(c){ return c.role==='antecedents'||c.role==='marge'; }); }))?extrairePlanning(tableaux,id):null;
  doc.champs=champs(doc);
  /* MARQUEUR DE LECTURE : le fichier a-t-il été parcouru et lu à 100 % ? valable seulement pour cette empreinte et cette version d'extraction */
  var pgs=r.pages||[], manques=[];
  pgs.forEach(function(p){ if(p.lue===false) manques.push({page:p.n,raison:p.manque||'page non lue'}); if(p.images_manquantes) manques.push({page:p.n,raison:'images au-delà de la limite non extraites'}); });
  var attendues=r.nbPages||pgs.length; if(r.genre==='pdf'&&pgs.filter(Boolean).length!==attendues) manques.push({page:null,raison:'pages parcourues : '+pgs.filter(Boolean).length+' sur '+attendues});
  doc.lecture={complete:!manques.length,pourcentage:attendues?Math.round(100*(attendues-manques.filter(function(m){ return m.page!=null; }).length)/attendues):100,pages_total:attendues||null,pages_lues:pgs.filter(function(p){ return p&&p.lue!==false; }).length,manques:manques,sha256:hash,version:VERSION_EXTRACTION,le:new Date().toISOString()};
  doc._images=(r.images||[]); doc._captures=(r.pages||[]).filter(function(p){ return p.capture; }).map(function(p){ return {page:p.n,blob:p.capture}; });
  doc._pdfImages=(r.pages||[]).reduce(function(a,p){ (p.images||[]).forEach(function(b){ a.push({page:p.n,blob:b}); }); return a; },[]);
  doc._md=versMarkdown(doc); doc.qualite=noter(doc,{symboles:symSrc}); doc._md=versMarkdown(doc);
  doc.extraction.duree_ms=Math.round(performance.now()-t0);
  return doc;
 }
 /* Markdown généré depuis le JSON (même source) */
 function celluleMd(v){ return mdEsc(v&&v.t!=null?v.t:''); }
 function tableauMd(t,de,a){ var h='| '+t.colonnes.map(function(c){ return mdEsc(c.titre); }).join(' | ')+' |\n|'+t.colonnes.map(function(c){ return c.type==='nombre'||c.type==='montant'?' ---: ':' --- '; }).join('|')+'|\n';
  return h+t.lignes.slice(de||0,a==null?t.lignes.length:a).map(function(l){ return '| '+t.colonnes.map(function(c){ return celluleMd(l[c.nom]); }).join(' | ')+' |'; }).join('\n'); }
 function versMarkdown(doc){
  var s=doc.source, L=[], q=doc.qualite;
  L.push('# '+(s.titre||s.nom.replace(/\.[A-Za-z0-9]+$/,'')),'');
  L.push('- Fichier d’origine : '+s.nom,'- Type : '+(s.type||doc.genre)+(s.sous_type?' · '+s.sous_type:''),'- Lot : '+(s.lot||'—'),'- Rubrique : '+s.rubrique,'- Déposé le : '+String(s.depose_le||'').slice(0,10)+(s.par&&s.par.nom?' par '+s.par.nom+(s.par.societe?' ('+s.par.societe+')':''):''));
  if(doc.nbPages) L.push('- Pages : '+doc.nbPages);
  L.push('- Méthode d’extraction : '+doc.extraction.methode,'- Empreinte SHA-256 : '+s.sha256);
  if(doc.lecture) L.push('- Lecture : '+(doc.lecture.complete?'complète (100 %)':'incomplète ('+doc.lecture.pourcentage+' %) — '+doc.lecture.manques.map(function(m){ return (m.page!=null?'p.'+m.page+' : ':'')+m.raison; }).join(' ; ')));
  if(q) L.push('- Qualité : '+q.note+'/100'+(q.pages_douteuses.length?' — '+q.pages_douteuses.length+' point(s) à vérifier':''));
  if(doc.transcription) L.push('- Transcription : '+doc.transcription.statut+(doc.transcription.fichier?' ('+doc.transcription.fichier+')':''));
  if(doc.evolution) L.push('- Évolution depuis '+doc.evolution.depuis+' : '+doc.evolution.resume);
  L.push('','---','');
  if(doc.evolution&&doc.evolution.details.length){ L.push('## Nota — évolution depuis '+doc.evolution.depuis,''); doc.evolution.details.forEach(function(d){ L.push('- '+d.texte); }); L.push(''); }
  var page=0, tabs={}, parPage=doc.genre!=='xlsx'&&doc.genre!=='pptx'&&doc.nbPages; doc.tableaux.forEach(function(t){ tabs[t.id]=t; });
  var allerA=function(P){ if(!parPage||P==null) return; while(page<P){ page++; L.push('### Page '+page,''); } };
  doc.blocs.forEach(function(b){
   allerA(b.page);
   if(b.type==='titre') L.push('#'.repeat(Math.min(6,(doc.genre==='pdf'?b.niveau+1:b.niveau+1)))+' '+b.texte,'');
   else if(b.type==='paragraphe') L.push(b.texte_md||b.texte,'');
   else if(b.type==='liste') L.push(b.items.map(function(it,i){ return '  '.repeat(it.niveau||0)+(b.numerotee?(it.num||(i+1))+'. ':'- ')+(it.texte_md||it.texte); }).join('\n'),'');
   else if(b.type==='notes') L.push('> Notes : '+b.texte.replace(/\n/g,'\n> '),'');
   else if(b.type==='tableau'){ var t=tabs[b.ref]; L.push('**Tableau '+t.id+'**'+(t.titre?' — '+t.titre:'')+(t.feuille?' — feuille « '+t.feuille+' »':'')+(t.pages&&t.pages.length>1?' (pages '+t.pages.join(', ')+')':''),'');
    /* tableau sur plusieurs pages : coupé à chaque page, en-têtes répétés */
    if(parPage&&t.lignes_par_page&&t.lignes_par_page.length>1){ var k=0; t.lignes_par_page.forEach(function(lp,j){ if(j>0){ allerA(lp[0]); L.push('**Tableau '+t.id+' (suite)**',''); } L.push(tableauMd(t,k,k+lp[1]),''); k+=lp[1]; }); }
    else L.push(tableauMd(t),''); }
   else if(b.type==='image') L.push('['+(b.ref||('image '+b.image))+']'+(b.description?' '+b.description:''),'');
   else if(b.type==='dessin') L.push((b.ref?'['+b.ref+'] ':'')+'*'+b.description+'*','');
  });
  allerA(doc.nbPages);
  if(doc.planning){ var p=doc.planning, c=p.controle; L.push('## Planning (lu par le code)','','- Tâches : '+p.nb_taches+' · Jalons : '+p.nb_jalons+(p.taches.length-p.nb_taches-p.nb_jalons?' · Autres lignes : '+(p.taches.length-p.nb_taches-p.nb_jalons):''),'- Convention des durées : '+(c.convention||'non déterminée'),'- Contrôle début + durée = fin : '+c.coherentes+' / '+c.taches_controlees+(c.ecarts.length?' — écarts : '+c.ecarts.map(function(e){ return e.code; }).join(', '):''),'');
   L.push('| Code | Liens (antécédent, type, décalage) |','| --- | --- |'); p.taches.forEach(function(t){ if(t.antecedents.length) L.push('| '+mdEsc(t.code)+' | '+t.antecedents.map(function(a){ return a.tache?a.tache+' '+a.type+(a.decalage>=0?'+':'')+a.decalage:'à vérifier : '+mdEsc(a.texte); }).join(' ; ')+' |'); }); L.push(''); }
  if(q&&q.pages_douteuses.length){ L.push('## Points à vérifier',''); q.pages_douteuses.forEach(function(d){ L.push('- '+(d.page!=null?'Page '+d.page+' : ':'')+d.raison); }); L.push(''); }
  return L.join('\n').replace(/\n{3,}/g,'\n\n').trim()+'\n';
 }
 /* JSON publié (sans les champs internes) */
 function versJson(doc){ var o={}; Object.keys(doc).forEach(function(k){ if(k.charAt(0)!=='_') o[k]=doc[k]; }); return JSON.stringify(o,null,1); }

 G.BeenProX={VERSION:VERSION_EXTRACTION,extraireDocument:extraireDocument,versMarkdown:versMarkdown,versJson:versJson,verifierPlanning:verifierPlanning,comparer:comparer,lireLiens:lireLiens,lireDate:lireDate,lireMontants:lireMontants,qualiteTexte:qualiteTexte,sha256:sha256,limite:limite,COEURS:COEURS,_itemsVersLignes:itemsVersLignes};
})();
/*PROX-END*/
