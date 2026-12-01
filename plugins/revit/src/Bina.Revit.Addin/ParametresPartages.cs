using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using Autodesk.Revit.ApplicationServices;
using Autodesk.Revit.DB;

namespace Bina.Revit
{
    /* Paramètres partagés réservés (préfixe Bina_). Le fichier de paramètres partagés de l'utilisateur n'est jamais modifié :
       le plugin utilise son propre fichier (%AppData%\Bina) et remet ensuite le réglage d'origine. */
    public class ParametresPartages : IDisposable
    {
        public const string Groupe = "Bina";
        readonly Application app; readonly Document doc;
        readonly string ancien; DefinitionFile fichier;

        public static string Chemin
        {
            get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Bina", "Bina_Parametres_Partages.txt"); }
        }

        public ParametresPartages(Application a, Document d)
        {
            app = a; doc = d;
            ancien = a.SharedParametersFilename;
            string chemin = Chemin;
            Directory.CreateDirectory(Path.GetDirectoryName(chemin));
            if (!File.Exists(chemin))
            {
                string entete = "# This is a Revit shared parameter file.\r\n# Do not edit manually.\r\n*META\tVERSION\tMINVERSION\r\nMETA\t2\t1\r\n*GROUP\tID\tNAME\r\n*PARAM\tGUID\tNAME\tDATATYPE\tDATACATEGORY\tGROUP\tVISIBLE\tDESCRIPTION\tUSERMODIFIABLE\tHIDEWHENNOVALUE\r\n";
                File.WriteAllText(chemin, entete, new UnicodeEncoding(false, true));
            }
            a.SharedParametersFilename = chemin;
            fichier = a.OpenSharedParameterFile();
            if (fichier == null) throw new InvalidOperationException("Le fichier de paramètres partagés de Bina n'a pas pu être ouvert : " + chemin);
        }

        /* Crée (ou retrouve) le paramètre, puis le lie à toutes les catégories données. À appeler dans une transaction ouverte. */
        public void Assurer(string nom, bool nombre, IEnumerable<Category> categories)
        {
            if (!nom.StartsWith("Bina_", StringComparison.Ordinal)) throw new InvalidOperationException("Nom réservé refusé : " + nom);
            DefinitionGroup g = fichier.Groups.get_Item(Groupe) ?? fichier.Groups.Create(Groupe);
            Definition def = g.Definitions.get_Item(nom);
            if (def == null)
            {
                var opt = new ExternalDefinitionCreationOptions(nom, nombre ? SpecTypeId.Number : SpecTypeId.String.Text) { Visible = true, UserModifiable = true };
                def = g.Definitions.Create(opt);
            }
            CategorySet cats = app.Create.NewCategorySet();
            foreach (Category c in categories) if (c != null && c.AllowsBoundParameters) cats.Insert(c);
            BindingMap carte = doc.ParameterBindings;
            ElementBinding existant = carte.Contains(def) ? carte.get_Item(def) as ElementBinding : null;
            if (existant != null) foreach (Category c in existant.Categories) cats.Insert(c);
            InstanceBinding liaison = app.Create.NewInstanceBinding(cats);
            bool ok;
#if REVIT2024_OR_LATER
            ok = existant == null ? carte.Insert(def, liaison, GroupTypeId.Data) : carte.ReInsert(def, liaison, GroupTypeId.Data);
#else
            ok = existant == null ? carte.Insert(def, liaison, BuiltInParameterGroup.PG_DATA) : carte.ReInsert(def, liaison, BuiltInParameterGroup.PG_DATA);
#endif
            if (!ok) throw new InvalidOperationException("Le paramètre " + nom + " n'a pas pu être lié aux catégories des éléments.");
        }

        public void Dispose() { try { app.SharedParametersFilename = ancien; } catch (Exception) { } }
    }
}
