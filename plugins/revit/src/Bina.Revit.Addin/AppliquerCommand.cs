using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Windows.Forms;
using Autodesk.Revit.Attributes;
using Autodesk.Revit.DB;
using Autodesk.Revit.UI;
using Bina.Revit.Core;

namespace Bina.Revit
{
    /* Bouton « Appliquer les résultats de Bina » : lit le fichier bina-revit-resultats, crée si besoin des paramètres partagés réservés Bina_…,
       et les écrit sur les éléments en UNE transaction annulable (Ctrl+Z). Ne modifie jamais un paramètre d'origine de Revit. */
    [Transaction(TransactionMode.Manual)]
    public class AppliquerCommand : IExternalCommand
    {
        public Result Execute(ExternalCommandData data, ref string message, ElementSet elements)
        {
            try
            {
                UIApplication uiapp = data.Application;
                Document doc = uiapp.ActiveUIDocument.Document;
                string chemin;
                using (var dlg = new OpenFileDialog { Filter = "Résultats Bina (*.json)|*.json", Title = "Appliquer les résultats de Bina" })
                {
                    if (dlg.ShowDialog() != DialogResult.OK) return Result.Cancelled;
                    chemin = dlg.FileName;
                }
                FileInfo fi = new FileInfo(chemin);
                if (fi.Length > 60L * 1024 * 1024) { TaskDialog.Show("Bina", "Fichier trop gros (plus de 60 Mo). Rien n'a été modifié."); return Result.Cancelled; }
                LectureResultats lec = ResultatsLecture.Lire(File.ReadAllText(chemin, Encoding.UTF8));
                if (!lec.Ok)
                {
                    TaskDialog.Show("Bina", "Ce fichier ne peut pas être utilisé. Rien n'a été modifié dans le modèle.\n\n" + string.Join("\n", lec.Erreurs.Take(15)) + (lec.Erreurs.Count > 15 ? "\n… et " + (lec.Erreurs.Count - 15) + " autres." : ""));
                    return Result.Cancelled;
                }

                var elementsTrouves = new Dictionary<string, Element>(StringComparer.Ordinal);
                var categories = new Dictionary<string, Category>(StringComparer.Ordinal);
                PlanApplication plan = ApplicationResultats.Construire(lec.Doc, uid =>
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
                if (plan.Ecritures.Count == 0)
                {
                    TaskDialog.Show("Bina", "Rien à écrire.\n\n" + plan.Texte());
                    return Result.Cancelled;
                }

                string texte = plan.Texte() + (lec.Avertissements.Count > 0 ? "\nÀ savoir :\n" + string.Join("\n", lec.Avertissements.Select(a => "  - " + a)) + "\n" : "");
                using (var f = new ApercuForm("Bina : appliquer les résultats", texte, "Écrire dans le modèle"))
                    if (f.ShowDialog() != DialogResult.OK) return Result.Cancelled;

                var ecrits = 0; var echecs = new List<string>();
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
                            Element e = elementsTrouves[w.Uid];
                            string erreur = Ecrire(e, w);
                            if (erreur == null) ecrits++; else echecs.Add(w.Etiquette + " [" + w.Parametre + "] : " + erreur);
                        }
                        if (ecrits == 0) { tr.RollBack(); TaskDialog.Show("Bina", "Aucune valeur n'a pu être écrite. Rien n'a été modifié.\n\n" + string.Join("\n", echecs.Take(15))); return Result.Cancelled; }
                        tr.Commit();
                    }
                    catch (Exception)
                    {
                        if (tr.GetStatus() == TransactionStatus.Started) tr.RollBack();
                        throw;
                    }
                }

                var sb = new StringBuilder();
                sb.Append(ecrits).Append(" valeur(s) écrite(s) sur ").Append(plan.NbElements).Append(" élément(s) (Ctrl+Z pour tout annuler d'un coup).\n");
                int nb = plan.Problemes.Count + echecs.Count;
                if (nb > 0)
                {
                    sb.Append("\nNon écrit (").Append(nb).Append(") :\n");
                    foreach (var p in plan.Problemes.Take(20)) sb.Append("- ").Append(p.Etiquette ?? p.Uid).Append(" : ").Append(p.Raison).Append('\n');
                    foreach (var s in echecs.Take(20)) sb.Append("- ").Append(s).Append('\n');
                    if (nb > 40) sb.Append("- … et d'autres.\n");
                }
                TaskDialog.Show("Bina", sb.ToString());
                return Result.Succeeded;
            }
            catch (Exception ex)
            {
                message = ex.Message;
                TaskDialog.Show("Bina", "L'application des résultats a échoué. Rien n'a été modifié dans le modèle.\n\n" + ex.Message);
                return Result.Failed;
            }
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
