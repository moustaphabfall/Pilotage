/*PRO-BEGIN*/
/* Le fichier .pro : un seul fichier par workspace, lu en entier par l'IA (maquette « Maquette du fichier .pro », étape 2).
   C'est un zip, comme un .docx ou un .xlsx : en le renommant .zip on voit son contenu.
     index.json        la liste de tout, une référence par élément
     administratif/  organigramme/  securite/  planning/  techniques/  budget/     un dossier par rubrique
     images/  videos/ et audios/ (+ transcriptions/ dans chacun)  schemas/  modeles/                 images, vidéos et leur transcription, schémas (JSON + capture), modèles (.modele)
   Étape 2, points 1 et 2 : la structure et la création automatique (vide mais structuré) dès qu'un workspace est ouvert.
   Rangement : dans le navigateur de l'appareil (IndexedDB). L'envoi au serveur et la synchronisation viendront ensuite.
   Point d'entrée : window.BeenPro. Aucune dépendance : zip écrit à la main (sans compression), lu avec DecompressionStream. */
(function(){
 'use strict';
 var G=window;
 var FORMAT='been11-pro', VERSION=1;
 var RUBRIQUES=[
  {cle:'administratif',titre:'Administratif',dossier:'administratif/'},
  {cle:'organigramme',titre:'Organigramme',dossier:'organigramme/'},
  {cle:'securite',titre:'Sécurité',dossier:'securite/'},
  {cle:'planning',titre:'Planning',dossier:'planning/'},
  {cle:'techniques',titre:'Pièces techniques',dossier:'techniques/'},
  {cle:'budget',titre:'Budget',dossier:'budget/'}
 ];
 var ANNEXES=[
  {cle:'images',titre:'Images',dossier:'images/'},
  {cle:'videos',titre:'Vidéos',dossier:'videos/'},
  {cle:'transcriptions',titre:'Transcriptions des vidéos',dossier:'videos/transcriptions/'},
  {cle:'audios',titre:'Audios',dossier:'audios/'},
  {cle:'transcriptions_audio',titre:'Transcriptions des audios',dossier:'audios/transcriptions/'},
  {cle:'schemas',titre:'Schémas',dossier:'schemas/'},
  {cle:'modeles',titre:'Modèles',dossier:'modeles/'}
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
  var f=[{nom:'index.json',donnees:JSON.stringify(idx,null,2)}];
  RUBRIQUES.concat(ANNEXES).forEach(function(r){ f.push({nom:r.dossier}); });
  return {index:idx, blob:zipEcrire(f)};
 }
 /* vérifie qu'un .pro a bien la structure attendue ; renvoie la liste des manques (vide si tout va bien) */
 async function verifier(blob){
  var z; try{ z=await zipLire(blob); }catch(e){ return [e.message]; }
  var manque=[]; if(!z['index.json']) return ['index.json absent'];
  var idx; try{ idx=JSON.parse(dec.decode(z['index.json'])); }catch(e){ return ['index.json illisible']; }
  if(idx.format!==FORMAT) manque.push('format inconnu');
  RUBRIQUES.concat(ANNEXES).forEach(function(r){ if(!(r.dossier in z)) manque.push('dossier '+r.dossier+' absent'); });
  return manque;
 }
 async function lire(blob){ var z=await zipLire(blob), idx=z['index.json']?JSON.parse(dec.decode(z['index.json'])):null; return {index:idx, fichiers:z}; }

 /* ---------- rangement dans le navigateur (IndexedDB) ---------- */
 var DB='been11-pro', ST='pro';
 function ouvrirDb(){ return new Promise(function(res,rej){ if(!G.indexedDB){ rej(new Error('Stockage du navigateur indisponible')); return; } var r=indexedDB.open(DB,1); r.onupgradeneeded=function(){ if(!r.result.objectStoreNames.contains(ST)) r.result.createObjectStore(ST); }; r.onsuccess=function(){ res(r.result); }; r.onerror=function(){ rej(r.error); }; }); }
 function tx(mode,fn){ return ouvrirDb().then(function(db){ return new Promise(function(res,rej){ var t=db.transaction(ST,mode), s=t.objectStore(ST), out=fn(s); t.oncomplete=function(){ db.close(); res(out&&out.result!==undefined?out.result:undefined); }; t.onerror=function(){ db.close(); rej(t.error); }; }); }); }
 function obtenir(id){ return tx('readonly',function(s){ return s.get(String(id||workspace().id)); }); }
 function ranger(rec){ return tx('readwrite',function(s){ s.put(rec,rec.id); }); }
 function oublier(id){ return tx('readwrite',function(s){ s.delete(String(id)); }); }

 /* création automatique : si le workspace ouvert n'a pas encore de .pro sur cet appareil, on le crée (une seule fois) */
 var enCours={};
 function assurer(ws){
  ws=ws||workspace(); if(enCours[ws.id]) return enCours[ws.id];
  enCours[ws.id]=obtenir(ws.id).then(function(rec){
   if(rec&&rec.blob) return rec;
   var c=creer(ws), r={id:ws.id,nom:nomFichier(ws),blob:c.blob,cree_le:c.index.cree_le,maj_le:c.index.maj_le,taille:c.blob.size};
   return ranger(r).then(function(){ try{ G.dispatchEvent(new CustomEvent('been11:pro-cree',{detail:{id:ws.id,nom:r.nom}})); }catch(_){ } return r; });
  }).finally(function(){ delete enCours[ws.id]; });
  return enCours[ws.id];
 }
 /* télécharger le .pro (contrôle : renommé .zip, il s'ouvre) */
 function telecharger(id){ return obtenir(id).then(function(rec){ if(!rec) return false; var a=document.createElement('a'); a.href=URL.createObjectURL(rec.blob); a.download=rec.nom; document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); },500); return true; }); }

 G.BeenPro={FORMAT:FORMAT,VERSION:VERSION,RUBRIQUES:RUBRIQUES,ANNEXES:ANNEXES,creer:creer,lire:lire,verifier:verifier,assurer:assurer,obtenir:obtenir,oublier:oublier,telecharger:telecharger,nomFichier:nomFichier,workspace:workspace,_zip:{ecrire:zipEcrire,lire:zipLire}};

 /* au démarrage : dès que le workspace est connu (après connexion), et à chaque changement de workspace */
 var vu='';
 function tick(){ try{ if(document.getElementById('pgAuth')) return; var P=G.PILOTAGE_PROJET, s=(typeof state!=='undefined'&&state&&state.projet); if(!P&&!(s&&s.id)) return; var w=workspace(); if(w.id===vu) return; vu=w.id; assurer(w).catch(function(e){ vu=''; console.warn('.pro :',e&&e.message||e); }); }catch(_){ } }
 if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',function(){ tick(); }); else tick();
 setInterval(tick,2000);
})();
/*PRO-END*/
