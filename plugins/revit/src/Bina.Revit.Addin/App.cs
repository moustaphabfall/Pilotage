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
                PontRevit.Instance = new PontRevit();
                try { app.ViewActivated += (o, e) => { if (Passerelle.Service != null && e.Document != null) Passerelle.Service.Document = e.Document.Title; }; } catch (Exception) { }
                Passerelle.Demarrer(app.ControlledApplication.VersionNumber);
                const string onglet = "Bina";
                try { app.CreateRibbonTab(onglet); } catch (Exception) { /* l'onglet existe déjà */ }
                string dll = Assembly.GetExecutingAssembly().Location;
                RibbonPanel principal = app.CreateRibbonPanel(onglet, "Bina");
                var ouvrir = new PushButtonData("BinaOuvrir", "Bina", dll, "Bina.Revit.OuvrirBinaCommand");
                ouvrir.ToolTip = "Ouvre l'application Bina dans Revit : importer les ouvrages des vues, renvoyer le dimensionnement.";
                principal.AddItem(ouvrir);
                RibbonPanel fichiers = app.CreateRibbonPanel(onglet, "Par fichier (secours)");
                var etat = new PushButtonData("BinaEtat", "État de la connexion Bina", dll, "Bina.Revit.EtatConnexionCommand");
                etat.ToolTip = "Montre si la connexion avec l'application Bina est active : port, adresses autorisées, jeton, dernière demande.";
                principal.AddItem(etat);
                var bouton = new PushButtonData("BinaExporter", "Exporter vers Bina", dll, "Bina.Revit.ExportCommand");
                bouton.ToolTip = "Écrit un fichier JSON du modèle (niveaux, dalles, poutres, poteaux, semelles, voiles) pour la descente de charge de Bina.";
                fichiers.AddItem(bouton);
                var lire = new PushButtonData("BinaLireVue", "Lire la vue pour Bina", dll, "Bina.Revit.LireVueCommand");
                lire.ToolTip = "Écrit un fichier avec les éléments visibles de la vue active et toutes leurs caractéristiques (lecture seule).";
                fichiers.AddItem(lire);
                var appliquer = new PushButtonData("BinaAppliquer", "Appliquer un fichier de résultats", dll, "Bina.Revit.AppliquerCommand");
                appliquer.ToolTip = "Lit un fichier de résultats de Bina et l'écrit dans des paramètres partagés réservés Bina_ (annulable d'un seul Ctrl+Z).";
                fichiers.AddItem(appliquer);
                return Result.Succeeded;
            }
            catch (Exception ex)
            {
                TaskDialog.Show("Bina", "Le plugin n'a pas pu créer son bouton : " + ex.Message);
                return Result.Failed;
            }
        }

        public Result OnShutdown(UIControlledApplication app) { Passerelle.Arreter(); return Result.Succeeded; }
    }
}
