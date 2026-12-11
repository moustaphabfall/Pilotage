/* Double de DimProps / DIM_DATA pour les tests sans navigateur : mêmes noms et même logique d'état (valeur initiale = « à renseigner », valeur saisie = « renseignée »). */
export const DEFS = {
  dimPT: [
    { path: 'forme', lbl: 'Forme de la section', type: 'choix', opts: [['rect', 'Rectangulaire'], ['circ', 'Circulaire']], def: 'rect' },
    { path: 'b_cm', lbl: 'Largeur b (cm)', unit: 'cm', type: 'nombre', def: 30 },
    { path: 'h_cm', lbl: 'Hauteur h (cm)', unit: 'cm', type: 'nombre', def: 30 },
    { path: 'L_m', lbl: 'Hauteur du poteau L (m)', unit: 'm', type: 'nombre', def: 3 },
    { path: 'classeGlobale', lbl: 'Classe de béton', type: 'choix', opts: [['C25/30', 'C25/30'], ['C30/37', 'C30/37']], def: 'C25/30' },
    { path: 'avecFeu', lbl: 'Vérification au feu', type: 'oui_non', def: false },
    { path: 'notes', lbl: 'Notes', type: 'texte', edit: false, def: '' },
  ],
  dimPC: [
    { path: 'b_cm', lbl: 'Largeur b (cm)', unit: 'cm', type: 'nombre', def: 25 },
    { path: 'h_cm', lbl: 'Hauteur h (cm)', unit: 'cm', type: 'nombre', def: 50 },
    { path: 'travees.0.portee_m', lbl: 'Portée de la travée 1 (m)', unit: 'm', type: 'nombre', def: 6, hidden: true },
  ],
  dimSM: [{ path: 'a_cm', lbl: 'Poteau : dimension a (cm)', unit: 'cm', type: 'nombre', def: 30 }],
};
export const MODS = [
  { prop: 'dimPT', ts: 'Poteaux & structures verticales', lbl: 'Poteau' },
  { prop: 'dimPC', ts: 'Poutres & éléments horizontaux', lbl: 'Poutre continue' },
  { prop: 'dimSM', ts: 'Semelles & fondations superficielles', lbl: 'Semelle' },
];
const getPath = (o, p) => String(p).split('.').reduce((c, k) => (c === undefined || c === null ? undefined : c[k]), o);
const setPath = (o, p, v) => { const a = String(p).split('.'); let c = o; for (let i = 0; i < a.length - 1; i++) { if (c[a[i]] == null) c[a[i]] = /^\d+$/.test(a[i + 1]) ? [] : {}; c = c[a[i]]; } c[a[a.length - 1]] = v; };
const DEFAUT = (cle) => { const d = {}; (DEFS[cle] || []).forEach((p) => setPath(d, p.path, JSON.parse(JSON.stringify(p.def)))); if (cle === 'dimPC') d.travees = [{ portee_m: 6 }]; d.resultats = null; return d; };
export function fabrique() {
  const REG = { byMod: {}, all: [] };
  MODS.forEach((m) => { REG.byMod[m.prop] = (DEFS[m.prop] || []).map((p) => Object.assign({ id: m.prop + '.' + p.path, mod: m.prop, k: p.path.split('.').pop(), edit: p.edit !== false, ts: m.ts, modLbl: m.lbl, hidden: !!p.hidden }, p)); REG.all.push(...REG.byMod[m.prop]); });
  const DIM_DATA = {}; MODS.forEach((m) => { DIM_DATA[m.prop] = (t) => { if (!t[m.prop]) t[m.prop] = DEFAUT(m.prop); return t[m.prop]; }; });
  const DimProps = {
    MODS, registre: () => REG, modsOfTs: (ts) => MODS.filter((m) => m.ts === ts),
    get: (t, pr) => (t[pr.mod] ? getPath(t[pr.mod], pr.path) : undefined),
    status: (t, pr) => { const v = t[pr.mod] ? getPath(t[pr.mod], pr.path) : undefined; if (v === undefined || v === null || v === '') return 'a'; if (t.propsOrig && t.propsOrig[pr.id]) return 'r'; return JSON.stringify(v) === JSON.stringify(pr.def) ? 'a' : 'r'; },
    set: (t, pr, v, orig) => { setPath(DIM_DATA[pr.mod](t), pr.path, v); t.propsOrig = t.propsOrig || {}; t.propsOrig[pr.id] = orig || 'saisi'; return true; },
  };
  return { DimProps, DIM_DATA, REG };
}
