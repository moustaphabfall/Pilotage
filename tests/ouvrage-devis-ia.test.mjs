/* Modes « fiche_technique_gabarit » et « gabarit_ia » (supabase/fiche-ia.ts), doubles sans réseau ni base.
   Lancer : node --experimental-strip-types tests/ouvrage-devis-ia.test.mjs */
import { handle } from '../supabase/fiche-ia.ts';
let n = 0, ko = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { ko++; console.log('ECHEC', m, 'attendu', JSON.stringify(b), 'recu', JSON.stringify(a)); } };
const w = { appels: 0, dernier: null, sortie: null, rembourse: 0, echec: false };
const d = {
  apiKey: 'k',
  fetch: async (url, init) => { w.appels++; w.dernier = JSON.parse(init.body); if (w.echec) return new Response(JSON.stringify({ error: { message: 'boum' } }), { status: 500 }); return new Response(JSON.stringify({ content: [{ type: 'tool_use', input: w.sortie }] }), { status: 200 }); },
  getUser: async (t) => (t === 'tS' ? { id: 'uS' } : (t === 'tU' ? { id: 'uU', nom: 'U' } : null)),
  getProfile: async (id) => (id === 'uS' ? { role: 'admin', approuve: true } : { role: 'membre', approuve: true }),
  isMember: async () => true,
  consommer: async () => ({ statut: 'accepte', limite: 10, utilise: 1, autorise: true, cree: false }),
  rembourser: async () => { w.rembourse++; },
};
const req = (body, tok) => new Request('http://x', { method: 'POST', headers: tok ? { Authorization: 'Bearer ' + tok } : {}, body: JSON.stringify(body) });
const pdf = { type: 'application/pdf', data: 'JVBERi0=' };
/* ---------- fiche_technique_gabarit ---------- */
w.sortie = { lisible: true, vue: 'dessus', forme: 'rectangle', longueur_cm: 45, largeur_cm: 80, hauteur_cm: 150, reperes: [{ nom: 'Entrée', x_cm: 10, y_cm: 8 }, { nom: 'Sans position' }], confiance: 'haute', justification: 'Cotes lues sur la vue de dessus.', manquant: [] };
let r = await handle(req({ mode: 'fiche_technique_gabarit', fichiers: [pdf], libelle: 'Échangeur', type_ouvrage: 'Échangeur thermique' }), d);
eq(r.status, 401, 'sans jeton : refusé par la garde d’usage'); eq(w.appels, 0, 'sans jeton : aucun appel');
r = await handle(req({ mode: 'fiche_technique_gabarit', fichiers: [pdf], libelle: 'Échangeur à plaques 300 kW', type_ouvrage: 'Échangeur thermique', lot_nom: 'CVC', quantite: 4, prix: 999 }, 'tS'), d);
eq(r.status, 200, 'avec jeton : accepté'); let j = await r.json();
eq([j.data.lisible, j.data.gabarit.longueur_cm, j.data.gabarit.largeur_cm, j.data.gabarit.hauteur_cm, j.data.gabarit.vue], [true, 80, 45, 150, 'dessus'], 'dimensions en cm, longueur >= largeur');
eq(j.data.gabarit.reperes.length, 1, 'repère sans position écarté');
eq(w.dernier.messages[0].content.some((c) => c.type === 'document' && c.source.media_type === 'application/pdf'), true, 'le PDF est envoyé comme document');
eq(w.dernier.tool_choice.name, 'lire_gabarit_fiche', 'outil imposé');
eq(/999|"prix"|quantite/.test(JSON.stringify(w.dernier.messages)), false, 'aucun prix ni quantité transmis');
eq(/n'inventes aucune dimension/.test(w.dernier.system), true, 'consigne : aucune cote inventée');
/* image acceptée, fichier inconnu refusé */
r = await handle(req({ mode: 'fiche_technique_gabarit', fichiers: [{ type: 'image/png', data: 'AAAA' }] }, 'tS'), d);
eq(r.status, 200, 'image acceptée'); eq(w.dernier.messages[0].content[0].type, 'image', 'image envoyée comme image');
r = await handle(req({ mode: 'fiche_technique_gabarit', fichiers: [{ type: 'text/plain', data: 'AAAA' }] }, 'tS'), d);
eq(r.status, 400, 'type de fichier inconnu refusé');
r = await handle(req({ mode: 'fiche_technique_gabarit', fichiers: [] }, 'tS'), d); eq(r.status, 400, 'sans fichier : refusé');
/* garde-fous : valeurs absurdes, illisible, polygone invalide */
w.sortie = { lisible: true, forme: 'rectangle', longueur_cm: 999999, largeur_cm: 45, justification: 'x', manquant: [] };
r = await handle(req({ mode: 'fiche_technique_gabarit', fichiers: [pdf] }, 'tS'), d); j = await r.json();
eq([j.data.lisible, j.data.gabarit], [false, null], 'dimension hors bornes : non lisible, aucun gabarit');
w.sortie = { lisible: false, justification: 'Pas de cotes.', manquant: ['longueur', 'largeur'] };
r = await handle(req({ mode: 'fiche_technique_gabarit', fichiers: [pdf] }, 'tS'), d); j = await r.json();
eq([j.data.lisible, j.data.manquant], [false, ['longueur', 'largeur']], 'illisible : manquant renvoyé');
w.sortie = { lisible: true, forme: 'polygone', longueur_cm: 100, largeur_cm: 80, contour_cm: [[0, 0], [1, 1]], justification: 'x', manquant: [] };
r = await handle(req({ mode: 'fiche_technique_gabarit', fichiers: [pdf] }, 'tS'), d); j = await r.json();
eq([j.data.gabarit.forme, j.data.gabarit.contour_cm], ['rectangle', undefined], 'polygone à moins de 3 sommets : rectangle');
w.sortie = { lisible: true, forme: 'polygone', longueur_cm: 100, largeur_cm: 80, contour_cm: [[0, 0], [100, 0], [100, 40], [50, 40], [50, 80], [0, 80], ['x', 3]], justification: 'x', manquant: [] };
r = await handle(req({ mode: 'fiche_technique_gabarit', fichiers: [pdf] }, 'tS'), d); j = await r.json();
eq([j.data.gabarit.forme, j.data.gabarit.contour_cm.length], ['polygone', 6], 'sommet illisible écarté');
w.echec = true; const avant = w.rembourse;
r = await handle(req({ mode: 'fiche_technique_gabarit', fichiers: [pdf], projet: 'P1' }, 'tU'), d);
eq(r.status, 400, 'échec de l’IA : erreur renvoyée'); eq(w.rembourse, avant + 1, 'échec de l’IA : appel remboursé'); w.echec = false;
/* ---------- gabarit_ia ---------- */
const local = { longueur_cm: 400, largeur_cm: 300, hauteur_cm: 250, surface_m2: 12 };
w.sortie = { forme: 'rectangle', longueur_cm: 90, largeur_cm: 50, hauteur_cm: 150, confiance: 'haute', justification: 'Taille courante.' };
r = await handle(req({ mode: 'gabarit_ia', type_ouvrage: 'Échangeur thermique', libelle: 'Échangeur 300 kW', lot_nom: 'CVC', local, degagement_cm: 60, typiques: { L: 80, l: 45 } }), d);
eq(r.status, 401, 'gabarit_ia sans jeton : refusé');
r = await handle(req({ mode: 'gabarit_ia', type_ouvrage: 'Échangeur thermique', libelle: 'Échangeur 300 kW', lot_nom: 'CVC', local, degagement_cm: 60, typiques: { L: 80, l: 45 }, consigne: 'deux plaques' }, 'tS'), d); j = await r.json();
eq(r.status, 200, 'gabarit_ia accepté'); eq([j.data.longueur_cm, j.data.largeur_cm, j.data.ajuste], [90, 50, false], 'dimensions renvoyées');
eq(j.data.confiance, 'faible', 'jamais « haute » sans fiche'); eq(w.dernier.tool_choice.name, 'proposer_gabarit', 'outil imposé');
const msg = JSON.stringify(w.dernier.messages); eq(/Échangeur 300 kW/.test(msg) && /longueur_cm.{1,4}400/.test(msg) && /deux plaques/.test(msg), true, 'libellé, local et description envoyés');
w.sortie = { forme: 'rectangle', longueur_cm: 600, largeur_cm: 300, hauteur_cm: 150, confiance: 'moyenne', justification: 'Grand équipement.' };
r = await handle(req({ mode: 'gabarit_ia', type_ouvrage: 'x', libelle: 'y', local, degagement_cm: 60 }, 'tS'), d); j = await r.json();
eq(j.data.ajuste, true, 'trop grand : ramené dans le local'); eq(j.data.longueur_cm <= 280 && j.data.largeur_cm <= 180, true, 'emprise <= local moins les dégagements'); eq(Math.round(j.data.longueur_cm / j.data.largeur_cm * 100), 200, 'proportions gardées');
w.sortie = { forme: 'cercle', longueur_cm: 70, largeur_cm: 50, hauteur_cm: 170, confiance: 'faible', justification: 'Ballon.' };
r = await handle(req({ mode: 'gabarit_ia', type_ouvrage: 'Ballon', libelle: 'Ballon', local, degagement_cm: 60 }, 'tS'), d); j = await r.json();
eq([j.data.forme, j.data.longueur_cm, j.data.largeur_cm], ['cercle', 50, 50], 'cercle : diamètre unique');
r = await handle(req({ mode: 'gabarit_ia', type_ouvrage: 'x', libelle: 'y', local: {} }, 'tS'), d); eq(r.status, 400, 'sans dimensions du local : refusé');
w.sortie = { forme: 'rectangle', longueur_cm: 'abc', largeur_cm: 50, justification: 'x' };
r = await handle(req({ mode: 'gabarit_ia', type_ouvrage: 'x', libelle: 'y', local }, 'tS'), d); eq(r.status, 502, 'dimensions illisibles : erreur');
console.log('ouvrage-devis-ia : ' + (n - ko) + '/' + n + ' ok'); if (ko) process.exit(1);
