/* Been11 — générateur de VRAIS fichiers Word (.docx, Office Open XML), côté client, sans dépendance.
   Zip « stocké » (sans compression) avec CRC32 écrit à la main. Contenu 100 % échappé XML : un texte n'est jamais une instruction.
   window.DocxExport.build(modele, contenu) -> Blob ; buildBytes(modele, contenu) -> Uint8Array ; modeles = liste des modèles.
   Modèles : « rapport », « suivi », « demande », « courrier ».
   contenu = { titre, sousTitre, projet, mission, date, reference, cartouche:[[libellé,valeur]...],
               sections:[{titre,texte,points,etapes,tableau:{entetes,lignes}}], pieces:[nom...], piecesNote, mention,
               objet, corps (courrier : texte brut, \n\n = nouveau paragraphe, « - » = puce), destinataire, signature } */
(function (G) {
 'use strict';
 var MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
 var JAUNE = 'F2B100', NOIR = '111111', GRIS = '666666', FILET = 'BFBFBF', CLAIR = 'FFF4CC', ZEBRE = 'F7F7F4';

 /* ---------- CRC32 + zip stocké ---------- */
 var CRC_T = null;
 function crc32(b) {
  if (!CRC_T) { CRC_T = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); CRC_T[n] = c >>> 0; } }
  var crc = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) crc = CRC_T[(crc ^ b[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
 }
 function utf8(s) {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s);
  var u = unescape(encodeURIComponent(s)), a = new Uint8Array(u.length); for (var i = 0; i < u.length; i++) a[i] = u.charCodeAt(i); return a;
 }
 function zip(files) {
  var d = new Date(), dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF,
   dd = (((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;
  var parts = [], central = [], off = 0, total = 0;
  var u16 = function (v) { return [v & 255, (v >>> 8) & 255]; }, u32 = function (v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; };
  files.forEach(function (f) {
   var name = utf8(f.name), data = typeof f.data === 'string' ? utf8(f.data) : f.data, crc = crc32(data);
   var lh = [].concat(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(dt), u16(dd), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0));
   parts.push(new Uint8Array(lh), name, data);
   var ch = [].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(dt), u16(dd), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(off));
   central.push(new Uint8Array(ch), name);
   off += lh.length + name.length + data.length; total++;
  });
  var csz = 0; central.forEach(function (c) { csz += c.length; });
  var end = new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(total), u16(total), u32(csz), u32(off), u16(0)));
  var all = parts.concat(central, [end]), len = 0; all.forEach(function (p) { len += p.length; });
  var out = new Uint8Array(len), o = 0; all.forEach(function (p) { out.set(p, o); o += p.length; });
  return out;
 }

 /* ---------- XML : échappement strict ---------- */
 function clean(s) { return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '').replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '$1'); }
 function x(s) { return clean(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;'); }
 var LIM = 20000; /* un très long texte reste ouvrable : coupé proprement au-delà */
 function lim(s, n) { s = clean(s); n = n || LIM; return s.length > n ? s.slice(0, n - 1) + '…' : s; }

 /* ---------- Modèles ---------- */
 var MODELES = {
  rapport: { id: 'rapport', nom: 'Rapport', police: 'Calibri', paysage: false, marges: [1418, 1134, 1134, 1134], numeroter: true, cartouche: true, tailleTitre: 44, entete: 'Rapport' },
  suivi: { id: 'suivi', nom: 'Suivi', police: 'Calibri', paysage: true, marges: [1247, 850, 1021, 850], numeroter: false, cartouche: true, tailleTitre: 40, entete: 'Suivi' },
  demande: { id: 'demande', nom: 'Demande', police: 'Arial', paysage: false, marges: [1418, 1134, 1134, 1134], numeroter: true, cartouche: true, signature: true, tailleTitre: 40, entete: 'Demande' },
  courrier: { id: 'courrier', nom: 'Courrier', police: 'Arial', paysage: false, marges: [1701, 1417, 1417, 1417], numeroter: false, cartouche: false, tailleTitre: 28, entete: 'Courrier' }
 };

 /* ---------- Briques de paragraphes ---------- */
 var numInst; /* instances de listes numérotées */
 function run(t, o) {
  o = o || {}; var p = '';
  if (o.b) p += '<w:b/><w:bCs/>'; if (o.i) p += '<w:i/><w:iCs/>'; if (o.color) p += '<w:color w:val="' + o.color + '"/>'; if (o.sz) p += '<w:sz w:val="' + o.sz + '"/><w:szCs w:val="' + o.sz + '"/>';
  var parts = clean(t).replace(/\r/g, '').split('\n'), out = '';
  parts.forEach(function (l, k) { if (k) out += '<w:r>' + (p ? '<w:rPr>' + p + '</w:rPr>' : '') + '<w:br/></w:r>'; l = l.replace(/\t/g, ' '); if (l !== '' || parts.length === 1) out += '<w:r>' + (p ? '<w:rPr>' + p + '</w:rPr>' : '') + '<w:t xml:space="preserve">' + x(l) + '</w:t></w:r>'; });
  return out;
 }
 function para(inner, o) {
  o = o || {}; var pp = '';
  if (o.style) pp += '<w:pStyle w:val="' + o.style + '"/>'; if (o.keepNext) pp += '<w:keepNext/>'; if (o.keepLines) pp += '<w:keepLines/>';
  if (o.num) pp += '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="' + o.num + '"/></w:numPr>';
  if (o.bdr) pp += '<w:pBdr>' + o.bdr + '</w:pBdr>';
  if (o.tabs) pp += '<w:tabs>' + o.tabs + '</w:tabs>';
  if (o.before != null || o.after != null) pp += '<w:spacing' + (o.before != null ? ' w:before="' + o.before + '"' : '') + (o.after != null ? ' w:after="' + o.after + '"' : '') + '/>';
  if (o.jc) pp += '<w:jc w:val="' + o.jc + '"/>';
  return '<w:p>' + (pp ? '<w:pPr>' + pp + '</w:pPr>' : '') + inner + '</w:p>';
 }
 function txt(t, o) { return para(run(t, o && o.run), o); }
 /* texte brut multi-lignes : chaque ligne = un paragraphe ; « - » ou « • » en début = puce */
 function bloc(t, o) {
  o = o || {}; var out = '';
  clean(t).replace(/\r/g, '').split('\n').forEach(function (l) {
   l = l.replace(/\t/g, ' ').replace(/\s+$/, ''); if (!l.trim()) return;
   var m = /^\s*[-•–]\s+(.*)$/.exec(l);
   if (m) out += para(run(m[1], o.run), { style: 'ListParagraph', num: 1 }); else out += para(run(l, o.run), { after: o.after });
  });
  return out;
 }
 function puces(L) { return (L || []).filter(function (p) { return String(p == null ? '' : p).trim(); }).map(function (p) { return para(run(lim(p, 4000)), { style: 'ListParagraph', num: 1 }); }).join(''); }
 function etapes(L) {
  L = (L || []).filter(function (p) { return String(p == null ? '' : p).trim(); }); if (!L.length) return '';
  var id = 10 + numInst.length; numInst.push(id);
  return L.map(function (p) { return para(run(lim(p, 4000)), { style: 'ListParagraph', num: id }); }).join('');
 }
 function fld(code, cache, o) {
  var rp = '<w:rPr>' + (o && o.b ? '<w:b/>' : '') + '<w:sz w:val="16"/><w:szCs w:val="16"/><w:color w:val="' + GRIS + '"/></w:rPr>';
  return '<w:r>' + rp + '<w:fldChar w:fldCharType="begin"/></w:r><w:r>' + rp + '<w:instrText xml:space="preserve"> ' + code + ' </w:instrText></w:r><w:r>' + rp + '<w:fldChar w:fldCharType="separate"/></w:r><w:r>' + rp + '<w:t>' + cache + '</w:t></w:r><w:r>' + rp + '<w:fldChar w:fldCharType="end"/></w:r>';
 }

 /* ---------- Tableaux ---------- */
 function cell(w, inner, o) {
  o = o || {};
  return '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/>' + (o.span ? '<w:gridSpan w:val="' + o.span + '"/>' : '') + (o.fill ? '<w:shd w:val="clear" w:color="auto" w:fill="' + o.fill + '"/>' : '') + (o.vc ? '<w:vAlign w:val="center"/>' : '') + '</w:tcPr>' + (inner || para('')) + '</w:tc>';
 }
 function tbl(widths, rows, o) {
  o = o || {}; var tot = widths.reduce(function (a, b) { return a + b; }, 0);
  var bd = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(function (s) { return '<w:' + s + ' w:val="single" w:sz="4" w:space="0" w:color="' + FILET + '"/>'; }).join('');
  return '<w:tbl><w:tblPr><w:tblStyle w:val="Been11"/><w:tblW w:w="' + tot + '" w:type="dxa"/><w:tblBorders>' + bd + '</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar><w:tblLook w:val="0420" w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid>' +
   widths.map(function (w) { return '<w:gridCol w:w="' + w + '"/>'; }).join('') + '</w:tblGrid>' + rows.join('') + '</w:tbl>' + para('', { after: 120 });
 }
 /* paragraphes des cellules : style Cellule, listes préservées */
 function cellBloc(v) {
  var out = ''; clean(v).split('\n').forEach(function (l) { l = l.replace(/\t/g, ' ').trim(); if (!l) return; var m = /^[-•–]\s+(.*)$/.exec(l); out += para(run(m ? '• ' + m[1] : l, { sz: 19 }), { style: 'Cellule' }); });
  return out || para('', { style: 'Cellule' });
 }
 function tableau(tb, W) {
  var H = (tb.entetes || []).slice(0, 10).map(function (h) { return lim(h, 120); }), n = H.length, R = (tb.lignes || []).slice(0, 500);
  if (!n) return '';
  var wt = [], mn = [];
  var mot = function (v) { var l = 0; String(v == null ? '' : v).split(/\s+/).forEach(function (w) { l = Math.max(l, w.length); }); return Math.min(14, l); };
  for (var j = 0; j < n; j++) { var m = Math.min(40, String(H[j]).length + 2), mw = mot(H[j]); R.slice(0, 60).forEach(function (r) { var v = (r && r[j]) == null ? '' : r[j]; m = Math.max(m, Math.min(40, String(v).length)); mw = Math.max(mw, mot(v)); }); wt.push(Math.max(6, m)); mn.push(Math.min(3000, mw * 105 + 260)); }
  var smn = mn.reduce(function (a, b) { return a + b; }, 0), k = smn > W ? W / smn : 1, rem = Math.max(0, W - smn), sw = wt.reduce(function (a, b) { return a + b; }, 0);
  var widths = mn.map(function (v, j) { return Math.floor(v * k + rem * wt[j] / sw); });
  widths[n - 1] += W - widths.reduce(function (a, b) { return a + b; }, 0);
  var rows = ['<w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>' + widths.map(function (w, j) { return cell(w, para(run(H[j], { b: 1, color: NOIR, sz: 19 }), { style: 'Cellule', keepNext: true }), { fill: JAUNE, vc: 1 }); }).join('') + '</w:tr>'];
  R.forEach(function (r, i) { rows.push('<w:tr><w:trPr><w:cantSplit/></w:trPr>' + widths.map(function (w, j) { return cell(w, cellBloc(lim(r && r[j], 2000)), { fill: i % 2 ? ZEBRE : '' }); }).join('') + '</w:tr>'); });
  return tbl(widths, rows);
 }
 function cartouche(L, W) {
  L = (L || []).filter(function (p) { return p && String(p[1] == null ? '' : p[1]).trim(); }); if (!L.length) return '';
  var lw = Math.round(W * 0.17), vw = Math.round(W / 2 - lw), rows = [];
  for (var i = 0; i < L.length; i += 2) {
   var a = L[i], b = L[i + 1], r = '<w:tr><w:trPr><w:cantSplit/></w:trPr>';
   r += cell(lw, para(run(lim(a[0], 60), { b: 1, sz: 17, color: NOIR }), { style: 'Cellule' }), { fill: CLAIR, vc: 1 });
   if (b) { r += cell(vw, cellBloc(lim(a[1], 400)), { vc: 1 }) + cell(lw, para(run(lim(b[0], 60), { b: 1, sz: 17, color: NOIR }), { style: 'Cellule' }), { fill: CLAIR, vc: 1 }) + cell(W - lw * 2 - vw, cellBloc(lim(b[1], 400)), { vc: 1 }); }
   else r += cell(W - lw, cellBloc(lim(a[1], 400)), { span: 3, vc: 1 });
   rows.push(r + '</w:tr>');
  }
  return tbl([lw, vw, lw, W - lw * 2 - vw], rows);
 }

 /* ---------- Corps par modèle ---------- */
 function dateFr(d) { d = d || new Date(); if (typeof d === 'string') return d; try { return d.toLocaleDateString('fr-FR'); } catch (e) { return String(d); } }
 function titreBloc(m, c) {
  var o = '', t = lim(c.titre || m.nom, 300);
  o += para(run(t, { b: 1, sz: m.tailleTitre, color: NOIR }), { style: 'Title', bdr: '<w:left w:val="single" w:sz="36" w:space="8" w:color="' + JAUNE + '"/>' });
  var s = lim(c.sousTitre || '', 400); if (s) o += para(run(s, { sz: 20, color: GRIS }), { style: 'Subtitle' });
  return o;
 }
 function sectionsBloc(m, c, W) {
  var o = '', n = 0;
  (c.sections || []).forEach(function (s) {
   if (!s) return; n++;
   var ti = lim(s.titre || '', 300); if (ti) o += para(run((m.numeroter ? n + '. ' : '') + ti), { style: 'Heading1' });
   if (s.texte) o += bloc(lim(s.texte, LIM), {});
   if (s.points && s.points.length) o += puces(s.points);
   if (s.etapes && s.etapes.length) o += etapes(s.etapes);
   if (s.tableau && s.tableau.entetes && s.tableau.entetes.length) o += tableau(s.tableau, W);
  });
  return o;
 }
 function piecesBloc(m, c) {
  var P = (c.pieces || []).filter(Boolean); if (!P.length) return '';
  return para(run(m.id === 'demande' ? 'Pièces jointes' : 'Pièces jointes'), { style: 'Heading1' }) + (c.piecesNote ? txt(lim(c.piecesNote, 600), { run: { i: 1, color: GRIS, sz: 19 } }) : '') + puces(P.slice(0, 200));
 }
 function signatureBloc(W) {
  var h = Math.floor(W / 2);
  var mk = function (t) { return cell(h, para(run(t, { b: 1, sz: 19 }), { style: 'Cellule' }) + para('', { style: 'Cellule', before: 700 }) + para(run('Date et signature', { sz: 16, color: GRIS }), { style: 'Cellule' })); };
  return para(run('Visas'), { style: 'Heading1', keepNext: true }) + tbl([h, W - h], ['<w:tr><w:trPr><w:cantSplit/></w:trPr>' + mk('Le demandeur') + cell(W - h, para(run('Le destinataire', { b: 1, sz: 19 }), { style: 'Cellule' }) + para('', { style: 'Cellule', before: 700 }) + para(run('Date et signature', { sz: 16, color: GRIS }), { style: 'Cellule' })) + '</w:tr>']);
 }
 function mentionBloc(c) {
  var t = c.mention === undefined ? 'À relire avant diffusion.' : c.mention; if (!t) return '';
  return para(run(lim(t, 600), { i: 1, color: GRIS, sz: 17 }), { before: 240, bdr: '<w:top w:val="single" w:sz="4" w:space="4" w:color="' + FILET + '"/>' });
 }
 function corpsDoc(m, c, W) {
  var o = '';
  if (m.id === 'courrier') {
   var d = dateFr(c.date);
   o += para(run(lim([c.lieu, d].filter(Boolean).join(', '), 120), { sz: 21 }), { jc: 'right', after: 360 });
   if (c.destinataire) o += bloc(lim(c.destinataire, 600), {}) + para('', { after: 120 });
   var ob = lim(c.objet || c.titre || '', 400);
   o += para(run('Objet : ', { b: 1 }) + run(ob, { b: 1 }), { keepNext: true, after: 240, bdr: '<w:bottom w:val="single" w:sz="8" w:space="4" w:color="' + JAUNE + '"/>' });
   o += blocCourrier(c.corps || '');
   o += mentionBloc(c);
   return o;
  }
  o += titreBloc(m, c);
  if (m.cartouche) o += cartouche(c.cartouche, W) || '';
  o += sectionsBloc(m, c, W);
  o += piecesBloc(m, c);
  if (m.signature) o += signatureBloc(W);
  o += mentionBloc(c);
  return o;
 }
 /* corps de courrier : blocs séparés par une ligne vide ; lignes d'un même bloc = sauts de ligne ; « - » = puces */
 function blocCourrier(t) {
  var out = '', last = '';
  clean(t).replace(/\r/g, '').split(/\n{2,}/).forEach(function (b) {
   var lines = b.split('\n').map(function (l) { return l.replace(/\t/g, ' ').replace(/\s+$/, ''); }).filter(function (l) { return l.trim() !== ''; }); if (!lines.length) return;
   var buf = [], flush = function () { if (buf.length) { out += para(run(buf.join('\n')), { before: last === 'l' ? 160 : 0, after: 160, jc: 'left' }); buf = []; last = 't'; } };
   lines.forEach(function (l) { var mm = /^\s*[-•–]\s+(.*)$/.exec(l); if (mm) { flush(); out += para(run(mm[1]), { style: 'ListParagraph', num: 1 }); last = 'l'; } else buf.push(l); });
   flush();
  });
  return out;
 }

 /* ---------- Parties du paquet ---------- */
 function sectPr(m) {
  var W = m.paysage ? 16838 : 11906, H = m.paysage ? 11906 : 16838, mg = m.marges;
  return '<w:sectPr><w:headerReference w:type="default" r:id="rId10"/><w:footerReference w:type="default" r:id="rId11"/><w:pgSz w:w="' + W + '" w:h="' + H + '"' + (m.paysage ? ' w:orient="landscape"' : '') + '/><w:pgMar w:top="' + mg[0] + '" w:right="' + mg[1] + '" w:bottom="' + mg[2] + '" w:left="' + mg[3] + '" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>';
 }
 var NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
 var HDR = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
 function enteteXml(m, c, W) {
  var g = [c.projet, c.mission].filter(Boolean).map(function (v) { return lim(v, 120); }).join(' · ') || 'Been11';
  var d = dateFr(c.date), dr = m.nom + ' · ' + d;
  var inner = run(g, { b: 1, sz: 17, color: NOIR }) + '<w:r><w:tab/></w:r>' + run(dr, { sz: 17, color: GRIS });
  return HDR + '<w:hdr ' + NS + '>' + para(inner, { style: 'Header', tabs: '<w:tab w:val="right" w:pos="' + W + '"/>', bdr: '<w:bottom w:val="single" w:sz="8" w:space="4" w:color="' + JAUNE + '"/>' }) + '</w:hdr>';
 }
 function piedXml(m, c, W) {
  var inner = run('Been11', { b: 1, sz: 16, color: NOIR }) + run(' · document généré par l’application', { sz: 16, color: GRIS }) + '<w:r><w:tab/></w:r>' + run('Page ', { sz: 16, color: GRIS }) + fld('PAGE', '1') + run(' sur ', { sz: 16, color: GRIS }) + fld('NUMPAGES', '1');
  return HDR + '<w:ftr ' + NS + '>' + para(inner, { style: 'Footer', tabs: '<w:tab w:val="right" w:pos="' + W + '"/>', bdr: '<w:top w:val="single" w:sz="4" w:space="4" w:color="' + FILET + '"/>' }) + '</w:ftr>';
 }
 function stylesXml(m) {
  var F = m.police, ps = function (id, name, based, ppr, rpr, extra) { return '<w:style w:type="paragraph" w:styleId="' + id + '"><w:name w:val="' + name + '"/>' + (based ? '<w:basedOn w:val="' + based + '"/>' : '') + (extra || '') + '<w:qFormat/>' + (ppr ? '<w:pPr>' + ppr + '</w:pPr>' : '') + (rpr ? '<w:rPr>' + rpr + '</w:rPr>' : '') + '</w:style>'; };
  var fonts = '<w:rFonts w:ascii="' + F + '" w:hAnsi="' + F + '" w:eastAsia="' + F + '" w:cs="' + F + '"/>';
  return HDR + '<w:styles ' + NS + '><w:docDefaults><w:rPrDefault><w:rPr>' + fonts + '<w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="fr-FR" w:eastAsia="fr-FR" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
   '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
   '<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/></w:style>' +
   '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>' +
   ps('Title', 'Title', 'Normal', '<w:keepNext/><w:spacing w:before="0" w:after="80" w:line="240" w:lineRule="auto"/><w:ind w:left="180"/>', '<w:b/><w:sz w:val="' + m.tailleTitre + '"/>', '<w:next w:val="Normal"/>') +
   ps('Subtitle', 'Subtitle', 'Normal', '<w:spacing w:after="240"/><w:ind w:left="180"/>', '<w:color w:val="' + GRIS + '"/><w:sz w:val="20"/>', '<w:next w:val="Normal"/>') +
   ps('Heading1', 'heading 1', 'Normal', '<w:keepNext/><w:keepLines/><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="2" w:color="' + JAUNE + '"/></w:pBdr><w:spacing w:before="320" w:after="100"/><w:outlineLvl w:val="0"/>', '<w:b/><w:sz w:val="28"/><w:szCs w:val="28"/>', '<w:next w:val="Normal"/>') +
   ps('Heading2', 'heading 2', 'Normal', '<w:keepNext/><w:keepLines/><w:spacing w:before="200" w:after="60"/><w:outlineLvl w:val="1"/>', '<w:b/><w:sz w:val="24"/><w:szCs w:val="24"/>', '<w:next w:val="Normal"/>') +
   ps('ListParagraph', 'List Paragraph', 'Normal', '<w:spacing w:after="60"/><w:ind w:left="720"/><w:contextualSpacing/>', '') +
   ps('Cellule', 'Cellule', 'Normal', '<w:spacing w:before="0" w:after="0" w:line="252" w:lineRule="auto"/>', '<w:sz w:val="19"/><w:szCs w:val="19"/>') +
   ps('Header', 'header', 'Normal', '<w:spacing w:after="0" w:line="240" w:lineRule="auto"/>', '<w:sz w:val="17"/>') +
   ps('Footer', 'footer', 'Normal', '<w:spacing w:after="0" w:line="240" w:lineRule="auto"/>', '<w:sz w:val="16"/>') +
   '<w:style w:type="table" w:styleId="Been11"><w:name w:val="Been11"/><w:basedOn w:val="TableNormal"/><w:uiPriority w:val="59"/><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="' + FILET + '"/><w:left w:val="single" w:sz="4" w:space="0" w:color="' + FILET + '"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="' + FILET + '"/><w:right w:val="single" w:sz="4" w:space="0" w:color="' + FILET + '"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="' + FILET + '"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="' + FILET + '"/></w:tblBorders></w:tblPr></w:style></w:styles>';
 }
 function numberingXml() {
  var lvl = function (fmt, txt2, font) { return '<w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="' + fmt + '"/><w:lvlText w:val="' + txt2 + '"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr>' + (font ? '<w:rPr><w:rFonts w:ascii="' + font + '" w:hAnsi="' + font + '" w:cs="' + font + '"/><w:color w:val="' + JAUNE + '"/></w:rPr>' : '') + '</w:lvl>'; };
  var o = HDR + '<w:numbering ' + NS + '><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>' + lvl('bullet', '•', 'Arial') + '</w:abstractNum><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>' + lvl('decimal', '%1.', '') + '</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>';
  numInst.forEach(function (id) { o += '<w:num w:numId="' + id + '"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>'; });
  return o + '</w:numbering>';
 }

 function buildBytes(modele, contenu) {
  var m = MODELES[String(modele || 'rapport').toLowerCase()] || MODELES.rapport, c = contenu || {};
  numInst = [];
  var W = (m.paysage ? 16838 : 11906) - m.marges[1] - m.marges[3];
  var body = corpsDoc(m, c, W);
  if (!body) body = para('');
  var doc = HDR + '<w:document ' + NS + '><w:body>' + body + sectPr(m) + '</w:body></w:document>';
  var now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  var files = [
   { name: '[Content_Types].xml', data: HDR + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>' },
   { name: '_rels/.rels', data: HDR + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>' },
   { name: 'word/document.xml', data: doc },
   { name: 'word/_rels/document.xml.rels', data: HDR + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/><Relationship Id="rId10" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/><Relationship Id="rId11" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>' },
   { name: 'word/styles.xml', data: stylesXml(m) },
   { name: 'word/numbering.xml', data: numberingXml() },
   { name: 'word/settings.xml', data: HDR + '<w:settings ' + NS + '><w:zoom w:percent="100"/><w:defaultTabStop w:val="708"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat><w:themeFontLang w:val="fr-FR"/></w:settings>' },
   { name: 'word/header1.xml', data: enteteXml(m, c, W) },
   { name: 'word/footer1.xml', data: piedXml(m, c, W) },
   { name: 'docProps/core.xml', data: HDR + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>' + x(lim(c.titre || c.objet || m.nom, 200)) + '</dc:title><dc:creator>Been11</dc:creator><dc:language>fr-FR</dc:language><dcterms:created xsi:type="dcterms:W3CDTF">' + now + '</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">' + now + '</dcterms:modified></cp:coreProperties>' },
   { name: 'docProps/app.xml', data: HDR + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Been11</Application></Properties>' }
  ];
  return zip(files);
 }
 function build(modele, contenu) { return new Blob([buildBytes(modele, contenu)], { type: MIME }); }

 var API = { MIME: MIME, modeles: MODELES, build: build, buildBytes: buildBytes, crc32: crc32, zip: zip, esc: x };
 G.DocxExport = API;
 if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
