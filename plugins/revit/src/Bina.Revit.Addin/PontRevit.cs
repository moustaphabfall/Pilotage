using System;
using System.Collections.Generic;
using System.Linq;
using Autodesk.Revit.DB;
using Autodesk.Revit.UI;
using Bina.Revit.Core;

namespace Bina.Revit
{
    public interface IFenetrePont { void Repondre(string json); }

    /* Reçoit les messages de la page Bina (fil de l'interface), les exécute dans le contexte de l'API Revit (ExternalEvent) et répond.
       Lecture seule sauf « resultats.appliquer », qui passe par AppliquerService (confirmation, une transaction annulable, paramètres Bina_ seulement). */
    public class PontRevit : IExternalEventHandler
    {
        readonly IFenetrePont fenetre; readonly ExternalEvent evt;
        readonly Queue<RequetePont> file = new Queue<RequetePont>();

        public PontRevit(IFenetrePont f) { fenetre = f; evt = ExternalEvent.Create(this); }

        public void Recevoir(string json)
        {
            LecturePont l = PontMessages.Lire(json);
            if (!l.Ok) { fenetre.Repondre(PontMessages.Erreur(l.Id, l.Erreur)); return; }
            lock (file) file.Enqueue(l.Requete);
            evt.Raise();
        }

        public void Execute(UIApplication app)
        {
            while (true)
            {
                RequetePont q;
                lock (file) { if (file.Count == 0) break; q = file.Dequeue(); }
                string rep;
                try { rep = Traiter(app, q); }
                catch (Exception ex) { rep = PontMessages.Erreur(q.Id, "Revit n'a pas pu faire cette demande : " + ex.Message); }
                fenetre.Repondre(rep);
            }
        }

        public string GetName() { return "Bina : pont avec la fenêtre Bina"; }

        static string Traiter(UIApplication app, RequetePont q)
        {
            UIDocument uidoc = app.ActiveUIDocument;
            if (uidoc == null) return PontMessages.Erreur(q.Id, "Aucune maquette n'est ouverte dans Revit.");
            switch (q.Type)
            {
                case ContratPont.HoteInfo:
                    return PontMessages.Ok(q.Id, PontMessages.InfoHote(app.Application.VersionNumber, typeof(PontRevit).Assembly.GetName().Version.ToString(3), uidoc.Document.Title));
                case ContratPont.VuesListe:
                    return PontMessages.Ok(q.Id, PontMessages.Vues(VuesService.Lister(uidoc)));
                case ContratPont.ElementsLire:
                {
                    List<string> introuvables;
                    List<View> vues = VuesService.Resoudre(uidoc.Document, q.VueIds, out introuvables);
                    if (introuvables.Count > 0) return PontMessages.Erreur(q.Id, "Vue introuvable ou non lisible dans Revit (" + introuvables.Count + "). Rechargez la liste des vues.");
                    var rapport = new Rapport();
                    DocElements ech = new ElementsExtracteur(uidoc.Document, vues, rapport).Construire();
                    ech.VersionOutil = app.Application.VersionNumber;
                    ech.VersionPlugin = typeof(PontRevit).Assembly.GetName().Version.ToString(3);
                    ech.DateExport = DateTime.UtcNow.ToString("yyyy-MM-dd'T'HH:mm:ss'Z'");
                    ech.Avertissements.AddRange(rapport.Messages);
                    var erreurs = ElementsControle.Verifier(ech);
                    if (erreurs.Count > 0) return PontMessages.Erreur(q.Id, "Les vues choisies ne donnent pas un fichier valide : " + string.Join(" ", erreurs.Take(5)));
                    return PontMessages.Ok(q.Id, ElementsEcriture.Ecrire(ech));
                }
                case ContratPont.ResultatsAppliquer:
                {
                    LectureResultats lec = ResultatsLecture.Lire(q.Document);
                    if (!lec.Ok) return PontMessages.Erreur(q.Id, "Résultats refusés : " + string.Join(" ", lec.Erreurs.Take(5)));
                    RapportApplication r = AppliquerService.Executer(app, lec.Doc, lec.Avertissements);
                    var pb = new List<string>(r.Problemes);
                    if (r.Annule && !string.IsNullOrEmpty(r.Message)) pb.Insert(0, r.Message);
                    return PontMessages.Ok(q.Id, PontMessages.RapportApplication(r.Annule, r.Ecrits, r.Elements, pb));
                }
                default:
                    return PontMessages.Erreur(q.Id, "Demande inconnue.");
            }
        }
    }
}
