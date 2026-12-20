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
  Bot,
  Bell,
  LogOut,
  ArrowRight,
} from "lucide-react";

function cleanNameWords(value: string): string {
  return value
    .replace(/[._-]+/g, " ")
    .replace(/\d+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

function formatDisplayName(
  profile?: { full_name?: string | null; name?: string | null } | null,
  user?: { email?: string | null; user_metadata?: Record<string, any> } | null
): string {
  const rawName =
    profile?.full_name?.trim() ||
    profile?.name?.trim() ||
    user?.user_metadata?.full_name?.trim() ||
    user?.user_metadata?.name?.trim() ||
    "";

  if (rawName && !rawName.includes("@")) {
    return cleanNameWords(rawName);
  }

  const email = user?.email?.trim() || (rawName.includes("@") ? rawName : "");
  if (email.includes("@")) {
    const localPart = email.split("@")[0];
    const parts = cleanNameWords(localPart).split(" ").filter(Boolean);
    if (parts.length >= 2) {
      // Format fréquent ENSA : nom.prenom -> Prénom Nom
      const [lastName, ...firstNames] = parts;
      return `${firstNames.join(" ")} ${lastName}`.trim();
    }
    return parts[0] || "";
  }

  return "";
}

export default function HomePage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const loadHomeData = async () => {
      try {
        const { data: authData } = await supabase.auth.getUser();
        if (!active) return;

        const currentUser = authData.user ?? null;

        // Redirection obligatoire si non connecté
        if (!currentUser) {
          router.replace("/login");
          return;
        }

        setUser(currentUser);

        const { data: prof } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", currentUser.id)
          .maybeSingle();
        if (active) setProfile(prof);

        const { data: alerts } = await supabase
          .from("announcements")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(3);
        if (active) setAnnouncements(alerts || []);
      } finally {
        if (active) setLoading(false);
      }
    };

    loadHomeData();

    return () => {
      active = false;
    };
  }, [router]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  };

  if (loading || !user) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-600">
        Redirection vers la connexion...
      </div>
    );
  }

  const displayName = formatDisplayName(profile, user);

  const cards = [
    {
      href: "/academique",
      title: "1. Académique & Assistant IA",
      description:
        "TDs, anciens examens, explication et génération d'exercices par IA, notifications de cours.",
      icon: BookOpen,
      iconBg: "bg-blue-50 text-blue-600",
    },
    {
      href: "/campus",
      title: "2. Vie de Campus & Logistique",
      description:
        "Carte interactive (salles, labos, bureaux), logements près de l'ENSA et objets perdus/trouvés.",
      icon: MapPin,
      iconBg: "bg-emerald-50 text-emerald-600",
    },
    {
      href: "/communaute",
      title: "3. Communauté, Clubs & Mentorat",
      description:
        "Contacter les profs/direction, parrainage 1AP–2AP, agenda des clubs et coéquipiers hackathons.",
      icon: Users,
      iconBg: "bg-violet-50 text-violet-600",
    },
    {
      href: "/bien-etre",
      title: "4. Bien-être, Entraide & FAQ École",
      description:
        "Suivi du stress, contacts d'aide psychologique, espace anonyme et assistant procédures ENSA.",
      icon: HeartHandshake,
      iconBg: "bg-rose-50 text-rose-600",
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/logo-ensa-tanger.png"
              alt="Logo ENSA Tanger"
              className="h-10 w-auto object-contain shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-lg font-bold text-slate-900 truncate">
                ENSA Tanger — Vie Étudiante &amp; IA
              </h1>
              <p className="text-xs text-slate-500 truncate">
                {displayName ? `Bienvenue, ${displayName}` : "Bienvenue"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 text-sm text-slate-700 hover:bg-slate-100 shrink-0"
          >
            <LogOut className="w-4 h-4" />
            Déconnexion
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8 space-y-8">
        <section className="bg-amber-50/90 border border-amber-200 rounded-2xl p-5">
          <div className="flex items-center gap-2 font-semibold text-amber-950 mb-1.5">
            <Bell className="w-4 h-4 text-amber-700" />
            <h2>Notifications &amp; Changements d&apos;emploi du temps</h2>
          </div>

          {announcements.length === 0 ? (
            <p className="text-sm text-amber-900/80">
              Aucune alerte de cours annulé ou de changement d&apos;emploi du temps pour le moment.
            </p>
          ) : (
            <div className="space-y-2 mt-2">
              {announcements.map((a) => (
                <div
                  key={a.id}
                  className="bg-white border border-amber-200 rounded-xl px-4 py-2.5 text-sm flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <span className="inline-block px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-xs font-semibold mr-2">
                      {a.target_level}
                      {a.target_filiere ? ` • ${a.target_filiere}` : ""}
                    </span>
                    <span className="font-semibold text-slate-900">{a.title}</span>
                    {a.message && (
                      <span className="text-slate-600 ml-2">— {a.message}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-4">
          <h2 className="text-xl font-bold text-slate-900">Explorer la plateforme</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {cards.map((card) => {
              const Icon = card.icon;
              return (
                <Link
                  key={card.href}
                  href={card.href}
                  className="group bg-white border border-slate-200 rounded-2xl p-6 shadow-sm hover:border-blue-300 hover:shadow transition flex items-start gap-4"
                >
                  <div
                    className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${card.iconBg}`}
                  >
                    <Icon className="w-6 h-6" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-slate-900 group-hover:text-blue-700 transition">
                      {card.title}
                    </h3>
                    <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                      {card.description}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        <section className="bg-blue-600 text-white rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Bot className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-bold text-lg">
                Une question sur les procédures de l&apos;ENSA ?
              </h2>
              <p className="text-sm text-blue-100 mt-0.5">
                Attestations, stages, absences, règlement intérieur : demandez à l&apos;assistant administratif.
              </p>
            </div>
          </div>
          <Link
            href="/bien-etre"
            className="inline-flex items-center justify-center gap-2 bg-white text-blue-700 font-semibold text-sm px-4 py-2.5 rounded-xl hover:bg-blue-50 shrink-0"
          >
            Ouvrir l&apos;assistant
            <ArrowRight className="w-4 h-4" />
          </Link>
        </section>
      </main>
    </div>
  );
}
