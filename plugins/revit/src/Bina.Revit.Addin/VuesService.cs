using System;
using System.Collections.Generic;
using System.Linq;
using Autodesk.Revit.DB;
using Autodesk.Revit.UI;
using Bina.Revit.Core;

namespace Bina.Revit
{
    /* Liste des vues du document : les vues ouvertes d'abord, puis les autres vues lisibles (plans, coupes, élévations, 3D). Lecture seule. */
    public static class VuesService
    {
        public static List<VueInfo> Lister(UIDocument uidoc)
        {
            Document doc = uidoc.Document;
            var ouvertes = new HashSet<string>(StringComparer.Ordinal);
            foreach (UIView uv in uidoc.GetOpenUIViews())
            {
                View v = doc.GetElement(uv.ViewId) as View;
                if (v != null) ouvertes.Add(v.UniqueId);
            }
            string active = uidoc.ActiveView != null ? uidoc.ActiveView.UniqueId : "";
            var res = new List<VueInfo>();
            foreach (View v in new FilteredElementCollector(doc).OfClass(typeof(View)).Cast<View>())
            {
                if (v.IsTemplate || !ElementsExtracteur.VueAcceptee(v)) continue;
                string niveau = "";
                try { if (v.GenLevel != null) niveau = Noms.Nettoyer(v.GenLevel.Name); } catch (Exception) { }
                res.Add(new VueInfo { Id = v.UniqueId, Nom = Noms.Nettoyer(v.Name), Type = ElementsExtracteur.TypeDeVueTexte(v.ViewType), Niveau = niveau, Ouverte = ouvertes.Contains(v.UniqueId), Active = v.UniqueId == active });
            }
            return res.OrderByDescending(x => x.Active).ThenByDescending(x => x.Ouverte).ThenBy(x => x.Nom, StringComparer.CurrentCultureIgnoreCase).Take(1000).ToList();
        }

        public static List<View> Resoudre(Document doc, IEnumerable<string> ids, out List<string> introuvables)
        {
            var res = new List<View>(); introuvables = new List<string>();
            foreach (string id in ids)
            {
                View v = null;
                try { v = doc.GetElement(id) as View; } catch (Exception) { }
                if (v == null || !ElementsExtracteur.VueAcceptee(v)) introuvables.Add(id); else res.Add(v);
            }
            return res;
        }
    }
}
