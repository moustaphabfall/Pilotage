/* Génère un petit DWFX synthétique (archive zip OPC/XPS, comme Revit) à partir d'un modèle IFC lu : sert aux tests, jamais ajouté à l'application.
   Les feuilles sont dessinées dans un repère propre (rotation + décalage connus), à l'échelle 1:100, avec les propriétés Revit (Guid, Id, IfcGUID, niveaux, structure). */
const zlib = require('zlib'), crypto = require('crypto');
function crc32(buf) { let c, crc = 0xffffffff; for (let n = 0; n < buf.length; n++) { c = (crc ^ buf[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; crc = (crc >>> 8) ^ c; } return (crc ^ 0xffffffff) >>> 0; }
function zip(files) { /* files : [{nom, data:Buffer, stocke?}] */
  const parts = [], cd = []; let off = 0;
  files.forEach(f => { const nom = Buffer.from(f.nom, 'utf8'), raw = Buffer.from(f.data), cmp = f.stocke ? raw : zlib.deflateRawSync(raw), meth = f.stocke ? 0 : 8, crc = crc32(raw);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6); h.writeUInt16LE(meth, 8); h.writeUInt32LE(crc, 14); h.writeUInt32LE(cmp.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(nom.length, 26);
    parts.push(h, nom, cmp); const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x800, 8); c.writeUInt16LE(meth, 10); c.writeUInt32LE(crc, 16); c.writeUInt32LE(cmp.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(nom.length, 28); c.writeUInt32LE(off, 42); cd.push(c, nom); off += 30 + nom.length + cmp.length; });
  const cdb = Buffer.concat(cd), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(cdb.length, 12); e.writeUInt32LE(off, 16); return Buffer.concat(parts.concat([cdb, e]));
}
const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const uuid = (s) => { const h = crypto.createHash('sha1').update(s).digest('hex'); return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20, 32); };
const FT = 3.280839895013123;
/* M : modèle IFC lu ; opts : {rot (deg), dx, dy, denom, sansIfcGuid:[ids], retirer:[noms], ajouter:[{nom,a,b,ep}], deplacer:{nom:[dx,dy]}} */
function genere(M, opts) {
  opts = opts || {}; const denom = opts.denom || 100, T = 25562885.29, Tv = T / denom, th = (opts.rot == null ? 30 : opts.rot) * Math.PI / 180, c = Math.cos(th), s = Math.sin(th), dx = opts.dx == null ? 40 : opts.dx, dy = opts.dy == null ? 15 : opts.dy;
  const tr = (p) => { const x = c * p[0] - s * p[1] + dx, y = s * p[0] + c * p[1] + dy; return [x, y]; };            /* IFC -> repère de la feuille (m, y vers le haut) */
  const toInt = (p) => { const q = tr(p); return [Math.round(q[0] / 0.0254 / denom * T), Math.round(-q[1] / 0.0254 / denom * T)]; };
  const doc = 'F89E646A-0000-4751-B2FF-' + uuid('doc' + (opts.nom || '')).slice(0, 12).toUpperCase(), base = 'dwf/documents/' + doc + '/', secs = [], files = [];
  const niveaux = M.niveaux.filter(n => M.elements.some(e => e.niveauId === n.id && e.contour));
  const propsDe = (e, niv) => {
    const P = []; const add = (n, v, cat, nat, dt) => P.push('<Property name="' + esc(n) + '" value="' + esc(v) + '" category="' + esc(cat) + '"' + (nat != null ? ' native:value="' + nat + '"' : '') + (dt ? ' native:dataType="' + dt + '"' : '') + '/>');
    add('Guid', uuid('revit' + e.guid), 'X'); add('Id', String(e.id), 'X'); if (!(opts.sansIfcGuid || []).includes(e.id)) { add('IfcGUID', e.guid, 'Paramètres IFC'); }
    add('Nom de la famille', e.nom.split(':')[0].replace(/ (RDC|R\+1)$/, ''), 'Autre'); add('Nom du type', 'Type ' + e.cat, "Données d'identification");
    if (e.cat === 'mur') { add('Contrainte inférieure', niv.nom, 'Contraintes'); add('Limite de pièce', 'Oui', 'Contraintes'); add('Utilisation structurelle', e.porteur ? 'Porteur' : 'Non porteur', 'Structure', e.porteur ? 1 : 0); add('Largeur', '', 'Cotes', (e.axe ? e.axe.W : 0.2) * FT, '_UnitLinear'); add('Hauteur sans contrainte', '', 'Contraintes', (e.hauteurGeo || 2.7) * FT, '_UnitLinear'); }
    else if (e.cat === 'poteau') { add('Niveau de base', niv.nom, 'Contraintes'); add('Niveau supérieur', niv.nom, 'Contraintes'); add('Longueur système', '', 'Cotes', (e.hauteurGeo || 2.7) * FT, '_UnitLinear'); }
    else if (e.cat === 'dalle') { add('Elévation à la base', '', 'Cotes', (e.zmin || 0) * FT, '_UnitLinear'); add('Elévation en haut', '', 'Cotes', ((e.zmin || 0) + 0.2) * FT, '_UnitLinear'); add('Niveau', niv.nom, 'Contraintes'); }
    else if (e.cat === 'poutre') { add('Longueur de coupe', '', 'Cotes', (e.axe ? e.axe.L : 3) * FT, '_UnitLinear'); add('Niveau de référence', niv.nom, 'Contraintes'); add('Utilisation structurelle', 'Longeron', 'Structure', 3); }
    if (e.axe) add('Longueur', '', 'Cotes', e.axe.L * FT, '_UnitLinear'); if (e.volumeGeo) add('Volume', '', 'Cotes', e.volumeGeo * FT * FT * FT, '_UnitVolume');
    return P.join('');
  };
  const planSecs = [];
  niveaux.forEach((niv, si) => {
    const sid = 'com.autodesk.dwf.ePlot_S' + si + '-' + uuid(niv.nom).slice(0, 8), folder = base + 'sections/' + sid + '/'; let paths = '', w2x = '', objs = '', inst = '', k = 0; const pre = 'PFX_';
    const els = M.elements.filter(e => e.niveauId === niv.id && e.contour && !(opts.retirer || []).includes(e.nom)); const extra = (opts.ajouter || []).filter(a => a.niveau === niv.nom);
    els.forEach(e => {
      let contour = e.contour; const dep = (opts.deplacer || {})[e.nom]; if (dep) contour = contour.map(p => [p[0] + dep[0], p[1] + dep[1]]);
      const d = 'M' + contour.map(p => toInt(p).join(',')).join('L') + 'z', nm = e.nom.split(':')[0] + ' [' + e.id + ']'; k++; const pn = pre + k;
      paths += '<Path Name="' + pn + '" Fill="#FFFFFF" StrokeThickness="266280" Data="' + d + '"/>'; w2x += '<RenditionSync refName="' + pn + '"><Object_Node Name="' + esc(nm) + '" Number="' + k + '"/></RenditionSync>';
      objs += '<Object id="' + esc(nm) + '"/>'; inst += '<Instance id="i' + k + '" object="' + esc(nm) + '" nodes="' + k + '"><Properties id="p' + k + '">' + propsDe(e, niv) + '</Properties></Instance>';
    });
    extra.forEach((a, j) => { const e = { id: 900000 + j, guid: 'ZZZ' + j + '0000000000000000000', nom: a.nom + ':x', cat: 'mur', porteur: false, axe: { L: Math.hypot(a.b[0] - a.a[0], a.b[1] - a.a[1]), W: a.ep } }; const ux = a.b[0] - a.a[0], uy = a.b[1] - a.a[1], L = Math.hypot(ux, uy), nx = -uy / L * a.ep / 2, ny = ux / L * a.ep / 2; const contour = [[a.a[0] + nx, a.a[1] + ny], [a.b[0] + nx, a.b[1] + ny], [a.b[0] - nx, a.b[1] - ny], [a.a[0] - nx, a.a[1] - ny]]; const pn = pre + (++k), nm = 'Mur ajouté [' + e.id + ']'; paths += '<Path Name="' + pn + '" Data="M' + contour.map(p => toInt(p).join(',')).join('L') + 'z"/>'; w2x += '<RenditionSync refName="' + pn + '"><Object_Node Name="' + nm + '" Number="' + k + '"/></RenditionSync>'; objs += '<Object id="' + nm + '"/>'; inst += '<Instance id="i' + k + '" object="' + nm + '" nodes="' + k + '"><Properties id="p' + k + '">' + propsDe(Object.assign(e, { guid: e.guid }), niv) + '</Properties></Instance>'; });
    const fp = '<?xml version="1.0" encoding="utf-8" ?><FixedPage xmlns="http://schemas.microsoft.com/xps/2005/06" Height="2880" Width="4032.37" xml:lang="und"><Canvas Name="dwfresource_3" RenderTransform="' + (96 / T) + ',0,0,' + (96 / T) + ',0,0"><Canvas Name="' + pre + '0">' + paths + '</Canvas></Canvas><Glyphs OriginX="100" OriginY="100" FontRenderingEmSize="12" UnicodeString="Plan ' + esc(niv.nom) + ' 1:' + denom + '"/></FixedPage>';
    const w = '<W2X VersionMajor="7"><Units refName="' + pre + '0" Label="pouces" Transform="' + T + ',0,0,0,0,' + T + ',0,0,0,0,1,0,0,0,0,1"/><RenditionSync refName="' + pre + '0"><Viewport Name="Plan de structure: ' + esc(niv.nom) + '" Label="pouces" Transform="' + Tv + ',0,0,0,0,' + Tv + ',0,0,0,0,1,0,0,0,0,1"/></RenditionSync>' + w2x + '</W2X>';
    const desc = '<ePlot:Page xmlns:ePlot="DWF-ePlot:1.2" name="Feuille: S10' + si + ' - ' + esc(niv.nom) + '"><ePlot:Paper units="in" width="42.0" height="30"/><ePlot:Properties><ePlot:Property name="_UnitLinear" value="foot"/><ePlot:Property name="_UnitArea" value="square_foot"/><ePlot:Property name="_UnitVolume" value="cubic_foot"/><ePlot:Property name="Nom du projet" value="Maison synthétique" category="Informations sur le projet [1]"/><ePlot:Property name="Nom du bâtiment" value="Maison" category="Informations sur le projet [1]"/></ePlot:Properties></ePlot:Page>';
    files.push({ nom: folder + 'FixedPage.fpage', data: fp }, { nom: folder + 'w2x.xml', data: w }, { nom: folder + 'obj.xml', data: '<PageObjectDefinition><Objects>' + objs + '</Objects><Instances>' + inst + '</Instances></PageObjectDefinition>' }, { nom: folder + 'descriptor.xml', data: desc });
    secs.push('<dwf:Section type="com.autodesk.dwf.ePlot" name="' + sid + '" title="Feuille: S10' + si + ' - ' + esc(niv.nom) + '"><dwf:Toc><dwf:Resource role="descriptor" mime="text/xml" href="/' + folder + 'descriptor.xml"/><dwf:Resource role="2d streaming graphics" href="/' + folder + 'FixedPage.fpage?dwfresource_3"/><dwf:Resource role="2d graphics extension" href="/' + folder + 'w2x.xml"/><dwf:Resource role="object definition" href="/' + folder + 'obj.xml"/></dwf:Toc></dwf:Section>');
  });
  files.unshift({ nom: base + 'manifest.xml', data: '<dwf:Manifest xmlns:dwf="DWF-Manifest:6.0" version="6.0" objectId="' + doc + '"><dwf:Sections>' + secs.join('') + '</dwf:Sections></dwf:Manifest>' }, { nom: '[Content_Types].xml', data: '<Types/>' });
  return zip(files);
}
module.exports = { genere, zip };
