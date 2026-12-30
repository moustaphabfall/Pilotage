/* S18 · Téléchargement unique et fiable (R3). Une seule voie pour tout fichier généré.
   Constaté : l'ancien saveFile() libérait l'URL du fichier tout de suite après le clic (a.click(); URL.revokeObjectURL), ce qui fait échouer
   le téléchargement sur iPhone/iPad [déduit, non vérifié sur appareil]. Ici : lien attaché au document, URL gardée 2 min, repli de partage
   (iOS), repli d'ouverture, et résultat explicite {ok, voie, nom, taille, message}. Aucun réseau. */
(function(root,f){ var m=f(); if(typeof module==='object'&&module.exports) module.exports=m; else root.Telechargement=m; })(this,function(){
  'use strict';
  var GARDE_URL_MS=120000;

  function nomSur(nom){ return String(nom||'fichier').replace(/[\\\/:*?"<>|\u0000-\u001f]+/g,'_').replace(/^\.+/,'').slice(0,120)||'fichier'; }
  function estAppleTactile(env){ var ua=(env.navigator&&env.navigator.userAgent)||'', tp=(env.navigator&&env.navigator.maxTouchPoints)||0;
    return /iPhone|iPad|iPod/.test(ua)||(/Macintosh/.test(ua)&&tp>1); }

  /* env injectable pour les tests ; par défaut le navigateur */
  async function enregistrer(nom,blob,opt){
    opt=opt||{}; var env=opt.env||(typeof window!=='undefined'?window:{}), doc=env.document, nav=env.navigator||{};
    var n=nomSur(nom), res={ok:false,voie:'',nom:n,taille:blob&&blob.size||0,message:''};
    if(!blob||!blob.size){ res.message='Fichier vide : rien à télécharger.'; return res; }
    /* 1) capacité « downloads » de l'hôte, si présente */
    if(env.downloadsCap){ try{ await env.downloadsCap.save({filename:n,data:blob}); res.ok=true; res.voie='hote'; res.message=n+' enregistré ('+kb(res.taille)+').'; return res; }
      catch(e){ if(e&&e.code==='declined'){ res.voie='hote'; res.message='Téléchargement annulé.'; res.annule=true; return res; } } }
    /* 2) iPhone / iPad : la feuille de partage donne un fichier réellement enregistrable */
    if(estAppleTactile(env)&&!opt.sansPartage&&typeof nav.canShare==='function'&&typeof nav.share==='function'&&typeof env.File==='function'){
      try{ var fic=new env.File([blob],n,{type:blob.type||'application/octet-stream'});
        if(nav.canShare({files:[fic]})){ await nav.share({files:[fic],title:n}); res.ok=true; res.voie='partage'; res.message=n+' : choisissez « Enregistrer dans Fichiers » dans la feuille de partage.'; return res; } }
      catch(e){ if(e&&e.name==='AbortError'){ res.voie='partage'; res.message='Partage annulé.'; res.annule=true; return res; } /* autre erreur : on tente le lien */ } }
    /* 3) lien de téléchargement attaché au document, URL conservée assez longtemps */
    try{ var url=env.URL.createObjectURL(blob), a=doc.createElement('a'); a.href=url; a.download=n; a.rel='noopener'; a.style.display='none';
      doc.body.appendChild(a); a.click();
      setTimeout(function(){ try{ a.remove(); env.URL.revokeObjectURL(url); }catch(_){} },opt.garde||GARDE_URL_MS);
      res.ok=true; res.voie='lien'; res.message=n+' : téléchargement lancé ('+kb(res.taille)+'). '+(estAppleTactile(env)?'Il se trouve dans Fichiers › Téléchargements.':'Voir le dossier Téléchargements.'); return res; }
    catch(e){ res.message='Le téléchargement n’a pas pu être lancé sur cet appareil.'; return res; }
  }
  function kb(o){ return o>=1048576?(o/1048576).toFixed(1).replace('.',',')+' Mo':Math.max(1,Math.round(o/1024))+' Ko'; }
  return {enregistrer:enregistrer, nomSur:nomSur, estAppleTactile:estAppleTactile, GARDE_URL_MS:GARDE_URL_MS};
});
