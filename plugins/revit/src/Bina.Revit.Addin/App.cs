using System;
using System.Reflection;
using Autodesk.Revit.UI;

namespace Bina.Revit
{
    /* Crée l'onglet « Bina » avec le bouton « Exporter vers Bina » dans le ruban de Revit. */
    public class App : IExternalApplication
    {
        public Result OnStartup(UIControlledApplication app)
        {
            try
            {
                const string onglet = "Bina";
                try { app.CreateRibbonTab(onglet); } catch (Exception) { /* l'onglet existe déjà */ }
                RibbonPanel panneau = app.CreateRibbonPanel(onglet, "Descente de charge");
                var bouton = new PushButtonData("BinaExporter", "Exporter vers Bina", Assembly.GetExecutingAssembly().Location, "Bina.Revit.ExportCommand");
                bouton.ToolTip = "Écrit un fichier JSON du modèle (niveaux, dalles, poutres, poteaux, semelles, voiles) à importer dans l'application Bina.";
                panneau.AddItem(bouton);
                RibbonPanel echange = app.CreateRibbonPanel(onglet, "Échange de paramètres");
                string dll = Assembly.GetExecutingAssembly().Location;
                var lire = new PushButtonData("BinaLireVue", "Lire la vue pour Bina", dll, "Bina.Revit.LireVueCommand");
                lire.ToolTip = "Écrit un fichier avec les éléments visibles de la vue active et toutes leurs caractéristiques (lecture seule).";
                echange.AddItem(lire);
                var appliquer = new PushButtonData("BinaAppliquer", "Appliquer les résultats de Bina", dll, "Bina.Revit.AppliquerCommand");
                appliquer.ToolTip = "Lit un fichier de résultats de Bina et l'écrit dans des paramètres partagés réservés Bina_ (annulable d'un seul Ctrl+Z).";
                echange.AddItem(appliquer);
                return Result.Succeeded;
            }
            catch (Exception ex)
            {
                TaskDialog.Show("Bina", "Le plugin n'a pas pu créer son bouton : " + ex.Message);
                return Result.Failed;
            }
        }

        public Result OnShutdown(UIControlledApplication app) { return Result.Succeeded; }
    }
}
