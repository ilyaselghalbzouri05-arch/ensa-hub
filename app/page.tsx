"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  BookOpen,
  MapPin,
  Users,
  HeartHandshake,
  Bell,
  Bot,
  LogOut,
} from "lucide-react";

export default function HomeDashboard() {
  const router = useRouter();
  const [profile, setProfile] = useState<any>(null);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const init = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push("/login");
        return;
      }

      const { data: prof } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .single();
      setProfile(prof);

      const { data: notes } = await supabase
        .from("announcements")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(3);
      setAnnouncements(notes || []);
      setLoading(false);
    };

    init();
  }, [router]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push("/login");
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-600">
        Chargement de votre espace ENSA Hub...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Barre supérieure */}
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-blue-700">ENSA Tanger Hub</h1>
          <p className="text-xs text-slate-500">
            Bienvenue, {profile?.full_name || "Étudiant"} ({profile?.filiere || profile?.role})
          </p>
        </div>
        <button
          onClick={handleLogout}
          className="flex items-center gap-2 text-sm text-slate-600 hover:text-red-600"
        >
          <LogOut className="w-4 h-4" /> Déconnexion
        </button>
      </header>

      <main className="max-w-6xl mx-auto p-6 space-y-8">
        {/* Bandeau Notifications Emploi du temps / Annulations */}
        <section className="bg-amber-50 border border-amber-200 rounded-xl p-4">
          <div className="flex items-center gap-2 font-semibold text-amber-900 mb-2">
            <Bell className="w-5 h-5 text-amber-600" />
            <span>Notifications & Changements d&apos;emploi du temps</span>
          </div>
          {announcements.length === 0 ? (
            <p className="text-sm text-amber-800">
              Aucune alerte de cours annulé ou de changement d&apos;emploi du temps pour le moment.
            </p>
          ) : (
            <ul className="space-y-2">
              {announcements.map((item) => (
                <li key={item.id} className="text-sm bg-white p-3 rounded-lg border border-amber-100">
                  <span className="font-semibold text-slate-900">{item.title} : </span>
                  <span className="text-slate-700">{item.message}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Les 4 Pôles de la plateforme */}
        <section>
          <h2 className="text-lg font-bold text-slate-800 mb-4">Explorer la plateforme</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Link
              href="/academique"
              className="bg-white p-6 rounded-2xl border border-slate-200 hover:border-blue-500 transition shadow-sm flex items-start gap-4"
            >
              <div className="p-3 rounded-xl bg-blue-50 text-blue-600">
                <BookOpen className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900">1. Académique & Assistant IA</h3>
                <p className="text-sm text-slate-600 mt-1">
                  TDs, anciens examens, explication et génération d&apos;exercices par IA, notifications de cours.
                </p>
              </div>
            </Link>

            <Link
              href="/campus"
              className="bg-white p-6 rounded-2xl border border-slate-200 hover:border-emerald-500 transition shadow-sm flex items-start gap-4"
            >
              <div className="p-3 rounded-xl bg-emerald-50 text-emerald-600">
                <MapPin className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900">2. Vie de Campus & Logistique</h3>
                <p className="text-sm text-slate-600 mt-1">
                  Carte interactive (salles, labos, bureaux), logements près de l&apos;ENSA et objets perdus/trouvés.
                </p>
              </div>
            </Link>

            <Link
              href="/communaute"
              className="bg-white p-6 rounded-2xl border border-slate-200 hover:border-purple-500 transition shadow-sm flex items-start gap-4"
            >
              <div className="p-3 rounded-xl bg-purple-50 text-purple-600">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900">3. Communauté, Clubs & Mentorat</h3>
                <p className="text-sm text-slate-600 mt-1">
                  Contacter les profs/direction, parrainage 1AP–2AP, agenda des clubs et coéquipiers hackathons.
                </p>
              </div>
            </Link>

            <Link
              href="/bien-etre"
              className="bg-white p-6 rounded-2xl border border-slate-200 hover:border-rose-500 transition shadow-sm flex items-start gap-4"
            >
              <div className="p-3 rounded-xl bg-rose-50 text-rose-600">
                <HeartHandshake className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900">4. Bien-être, Entraide & FAQ École</h3>
                <p className="text-sm text-slate-600 mt-1">
                  Suivi du stress, contacts d&apos;aide psychologique, espace anonyme et assistant procédures ENSA.
                </p>
              </div>
            </Link>
          </div>
        </section>

        {/* Accès rapide Chatbot Procédures */}
        <section className="bg-blue-600 text-white rounded-2xl p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Bot className="w-10 h-10 shrink-0" />
            <div>
              <h3 className="font-bold text-lg">Une question sur les procédures de l&apos;ENSA ?</h3>
              <p className="text-sm text-blue-100">
                Attestations, stages, absences, règlement intérieur : demandez à l&apos;assistant administratif.
              </p>
            </div>
          </div>
          <Link
            href="/bien-etre"
            className="px-5 py-2.5 bg-white text-blue-700 font-semibold rounded-xl text-sm hover:bg-blue-50 shrink-0"
          >
            Ouvrir l&apos;assistant
          </Link>
        </section>
      </main>
    </div>
  );
}