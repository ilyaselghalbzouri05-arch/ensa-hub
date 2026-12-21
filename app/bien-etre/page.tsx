"use client";

import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import ReactMarkdown from "react-markdown";

import { supabase } from "@/lib/supabase";
import { askAI } from "@/lib/aiRequest";

import {
  ArrowLeft,
  HeartHandshake,
  PhoneCall,
  MessageSquareHeart,
  Bot,
  Send,
  Sparkles,
  Trash2,
  CornerDownRight,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  X,
  LogIn,
  EyeOff,
} from "lucide-react";

// =====================================================
// TYPES ET CONFIGURATION
// =====================================================

const STUDENT_EMAIL_DOMAIN = "@etu.uae.ac.ma";

const STRESS_LABELS: Record<number, { label: string; color: string }> = {
  1: {
    label: "1 — Très serein",
    color: "bg-emerald-100 text-emerald-800",
  },
  2: {
    label: "2 — Calme",
    color: "bg-teal-100 text-teal-800",
  },
  3: {
    label: "3 — Charge modérée",
    color: "bg-amber-100 text-amber-800",
  },
  4: {
    label: "4 — Stress élevé",
    color: "bg-orange-100 text-orange-800",
  },
  5: {
    label: "5 — Besoin de soutien",
    color: "bg-red-100 text-red-800",
  },
};

type AccessState = "loading" | "allowed" | "denied";

type StressLog = {
  id: string | number;
  user_id: string;
  stress_level: number;
  note: string | null;
  created_at: string;
};

type AnonymousPost = {
  id: string | number;
  category: string;
  content: string;
  author_id: string | null;
  created_at: string;
};

type AnonymousReply = {
  id: string | number;
  post_id: string | number;
  content: string;
  created_at: string;
};

type FAQMessage = {
  role: "user" | "ai";
  text: string;
};

const FAQ_START_MESSAGE =
  "Bonjour ! Je suis ENSA AI, un assistant destiné aux étudiants. Je peux fournir des indications générales sur la vie étudiante et les démarches. Je ne suis pas un service officiel : vérifie les procédures importantes auprès de l'établissement.";

const FAQ_SUGGESTIONS = [
  "Quelles informations faut-il généralement vérifier pour demander une attestation de scolarité ?",
  "Quelles étapes faut-il habituellement vérifier avant de déposer une convention de stage ?",
  "Comment trouver la procédure officielle pour justifier une absence ?",
];

const inputStyle =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

function formatLogDate(iso?: string) {
  if (!iso) return "";

  const date = new Date(iso);

  if (Number.isNaN(date.getTime())) return "";

  const day = date.toLocaleDateString("fr-FR", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

  const time = date.toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  });

  return `${day} • ${time}`;
}

function getErrorMessage(error: unknown) {
  if (
    error &&
    typeof error === "object" &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message;
  }

  return "Une erreur est survenue. Réessaie.";
}

// =====================================================
// PAGE BIEN-ÊTRE
// =====================================================

export default function BienEtrePage() {
  const router = useRouter();

  const [user, setUser] = useState<User | null>(null);
  const [accessState, setAccessState] = useState<AccessState>("loading");
  const [loadingPage, setLoadingPage] = useState(true);

  const [pageError, setPageError] = useState("");
  const [notice, setNotice] = useState("");

  // Suivi personnel du stress
  const [stressLevel, setStressLevel] = useState(3);
  const [stressNote, setStressNote] = useState("");
  const [logs, setLogs] = useState<StressLog[]>([]);
  const [savingLog, setSavingLog] = useState(false);
  const [deletingLogId, setDeletingLogId] = useState<
    string | number | null
  >(null);

  // Mur d'entraide
  const [posts, setPosts] = useState<AnonymousPost[]>([]);
  const [repliesByPost, setRepliesByPost] = useState<
    Record<string, AnonymousReply[]>
  >({});
  const [openReplyPostId, setOpenReplyPostId] = useState<
    string | number | null
  >(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>(
    {}
  );
  const [sendingReplyId, setSendingReplyId] = useState<
    string | number | null
  >(null);
  const [postCategory, setPostCategory] = useState(
    "Motivation & Examens"
  );
  const [postContent, setPostContent] = useState("");
  const [postingAnon, setPostingAnon] = useState(false);
  const [deletingPostId, setDeletingPostId] = useState<
    string | number | null
  >(null);

  // Assistant étudiant FAQ
  const [faqInput, setFaqInput] = useState("");
  const [faqMessages, setFaqMessages] = useState<FAQMessage[]>([
    {
      role: "ai",
      text: FAQ_START_MESSAGE,
    },
  ]);
  const [faqLoading, setFaqLoading] = useState(false);

  // =====================================================
  // CHARGEMENT ET VÉRIFICATION DU COMPTE ÉTUDIANT
  // =====================================================

  const fetchWellnessData = useCallback(
    async (showInitialLoader = false) => {
      if (showInitialLoader) {
        setLoadingPage(true);
        setPageError("");
      }

      try {
        const { data: authData, error: authError } =
          await supabase.auth.getUser();

        if (authError) {
          throw authError;
        }

        const currentUser = authData.user;

        if (!currentUser) {
          setUser(null);
          setAccessState("denied");
          setLogs([]);
          setPosts([]);
          setRepliesByPost({});
          router.replace("/login");
          return;
        }

        const email = currentUser.email?.trim().toLowerCase();

        const isConfirmedStudent =
          Boolean(currentUser.email_confirmed_at) &&
          Boolean(email) &&
          email!.split("@").length === 2 &&
          email!.endsWith(STUDENT_EMAIL_DOMAIN);

        if (!isConfirmedStudent) {
          setUser(null);
          setAccessState("denied");
          setLogs([]);
          setPosts([]);
          setRepliesByPost({});
          setPageError(
            "Cette page est réservée aux comptes étudiants confirmés utilisant une adresse @etu.uae.ac.ma."
          );
          return;
        }

        setUser(currentUser);
        setAccessState("allowed");

        const [logsResult, postsResult] = await Promise.all([
          supabase
            .from("wellness_logs")
            .select("*")
            .eq("user_id", currentUser.id)
            .order("created_at", { ascending: false })
            .limit(5),

          supabase
            .from("anonymous_posts")
            .select("*")
            .order("created_at", { ascending: false })
            .limit(50),
        ]);

        if (logsResult.error) {
          setLogs([]);
          setPageError(
            "Impossible de charger ton historique personnel. Vérifie les règles d'accès de wellness_logs dans Supabase."
          );
        } else {
          setLogs((logsResult.data || []) as StressLog[]);
        }

        if (postsResult.error) {
          setPosts([]);
          setRepliesByPost({});
          setPageError(
            "Impossible de charger le mur d'entraide. Vérifie les permissions Supabase des publications."
          );
          return;
        }

        const postList = (postsResult.data || []) as AnonymousPost[];

        setPosts(postList);

        if (postList.length === 0) {
          setRepliesByPost({});
          return;
        }

        const postIds = postList.map((post) => post.id);

        const repliesResult = await supabase
          .from("anonymous_replies")
          .select("*")
          .in("post_id", postIds)
          .order("created_at", { ascending: true })
          .limit(300);

        if (repliesResult.error) {
          setRepliesByPost({});
          setPageError(
            "Les publications sont chargées, mais les réponses ne peuvent pas être récupérées. Vérifie les permissions Supabase."
          );
          return;
        }

        const grouped: Record<string, AnonymousReply[]> = {};

        for (const reply of (repliesResult.data ||
          []) as AnonymousReply[]) {
          const key = String(reply.post_id);

          if (!grouped[key]) {
            grouped[key] = [];
          }

          grouped[key].push(reply);
        }

        setRepliesByPost(grouped);
      } catch (error) {
        setPageError(getErrorMessage(error));
      } finally {
        if (showInitialLoader) {
          setLoadingPage(false);
        }
      }
    },
    [router]
  );

  useEffect(() => {
    void fetchWellnessData(true);

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        setUser(null);
        setAccessState("denied");
        setLogs([]);
        setPosts([]);
        setRepliesByPost({});
        router.replace("/login");
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [fetchWellnessData, router]);

  // =====================================================
  // ENREGISTRER LE SUIVI DU STRESS
  // =====================================================

  async function handleSaveStress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!user) {
      setPageError("Connecte-toi pour enregistrer ton suivi.");
      return;
    }

    const cleanNote = stressNote.trim();

    if (cleanNote.length > 300) {
      setPageError("La note ne doit pas dépasser 300 caractères.");
      return;
    }

    setSavingLog(true);
    setPageError("");
    setNotice("");

    try {
      const { error } = await supabase.from("wellness_logs").insert({
        user_id: user.id,
        stress_level: stressLevel,
        note: cleanNote,
      });

      if (error) throw error;

      setStressNote("");
      setNotice("Ton état a été enregistré.");
      await fetchWellnessData();
    } catch (error) {
      setPageError(getErrorMessage(error));
    } finally {
      setSavingLog(false);
    }
  }

  // =====================================================
  // SUPPRIMER SON PROPRE SUIVI
  // =====================================================

  async function handleDeleteLog(id: string | number) {
    if (!user) return;

    const confirmed = window.confirm(
      "Supprimer cet enregistrement personnel ?"
    );

    if (!confirmed) return;

    setDeletingLogId(id);
    setPageError("");
    setNotice("");

    try {
      const { error } = await supabase
        .from("wellness_logs")
        .delete()
        .eq("id", id)
        .eq("user_id", user.id);

      if (error) throw error;

      setNotice("Enregistrement supprimé.");
      await fetchWellnessData();
    } catch (error) {
      setPageError(getErrorMessage(error));
    } finally {
      setDeletingLogId(null);
    }
  }

  // =====================================================
  // PUBLIER UN MESSAGE D'ENTRAIDE
  // =====================================================

  async function handlePostAnonymous(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!user) {
      setPageError("Connecte-toi pour participer au mur d'entraide.");
      return;
    }

    const cleanContent = postContent.trim();

    if (!cleanContent) {
      setPageError("Écris un message avant de le publier.");
      return;
    }

    if (cleanContent.length > 400) {
      setPageError("Le message ne doit pas dépasser 400 caractères.");
      return;
    }

    setPostingAnon(true);
    setPageError("");
    setNotice("");

    try {
      const { error } = await supabase.from("anonymous_posts").insert({
        category: postCategory,
        content: cleanContent,
        author_id: user.id,
      });

      if (error) throw error;

      setPostContent("");
      setNotice("Ton message a été publié.");
      await fetchWellnessData();
    } catch (error) {
      setPageError(getErrorMessage(error));
    } finally {
      setPostingAnon(false);
    }
  }

  // =====================================================
  // SUPPRIMER SA PROPRE PUBLICATION
  // =====================================================

  async function handleDeletePost(post: AnonymousPost) {
    if (!user) {
      setPageError("Connecte-toi pour supprimer un message.");
      return;
    }

    if (post.author_id !== user.id) {
      setPageError("Tu peux supprimer uniquement tes propres messages.");
      return;
    }

    const confirmed = window.confirm(
      "Supprimer ton message ? Cette action est définitive."
    );

    if (!confirmed) return;

    const postKey = String(post.id);

    setDeletingPostId(post.id);
    setPageError("");
    setNotice("");

    try {
      const { data, error } = await supabase
        .from("anonymous_posts")
        .delete()
        .eq("id", post.id)
        .eq("author_id", user.id)
        .select("id")
        .maybeSingle();

      if (error) throw error;

      if (!data) {
        throw new Error(
          "Aucun message supprimé. Vérifie la politique RLS qui doit autoriser la suppression de tes propres messages."
        );
      }

      setPosts((previous) =>
        previous.filter((item) => String(item.id) !== postKey)
      );

      setRepliesByPost((previous) => {
        const next = { ...previous };
        delete next[postKey];
        return next;
      });

      setNotice("Ton message a été supprimé.");
    } catch (error) {
      setPageError(getErrorMessage(error));
    } finally {
      setDeletingPostId(null);
    }
  }

  // =====================================================
  // RÉPONDRE À UNE PUBLICATION
  // =====================================================

  async function handleSendReply(
    event: FormEvent<HTMLFormElement>,
    postId: string | number
  ) {
    event.preventDefault();

    if (!user) {
      setPageError("Connecte-toi pour répondre.");
      return;
    }

    const key = String(postId);
    const text = (replyDrafts[key] || "").trim();

    if (!text) return;

    if (text.length > 400) {
      setPageError("La réponse ne doit pas dépasser 400 caractères.");
      return;
    }

    setSendingReplyId(postId);
    setPageError("");
    setNotice("");

    try {
      const { error } = await supabase.from("anonymous_replies").insert({
        post_id: postId,
        content: text,
      });

      if (error) throw error;

      setReplyDrafts((previous) => ({
        ...previous,
        [key]: "",
      }));

      setOpenReplyPostId(null);
      setNotice("Ta réponse a été publiée.");
      await fetchWellnessData();
    } catch (error) {
      setPageError(getErrorMessage(error));
    } finally {
      setSendingReplyId(null);
    }
  }

  // =====================================================
  // FAQ ÉTUDIANTE AVEC GEMINI
  // =====================================================

  async function askFaqAI(presetQuestion?: string) {
    const question = (presetQuestion ?? faqInput).trim();

    if (!question || faqLoading) return;

    if (question.length > 2000) {
      setPageError("Ta question est trop longue. Réduis sa taille.");
      return;
    }

    if (!user) {
      setPageError("Connecte-toi pour utiliser ENSA AI.");
      return;
    }

    const history = faqMessages.slice(-8).map((message) => ({
      role:
        message.role === "user"
          ? ("user" as const)
          : ("assistant" as const),
      text: message.text,
    }));

    setFaqMessages((previous) => [
      ...previous,
      { role: "user", text: question },
    ]);

    if (!presetQuestion) {
      setFaqInput("");
    }

    setFaqLoading(true);
    setPageError("");

    try {
      const result = await askAI({
        mode: "faq",
        prompt: question,
        language: "fr",
        history,
      });

      setFaqMessages((previous) => [
        ...previous,
        { role: "ai", text: result.reply },
      ]);
    } catch (error) {
      setFaqMessages((previous) => [
        ...previous,
        {
          role: "ai",
          text:
            error instanceof Error
              ? error.message
              : "Impossible de joindre ENSA AI. Réessaie plus tard.",
        },
      ]);
    } finally {
      setFaqLoading(false);
    }
  }

  // =====================================================
  // ÉCRANS DE CHARGEMENT ET D'ACCÈS
  // =====================================================

  if (loadingPage || accessState === "loading") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50">
        <Loader2 className="h-10 w-10 animate-spin text-rose-600" />

        <p className="text-sm text-slate-500">
          Chargement de ton espace étudiant...
        </p>
      </div>
    );
  }

  if (!user || accessState !== "allowed") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-sm">
          <HeartHandshake className="mx-auto h-12 w-12 text-rose-600" />

          <h1 className="mt-4 text-xl font-bold">
            Espace réservé aux étudiants
          </h1>

          <p className="mt-3 text-sm leading-6 text-slate-600">
            {pageError ||
              "Connecte-toi avec une adresse étudiante confirmée pour continuer."}
          </p>

          <Link
            href="/login"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <LogIn className="h-4 w-4" />
            Se connecter
          </Link>
        </section>
      </main>
    );
  }

  // =====================================================
  // INTERFACE ÉTUDIANTE
  // =====================================================

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:px-6">
        <div className="mx-auto flex max-w-7xl items-center gap-3">
          <Link
            href="/"
            aria-label="Retour à l'accueil"
            className="rounded-xl p-2 text-slate-600 hover:bg-slate-100"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>

          <img
            src="/logo-ensa-tanger.png"
            alt="Logo ENSA Tanger"
            className="h-9 w-auto shrink-0 object-contain"
          />

          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-bold text-rose-700 sm:text-lg">
              Bien-être & entraide étudiante
            </h1>

            <p className="hidden text-xs text-slate-500 sm:block">
              Ton espace personnel de soutien et d'échange
            </p>
          </div>

          <span className="hidden max-w-48 truncate text-xs text-slate-500 md:block">
            {user.email}
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
        {/* MESSAGE DE SERVICE */}

        {notice && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              {notice}
            </span>

            <button
              type="button"
              aria-label="Fermer le message"
              onClick={() => setNotice("")}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {pageError && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
          >
            <span>{pageError}</span>

            <button
              type="button"
              aria-label="Fermer le message"
              onClick={() => setPageError("")}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* INFORMATION DE SOUTIEN ET URGENCES */}

        <section className="rounded-3xl border border-rose-200 bg-rose-50 p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-white p-3 text-rose-600">
              <PhoneCall className="h-6 w-6" />
            </div>

            <div className="min-w-0 flex-1">
              <h2 className="font-bold text-rose-900">
                Besoin de parler à quelqu'un ?
              </h2>

              <p className="mt-2 text-sm leading-6 text-rose-900/80">
                Pour les coordonnées et horaires des services d'écoute de
                l'école, vérifie les informations auprès d'une source
                officielle de l'ENSA ou de l'Université.
              </p>

              <h3 className="mt-4 font-semibold text-rose-900">
                Danger immédiat au Maroc ?
              </h3>

              <p className="mt-1 text-sm leading-6 text-rose-900/80">
                Ces numéros sont couramment indiqués au Maroc, mais leur
                validité et leur disponibilité à Tanger n'ont pas été
                vérifiées ici. Vérifie-les auprès d'une source officielle
                locale avant de publier cette page.
              </p>

              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                <a
                  href="tel:15"
                  aria-label="Appeler le 15, Protection civile et secours"
                  className="rounded-xl border border-rose-200 bg-white px-4 py-3 text-rose-900 hover:bg-rose-100"
                >
                  <span className="block text-lg font-bold">15</span>
                  <span className="block text-xs">
                    Protection civile / secours
                  </span>
                </a>

                <a
                  href="tel:19"
                  aria-label="Appeler le 19, police en zone urbaine"
                  className="rounded-xl border border-rose-200 bg-white px-4 py-3 text-rose-900 hover:bg-rose-100"
                >
                  <span className="block text-lg font-bold">19</span>
                  <span className="block text-xs">
                    Police — zone urbaine
                  </span>
                </a>

                <a
                  href="tel:177"
                  aria-label="Appeler le 177, Gendarmerie Royale"
                  className="rounded-xl border border-rose-200 bg-white px-4 py-3 text-rose-900 hover:bg-rose-100"
                >
                  <span className="block text-lg font-bold">177</span>
                  <span className="block text-xs">
                    Gendarmerie Royale — zones rurales ou hors agglomération
                  </span>
                </a>
              </div>

              <p className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-white/70 p-3 text-xs leading-5 text-rose-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Ces numéros sont destinés aux urgences ; ce ne sont pas
                  des lignes d'écoute psychologique. En cas de danger
                  immédiat, contacte le service d'urgence adapté ou rends-toi
                  aux urgences.
                </span>
              </p>
            </div>
          </div>
        </section>

        {/* COLONNES */}

        <div className="grid min-w-0 grid-cols-1 items-start gap-6 xl:grid-cols-2">
          {/* COLONNE BIEN-ÊTRE */}

          <div className="min-w-0 space-y-6">
            {/* SUIVI PERSONNEL */}

            <section className="space-y-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 font-bold text-slate-800">
                    <HeartHandshake className="h-5 w-5 text-rose-600" />
                    Mon suivi personnel
                  </h2>

                  <p className="mt-1 text-xs text-slate-500">
                    Historique associé à ton compte étudiant.
                  </p>
                </div>

                <span className="rounded-full bg-rose-50 px-3 py-1 text-xs font-medium text-rose-700">
                  Espace personnel
                </span>
              </div>

              <form onSubmit={handleSaveStress} className="space-y-4">
                <div>
                  <label
                    htmlFor="stress-level"
                    className="mb-2 block text-sm font-medium text-slate-700"
                  >
                    Comment te sens-tu aujourd'hui ?{" "}
                    <span className="font-semibold text-rose-700">
                      {STRESS_LABELS[stressLevel].label}
                    </span>
                  </label>

                  <input
                    id="stress-level"
                    type="range"
                    min={1}
                    max={5}
                    value={stressLevel}
                    onChange={(event) =>
                      setStressLevel(Number(event.target.value))
                    }
                    className="w-full accent-rose-600"
                  />

                  <div className="flex justify-between text-[11px] text-slate-400">
                    <span>Serein</span>
                    <span>Modéré</span>
                    <span>Surchargé</span>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="stress-note"
                    className="mb-1 block text-xs font-medium text-slate-600"
                  >
                    Note personnelle — facultative
                  </label>

                  <input
                    id="stress-note"
                    type="text"
                    maxLength={300}
                    placeholder="Ex. : révisions, DS, besoin d'une pause..."
                    value={stressNote}
                    onChange={(event) => setStressNote(event.target.value)}
                    className={inputStyle}
                  />

                  <p className="mt-1 text-right text-[11px] text-slate-400">
                    {stressNote.length}/300
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={savingLog}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-3 text-sm font-semibold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {savingLog && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}

                  {savingLog ? "Enregistrement..." : "Enregistrer mon état"}
                </button>
              </form>

              {logs.length > 0 && (
                <div className="space-y-3 border-t border-slate-100 pt-4">
                  <h3 className="text-sm font-semibold text-slate-700">
                    Mes cinq entrées récentes
                  </h3>

                  {logs.map((log) => {
                    const stress =
                      STRESS_LABELS[Number(log.stress_level)] ||
                      STRESS_LABELS[3];

                    return (
                      <article
                        key={log.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3"
                      >
                        <div className="min-w-0">
                          <span
                            className={`inline-block rounded-lg px-2 py-1 text-xs font-semibold ${stress.color}`}
                          >
                            {stress.label}
                          </span>

                          <p className="mt-1 text-xs text-slate-500">
                            {formatLogDate(log.created_at)}
                          </p>

                          {log.note && (
                            <p className="mt-1 break-words text-sm text-slate-700">
                              {log.note}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={deletingLogId === log.id}
                          onClick={() => handleDeleteLog(log.id)}
                          aria-label="Supprimer cette entrée"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                        >
                          {deletingLogId === log.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}

                          Supprimer
                        </button>
                      </article>
                    );
                  })}
                </div>
              )}

              <p className="border-t border-slate-100 pt-3 text-xs leading-5 text-slate-500">
                Pour garantir la confidentialité de cet historique, la
                table <code>wellness_logs</code> doit avoir des politiques
                RLS qui limitent chaque étudiant à ses propres lignes.
              </p>
            </section>

            {/* MUR D'ENTRAIDE */}

            <section className="space-y-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 font-bold text-slate-800">
                    <MessageSquareHeart className="h-5 w-5 text-indigo-600" />
                    Mur d'entraide ({posts.length})
                  </h2>

                  <p className="mt-1 text-xs text-slate-500">
                    Conseils et encouragements entre étudiants.
                  </p>
                </div>

                <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
                  <EyeOff className="h-3.5 w-3.5" />
                  Nom non affiché sur le fil
                </span>
              </div>

              <div className="rounded-xl border border-indigo-100 bg-indigo-50 p-3 text-xs leading-5 text-indigo-900">
                Le fil n'affiche pas ton nom. Cela ne constitue pas une
                garantie d'anonymat absolu : ne partage pas ton adresse,
                ton numéro, ton mot de passe ou des détails qui pourraient
                t'identifier.
              </div>

              <form onSubmit={handlePostAnonymous} className="space-y-3">
                <label
                  htmlFor="post-category"
                  className="block text-xs font-medium text-slate-600"
                >
                  Catégorie
                </label>

                <select
                  id="post-category"
                  value={postCategory}
                  onChange={(event) => setPostCategory(event.target.value)}
                  className={inputStyle}
                >
                  <option value="Motivation & Examens">
                    Motivation & examens
                  </option>

                  <option value="Conseil d'organisation">
                    Conseil d'organisation
                  </option>

                  <option value="Besoin d'encouragement">
                    Besoin d'encouragement
                  </option>
                </select>

                <label
                  htmlFor="post-content"
                  className="block text-xs font-medium text-slate-600"
                >
                  Ton message
                </label>

                <textarea
                  id="post-content"
                  rows={3}
                  required
                  maxLength={400}
                  placeholder="Partage un conseil ou un mot d'encouragement..."
                  value={postContent}
                  onChange={(event) => setPostContent(event.target.value)}
                  className={inputStyle}
                />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-slate-400">
                    {postContent.length}/400
                  </span>

                  <button
                    type="submit"
                    disabled={postingAnon || !postContent.trim()}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {postingAnon && (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    )}

                    {postingAnon ? "Publication..." : "Publier"}
                  </button>
                </div>
              </form>

              <div className="max-h-[500px] space-y-3 overflow-y-auto border-t border-slate-100 pt-4">
                {posts.length === 0 ? (
                  <div className="rounded-xl bg-slate-50 p-5 text-center">
                    <MessageSquareHeart className="mx-auto h-8 w-8 text-slate-300" />

                    <p className="mt-2 text-sm font-medium text-slate-600">
                      Pas encore de publication
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      Tu peux publier un message de soutien ou un conseil.
                    </p>
                  </div>
                ) : (
                  posts.map((post) => {
                    const key = String(post.id);
                    const replies = repliesByPost[key] || [];
                    const replyOpen = String(openReplyPostId) === key;

                    return (
                      <article
                        key={post.id}
                        className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="rounded-lg bg-indigo-100 px-2.5 py-1 text-xs font-semibold text-indigo-800">
                            {post.category}
                          </span>

                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] text-slate-400">
                              {formatLogDate(post.created_at)}
                            </span>

                            {post.author_id === user.id && (
                              <button
                                type="button"
                                disabled={deletingPostId !== null}
                                onClick={() =>
                                  void handleDeletePost(post)
                                }
                                aria-label="Supprimer mon message"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-[11px] font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {deletingPostId === post.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
                                )}

                                {deletingPostId === post.id
                                  ? "Suppression..."
                                  : "Supprimer mon message"}
                              </button>
                            )}
                          </div>
                        </div>

                        <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-800">
                          {post.content}
                        </p>

                        {post.category === "Besoin d'encouragement" && (
                          <p className="rounded-lg border border-rose-100 bg-rose-50 p-3 text-xs leading-5 text-rose-800">
                            Si tu traverses une période difficile, essaie
                            d'en parler à une personne de confiance ou à un
                            service d'écoute vérifié.
                          </p>
                        )}

                        {replies.length > 0 && (
                          <div className="space-y-2 border-l-2 border-indigo-200 pl-3">
                            {replies.map((reply) => (
                              <div
                                key={reply.id}
                                className="rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-700"
                              >
                                <span className="font-semibold text-indigo-700">
                                  Réponse :
                                </span>{" "}
                                <span className="whitespace-pre-wrap break-words">
                                  {reply.content}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            setOpenReplyPostId(replyOpen ? null : post.id)
                          }
                          className="inline-flex items-center gap-2 rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
                        >
                          <CornerDownRight className="h-4 w-4" />
                          {replyOpen ? "Fermer" : "Répondre"} (
                          {replies.length})
                        </button>

                        {replyOpen && (
                          <form
                            onSubmit={(event) =>
                              handleSendReply(event, post.id)
                            }
                            className="flex flex-col gap-2 sm:flex-row"
                          >
                            <input
                              type="text"
                              required
                              maxLength={400}
                              value={replyDrafts[key] || ""}
                              onChange={(event) =>
                                setReplyDrafts((previous) => ({
                                  ...previous,
                                  [key]: event.target.value,
                                }))
                              }
                              placeholder="Écris une réponse bienveillante..."
                              className={inputStyle}
                            />

                            <button
                              type="submit"
                              disabled={sendingReplyId === post.id}
                              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                            >
                              {sendingReplyId === post.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Send className="h-4 w-4" />
                              )}

                              Envoyer
                            </button>
                          </form>
                        )}
                      </article>
                    );
                  })
                )}
              </div>
            </section>
          </div>

          {/* ASSISTANT FAQ POUR ÉTUDIANTS */}

          <section className="flex min-h-[700px] min-w-0 flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm xl:sticky xl:top-24">
            <div className="bg-gradient-to-r from-blue-700 to-indigo-700 p-5 text-white">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-white/15 p-2.5">
                  <Bot className="h-6 w-6" />
                </div>

                <div>
                  <h2 className="flex items-center gap-2 font-bold">
                    Assistant étudiant
                    <Sparkles className="h-4 w-4" />
                  </h2>

                  <p className="mt-1 text-xs text-blue-100">
                    FAQ de la vie étudiante • Gemini
                  </p>
                </div>
              </div>
            </div>

            {/* QUESTIONS RAPIDES */}

            <div className="space-y-2 border-b border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-semibold text-slate-600">
                Questions suggérées
              </p>

              {FAQ_SUGGESTIONS.map((question) => (
                <button
                  key={question}
                  type="button"
                  disabled={faqLoading}
                  onClick={() => askFaqAI(question)}
                  className="flex w-full items-start gap-2 rounded-xl border border-slate-200 bg-white p-3 text-left text-xs leading-5 text-slate-700 hover:border-blue-300 hover:bg-blue-50 disabled:opacity-50"
                >
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                  <span>{question}</span>
                </button>
              ))}
            </div>

            {/* CONVERSATION */}

            <div
              className="flex-1 space-y-3 overflow-y-auto bg-slate-50/70 p-4"
              aria-live="polite"
            >
              {faqMessages.map((message, index) => (
                <div
                  key={`${index}-${message.role}`}
                  className={`rounded-2xl p-3 text-sm leading-6 ${
                    message.role === "user"
                      ? "ml-6 whitespace-pre-wrap bg-blue-600 text-white"
                      : "mr-4 border border-slate-200 bg-white text-slate-800"
                  }`}
                >
                  {message.role === "user" ? (
                    message.text
                  ) : (
                    <div className="break-words [&_a]:text-blue-700 [&_a]:underline [&_h1]:mb-2 [&_h1]:font-bold [&_h2]:mb-2 [&_h2]:font-bold [&_li]:ml-4 [&_li]:list-disc [&_ol]:ml-4 [&_ol]:list-decimal [&_p]:mb-2 [&_strong]:font-bold [&_ul]:mb-2">
                      <ReactMarkdown
                        components={{
                          a: ({ href, children }) => (
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {children}
                            </a>
                          ),
                        }}
                      >
                        {message.text}
                      </ReactMarkdown>
                    </div>
                  )}
                </div>
              ))}

              {faqLoading && (
                <div className="flex items-center gap-2 rounded-xl border border-blue-100 bg-white p-3 text-xs text-blue-700">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  ENSA AI prépare une réponse...
                </div>
              )}
            </div>

            {/* SAISIE */}

            <form
              onSubmit={(event) => {
                event.preventDefault();
                void askFaqAI();
              }}
              className="border-t border-slate-200 bg-white p-4"
            >
              <div className="flex items-end gap-2">
                <textarea
                  rows={2}
                  maxLength={2000}
                  value={faqInput}
                  onChange={(event) => setFaqInput(event.target.value)}
                  placeholder="Pose une question sur la vie étudiante..."
                  className={`${inputStyle} resize-none`}
                />

                <button
                  type="submit"
                  disabled={faqLoading || !faqInput.trim()}
                  aria-label="Envoyer la question"
                  className="rounded-xl bg-blue-600 p-3 text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {faqLoading ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Send className="h-5 w-5" />
                  )}
                </button>
              </div>

              <p className="mt-3 text-[11px] leading-5 text-slate-500">
                Les réponses sont indicatives. L'assistant n'est pas un
                service officiel et ne consulte pas encore une base
                documentaire de procédures validées. Vérifie les
                informations importantes auprès de l'établissement.
              </p>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}
