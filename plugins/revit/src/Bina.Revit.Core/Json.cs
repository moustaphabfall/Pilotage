using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text;

namespace Bina.Revit.Core
{
    /* Lecteur JSON minimal, sans bibliothèque (pas de conflit avec celles de Revit).
       Rend : Dictionary<string, object>, List<object>, string, double, bool, ou null (JSON null).
       Lève FormatException avec un message simple si le texte n'est pas du JSON valide. */
    public static class JsonLecture
    {
        const int ProfondeurMax = 64;

        public static object Lire(string texte)
        {
            if (texte == null) throw new FormatException("Fichier vide.");
            var l = new Lecteur(texte);
            l.SauterBlancs();
            object v = l.Valeur(0);
            l.SauterBlancs();
            if (!l.Fin) throw l.Erreur("texte inattendu après la fin du document");
            return v;
        }

        class Lecteur
        {
            readonly string s; int i;
            public Lecteur(string texte) { s = texte.Length > 0 && texte[0] == '﻿' ? texte.Substring(1) : texte; }
            public bool Fin { get { return i >= s.Length; } }
            public FormatException Erreur(string m) { return new FormatException("JSON illisible (position " + i + ") : " + m + "."); }
            public void SauterBlancs() { while (i < s.Length && (s[i] == ' ' || s[i] == '\t' || s[i] == '\n' || s[i] == '\r')) i++; }

            public object Valeur(int prof)
            {
                if (prof > ProfondeurMax) throw Erreur("imbrication trop profonde");
                if (Fin) throw Erreur("fin inattendue");
                char c = s[i];
                if (c == '{') return Objet(prof);
                if (c == '[') return Tableau(prof);
                if (c == '"') return Texte();
                if (c == 't') { Mot("true"); return true; }
                if (c == 'f') { Mot("false"); return false; }
                if (c == 'n') { Mot("null"); return null; }
                if (c == '-' || (c >= '0' && c <= '9')) return Nombre();
                throw Erreur("caractère « " + c + " » inattendu");
            }

            void Mot(string m)
            {
                if (string.CompareOrdinal(s, i, m, 0, m.Length) != 0) throw Erreur("mot inconnu");
                i += m.Length;
            }

            object Nombre()
            {
                int d = i;
                if (s[i] == '-') i++;
                while (i < s.Length && ((s[i] >= '0' && s[i] <= '9') || s[i] == '.' || s[i] == 'e' || s[i] == 'E' || s[i] == '+' || s[i] == '-')) i++;
                double v;
                if (!double.TryParse(s.Substring(d, i - d), NumberStyles.Float, CultureInfo.InvariantCulture, out v) || double.IsNaN(v) || double.IsInfinity(v)) throw Erreur("nombre invalide");
                return v;
            }

            string Texte()
            {
                i++; /* guillemet ouvrant */
                var sb = new StringBuilder();
                while (true)
                {
                    if (Fin) throw Erreur("texte non terminé");
                    char c = s[i++];
                    if (c == '"') return sb.ToString();
                    if (c == '\\')
                    {
                        if (Fin) throw Erreur("échappement incomplet");
                        char e = s[i++];
                        switch (e)
                        {
                            case '"': sb.Append('"'); break;
                            case '\\': sb.Append('\\'); break;
                            case '/': sb.Append('/'); break;
                            case 'b': sb.Append('\b'); break;
                            case 'f': sb.Append('\f'); break;
                            case 'n': sb.Append('\n'); break;
                            case 'r': sb.Append('\r'); break;
                            case 't': sb.Append('\t'); break;
                            case 'u':
                                int code;
                                if (i + 4 > s.Length || !int.TryParse(s.Substring(i, 4), NumberStyles.HexNumber, CultureInfo.InvariantCulture, out code)) throw Erreur("échappement \\u invalide");
                                sb.Append((char)code); i += 4; break;
                            default: throw Erreur("échappement inconnu");
                        }
                    }
                    else sb.Append(c);
                }
            }

            List<object> Tableau(int prof)
            {
                i++;
                var l = new List<object>();
                SauterBlancs();
                if (!Fin && s[i] == ']') { i++; return l; }
                while (true)
                {
                    SauterBlancs();
                    l.Add(Valeur(prof + 1));
                    SauterBlancs();
                    if (Fin) throw Erreur("tableau non terminé");
                    if (s[i] == ',') { i++; continue; }
                    if (s[i] == ']') { i++; return l; }
                    throw Erreur("virgule ou crochet attendu");
                }
            }

            Dictionary<string, object> Objet(int prof)
            {
                i++;
                var d = new Dictionary<string, object>(StringComparer.Ordinal);
                SauterBlancs();
                if (!Fin && s[i] == '}') { i++; return d; }
                while (true)
                {
                    SauterBlancs();
                    if (Fin || s[i] != '"') throw Erreur("nom de champ attendu");
                    string k = Texte();
                    SauterBlancs();
                    if (Fin || s[i] != ':') throw Erreur("deux-points attendu");
                    i++;
                    SauterBlancs();
                    d[k] = Valeur(prof + 1);
                    SauterBlancs();
                    if (Fin) throw Erreur("objet non terminé");
                    if (s[i] == ',') { i++; continue; }
                    if (s[i] == '}') { i++; return d; }
                    throw Erreur("virgule ou accolade attendue");
                }
            }
        }

        /* Aides de lecture tolérantes. */
        public static string Txt(object o) { return o as string; }
        public static Dictionary<string, object> Obj(object o) { return o as Dictionary<string, object>; }
        public static List<object> Tab(object o) { return o as List<object>; }
        public static object Champ(Dictionary<string, object> d, string k) { object v; return d != null && d.TryGetValue(k, out v) ? v : null; }
    }
}
