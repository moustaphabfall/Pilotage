using System;
using System.IO;
using System.Linq;
using System.Text;
using System.Windows.Forms;
using TaskDialog = Autodesk.Revit.UI.TaskDialog;
using View = Autodesk.Revit.DB.View;
using Autodesk.Revit.Attributes;
using Autodesk.Revit.DB;
using Autodesk.Revit.UI;
using Bina.Revit.Core;

namespace Bina.Revit
{
    /* Bouton « Appliquer un fichier de résultats » (secours sans pont) : lit le fichier bina-revit-resultats puis passe par le même service que le pont. */
    [Transaction(TransactionMode.Manual)]
    public class AppliquerCommand : IExternalCommand
    {
        public Result Execute(ExternalCommandData data, ref string message, ElementSet elements)
        {
            try
            {
                string chemin;
                using (var dlg = new OpenFileDialog { Filter = "Résultats Bina (*.json)|*.json", Title = "Appliquer les résultats de Bina" })
                {
                    if (dlg.ShowDialog() != DialogResult.OK) return Result.Cancelled;
                    chemin = dlg.FileName;
                }
                if (new FileInfo(chemin).Length > 60L * 1024 * 1024) { TaskDialog.Show("Bina", "Fichier trop gros (plus de 60 Mo). Rien n'a été modifié."); return Result.Cancelled; }
                LectureResultats lec = ResultatsLecture.Lire(File.ReadAllText(chemin, Encoding.UTF8));
                if (!lec.Ok)
                {
                    TaskDialog.Show("Bina", "Ce fichier ne peut pas être utilisé. Rien n'a été modifié dans le modèle.\n\n" + string.Join("\n", lec.Erreurs.Take(15)) + (lec.Erreurs.Count > 15 ? "\n… et " + (lec.Erreurs.Count - 15) + " autres." : ""));
                    return Result.Cancelled;
                }
                RapportApplication r = AppliquerService.Executer(data.Application, lec.Doc, lec.Avertissements);
                var sb = new StringBuilder();
                if (r.Annule) sb.Append(r.Message).Append('\n');
                else sb.Append(r.Ecrits).Append(" valeur(s) écrite(s) sur ").Append(r.Elements).Append(" élément(s) (Ctrl+Z pour tout annuler d'un coup).\n");
                if (r.Problemes.Count > 0)
                {
                    sb.Append("\nNon écrit (").Append(r.Problemes.Count).Append(") :\n");
                    foreach (var p in r.Problemes.Take(30)) sb.Append("- ").Append(p).Append('\n');
                    if (r.Problemes.Count > 30) sb.Append("- … et d'autres.\n");
                }
                TaskDialog.Show("Bina", sb.ToString());
                return r.Annule ? Result.Cancelled : Result.Succeeded;
            }
            catch (Exception ex)
            {
                message = ex.Message;
                TaskDialog.Show("Bina", "L'application des résultats a échoué. Rien n'a été modifié dans le modèle.\n\n" + ex.Message);
                return Result.Failed;
            }
        }
    }
}
