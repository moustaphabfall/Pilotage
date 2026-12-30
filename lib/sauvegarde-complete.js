/* S17 · Sauvegarde complète avec pièces jointes (R2). Module pur : la lecture et le dépôt des fichiers sont fournis par l'appelant
   (en production : window.PILOTAGE_BLOBS.fetch / .upload ; en test : un faux magasin). Aucune écriture Supabase ici.
   Format : un seul fichier JSON {format, version, date, etat, pieces[], manquantes[], compteurs, sommes}.
   Honnêteté : une pièce illisible ou au-delà de la limite est LISTÉE (manquantes), jamais omise en silence. */
(function(root,f){ var m=f(); if(typeof module==='object'&&module.exports) module.exports=m; else root.SauvegardeComplete=m; })(this,function(){
  'use strict';
  var FORMAT='pilotage-sauvegarde-complete', VERSION=1, LIMITE_OCTETS=150*1024*1024;

  function fnv(s){ var h=2166136261>>>0; for(var i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619)>>>0; } return h.toString(36)+'-'+s.length; }
  /* sérialisation stable (clés triées) : même état => même somme, quel que soit l'ordre des clés */
  function stable(v){ if(v===null||typeof v!=='object') return JSON.stringify(v); if(Array.isArray(v)) return '['+v.map(stable).join(',')+']';
    return '{'+Object.keys(v).sort().map(function(k){ return JSON.stringify(k)+':'+stable(v[k]); }).join(',')+'}'; }
  function sommeEtat(e){ return fnv(stable(e)); }

  function octetsVersB64(u8){ if(typeof Buffer!=='undefined') return Buffer.from(u8).toString('base64'); var s='',p=0x8000; for(var i=0;i<u8.length;i+=p) s+=String.fromCharCode.apply(null,u8.subarray(i,i+p)); return btoa(s); }
  function b64VersOctets(b){ if(typeof Buffer!=='undefined') return new Uint8Array(Buffer.from(b,'base64')); var s=atob(b),u=new Uint8Array(s.length); for(var i=0;i<s.length;i++) u[i]=s.charCodeAt(i); return u; }
  async function sha256(u8){ var c=(typeof crypto!=='undefined'&&crypto.subtle)?crypto:(typeof require==='function'?require('crypto').webcrypto:null);
    var d=new Uint8Array(await c.subtle.digest('SHA-256',u8)), h=''; for(var i=0;i<d.length;i++) h+=('0'+d[i].toString(16)).slice(-2); return h; }

  /* une « pièce jointe » = renvoi {id, name, size} sans contenu intégré [hypothèse : forme constatée dans gedPickFile et storeFile] */
  function estRenvoi(o){ return !!o&&typeof o==='object'&&!Array.isArray(o)&&typeof o.id==='string'&&typeof o.name==='string'&&typeof o.size==='number'&&!('data' in o); }
  function parcourir(o,fn,chemin){ if(!o||typeof o!=='object') return; chemin=chemin||''; if(estRenvoi(o)) fn(o,chemin);
    Object.keys(o).forEach(function(k){ parcourir(o[k],fn,chemin+'/'+k); }); }
  function collecterRenvois(etat){ var vus={}, L=[]; parcourir(etat,function(o,ch){ if(!vus[o.id]){ vus[o.id]=1; L.push({id:o.id,name:o.name,type:o.type||'',size:o.size,chemin:ch}); } }); return L; }
  function compterCles(etat){ return etat&&typeof etat==='object'?Object.keys(etat).length:0; }

  /* construit l'archive. lecteur(id) -> {ok, blob()} (même contrat que PILOTAGE_BLOBS.fetch) */
  async function construire(etat,lecteur,opt){
    opt=opt||{}; var limite=opt.limiteOctets||LIMITE_OCTETS, prog=opt.progression||function(){};
    var renvois=collecterRenvois(etat), pieces=[], manquantes=[], total=0;
    for(var i=0;i<renvois.length;i++){ var r=renvois[i]; prog(i,renvois.length,r.name);
      if(total+r.size>limite){ manquantes.push({id:r.id,name:r.name,size:r.size,raison:'limite'}); continue; }
      try{ var rep=await lecteur(r.id); if(!rep||!rep.ok) throw new Error('introuvable'); var b=await rep.blob(), u8=new Uint8Array(await b.arrayBuffer());
        pieces.push({id:r.id,name:r.name,type:r.type||b.type||'',size:u8.length,sha256:await sha256(u8),b64:octetsVersB64(u8)}); total+=u8.length; }
      catch(e){ manquantes.push({id:r.id,name:r.name,size:r.size,raison:'illisible'}); } }
    prog(renvois.length,renvois.length,'');
    return {format:FORMAT,version:VERSION,date:opt.date||new Date().toISOString(),etat:etat,pieces:pieces,manquantes:manquantes,
      compteurs:{cles:compterCles(etat),renvois:renvois.length,pieces:pieces.length,manquantes:manquantes.length,octets:total},
      sommes:{etat:sommeEtat(etat)}};
  }

  /* vérifie une archive relue : compteurs, somme de l'état, somme de chaque pièce */
  async function verifier(a){
    var err=[]; if(!a||a.format!==FORMAT) return {ok:false,erreurs:['Ce fichier n’est pas une sauvegarde complète Pilotage.']};
    if(a.version!==VERSION) err.push('Version de format inconnue : '+a.version);
    if(!a.etat||typeof a.etat!=='object') err.push('État absent.');
    else{ if(sommeEtat(a.etat)!==(a.sommes||{}).etat) err.push('Somme de l’état différente : fichier modifié ou tronqué.');
      if(compterCles(a.etat)!==a.compteurs.cles) err.push('Nombre de clés différent ('+compterCles(a.etat)+' au lieu de '+a.compteurs.cles+').'); }
    if((a.pieces||[]).length!==a.compteurs.pieces) err.push('Nombre de pièces différent.');
    for(var i=0;i<(a.pieces||[]).length;i++){ var p=a.pieces[i]; try{ var u8=b64VersOctets(p.b64);
      if(u8.length!==p.size||await sha256(u8)!==p.sha256) err.push('Pièce altérée : '+p.name); }catch(e){ err.push('Pièce illisible : '+p.name); } }
    return {ok:!err.length,erreurs:err};
  }

  /* réécrit les identifiants de renvois d'après une table {ancien:nouveau} ; ne modifie pas l'entrée */
  function reecrire(etat,table){ function rec(o){ if(!o||typeof o!=='object') return o; if(Array.isArray(o)) return o.map(rec);
      var c={}; Object.keys(o).forEach(function(k){ c[k]=rec(o[k]); }); if(estRenvoi(o)&&table[o.id]) c.id=table[o.id]; return c; } return rec(etat); }

  /* restaure : dépose chaque pièce (deposer(blob,{name,type}) -> {id}) puis rend l'état avec les nouveaux identifiants.
     Les pièces absentes de l'archive sont signalées, jamais inventées. */
  async function restaurer(a,deposer,opt){
    opt=opt||{}; var v=await verifier(a); if(!v.ok) return {ok:false,erreurs:v.erreurs};
    var table={}, deposees=0, echecs=[];
    for(var i=0;i<a.pieces.length;i++){ var p=a.pieces[i]; try{ var u8=b64VersOctets(p.b64), b=new Blob([u8],{type:p.type});
        var r=await deposer(b,{name:p.name,type:p.type,id:p.id}); table[p.id]=(r&&r.id)||p.id; deposees++; }
      catch(e){ echecs.push({id:p.id,name:p.name}); } }
    return {ok:!echecs.length,etat:reecrire(a.etat,table),table:table,deposees:deposees,echecs:echecs,manquantes:a.manquantes||[],erreurs:[]};
  }

  function message(a){ var c=a.compteurs, t=c.pieces+' pièce'+(c.pieces>1?'s':'')+' jointe'+(c.pieces>1?'s':'')+' incluse'+(c.pieces>1?'s':'')+' ('+(c.octets>=1048576?(c.octets/1048576).toFixed(1).replace('.',',')+' Mo':Math.max(1,Math.round(c.octets/1024))+' Ko')+')';
    return c.manquantes? 'Sauvegarde INCOMPLÈTE : '+t+' ; '+c.manquantes+' non incluse'+(c.manquantes>1?'s':'')+' ('+a.manquantes.slice(0,3).map(function(m){ return m.name; }).join(', ')+(c.manquantes>3?'…':'')+').'
      : 'Sauvegarde complète : '+c.cles+' clés, '+t+'.'; }

  return {FORMAT:FORMAT,VERSION:VERSION,LIMITE_OCTETS:LIMITE_OCTETS,collecterRenvois:collecterRenvois,construire:construire,verifier:verifier,restaurer:restaurer,reecrire:reecrire,sommeEtat:sommeEtat,message:message};
});
