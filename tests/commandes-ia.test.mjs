/* Commandes proposées par l'IA pour une « demande » : serveur (outil proposer_commandes, schéma strict, Claude simulé) et module client CommandesIA (validation, doublons, plafond, exécution, annulation).
   Aucun réseau, aucune base. Lancer : node --experimental-strip-types tests/commandes-ia.test.mjs */
import { handle, nettoyerCommandes, COMMANDES } from '../supabase/fiche-ia.ts';
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
let n = 0, ko = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { ko++; console.log('ECHEC', m, 'attendu', JSON.stringify(b), 'recu', JSON.stringify(a)); } };
const vrai = (c, m) => eq(!!c, true, m);
/* ---------- module client, lu dans index.html ---------- */
const h = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'index.html'), 'utf8');
const i0 = h.indexOf('<script id="commandesIaJs">'), j0 = h.indexOf('</script>', i0);
globalThis.window = globalThis; new Function(h.slice(i0 + '<script id="commandesIaJs">'.length, j0))();
const CI = globalThis.CommandesIA;
const LOTS = [{ id: 'l1', nom: 'Gros œuvre' }, { id: 'l2', nom: 'Électricité' }], TYPES = [{ id: 'TS1', nom: 'Poteaux & structures verticales' }, { id: 'TS2', nom: 'Poutres & éléments horizontaux' }];
const mkState = () => ({ niveaux: ['RDC', 'L2', 'R+1'], nextNum: 1, tasks: [{ id: 'T-900', quoi: 'Dalle', niveau: 'RDC' }] });
const ctxDe = (S) => CI.contexte(S, LOTS, TYPES);
const mkEnv = (S, over) => Object.assign({ state: S, nextTaskId: () => { const id = 'T-' + String(S.nextNum).padStart(3, '0'); S.nextNum++; return id; }, taskBase: (id, quoi, niveau, extra) => Object.assign({ id, quoi, niveau, historique: [] }, extra), persist: () => { S.persisted = (S.persisted || 0) + 1; }, peut: true, lots: LOTS, types: TYPES, lot: 'IA-1', demande: 'test', date: '2026-12-10' }, over || {});

/* --- commandes valides --- */
let S = mkState(), V = CI.valider([{ action: 'creer_ouvrage', nom: 'Poteau', type: 'Poteaux', niveau: 'l2', lot: 'gros oeuvre', nombre: 3 }], ctxDe(S));
eq(V.lignes.length, 1, 'une ligne'); vrai(V.lignes[0].ok, 'commande valide'); eq(V.nItems, 3, '3 ouvrages prévus');
eq(V.lignes[0].items.map((x) => x.nom), ['Poteau 1', 'Poteau 2', 'Poteau 3'], 'noms numérotés');
eq([V.lignes[0].items[0].niveau, V.lignes[0].items[0].lotId, V.lignes[0].items[0].typeId], ['L2', 'l1', 'TS1'], 'niveau, lot et type résolus sur les valeurs du projet');
vrai(/Créer 3 ouvrages/.test(V.lignes[0].texte) && /niveau L2/.test(V.lignes[0].texte), 'libellé lisible');
V = CI.valider([{ action: 'creer_ouvrage', nom: 'Poutre' }], ctxDe(S)); eq(V.lignes[0].items[0].nom, 'Poutre', 'un seul : pas de numéro'); eq(V.lignes[0].items[0].niveau, '', 'niveau absent accepté');
V = CI.valider([{ action: 'creer_ouvrage', nom: 'Voile', type: 'Voiles inventés', quantite: 12.5, unite: 'm2', parametres: { epaisseur_cm: 20, porteur: true, matiere: 'béton' } }], ctxDe(S));
vrai(V.lignes[0].ok, 'type inconnu accepté comme libellé'); eq(V.lignes[0].items[0].typeId, null, 'type non rattaché'); vrai(V.lignes[0].avert.some((a) => /non reconnu/.test(a)), 'type non reconnu signalé');

/* --- commandes invalides : refusées avec la raison, jamais devinées --- */
const refus = (c, re, m) => { const v = CI.valider([c], ctxDe(S)); eq(v.lignes[0].ok, false, m + ' : refusée'); vrai(re.test(v.lignes[0].raison), m + ' : raison « ' + v.lignes[0].raison + ' »'); eq(v.nItems, 0, m + ' : rien de prévu'); };
refus({ action: 'supprimer_projet', nom: 'x' }, /commande inconnue/, 'action inconnue');
refus({ action: 'constructor', nom: 'x' }, /commande inconnue/, 'action héritée du prototype');
refus({ action: 'creer_ouvrage' }, /nom manquant/, 'nom manquant');
refus({ action: 'creer_ouvrage', nom: 'P', niveau: 'L9' }, /niveau « L9 » inconnu/, 'niveau inconnu');
refus({ action: 'creer_ouvrage', nom: 'P', lot: 'Plomberie' }, /lot « Plomberie » inconnu/, 'lot inconnu');
refus({ action: 'creer_ouvrage', nom: 'P', nombre: 0 }, /nombre hors limites/, 'nombre nul');
refus({ action: 'creer_ouvrage', nom: 'P', nombre: 51 }, /nombre hors limites/, 'nombre trop grand');
refus({ action: 'creer_ouvrage', nom: 'P', nombre: 2.5 }, /nombre hors limites/, 'nombre non entier');
refus({ action: 'creer_ouvrage', nom: 'P', quantite: -3 }, /quantité illisible/, 'quantité négative');
refus({ action: 'creer_ouvrage', nom: 'P', quantite: 'beaucoup' }, /quantité illisible/, 'quantité texte');
refus({ action: 'creer_ouvrage', nom: 'P', parametres: { a: { b: 1 } } }, /illisible/, 'paramètre objet');
refus({ action: 'creer_ouvrage', nom: 'P', script: 'alert(1)' }, /champ inconnu/, 'champ hors schéma');
refus('creer_ouvrage', /illisible/, 'commande texte'); refus(null, /illisible/, 'commande nulle'); refus([1], /illisible/, 'commande tableau');
V = CI.valider([{ action: 'creer_ouvrage', nom: '<img src=x onerror=alert(1)>Poteau\u0000' }], ctxDe(S)); eq(V.lignes[0].items[0].nom, 'img src=x onerror=alert(1) Poteau', 'balises et caractères de contrôle retirés (texte jamais interprété)');

/* --- doublons --- */
S = mkState(); S.tasks.push({ id: 'T-901', quoi: 'Poteau 1', niveau: 'L2', typeStructureId: 'TS1' });
V = CI.valider([{ action: 'creer_ouvrage', nom: 'Poteau', type: 'Poteaux', niveau: 'L2', nombre: 3 }], ctxDe(S));
eq(V.lignes[0].items.map((x) => x.nom), ['Poteau 2', 'Poteau 3'], 'doublon avec un ouvrage existant ignoré'); eq(V.lignes[0].doublons, ['Poteau 1'], 'doublon signalé'); vrai(V.lignes[0].avert.some((a) => /doublon/.test(a)), 'avertissement doublon');
V = CI.valider([{ action: 'creer_ouvrage', nom: 'Dalle', niveau: 'RDC' }], ctxDe(S)); eq(V.lignes[0].ok, false, 'tout en doublon : refusée'); vrai(/doublon/.test(V.lignes[0].raison), 'raison doublon');
V = CI.valider([{ action: 'creer_ouvrage', nom: 'Dalle', niveau: 'R+1' }, { action: 'creer_ouvrage', nom: 'dalle', niveau: 'r+1' }], ctxDe(S)); eq([V.lignes[0].ok, V.lignes[1].ok], [true, false], 'doublon dans la même liste (casse et accents ignorés)');
V = CI.valider([{ action: 'creer_ouvrage', nom: 'Dalle', niveau: 'L2' }], ctxDe(S)); vrai(V.lignes[0].ok, 'même nom sur un autre niveau : pas un doublon');

/* --- plafond --- */
S = mkState(); const longue = []; for (let i = 0; i < 230; i++) longue.push({ action: 'creer_ouvrage', nom: 'Ouvrage ' + i });
V = CI.valider(longue, ctxDe(S)); eq(V.lignes.filter((l) => l.ok).length, 200, 'plafond : 200 commandes acceptées'); eq(V.lignes.filter((l) => !l.ok).length, 30, 'plafond : les autres refusées'); vrai(/plafond/.test(V.lignes[250 > 229 ? 229 : 229].raison), 'raison plafond'); eq(V.nItems, 200, 'plafond : 200 ouvrages au plus');
V = CI.valider([{ action: 'creer_ouvrage', nom: 'A', nombre: 50 }, { action: 'creer_ouvrage', nom: 'B', nombre: 50 }, { action: 'creer_ouvrage', nom: 'C', nombre: 50 }, { action: 'creer_ouvrage', nom: 'D', nombre: 50 }, { action: 'creer_ouvrage', nom: 'E', nombre: 10 }], ctxDe(S));
eq(V.nItems, 200, 'plafond en ouvrages : 200'); eq(V.lignes[4].ok, false, 'au-delà du plafond en ouvrages : refusée'); vrai(/plafond/.test(V.lignes[4].raison), 'raison plafond ouvrages');
eq(CI.lire({ commandes: new Array(500).fill({}) }).commandes.length <= 250, true, 'lecture bornée');

/* --- exécution : seulement ce qui est coché, avec les fonctions existantes, bilan --- */
S = mkState(); const cmds = [{ action: 'creer_ouvrage', nom: 'Poteau', type: 'Poteaux', niveau: 'L2', lot: 'Gros œuvre', nombre: 3, quantite: 3, unite: 'u' }, { action: 'creer_ouvrage', nom: 'Poutre', niveau: 'L9' }, { action: 'creer_ouvrage', nom: 'Mur', niveau: 'RDC' }, { action: 'detruire', nom: 'x' }];
const avant = JSON.stringify(S.tasks);
let B = CI.executer(cmds, { 0: true, 1: true, 2: false, 3: true }, mkEnv(S));
eq(B.crees.map((x) => x.nom), ['Poteau 1', 'Poteau 2', 'Poteau 3'], '3 ouvrages créés'); eq(B.refuses.length, 2, '2 refusées (niveau inconnu, commande inconnue)'); eq(S.tasks.length, 4, 'état : 3 ajoutés, « Mur » décoché non créé');
eq(S.tasks.filter((t) => t.iaStatut === 'a_valider').length, 3, 'créés « à valider »'); eq(S.tasks[1].lotId, 'l1', 'lot'); eq(S.tasks[1].typeStructureId, 'TS1', 'type'); eq(S.tasks[1].iaCree.lot, 'IA-1', 'marque du lot de création'); vrai(/Quantité : 3 u/.test(S.tasks[1].notes), 'quantité gardée en note');
eq(S.persisted, 1, 'enregistré une fois'); eq(JSON.stringify(S.tasks.slice(0, 1)), avant, 'ouvrage existant inchangé');
B = CI.executer(cmds, { 0: true }, mkEnv(S, { lot: 'IA-2' })); eq(B.crees.length, 0, 'second Valider : rien en doublon'); eq(B.refuses.length, 1, 'doublons signalés comme refus'); vrai(/doublon/.test(B.refuses[0].raison), 'raison doublon au second passage'); eq(S.tasks.length, 4, 'état inchangé au second passage');
S = mkState(); B = CI.executer(cmds, null, mkEnv(S, { peut: false })); eq(B.crees.length, 0, 'sans droit : rien créé'); vrai(B.refuses.some((r) => /droits/.test(r.raison)), 'raison droits'); eq(S.tasks.length, 1, 'sans droit : état inchangé');
S = mkState(); B = CI.executer([], null, mkEnv(S)); eq(B.crees.length, 0, 'liste vide : rien'); eq(S.persisted, undefined, 'rien à enregistrer');

/* --- annulation du lot : seulement les ouvrages encore « à valider » --- */
S = mkState(); CI.executer(cmds, { 0: true }, mkEnv(S)); S.tasks[1].iaStatut = 'valide';
let supprimes = []; let R = CI.annulerLot(S, 'IA-1', (ids) => { supprimes = ids; S.tasks = S.tasks.filter((t) => ids.indexOf(t.id) < 0); });
eq(R, { retires: 2, gardes: 1 }, 'annulation : 2 retirés, 1 validé gardé'); eq(S.tasks.length, 2, 'état après annulation'); eq(CI.validerLot(S, 'IA-1', 'd'), 0, 'plus rien à valider');
eq(CI.annulerLot(S, 'AUTRE', () => { throw new Error('ne doit pas être appelé'); }), { retires: 0, gardes: 0 }, 'lot inconnu : rien');

/* --- serveur : nettoyage strict --- */
let nc = nettoyerCommandes([{ action: 'creer_ouvrage', nom: ' Poteau ', niveau: 'L2', nombre: 3, parametres: { 'épaisseur': 20, 'x<y': 1, bad: {} } }, { action: 'rm', nom: 'x' }, { action: 'creer_ouvrage', nom: '' }, 'texte', { action: 'creer_ouvrage', nom: 'A', nombre: 99 }]);
eq(nc.commandes.length, 1, 'serveur : une seule commande valide'); eq(nc.commandes[0].parametres, { 'épaisseur': 20, 'x y': 1 }, 'serveur : paramètres nettoyés (balises retirées), objet refusé'); eq(nc.ignorees.length, 4, 'serveur : 4 ignorées');
eq(nettoyerCommandes(new Array(300).fill({ action: 'creer_ouvrage', nom: 'A' })).commandes.length, COMMANDES.max, 'serveur : plafond'); eq(nettoyerCommandes('pas un tableau').commandes, [], 'serveur : pas un tableau');

/* --- serveur : mode action / demande avec Claude simulé --- */
const ETAT = { projet: { nom: 'Résidence Test' }, niveaux: ['RDC', 'L2'], lotsProjet: [{ id: 'l1', nom: 'Gros œuvre' }], typesStructure: [{ id: 'TS1', nom: 'Poteaux & structures verticales' }], tasks: [{ id: 'T1', quoi: 'Dalle', niveau: 'RDC' }] };
const js = JSON.stringify(ETAT);
const w = { dernier: null, reponse: null, outils: null };
const d = {
  apiKey: 'k',
  fetch: async (url, init) => { w.dernier = JSON.parse(init.body); w.outils = w.dernier.tools.map((t) => t.name); return new Response(JSON.stringify({ content: [{ type: 'tool_use', input: w.reponse }] }), { status: 200 }); },
  getUser: async (t) => (t === 'tM' ? { id: 'uM', email: 'm@x', nom: 'M' } : null), getProfile: async () => ({ role: 'user', approuve: true }), isMember: async () => true,
  consommer: async () => ({ statut: 'accepte', limite: 10, utilise: 1, autorise: true, cree: false }), rembourser: async () => {},
};
const req = (body) => new Request('http://x', { method: 'POST', headers: { Authorization: 'Bearer tM' }, body: JSON.stringify(body) });
const BASE = { mode: 'action', action: 'demande', domaines: ['Technique'], type: 'Ajouter un ouvrage', description: 'Crée 3 poteaux au niveau L2', projet: 'P1', contexte: { projet: { nom: 'Résidence Test' }, niveaux: ETAT.niveaux, lots: ETAT.lotsProjet, types: ETAT.typesStructure, ouvrages: { total: 1, liste: [{ id: 'T1', nom: 'Dalle', niveau: 'RDC' }] } }, perimetre: { batiment: '', niveau: 'Tous les niveaux', lot: 'Tous les lots' } };
w.reponse = { type_reponse: 'texte', texte: 'Je propose de créer 3 poteaux au niveau L2.', donnees_manquantes: [], images_lues: false, commandes: [{ action: 'creer_ouvrage', nom: 'Poteau', type: 'Poteaux & structures verticales', niveau: 'L2', nombre: 3 }, { action: 'formater_disque', nom: 'x' }] };
let r = await handle(req(BASE), d), j = await r.json();
eq(r.status, 200, 'demande : 200'); eq(w.outils, ['proposer_commandes'], 'demande : outil structuré proposer_commandes'); eq(j.data.commandes.length, 1, 'demande : commande valide renvoyée'); eq(j.data.commandes_ignorees.length, 1, 'demande : commande inconnue ignorée et comptée');
eq(j.data.type_reponse, 'texte', 'demande : type de réponse gardé'); const ct = w.dernier.messages[0].content.map((b) => b.text || '').join('\n'); vrai(/Niveaux : RDC ; L2/.test(ct) && /Poteaux & structures verticales/.test(ct), 'demande : contexte (niveaux, types) donné à l’IA'); vrai(/Ouvrages déjà présents/.test(ct), 'demande : ouvrages existants donnés');
vrai(/aucun accès|aucune base/i.test(w.dernier.system), 'consigne : aucun accès en écriture');
w.reponse = { type_reponse: 'texte', texte: '', donnees_manquantes: [], images_lues: false, commandes: [{ action: 'creer_ouvrage', nom: 'Poteau' }] }; r = await handle(req(BASE), d); j = await r.json(); eq(r.status, 200, 'texte vide mais commandes : accepté'); vrai(/relisez/.test(j.data.texte), 'texte de repli');
w.reponse = { type_reponse: 'document', titre: 'Plan', resume: 'Trois poteaux.', sections: [], ecarts: [], actions: [{ action: 'Créer 3 poteaux' }], conclusion: '', donnees_manquantes: [], images_lues: false, commandes: [{ action: 'creer_ouvrage', nom: 'Poteau', nombre: 3 }] }; r = await handle(req(BASE), d); j = await r.json(); eq(j.data.type_reponse, 'document', 'document + commandes'); eq(j.data.commandes.length, 1, 'document : commandes présentes');
w.reponse = { type_reponse: 'texte', texte: 'Un rapport.', donnees_manquantes: [], images_lues: false, commandes: [{ action: 'creer_ouvrage', nom: 'X' }] }; r = await handle(req(Object.assign({}, BASE, { action: 'rapport' })), d); j = await r.json();
eq(w.outils, ['repondre_action'], 'rapport : outil sans commandes'); eq(j.data.commandes, undefined, 'rapport : jamais de commandes (un rapport ne modifie pas le projet)');
w.reponse = { type_reponse: 'texte', texte: 'Pas de création.', donnees_manquantes: [], images_lues: false }; r = await handle(req(BASE), d); j = await r.json(); eq(j.data.commandes, [], 'demande sans commande : liste vide');
/* ======================= v601 : commandes sur la bibliothèque (renseigner, modifier, analyser, supprimer) ======================= */
const { fabrique } = await import('./_fake-dim.mjs');
const TS = [{ id: 'TS1', nom: 'Poteaux & structures verticales' }, { id: 'TS2', nom: 'Poutres & éléments horizontaux' }, { id: 'TS3', nom: 'Semelles & fondations superficielles' }];
const mkB = (over) => {
  const F = fabrique(); const Sb = { niveaux: ['RDC', 'L2', 'L3'], nextNum: 10, persisted: 0, tasks: [
    { id: 'T-001', quoi: 'Poteau P1', niveau: 'L2', typeStructureId: 'TS1', ifcGuid: 'g1', historique: [] }, { id: 'T-002', quoi: 'Poteau P2', niveau: 'L2', typeStructureId: 'TS1', ifcGuid: 'g2', historique: [] },
    { id: 'T-003', quoi: 'Poteau P3', niveau: 'L3', typeStructureId: 'TS1', ifcGuid: 'g3', historique: [] }, { id: 'T-004', quoi: 'Mur', niveau: 'RDC', ifcGuid: 'g4' },
    { id: 'T-005', quoi: 'Poutre IA', niveau: 'L2', typeStructureId: 'TS2', iaCree: { lot: 'IA-0' }, iaStatut: 'a_valider', historique: [] }, { id: 'T-006', quoi: 'Dalle validée', niveau: 'RDC', iaCree: { lot: 'IA-0' }, iaStatut: 'valide' },
    { id: 'T-007', quoi: 'Poteau calculé', niveau: 'L2', typeStructureId: 'TS1', dimPT: { resultats: { ok: 1 } } }] };
  const ad = CI.adaptateur({ DimProps: F.DimProps, DIM_DATA: F.DIM_DATA }, Object.assign({ types: TS, maquette: true, analyser: (niv, jn) => { jn.push({ t: 'param', id: 'T-001', cle: 'dimPT', k: 'b_cm', avant: 30, apres: 40 }); F.DIM_DATA.dimPT(Sb.tasks[0]).b_cm = 40; return { maj: 1, params: 1, ignores: [] }; } }, over || {}));
  return { S: Sb, F, ad, ctx: () => CI.contexte(Sb, LOTS, TS, ad), env: (o) => Object.assign({ state: Sb, adapt: ad, nextTaskId: () => 'T-' + (Sb.nextNum++), persist: () => { Sb.persisted++; }, peut: true, lots: LOTS, types: TS, lot: 'IA-9', date: '2026-12-10', supprimer: (ids) => { Sb.tasks = Sb.tasks.filter((t) => ids.indexOf(t.id) < 0); } }, o || {}) };
};
let B1 = mkB(), c1;
/* --- renseigner_parametres_ouvrage : valide --- */
let Vp = CI.valider([{ action: 'renseigner_parametres_ouvrage', ouvrage: 'T-001', parametres: { b_cm: 40, h_cm: '50,5', forme: 'Rectangulaire', avecFeu: 'oui', classeGlobale: 'c30/37' } }], B1.ctx());
vrai(Vp.lignes[0].ok, 'paramètres : commande valide'); eq(Vp.lignes[0].n, 5, 'paramètres : 5 valeurs prévues'); eq(Vp.nOps, 5, 'paramètres : total d’opérations');
eq(Vp.lignes[0].ops[0].list.map((x) => x.valeur), [40, 50.5, 'rect', true, 'C30/37'], 'valeurs converties (virgule, libellé de choix, oui, casse)');
vrai(/Renseigner 5 paramètres de « Poteau P1 » \(L2\)/.test(Vp.lignes[0].texte), 'libellé lisible');
eq(B1.S.tasks[0].dimPT, undefined, 'valider() n’écrit rien');
const refP = (c, re, m, B) => { const v = CI.valider([c], (B || B1).ctx()); eq(v.lignes[0].ok, false, m + ' : refusée'); vrai(re.test(v.lignes[0].raison), m + ' : raison « ' + v.lignes[0].raison + ' »'); };
refP({ action: 'renseigner_parametres_ouvrage', ouvrage: 'T-999', parametres: { b_cm: 1 } }, /introuvable/, 'ouvrage inconnu');
refP({ action: 'renseigner_parametres_ouvrage', ouvrage: 'Poteau P1', parametres: { zzz: 1 } }, /paramètre « zzz » inconnu/, 'clé inconnue');
refP({ action: 'renseigner_parametres_ouvrage', ouvrage: 'T-001', parametres: { b_cm: 'beaucoup' } }, /illisible/, 'valeur texte pour un nombre');
refP({ action: 'renseigner_parametres_ouvrage', ouvrage: 'T-001', parametres: { b_cm: -5 } }, /négatif/, 'dimension négative');
refP({ action: 'renseigner_parametres_ouvrage', ouvrage: 'T-001', parametres: { classeGlobale: 'C99/99' } }, /hors des choix/, 'choix inconnu');
refP({ action: 'renseigner_parametres_ouvrage', ouvrage: 'T-001', parametres: { avecFeu: 'peut-être' } }, /oui ou non/, 'oui/non illisible');
refP({ action: 'renseigner_parametres_ouvrage', ouvrage: 'T-001', parametres: { notes: 'x' } }, /n’est pas modifiable/, 'champ en lecture seule');
refP({ action: 'renseigner_parametres_ouvrage', ouvrage: 'T-001', parametres: { b_cm: { a: 1 } } }, /illisible/, 'valeur objet');
refP({ action: 'renseigner_parametres_ouvrage', ouvrage: 'T-001', parametres: {} }, /aucun paramètre/, 'aucun paramètre');
refP({ action: 'renseigner_parametres_ouvrage', ouvrage: 'T-001' }, /manquants/, 'paramètres absents');
refP({ action: 'renseigner_parametres_ouvrage', ouvrage: 'T-007', parametres: { b_cm: 20 } }, /déjà calculé/, 'ouvrage déjà calculé');
refP({ action: 'renseigner_parametres_ouvrage', ouvrage: 'T-004', parametres: { b_cm: 20 } }, /pas de module/, 'ouvrage sans module');
refP({ action: 'renseigner_parametres_ouvrage', ouvrage: 'T-001', module: 'dimPC', parametres: { b_cm: 20 } }, /ne correspond pas/, 'module qui n’est pas celui de l’ouvrage');
refP({ action: 'renseigner_parametres_ouvrage', ouvrage: 'T-001', parametres: { b_cm: 20 }, extra: 1 }, /champ inconnu/, 'champ inconnu dans la commande');
V = CI.valider([{ action: 'renseigner_parametres_ouvrage', ouvrage: 'Poteau P1', parametres: { b_cm: 20 } }], B1.ctx()); vrai(V.lignes[0].ok, 'ouvrage désigné par son nom exact : accepté');
{ const Bm = mkB(); Bm.S.tasks.push({ id: 'T-020', quoi: 'Poteau P1', niveau: 'L3', typeStructureId: 'TS1' }); const v = CI.valider([{ action: 'renseigner_parametres_ouvrage', ouvrage: 'Poteau P1', parametres: { b_cm: 20 } }], Bm.ctx()); vrai(/plusieurs ouvrages/.test(v.lignes[0].raison), 'nom ambigu : refusé'); const v2 = CI.valider([{ action: 'renseigner_parametres_ouvrage', ouvrage: 'Poteau P1', ouvrage_niveau: 'L3', parametres: { b_cm: 20 } }], Bm.ctx()); eq(v2.lignes[0].ops[0].id, 'T-020', 'niveau lève l’ambiguïté'); }
{ const Bn = mkB(); delete Bn.S.tasks[0].typeStructureId; const v = CI.valider([{ action: 'renseigner_parametres_ouvrage', ouvrage: 'T-001', module: 'dimPT', parametres: { b_cm: 20 } }], Bn.ctx()); vrai(v.lignes[0].ok, 'ouvrage sans type + module : accepté'); eq(v.lignes[0].ops[0].ajoutType, 'TS1', 'le type d’ouvrage du module sera posé'); }
V = CI.valider([{ action: 'renseigner_parametres_ouvrage', ouvrage: 'T-001', parametres: { b_cm: 40 } }, { action: 'renseigner_parametres_ouvrage', ouvrage: 'T-001', parametres: { b_cm: 40, h_cm: 45 } }], B1.ctx());
eq(V.lignes[1].n, 1, 'même clé dans deux commandes : seul h_cm reste'); vrai(V.lignes[1].avert.some((a) => /déjà prévu/.test(a)), 'doublon de paramètre signalé');
/* --- exécution : rien avant, écriture par les accès des modules, journal --- */
B1 = mkB(); const avantS = JSON.stringify(B1.S.tasks);
c1 = [{ action: 'renseigner_parametres_ouvrage', ouvrage: 'T-001', parametres: { b_cm: 45, h_cm: 60 } }, { action: 'renseigner_parametres_ouvrage', ouvrage: 'T-002', parametres: { b_cm: 45 } }, { action: 'renseigner_parametres_ouvrage', ouvrage: 'T-003', parametres: { b_cm: 45 } }];
CI.valider(c1, B1.ctx()); eq(JSON.stringify(B1.S.tasks), avantS, 'valider : état intact');
let Bl = CI.executer(c1, { 0: true, 1: true, 2: false }, B1.env());
eq(Bl.params.map((x) => [x.id, x.n]), [['T-001', 2], ['T-002', 1]], 'bilan : paramètres écrits sur les ouvrages cochés'); eq(B1.S.tasks[0].dimPT.b_cm, 45, 'valeur écrite dans le module (DIM_DATA)'); eq(B1.S.tasks[0].dimPT.h_cm, 60, 'deuxième valeur'); eq(B1.S.tasks[2].dimPT, undefined, 'ouvrage décoché : intact');
eq(B1.S.tasks[0].propsOrig['dimPT.b_cm'], 'ia', 'origine « ia » notée'); eq(Bl.journal.length, 3, 'journal : 3 écritures'); eq(B1.S.persisted, 1, 'enregistré une fois');
vrai(B1.S.tasks[0].historique.some((h) => /Paramètres \(IA\)/.test(h.champ)), 'historique de l’ouvrage');
const Bl2 = CI.executer(c1, { 0: true }, B1.env()); eq(Bl2.params.length, 0, 'second Valider : rien de nouveau'); vrai(/rien à changer/.test(Bl2.refuses[0].raison), 'raison : déjà renseignées');
{ const Bx = mkB(); const b = CI.executer(c1, null, Bx.env({ peut: false })); eq(b.params.length, 0, 'sans droit : rien écrit'); vrai(b.refuses.some((r) => /droits/.test(r.raison)), 'raison droits'); eq(Bx.S.tasks[0].dimPT, undefined, 'sans droit : état intact'); }
/* annulation : défait seulement ce que l'IA a écrit et que l'utilisateur n'a pas changé depuis */
B1.S.tasks[1].dimPT.b_cm = 99;
let An = CI.annulerLot(B1.S, 'IA-9', null, Bl.journal, { adapt: B1.ad });
eq(An.restaures, 2, 'annulation : 2 valeurs rétablies'); eq(An.restaures_gardes, 1, 'annulation : 1 valeur gardée (modifiée depuis)'); eq(B1.S.tasks[0].dimPT.b_cm, 30, 'T-001 rétabli'); eq(B1.S.tasks[1].dimPT.b_cm, 99, 'T-002 : le changement de l’utilisateur est gardé'); eq(B1.S.tasks[0].propsOrig['dimPT.b_cm'], undefined, 'origine « ia » retirée');
/* --- modifier_ouvrage --- */
B1 = mkB();
V = CI.valider([{ action: 'modifier_ouvrage', ouvrage: 'T-004', nom: 'Mur porteur', lot: 'Gros œuvre', quantite: 12.5, unite: 'm2' }], B1.ctx()); vrai(V.lignes[0].ok, 'modifier : valide'); vrai(/Modifier « Mur »/.test(V.lignes[0].texte) && /nom → Mur porteur/.test(V.lignes[0].texte), 'modifier : libellé');
const refM = (c, re, m) => refP(c, re, m, B1);
refM({ action: 'modifier_ouvrage', ouvrage: 'T-004' }, /aucun changement/, 'modifier sans changement'); refM({ action: 'modifier_ouvrage', ouvrage: 'T-004', niveau: 'L9' }, /niveau « L9 » inconnu/, 'modifier : niveau inconnu');
refM({ action: 'modifier_ouvrage', ouvrage: 'T-004', lot: 'Plomberie' }, /lot « Plomberie » inconnu/, 'modifier : lot inconnu'); refM({ action: 'modifier_ouvrage', ouvrage: 'T-001', niveau: 'L3' }, /lié à la maquette/, 'modifier : niveau d’un ouvrage de la maquette'); refM({ action: 'modifier_ouvrage', ouvrage: 'T-004', quantite: -2 }, /quantité illisible/, 'modifier : quantité négative');
refM({ action: 'modifier_ouvrage', ouvrage: 'T-006', nom: 'Dalle validée' }, /aucun changement/, 'modifier : même nom');
B1.S.tasks.push({ id: 'T-030', quoi: 'Chape', niveau: 'RDC' }); refM({ action: 'modifier_ouvrage', ouvrage: 'T-030', nom: 'Dalle validée' }, /doublon/, 'modifier : nom déjà pris (même niveau, même type)');
Bl = CI.executer([{ action: 'modifier_ouvrage', ouvrage: 'T-030', nom: 'Chape fine', lot: 'Gros œuvre', niveau: 'L2', quantite: 20, unite: 'm2' }], null, B1.env());
const t30 = B1.S.tasks.find((t) => t.id === 'T-030'); eq([t30.quoi, t30.niveau, t30.lotId], ['Chape fine', 'L2', 'l1'], 'modifié : nom, niveau, lot'); vrai(/Quantité : 20 m2/.test(t30.notes), 'quantité en notes'); eq(Bl.modifs.length, 1, 'bilan : 1 modification'); vrai(Bl.journal.length >= 4, 'journal des champs');
An = CI.annulerLot(B1.S, 'IA-9', null, Bl.journal, { adapt: B1.ad }); eq([t30.quoi, t30.niveau, t30.lotId, t30.notes], ['Chape', 'RDC', undefined, undefined], 'annulation : champs rétablis');
/* --- lancer_analyse_maquette --- */
B1 = mkB();
V = CI.valider([{ action: 'lancer_analyse_maquette', niveau: 'l2' }, { action: 'lancer_analyse_maquette', niveau: 'L2' }], B1.ctx()); vrai(V.lignes[0].ok && /niveau L2/.test(V.lignes[0].texte), 'analyse : valide, niveau résolu'); eq(V.lignes[1].ok, false, 'analyse : doublon refusé');
V = CI.valider([{ action: 'lancer_analyse_maquette', niveau: 'L9' }, { action: 'lancer_analyse_maquette', nom: 'x' }], B1.ctx()); vrai(/niveau « L9 » inconnu/.test(V.lignes[0].raison), 'analyse : niveau inconnu'); vrai(/champ inconnu/.test(V.lignes[1].raison), 'analyse : champ inconnu');
V = CI.valider([{ action: 'lancer_analyse_maquette' }], mkB({ maquette: false }).ctx()); vrai(/aucune maquette/.test(V.lignes[0].raison), 'analyse : sans maquette refusée');
Bl = CI.executer([{ action: 'lancer_analyse_maquette', niveau: 'L2' }], null, B1.env()); eq(Bl.analyse.maj, 1, 'analyse exécutée après Valider'); eq(Bl.journal.length, 1, 'analyse : journal'); eq(B1.S.tasks[0].dimPT.b_cm, 40, 'analyse : valeur écrite');
An = CI.annulerLot(B1.S, 'IA-9', null, Bl.journal, { adapt: B1.ad }); eq(B1.S.tasks[0].dimPT.b_cm, 30, 'analyse : annulée');
/* --- supprimer_ouvrage : seulement « à valider » créé par l'IA --- */
B1 = mkB();
V = CI.valider([{ action: 'supprimer_ouvrage', ouvrage: 'T-005' }, { action: 'supprimer_ouvrage', ouvrage: 'T-006' }, { action: 'supprimer_ouvrage', ouvrage: 'T-004' }, { action: 'supprimer_ouvrage', ouvrage: 'T-005' }], B1.ctx());
eq(V.lignes.map((l) => l.ok), [true, false, false, false], 'supprimer : seul l’ouvrage IA « à valider » (une seule fois)'); vrai(/seul un ouvrage créé par l’IA/.test(V.lignes[1].raison), 'supprimer : raison');
Bl = CI.executer([{ action: 'supprimer_ouvrage', ouvrage: 'T-005' }, { action: 'supprimer_ouvrage', ouvrage: 'T-006' }], null, B1.env()); eq(Bl.supprimes.length, 1, 'supprimé 1'); eq(B1.S.tasks.some((t) => t.id === 'T-005'), false, 'T-005 retiré'); eq(B1.S.tasks.some((t) => t.id === 'T-006'), true, 'T-006 (validé) gardé');
An = CI.annulerLot(B1.S, 'IA-9', null, Bl.journal, { adapt: B1.ad }); eq(B1.S.tasks.some((t) => t.id === 'T-005'), true, 'annulation : l’ouvrage supprimé revient');
/* --- mélange et plafond --- */
V = CI.valider([{ action: 'creer_ouvrage', nom: 'Poteau', niveau: 'L2', nombre: 2 }, { action: 'renseigner_parametres_ouvrage', ouvrage: 'T-001', parametres: { b_cm: 45 } }, { action: 'detruire_tout' }, { action: 'supprimer_ouvrage', ouvrage: 'T-005' }], B1.ctx());
eq([V.nItems, V.nOps, V.nRefusees], [2, 2, 1], 'mélange : 2 créés, 2 opérations, 1 refusée');
{ const v = CI.valider(new Array(205).fill(0).map((_, i) => ({ action: 'creer_ouvrage', nom: 'N' + i })), B1.ctx()); vrai(v.lignes[200].raison && /plafond/.test(v.lignes[200].raison), 'plafond de 200 commandes'); }
/* --- serveur : nettoyage des nouvelles commandes --- */
nc = nettoyerCommandes([{ action: 'renseigner_parametres_ouvrage', ouvrage: ' T-001 ', parametres: { b_cm: 45, 'x<y': 'z', bad: {} }, module: 'dimPT' }, { action: 'renseigner_parametres_ouvrage', ouvrage: 'T-1' }, { action: 'renseigner_parametres_ouvrage', parametres: { a: 1 } }, { action: 'modifier_ouvrage', ouvrage: 'T-1', nom: 'N', quantite: 3, unite: 'm' }, { action: 'modifier_ouvrage', ouvrage: 'T-1' }, { action: 'lancer_analyse_maquette', niveau: 'L2' }, { action: 'supprimer_ouvrage', ouvrage: 'T-5' }, { action: 'supprimer_ouvrage' }, { action: 'modifier_ouvrage', ouvrage: 'T-1', quantite: -1 }]);
eq(nc.commandes.map((c) => c.action), ['renseigner_parametres_ouvrage', 'modifier_ouvrage', 'lancer_analyse_maquette', 'supprimer_ouvrage'], 'serveur : 4 commandes valides gardées'); eq(nc.commandes[0].parametres, { b_cm: 45, 'x y': 'z' }, 'serveur : paramètres nettoyés'); eq(nc.commandes[0].ouvrage, 'T-001', 'serveur : identifiant nettoyé'); eq(nc.ignorees.length, 5, 'serveur : 5 ignorées');

console.log(n + ' vérifications, ' + ko + ' échec(s)'); process.exit(ko ? 1 : 0);
