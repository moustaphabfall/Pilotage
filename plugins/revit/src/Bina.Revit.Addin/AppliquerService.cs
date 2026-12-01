using System;
using System.Collections.Generic;
using System.Linq;
using System.Windows.Forms;
using TaskDialog = Autodesk.Revit.UI.TaskDialog;
using View = Autodesk.Revit.DB.View;
using Autodesk.Revit.DB;
using Autodesk.Revit.UI;
using Bina.Revit.Core;

namespace Bina.Revit
{
    public class RapportApplication
    {
        public bool Annule;          /* l'utilisateur a refusé dans la fenêtre de confirmation, ou rien n'était à écrire */
        public string Message;       /* explication si rien n'a été écrit */
        public int Ecrits;
        public int Elements;
        public List<string> Problemes = new List<string>();
    }

    /* Écrit les résultats de Bina dans des paramètres partagés réservés Bina_… : confirmation obligatoire, UNE transaction annulable,
       jamais un paramètre d'origine de Revit. Utilisé par le bouton « fichier » et par le pont de la fenêtre Bina. */
    public static class AppliquerService
    {
        public static RapportApplication Executer(UIApplication uiapp, DocResultats resultats, IList<string> avertissements)
        {
            var rap = new RapportApplication();
            Document doc = uiapp.ActiveUIDocument.Document;
            var elementsTrouves = new Dictionary<string, Element>(StringComparer.Ordinal);
            var categories = new Dictionary<string, Category>(StringComparer.Ordinal);
            PlanApplication plan = ApplicationResultats.Construire(resultats, uid =>
            {
                Element e = null;
                try { e = doc.GetElement(uid); } catch (Exception) { }
                if (e == null) return null;
                elementsTrouves[uid] = e;
                string cat = e.Category != null ? e.Category.Name : "";
                if (e.Category != null && !categories.ContainsKey(cat)) categories[cat] = e.Category;
                var c = new CibleElement { Etiquette = Etiquette(e), Categorie = cat };
                if (doc.IsWorkshared)
                {
                    try
                    {
                        CheckoutStatus st = WorksharingUtils.GetCheckoutStatus(doc, e.Id);
                        if (st == CheckoutStatus.OwnedByOtherUser) { c.Verrouille = true; c.RaisonVerrou = "verrouillé par un autre utilisateur (travail partagé)"; }
                    }
                    catch (Exception) { }
                }
                return c;
            });
            foreach (var p in plan.Problemes) rap.Problemes.Add((p.Etiquette ?? p.Uid) + " : " + p.Raison);
            if (plan.Ecritures.Count == 0) { rap.Annule = true; rap.Message = "Rien à écrire."; return rap; }

            string texte = plan.Texte() + (avertissements != null && avertissements.Count > 0 ? "\nÀ savoir :\n" + string.Join("\n", avertissements.Select(a => "  - " + a)) + "\n" : "");
            using (var f = new ApercuForm("Bina : appliquer les résultats", texte, "Écrire dans le modèle"))
                if (f.ShowDialog() != DialogResult.OK) { rap.Annule = true; rap.Message = "Annulé dans Revit : rien n'a été écrit."; return rap; }

            var echecs = new List<string>();
            using (var pp = new ParametresPartages(uiapp.Application, doc))
            using (var tr = new Transaction(doc, "Bina : appliquer les résultats"))
            {
                tr.Start();
                try
                {
                    foreach (var p in plan.Parametres.Values)
                    {
                        if (!plan.Ecritures.Any(x => x.Parametre == p.Nom)) continue;
                        pp.Assurer(p.Nom, p.Nombre, p.Categories.Where(c => categories.ContainsKey(c)).Select(c => categories[c]).ToList());
                    }
                    foreach (var w in plan.Ecritures)
                    {
                        string erreur = Ecrire(elementsTrouves[w.Uid], w);
                        if (erreur == null) rap.Ecrits++; else echecs.Add(w.Etiquette + " [" + w.Parametre + "] : " + erreur);
                    }
                    if (rap.Ecrits == 0) { tr.RollBack(); rap.Annule = true; rap.Message = "Aucune valeur n'a pu être écrite. Rien n'a été modifié."; rap.Problemes.AddRange(echecs); return rap; }
                    tr.Commit();
                }
                catch (Exception)
                {
                    if (tr.GetStatus() == TransactionStatus.Started) tr.RollBack();
                    throw;
                }
            }
            rap.Problemes.AddRange(echecs);
            rap.Elements = plan.NbElements;
            return rap;
        }

        static string Etiquette(Element e)
        {
            string n; try { n = e.Name; } catch (Exception) { n = "?"; }
            string cat = e.Category != null ? e.Category.Name : "";
            return (cat.Length > 0 ? cat + " · " : "") + n + " [" + e.Id + "]";
        }

        /* Rend null si tout va bien, sinon la raison. Refuse tout paramètre qui n'est pas un paramètre partagé réservé Bina_. */
        static string Ecrire(Element e, EcritureApercu w)
        {
            if (!w.Parametre.StartsWith(ContratResultats.Prefixe, StringComparison.Ordinal)) return "nom non réservé, refusé";
            Parameter p = e.LookupParameter(w.Parametre);
            if (p == null) return "paramètre non disponible pour cette catégorie";
            if (!p.IsShared || p.Definition == null || !p.Definition.Name.StartsWith(ContratResultats.Prefixe, StringComparison.Ordinal)) return "ce n'est pas un paramètre Bina, refusé";
            if (p.IsReadOnly) return "paramètre en lecture seule";
            try
            {
                bool ok;
                if (w.Valeur is double && p.StorageType == StorageType.Double) ok = p.Set((double)w.Valeur);
                else if (w.Valeur is string && p.StorageType == StorageType.String) ok = p.Set((string)w.Valeur);
                else return "type de paramètre différent de la valeur";
                return ok ? null : "Revit a refusé la valeur";
            }
            catch (Exception ex) { return ex.Message; }
        }
    }
}
