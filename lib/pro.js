/*PRO-BEGIN*/
/* Le fichier .pro : un seul fichier par workspace, lu en entier par l'IA (maquette « Maquette du fichier .pro », étape 2).
   C'est un zip, comme un .docx ou un .xlsx : en le renommant .zip on voit son contenu.
     00-index.json   la liste de tout, une référence par élément (au-dessus)
     01-administratif/ (dont organigramme/)  02-planning/  03-budget/  04-securite/  05-techniques/   dans l'ordre du chantier
     06-images/  07-schemas/  08-audios/  09-videos/ (+ transcriptions/)  10-modeles/
   Étape 2, points 1 et 2 : la structure et la création automatique (vide mais structuré) dès qu'un workspace est ouvert.
   Rangement : d'abord dans le navigateur de l'appareil (IndexedDB), puis sur le serveur si « Stockage en ligne » est activé (par défaut).
   Point d'entrée : window.BeenPro. Aucune dépendance : zip écrit à la main (sans compression), lu avec DecompressionStream. */
(function(){
 'use strict';
 var G=window;
 var FORMAT='been11-pro', VERSION=1;
 /* ordre du chantier : le numéro devant le nom garde cet ordre quand on ouvre le zip (l'index au-dessus) ; l'organigramme est rangé dans Administratif */
 var INDEX='00-index.json', INDEX_ANCIEN='index.json';
 var RUBRIQUES=[
  {cle:'administratif',titre:'Administratif',dossier:'01-administratif/'},
  {cle:'organigramme',titre:'Organigramme',dossier:'01-administratif/organigramme/'},
  {cle:'planning',titre:'Planning',dossier:'02-planning/'},
  {cle:'budget',titre:'Budget',dossier:'03-budget/'},
  {cle:'securite',titre:'Sécurité',dossier:'04-securite/'},
  {cle:'techniques',titre:'Pièces techniques',dossier:'05-techniques/'},
  {cle:'maquette',titre:'Maquette',dossier:'05-techniques/maquette/'}
 ];
 var ANNEXES=[
  {cle:'images',titre:'Images',dossier:'06-images/'},
  {cle:'schemas',titre:'Schémas',dossier:'07-schemas/'},
  {cle:'audios',titre:'Audios',dossier:'08-audios/'},
  {cle:'transcriptions_audio',titre:'Transcriptions des audios',dossier:'08-audios/transcriptions/'},
  {cle:'videos',titre:'Vidéos',dossier:'09-videos/'},
  {cle:'transcriptions',titre:'Transcriptions des vidéos',dossier:'09-videos/transcriptions/'},
  {cle:'modeles',titre:'Modèles',dossier:'10-modeles/'}
 ];

 /* ---------- zip (méthode « stockée », sans compression : simple, rapide, lisible partout) ---------- */
 var CRC=(function(){ var t=new Uint32Array(256); for(var n=0;n<256;n++){ var c=n; for(var k=0;k<8;k++) c=c&1?0xEDB88320^(c>>>1):c>>>1; t[n]=c>>>0; } return t; })();
 function crc32(u8){ var c=0xFFFFFFFF; for(var i=0;i<u8.length;i++) c=CRC[(c^u8[i])&255]^(c>>>8); return (c^0xFFFFFFFF)>>>0; }
 var enc=new TextEncoder(), dec=new TextDecoder('utf-8');
 function dosTemps(d){ d=d||new Date(); return {t:(d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1), d:((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate()}; }
 /* fichiers : [{nom, donnees: Uint8Array|string}] ; un nom finissant par « / » est un dossier */
 function zipEcrire(fichiers){
  var parts=[], central=[], pos=0, dt=dosTemps();
  fichiers.forEach(function(f){
   var nom=enc.encode(f.nom), data=f.donnees==null?new Uint8Array(0):(typeof f.donnees==='string'?enc.encode(f.donnees):f.donnees), crc=crc32(data);
   var h=new Uint8Array(30+nom.length), v=new DataView(h.buffer);
   v.setUint32(0,0x04034b50,true); v.setUint16(4,20,true); v.setUint16(6,0x0800,true); v.setUint16(8,0,true); v.setUint16(10,dt.t,true); v.setUint16(12,dt.d,true);
   v.setUint32(14,crc,true); v.setUint32(18,data.length,true); v.setUint32(22,data.length,true); v.setUint16(26,nom.length,true); v.setUint16(28,0,true); h.set(nom,30);
   var c=new Uint8Array(46+nom.length), w=new DataView(c.buffer);
   w.setUint32(0,0x02014b50,true); w.setUint16(4,20,true); w.setUint16(6,20,true); w.setUint16(8,0x0800,true); w.setUint16(10,0,true); w.setUint16(12,dt.t,true); w.setUint16(14,dt.d,true);
   w.setUint32(16,crc,true); w.setUint32(20,data.length,true); w.setUint32(24,data.length,true); w.setUint16(28,nom.length,true);
   w.setUint32(38,/\/$/.test(f.nom)?0x10:0,true); w.setUint32(42,pos,true); c.set(nom,46);
   parts.push(h,data); central.push(c); pos+=h.length+data.length;
  });
  var tc=central.reduce(function(a,c){ return a+c.length; },0), fin=new Uint8Array(22), e=new DataView(fin.buffer);
  e.setUint32(0,0x06054b50,true); e.setUint16(8,fichiers.length,true); e.setUint16(10,fichiers.length,true); e.setUint32(12,tc,true); e.setUint32(16,pos,true);
  return new Blob(parts.concat(central,[fin]),{type:'application/zip'});
 }
 async function inflate(u8){ var ds=new DecompressionStream('deflate-raw'), w=ds.writable.getWriter(); w.write(u8); w.close(); return new Uint8Array(await new Response(ds.readable).arrayBuffer()); }
 /* lit un zip (stocké ou compressé) : {nom: Uint8Array} */
 async function zipLire(blob){
  var buf=await blob.arrayBuffer(), u=new Uint8Array(buf), v=new DataView(buf), i=u.length-22;
  while(i>=0&&v.getUint32(i,true)!==0x06054b50) i--; if(i<0) throw new Error('Fichier .pro illisible (zip incomplet)');
  var n=v.getUint16(i+10,true), p=v.getUint32(i+16,true), out={};
  for(var k=0;k<n;k++){
   var meth=v.getUint16(p+10,true), tc=v.getUint32(p+20,true), ln=v.getUint16(p+28,true), le=v.getUint16(p+30,true), lc=v.getUint16(p+32,true), lo=v.getUint32(p+42,true);
   var nom=dec.decode(u.subarray(p+46,p+46+ln)), d0=lo+30+v.getUint16(lo+26,true)+v.getUint16(lo+28,true), raw=u.subarray(d0,d0+tc);
   out[nom]=meth===0?raw.slice():await inflate(raw); p+=46+ln+le+lc;
  }
  return out;
 }

 /* ---------- identité ---------- */
 function workspace(){ var P=G.PILOTAGE_PROJET, s=(typeof state!=='undefined'&&state&&state.projet)||{};
  var id=(P&&P.id)||s.id||'local', nom=(P&&P.nom)||s.nom||'Mon workspace', type=(P&&P.type)||s.type||'';
  return {id:String(id),nom:String(nom),type:String(type)}; }
 function auteur(){ var U=G.PILOTAGE_USER||{}; return {nom:U.nom||'',societe:U.societe||'',email:U.email||G.PILOTAGE_USER_EMAIL||''}; }
 function nomFichier(ws){ ws=ws||workspace(); var b=String(ws.nom||'workspace').normalize('NFC').replace(/[\\/:*?"<>|#&']+/g,' ').replace(/\s+/g,' ').trim()||'workspace'; return b+'.pro'; }

 /* ---------- index et création ---------- */
 function indexVide(ws){
  var now=new Date().toISOString();
  return {format:FORMAT,version:VERSION,workspace:{id:ws.id,nom:ws.nom,type:ws.type},cree_le:now,maj_le:now,cree_par:auteur(),
   rubriques:RUBRIQUES.map(function(r){ return {cle:r.cle,titre:r.titre,dossier:r.dossier}; }),
   annexes:ANNEXES.map(function(r){ return {cle:r.cle,titre:r.titre,dossier:r.dossier}; }),
   elements:[]};
 }
 /* le .pro vide mais structuré : index + un dossier par rubrique + images, schémas, modèles */
 function creer(ws){
  ws=ws||workspace(); var idx=indexVide(ws);
  var f=[{nom:INDEX,donnees:JSON.stringify(idx,null,2)}];
  RUBRIQUES.concat(ANNEXES).map(function(r){ return r.dossier; }).sort().forEach(function(d){ f.push({nom:d}); });
  return {index:idx, blob:zipEcrire(f)};
 }
 /* vérifie qu'un .pro a bien la structure attendue ; renvoie la liste des manques (vide si tout va bien) */
 async function verifier(blob){
  var z; try{ z=await zipLire(blob); }catch(e){ return [e.message]; }
  var manque=[]; if(!z[INDEX]) return [INDEX+' absent'];
  var idx; try{ idx=JSON.parse(dec.decode(z[INDEX])); }catch(e){ return [INDEX+' illisible']; }
  if(idx.format!==FORMAT) manque.push('format inconnu');
  RUBRIQUES.concat(ANNEXES).forEach(function(r){ if(!(r.dossier in z)) manque.push('dossier '+r.dossier+' absent'); });
  return manque;
 }
 async function lire(blob){ var z=await zipLire(blob), ji=z[INDEX]||z[INDEX_ANCIEN], idx=ji?JSON.parse(dec.decode(ji)):null; return {index:idx, fichiers:z}; }

 /* ---------- rangement dans le navigateur (IndexedDB) ---------- */
 var DB='been11-pro', ST='pro';
 function ouvrirDb(){ return new Promise(function(res,rej){ if(!G.indexedDB){ rej(new Error('Stockage du navigateur indisponible')); return; } var r=indexedDB.open(DB,1); r.onupgradeneeded=function(){ if(!r.result.objectStoreNames.contains(ST)) r.result.createObjectStore(ST); }; r.onsuccess=function(){ res(r.result); }; r.onerror=function(){ rej(r.error); }; }); }
 function tx(mode,fn){ return ouvrirDb().then(function(db){ return new Promise(function(res,rej){ var t=db.transaction(ST,mode), s=t.objectStore(ST), out=fn(s); t.oncomplete=function(){ db.close(); res(out&&out.result!==undefined?out.result:undefined); }; t.onerror=function(){ db.close(); rej(t.error); }; }); }); }
 function obtenir(id){ return tx('readonly',function(s){ return s.get(String(id||workspace().id)); }); }
 function ranger(rec){ return tx('readwrite',function(s){ s.put(rec,rec.id); }); }
 function oublier(id){ return tx('readwrite',function(s){ s.delete(String(id)); }); }

 /* ---------- stockage en ligne (étape 2, points 3 et 4) ----------
    Toujours dans cet ordre : d'abord sur l'appareil, ensuite sur le serveur.
    Interrupteur « Stockage en ligne » (profil) : activé par défaut ; désactivé, tout reste sur l'appareil.
    Sur le serveur : le fichier dans « media » (même circuit que les photos et documents) + une fiche « pro/ref » qui dit quelle version est la référence. */
 var file=Promise.resolve();   /* file d'attente : intégrations et synchronisations l'une après l'autre (jamais une version écrasée) */
 var CLE_EL='been11_pro_enligne';
 function enLigne(){ try{ return localStorage.getItem(CLE_EL)!=='non'; }catch(_){ return true; } }
 function serveurDispo(){ return enLigne() && navigator.onLine!==false && !G.PILOTAGE_OFFLINE && typeof G.PILOTAGE_SB==='function' && !!G.PILOTAGE_BLOBS && !!G.PILOTAGE_PROJET; }
 function base(){ return G.PILOTAGE_SB(); }
 async function refServeur(){ var db=await base(), r=await db.doc('pro/ref').get(); return r&&r.exists?r.data():null; }
 async function telechargerServeur(ref){ var f=await G.PILOTAGE_BLOBS.fetch(ref.id); if(!f||!f.ok) throw new Error('Le .pro du serveur est introuvable'); return await f.blob(); }
 function signaler(nom,detail){ try{ G.dispatchEvent(new CustomEvent('been11:'+nom,{detail:detail})); }catch(_){ } }
 /* envoie la version locale si elle n'est pas déjà la référence du serveur */
 async function envoyer(rec){
  if(!serveurDispo()||G.PILOTAGE_RO) return {envoye:false,raison:G.PILOTAGE_RO?'lecture seule':'hors ligne ou stockage en ligne désactivé'};
  rec=rec||await obtenir(); if(!rec) return {envoye:false,raison:'aucun .pro'};
  if(rec.serveur&&rec.serveur.maj_le===rec.maj_le) return {envoye:false,raison:'déjà à jour'};
  var up=await G.PILOTAGE_BLOBS.upload(new Blob([rec.blob],{type:'application/zip'}),{nom:rec.nom}), U=G.PILOTAGE_USER||{};
  var ref={id:up.id,nom:rec.nom,maj_le:rec.maj_le,cree_le:rec.cree_le,taille:rec.blob.size,par:{nom:U.nom||'',societe:U.societe||''},envoye_le:new Date().toISOString()};
  var db=await base(); await db.doc('pro/ref').set(ref);
  var actuel=await obtenir(rec.id); if(actuel&&actuel.maj_le===rec.maj_le){ actuel.serveur={id:ref.id,maj_le:ref.maj_le,envoye_le:ref.envoye_le}; await ranger(actuel); } signaler('pro-envoye',{id:rec.id,ref:ref});
  return {envoye:true,ref:ref};
 }
 /* synchronise : la version la plus récente gagne (serveur → appareil, ou appareil → serveur) */
 async function synchroniser(){
  if(!serveurDispo()) return {etat:'local'};
  var rec=await obtenir(), ref=await refServeur();
  if(ref&&ref.id&&(!rec||String(ref.maj_le||'')>String(rec.maj_le||''))){
   var b=await telechargerServeur(ref), ws=workspace();
   rec={id:ws.id,nom:ref.nom||nomFichier(ws),blob:b,cree_le:ref.cree_le||(rec&&rec.cree_le),maj_le:ref.maj_le,taille:b.size,serveur:{id:ref.id,maj_le:ref.maj_le,envoye_le:ref.envoye_le}};
   try{ if((await verifier(b)).length) rec=await migrer(rec,ws); }catch(_){ } await ranger(rec); signaler('pro-recu',{id:rec.id}); return {etat:'recu'};
  }
  if(rec){ var r=await envoyer(rec); return {etat:r.envoye?'envoye':'a-jour'}; }
  return {etat:'vide'};
 }
 var syncP=null;
 function synchroniserUneFois(){ if(syncP) return syncP; syncP=file.then(function(){ return synchroniser(); }).catch(function(e){ console.warn('.pro, synchronisation :',e&&e.message||e); return {etat:'erreur',message:e&&e.message}; }).finally(function(){ syncP=null; }); file=syncP.catch(function(){}); return syncP; }
 function reglerEnLigne(on){ try{ localStorage.setItem(CLE_EL,on?'oui':'non'); }catch(_){ } signaler('pro-enligne',{on:!!on}); return on?synchroniserUneFois():Promise.resolve({etat:'local'}); }
 G.addEventListener('online',function(){ setTimeout(synchroniserUneFois,1500); });

 /* mise à jour de la structure d'un .pro existant (nouveaux dossiers, nouvel ordre) : les éléments déjà rangés gardent leur chemin ; les dossiers manquants sont ajoutés */
 async function migrer(rec,ws){
  var z=await zipLire(rec.blob), ji=z[INDEX]||z[INDEX_ANCIEN], idx=ji?JSON.parse(dec.decode(ji)):indexVide(ws||workspace()), vide=!(idx.elements&&idx.elements.length); delete z[INDEX_ANCIEN];
  if(vide){ Object.keys(z).forEach(function(k){ if(/\/$/.test(k)) delete z[k]; }); }
  idx.rubriques=RUBRIQUES.map(function(r){ return {cle:r.cle,titre:r.titre,dossier:r.dossier}; }); idx.annexes=ANNEXES.map(function(r){ return {cle:r.cle,titre:r.titre,dossier:r.dossier}; });
  RUBRIQUES.concat(ANNEXES).forEach(function(r){ z[r.dossier]=new Uint8Array(0); });
  var now=new Date().toISOString(); idx.maj_le=now; z[INDEX]=enc.encode(JSON.stringify(idx,null,2));
  var noms=Object.keys(z).sort(function(a,b){ return a===INDEX?-1:b===INDEX?1:a<b?-1:a>b?1:0; });
  rec.blob=zipEcrire(noms.map(function(k){ return /\/$/.test(k)?{nom:k}:{nom:k,donnees:z[k]}; })); rec.maj_le=now; rec.taille=rec.blob.size; await ranger(rec); return rec;
 }
 /* création automatique : si le workspace ouvert n'a pas encore de .pro sur cet appareil, on reprend celui du serveur, sinon on le crée (une seule fois) */
 var enCours={};
 function assurer(ws){
  ws=ws||workspace(); if(enCours[ws.id]) return enCours[ws.id];
  enCours[ws.id]=obtenir(ws.id).then(async function(rec){
   if(rec&&rec.blob){ try{ if((await verifier(rec.blob)).length) rec=await migrer(rec,ws); }catch(e){ console.warn('.pro, mise à jour de la structure :',e&&e.message||e); } return rec; }
   if(serveurDispo()){ try{ var ref=await refServeur(); if(ref&&ref.id){ var b=await telechargerServeur(ref); var r0={id:ws.id,nom:ref.nom||nomFichier(ws),blob:b,cree_le:ref.cree_le,maj_le:ref.maj_le,taille:b.size,serveur:{id:ref.id,maj_le:ref.maj_le,envoye_le:ref.envoye_le}}; await ranger(r0); signaler('pro-recu',{id:ws.id}); return r0; } }catch(e){ console.warn('.pro du serveur indisponible, création locale :',e&&e.message||e); } }
   var c=creer(ws), r={id:ws.id,nom:nomFichier(ws),blob:c.blob,cree_le:c.index.cree_le,maj_le:c.index.maj_le,taille:c.blob.size};
   await ranger(r); signaler('pro-cree',{id:ws.id,nom:r.nom}); return r;
  }).finally(function(){ delete enCours[ws.id]; });
  return enCours[ws.id];
 }
 /* télécharger le .pro (contrôle : renommé .zip, il s'ouvre) */
 function telecharger(id){ return obtenir(id).then(function(rec){ if(!rec) return false; var a=document.createElement('a'); a.href=URL.createObjectURL(rec.blob); a.download=String(rec.nom||'projet.pro').replace(/\.pro$/i,'')+'.zip'; document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); },500); return true; }); }

 /* ====================================================================
    ÉTAPE 4 : INTÉGRATION D'UN DOCUMENT DANS LE .pro
    Au dépôt : le texte complet (pas un résumé), les images (extraites des PDF et des Word, avec document et page),
    et des références qui relient texte et images, rangés dans la bonne rubrique ; index.json mis à jour ;
    le .pro est enregistré sur l'appareil puis envoyé sur le serveur. Le fichier d'origine n'est pas copié : l'index le référence.
    ==================================================================== */
 var ENT_DOSSIER={}; RUBRIQUES.forEach(function(r){ ENT_DOSSIER[r.cle]=r.dossier; }); var ENT_CLE={adm:'administratif',org:'organigramme',sec:'securite',pla:'planning',tec:'techniques',bud:'budget',mai:'maquette'};
 var MAX_PAGES=300, MAX_IMAGES=80, MIN_IMG=48;
 function ext(n){ var m=/\.([A-Za-z0-9]+)$/.exec(String(n||'')); return m?m[1].toLowerCase():''; }
 function genre(f){ var t=String(f&&f.type||'').toLowerCase(), e=ext(f&&f.name);
  if(t==='application/pdf'||e==='pdf') return 'pdf';
  if(e==='docx') return 'docx'; if(e==='xlsx') return 'xlsx';
  if(/^image\//.test(t)||['jpg','jpeg','png','webp','gif','bmp'].indexOf(e)>=0) return 'image';
  if(e==='ifc'||e==='ifczip') return 'ifc';
  if(/^video\//.test(t)||['mp4','mov','m4v','webm','avi','mkv'].indexOf(e)>=0) return 'video';
  if(/^audio\//.test(t)||['mp3','m4a','wav','ogg','aac','opus','flac'].indexOf(e)>=0) return 'audio';
  if(/^text\//.test(t)||['txt','md','csv','json'].indexOf(e)>=0) return 'texte';
  return 'autre'; }
 function slug(s){ return String(s||'document').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60)||'document'; }
 function xmlTxt(s){ return String(s).replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&#(\d+);/g,function(_,n){ return String.fromCharCode(+n); }).replace(/&amp;/g,'&'); }
 function canvasBlob(c,type,q){ return new Promise(function(res){ if(c.convertToBlob) c.convertToBlob({type:type||'image/png',quality:q}).then(res,function(){ res(null); }); else c.toBlob(res,type||'image/png',q); }); }
 function nouveauCanvas(w,h){ if(typeof OffscreenCanvas!=='undefined') return new OffscreenCanvas(w,h); var c=document.createElement('canvas'); c.width=w; c.height=h; return c; }
 /* image décodée par pdf.js → PNG */
 async function imgPdfVersBlob(o){
  if(!o) return null; var w=o.width, h=o.height; if(!w||!h||w<MIN_IMG||h<MIN_IMG) return null;
  var c=nouveauCanvas(w,h), x=c.getContext('2d');
  if(o.bitmap){ x.drawImage(o.bitmap,0,0); }
  else if(o.data){ var d=o.data, rgba;
   if(d.length===w*h*4) rgba=new Uint8ClampedArray(d.buffer?d:d);
   else if(d.length===w*h*3){ rgba=new Uint8ClampedArray(w*h*4); for(var i=0,j=0;i<d.length;i+=3,j+=4){ rgba[j]=d[i]; rgba[j+1]=d[i+1]; rgba[j+2]=d[i+2]; rgba[j+3]=255; } }
   else if(d.length===w*h){ rgba=new Uint8ClampedArray(w*h*4); for(var k=0,m=0;k<d.length;k++,m+=4){ rgba[m]=rgba[m+1]=rgba[m+2]=d[k]; rgba[m+3]=255; } }
   else return null;
   x.putImageData(new ImageData(rgba,w,h),0,0); }
  else return null;
  return await canvasBlob(c,'image/png');
 }
 function objPdf(page,nom){ return new Promise(function(res){ var fini=false, t=setTimeout(function(){ if(!fini){ fini=true; res(null); } },4000);
  var store=/^g_/.test(nom)?page.commonObjs:page.objs; try{ store.get(nom,function(o){ if(!fini){ fini=true; clearTimeout(t); res(o); } }); }catch(_){ clearTimeout(t); res(null); } }); }
 /* PDF : texte page par page (retours à la ligne gardés) + images de chaque page */
 async function lirePdf(f){
  if(typeof G.loadPdfJs!=='function') throw new Error('Lecteur PDF indisponible');
  var lib=await G.loadPdfJs(), pdf=await lib.getDocument({data:new Uint8Array(await f.arrayBuffer())}).promise, OPS=lib.OPS||{}, pages=[], images=[], n=Math.min(pdf.numPages,MAX_PAGES);
  for(var p=1;p<=n;p++){
   var pg=await pdf.getPage(p), tc=await pg.getTextContent(), lignes=[], y=null, cur='';
   tc.items.forEach(function(it){ var yy=it.transform?Math.round(it.transform[5]):y; if(y!==null&&yy!==y&&Math.abs(yy-y)>2){ lignes.push(cur); cur=''; } cur+=(cur&&!/\s$/.test(cur)&&it.str&&!/^\s/.test(it.str)?' ':'')+(it.str||''); if(it.hasEOL){ lignes.push(cur); cur=''; yy=null; } y=yy; });
   if(cur) lignes.push(cur);
   var page={n:p,texte:lignes.map(function(l){ return l.replace(/\s+$/,''); }).join('\n').replace(/\n{3,}/g,'\n\n').trim(),images:[]};
   if(images.length<MAX_IMAGES){ try{ var ol=await pg.getOperatorList(), vus={};
    for(var i=0;i<ol.fnArray.length&&images.length<MAX_IMAGES;i++){ var fn=ol.fnArray[i];
     if(fn===OPS.paintImageXObject||fn===OPS.paintJpegXObject){ var nm=ol.argsArray[i][0]; if(vus[nm]) continue; vus[nm]=1; var b=await imgPdfVersBlob(await objPdf(pg,nm)); if(b){ images.push({blob:b,page:p,ext:'png'}); page.images.push(images.length-1); } }
     else if(fn===OPS.paintInlineImageXObject){ var b2=await imgPdfVersBlob(ol.argsArray[i][0]); if(b2){ images.push({blob:b2,page:p,ext:'png'}); page.images.push(images.length-1); } } } }catch(_){ } }
   pages.push(page); try{ pg.cleanup(); }catch(_){ }
  }
  return {pages:pages,images:images,nbPages:pdf.numPages,tronque:pdf.numPages>n};
 }
 /* Word (.docx) : paragraphes, tableaux (une ligne par rangée), images à leur place */
 async function lireDocx(f){
  var z=await zipLire(f), xml=z['word/document.xml']; if(!xml) throw new Error('Fichier Word sans texte lisible');
  var rels={}, rx=z['word/_rels/document.xml.rels']; if(rx) dec.decode(rx).replace(/<Relationship\b[^>]*>/g,function(t){ var id=/Id="([^"]+)"/.exec(t), tg=/Target="([^"]+)"/.exec(t); if(id&&tg) rels[id[1]]=tg[1]; return t; });
  var images=[], parId={}, s=dec.decode(xml);
  s=s.replace(/<a:blip\b[^>]*r:embed="([^"]+)"[^>]*\/?>/g,function(_,id){ var tg=rels[id]; if(!tg) return ''; var chemin='word/'+tg.replace(/^\.?\//,'').replace(/^word\//,''); if(parId[chemin]==null){ var d=z[chemin]; if(!d||images.length>=MAX_IMAGES) return ''; images.push({blob:new Blob([d]),page:null,ext:(ext(chemin)||'png')}); parId[chemin]=images.length-1; } return '\u0001IMG'+parId[chemin]+'\u0001'; });
  s=s.replace(/<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/g,function(_,c){ return c.replace(/<\/w:p>/g,' ').replace(/<w:br\/>/g,' ')+'\u0002'; }).replace(/<w:tr\b[^>]*>/g,'\u0003').replace(/<\/w:tr>/g,'\n');
  s=s.replace(/<w:tab\/>/g,'\t').replace(/<\/w:p>/g,'\n').replace(/<w:br\/>/g,'\n').replace(/<[^>]+>/g,'');
  s=s.replace(/\u0003/g,'| ').replace(/[ \t]*\u0002[ \t]*/g,' | ').replace(/\| \n/g,'|\n');
  return {pages:[{n:null,texte:xmlTxt(s).replace(/\n{3,}/g,'\n\n').trim(),images:[],marques:true}],images:images};
 }
 /* Excel (.xlsx) : chaque feuille en tableau */
 async function lireXlsx(f){
  var z=await zipLire(f), sst=[], ss=z['xl/sharedStrings.xml'];
  if(ss) dec.decode(ss).replace(/<si>([\s\S]*?)<\/si>/g,function(_,c){ sst.push(xmlTxt(c.replace(/<rPh[\s\S]*?<\/rPh>/g,'').replace(/<[^>]+>/g,''))); return ''; });
  var noms=[], wb=z['xl/workbook.xml']; if(wb) dec.decode(wb).replace(/<sheet\b[^>]*name="([^"]+)"/g,function(_,n){ noms.push(xmlTxt(n)); return ''; });
  var feuilles=Object.keys(z).filter(function(k){ return /^xl\/worksheets\/sheet\d+\.xml$/.test(k); }).sort(function(a,b){ return (+/(\d+)\.xml$/.exec(a)[1])-(+/(\d+)\.xml$/.exec(b)[1]); });
  var txt=feuilles.map(function(k,i){ var x=dec.decode(z[k]), lignes=[];
   x.replace(/<row\b[^>]*>([\s\S]*?)<\/row>/g,function(_,r){ if(lignes.length>=2000) return ''; var cells=[];
    r.replace(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g,function(_,a,c){ var ref=/r="([A-Z]+)\d+"/.exec(a), col=0; if(ref){ for(var q=0;q<ref[1].length;q++) col=col*26+ref[1].charCodeAt(q)-64; col--; } var t=/t="([^"]+)"/.exec(a), v=c&&/<v>([\s\S]*?)<\/v>/.exec(c), is=c&&/<is>([\s\S]*?)<\/is>/.exec(c), val='';
     if(t&&t[1]==='s'&&v) val=sst[+v[1]]||''; else if(is) val=xmlTxt(is[1].replace(/<[^>]+>/g,'')); else if(v) val=xmlTxt(v[1]);
     while(cells.length<col) cells.push(''); cells[col]=String(val).replace(/\|/g,'/').replace(/\s+/g,' ').trim(); return ''; });
    if(cells.some(Boolean)) lignes.push('| '+cells.join(' | ')+' |'); return ''; });
   return '## '+(noms[i]||('Feuille '+(i+1)))+'\n\n'+lignes.join('\n'); }).join('\n\n');
  return {pages:[{n:null,texte:txt.trim(),images:[]}],images:[]};
 }
 /* maquette IFC : le fichier n'est pas copié (trop lourd) ; on range ce que l'IA doit savoir : schéma, bâtiments, niveaux, pièces, éléments par catégorie */
 function resumeMaquette(M){
  if(!M) return 'Maquette déposée : le contenu n’a pas été lu.';
  var A=function(a){ return Array.isArray(a)?a:[]; }, niv={}, cat={};
  A(M.niveaux).forEach(function(n){ niv[n.id]=n.nom; });
  A(M.elements).forEach(function(e){ var k=e.cat||e.classe||'Autre'; cat[k]=(cat[k]||0)+1; });
  var t='- Schéma IFC : '+(M.schema||'?')+'\n- Bâtiments : '+(A(M.batiments).map(function(b){ return b.nom; }).join(', ')||'—')+'\n- Niveaux : '+A(M.niveaux).length+'\n- Pièces : '+A(M.espaces).length+'\n- Éléments : '+A(M.elements).length+'\n\n';
  t+='## Niveaux\n\n| Niveau | Cote (m) |\n|---|---|\n'+A(M.niveaux).map(function(n){ return '| '+String(n.nom).replace(/\|/g,'/')+' | '+(n.cote!=null?n.cote:'')+' |'; }).join('\n')+'\n\n';
  t+='## Éléments par catégorie\n\n| Catégorie | Nombre |\n|---|---|\n'+Object.keys(cat).sort().map(function(k){ return '| '+k+' | '+cat[k]+' |'; }).join('\n')+'\n\n';
  var P=A(M.espaces).slice(0,2000); if(P.length) t+='## Pièces\n\n| Pièce | Nom long | Niveau |\n|---|---|---|\n'+P.map(function(e){ return '| '+String(e.nom||'').replace(/\|/g,'/')+' | '+String(e.nomLong||'').replace(/\|/g,'/')+' | '+String(niv[e.niveauId]||'').replace(/\|/g,'/')+' |'; }).join('\n')+'\n';
  return t.trim();
 }
 /* ---------- transcription des vidéos et des audios (sur l'appareil, modèle Whisper, rien n'est envoyé) ----------
    Le son est extrait et ramené à 16 kHz mono ; la transcription tourne dans un fil séparé (l'application reste utilisable).
    Le modèle (≈ 80 Mo) est téléchargé une première fois puis gardé par le navigateur. */
 var TR_LIB='https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.1', TR_MODELE='onnx-community/whisper-base';
 async function sonMono16k(f){
  var AC=G.AudioContext||G.webkitAudioContext; if(!AC) throw new Error('Lecture du son impossible sur ce navigateur');
  var ac=new AC(), buf; try{ buf=await ac.decodeAudioData(await f.arrayBuffer()); } finally{ try{ ac.close(); }catch(_){ } }
  var n=Math.ceil(buf.duration*16000), off=new OfflineAudioContext(1,Math.max(1,n),16000), src=off.createBufferSource(); src.buffer=buf; src.connect(off.destination); src.start();
  var r=await off.startRendering(); return {audio:r.getChannelData(0),duree:buf.duration};
 }
 var trWorker=null, trId=0, trAttente={};
 function worker(){
  if(trWorker) return trWorker;
  var code="import {pipeline,env} from '"+TR_LIB+"';\nenv.allowLocalModels=false; let asr=null;\n"
   +"self.onmessage=async e=>{ const {id,audio}=e.data; try{ if(!asr){ self.postMessage({id,etat:'modele'}); asr=await pipeline('automatic-speech-recognition','"+TR_MODELE+"',{dtype:'q8',device:'wasm',progress_callback:p=>{ if(p&&p.status==='progress') self.postMessage({id,etat:'telechargement',pc:Math.round(p.progress||0)}); }}); }\n"
   +" self.postMessage({id,etat:'transcription'}); const r=await asr(audio,{language:'french',task:'transcribe',chunk_length_s:30,stride_length_s:5,return_timestamps:true});\n"
   +" self.postMessage({id,fini:true,texte:r.text||'',segments:(r.chunks||[]).map(c=>({de:c.timestamp&&c.timestamp[0],a:c.timestamp&&c.timestamp[1],texte:c.text}))}); }catch(er){ self.postMessage({id,erreur:String(er&&er.message||er)}); } };";
  trWorker=new Worker(URL.createObjectURL(new Blob([code],{type:'text/javascript'})),{type:'module'});
  trWorker.onmessage=function(e){ var d=e.data, a=trAttente[d.id]; if(!a) return; if(d.fini){ delete trAttente[d.id]; a.ok(d); } else if(d.erreur){ delete trAttente[d.id]; a.ko(new Error(d.erreur)); } else if(a.prog) a.prog(d); };
  trWorker.onerror=function(e){ Object.keys(trAttente).forEach(function(k){ trAttente[k].ko(new Error(e.message||'Transcription impossible')); delete trAttente[k]; }); trWorker=null; };
  return trWorker;
 }
 /* transcripteur par défaut ; remplaçable (BeenPro.transcripteur) */
 function transcrireWhisper(audio,prog){ return new Promise(function(ok,ko){ var id=++trId; trAttente[id]={ok:ok,ko:ko,prog:prog}; worker().postMessage({id:id,audio:audio},[audio.buffer]); }); }
 function hms(t){ t=Math.max(0,Math.round(+t||0)); var h=Math.floor(t/3600), m=Math.floor(t%3600/60), s2=t%60; return (h?h+':'+String(m).padStart(2,'0'):m)+':'+String(s2).padStart(2,'0'); }
 function toast(m){ try{ if(typeof G.clipToast==='function') G.clipToast(m); }catch(_){ } }
 /* lance la transcription d'un média déjà intégré ; écrit transcriptions/<ref>.md et met l'index à jour */
 async function transcrire(f,info){
  var majEtat=function(statut,extra){ return majPro(info.wsId,function(z,idx){ var el=(idx.elements||[]).find(function(e){ return e.ref===info.ref; }); if(el){ el.transcription=Object.assign(el.transcription||{},{statut:statut},extra||{}); } }); };
  try{
   await majEtat('en_cours'); toast('Transcription de « '+(f.name||'')+' » en cours, sur cet appareil.');
   var son=await sonMono16k(f), dernier=0;
   var r=await ((G.BeenPro&&G.BeenPro.transcripteur)||transcrireWhisper)(son.audio,function(d){ if(d.etat==='telechargement'&&d.pc-dernier>=25){ dernier=d.pc; toast('Préparation de la transcription (première fois) : '+d.pc+' %'); } });
   var segs=(r.segments||[]).filter(function(x){ return String(x.texte||'').trim(); });
   var md='# Transcription : '+info.titre+'\n\n- Document : '+info.ref+' ('+(f.name||'')+')\n- Durée : '+hms(son.duree)+'\n- Transcrit le : '+new Date().toISOString().slice(0,10)+', sur l’appareil (modèle Whisper)\n- À relire : une transcription automatique peut contenir des erreurs.\n\n---\n\n'
    +(segs.length?segs.map(function(x){ return '['+hms(x.de)+'] '+String(x.texte).trim(); }).join('\n'):String(r.texte||'').trim()||'(aucune parole détectée)')+'\n';
   await majPro(info.wsId,function(z,idx){ z[info.fichier]=enc.encode(md); var el=(idx.elements||[]).find(function(e){ return e.ref===info.ref; }); if(el){ el.transcription={statut:'fait',fichier:info.fichier,duree_s:Math.round(son.duree),fait_le:new Date().toISOString()}; }
    var mdDoc=z[info.docFichier]; if(mdDoc) z[info.docFichier]=enc.encode(dec.decode(mdDoc).replace(/- Transcription : à faire \(([^)]*)\)/,'- Transcription : faite ($1)')); });
   signaler('pro-transcrit',{ref:info.ref}); toast('Transcription terminée : « '+(f.name||'')+' ».'); return {ok:true,segments:segs.length};
  }catch(e){ try{ await majEtat('echec',{erreur:String(e&&e.message||e).slice(0,200)}); }catch(_){ } toast('Transcription impossible pour « '+(f.name||'')+' » : '+(e&&e.message||e)); return {ok:false,erreur:String(e&&e.message||e)}; }
 }
 /* modifie le .pro d'un workspace (dans la file d'attente) puis l'enregistre et le synchronise */
 function majPro(wsId,fn){ var r=file.then(async function(){
   var rec=await obtenir(wsId); if(!rec) return; var z=await zipLire(rec.blob), idx=JSON.parse(dec.decode(z[INDEX])); fn(z,idx);
   var now=new Date().toISOString(); idx.maj_le=now; z[INDEX]=enc.encode(JSON.stringify(idx,null,2));
   var noms=Object.keys(z).sort(function(a,b){ return a===INDEX?-1:b===INDEX?1:a<b?-1:a>b?1:0; });
   rec.blob=zipEcrire(noms.map(function(k){ return /\/$/.test(k)?{nom:k}:{nom:k,donnees:z[k]}; })); rec.maj_le=now; rec.taille=rec.blob.size; await ranger(rec); });
  file=r.catch(function(){}); return r.then(function(){ if(wsId===workspace().id) synchroniserUneFois(); }); }
 async function extraire(f,o){
  var g=genre(f);
  if(g==='pdf') return Object.assign({genre:g},await lirePdf(f));
  if(g==='docx') return Object.assign({genre:g},await lireDocx(f));
  if(g==='xlsx') return Object.assign({genre:g},await lireXlsx(f));
  if(g==='texte') return {genre:g,pages:[{n:null,texte:String(await f.text()).trim(),images:[]}],images:[]};
  if(g==='ifc'){ return {genre:g,pages:[{n:null,texte:resumeMaquette(o&&o.maquette),images:[]}],images:[]}; }
  if(g==='image') return {genre:g,pages:[{n:null,texte:'',images:[0]}],images:[{blob:f,page:null,ext:(ext(f.name)||'png').replace('jpeg','jpg')}]};
  return {genre:g,pages:[],images:[]};
 }
 /* f : le fichier déposé ; o : {ent, type, sousType, lot, titre, projet, gedId} */
 function integrer(f,o){ var r=file.then(function(){ return integrer1(f,o||{}); }); file=r.catch(function(){}); return r; }
 async function integrer1(f,o){
  var cur=workspace(), ws=(o.projet&&o.projet!==cur.id)?{id:String(o.projet),nom:String(o.projetNom||o.projet),type:''}:cur;
  var rec=await assurer(ws), z=await zipLire(rec.blob), idx=JSON.parse(dec.decode(z[INDEX]));
  idx.compteurs=idx.compteurs||{img:0,doc:{}};
  var x=await extraire(f,o), dossier=ENT_DOSSIER[ENT_CLE[o.ent]||'administratif'], titre=String(o.titre||f.name||'document').replace(/\.[A-Za-z0-9]+$/,'').trim()||'document', base=slug(titre);
  var v=(idx.compteurs.doc[dossier+base]||0)+1; idx.compteurs.doc[dossier+base]=v; var ref=base+'-v'+v, U=G.PILOTAGE_USER||{}, now=new Date().toISOString();
  /* images : img-001, img-002… rangées dans images/ */
  var refsImg=x.images.map(function(im){ idx.compteurs.img++; var r='img-'+String(idx.compteurs.img).padStart(3,'0'); return {ref:r,fichier:'06-images/'+r+'.'+(im.ext||'png'),blob:im.blob,page:im.page}; });
  for(var i=0;i<refsImg.length;i++) z[refsImg[i].fichier]=new Uint8Array(await refsImg[i].blob.arrayBuffer());
  /* texte complet, avec renvoi [img-…] là où l'image apparaissait */
  var corps=x.pages.map(function(pg){ var t=pg.texte||'';
   if(pg.marques) t=t.replace(/\u0001IMG(\d+)\u0001/g,function(_,k){ var ri=refsImg[+k]; return ri?'\n['+ri.ref+']\n':''; });
   var im=(pg.images||[]).map(function(k){ return refsImg[k]?'['+refsImg[k].ref+']':''; }).filter(Boolean).join(' ');
   return (pg.n!=null?'### Page '+pg.n+'\n\n':'')+t+(im?'\n\n'+im:''); }).join('\n\n').trim();
  var media=(x.genre==='video'||x.genre==='audio'), md='# '+titre+'\n\n'
   +'- Référence : '+ref+'\n- Rubrique : '+dossier.replace('/','')+'\n'+(o.type?'- Type : '+o.type+(o.sousType?' · '+o.sousType:'')+'\n':'')+(o.lot?'- Lot : '+o.lot+'\n':'')
   +'- Fichier d’origine : '+(f.name||'')+'\n- Déposé le : '+now.slice(0,10)+(U.nom?' par '+U.nom+(U.societe?' ('+U.societe+')':''):'')+'\n'
   +(x.nbPages?'- Pages : '+x.nbPages+(x.tronque?' (texte des '+MAX_PAGES+' premières)':'')+'\n':'')
   +(refsImg.length?'- Images : '+refsImg.map(function(r){ return '['+r.ref+']'+(r.page?' p.'+r.page:''); }).join(', ')+'\n':'')
   +(media?'- Transcription : à faire ('+(x.genre==='video'?'09-videos':'08-audios')+'/transcriptions/'+ref+'.md)\n':'')
   +(x.genre==='autre'?'- Contenu : format non lu, seul le fichier d’origine est référencé\n':'')
   +'\n---\n\n'+corps+'\n';
  var chemin=(media?(x.genre==='video'?'09-videos/':'08-audios/'):dossier)+ref+'.md'; z[chemin]=enc.encode(md);
  idx.elements=idx.elements||[];
  idx.elements.push({ref:ref,type:'document',rubrique:dossier.replace(/\/$/,''),fichier:chemin,titre:titre,type_doc:o.type||'',sous_type:o.sousType||'',lot:o.lot||'',genre:x.genre,
   source:{nom:f.name||'',taille:f.size||0,mime:f.type||'',ged:o.gedId||''},pages:x.nbPages||null,images:refsImg.map(function(r){ return r.ref; }),
   transcription:media?{statut:'a_faire',fichier:(x.genre==='video'?'09-videos/':'08-audios/')+'transcriptions/'+ref+'.md'}:null,ajoute_le:now,par:{nom:U.nom||'',societe:U.societe||''}});
  refsImg.forEach(function(r){ idx.elements.push({ref:r.ref,type:'image',fichier:r.fichier,document:ref,page:r.page||null,ajoute_le:now}); });
  idx.maj_le=now; z[INDEX]=enc.encode(JSON.stringify(idx,null,2));
  var noms=Object.keys(z).sort(function(a,b){ return a===INDEX?-1:b===INDEX?1:a<b?-1:a>b?1:0; });
  var blob=zipEcrire(noms.map(function(k){ return /\/$/.test(k)?{nom:k}:{nom:k,donnees:z[k]}; }));
  rec.blob=blob; rec.maj_le=now; rec.taille=blob.size; await ranger(rec);
  signaler('pro-integre',{id:ws.id,ref:ref,images:refsImg.length});
  if(ws.id===cur.id) synchroniserUneFois();
  var tr=null; if(media&&o.transcrire!==false){ var tf=(x.genre==='video'?'09-videos/':'08-audios/')+'transcriptions/'+ref+'.md'; tr=transcrire(f,{wsId:ws.id,ref:ref,titre:titre,fichier:tf,docFichier:chemin}); }
  return {ok:true,transcription:tr,ref:ref,fichier:chemin,images:refsImg.map(function(r){ return r.ref; }),caracteres:corps.length,genre:x.genre};
 }
 /* bouton « Exporter » dans la vue globale, juste à droite du sélecteur de projet (titre de la colonne Entrée) : télécharge le .pro de ce projet */
 function exporter(){ return assurer().then(function(){ return telecharger(); }).then(function(ok){ if(!ok) throw new Error('aucun .pro sur cet appareil'); }).catch(function(e){ try{ (G.clipToast||alert)('Export impossible : '+(e&&e.message||e)); }catch(_){ } }); }
 function poserBoutons(){
  var h=document.getElementById('vgScopeT'); if(!h||!h.firstChild||h.querySelector(':scope > .pro-exp')) return;
  var bt=document.createElement('button'); bt.type='button'; bt.className='pro-exp'; bt.title='Exporter le .pro du projet'; bt.setAttribute('aria-label','Exporter le .pro du projet');
  bt.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg><span>Exporter</span>';
  bt.addEventListener('click',function(e){ e.stopPropagation(); e.preventDefault(); exporter(); });
  h.classList.add('pro-h'); h.appendChild(bt);
 }
 (function(){ var st=document.createElement('style'); st.textContent='#vgScopeT.pro-h{display:flex;align-items:center;gap:10px;flex-wrap:wrap;min-width:0}.pro-exp{flex:none;margin-left:auto;display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:4px 14px;border:1.5px solid #F2A900!important;border-radius:12px!important;background:transparent;color:inherit;font:600 14px system-ui,sans-serif;cursor:pointer;white-space:nowrap}.pro-exp:hover{background:#F2A900;color:#0E0E0E}'; (document.head||document.documentElement).appendChild(st); })();
 new MutationObserver(function(){ poserBoutons(); }).observe(document.documentElement,{childList:true,subtree:true});
 G.BeenPro={FORMAT:FORMAT,VERSION:VERSION,RUBRIQUES:RUBRIQUES,ANNEXES:ANNEXES,creer:creer,lire:lire,verifier:verifier,assurer:assurer,obtenir:obtenir,envoyer:envoyer,synchroniser:synchroniserUneFois,enLigne:enLigne,reglerEnLigne:reglerEnLigne,oublier:oublier,telecharger:telecharger,exporter:exporter,integrer:integrer,extraire:extraire,transcrire:transcrire,transcripteur:null,nomFichier:nomFichier,workspace:workspace,_zip:{ecrire:zipEcrire,lire:zipLire}};

 /* au démarrage : dès que le workspace est connu (après connexion), et à chaque changement de workspace */
 var vu='';
 function tick(){ try{ if(document.getElementById('pgAuth')) return; var P=G.PILOTAGE_PROJET, s=(typeof state!=='undefined'&&state&&state.projet); if(!P&&!(s&&s.id)) return; var w=workspace(); if(w.id===vu) return; vu=w.id; assurer(w).then(function(){ return synchroniserUneFois(); }).catch(function(e){ vu=''; console.warn('.pro :',e&&e.message||e); }); }catch(_){ } }
 if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',function(){ tick(); }); else tick();
 setInterval(tick,2000);
})();
/*PRO-END*/
