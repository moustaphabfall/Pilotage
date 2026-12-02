using System;
using System.Diagnostics;
using Autodesk.Revit.Attributes;
using Autodesk.Revit.DB;
using Autodesk.Revit.UI;
using Bina.Revit.Maj;

namespace Bina.Revit.Loader
{
    /* Bouton « À propos / mise à jour » : dit la vérité sur la version installée, la dernière disponible et le dernier contrôle. */
    [Transaction(TransactionMode.ReadOnly)]
    public class AProposCommand : IExternalCommand
    {
        public Result Execute(ExternalCommandData data, ref string message, ElementSet elements)
        {
            try
            {
                Dossiers d = ChargeurApp.Dossiers; string annee = ChargeurApp.Annee;
                bool auto = Reglages.AutomatiqueActive(d);
                for (;;)
                {
                    EtatAnnee e = EtatAnnee.Lire(d.Etat(annee));
                    var td = new TaskDialog("Bina : À propos / mise à jour");
                    td.MainInstruction = "Plugin Bina pour Revit " + annee;
                    td.MainContent = Texte(e, auto);
                    td.CommonButtons = TaskDialogCommonButtons.Close;
                    td.AddCommandLink(TaskDialogCommandLinkId.CommandLink1, "Vérifier les mises à jour maintenant", "Interroge le serveur (quelques secondes).");
                    td.AddCommandLink(TaskDialogCommandLinkId.CommandLink2, auto ? "Désactiver les mises à jour automatiques" : "Activer les mises à jour automatiques", "Sans mise à jour automatique, la version installée reste telle quelle.");
                    td.AddCommandLink(TaskDialogCommandLinkId.CommandLink3, "Ouvrir le journal", "Fichier texte lisible : ce que le chargeur a fait.");
                    TaskDialogResult r = td.Show();
                    if (r == TaskDialogResult.CommandLink1)
                    {
                        new MiseAJour(d, new Reglages(), ChargeurApp.Journal ?? new Journal(d.Journal), new HttpRecuperateur(new Politique(Reglages.ManifesteParDefaut, false)), Reglages.VersionChargeur).Controler(annee);
                    }
                    else if (r == TaskDialogResult.CommandLink2) { auto = !auto; Reglages.FixerAutomatique(d, auto); }
                    else if (r == TaskDialogResult.CommandLink3) { try { Process.Start(new ProcessStartInfo(d.Journal) { UseShellExecute = true }); } catch (Exception) { TaskDialog.Show("Bina", "Journal introuvable (rien n'a encore été écrit)."); } return Result.Succeeded; }
                    else return Result.Succeeded;
                }
            }
            catch (Exception ex) { message = ex.Message; return Result.Failed; }
        }

        static string Texte(EtatAnnee e, bool auto)
        {
            string chargee = ChargeurApp.VersionChargee.Length > 0 ? ChargeurApp.VersionChargee : "aucune (le plugin n'est pas chargé)";
            string controle = e.DernierControleUtc.HasValue ? e.DernierControleUtc.Value.ToLocalTime().ToString("dd/MM/yyyy HH:mm") : "jamais";
            string s = "Version utilisée maintenant : " + chargee + "\n"
                     + "Dernière version annoncée par le serveur : " + (e.DerniereDisponible ?? "inconnue") + "\n"
                     + "Dernier contrôle : " + controle + "\n"
                     + "Chargeur : " + Reglages.VersionChargeur + "\n"
                     + "Mises à jour automatiques : " + (auto ? "activées" : "désactivées") + "\n";
            if (e.EnAttente != null) s += "\nLa version " + e.EnAttente + " sera utilisée au prochain démarrage de Revit.\n";
            if (!string.IsNullOrEmpty(ChargeurApp.MessageDemarrage)) s += "\n" + ChargeurApp.MessageDemarrage + "\n";
            if (!string.IsNullOrEmpty(e.Message)) s += "\nDernier message : " + e.Message + "\n";
            return s;
        }
    }
}
