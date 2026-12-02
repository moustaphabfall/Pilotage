using System;
using System.Collections.Generic;

namespace Bina.Revit.Maj
{
    public class PlanDemarrage
    {
        /* Versions à essayer, dans l'ordre. Vide : aucune version du cœur pour cette année de Revit. */
        public List<string> Candidats = new List<string>();
        public EtatAnnee Etat;
        public string Message = "";
    }

    /* Choix de la version au démarrage de Revit, avec retour arrière :
       - une version téléchargée « en attente » devient active au démarrage suivant (jamais à chaud : Revit verrouille les fichiers chargés) ;
       - une version à l'essai doit être confirmée (Revit démarré et au repos) ; deux démarrages sans confirmation = retour à la version précédente ;
       - une version qui échoue au chargement est écartée tout de suite. */
    public static class Demarrage
    {
        public const int EssaisMax = 2;

        public static PlanDemarrage Preparer(Dossiers d, string annee, Journal j)
        {
            var plan = new PlanDemarrage();
            var e = EtatAnnee.Lire(d.Etat(annee));
            plan.Etat = e;
            List<string> inst = d.Installees(annee);

            if (e.EssaiVersion != null)
            {
                if (e.EssaiTentatives >= EssaisMax)
                {
                    j.Erreur("La version " + e.EssaiVersion + " n'a pas démarré correctement " + e.EssaiTentatives + " fois : retour à la version précédente.");
                    plan.Message = "Retour arrière : la version " + e.EssaiVersion + " n'a pas démarré correctement ; la version précédente est utilisée.";
                    e.Marquer(e.EssaiVersion);
                    if (e.Active == e.EssaiVersion) { e.Active = e.Precedente; e.Precedente = null; }
                    e.EssaiVersion = null; e.EssaiTentatives = 0;
                    e.Resultat = "retour_arriere"; e.Message = plan.Message;
                }
                else { e.EssaiTentatives++; }
            }

            if (e.EnAttente != null)
            {
                if (!e.EstMauvaise(e.EnAttente) && d.EstInstallee(e.EnAttente, annee) && (e.Active == null || VersionBina.Comparer(e.EnAttente, e.Active) > 0))
                {
                    j.Info("Activation de la version " + e.EnAttente + " (précédente : " + (e.Active ?? "aucune") + ").");
                    e.Precedente = e.Active; e.Active = e.EnAttente; e.EssaiVersion = e.Active; e.EssaiTentatives = 1;
                    e.Resultat = "activee"; e.Message = "Version " + e.Active + " activée à ce démarrage.";
                }
                e.EnAttente = null;
            }

            Ajouter(plan.Candidats, e.Active, inst, e);
            Ajouter(plan.Candidats, e.Precedente, inst, e);
            foreach (string v in inst) if (!e.EstMauvaise(v)) Ajouter(plan.Candidats, v, inst, e);
            if (plan.Candidats.Count > 0 && e.Active != plan.Candidats[0]) { e.Active = plan.Candidats[0]; if (e.EssaiVersion != null && e.EssaiVersion != e.Active) { e.EssaiVersion = null; e.EssaiTentatives = 0; } }
            if (plan.Candidats.Count == 0) plan.Message = "Aucune version du plugin Bina n'est installée pour Revit " + annee + ".";
            Sauver(d, annee, e, j);
            return plan;
        }

        static void Ajouter(List<string> l, string v, List<string> inst, EtatAnnee e)
        {
            if (v != null && inst.Contains(v) && !e.EstMauvaise(v) && !l.Contains(v)) l.Add(v);
        }

        /* La version a démarré correctement : fin de l'essai. */
        public static void Confirmer(Dossiers d, string annee, string version, Journal j)
        {
            var e = EtatAnnee.Lire(d.Etat(annee));
            if (e.EssaiVersion == version) { e.EssaiVersion = null; e.EssaiTentatives = 0; j.Info("Version " + version + " confirmée (Revit démarré normalement)."); Sauver(d, annee, e, j); }
        }

        /* La version n'a pas pu être chargée : écartée immédiatement, la précédente prend sa place. */
        public static void SignalerEchec(Dossiers d, string annee, string version, string raison, Journal j)
        {
            var e = EtatAnnee.Lire(d.Etat(annee));
            j.Erreur("Chargement impossible de la version " + version + " : " + raison);
            e.Marquer(version);
            if (e.Active == version) { e.Active = e.Precedente; e.Precedente = null; }
            if (e.EssaiVersion == version) { e.EssaiVersion = null; e.EssaiTentatives = 0; }
            e.Resultat = "retour_arriere"; e.Message = "La version " + version + " n'a pas pu se charger (" + raison + ") ; une version précédente est utilisée si elle existe.";
            Sauver(d, annee, e, j);
        }

        public static void Sauver(Dossiers d, string annee, EtatAnnee e, Journal j)
        {
            try { e.Ecrire(d.Etat(annee)); } catch (Exception ex) { j.Avertir("Écriture de l'état impossible : " + ex.GetType().Name); }
        }
    }
}
