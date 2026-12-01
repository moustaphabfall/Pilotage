using System;
using System.Collections.Generic;
using System.Linq;
using Autodesk.Revit.DB;
using Bina.Revit.Core;

namespace Bina.Revit
{
    /* Lit les éléments VISIBLES de la vue active avec toutes leurs caractéristiques (instance, type, nomenclatures).
       Lecture seule. Règles : unités converties (m, m2, m3, deg, kN…), champ vide = absent, rien d'inventé. */
    public class ElementsExtracteur
    {
        readonly Document doc; readonly IList<View> vues; readonly Rapport rap;
        readonly HashSet<string> specsIgnorees = new HashSet<string>();
        public ElementsExtracteur(Document d, View v, Rapport r) : this(d, new List<View> { v }, r) { }
        public ElementsExtracteur(Document d, IList<View> v, Rapport r) { doc = d; vues = v; rap = r; }

        public static bool VueAcceptee(View v)
        {
            if (v == null) return false;
            if (v is ViewSheet || v is ViewSchedule) return false;
            switch (v.ViewType)
            {
                case ViewType.FloorPlan: case ViewType.EngineeringPlan: case ViewType.CeilingPlan: case ViewType.AreaPlan:
                case ViewType.Section: case ViewType.Elevation: case ViewType.Detail: case ViewType.ThreeD:
                    return true;
                default: return false;
            }
        }

        public static string TypeDeVueTexte(ViewType t) { return TypeDeVue(t); }

        static string TypeDeVue(ViewType t)
        {
            switch (t)
            {
                case ViewType.FloorPlan: case ViewType.EngineeringPlan: case ViewType.CeilingPlan: case ViewType.AreaPlan: return "plan";
                case ViewType.Section: case ViewType.Detail: return "coupe";
                case ViewType.Elevation: return "elevation";
                case ViewType.ThreeD: return "3d";
                default: return "autre";
            }
        }

        public DocElements Construire()
        {
            var ech = new DocElements();
            ProjectInfo pi = doc.ProjectInformation;
            string nomProjet = Noms.Nettoyer(pi != null ? pi.Name : "");
            if (nomProjet.Length == 0) nomProjet = Noms.Nettoyer(doc.Title);
            ech.ProjetNom = nomProjet;
            ech.VueNom = Noms.Nettoyer(string.Join(" + ", vues.Select(v => v.Name)));
            ech.VueType = vues.Count == 1 ? TypeDeVue(vues[0].ViewType) : "autre";
            string batDefaut = Noms.Nettoyer(pi != null ? pi.BuildingName : "");

            var elements = new List<Element>();
            var dejaVus = new HashSet<string>(StringComparer.Ordinal);
            foreach (View vue in vues)
            {
                foreach (Element e in new FilteredElementCollector(doc, vue.Id).WhereElementIsNotElementType())
                {
                    if (e.Category == null || e.Category.CategoryType != CategoryType.Model) continue;
                    if (e is RevitLinkInstance) { rap.Dire("Une maquette liée (« " + Etiquette(e) + " ») est dans la vue : ses éléments ne sont pas lus (ouvrez-la séparément)."); continue; }
                    if (dejaVus.Add(e.UniqueId)) elements.Add(e);
                }
            }
            var ids = new HashSet<string>(elements.Select(x => x.UniqueId), StringComparer.Ordinal);
            var noms = LireNomenclatures(ids);

            var types = new Dictionary<string, Element>(StringComparer.Ordinal);
            foreach (Element e in elements)
            {
                try
                {
                    var el = new ElementRevit { Uid = e.UniqueId };
#if REVIT2024_OR_LATER
                    el.IdRevit = e.Id.Value;
#else
                    el.IdRevit = e.Id.IntegerValue;
#endif
                    el.Nom = Noms.Nettoyer(e.Name);
                    el.Categorie = Noms.Nettoyer(e.Category.Name);
                    ElementId tid = e.GetTypeId();
                    Element typeEl = null;
                    if (tid != null && tid != ElementId.InvalidElementId)
                    {
                        string cle = tid.ToString();
                        if (!types.TryGetValue(cle, out typeEl)) { typeEl = doc.GetElement(tid); types[cle] = typeEl; }
                    }
                    var fi = e as FamilyInstance;
                    if (fi != null && fi.Symbol != null) { el.Famille = Noms.Nettoyer(fi.Symbol.FamilyName); el.TypeNom = Noms.Nettoyer(fi.Symbol.Name); }
                    else if (typeEl is ElementType) { el.Famille = Noms.Nettoyer(((ElementType)typeEl).FamilyName); el.TypeNom = Noms.Nettoyer(typeEl.Name); }
                    el.Niveau = Noms.Nettoyer(NiveauDe(e));
                    string bat = Noms.Nettoyer(TexteNomme(e, "Bina_Batiment"));
                    el.Batiment = bat.Length > 0 ? bat : batDefaut;

                    var cles = new HashSet<string>(StringComparer.Ordinal);
                    Ajouter(el, cles, e, "instance");
                    if (typeEl != null) Ajouter(el, cles, typeEl, "type");
                    List<ParametreElement> ln;
                    if (noms.TryGetValue(e.UniqueId, out ln)) foreach (var p in ln) { if (cles.Add("nomenclature|" + p.Groupe + "|" + p.Nom)) el.Parametres.Add(p); }
                    ech.Elements.Add(el);
                }
                catch (Exception ex) { rap.Dire("Élément ignoré (" + Etiquette(e) + ") : " + ex.Message); }
            }
            if (ech.Elements.Count > ContratElements.MaxElements) { rap.Dire("La vue contient plus de " + ContratElements.MaxElements + " éléments : ouvrez une vue plus petite."); }
            return ech;
        }

        static string Etiquette(Element e) { string n; try { n = e.Name; } catch (Exception) { n = "?"; } return n + " [" + e.Id + "]"; }

        void Ajouter(ElementRevit el, HashSet<string> cles, Element src, string portee)
        {
            foreach (Parameter p in src.Parameters)
            {
                try
                {
                    ParametreElement pe = Lire(p, portee);
                    if (pe == null) continue;
                    if (cles.Add(portee + "|" + pe.Groupe + "|" + pe.Nom)) el.Parametres.Add(pe);
                }
                catch (Exception) { /* un paramètre illisible est laissé de côté : rien n'est inventé */ }
            }
        }

        /* Rend null si la valeur est vide ou si l'unité n'est pas convertible. */
        ParametreElement Lire(Parameter p, string portee)
        {
            if (p == null || !p.HasValue) return null;
            Definition def = p.Definition;
            if (def == null || string.IsNullOrWhiteSpace(def.Name)) return null;
            var pe = new ParametreElement { Nom = Noms.Nettoyer(def.Name), Portee = portee, Groupe = Groupe(def) };
            ForgeTypeId spec = null;
            try { spec = def.GetDataType(); } catch (Exception) { }
            switch (p.StorageType)
            {
                case StorageType.Double:
                {
                    double v = p.AsDouble(); string unite; string genre;
                    double? c = Convertir(v, spec, out unite, out genre);
                    if (c == null) return null;
                    pe.Valeur = c.Value; pe.Unite = unite; pe.Genre = genre; return pe;
                }
                case StorageType.Integer:
                {
                    int v = p.AsInteger();
                    if (spec != null && spec.Equals(SpecTypeId.Boolean.YesNo)) { pe.Valeur = v != 0; pe.Genre = "oui_non"; }
                    else { pe.Valeur = (double)v; pe.Genre = "entier"; }
                    return pe;
                }
                case StorageType.String:
                {
                    string s = Noms.Nettoyer(p.AsString());
                    if (s.Length == 0) return null;
                    pe.Valeur = s; pe.Genre = "texte"; return pe;
                }
                case StorageType.ElementId:
                {
                    string s = Noms.Nettoyer(p.AsValueString());
                    if (s.Length == 0) return null;
                    pe.Valeur = s; pe.Genre = "texte"; return pe;
                }
                default: return null;
            }
        }

        static string Groupe(Definition def)
        {
            try { return Noms.Nettoyer(LabelUtils.GetLabelForGroup(def.GetGroupTypeId())); }
            catch (Exception) { return "Autres"; }
        }

        double? Convertir(double interne, ForgeTypeId spec, out string unite, out string genre)
        {
            unite = null; genre = "nombre";
            if (spec == null) return interne;
            if (spec.Equals(SpecTypeId.Length)) { unite = "m"; genre = "longueur"; return UnitUtils.ConvertFromInternalUnits(interne, UnitTypeId.Meters); }
            if (spec.Equals(SpecTypeId.Area)) { unite = "m2"; genre = "surface"; return UnitUtils.ConvertFromInternalUnits(interne, UnitTypeId.SquareMeters); }
            if (spec.Equals(SpecTypeId.Volume)) { unite = "m3"; genre = "volume"; return UnitUtils.ConvertFromInternalUnits(interne, UnitTypeId.CubicMeters); }
            if (spec.Equals(SpecTypeId.Angle)) { unite = "deg"; genre = "angle"; return UnitUtils.ConvertFromInternalUnits(interne, UnitTypeId.Degrees); }
            if (spec.Equals(SpecTypeId.Force)) { unite = "kN"; genre = "force"; return UnitUtils.ConvertFromInternalUnits(interne, UnitTypeId.Kilonewtons); }
            if (spec.Equals(SpecTypeId.LinearForce)) { unite = "kN/m"; genre = "force"; return UnitUtils.ConvertFromInternalUnits(interne, UnitTypeId.KilonewtonsPerMeter); }
            if (spec.Equals(SpecTypeId.AreaForce)) { unite = "kN/m2"; genre = "force"; return UnitUtils.ConvertFromInternalUnits(interne, UnitTypeId.KilonewtonsPerSquareMeter); }
            if (spec.Equals(SpecTypeId.Moment)) { unite = "kN.m"; genre = "force"; return UnitUtils.ConvertFromInternalUnits(interne, UnitTypeId.KilonewtonMeters); }
            if (spec.Equals(SpecTypeId.MassDensity)) { unite = "kg/m3"; genre = "nombre"; return UnitUtils.ConvertFromInternalUnits(interne, UnitTypeId.KilogramsPerCubicMeter); }
            if (spec.Equals(SpecTypeId.Stress)) { unite = "MPa"; genre = "nombre"; return UnitUtils.ConvertFromInternalUnits(interne, UnitTypeId.Megapascals); }
            if (spec.Equals(SpecTypeId.Number)) return interne;
            bool mesurable = false;
            try { mesurable = UnitUtils.IsMeasurableSpec(spec); } catch (Exception) { }
            if (mesurable)
            {
                if (specsIgnorees.Add(spec.TypeId)) rap.Dire("Certaines caractéristiques ont une unité non convertie par le plugin (" + spec.TypeId + ") : elles ne sont pas écrites dans le fichier.");
                return null;
            }
            return interne;
        }

        string NiveauDe(Element e)
        {
            Level niv = null;
            if (e.LevelId != null && e.LevelId != ElementId.InvalidElementId) niv = doc.GetElement(e.LevelId) as Level;
            if (niv == null)
            {
                foreach (BuiltInParameter bp in new[] { BuiltInParameter.FAMILY_LEVEL_PARAM, BuiltInParameter.SCHEDULE_LEVEL_PARAM, BuiltInParameter.WALL_BASE_CONSTRAINT, BuiltInParameter.LEVEL_PARAM, BuiltInParameter.FAMILY_BASE_LEVEL_PARAM })
                {
                    Parameter q = e.get_Parameter(bp);
                    if (q != null && q.StorageType == StorageType.ElementId) { niv = doc.GetElement(q.AsElementId()) as Level; if (niv != null) break; }
                }
            }
            return niv != null ? niv.Name : "";
        }

        static string TexteNomme(Element e, string nom) { Parameter q = e.LookupParameter(nom); return q != null && q.HasValue && q.StorageType == StorageType.String ? q.AsString() : null; }

        /* Nomenclatures : pour chaque nomenclature du modèle qui compte un élément de la vue, on relit les paramètres de CET élément
           pour les colonnes affichées. Les colonnes calculées et les totaux ne sont pas lus (rien n'est inventé). */
        Dictionary<string, List<ParametreElement>> LireNomenclatures(HashSet<string> ids)
        {
            var res = new Dictionary<string, List<ParametreElement>>(StringComparer.Ordinal);
            foreach (ViewSchedule vs in new FilteredElementCollector(doc).OfClass(typeof(ViewSchedule)).Cast<ViewSchedule>())
            {
                try
                {
                    if (vs.IsTemplate || vs.IsInternalKeynoteSchedule || vs.IsTitleblockRevisionSchedule) continue;
                    ScheduleDefinition def = vs.Definition;
                    var champs = new List<ScheduleField>();
                    for (int i = 0; i < def.GetFieldCount(); i++)
                    {
                        ScheduleField f = def.GetField(i);
                        if (f.IsHidden || f.IsCalculatedField) continue;
                        if (f.FieldType != ScheduleFieldType.Instance && f.FieldType != ScheduleFieldType.ElementType) continue;
                        champs.Add(f);
                    }
                    if (champs.Count == 0) continue;
                    string nomNom = Noms.Nettoyer(vs.Name);
                    foreach (Element e in new FilteredElementCollector(doc, vs.Id).WhereElementIsNotElementType())
                    {
                        if (!ids.Contains(e.UniqueId)) continue;
                        Element typeEl = null; ElementId tid = e.GetTypeId();
                        if (tid != null && tid != ElementId.InvalidElementId) typeEl = doc.GetElement(tid);
                        foreach (ScheduleField f in champs)
                        {
                            string nomChamp = f.GetName();
                            Parameter p = e.LookupParameter(nomChamp);
                            if (p == null && typeEl != null) p = typeEl.LookupParameter(nomChamp);
                            ParametreElement pe = Lire(p, "nomenclature");
                            if (pe == null) continue;
                            string tete = Noms.Nettoyer(f.ColumnHeading);
                            pe.Nom = tete.Length > 0 ? tete : pe.Nom;
                            pe.Groupe = nomNom;
                            List<ParametreElement> l;
                            if (!res.TryGetValue(e.UniqueId, out l)) { l = new List<ParametreElement>(); res[e.UniqueId] = l; }
                            l.Add(pe);
                        }
                    }
                }
                catch (Exception ex) { rap.Dire("Nomenclature « " + vs.Name + " » non lue : " + ex.Message); }
            }
            return res;
        }
    }
}
