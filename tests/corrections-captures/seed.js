/* Projet de démonstration 100 % fictif pour les captures de la page d'accueil (aucune donnée réelle, aucun visage).
   Fournit : planCanvas(), photoUrl(n), seed(page) à exécuter dans l'application locale (état local, aucun serveur). */
const NOMS=['Hall d’accueil','Open space','Salle de réunion','Bureau 01','Bureau 02','Bureau 03','Sanitaires','Local technique'];
/* rectangles des pièces en coordonnées normalisées du plan (x0,y0,x1,y1) */
const RECT={ 'Hall d’accueil':[.05,.08,.28,.42], 'Open space':[.28,.08,.72,.42], 'Salle de réunion':[.72,.08,.95,.42], 'Bureau 01':[.05,.58,.27,.92], 'Bureau 02':[.27,.58,.49,.92], 'Bureau 03':[.49,.58,.67,.92], 'Sanitaires':[.67,.58,.80,.92], 'Local technique':[.80,.58,.95,.92] };

/* plan d'étage dessiné par script (page de navigateur) : retourne une image PNG en data URL */
function planCanvasSrc(){
  return `(function(){ var W=3000,H=2000,c=document.createElement('canvas'); c.width=W; c.height=H; var g=c.getContext('2d');
  g.fillStyle='#fff'; g.fillRect(0,0,W,H); var R=${JSON.stringify(RECT)};
  var X=function(v){return v*W}, Y=function(v){return v*H};
  g.strokeStyle='#1d2630'; g.lineJoin='miter';
  g.lineWidth=26; g.strokeRect(X(.05),Y(.08),X(.90),Y(.84));
  g.lineWidth=14; Object.keys(R).forEach(function(k){ var r=R[k]; g.strokeRect(X(r[0]),Y(r[1]),X(r[2]-r[0]),Y(r[3]-r[1])); });
  /* portes : ouvertures blanches + arc */
  function porte(x,y,l,vert,s){ g.save(); g.strokeStyle='#fff'; g.lineWidth=20; g.beginPath(); if(vert){ g.moveTo(x,y); g.lineTo(x,y+l); } else { g.moveTo(x,y); g.lineTo(x+l,y); } g.stroke(); g.restore(); g.lineWidth=4; g.beginPath(); if(vert){ g.moveTo(x,y); g.lineTo(x+s*l,y); g.arc(x,y,l,0,s>0?Math.PI/2:-Math.PI/2,s<0); } else { g.moveTo(x,y); g.lineTo(x,y+s*l); g.arc(x,y,l,Math.PI/2*0,s>0?Math.PI/2:-Math.PI/2,s<0); } g.stroke(); }
  [[.15,.42],[.45,.42],[.82,.42],[.14,.58],[.37,.58],[.57,.58],[.72,.58],[.87,.58]].forEach(function(p,i){ var x=X(p[0]),y=Y(p[1]); g.save(); g.strokeStyle='#fff'; g.lineWidth=22; g.beginPath(); g.moveTo(x-55,y); g.lineTo(x+55,y); g.stroke(); g.restore(); g.lineWidth=4; g.strokeStyle='#1d2630'; g.beginPath(); g.moveTo(x-55,y); g.lineTo(x-55,y+(i<3?-110:110)); g.stroke(); g.beginPath(); g.arc(x-55,y,110,i<3?-Math.PI/2:0,i<3?0:Math.PI/2); g.stroke(); });
  /* entrée */
  g.save(); g.strokeStyle='#fff'; g.lineWidth=30; g.beginPath(); g.moveTo(X(.12),Y(.08)); g.lineTo(X(.21),Y(.08)); g.stroke(); g.restore();
  /* fenêtres (double trait) */
  g.lineWidth=5; for(var i=0;i<7;i++){ var x=X(.31+i*.058); g.strokeRect(x,Y(.08)-7,150,14); }
  for(var i=0;i<6;i++){ var x=X(.08+i*.125); g.strokeRect(x,Y(.92)-7,170,14); }
  /* mobilier simple */
  g.lineWidth=5; g.strokeStyle='#5b6b7a'; for(var r=0;r<3;r++) for(var q=0;q<5;q++){ g.strokeRect(X(.32+q*.075),Y(.14+r*.085),150,70); }
  g.strokeRect(X(.75),Y(.15),X(.17),Y(.1)); for(var q=0;q<6;q++){ g.strokeRect(X(.755+q*.026),Y(.13),40,28); g.strokeRect(X(.755+q*.026),Y(.25)+4,40,28); }
  g.strokeRect(X(.08),Y(.14),X(.1),Y(.05));
  [[.16,.7],[.38,.7],[.58,.7]].forEach(function(p){ g.strokeRect(X(p[0]),Y(p[1]),170,80); g.strokeRect(X(p[0])+30,Y(p[1])+110,70,60); });
  [.70,.74,.78].forEach(function(u){ g.beginPath(); g.arc(X(u-.005),Y(.82),34,0,7); g.stroke(); });
  g.strokeRect(X(.84),Y(.64),X(.07),Y(.1));
  /* cotes et titre */
  g.lineWidth=4; g.strokeStyle='#1d2630'; g.fillStyle='#1d2630'; g.font='46px sans-serif';
  g.beginPath(); g.moveTo(X(.05),Y(.045)); g.lineTo(X(.95),Y(.045)); g.stroke(); g.fillText('54,00 m',X(.46),Y(.035));
  g.beginPath(); g.moveTo(X(.03),Y(.08)); g.lineTo(X(.03),Y(.92)); g.stroke(); g.save(); g.translate(X(.025),Y(.5)); g.rotate(-Math.PI/2); g.fillText('33,60 m',0,0); g.restore();
  g.font='bold 52px sans-serif'; g.fillText('RDC – Bâtiment A',X(.05),Y(.975)); g.font='40px sans-serif'; g.fillText('Plan de démonstration – échelle 1/100',X(.40),Y(.975));
  g.strokeStyle='#1d2630'; g.lineWidth=6; g.beginPath(); g.arc(X(.93),Y(.975)-12,34,0,7); g.stroke(); g.beginPath(); g.moveTo(X(.93),Y(.975)+14); g.lineTo(X(.93),Y(.975)-38); g.stroke();
  return c.toDataURL('image/png'); })()`;
}

/* dessins de chantier générés par script (coffrage, armatures, mur) : retourne des data URL JPEG */
function photoSrc(){
  return `(function(){ function mk(fn){ var c=document.createElement('canvas'); c.width=960; c.height=640; var g=c.getContext('2d'); fn(g,960,640); return c.toDataURL('image/jpeg',.82); }
  var out=[];
  /* 1 : voile en béton armé, coffrage et banches */
  out.push(mk(function(g,W,H){ var sk=g.createLinearGradient(0,0,0,H*.6); sk.addColorStop(0,'#cfe3f2'); sk.addColorStop(1,'#eef5fa'); g.fillStyle=sk; g.fillRect(0,0,W,H); g.fillStyle='#8c8f8a'; g.fillRect(0,H*.78,W,H*.22); g.fillStyle='#a7a9a3'; g.fillRect(0,H*.74,W,H*.04);
    for(var i=0;i<4;i++){ var x=60+i*220; g.fillStyle='#d99a1e'; g.fillRect(x,120,200,380); g.strokeStyle='#8a5d08'; g.lineWidth=4; g.strokeRect(x,120,200,380); for(var k=1;k<5;k++){ g.beginPath(); g.moveTo(x,120+k*76); g.lineTo(x+200,120+k*76); g.stroke(); } g.fillStyle='#555'; for(var k=0;k<3;k++) for(var m=0;m<4;m++){ g.beginPath(); g.arc(x+40+k*60,160+m*100,6,0,7); g.fill(); } }
    g.strokeStyle='#3a4249'; g.lineWidth=8; for(var i=0;i<4;i++){ g.beginPath(); g.moveTo(80+i*220,500); g.lineTo(40+i*220,600); g.stroke(); g.beginPath(); g.moveTo(240+i*220,500); g.lineTo(280+i*220,600); g.stroke(); }
    g.fillStyle='#e9c46a'; g.fillRect(820,40,100,40); g.fillStyle='#222'; g.font='bold 22px sans-serif'; g.fillText('Zone A',832,68); }));
  /* 2 : cage d'armatures */
  out.push(mk(function(g,W,H){ g.fillStyle='#b9b4a6'; g.fillRect(0,0,W,H); g.fillStyle='#8f8a7c'; g.fillRect(0,H*.7,W,H*.3);
    g.strokeStyle='#6a3b1c'; g.lineWidth=7; for(var i=0;i<14;i++){ g.beginPath(); g.moveTo(90+i*55,110); g.lineTo(90+i*55,520); g.stroke(); }
    g.lineWidth=5; for(var k=0;k<9;k++){ g.beginPath(); g.moveTo(70,130+k*48); g.lineTo(850,130+k*48); g.stroke(); }
    g.fillStyle='#e4c05a'; for(var i=0;i<14;i++) for(var k=0;k<9;k+=2){ g.fillRect(86+i*55,126+k*48,10,10); }
    g.fillStyle='#3a3f45'; g.fillRect(40,520,880,16); g.fillStyle='#e9c46a'; g.fillRect(40,40,190,44); g.fillStyle='#222'; g.font='bold 22px sans-serif'; g.fillText('HA 12 – e = 15',52,70); }));
  /* 3 : mur fini et échafaudage */
  out.push(mk(function(g,W,H){ var sk=g.createLinearGradient(0,0,0,H); sk.addColorStop(0,'#d7e8f4'); sk.addColorStop(1,'#f3f7fa'); g.fillStyle=sk; g.fillRect(0,0,W,H);
    g.fillStyle='#bdb8ad'; g.fillRect(120,90,720,450); g.strokeStyle='#a39e92'; g.lineWidth=2; for(var k=1;k<8;k++){ g.beginPath(); g.moveTo(120,90+k*56); g.lineTo(840,90+k*56); g.stroke(); }
    g.fillStyle='#e8e5dd'; g.fillRect(420,230,150,170); g.strokeStyle='#6c7780'; g.lineWidth=6; g.strokeRect(420,230,150,170); g.beginPath(); g.moveTo(495,230); g.lineTo(495,400); g.stroke();
    g.strokeStyle='#2f353b'; g.lineWidth=7; for(var i=0;i<5;i++){ g.beginPath(); g.moveTo(80+i*190,70); g.lineTo(80+i*190,570); g.stroke(); } for(var k=0;k<4;k++){ g.beginPath(); g.moveTo(80,130+k*130); g.lineTo(840,130+k*130); g.stroke(); g.fillStyle='#8b6b3d'; g.fillRect(80,126+k*130,760,10); }
    g.fillStyle='#7d7f78'; g.fillRect(0,570,W,70); }));
  return out; })()`;
}

/* installe le projet fictif dans l'application déjà chargée (état local) */
async function seed(p){
  const plan=await p.evaluate(planCanvasSrc()); const photos=await p.evaluate(photoSrc());
  await p.evaluate(({plan,photos,RECT,NOMS})=>{
    window.PILOTAGE_PROJET=Object.assign(window.PILOTAGE_PROJET||{},{id:'DEMO',nom:'Immeuble Horizon (démo)'});
    state.projet=Object.assign(state.projet||{},{nom:'Immeuble Horizon (démo)',phase:'exe',etape:'ces',schema:'seq'});
    state.responsable='Chef de projet (démo)';
    state.batiments=[{id:'B1',nom:'Bâtiment A'},{id:'B2',nom:'Bâtiment B'}];
    state.niveaux=['Sous-sol','R+0','R+1','R+2','B · R+0','B · R+1'];
    state.nivBat={'Sous-sol':'B1','R+0':'B1','R+1':'B1','R+2':'B1','B · R+0':'B2','B · R+1':'B2'};
    state.nbBlocs=[{id:'blk-1',bat:'B1'},{id:'blk-2',bat:'B2'}];
    state.dateEtat='2026-12-07';
    /* plan du RDC */
    const P={id:'PL-DEMO1',w:3000,h:2000,src:plan,texts:[],date:'01/12/2026',version:1,nom:'RDC – Bâtiment A',typeDoc:'Plan d’étage',ce:'Architecture',batiment:'B1',niveau:'R+0',zoneId:null,lot:'Architecture',echelle:{mpp:0.018}};
    state.plans=[P];
    const ZID={}; state.zonesChantier=NOMS.map((n,i)=>{ const r=RECT[n]; ZID[n]='ZD'+(i+1); return {id:'ZD'+(i+1),nom:n,niveau:'R+0',poly:{planId:P.id,pts:[[r[0]+.006,r[1]+.008],[r[2]-.006,r[1]+.008],[r[2]-.006,r[3]-.008],[r[0]+.006,r[3]-.008]]}}; });
    const ctr=n=>{ const r=RECT[n]; return [(r[0]+r[2])/2,(r[1]+r[3])/2]; };
    let k=0; const T=[];
    const add=(zone,quoi,lot,etat,pct,q,f,dx,dy,ex)=>{ k++; const c=ctr(zone); const t=taskBase('T-'+String(k).padStart(3,'0'),quoi,'R+0',Object.assign({etat,pct,lotNom:lot,zone:zone,zoneChantierId:ZID[zone],zoneChantierIds:[ZID[zone]],quand:q,dateFin:f,dureeEstimee:Math.max(1,Math.round((new Date(f)-new Date(q))/864e5)),pos:{planId:P.id,x:c[0]+(dx||0),y:c[1]+(dy||0)}},ex||{})); T.push(t); return t; };
    add('Hall d’accueil','Cloisons placo – hall','Cloisons / Doublages','fait',100,'2026-10-05','2026-10-16',-.06,-.1);
    add('Hall d’accueil','Faux plafond – hall','Faux plafonds','fait',100,'2026-10-19','2026-10-28',.05,-.08);
    add('Hall d’accueil','Carrelage grand format – hall','Revêtements de sol','fait',100,'2026-11-02','2026-11-13',-.03,.1);
    add('Hall d’accueil','Peinture – hall','Peinture','fait',100,'2026-11-16','2026-11-24',.06,.08);
    add('Open space','Cloisons vitrées – open space','Menuiseries intérieures','encours',60,'2026-11-23','2026-12-11',-.12,-.1);
    add('Open space','Réseaux électriques – open space','Électricité','encours',70,'2026-11-16','2026-12-09',.08,-.1);
    add('Open space','Faux plafond – open space','Faux plafonds','encours',40,'2026-12-07','2026-12-18',-.02,.04);
    add('Open space','Sol souple – open space','Revêtements de sol','afaire',0,'2026-12-21','2027-01-08',.12,.1);
    add('Salle de réunion','Cloisons acoustiques – réunion','Cloisons / Doublages','encours',30,'2026-12-01','2026-12-16',-.04,-.08);
    add('Salle de réunion','Éclairage et prises – réunion','Électricité','afaire',0,'2026-12-14','2026-12-23',.04,.08);
    add('Bureau 01','Cloisons placo – bureau 01','Cloisons / Doublages','fait',100,'2026-11-09','2026-11-18',-.04,-.08);
    add('Bureau 01','Électricité – bureau 01','Électricité','encours',80,'2026-11-19','2026-12-04',.04,.06);
    add('Bureau 02','Cloisons placo – bureau 02','Cloisons / Doublages','encours',55,'2026-11-23','2026-12-10',-.04,-.08);
    add('Bureau 02','Électricité – bureau 02','Électricité','afaire',0,'2026-12-14','2026-12-23',.04,.06);
    add('Bureau 03','Cloisons placo – bureau 03','Cloisons / Doublages','encours',15,'2026-12-03','2026-12-17',0,-.06);
    add('Sanitaires','Plomberie – sanitaires','Plomberie / CVC','afaire',0,'2026-12-15','2027-01-08',-.02,-.08);
    add('Sanitaires','Faïence – sanitaires','Revêtements de sol','afaire',0,'2027-01-11','2027-01-22',.02,.08);
    add('Local technique','Voile béton armé – local technique','Gros œuvre','fait',100,'2026-09-14','2026-10-09',-.04,-.08,{notes:'Voile de 20 cm, béton C25/30, armatures HA 12 espacées de 15 cm.'});
    add('Local technique','Centrale de traitement d’air','Plomberie / CVC','encours',85,'2026-11-09','2026-12-11',.03,.06);
    /* ouvrages d'autres niveaux pour un planning lisible */
    const A=(niv,quoi,lot,etat,pct,q,f,dep)=>{ k++; const t=taskBase('T-'+String(k).padStart(3,'0'),quoi,niv,{etat,pct,lotNom:lot,quand:q,dateFin:f,dureeEstimee:Math.max(1,Math.round((new Date(f)-new Date(q))/864e5)),dependances:dep||[]}); T.push(t); return t; };
    const s1=A('Sous-sol','Terrassement et fouilles','Gros œuvre','fait',100,'2026-06-01','2026-06-26'), s2=A('Sous-sol','Radier et voiles du sous-sol','Gros œuvre','fait',100,'2026-06-29','2026-08-14',[s1.id]), s3=A('Sous-sol','Étanchéité des voiles enterrés','Gros œuvre','fait',100,'2026-08-17','2026-09-04',[s2.id]);
    const r1=A('R+0','Dalle haute du sous-sol','Gros œuvre','fait',100,'2026-09-07','2026-09-25',[s3.id]);
    const r2=A('R+1','Poteaux et dalle R+1','Gros œuvre','fait',100,'2026-09-28','2026-10-23',[r1.id]);
    const r3=A('R+2','Poteaux et dalle R+2','Gros œuvre','fait',100,'2026-10-26','2026-11-20',[r2.id]);
    const r4=A('R+1','Cloisons et doublages R+1','Cloisons / Doublages','encours',45,'2026-11-23','2027-01-15',[r2.id]);
    const r5=A('R+1','Électricité courants forts R+1','Électricité','encours',25,'2026-12-01','2027-01-22',[r2.id]);
    const r6=A('R+2','Cloisons et doublages R+2','Cloisons / Doublages','afaire',0,'2027-01-18','2027-02-26',[r4.id]);
    const r7=A('R+2','Plomberie et chauffage R+2','Plomberie / CVC','afaire',0,'2027-01-25','2027-03-05',[r3.id]);
    A('R+1','Peinture et finitions R+1','Peinture','afaire',0,'2027-01-25','2027-02-26',[r4.id,r5.id]);
    A('R+2','Peinture et finitions R+2','Peinture','afaire',0,'2027-03-01','2027-04-02',[r6.id,r7.id]);
    A('B · R+0','Fondations du bâtiment B','Gros œuvre','fait',100,'2026-09-14','2026-10-30');
    A('B · R+0','Structure du bâtiment B','Gros œuvre','encours',65,'2026-11-02','2027-01-08');
    A('B · R+1','Plancher haut du bâtiment B','Gros œuvre','afaire',0,'2027-01-11','2027-02-12');
    A('B · R+1','Menuiseries extérieures du bâtiment B','Menuiseries intérieures','afaire',0,'2027-02-15','2027-03-19');
    state.tasks=T; state.nextNum=k+1;
    /* fiche d'ouvrage : photos, notes, historique */
    const F=T.find(t=>t.quoi==='Voile béton armé – local technique'); F.photos=photos; F.responsableNom='Chef de chantier (démo)'; F.entreprise='Structure Bâtiment (démo)';
    F.historique=[{date:'14/09/2026',champ:'Création',ancienne:'—',nouvelle:F.quoi},{date:'28/09/2026',champ:'État',ancienne:'À faire',nouvelle:'En cours'},{date:'09/10/2026',champ:'État',ancienne:'En cours',nouvelle:'Fait'}];
    /* devis fictif lié */
    finAll().length=0; finAll().push({id:'FD1',type:'devis',numero:1,titre:'Gros œuvre – structure du bâtiment A',societe:'Structure Bâtiment (démo)',lot:'Gros œuvre',date:'2026-08-20',montant:46800,cond:{tva:null,retenue:null,avance:null},lignes:[
      {id:'L1',libelle:'Voiles béton armé 20 cm, local technique',qte:36,unite:'m²',pu:285,montant:10260,liens:[{tid:F.id,poids:1}]},
      {id:'L2',libelle:'Dalle béton armé R+1 et R+2',qte:420,unite:'m²',pu:72,montant:30240,liens:[{tid:'T-024',poids:1}]},
      {id:'L3',libelle:'Poteaux béton armé',qte:18,unite:'u',pu:330,montant:5940,liens:[]}]});
    try{ window.lotsApi.ensure(); }catch(e){}
    try{ renderAll(); }catch(e){}
    /* ouvrages créés automatiquement pour chaque pièce (sol, plafond…) : même avancement que leur pièce, jamais en retard */
    const FINI={'ZD1':1,'ZD8':1}; (state.tasks||[]).filter(t=>t.po).forEach(t=>{ const ok=!!FINI[t.po.z]; t.etat=ok?'fait':'afaire'; t.pct=ok?100:0; t.lotNom=t.po.k==='sol'?'Revêtements de sol':(t.po.k==='plafond'?'Faux plafonds':'Peinture'); t.dureeEstimee=5; t.quand=ok?'2026-11-25':'2027-01-18'; t.dateFin=ok?'2026-12-01':'2027-01-29'; });
    /* pastilles réparties dans leur pièce (coins), sans se chevaucher */
    const GR=[[.22,.22],[.78,.22],[.22,.8],[.78,.8],[.5,.2],[.5,.82],[.36,.5],[.64,.5]];
    NOMS.forEach(n=>{ const r=RECT[n]; (state.tasks||[]).filter(t=>t.zoneChantierId===ZID[n]&&t.niveau==='R+0').sort((a,b)=>String(a.id).localeCompare(String(b.id))).forEach((t,i)=>{ const g=GR[i%GR.length]; t.pos={planId:P.id,x:r[0]+(r[2]-r[0])*g[0],y:r[1]+(r[3]-r[1])*g[1]}; }); });
    (state.tasks||[]).filter(t=>!t.lotNom).forEach(t=>{ t.lotNom='Gros œuvre'; });
    persist(); try{ renderAll(); }catch(e){}
  },{plan,photos,RECT,NOMS});
}
module.exports={seed,RECT,NOMS};
