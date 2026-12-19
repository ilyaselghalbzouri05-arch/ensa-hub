"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState("student_1ap");
  const [filiere, setFiliere] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);

    try {
      const cleanName = fullName.trim();
      const cleanFiliere = filiere.trim() || "Cycle Préparatoire";

      if (isSignUp) {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name: cleanName,
              role,
              filiere: cleanFiliere,
            },
          },
        });
        if (signUpError) throw signUpError;

        if (data.user && data.session) {
          const { error: profileError } = await supabase.from("profiles").upsert({
            id: data.user.id,
            full_name: cleanName,
            role,
            filiere: cleanFiliere,
          });
          if (profileError) throw profileError;
          router.push("/");
          return;
        }

        setInfo(
          "Compte créé. Vérifiez votre boîte mail pour confirmer votre adresse, puis connectez-vous."
        );
        setIsSignUp(false);
        return;
      }

      const { data: signInData, error: signInError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
      if (signInError) throw signInError;

      // Garantit qu'une ligne profil existe même pour un compte créé avant
      if (signInData.user) {
        const fallbackName =
          signInData.user.user_metadata?.full_name ||
          signInData.user.email?.split("@")[0] ||
          "utilisateur";

        await supabase
          .from("profiles")
          .upsert(
            {
              id: signInData.user.id,
              full_name: fallbackName,
              role: signInData.user.user_metadata?.role || "student_1ap",
              filiere: signInData.user.user_metadata?.filiere || "Cycle Préparatoire",
            },
            { onConflict: "id", ignoreDuplicates: true }
          );
      }

      router.push("/");
    } catch (err: any) {
      setError(err.message || "Une erreur est survenue.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-md p-8 border border-slate-100">
        <h1 className="text-2xl font-bold text-slate-900 text-center">
          ENSA Tanger — Vie Étudiante & IA
        </h1>
        <p className="text-sm text-slate-500 text-center mt-1 mb-6">
          {isSignUp
            ? "Créer votre espace étudiant / enseignant"
            : "Connectez-vous à votre espace"}
        </p>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 text-red-600 text-sm">
            {error}
          </div>
        )}

        {info && (
          <div className="mb-4 p-3 rounded-lg bg-emerald-50 text-emerald-700 text-sm">
            {info}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {isSignUp && (
            <>
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Nom complet
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ex: Yassine El Khissaoui"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Statut / Niveau
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                >
                  <option value="student_1ap">Étudiant 1AP</option>
                  <option value="student_2ap">Étudiant 2AP</option>
                  <option value="student_eng">Cycle Ingénieur (1A / 2A / 3A)</option>
                  <option value="professor">Professeur / Administration</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Filière (optionnel)
                </label>
                <input
                  type="text"
                  value={filiere}
                  onChange={(e) => setFiliere(e.target.value)}
                  placeholder="Ex: Cybersécurité, GINF, GSTR..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="prenom.nom@etu.uae.ac.ma"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Mot de passe
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? "Chargement..." : isSignUp ? "S'inscrire" : "Se connecter"}
          </button>
        </form>

        <button
          type="button"
          onClick={() => {
            setError(null);
            setInfo(null);
            setIsSignUp(!isSignUp);
          }}
          className="mt-4 w-full text-center text-sm text-blue-600 hover:underline"
        >
          {isSignUp
            ? "Déjà inscrit ? Se connecter"
            : "Pas encore de compte ? Créer un compte"}
        </button>
      </div>
    </div>
  );
}
