/* S46 · Nouvelle pastille et bandeau (19 états) + S47 · fenêtres conflit, journal, pause, restauration.
   Sous interrupteur : localStorage « pg_sync_nouveau » = « 1 ». Sinon l'ancienne pastille #syncStatus reste seule (retour arrière).
   Pilote : lib/sync-etats.js (moteur pur). Aucun réseau, aucune écriture Supabase. JavaScript simple, tout en local.
   Règles d'interface : cibles >= 44 px, aucun décalage de mise en page (éléments fixes, hors flux), « Fermer » sur chaque fenêtre,
   contenu replié par défaut avec « Tout déplier / Tout replier », pas d'icône d'œil, arabe = « Bientôt disponible ». */
(function(){
 'use strict';
 var W=window, D=document, SE=W.SyncEtats; if(!SE) return;
 var CLE='pg_sync_nouveau', NIV={ok:'#3f7d4e',pending:'#b7791f',ko:'#b23b2e',off:'#6b6b6b'};
 var etat=SE.initial(), jMax=50, pont=true, cables={}, delaiAtt=60000, attLong=false, attT=null, fourn={reessayer:function(){},copies:function(){ return []; },choisirConflit:function(){},reprendre:function(){},restaurer:function(){}};
 var E=function(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
 function actif(){ try{ return W.localStorage.getItem(CLE)==='1'; }catch(_){ return false; } }
 function arabe(){ try{ return !!(W.dimLang&&W.dimLang()==='ar'); }catch(_){ return false; } }

 function css(){ if(D.getElementById('pgSyncCss')) return; var s=D.createElement('style'); s.id='pgSyncCss'; s.textContent=
  '#pgSync{position:fixed;left:76px;bottom:calc(30px + env(safe-area-inset-bottom,0px));z-index:61;min-height:44px;min-width:44px;max-width:calc(100vw - 100px);display:none;align-items:center;gap:8px;padding:0 14px;border:0;border-radius:99px;background:rgba(255,255,255,.92);font:600 12px/1.2 inherit;color:#222;cursor:pointer;box-shadow:0 1px 6px rgba(0,0,0,.12);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'+
  'body.pgSyncNouveau #pgSync{display:inline-flex}body.pgSyncNouveau #syncStatus{display:none!important}'+
  '#pgSync i{flex:none;width:10px;height:10px;border-radius:50%;background:currentColor}#pgSync span{overflow:hidden;text-overflow:ellipsis}'+
  '#pgSyncBand{position:fixed;left:8px;right:8px;bottom:calc(84px + env(safe-area-inset-bottom,0px));z-index:60;display:none;align-items:center;gap:10px;padding:4px 8px 4px 14px;background:#fff;border-left:4px solid currentColor;border-radius:12px;font-size:13px;color:#222;box-shadow:0 -2px 10px rgba(0,0,0,.12)}'+
  '#pgSyncBand.on{display:flex}#pgSyncBand b{flex:1;font-weight:600}#pgSyncBand button,.pgSyncFen button{min-height:44px;min-width:44px;padding:0 14px;border:1px solid rgba(255,196,0,.6);border-radius:12px;background:#2a2a2a!important;color:#F2EFE6!important;font:600 13px/1 inherit;cursor:pointer}'+
  '.pgSyncOv{position:fixed;inset:0;z-index:9600;background:rgba(0,0,0,.6);display:flex;align-items:flex-end;justify-content:center}'+
  '.pgSyncFen{background:#151515!important;color:#F2EFE6!important;border:1px solid #FFC400;width:100%;max-width:560px;max-height:86vh;overflow:auto;border-radius:18px 18px 0 0;padding:16px 16px calc(16px + env(safe-area-inset-bottom,0px))}'+
  '@media(max-width:700px){#pgSync{bottom:calc(80px + env(safe-area-inset-bottom,0px))}#pgSyncBand{bottom:calc(132px + env(safe-area-inset-bottom,0px))}}'+
  '@media(min-width:700px){.pgSyncOv{align-items:center}.pgSyncFen{border-radius:18px}}'+
  '.pgSyncFen h3{margin:0 0 8px;font-size:17px;color:#FFC400!important}.pgSyncFen details{border-top:1px solid #3a3a3a;padding:4px 0}.pgSyncFen summary{min-height:44px;display:flex;align-items:center;cursor:pointer;font-weight:600}'+
  '.pgSyncFen .bar{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}.pgSyncFen .val{padding:8px 10px;background:#242424!important;color:#F2EFE6!important;border-radius:10px;margin:4px 0;word-break:break-word}';
  D.head.appendChild(s); }

 function elPastille(){ var b=D.getElementById('pgSync'); if(b) return b; b=D.createElement('button'); b.type='button'; b.id='pgSync'; b.setAttribute('aria-live','polite'); b.onclick=function(){ ouvrir(fenetrePour(etat.etat)); }; D.body.appendChild(b); return b; }
 function elBandeau(){ var b=D.getElementById('pgSyncBand'); if(b) return b; b=D.createElement('div'); b.id='pgSyncBand'; b.setAttribute('role','status'); D.body.appendChild(b); return b; }
 function fenetrePour(c){ return c==='conflit'?'conflit':c==='pause'?'pause':c==='restauration'?'restauration':'journal'; }

 /* bandeau : seulement pour les états qui demandent une action ou une attention (jamais pour « à jour » ni « envoi ») */
 var BANDEAU={conflit:1,pause:1,'chargement-incomplet':1,'stockage-plein':1,'session-expiree':1,'droits-refuses':1,'hors-ligne':1,'erreur-envoi':1};
 var REESSAYER={'hors-ligne':1,'erreur-envoi':1,'attente':1,'chargement-incomplet':1};
 function rendre(){
  css(); var on=actif(); D.body.classList.toggle('pgSyncNouveau',on); if(!on){ var bd=D.getElementById('pgSyncBand'); if(bd) bd.classList.remove('on'); return; }
  var p=elPastille(), c=NIV[etat.niveau]||NIV.off; p.style.color=c; p.innerHTML='<i></i><span>'+E(etat.texte)+(etat.compteurAttente>0?' · '+etat.compteurAttente:'')+'</span>'; p.dataset.etat=etat.etat; p.setAttribute('aria-label','Synchronisation : '+etat.texte);
  var b=elBandeau(); if(BANDEAU[etat.etat]||(etat.etat==='attente'&&attLong)){ b.style.color=c; b.innerHTML='<b style="color:#222">'+E(etat.texte)+(etat.detail?' — '+E(etat.detail):'')+'</b>'+(REESSAYER[etat.etat]&&cables.reessayer?'<button type="button" data-a="re">Réessayer</button>':'')+'<button type="button" data-a="det">Détails</button>'; b.classList.add('on'); b.querySelector('[data-a=det]').onclick=function(){ ouvrir(fenetrePour(etat.etat)); }; var rb=b.querySelector('[data-a=re]'); if(rb) rb.onclick=function(){ try{ fourn.reessayer(); }catch(_){} evenement({type:'reseau-retour'}); }; } else b.classList.remove('on');
  placer();
 }
 /* à droite du bouton du profil et de l'étiquette du métier quand ils sont posés en bas à gauche (grands écrans) ; 76 px sinon */
 function placer(){ var p=D.getElementById('pgSync'); if(!p) return; var x=76; try{ if(W.innerWidth>700){ var ref=D.getElementById('pgFabMet')||D.getElementById('pgFab'); if(ref&&W.getComputedStyle(ref).display!=='none'){ var r=ref.getBoundingClientRect(); if(r.width&&r.left<W.innerWidth/2) x=Math.max(x,Math.round(r.right+8)); } } }catch(_){} p.style.left=x+'px'; }
 W.addEventListener('resize',function(){ if(actif()) placer(); },{passive:true});
 function evenement(ev){ var av=etat.etat; etat=SE.reduire(etat,ev,jMax); if(etat.etat!=='attente'){ attLong=false; if(attT){ clearTimeout(attT); attT=null; } } else if(av!=='attente'){ attLong=false; if(attT) clearTimeout(attT); attT=setTimeout(function(){ attLong=true; attT=null; rendre(); },delaiAtt); } rendre(); return etat; }

 /* ===== S47 : fenêtres ===== */
 function fermer(){ var o=D.getElementById('pgSyncOv'); if(o) o.remove(); }
 function section(titre,html,ouvert){ return '<details'+(ouvert?' open':'')+'><summary>'+E(titre)+'</summary>'+html+'</details>'; }
 var AUTO='<p>La synchronisation se fait automatiquement.</p>';
 function contenu(type){
  if(type==='conflit'){ var ch=etat.charge||{}; return '<h3>Conflit de modification</h3><p>'+E(ch.champ?'Donnée : '+ch.champ:'Une même donnée a été modifiée par deux personnes.')+'</p>'+
    section('Votre valeur','<div class="val">'+E(ch.miens==null?'—':ch.miens)+'</div>')+section('Valeur de l’autre personne','<div class="val">'+E(ch.leurs==null?'—':ch.leurs)+'</div>')+
    '<p style="font-size:12px;color:#666">Les deux valeurs sont conservées dans le journal : rien n’est perdu.</p>'+(cables.choisirConflit?'<div class="bar"><button type="button" data-a="miens">Garder la mienne</button><button type="button" data-a="leurs">Prendre la leur</button></div>':AUTO); }
  if(type==='pause') return '<h3>Synchronisation en pause</h3><p>'+E(etat.detail||'La synchronisation a été mise en pause pour éviter des erreurs répétées. Vos saisies restent sur l’appareil.')+'</p>'+(cables.reprendre?'<div class="bar"><button type="button" data-a="reprise">Reprendre</button></div>':AUTO);
  if(type==='restauration'){ var L=fourn.copies()||[]; return '<h3>Restauration</h3><p>'+(cables.restaurer?'Choisir une copie de secours à restaurer. Une copie du contenu actuel est gardée avant tout remplacement.':'Copies de secours gardées sur cet appareil. La synchronisation se fait automatiquement.')+'</p>'+
    (L.length?section('Copies de secours ('+L.length+')',L.map(function(c,i){ return '<div class="val"><b>'+E(c.date||'Copie '+(i+1))+'</b> · '+E(c.resume||'')+(cables.restaurer?' <button type="button" data-a="rest" data-i="'+i+'">Restaurer</button>':'')+'</div>'; }).join('')):'<p>Aucune copie de secours disponible.</p>'); }
  var j=etat.journal.slice().reverse(); return '<h3>Journal de synchronisation</h3><p>'+E(etat.texte)+'</p><div class="bar"><button type="button" data-a="exp">Exporter le journal</button></div>'+section('Derniers événements ('+j.length+' sur '+jMax+' au plus)',j.length?j.map(function(x){ return '<div class="val">'+E(x.type)+' → '+E(x.etat)+(x.detail?' · '+E(x.detail):'')+'</div>'; }).join(''):'<p>Aucun événement.</p>');
 }
 function ouvrir(type){
  css(); fermer(); var o=D.createElement('div'); o.className='pgSyncOv'; o.id='pgSyncOv'; o.setAttribute('role','dialog'); o.setAttribute('aria-modal','true');
  var body=arabe()?'<h3>Bientôt disponible</h3>':contenu(type);
  o.innerHTML='<div class="pgSyncFen" data-type="'+type+'">'+body+'<div class="bar"><button type="button" data-a="plus">Tout déplier</button><button type="button" data-a="moins">Tout replier</button><button type="button" data-a="fermer">Fermer</button></div></div>';
  o.onclick=function(e){ if(e.target===o) fermer(); }; D.body.appendChild(o);
  var f=o.querySelector('.pgSyncFen'); f.onclick=function(e){ var a=e.target.getAttribute&&e.target.getAttribute('data-a'); if(!a) return;
   if(a==='fermer') fermer();
   else if(a==='plus'||a==='moins'){ [].forEach.call(f.querySelectorAll('details'),function(d){ d.open=(a==='plus'); }); }
   else if(a==='exp'){ var txt=exporterTexte(); try{ if(W.Telechargement) W.Telechargement.enregistrer('journal-synchronisation.txt',new Blob([txt],{type:'text/plain'}),{env:{document:D,navigator:W.navigator,URL:W.URL,File:W.File}}); }catch(_){} }
   else if(a==='miens'||a==='leurs'){ try{ fourn.choisirConflit(a,etat.charge); }catch(_){} evenement({type:'conflit-resolu',detail:a==='miens'?'valeur locale gardée':'valeur distante prise'}); fermer(); }
   else if(a==='reprise'){ try{ fourn.reprendre(); }catch(_){} evenement({type:'reprise'}); fermer(); }
   else if(a==='rest'){ var c=(fourn.copies()||[])[+e.target.getAttribute('data-i')]; evenement({type:'restauration-debut'}); try{ fourn.restaurer(c); }catch(_){} fermer(); } };
  var fm=f.querySelector('[data-a=fermer]'); if(fm) fm.focus(); return f;
 }
 /* journal en texte brut : type d'événement, état, détail technique ; jamais de valeur saisie par l'utilisateur */
 function exporterTexte(){ return 'Journal de synchronisation · '+etat.journal.length+' événement(s) sur '+jMax+' au plus\n'+etat.journal.map(function(x,i){ return (i+1)+'. '+x.type+' → '+x.etat+(x.detail?' · '+x.detail:''); }).join('\n')+'\n'; }
 function regler(o){ if(o&&o.delaiAttenteMs) delaiAtt=o.delaiAttenteMs; if(o&&o.pont!==undefined) pont=!!o.pont; if(o&&o.journalMax) jMax=o.journalMax; if(o&&o.fournisseur) Object.keys(o.fournisseur).forEach(function(k){ fourn[k]=o.fournisseur[k]; cables[k]=typeof o.fournisseur[k]==='function'; }); }
 function interrupteur(v){ try{ if(v) W.localStorage.setItem(CLE,'1'); else W.localStorage.removeItem(CLE); }catch(_){} rendre(); }
 /* pour les tests et la galerie des 19 états : place l'indicateur dans un état donné en rejouant son scénario */
 function montrer(cle){ var sc=SE.scenarioPour(cle); if(!sc) return null; etat=SE.initial(); sc.forEach(function(ev){ if(cle==='conflit'&&ev.type==='conflit') ev=Object.assign({},ev,{charge:{champ:'Durée de l’ouvrage',miens:'5 j',leurs:'8 j'}}); etat=SE.reduire(etat,ev,jMax); }); rendre(); return etat; }
 /* pont avec l'ancienne pastille : traduit (kind, texte) en événement [hypothèse : à affiner à la fusion avec S7] */
 function depuisAncien(kind,texte){ if(!pont) return etat; var t=String(texte||'');
  if(/Hors connexion|📴/.test(t)) return evenement({type:'reseau-perdu',detail:''}); if(/incomplet/.test(t)) return evenement({type:'charge-incomplet'}); if(/Stockage local plein/.test(t)) return evenement({type:'stockage-plein'});
  if(/pause/i.test(t)) return evenement({type:'pause',detail:t}); if(kind==='ok') return evenement({type:etat.etat==='init'?'charge-ok':'envoi-ok'}); if(kind==='pending') return evenement({type:'envoi-debut'}); if(kind==='ko') return evenement({type:'envoi-echec',detail:t.slice(0,80)}); return etat; }
 W.SyncIndicateur={evenement:evenement,etat:function(){ return etat; },ouvrir:ouvrir,fermer:fermer,regler:regler,interrupteur:interrupteur,actif:actif,montrer:montrer,exporterTexte:exporterTexte,depuisAncien:depuisAncien,rendre:rendre};
 /* interrupteur par l'adresse, pour les essais sans console : ?voyant=1 allume, ?voyant=0 éteint (éteint par défaut) */
 try{ var qv=/[?&]voyant=([01])/.exec(W.location.search||''); if(qv){ if(qv[1]==='1') W.localStorage.setItem(CLE,'1'); else W.localStorage.removeItem(CLE); } }catch(_){}
 if(D.readyState==='loading') D.addEventListener('DOMContentLoaded',rendre); else rendre();
})();
