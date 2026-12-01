/* Jeux de plans synthétiques avec vérité terrain pour l'analyse de plan (aucune dépendance, aucun réseau).
   Chaque plan rend une image en niveaux de gris (RGBA pour le module), les pièces vraies (face intérieure des murs, en pixels), les ouvrages vrais et les cotes.
   Utilisé par tests/plan-analyse.test.js et tests/plan-analyse-eval.js. */
function Toile(W,H){ this.W=W; this.H=H; this.g=new Uint8Array(W*H).fill(255); }
Toile.prototype.rect=function(x0,y0,x1,y1,v){ x0=Math.max(0,Math.round(x0)); y0=Math.max(0,Math.round(y0)); x1=Math.min(this.W,Math.round(x1)); y1=Math.min(this.H,Math.round(y1)); for(var y=y0;y<y1;y++) for(var x=x0;x<x1;x++) this.g[y*this.W+x]=v; };
Toile.prototype.ligne=function(ax,ay,bx,by,ep,v){ var n=Math.ceil(Math.hypot(bx-ax,by-ay)*1.5)+1, r=ep/2, i; for(i=0;i<=n;i++){ var t=i/n, x=ax+(bx-ax)*t, y=ay+(by-ay)*t; this.rect(x-r,y-r,x+r+0.001,y+r+0.001,v); } };
Toile.prototype.arc=function(cx,cy,r,a0,a1,ep,v){ var n=Math.ceil(r*Math.abs(a1-a0)*2)+2, i; for(i=0;i<=n;i++){ var a=a0+(a1-a0)*i/n, x=cx+r*Math.cos(a), y=cy+r*Math.sin(a); this.rect(x-ep/2,y-ep/2,x+ep/2+0.001,y+ep/2+0.001,v); } };
/* texte simulé : une rangée de petits blocs (lettres) */
Toile.prototype.texte=function(x,y,n,h){ var w=Math.round(h*0.6), i; for(i=0;i<n;i++){ this.rect(x+i*(w+3),y,x+i*(w+3)+w,y+h,60); this.rect(x+i*(w+3)+2,y+2,x+i*(w+3)+w-2,y+h-2,255); this.rect(x+i*(w+3)+3,y+Math.round(h/2)-1,x+i*(w+3)+w-1,y+Math.round(h/2)+1,60); } };
Toile.prototype.rgba=function(){ var o=new Uint8ClampedArray(this.W*this.H*4), i; for(i=0;i<this.g.length;i++){ o[i*4]=this.g[i]; o[i*4+1]=this.g[i]; o[i*4+2]=this.g[i]; o[i*4+3]=255; } return {data:o,width:this.W,height:this.H}; };
/* mur horizontal ou vertical d'axe donné ; trou = ouvertures [début,fin] le long du mur */
function mur(T,x0,y0,x1,y1,ep,trous){ var h=Math.abs(y1-y0)<Math.abs(x1-x0), r=ep/2;
 if(h){ var a=Math.min(x0,x1),b=Math.max(x0,x1); T.rect(a-r,y0-r,b+r,y0+r,20); (trous||[]).forEach(function(t){ T.rect(t[0],y0-r-1,t[1],y0+r+1,255); }); }
 else{ var c=Math.min(y0,y1),d=Math.max(y0,y1); T.rect(x0-r,c-r,x0+r,d+r,20); (trous||[]).forEach(function(t){ T.rect(x0-r-1,t[0],x0+r+1,t[1],255); }); } }
function porteH(T,x0,x1,y,haut,ep){ var L=x1-x0; T.ligne(x0,y,x0,y+(haut?-L:L),2,60); T.arc(x0,y,L,haut?-Math.PI/2:0,haut?0:Math.PI/2,1,90); }
function porteV(T,y0,y1,x,gauche){ var L=y1-y0; T.ligne(x,y0,x+(gauche?-L:L),y0,2,60); T.arc(x,y0,L,gauche?Math.PI:0,gauche?Math.PI*1.5:Math.PI/2,1,90); }
function cotesH(T,x0,x1,y){ T.ligne(x0,y,x1,y,1,40); T.ligne(x0,y-6,x0,y+6,1,40); T.ligne(x1,y-6,x1,y+6,1,40); T.texte(Math.round((x0+x1)/2)-18,y-16,4,9); }
function cotesV(T,y0,y1,x){ T.ligne(x,y0,x,y1,1,40); T.ligne(x-6,y0,x+6,y0,1,40); T.ligne(x-6,y1,x+6,y1,1,40); T.texte(x-26,Math.round((y0+y1)/2)-5,4,9); }
function cartouche(T,W,H,legende){
 var x0=Math.round(W*0.55), y0=Math.round(H*0.88), x1=W-24, y1=H-18; T.ligne(x0,y0,x1,y0,2,30); T.ligne(x0,y1,x1,y1,2,30); T.ligne(x0,y0,x0,y1,2,30); T.ligne(x1,y0,x1,y1,2,30); T.ligne(x0+(x1-x0)*0.5,y0,x0+(x1-x0)*0.5,y1,1,30);
 for(var k=0;k<4;k++){ T.texte(x0+10,y0+8+k*Math.round((y1-y0-14)/4),18+k*2,9); T.texte(Math.round(x0+(x1-x0)*0.5)+10,y0+8+k*Math.round((y1-y0-14)/4),14+k,9); }
 return {x0:x0,y0:y0,x1:x1,y1:y1}; }
function legendeBloc(T,x,y,lignes){ /* lignes : [{forme}] symbole à gauche, texte à droite */ var res=[]; lignes.forEach(function(l,i){ var yy=y+i*34; if(l==='porte'){ T.ligne(x,yy+22,x+22,yy+22,1,80); T.ligne(x,yy+22,x,yy,2,60); T.arc(x,yy+22,22,-Math.PI/2,0,1,90); res.push({type:'porte',l_px:22,x0:x,y0:yy,x1:x+22,y1:yy+22}); } else if(l==='fenetre'){ T.ligne(x,yy+8,x+30,yy+8,2,50); T.ligne(x,yy+14,x+30,yy+14,2,50); res.push({type:'fenetre',l_px:30,x0:x,y0:yy+7,x1:x+30,y1:yy+15}); } else if(l==='wc'){ T.rect(x,yy,x+24,yy+30,70); T.rect(x+2,yy+2,x+22,yy+28,255); res.push({type:'wc',l_px:24,x0:x,y0:yy,x1:x+24,y1:yy+30}); } T.texte(x+44,yy+8,12,10); }); return res; }

/* Plan 1 : 6 pièces rectangulaires, un couloir, portes (battants + arcs), fenêtres, cotes, cartouche et légende. 1400 x 1000 px, 2,5 cm par pixel */
function planRect(){
 var W=1400,H=1000,T=new Toile(W,H),E=14,I=6,X=[120,560,980,1260],Y=[100,430,540,820], K=2.5;
 /* murs extérieurs */
 mur(T,X[0],Y[0],X[3],Y[0],E,[[200,330],[700,830]]); mur(T,X[0],Y[3],X[3],Y[3],E,[[250,340]]); mur(T,X[0],Y[0],X[0],Y[3],E,[]); mur(T,X[3],Y[0],X[3],Y[3],E,[]);
 /* cloisons : séparation haute / couloir / basse */
 mur(T,X[0],Y[1],X[3],Y[1],I,[[300,340],[720,760],[1060,1100]]); mur(T,X[0],Y[2],X[3],Y[2],I,[[200,240],[740,780],[1080,1120]]);
 mur(T,X[1],Y[0],X[1],Y[1],I,[]); mur(T,X[2],Y[0],X[2],Y[1],I,[]); mur(T,X[1],Y[2],X[1],Y[3],I,[]); mur(T,X[2],Y[2],X[2],Y[3],I,[]);
 /* fenêtres : deux traits fins dans la brèche */
 [[200,330,Y[0]],[700,830,Y[0]],[250,340,Y[3]]].forEach(function(f){ T.ligne(f[0],f[2]-3,f[1],f[2]-3,1,50); T.ligne(f[0],f[2]+3,f[1],f[2]+3,1,50); });
 /* portes : battants et arcs */
 porteH(T,300,340,Y[1],false); porteH(T,720,760,Y[1],false); porteH(T,1060,1100,Y[1],false); porteH(T,200,240,Y[2],true); porteH(T,740,780,Y[2],true); porteH(T,1080,1120,Y[2],true);
 var noms=['Séjour','Cuisine','Chambre 1','Chambre 2','Salle d’eau','Bureau'];
 var pieces=[
  {nom:noms[0],poly:[[X[0]+E/2,Y[0]+E/2],[X[1]-I/2,Y[0]+E/2],[X[1]-I/2,Y[1]-I/2],[X[0]+E/2,Y[1]-I/2]]},
  {nom:noms[1],poly:[[X[1]+I/2,Y[0]+E/2],[X[2]-I/2,Y[0]+E/2],[X[2]-I/2,Y[1]-I/2],[X[1]+I/2,Y[1]-I/2]]},
  {nom:noms[2],poly:[[X[2]+I/2,Y[0]+E/2],[X[3]-E/2,Y[0]+E/2],[X[3]-E/2,Y[1]-I/2],[X[2]+I/2,Y[1]-I/2]]},
  {nom:noms[3],poly:[[X[0]+E/2,Y[2]+I/2],[X[1]-I/2,Y[2]+I/2],[X[1]-I/2,Y[3]-E/2],[X[0]+E/2,Y[3]-E/2]]},
  {nom:noms[4],poly:[[X[1]+I/2,Y[2]+I/2],[X[2]-I/2,Y[2]+I/2],[X[2]-I/2,Y[3]-E/2],[X[1]+I/2,Y[3]-E/2]]},
  {nom:noms[5],poly:[[X[2]+I/2,Y[2]+I/2],[X[3]-E/2,Y[2]+I/2],[X[3]-E/2,Y[3]-E/2],[X[2]+I/2,Y[3]-E/2]]},
  {nom:'Couloir',type:'couloir',poly:[[X[0]+E/2,Y[1]+I/2],[X[3]-E/2,Y[1]+I/2],[X[3]-E/2,Y[2]-I/2],[X[0]+E/2,Y[2]-I/2]]}
 ];
 var AX=[[0,0,1,1],[1,0,2,1],[2,0,3,1],[0,2,1,3],[1,2,2,3],[2,2,3,3],[0,1,3,2]]; pieces.forEach(function(p,i){ var a=AX[i]; p.axe=[[X[a[0]],Y[a[1]]],[X[a[2]],Y[a[1]]],[X[a[2]],Y[a[3]]],[X[a[0]],Y[a[3]]]]; });
 pieces.forEach(function(p,i){ if(p.type!=='couloir') T.texte(Math.round((p.poly[0][0]+p.poly[1][0])/2)-p.nom.length*5,Math.round((p.poly[0][1]+p.poly[2][1])/2)-5,p.nom.length,10); else T.texte(600,Math.round((p.poly[0][1]+p.poly[2][1])/2)-5,7,10); });
 /* sanitaire : cuvette dans la salle d'eau, évier dans la cuisine */
 T.rect(700,120,730,160,70); T.rect(702,122,728,158,255); T.rect(1020,590,1044,625,70); T.rect(1022,592,1042,623,255);
 /* quelques traits fins de mobilier */
 T.ligne(160,380,300,380,1,90); T.ligne(160,300,160,380,1,90); T.ligne(1100,160,1220,160,1,90);
 cotesH(T,X[0],X[3],Y[3]+45); cotesV(T,Y[0],Y[3],X[0]-60);
 var cart=cartouche(T,W,H); var leg=legendeBloc(T,60,Y[3]+70,['porte','fenetre','wc']);
 var cotes=[{p1:{x:X[0]/W,y:(Y[3]+45)/H},p2:{x:X[3]/W,y:(Y[3]+45)/H},longueur_cm:Math.round((X[3]-X[0])*K)},{p1:{x:(X[0]-60)/W,y:Y[0]/H},p2:{x:(X[0]-60)/W,y:Y[3]/H},longueur_cm:Math.round((Y[3]-Y[0])*K)}];
 var ouvrages=[
  {nom:'Porte 1',type:'porte',forme:'ligne',x:320,y:Y[1],rot:0,larg_px:40,cm:Math.round(40*K)},
  {nom:'Porte 2',type:'porte',forme:'ligne',x:740,y:Y[1],rot:0,larg_px:40,cm:Math.round(40*K)},
  {nom:'Fenêtre 1',type:'fenetre',forme:'ligne',x:265,y:Y[0],rot:0,larg_px:130,cm:Math.round(130*K)},
  {nom:'Fenêtre 2',type:'fenetre',forme:'ligne',x:765,y:Y[0],rot:0,larg_px:130,cm:Math.round(130*K)},
  {nom:'WC',type:'wc',forme:'rectangle',x:715,y:140,rot:0,larg_px:30,prof_px:40,cm:Math.round(30*K)}
 ];
 return {nom:'rectangulaire',W:W,H:H,K:K,toile:T,pieces:pieces,ouvrages:ouvrages,cotes:cotes,exclusions:[cart],legende:leg};
}
/* Plan 2 : pièce en L, porte ouverte (battant sans fermeture de brèche), couloir, escalier (marches), cotes. 1400 x 1000 px, 1,2 cm par pixel */
function planL(){
 var W=1400,H=1000,T=new Toile(W,H),E=14,I=6,K=1.2;
 mur(T,100,100,1100,100,E,[[300,420]]); mur(T,1100,100,1100,520,E,[]); mur(T,620,520,1100,520,E,[]); mur(T,620,520,620,820,E,[]); mur(T,100,820,620,820,E,[[200,300]]); mur(T,100,100,100,820,E,[]);
 /* cloison verticale du bloc haut, cloison qui isole le couloir, retour du couloir, cloison escalier / chambre */
 mur(T,640,100,640,380,I,[]); mur(T,100,380,1100,380,I,[[250,330],[860,920]]); mur(T,100,470,620,470,I,[[200,260],[420,470]]); T.rect(613,467,627,527,20); mur(T,340,470,340,820,I,[[600,680]]);
 T.ligne(300,97,420,97,1,50); T.ligne(300,103,420,103,1,50); T.ligne(200,817,300,817,1,50); T.ligne(200,823,300,823,1,50);
 porteH(T,250,330,380,false); porteH(T,860,920,380,false); porteH(T,420,470,470,false); porteH(T,200,260,470,false); porteV(T,600,680,340,false);
 var k; for(k=0;k<14;k++) T.ligne(112,500+k*22,332,500+k*22,1,70);
 var pieces=[
  {nom:'Salon',poly:[[107,107],[637,107],[637,377],[107,377]]},
  {nom:'Cuisine',poly:[[643,107],[1093,107],[1093,377],[643,377]]},
  {nom:'Couloir',type:'couloir',poly:[[107,383],[1093,383],[1093,513],[627,513],[627,467],[107,467]]},
  {nom:'Chambre',poly:[[343,473],[613,473],[613,813],[343,813]]},
  {nom:'Escalier',type:'escalier',poly:[[107,473],[337,473],[337,813],[107,813]]}
 ];
 T.texte(300,230,5,10); T.texte(820,230,7,10); T.texte(560,415,7,10); T.texte(440,640,7,10); T.texte(130,480,8,8);
 cotesH(T,100,1100,900); cotesV(T,100,820,40);
 cartouche(T,W,H);
 var cotes=[{p1:{x:100/W,y:900/H},p2:{x:1100/W,y:900/H},longueur_cm:Math.round(1000*K)},{p1:{x:40/W,y:100/H},p2:{x:40/W,y:820/H},longueur_cm:Math.round(720*K)}];
 var ouvrages=[{nom:'Porte salon',type:'porte',forme:'ligne',x:290,y:380,rot:0,larg_px:80,cm:Math.round(80*K)},{nom:'Porte cuisine',type:'porte',forme:'ligne',x:890,y:380,rot:0,larg_px:60,cm:Math.round(60*K)},{nom:'Fenêtre salon',type:'fenetre',forme:'ligne',x:360,y:100,rot:0,larg_px:120,cm:Math.round(120*K)}];
 return {nom:'en L',W:W,H:H,K:K,toile:T,pieces:pieces,ouvrages:ouvrages,cotes:cotes,exclusions:[]};
}
/* approximation de l'agent : contour décalé, un peu déformé, comme un tracé à main levée (déterministe) */
function tracerAgent(poly,W,H,graine,force){
 var s=graine||1; function r(){ s=(s*16807)%2147483647; return (s/2147483647)*2-1; }
 var cx=0,cy=0; poly.forEach(function(q){ cx+=q[0]; cy+=q[1]; }); cx/=poly.length; cy/=poly.length; var f=force||1;
 return poly.map(function(q){ var dx=q[0]-cx, dy=q[1]-cy, L=Math.hypot(dx,dy)||1, ins=0.035*f; return [Math.max(0,Math.min(W-1,q[0]-dx*ins+r()*W*0.012*f)),Math.max(0,Math.min(H-1,q[1]-dy*ins+r()*H*0.012*f))]; });
}
module.exports={Toile:Toile,planRect:planRect,planL:planL,tracerAgent:tracerAgent};
