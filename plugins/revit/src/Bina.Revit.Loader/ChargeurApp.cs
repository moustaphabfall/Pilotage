using System;
using System.IO;
using System.Reflection;
using System.Threading;
using System.Threading.Tasks;
using Autodesk.Revit.UI;
using Bina.Revit.Maj;

namespace Bina.Revit.Loader
{
    /* Point d'entrée déclaré dans Bina.addin. Aucune logique métier ici : choisir la version du cœur, la charger, lancer le contrôle en ligne en arrière-plan.
       Règle d'or : ne JAMAIS empêcher Revit de démarrer. Toute erreur est écrite au journal, rien d'autre. */
    public class ChargeurApp : IExternalApplication
    {
        public static string Annee = "";
        public static string VersionChargee = "";
        public static string MessageDemarrage = "";
        public static Dossiers Dossiers = Dossiers.Defaut();
        public static Journal Journal;

        IExternalApplication coeur;
        string versionConfirmer;
        string dossierOmbre = "";
        UIControlledApplication appli;

        public Result OnStartup(UIControlledApplication app)
        {
            appli = app;
            try
            {
                Journal = new Journal(Dossiers.Journal);
                Annee = app.ControlledApplication.VersionNumber;
                Journal.Info("Démarrage du chargeur " + Reglages.VersionChargeur + " dans Revit " + Annee + ".");
                ChargerCoeur(app);
                try { CreerBoutonAPropos(app); } catch (Exception ex) { Journal.Erreur("Bouton À propos : " + ex.Message); }
                if (versionConfirmer != null) app.Idling += Repos;
                LancerControleEnLigne();
            }
            catch (Exception ex)
            {
                try { if (Journal != null) Journal.Erreur("Chargeur : " + ex.GetType().Name + " " + ex.Message); } catch (Exception) { }
            }
            return Result.Succeeded;
        }

        void ChargerCoeur(UIControlledApplication app)
        {
            PlanDemarrage plan = Demarrage.Preparer(Dossiers, Annee, Journal);
            MessageDemarrage = plan.Message;
            foreach (string v in plan.Candidats)
            {
                try
                {
                    dossierOmbre = Ombre.Copier(Dossiers, v, Annee);
                    Assembly a = ChargeurAssemblages.Charger(dossierOmbre);
                    Type t = a.GetType("Bina.Revit.App", true);
                    var inst = (IExternalApplication)Activator.CreateInstance(t);
                    Result r = inst.OnStartup(app);
                    if (r != Result.Succeeded) throw new InvalidOperationException("OnStartup a répondu " + r + ".");
                    coeur = inst; VersionChargee = v; versionConfirmer = v;
                    Journal.Info("Cœur " + v + " chargé.");
                    Ombre.Nettoyer(Dossiers, dossierOmbre, Journal);
                    return;
                }
                catch (Exception ex)
                {
                    Exception e = ex is TargetInvocationException && ex.InnerException != null ? ex.InnerException : ex;
                    Demarrage.SignalerEchec(Dossiers, Annee, v, e.GetType().Name + " " + e.Message, Journal);
                }
            }
            if (VersionChargee.Length == 0 && MessageDemarrage.Length == 0) MessageDemarrage = "Aucune version du plugin n'a pu être chargée ; voir le journal.";
        }

        /* Revit est démarré et au repos : la version à l'essai est confirmée. */
        void Repos(object s, Autodesk.Revit.UI.Events.IdlingEventArgs e)
        {
            try { appli.Idling -= Repos; if (versionConfirmer != null) Demarrage.Confirmer(Dossiers, Annee, versionConfirmer, Journal); }
            catch (Exception) { }
        }

        void CreerBoutonAPropos(UIControlledApplication app)
        {
            const string onglet = "Bina";
            try { app.CreateRibbonTab(onglet); } catch (Exception) { /* l'onglet existe déjà (créé par le cœur) */ }
            RibbonPanel p = app.CreateRibbonPanel(onglet, "Mise à jour");
            string dll = Assembly.GetExecutingAssembly().Location;
            var b = new PushButtonData("BinaAPropos", "À propos / mise à jour", dll, "Bina.Revit.Loader.AProposCommand");
            b.ToolTip = "Montre la version du plugin Bina, la dernière version disponible, et permet de vérifier les mises à jour.";
            p.AddItem(b);
        }

        /* Contrôle en ligne : tâche de fond, quelques secondes après le démarrage, jamais bloquant, aucune fenêtre. */
        void LancerControleEnLigne()
        {
            if (!Reglages.AutomatiqueActive(Dossiers)) { Journal.Info("Mises à jour automatiques désactivées."); return; }
            string annee = Annee;
            Task.Run(() =>
            {
                try
                {
                    Thread.Sleep(15000);
                    new MiseAJour(Dossiers, new Reglages(), Journal, new HttpRecuperateur(new Politique(Reglages.ManifesteParDefaut, false)), Reglages.VersionChargeur).Controler(annee);
                }
                catch (Exception ex) { try { Journal.Erreur("Contrôle en ligne : " + ex.GetType().Name); } catch (Exception) { } }
            });
        }

        public Result OnShutdown(UIControlledApplication app)
        {
            try { if (coeur != null) coeur.OnShutdown(app); } catch (Exception ex) { try { Journal.Erreur("Arrêt du cœur : " + ex.Message); } catch (Exception) { } }
            return Result.Succeeded;
        }
    }

    /* Charge le cœur depuis la copie d'ombre ; les dépendances (Bina.Revit.Core, WebView2…) sont cherchées dans le même dossier. */
    static class ChargeurAssemblages
    {
        public static Assembly Charger(string dossier)
        {
            string principal = Path.Combine(dossier, "Bina.Revit.Addin.dll");
#if NETFRAMEWORK
            ResolveEventHandler h = (s, e) =>
            {
                string f = Path.Combine(dossier, new AssemblyName(e.Name).Name + ".dll");
                return File.Exists(f) ? Assembly.LoadFrom(f) : null;
            };
            AppDomain.CurrentDomain.AssemblyResolve += h;
            return Assembly.LoadFrom(principal);
#else
            System.Runtime.Loader.AssemblyLoadContext.Default.Resolving += (ctx, name) =>
            {
                string f = Path.Combine(dossier, name.Name + ".dll");
                return File.Exists(f) ? ctx.LoadFromAssemblyPath(f) : null;
            };
            return System.Runtime.Loader.AssemblyLoadContext.Default.LoadFromAssemblyPath(principal);
#endif
        }
    }
}
