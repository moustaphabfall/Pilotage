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
    /* Bouton « Lire la vue » : écrit les éléments de la vue active et toutes leurs caractéristiques (format bina-revit-elements). Lecture seule. */
    [Transaction(TransactionMode.ReadOnly)]
    public class LireVueCommand : IExternalCommand
    {
        public Result Execute(ExternalCommandData data, ref string message, ElementSet elements)
        {
            try
            {
                Document doc = data.Application.ActiveUIDocument.Document;
                View vue = data.Application.ActiveUIDocument.ActiveView;
                if (!ElementsExtracteur.VueAcceptee(vue))
                {
                    TaskDialog.Show("Bina", "Ouvrez d'abord un plan, une coupe, une élévation ou une vue 3D : le plugin lit les éléments de la vue active.");
                    return Result.Cancelled;
                }
                var rapport = new Rapport();
                DocElements ech = new ElementsExtracteur(doc, vue, rapport).Construire();
                ech.VersionOutil = data.Application.Application.VersionNumber;
                ech.VersionPlugin = typeof(LireVueCommand).Assembly.GetName().Version.ToString(3);
                ech.DateExport = DateTime.UtcNow.ToString("yyyy-MM-dd'T'HH:mm:ss'Z'");

                var erreurs = ElementsControle.Verifier(ech);
                if (erreurs.Count > 0)
                {
                    TaskDialog.Show("Bina", "Aucun fichier écrit : la vue ne donne pas un fichier valide.\n\n" + string.Join("\n", erreurs.Take(15)) + Texte(rapport));
                    return Result.Cancelled;
                }

                string defaut = Noms.Nettoyer(ech.ProjetNom + " - " + ech.VueNom);
                foreach (char c in Path.GetInvalidFileNameChars()) defaut = defaut.Replace(c, '_');
                using (var dlg = new SaveFileDialog { Filter = "Éléments Revit pour Bina (*.json)|*.json", FileName = (defaut.Length > 0 ? defaut : "vue") + "-elements-bina.json", Title = "Lire la vue pour Bina" })
                {
                    if (dlg.ShowDialog() != DialogResult.OK) return Result.Cancelled;
                    File.WriteAllText(dlg.FileName, ElementsEcriture.Ecrire(ech), new UTF8Encoding(false));
                    int np = ech.Elements.Sum(x => x.Parametres.Count);
                    TaskDialog.Show("Bina", "Fichier écrit : " + dlg.FileName + "\n" + ech.Elements.Count + " élément(s), " + np + " caractéristique(s) au total.\nRien n'a été modifié dans le modèle.\nDans l'application : Études > Depuis Revit > Choisir un fichier." + Texte(rapport));
                }
                return Result.Succeeded;
            }
            catch (Exception ex)
            {
                message = ex.Message;
                TaskDialog.Show("Bina", "La lecture de la vue a échoué. Rien n'a été modifié dans le modèle.\n\n" + ex.Message);
                return Result.Failed;
            }
        }

        static string Texte(Rapport r)
        {
            if (r.Messages.Count == 0) return "";
            var sb = new StringBuilder("\n\nÀ savoir (" + r.Messages.Count + ") :\n");
            foreach (var m in r.Messages.Take(15)) sb.Append("- ").Append(m).Append('\n');
            if (r.Messages.Count > 15) sb.Append("- … et ").Append(r.Messages.Count - 15).Append(" autres.\n");
            return sb.ToString();
        }
    }
}
