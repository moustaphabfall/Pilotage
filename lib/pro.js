/*PRO-BEGIN*/
/* Le fichier .pro : un seul fichier par workspace, lu en entier par l'IA (maquette « Maquette du fichier .pro », étape 2).
   C'est un zip, comme un .docx ou un .xlsx : en le renommant .zip on voit son contenu.
     00-index.json   la liste de tout, une référence par élément (au-dessus)
     01-administratif/ (dont organigramme/)  02-planning/  03-finance/  04-securite/  05-techniques/   dans l'ordre du chantier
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
  {cle:'cr',titre:'Comptes rendus (CR)',dossier:'01-administratif/cr/'},
  {cle:'organigramme',titre:'Organigramme',dossier:'01-administratif/organigramme/'},
  {cle:'planning',titre:'Planning',dossier:'02-planning/'},
  {cle:'finance',titre:'Finance',dossier:'03-finance/'},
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


 /* ---------- un Markdown par dossier (décision du 17/12) : le zip range et s'exporte ; le moteur, en mode manuel comme en mode assisté,
    lit le Markdown du dossier qui correspond à la demande (« <dossier>/00-dossier.md »), et « 00-index.md » à la racine pour choisir le dossier.
    Ils sont régénérés à chaque écriture du .pro, à partir des fiches .md des documents (elles-mêmes générées depuis le JSON). ---------- */
 var DOSSIER_MD='00-dossier.md', INDEX_MD='00-index.md';
 function dossiersDe(idx){ var l=RUBRIQUES.concat(ANNEXES).map(function(r){ return {cle:r.cle,titre:r.titre,dossier:r.dossier}; });
  (idx.documents||[]).forEach(function(d){ var dd=(d.md||'').replace(/[^/]+$/,''); if(dd&&!l.some(function(r){ return r.dossier===dd; })) l.push({cle:dd.replace(/\/$/,'').replace(/^\d+-/,''),titre:dd==='11-ia/'?'Produits de l’IA':dd.replace(/\/$/,''),dossier:dd}); });
  return l; }
 function pct(d){ var l=d.lecture||{}; return l.pourcentage!=null?l.pourcentage+' %':(l.complete?'100 %':'—'); }
 function cellMd(v){ return String(v==null||v===''?'—':v).replace(/\|/g,'\\|').replace(/\n/g,' '); }
 function syntheses(z,idx){
  var ds=dossiersDe(idx), quand=idx.maj_le||new Date().toISOString(), ws=idx.workspace||{};
  ds.forEach(function(r){
   var docs=(idx.documents||[]).filter(function(d){ return (d.md||'').replace(/[^/]+$/,'')===r.dossier; });
   var imgs=(idx.images||[]).filter(function(im){ return (im.fichier||'').replace(/[^/]+$/,'')===r.dossier; });
   var sous=ds.filter(function(x){ return x.dossier!==r.dossier&&x.dossier.indexOf(r.dossier)===0&&x.dossier.slice(r.dossier.length).split('/').length===2; });
   var m=['# '+r.titre,'','> Dossier `'+r.dossier+'` du .pro de « '+(ws.nom||'')+' ». Ce fichier est lu par le moteur (mode manuel ou assisté) pour toute demande sur ce dossier.','> Généré automatiquement le '+quand.slice(0,16).replace('T',' ')+' : ne pas modifier à la main.',''];
   m.push('- Documents : '+docs.length+(imgs.length?' · images : '+imgs.length:''));
   if(sous.length) m.push('- Sous-dossiers : '+sous.map(function(x){ return x.titre+' (`'+x.dossier+DOSSIER_MD+'`)'; }).join(', '));
   m.push('');
   if(docs.length){
    m.push('## Sommaire','','| Document | Type | Lot | Pages | Lu | Déposé le |','|---|---|---|---|---|---|');
    docs.forEach(function(d){ m.push('| '+[cellMd(d.titre||d.nom_origine),cellMd(d.sous_type||d.type||d.genre),cellMd(d.lot),cellMd(d.pages),pct(d),cellMd((d.depose_le||'').slice(0,10))].join(' | ')+' |'); });
    m.push('');
    docs.forEach(function(d){ var t=z[d.md]?dec.decode(z[d.md]):''; m.push('---','','<!-- document '+d.id+' · '+d.md+' -->','');
     m.push(t?t.replace(/^(#{1,5}) /gm,'#$1 '):'*(contenu absent : '+d.md+')*'); m.push(''); });
   } else if(!imgs.length) m.push('*(dossier vide)*','');
   if(imgs.length){ m.push('## Images','','| Image | Document | Page |','|---|---|---|'); imgs.forEach(function(im){ m.push('| `'+im.fichier+'` | '+cellMd(im.document)+' | '+cellMd(im.page)+' |'); }); m.push(''); }
   z[r.dossier]=z[r.dossier]||new Uint8Array(0); z[r.dossier+DOSSIER_MD]=enc.encode(m.join('\n'));
  });
  var t=['# .pro — '+(ws.nom||''),'','> Point d’entrée du moteur : choisir ici le dossier qui correspond à la demande, puis lire son `00-dossier.md`.','> Généré automatiquement le '+quand.slice(0,16).replace('T',' ')+'.','','| Dossier | Contenu | Documents | Fichier à lire |','|---|---|---|---|'];
  ds.forEach(function(r){ var n=(idx.documents||[]).filter(function(d){ return (d.md||'').replace(/[^/]+$/,'')===r.dossier; }).length; t.push('| '+r.titre+' | `'+r.dossier+'` | '+n+' | `'+r.dossier+DOSSIER_MD+'` |'); });
  t.push(''); z[INDEX_MD]=enc.encode(t.join('\n'));
 }
 function ordreNoms(z){ var tete=[INDEX,INDEX_MD]; return Object.keys(z).sort(function(a,b){ var ia=tete.indexOf(a), ib=tete.indexOf(b); if(ia>=0||ib>=0) return (ia<0?9:ia)-(ib<0?9:ib); return a<b?-1:a>b?1:0; }); }
 /* lecture par le moteur : le Markdown d'un dossier (par clé « planning », « cr »… ou chemin « 02-planning/ »), ou l'index Markdown sans argument */
 async function lireDossier(cle,wsId){ var rec=await obtenir(wsId||workspace().id); if(!rec||!rec.blob) return null; var z=await zipLire(rec.blob);
  if(!cle) return z[INDEX_MD]?dec.decode(z[INDEX_MD]):null;
  var r=RUBRIQUES.concat(ANNEXES).find(function(x){ return x.cle===cle||x.dossier===cle||x.dossier===cle+'/'; }), d=r?r.dossier:(/\/$/.test(cle)?cle:cle+'/');
  return z[d+DOSSIER_MD]?dec.decode(z[d+DOSSIER_MD]):null; }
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
  var z={}; z[INDEX]=enc.encode(JSON.stringify(idx,null,2)); RUBRIQUES.concat(ANNEXES).forEach(function(r){ z[r.dossier]=new Uint8Array(0); }); syntheses(z,idx);
  return {index:idx, blob:zipEcrire(ordreNoms(z).map(function(k){ return /\/$/.test(k)?{nom:k}:{nom:k,donnees:z[k]}; }))};
 }
 /* vérifie qu'un .pro a bien la structure attendue ; renvoie la liste des manques (vide si tout va bien) */
 async function verifier(blob){
  var z; try{ z=await zipLire(blob); }catch(e){ return [e.message]; }
  var manque=[]; if(!z[INDEX]) return [INDEX+' absent'];
  var idx; try{ idx=JSON.parse(dec.decode(z[INDEX])); }catch(e){ return [INDEX+' illisible']; }
  if(idx.format!==FORMAT) manque.push('format inconnu');
  RUBRIQUES.concat(ANNEXES).forEach(function(r){ if(!(r.dossier in z)) manque.push('dossier '+r.dossier+' absent'); });
  if(!z[INDEX_MD]) manque.push(INDEX_MD+' absent'); RUBRIQUES.concat(ANNEXES).forEach(function(r){ if(r.dossier in z&&!z[r.dossier+DOSSIER_MD]) manque.push(r.dossier+DOSSIER_MD+' absent'); });
  return manque;
 }
 async function lire(blob){ var z=await zipLire(blob), ji=z[INDEX]||z[INDEX_ANCIEN], idx=ji?JSON.parse(dec.decode(ji)):null; return {index:idx, fichiers:z}; }

 /* ---------- rangement dans le navigateur (IndexedDB) ---------- */
 var DB='been11-pro', ST='pro';
 function ouvrirDb(){ return new Promise(function(res,rej){ if(!G.indexedDB){ rej(new Error('Stockage du navigateur indisponible')); return; } var r=indexedDB.open(DB,1); r.onupgradeneeded=function(){ if(!r.result.objectStoreNames.contains(ST)) r.result.createObjectStore(ST); }; r.onsuccess=function(){ res(r.result); }; r.onerror=function(){ rej(r.error); }; }); }
 function tx(mode,fn){ return ouvrirDb().then(function(db){ return new Promise(function(res,rej){ var t=db.transaction(ST,mode), s=t.objectStore(ST), out=fn(s); t.oncomplete=function(){ db.close(); res(out&&out.result!==undefined?out.result:undefined); }; t.onerror=function(){ db.close(); rej(t.error); }; }); }); }
 function obtenir(id){ return tx('readonly',function(s){ return s.get(String(id||workspace().id)); }); }
 function ranger(rec){ return tx('readwrite',function(s){ s.put(rec,rec.id); }).then(function(r){ planPC(rec); return r; }); }
 function tous(){ return tx('readonly',function(s){ return s.getAll(); }); }
 /* ---------- copie sur l'ordinateur (v623) : l'utilisateur choisit un dossier (Chrome, Edge sur ordinateur) ;
    chaque zip y est réécrit à chaque enregistrement, rangé par activité : <dossier>/Been11/<Ingénierie|Construction|Nettoyage>/<nom>.pro ---------- */
 var PCDB='been11-pc', pcMem=null, pcAttente={}, pcMinuteur=null;
 function pcDispo(){ return typeof G.showDirectoryPicker==='function'; }
 function pcTx(mode,fn){ return new Promise(function(res){ if(!G.indexedDB){ res(undefined); return; } var r=indexedDB.open(PCDB,1); r.onupgradeneeded=function(){ r.result.createObjectStore('h'); };
   r.onsuccess=function(){ var db=r.result,t,q; try{ t=db.transaction('h',mode); q=fn(t.objectStore('h')); }catch(e){ try{ db.close(); }catch(_){ } res(undefined); return; } t.oncomplete=function(){ db.close(); res(q&&q.result); }; t.onerror=t.onabort=function(){ db.close(); res(undefined); }; }; r.onerror=function(){ res(undefined); }; }); }
 async function pcRacine(){ if(pcMem) return pcMem; try{ pcMem=await pcTx('readonly',function(s){ return s.get('racine'); })||null; }catch(_){ } return pcMem; }
 async function pcPermis(h,demander){ try{ var o={mode:'readwrite'}, p=h.queryPermission?await h.queryPermission(o):'granted'; if(p!=='granted'&&demander&&h.requestPermission) p=await h.requestPermission(o); return p==='granted'; }catch(_){ return false; } }
 function activiteDe(id){ var L=((G.PILOTAGE_PROJET||{}).projets)||[], x=L.find(function(p){ return String(p.id)===String(id); })||{}, t=String(x.type||'').toLowerCase();
   return /bureau|etude|archi/.test(t)?'Ingénierie':/nettoy/.test(t)?'Nettoyage':/logist/.test(t)?'Logistique':'Construction'; }
 async function ecrirePC(rec){ var h=await pcRacine(); if(!h||!rec||!rec.blob) return false; if(!(await pcPermis(h,false))) return false;
   var d=await h.getDirectoryHandle('Been11',{create:true}); d=await d.getDirectoryHandle(activiteDe(rec.id),{create:true});
   var f=await d.getFileHandle(String(rec.nom||(rec.id+'.pro')).replace(/[\\/:*?"<>|]+/g,' '),{create:true}), w=await f.createWritable(); await w.write(rec.blob); await w.close(); signaler('pc-ecrit',{id:rec.id}); return true; }
 function planPC(rec){ if(!pcMem&&!pcDispo()) return; pcAttente[rec.id]=rec; clearTimeout(pcMinuteur); pcMinuteur=setTimeout(function(){ var L=Object.keys(pcAttente).map(function(k){ return pcAttente[k]; }); pcAttente={};
   L.reduce(function(p,r){ return p.then(function(){ return ecrirePC(r).catch(function(e){ console.warn('.pro, copie sur l’ordinateur :',e&&e.message||e); }); }); },Promise.resolve()); },400); }
 async function ecrireTousPC(){ var L=(await tous())||[], n=0; for(var i=0;i<L.length;i++){ try{ if(await ecrirePC(L[i])) n++; }catch(e){ console.warn('.pro, copie sur l’ordinateur :',e&&e.message||e); } } return n; }
 async function choisirDossierPC(){ if(!pcDispo()) throw new Error('Ce navigateur ne permet pas d’écrire dans un dossier de l’ordinateur (Chrome ou Edge sur ordinateur).');
   var h=await G.showDirectoryPicker({id:'been11',mode:'readwrite'}); pcMem=h; try{ await pcTx('readwrite',function(s){ return s.put(h,'racine'); }); }catch(_){ }
   var n=await ecrireTousPC(); signaler('pc-dossier',{nom:h.name}); return {nom:h.name,ecrits:n}; }
 async function reconnecterPC(){ var h=await pcRacine(); if(!h) return choisirDossierPC(); if(!(await pcPermis(h,true))) throw new Error('Autorisation refusée.'); var n=await ecrireTousPC(); return {nom:h.name,ecrits:n}; }
 async function etatPC(){ if(!pcDispo()&&!pcMem) return {etat:'indisponible'}; var h=await pcRacine(); if(!h) return {etat:'aucun'}; return {etat:(await pcPermis(h,false))?'ok':'a-reconnecter',nom:h.name}; }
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
  /* v623 : 03-budget/ devient 03-finance/ (documents, images et chemins de l'index) */
  Object.keys(z).forEach(function(k){ if(k.indexOf('03-budget/')===0){ var nk='03-finance/'+k.slice(10); if(!(nk in z)) z[nk]=z[k]; delete z[k]; } });
  var mv=function(x){ return typeof x==='string'&&x.indexOf('03-budget/')===0?'03-finance/'+x.slice(10):x; };
  (idx.documents||[]).forEach(function(d){ d.md=mv(d.md); d.json=mv(d.json); if(d.rubrique==='budget') d.rubrique='finance'; });
  (idx.images||[]).forEach(function(im){ im.fichier=mv(im.fichier); });
  (idx.elements||[]).forEach(function(e){ ['md','json','fichier','chemin'].forEach(function(f){ if(e[f]) e[f]=mv(e[f]); }); });
  idx.rubriques=RUBRIQUES.map(function(r){ return {cle:r.cle,titre:r.titre,dossier:r.dossier}; }); idx.annexes=ANNEXES.map(function(r){ return {cle:r.cle,titre:r.titre,dossier:r.dossier}; });
  RUBRIQUES.concat(ANNEXES).forEach(function(r){ z[r.dossier]=new Uint8Array(0); });
  var now=new Date().toISOString(); idx.maj_le=now; z[INDEX]=enc.encode(JSON.stringify(idx,null,2));
  syntheses(z,idx); var noms=ordreNoms(z);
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
    INTÉGRATION D'UN DOCUMENT DANS LE .pro (extraction : lib/pro-extraction.js)
    Pour chaque document : <rubrique>/<id>.json (données, source unique) et <rubrique>/<id>.md (généré depuis le JSON).
    Images extraites → 06-images/, captures des pages dessinées (Gantt, plans, schémas) → 07-schemas/.
    Extraction en parallèle (un document par cœur), écriture du .pro dans la file d'attente (jamais une version écrasée).
    Cache par empreinte SHA-256 : un fichier déjà extrait n'est pas retraité.
    ==================================================================== */
 var ENT_DOSSIER={}; RUBRIQUES.forEach(function(r){ ENT_DOSSIER[r.cle]=r.dossier; }); var ENT_CLE={adm:'administratif',org:'organigramme',sec:'securite',pla:'planning',tec:'techniques',bud:'finance',mai:'maquette'};
 function ext(n){ var m=/\.([A-Za-z0-9]+)$/.exec(String(n||'')); return m?m[1].toLowerCase():''; }
 function genre(f){ var t=String(f&&f.type||'').toLowerCase(), e=ext(f&&f.name);
  if(t==='application/pdf'||e==='pdf') return 'pdf';
  if(e==='docx') return 'docx'; if(e==='xlsx'||e==='xlsm') return 'xlsx'; if(e==='pptx') return 'pptx';
  if(e==='ifc'||e==='ifczip') return 'ifc';
  if(/^image\//.test(t)||['jpg','jpeg','png','webp','gif','bmp','tif','tiff'].indexOf(e)>=0) return 'image';
  if(/^video\//.test(t)||['mp4','mov','m4v','webm','avi','mkv'].indexOf(e)>=0) return 'video';
  if(/^audio\//.test(t)||['mp3','m4a','wav','ogg','aac','opus','flac'].indexOf(e)>=0) return 'audio';
  if(/^text\//.test(t)||['txt','md','csv','json'].indexOf(e)>=0) return 'texte';
  return 'autre'; }
 function slug(s){ return String(s||'document').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60)||'document'; }
 var xP=null;
 function moteur(){ if(G.BeenProX) return Promise.resolve(G.BeenProX); if(xP) return xP; xP=new Promise(function(ok,ko){ var sc=document.createElement('script'); sc.src='lib/pro-extraction.js'; sc.onload=function(){ ok(G.BeenProX); }; sc.onerror=function(){ xP=null; ko(new Error('Module d’extraction indisponible')); }; document.head.appendChild(sc); }); return xP; }
 /* cache des extractions (empreinte du fichier) */
 var CDB='been11-pro-cache';
 function cacheTx(mode,fn){ return new Promise(function(res,rej){ if(!G.indexedDB){ res(undefined); return; } var r=indexedDB.open(CDB,1); r.onupgradeneeded=function(){ r.result.createObjectStore('x'); }; r.onerror=function(){ res(undefined); }; r.onsuccess=function(){ var db=r.result, t=db.transaction('x',mode), q=fn(t.objectStore('x')); t.oncomplete=function(){ db.close(); res(q&&q.result); }; t.onerror=function(){ db.close(); res(undefined); }; }; }); }
 var limiteDocs=null;
 /* maquette IFC : rien n'est deviné ; tableaux tirés du modèle lu par le lecteur IFC */
 function docMaquette(X,meta,M){
  var A=function(a){ return Array.isArray(a)?a:[]; }, niv={}, cat={}; A(M&&M.niveaux).forEach(function(n){ niv[n.id]=n.nom; }); A(M&&M.elements).forEach(function(e){ var k=e.cat||e.classe||'Autre'; cat[k]=(cat[k]||0)+1; });
  var T=function(id,titre,cols,rows){ return {id:id,type:'tableau',page:null,pages:[],methode:'lecteur IFC',titre:titre,colonnes:cols.map(function(c){ return {nom:c[0],titre:c[1],role:null,type:c[2]}; }),lignes:rows}; };
  var v=function(t,typ){ return t===''||t==null?{t:'',v:null,type:'vide'}:{t:String(t),v:typ==='nombre'?+t:String(t),type:typ}; };
  var tabs=M?[T('T1','Niveaux',[['niveau','Niveau','texte'],['cote_m','Cote (m)','nombre']],A(M.niveaux).map(function(n){ return {niveau:v(n.nom,'texte'),cote_m:v(n.cote,'nombre')}; })),
   T('T2','Éléments par catégorie',[['categorie','Catégorie','texte'],['nombre','Nombre','nombre']],Object.keys(cat).sort().map(function(k){ return {categorie:v(k,'texte'),nombre:v(cat[k],'nombre')}; })),
   T('T3','Pièces',[['piece','Pièce','texte'],['nom_long','Nom long','texte'],['niveau','Niveau','texte']],A(M.espaces).slice(0,5000).map(function(e){ return {piece:v(e.nom,'texte'),nom_long:v(e.nomLong,'texte'),niveau:v(niv[e.niveauId]||'','texte')}; }))]:[];
  var resume=M?'Schéma IFC : '+(M.schema||'?')+' · bâtiments : '+(A(M.batiments).map(function(b){ return b.nom; }).join(', ')||'—')+' · niveaux : '+A(M.niveaux).length+' · pièces : '+A(M.espaces).length+' · éléments : '+A(M.elements).length:'Maquette déposée : le contenu n’a pas été lu.';
  return {blocs:[{type:'paragraphe',texte:resume,page:null,methode:'lecteur IFC'}].concat(tabs.map(function(t){ return {type:'tableau',ref:t.id,page:null}; })).concat(tabs.length?[]:[]),tableaux:tabs,texte:resume};
 }
 async function extraireMeta(f,o,id,dossier,X){
  var g=genre(f), U=G.PILOTAGE_USER||{}, meta={id:id,nom:f.name||'document',type:o.type||'',sousType:o.sousType||'',lot:o.lot||'',rubrique:dossier.replace(/\/$/,''),ent:o.ent||'',genre:g,depose_le:new Date().toISOString(),par:{nom:U.nom||'',societe:U.societe||''}};
  if(g==='ifc'||g==='video'||g==='audio'||g==='autre'){
   var buf=await f.arrayBuffer(), h=await X.sha256(buf), d={format:'been11-doc',version:X.VERSION,id:id,genre:g,nbPages:null,source:{nom:meta.nom,type:meta.type,sous_type:meta.sousType,lot:meta.lot,rubrique:meta.rubrique,genre:g,mime:f.type||'',taille:buf.byteLength,sha256:h,depose_le:meta.depose_le,par:meta.par},extraction:{version:X.VERSION,methode:g==='ifc'?'lecteur IFC':g==='autre'?'aucune (format non lu)':'transcription (à faire)',duree_ms:0,ia:false},pages:[],blocs:[],tableaux:[],images:[],planning:null,champs:null,qualite:null,ia:null};
   if(g==='ifc'){ var m=docMaquette(X,meta,o.maquette); d.blocs=m.blocs; d.tableaux=m.tableaux; d.pages=[{n:1,texte:m.texte,methode:'lecteur IFC'}]; }
   if(g==='video'||g==='audio') d.transcription={statut:'a_faire'};
   if(g==='autre') d.blocs=[{type:'paragraphe',texte:'Format non lu : seul le fichier d’origine est référencé.',page:null,methode:'aucune'}];
   d.qualite={note:g==='autre'?0:100,texte_lisible:null,symboles_conserves:null,tableaux_conserves:null,pages_douteuses:g==='autre'?[{page:null,raison:'format non lu'}]:[]};
   if(g==='ifc') h=await X.sha256(enc.encode(JSON.stringify(o.maquette||null)));
   d.source.sha256=h;
   d.lecture={complete:g==='ifc',lisible:g!=='autre',pourcentage:g==='ifc'?100:0,pages_total:null,pages_lues:null,manques:g==='ifc'?[]:[{page:null,raison:g==='autre'?'format non lisible':'transcription à faire'}],sha256:h,version:X.VERSION,le:new Date().toISOString()};
   d._images=[]; d._captures=[]; d._pdfImages=[]; return d; }
  /* cache : même empreinte → même extraction (on ne garde que les données, pas l'identité du dépôt) */
  var buf2=await f.arrayBuffer(), h2=await X.sha256(buf2), c=await cacheTx('readonly',function(st){ return st.get(h2+'|'+X.VERSION); });
  if(c&&c.doc&&c.doc.lecture&&c.doc.lecture.complete){ var d2=c.doc; d2.id=id; d2.source=Object.assign(d2.source,{nom:meta.nom,type:meta.type,sous_type:meta.sousType,lot:meta.lot,rubrique:meta.rubrique,depose_le:meta.depose_le,par:meta.par}); d2._images=c.images||[]; d2._captures=c.captures||[]; d2._pdfImages=c.pdfImages||[]; d2.extraction.depuis_cache=true; d2.extraction.duree_ms=0; return d2; }
  var d3=await X.extraireDocument(new File([buf2],f.name,{type:f.type}),meta,{progres:o.progres});
  if(d3.lecture&&d3.lecture.complete) try{ var copie=JSON.parse(X.versJson(d3)); await cacheTx('readwrite',function(st){ st.put({doc:copie,images:d3._images,captures:d3._captures,pdfImages:d3._pdfImages},h2+'|'+X.VERSION); }); }catch(_){ }
  return d3;
 }
 /* f : le fichier déposé ; o : {ent, type, sousType, lot, titre, projet, projetNom, gedId, maquette} */
 function dossierDe(f,o){ var g=genre(f); if((o.ent==='adm'||!o.ent)&&/^(?:compte[- ]rendu|cr\b)/i.test(o.type||'')) return ENT_DOSSIER.cr; return g==='video'?'09-videos/transcriptions/':g==='audio'?'08-audios/transcriptions/':ENT_DOSSIER[ENT_CLE[o.ent]||'administratif']; }
 /* extraction en parallèle (un document par cœur) ; écriture du .pro ensuite, dans la file d'attente */
 function integrer(f,o){ o=o||{};
  if(!o.progres&&genre(f)==='pdf'){ var dit=false; o.progres=function(k,n){ if(n>=8&&!dit){ dit=true; toast('Lecture de « '+(f.name||'')+' » ('+n+' pages) en cours…'); } }; }
  var pre=moteur().then(function(X){ if(!limiteDocs) limiteDocs=X.limite(X.COEURS); return limiteDocs(function(){ return extraireMeta(f,o,'__doc__',dossierDe(f,o),X); }).then(function(doc){ return {X:X,doc:doc}; }); });
  return pre.then(function(r){ var p=file.then(function(){ return integrer1(f,o,r.X,r.doc); }); file=p.catch(function(){}); return p; });
 }
 async function integrer1(f,o,X,doc){
  var cur=workspace(), ws=(o.projet&&o.projet!==cur.id)?{id:String(o.projet),nom:String(o.projetNom||o.projet),type:''}:cur;
  var rec=await assurer(ws), z=await zipLire(rec.blob), idx=JSON.parse(dec.decode(z[INDEX]));
  idx.compteurs=idx.compteurs||{img:0,doc:{}}; idx.compteurs.sch=idx.compteurs.sch||0; idx.documents=idx.documents||[]; idx.images=idx.images||[];
  var g=genre(f), media=g==='video'||g==='audio';
  var dossier=dossierDe(f,o);
  var titre=String(o.titre||f.name||'document').replace(/\.[A-Za-z0-9]+$/,'').trim()||'document', base=slug(titre), cle=dossier+base;
  var id, ancien=o.remplace?(idx.documents||[]).find(function(x){ return x.id===o.remplace; }):null;
  if(ancien){ id=ancien.id; dossier=ancien.json.replace(/[^/]+$/,''); idx.documents=idx.documents.filter(function(x){ return x!==ancien; }); (ancien.images||[]).forEach(function(r){ idx.images=idx.images.filter(function(im){ if(im.ref===r){ delete z[im.fichier]; return false; } return true; }); }); delete z[ancien.md]; delete z[ancien.json]; }
  else { var v=(idx.compteurs.doc[cle]||0)+1; idx.compteurs.doc[cle]=v; id=base+'-v'+v;
   if(!o.precedent&&v>1){ var pr=(idx.documents||[]).filter(function(x){ return x.id===base+'-v'+(v-1)&&x.json&&x.json.indexOf(dossier)===0; })[0]; if(pr) o.precedent=pr.id; } }
  doc.id=id; if(doc.planning) doc.planning.taches.forEach(function(t){ if(t.provenance) t.provenance.document=id; }); doc.source.titre=titre; if(o.gedId) doc.source.ged=o.gedId;
  /* images et captures : références img-NNN / sch-NNN, liées au document et à la page */
  var refs=[];
  var poser=function(blob,page,dos,pref){ var n=pref==='img'?++idx.compteurs.img:++idx.compteurs.sch, ref=pref+'-'+String(n).padStart(3,'0'), ch=dos+ref+'.png'; refs.push({ref:ref,chemin:ch,blob:blob,page:page}); idx.images.push({ref:ref,fichier:ch,document:id,page:page||null}); doc.images.push({ref:ref,fichier:ch,page:page||null,genre:pref==='sch'?'capture de page dessinée':'image'}); return ref; };
  (doc._pdfImages||[]).forEach(function(im){ var ref=poser(im.blob,im.page,'06-images/','img'); doc.blocs.push({type:'image',ref:ref,page:im.page,methode:'image intégrée au PDF'}); });
  (doc._images||[]).forEach(function(b,k){ var ref=poser(b,null,'06-images/','img'); doc.blocs.forEach(function(bl){ if(bl.type==='image'&&bl.image===k&&!bl.ref){ bl.ref=ref; delete bl.image; } }); });
  (doc._captures||[]).forEach(function(c){ var ref=poser(c.blob,c.page,'07-schemas/','sch'); doc.blocs.forEach(function(bl){ if(bl.type==='dessin'&&bl.page===c.page&&!bl.ref) bl.ref=ref; }); });
  /* les blocs image d'un PDF sont rangés à leur page */
  if(doc.genre==='pdf') doc.blocs=stableTri(doc.blocs);
  for(var i=0;i<refs.length;i++) z[refs[i].chemin]=new Uint8Array(await refs[i].blob.arrayBuffer());
  /* fichier modifié : relu en entier, comparé à la version précédente ; nouvelle version avec un nota qui décrit l'évolution */
  var prec=o.precedent?(idx.documents||[]).find(function(x){ return x.id===o.precedent; }):null;
  if(prec&&z[prec.json]){ try{ doc.evolution=X.comparer(JSON.parse(dec.decode(z[prec.json])),JSON.parse(X.versJson(doc))); }catch(e){ doc.evolution={depuis:prec.id,resume:'Comparaison impossible : '+(e&&e.message||e),details:[]}; } }
  var md=X.versMarkdown(doc), json=X.versJson(doc);
  z[dossier+id+'.md']=enc.encode(md); z[dossier+id+'.json']=enc.encode(json);
  /* vérification de l'intégration : le .md et le .json sont bien là et disent la même chose, toutes les images sont rangées */
  var verif=verifierIntegration(z,dossier+id,doc,refs,X);
  var q=doc.qualite||{};
  idx.documents.push({id:id,ged:o.gedId||null,nom_origine:doc.source.nom,titre:titre,genre:doc.genre,type:doc.source.type,sous_type:doc.source.sous_type,lot:doc.source.lot,rubrique:doc.source.rubrique,depose_le:doc.source.depose_le,par:doc.source.par,pages:doc.nbPages,sha256:doc.source.sha256,methode:doc.extraction.methode,qualite:q.note==null?null:q.note,a_verifier:(q.pages_douteuses||[]).length,md:dossier+id+'.md',json:dossier+id+'.json',images:refs.map(function(r){ return r.ref; }),planning:doc.planning?{taches:doc.planning.nb_taches,jalons:doc.planning.nb_jalons}:null,transcription:doc.transcription||null,duree_ms:doc.extraction.duree_ms,lecture:Object.assign({},doc.lecture,{integration_verifiee:verif.ok,problemes:verif.problemes}),precedent:prec?prec.id:null,evolution:doc.evolution?doc.evolution.resume:null});
  if(!z['FORMAT.md']) z['FORMAT.md']=enc.encode(FORMAT_MD);
  var now=new Date().toISOString(); idx.maj_le=now; idx.format_documents='been11-doc '+X.VERSION; z[INDEX]=enc.encode(JSON.stringify(idx,null,2));
  syntheses(z,idx); var noms=ordreNoms(z);
  var blob=zipEcrire(noms.map(function(k){ return /\/$/.test(k)?{nom:k}:{nom:k,donnees:z[k]}; }));
  rec.blob=blob; rec.maj_le=now; rec.taille=blob.size; await ranger(rec);
  signaler('pro-integre',{id:ws.id,ref:id,images:refs.length});
  if(ws.id===cur.id) synchroniserUneFois();
  var tr=null; if(media&&o.transcrire!==false) tr=transcrire(f,{wsId:ws.id,id:id,dossier:dossier,X:X});
  return {ok:true,ref:id,md:dossier+id+'.md',json:dossier+id+'.json',fichier:dossier+id+'.md',images:refs.map(function(r){ return r.ref; }),genre:doc.genre,qualite:q.note,duree_ms:doc.extraction.duree_ms,planning:doc.planning?{taches:doc.planning.nb_taches,jalons:doc.planning.nb_jalons}:null,transcription:tr};
 }
 /* l'intégration est-elle complète ? (fichiers présents, JSON relisible, Markdown = celui du JSON, pages et images toutes là) */
 function verifierIntegration(z,base,doc,refs,X){ var pb=[];
  if(!z[base+'.md']) pb.push('.md absent'); if(!z[base+'.json']) pb.push('.json absent');
  try{ var j=JSON.parse(dec.decode(z[base+'.json'])); if(X.versMarkdown(j)!==dec.decode(z[base+'.md'])) pb.push('.md différent du .json');
   if(doc.nbPages&&doc.genre==='pdf'&&j.pages.length!==doc.nbPages) pb.push('pages : '+j.pages.length+' sur '+doc.nbPages); }catch(e){ pb.push('.json illisible'); }
  refs.forEach(function(r){ if(!z[r.chemin]) pb.push('image '+r.ref+' absente'); });
  return {ok:!pb.length,problemes:pb}; }
 /* un document est-il lu et intégré à 100 % pour CE fichier ? (le marqueur ne vaut plus si le fichier a changé ou si l'extraction a changé) */
 function marqueurValable(e,sha,X){ var l=e&&e.lecture; return !!(l&&l.complete&&l.integration_verifiee&&l.version===X.VERSION&&e.sha256===sha&&l.sha256===sha); }
 function stableTri(bl){ return bl.map(function(b,i){ return {b:b,i:i}; }).sort(function(a,c){ var pa=a.b.page==null?1e9:a.b.page, pc=c.b.page==null?1e9:c.b.page; return pa-pc||a.i-c.i; }).map(function(x){ return x.b; }); }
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
 /* transcription d'un média déjà intégré : le texte et les repères de temps entrent dans le JSON du document ; le Markdown est régénéré */
 async function transcrire(f,info){
  var X=info.X, jsonCh=info.dossier+info.id+'.json', mdCh=info.dossier+info.id+'.md';
  var maj=function(fn){ return majPro(info.wsId,function(z,idx){ var d=JSON.parse(dec.decode(z[jsonCh])); fn(d); z[jsonCh]=enc.encode(X.versJson(d)); z[mdCh]=enc.encode(X.versMarkdown(d)); var e=(idx.documents||[]).find(function(x){ return x.id===info.id; }); if(e){ e.transcription=d.transcription; e.methode=d.extraction.methode; if(d.lecture) e.lecture=Object.assign({},e.lecture||{},d.lecture,{integration_verifiee:true}); } }); };
  try{
   await maj(function(d){ d.transcription={statut:'en_cours'}; }); toast('Transcription de « '+(f.name||'')+' » en cours, sur cet appareil.');
   var t0=performance.now(), son=await sonMono16k(f), dernier=0;
   var r=await ((G.BeenPro&&G.BeenPro.transcripteur)||transcrireWhisper)(son.audio,function(d){ if(d.etat==='telechargement'&&d.pc-dernier>=25){ dernier=d.pc; toast('Préparation de la transcription (première fois) : '+d.pc+' %'); } });
   var segs=(r.segments||[]).filter(function(x){ return String(x.texte||'').trim(); }).map(function(x){ return {debut_s:x.de==null?null:Math.round(x.de*10)/10,fin_s:x.a==null?null:Math.round(x.a*10)/10,repere:hms(x.de),texte:String(x.texte).trim()}; });
   var texte=segs.length?segs.map(function(x){ return '['+x.repere+'] '+x.texte; }).join('\n'):String(r.texte||'').trim();
   await maj(function(d){ d.transcription={statut:'fait',duree_s:Math.round(son.duree),segments:segs.length,fait_le:new Date().toISOString(),avertissement:'Transcription automatique : à relire.'};
    d.lecture=Object.assign({},d.lecture||{},{complete:true,pourcentage:100,manques:[],le:new Date().toISOString()});     d.extraction.methode='transcription sur l’appareil (Whisper)'; d.extraction.duree_ms=Math.round(performance.now()-t0);
    d.pages=[{n:1,texte:texte||'(aucune parole détectée)',methode:d.extraction.methode,segments:segs}];
    d.blocs=[{type:'paragraphe',texte:'Durée : '+hms(son.duree)+' — transcription automatique, à relire.',page:null,methode:d.extraction.methode},{type:'liste',numerotee:false,items:segs.length?segs.map(function(x){ return {texte:'['+x.repere+'] '+x.texte}; }):[{texte:texte||'(aucune parole détectée)'}],page:null,methode:d.extraction.methode}];
    d.qualite={note:segs.length?80:50,texte_lisible:null,symboles_conserves:null,tableaux_conserves:null,pages_douteuses:[{page:null,raison:'transcription automatique à relire'}]}; });
   signaler('pro-transcrit',{ref:info.id}); toast('Transcription terminée : « '+(f.name||'')+' ».'); return {ok:true,segments:segs.length};
  }catch(e){ try{ await maj(function(d){ d.transcription={statut:'echec',erreur:String(e&&e.message||e).slice(0,200)}; }); }catch(_){ } toast('Transcription impossible pour « '+(f.name||'')+' » : '+(e&&e.message||e)); return {ok:false,erreur:String(e&&e.message||e)}; }
 }
 /* modifie le .pro d'un workspace (dans la file d'attente) puis l'enregistre et le synchronise */
 function majPro(wsId,fn){ var r=file.then(async function(){
   var rec=await obtenir(wsId); if(!rec) return; var z=await zipLire(rec.blob), idx=JSON.parse(dec.decode(z[INDEX])); fn(z,idx);
   var now=new Date().toISOString(); idx.maj_le=now; z[INDEX]=enc.encode(JSON.stringify(idx,null,2));
   syntheses(z,idx); var noms=ordreNoms(z);
   rec.blob=zipEcrire(noms.map(function(k){ return /\/$/.test(k)?{nom:k}:{nom:k,donnees:z[k]}; })); rec.maj_le=now; rec.taille=rec.blob.size; await ranger(rec); });
  file=r.catch(function(){}); return r.then(function(){ if(wsId===workspace().id) synchroniserUneFois(); }); }
 /* ---------- reprise : intégrer au .pro les documents déjà présents dans le projet (déposés avant l'intégration, ou avec l'ancienne extraction) ----------
    Une seule fois par projet et par version d'extraction (automatique à l'ouverture), ou à la demande : BeenPro.reintegrer().
    Un document déjà intégré avec la version actuelle n'est pas refait ; les fiches de l'ancien format qu'on refait sont retirées. */
 var repriseEnCours={}, REPRISE_AUTO=false;   /* reprise automatique coupée (16/12 : page bloquée puis plantée sur un gros PDF) ; à la demande : BeenPro.reintegrer() */
 async function reintegrer(opt){
  opt=opt||{}; var ws=workspace(); if(repriseEnCours[ws.id]) return repriseEnCours[ws.id];
  var run=(async function(){
   if(typeof G.vgProSources!=='function'||!G.depotDocument||typeof G.depotDocument.resoudre!=='function') return {ok:false,raison:'sources indisponibles'};
   var X=await moteur(), src=G.vgProSources(), rec=await assurer(ws), l=await lire(rec.blob), idx=l.index||{};
   if(opt.attendre!==false&&!enLigneCharge()) return {ok:false,raison:'données en ligne pas encore chargées'};
   /* chaque fichier déposé est comparé à son marqueur de lecture : valable (même fichier, lu à 100 %, intégration vérifiée) → on n'y touche pas ;
      même fichier mais lecture incomplète ou ancienne extraction → relu et remplacé ; fichier modifié → nouvelle version ; jamais lu → lu */
   var parGed={}; (idx.documents||[]).forEach(function(d){ if(d.ged) parGed[d.ged]=d; }); var anciensGed={}; (idx.elements||[]).forEach(function(e){ if(e.source&&e.source.ged) anciensGed[e.source.ged]=e; });
   var aFaire=[], maq=[], nbOk=0, sansPre=[];
   for(var si=0;si<src.documents.length;si++){ var d0=src.documents[si], e0=parGed[d0.id];
    try{ var r0=await G.depotDocument.resoudre(d0.id), b0=r0.blob, sha0=await X.sha256(await b0.arrayBuffer());
     if(marqueurValable(e0,sha0,X)){ nbOk++; continue; }
     if(e0&&e0.lecture&&e0.lecture.lisible===false&&e0.sha256===sha0){ nbOk++; continue; }
     aFaire.push(Object.assign({},d0,{blob:b0,nomF:r0.nom,typeF:r0.type,remplace:e0&&e0.sha256===sha0?e0.id:null,precedent:e0&&e0.sha256!==sha0?e0.id:null})); }
    catch(e){ var m0e=String(e&&e.message||e); if(SANS_FICHIER.test(m0e)) sansPre.push({id:d0.id,nom:d0.nom}); else aFaire.push(Object.assign({},d0,{erreur:m0e})); } }
   for(var mi=0;mi<src.maquettes.length;mi++){ var m0=src.maquettes[mi], em=parGed[m0.id], shm=await X.sha256(enc.encode(JSON.stringify(m0.maquette||null))); if(marqueurValable(em,shm,X)){ nbOk++; continue; } maq.push(Object.assign({},m0,{remplace:em&&em.sha256===shm?em.id:null,prec:em&&em.sha256!==shm?em.id:null})); }
   var em0=function(m){ return m.prec||null; }, total=aFaire.length+maq.length, n=0, ok=0, ko=[], sans=sansPre;
   if(!total){ await marquerReprise(ws.id,X); return {ok:true,total:0,integres:0,deja_lus:nbOk,echecs:[],sansFichier:sans}; }
   if(!opt.silencieux) toast('Intégration des documents existants au .pro : '+total+' document'+(total>1?'s':'')+'.');
   var anciens=(idx.elements||[]).filter(function(e){ return e.type==='document'&&e.source&&e.source.ged; });
   for(var di=0;di<aFaire.length;di++){ await (async function(d){
    try{ if(d.erreur) throw new Error(d.erreur); var f=new File([d.blob],d.nomF||d.nom||'document',{type:d.typeF||d.blob.type||''});
     await integrer(f,{ent:d.ent,type:d.type,lot:d.lot,titre:d.nom,gedId:d.id,remplace:d.remplace,precedent:d.precedent,transcrire:opt.transcrire===true}); ok++; }
    catch(e){ var msg=String(e&&e.message||e);
     /* fiche sans fichier joint (document saisi dans l'appli, ligne de GED sans pièce) : rien à extraire, ce n'est pas un échec */
     if(SANS_FICHIER.test(msg)) sans.push({id:d.id,nom:d.nom}); else ko.push({id:d.id,nom:d.nom,erreur:msg}); }
    n++; if(!opt.silencieux&&total>=4&&(n===total||n%Math.ceil(total/4)===0)) toast('Intégration des documents existants : '+n+' / '+total);
   })(aFaire[di]); await new Promise(function(r){ setTimeout(r,300); }); }
   for(var i=0;i<maq.length;i++){ var m=maq[i]; try{ await integrer(new File([],String(m.nom).replace(/\.ifc$/i,'')+'.ifc'),{ent:'mai',type:'Maquette IFC'+(m.indice!=null?' · indice '+m.indice:''),titre:m.nom,gedId:m.id,maquette:m.maquette,remplace:m.remplace,precedent:em0(m)}); ok++; }catch(e){ ko.push({id:m.id,nom:m.nom,erreur:String(e&&e.message||e)}); } n++; }
   /* les fiches de l'ancien format refaites sont retirées */
   if(anciens.length){ var refaits={}; aFaire.concat(maq).forEach(function(d){ refaits[d.id]=1; });
    await majPro(ws.id,function(z,ix){ ix.elements=(ix.elements||[]).filter(function(e){ if(e.type==='document'&&e.source&&refaits[e.source.ged]){ delete z[e.fichier]; (e.images||[]).forEach(function(im){ Object.keys(z).forEach(function(k){ if(k.indexOf('/'+im+'.')>0) delete z[k]; }); }); ix.elements_retires=(ix.elements_retires||0)+1; return false; } return !(e.type==='image'&&e.document&&ix.elements.some(function(x){ return x.ref===e.document&&x.source&&refaits[x.source.ged]; })); }); }); }
   /* reprise terminée seulement sans vrai échec : sinon elle est retentée à la prochaine ouverture (fichier pas encore disponible sur cet appareil, réseau…) */
   if(!ko.length) await marquerReprise(ws.id,X);
   if(ko.length) console.warn('.pro, reprise : documents impossibles',ko);
   var aTraiter=total;
   if(!opt.silencieux) toast('Documents existants intégrés au .pro : '+ok+' / '+aTraiter+(ko.length?' ('+ko.length+' impossible'+(ko.length>1?'s':'')+', nouvel essai à la prochaine ouverture)':'')+(sans.length?'. '+sans.length+' fiche'+(sans.length>1?'s':'')+' sans fichier joint, ignorée'+(sans.length>1?'s':''):'')+'.');
   return {ok:true,total:total,integres:ok,deja_lus:nbOk,echecs:ko,sansFichier:sans};
  })().finally(function(){ delete repriseEnCours[ws.id]; });
  repriseEnCours[ws.id]=run; return run;
 }
 var SANS_FICHIER=/Aucune pi[eè]ce jointe|Document introuvable|^absent$|^introuvable$/i;
 /* la reprise lit les documents de l'état affiché : elle attend que la version en ligne du workspace soit chargée et adoptée
    (avant, l'état affiché peut être la copie de l'appareil, voire celle d'un autre workspace) */
 function enLigneCharge(){ try{ if(!G.PILOTAGE_SB&&!G.PILOTAGE_PROJET) return true; var P=G._protInst; if(!P||!P.charge) return false; if(typeof sbHold!=='undefined'&&sbHold) return false; var s=document.getElementById('syncStatus'); return !(s&&s.dataset&&s.dataset.kind==='ko'); }catch(_){ return false; } }
 /* état de lecture de tous les documents du .pro (sans relire les fichiers) */
 async function etatLecture(wsId){ var rec=await obtenir(wsId||workspace().id); if(!rec) return []; var l=await lire(rec.blob); return (l.index.documents||[]).map(function(d){ var c=d.lecture||{}; return {id:d.id,nom:d.nom_origine,complet:!!(c.complete&&c.integration_verifiee),pourcentage:c.pourcentage==null?null:c.pourcentage,manques:c.manques||[],problemes:c.problemes||[]}; }).concat((l.index.elements||[]).filter(function(e){ return e.type==='document'; }).map(function(e){ return {id:e.ref,nom:e.source&&e.source.nom,complet:false,pourcentage:null,manques:[{page:null,raison:'ancien format, sans marqueur : à relire'}],problemes:[]}; })); }
 function marquerReprise(wsId,X){ return majPro(wsId,function(z,idx){ idx.reprise={version:X.VERSION,le:new Date().toISOString()}; }); }
 async function repriseAuto(essai){ essai=essai|0; if(!enLigneCharge()){ if(essai<60) setTimeout(function(){ repriseAuto(essai+1); },5000); return; } try{ var ws=workspace(), rec=await obtenir(ws.id); if(!rec) return; var l=await lire(rec.blob), X=await moteur(); if(l.index&&l.index.reprise&&l.index.reprise.version===X.VERSION) return; if(typeof G.vgProSources!=='function') return; await reintegrer({}); }catch(e){ console.warn('.pro, reprise :',e&&e.message||e); } }
 /* résultats d'une IA : rangés à part (11-ia/), marqués « produit par IA », jamais mélangés aux données extraites par le code */
 function enregistrerIA(wsId,docId,donnees){ return majPro(wsId||workspace().id,function(z,idx){ var ch='11-ia/'+docId+'.json', prev=z[ch]?JSON.parse(dec.decode(z[ch])):{document:docId,produit_par:'IA',resultats:[]}; prev.resultats.push({le:new Date().toISOString(),produit_par:'IA',donnees:donnees}); z['11-ia/']=z['11-ia/']||new Uint8Array(0); z[ch]=enc.encode(JSON.stringify(prev,null,1)); }); }
 var FORMAT_MD=['# Format du fichier .pro (Been11)','',
  'Le .pro est un zip ordinaire. Il se lit sans la plateforme et sans IA.','',
  '## Racine','',
  '- `00-index.json` : la liste de tout. `documents[]` : id, nom d’origine, genre, type, lot, rubrique, date de dépôt, auteur, nombre de pages, empreinte SHA-256, méthode d’extraction, note de qualité (0–100), chemins `md` et `json`. `images[]` : ref, fichier, document, page.',
  '- `00-index.md` : point d’entrée du moteur, en Markdown : la liste des dossiers et le fichier à lire pour chacun.',
  '- `FORMAT.md` : ce fichier.','',
  '## Un Markdown par dossier','',
  'Chaque dossier contient `00-dossier.md` : son sommaire (document, type, lot, pages, lecture) puis le contenu Markdown complet de chacun de ses documents. Le moteur, en mode manuel comme en mode assisté, lit le `00-dossier.md` du dossier qui correspond à la demande. Ces fichiers sont régénérés à chaque écriture du .pro : on ne les modifie pas à la main.','',
  '## Dossiers (ordre du chantier)','',
  '01-administratif (cr/ : comptes rendus, organigramme/), 02-planning, 03-finance (ex-budget), 04-securite, 05-techniques (maquette/), 06-images, 07-schemas (captures des pages dessinées : Gantt, plans), 08-audios/transcriptions, 09-videos/transcriptions, 10-modeles, 11-ia (seulement si une IA a produit quelque chose).','',
  '## Un document = deux fichiers qui disent la même chose','',
  '- `<id>.json` : la source. Le Markdown est généré à partir de lui.',
  '- `<id>.md` : lecture humaine et IA (métadonnées en tête, « ### Page N », titres, listes, tableaux Markdown, points à vérifier).','',
  '## Contenu du JSON (`format: been11-doc`)','',
  '- `source` : nom, type, lot, rubrique, genre, taille, sha256, date de dépôt, auteur.',
  '- `extraction` : méthode (texte natif, structure Word/Excel/PowerPoint, OCR, transcription), méthode par page, durée.',
  '- `pages[n].texte` : texte brut de chaque page (recherche plein texte).',
  '- `blocs[]` : titre (niveau), paragraphe, liste, tableau (ref), image (ref), dessin (description factuelle, renvoi au tableau), notes ; chaque bloc a sa page et sa méthode.',
  '- `tableaux[]` : id, page(s), méthode, `colonnes[]` (nom, titre, rôle, type), `lignes[]` = objets {colonne: {t: texte d’origine, v: valeur typée, type}}. Dates : `v` en ISO (AAAA-MM-JJ), `t` garde le texte. Durées et marges : nombres. Montants : nombre + unité + HT/TTC. Codes : identifiants.',
  '- `champs` : dates, montants, entreprises, codes, références repérés par règles simples, avec leur page.',
  '- `planning` (si le document est un planning) : `taches[]` = code, titre, titulaire, durée, début/fin au plus tôt, début/fin au plus tard, marge, `antecedents[]` = {tache, type FS/SS/FF/SF, decalage signé}, genre (tache/jalon/evenement), provenance (page, méthode, ligne). `controle` : convention des durées détectée, contrôle début + durée = fin, marges recalculées.',
  '- `qualite` : note, texte lisible, symboles conservés, tableaux conservés, `pages_douteuses[]`.',
  '- `transcription` (vidéo, audio) : statut, segments avec repères de temps dans `pages[0].segments`.','',
  '## Règles','',
  '- Rien n’est deviné : une valeur incertaine reste vide avec `a_verifier`, et la page est signalée dans `qualite.pages_douteuses`.',
  '- Les résultats d’une IA vont dans `11-ia/<id>.json`, marqués `produit_par: "IA"` ; ils n’écrasent jamais les données extraites par le code.',''].join('\n');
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
 G.BeenPro={FORMAT:FORMAT,pcDispo:pcDispo,choisirDossierPC:choisirDossierPC,reconnecterPC:reconnecterPC,etatPC:etatPC,ecrireTousPC:ecrireTousPC,lireDossier:lireDossier,DOSSIER_MD:DOSSIER_MD,INDEX_MD:INDEX_MD,VERSION:VERSION,RUBRIQUES:RUBRIQUES,ANNEXES:ANNEXES,creer:creer,lire:lire,verifier:verifier,assurer:assurer,obtenir:obtenir,envoyer:envoyer,synchroniser:synchroniserUneFois,enLigne:enLigne,reglerEnLigne:reglerEnLigne,oublier:oublier,telecharger:telecharger,exporter:exporter,integrer:integrer,reintegrer:reintegrer,etatLecture:etatLecture,transcrire:transcrire,enregistrerIA:enregistrerIA,moteur:moteur,transcripteur:null,nomFichier:nomFichier,workspace:workspace,_zip:{ecrire:zipEcrire,lire:zipLire}};

 /* au démarrage : dès que le workspace est connu (après connexion), et à chaque changement de workspace */
 var vu='';
 function tick(){ try{ if(document.getElementById('pgAuth')) return; var P=G.PILOTAGE_PROJET, s=(typeof state!=='undefined'&&state&&state.projet); if(!P&&!(s&&s.id)) return; var w=workspace(); if(w.id===vu) return; vu=w.id; assurer(w).then(function(){ return synchroniserUneFois(); }).then(function(){ if(REPRISE_AUTO) setTimeout(repriseAuto,8000); }).catch(function(e){ vu=''; console.warn('.pro :',e&&e.message||e); }); }catch(_){ } }
 if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',function(){ tick(); }); else tick();
 setInterval(tick,2000);
})();
/*PRO-END*/
