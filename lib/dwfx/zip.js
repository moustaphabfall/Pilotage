/*DWFX-ZIP-BEGIN*/
/* Lecteur de fichiers zip (format du DWFX) : lit l'annuaire central puis ne décompresse que les entrées demandées, à la demande.
   Aucune bibliothèque : la décompression utilise DecompressionStream('deflate-raw') du navigateur (et de Node). Le fichier n'est jamais chargé en entier en mémoire :
   « lire(offset, longueur) » rend les octets demandés (File.slice côté navigateur). Aucun accès réseau. */
(function (root) {
  'use strict';
  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }
  function Err(code, msg) { var e = new Error(msg); e.code = code; e.dwfx = true; return e; }
  function texte(u8) { return new TextDecoder('utf-8').decode(u8); }
  async function inflateRaw(u8) {
    if (typeof DecompressionStream === 'undefined') throw Err('navigateur', 'Ce navigateur est trop ancien pour ouvrir un DWFX (décompression indisponible). Mettez-le à jour.');
    var ds = new DecompressionStream('deflate-raw'), w = ds.writable.getWriter(); w.write(u8); w.close();
    var rd = ds.readable.getReader(), parts = [], n = 0, r; while (!(r = await rd.read()).done) { parts.push(r.value); n += r.value.length; }
    var out = new Uint8Array(n), o = 0; parts.forEach(function (p) { out.set(p, o); o += p.length; }); return out;
  }
  /* lire : async (offset, longueur) -> Uint8Array ; taille : taille totale du fichier */
  async function ouvrir(lire, taille) {
    if (taille < 22) throw Err('pas_zip', 'Ce fichier n’est pas un DWFX (ce n’est pas une archive).');
    var tail = await lire(Math.max(0, taille - 65557), Math.min(taille, 65557)), i, eocd = -1;
    for (i = tail.length - 22; i >= 0; i--) if (tail[i] === 0x50 && tail[i + 1] === 0x4b && tail[i + 2] === 5 && tail[i + 3] === 6) { eocd = i; break; }
    if (eocd < 0) throw Err('pas_zip', 'Ce fichier n’est pas un DWFX (archive illisible ou incomplète).');
    var nb = u16(tail, eocd + 10), cdTaille = u32(tail, eocd + 12), cdOffset = u32(tail, eocd + 16);
    if (nb === 0xffff || cdOffset === 0xffffffff) throw Err('zip64', 'Archive trop volumineuse (zip64) : non prise en charge.');
    var cd = await lire(cdOffset, cdTaille), o = 0, entrees = {}, liste = [];
    for (i = 0; i < nb; i++) {
      if (u32(cd, o) !== 0x02014b50) throw Err('pas_zip', 'Archive abîmée (annuaire illisible).');
      var flags = u16(cd, o + 8), methode = u16(cd, o + 10), csize = u32(cd, o + 20), usize = u32(cd, o + 24), nl = u16(cd, o + 28), el = u16(cd, o + 30), cl = u16(cd, o + 32), off = u32(cd, o + 42);
      var nom = (flags & 0x800) ? texte(cd.subarray(o + 46, o + 46 + nl)) : texte(cd.subarray(o + 46, o + 46 + nl));
      var ent = { nom: nom, methode: methode, csize: csize, usize: usize, offset: off }; entrees[nom] = ent; liste.push(ent); o += 46 + nl + el + cl;
    }
    async function lireEntree(ent) {
      if (typeof ent === 'string') ent = entrees[ent]; if (!ent) return null;
      var h = await lire(ent.offset, 30); if (u32(h, 0) !== 0x04034b50) throw Err('pas_zip', 'Archive abîmée (entrée illisible).');
      var data = await lire(ent.offset + 30 + u16(h, 26) + u16(h, 28), ent.csize);
      if (ent.methode === 0) return data; if (ent.methode === 8) return inflateRaw(data); throw Err('compression', 'Méthode de compression non prise en charge dans l’archive.');
    }
    return { entrees: entrees, liste: liste, lireEntree: lireEntree, texte: async function (n) { var u = await lireEntree(n); return u ? texte(u) : null; } };
  }
  var API = { ouvrir: ouvrir, Err: Err };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.DwfxZip = API;
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
/*DWFX-ZIP-END*/
