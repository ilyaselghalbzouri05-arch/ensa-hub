"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import {
  ArrowLeft,
  HeartHandshake,
  PhoneCall,
  MessageSquareHeart,
  Bot,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  CornerDownRight,
} from "lucide-react";

const STRESS_LABELS: Record<number, { label: string; color: string }> = {
  1: { label: "1 — Très serein", color: "bg-emerald-100 text-emerald-800" },
  2: { label: "2 — Calme", color: "bg-teal-100 text-teal-800" },
  3: { label: "3 — Charge modérée", color: "bg-amber-100 text-amber-800" },
  4: { label: "4 — Stress élevé (Examens/Projets)", color: "bg-orange-100 text-orange-800" },
  5: { label: "5 — Surcharge / Besoin de soutien", color: "bg-red-100 text-red-800" },
};

const formatLogDate = (iso?: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const day = d.toLocaleDateString("fr-FR", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  const time = d.toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${day} • ${time}`;
};

type AnonymousReply = {
  id: number | string;
  post_id: number | string;
  content: string;
  created_at: string;
};

export default function BienEtrePage() {
  const [user, setUser] = useState<any>(null);

  // 1. Suivi du stress (strictement privé)
  const [stressLevel, setStressLevel] = useState<number>(3);
  const [stressNote, setStressNote] = useState("");
  const [logs, setLogs] = useState<any[]>([]);
  const [savingLog, setSavingLog] = useState(false);
  const [deletingLogId, setDeletingLogId] = useState<string | number | null>(null);

  // 2. Mur d'entraide anonyme + réponses
  const [posts, setPosts] = useState<any[]>([]);
  const [repliesByPost, setRepliesByPost] = useState<Record<string, AnonymousReply[]>>({});
  const [openReplyPostId, setOpenReplyPostId] = useState<string | number | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [sendingReplyId, setSendingReplyId] = useState<string | number | null>(null);
  const [postCategory, setPostCategory] = useState("Motivation & Examens");
  const [postContent, setPostContent] = useState("");
  const [postingAnon, setPostingAnon] = useState(false);
  const [deletingPostId, setDeletingPostId] = useState<string | number | null>(null);

  // 3. Chatbot FAQ Procédures ENSA
  const [faqInput, setFaqInput] = useState("");
  const [faqMessages, setFaqMessages] = useState<{ role: "user" | "ai"; text: string }[]>([
    {
      role: "ai",
      text: "Bonjour ! Je suis l'assistant administratif de l'ENSA Tanger. Pose-moi tes questions sur les attestations de scolarité, conventions de stage, absences justifiées, rattrapages ou la vie étudiante.",
    },
  ]);
  const [faqLoading, setFaqLoading] = useState(false);

  const fetchWellnessData = async () => {
    const { data: authData } = await supabase.auth.getUser();
    if (authData.user) {
      setUser(authData.user);
      const { data: myLogs } = await supabase
        .from("wellness_logs")
        .select("*")
        .eq("user_id", authData.user.id)
        .order("created_at", { ascending: false })
        .limit(5);
      setLogs((myLogs || []).filter((l) => l.user_id === authData.user.id));
    } else {
      setUser(null);
      setLogs([]);
    }

    const { data: anonPosts } = await supabase
      .from("anonymous_posts")
      .select("*")
      .order("created_at", { ascending: false });
    const postList = anonPosts || [];
    setPosts(postList);

    if (postList.length > 0) {
      const ids = postList.map((p) => p.id);
      const { data: anonReplies } = await supabase
        .from("anonymous_replies")
        .select("*")
        .in("post_id", ids)
        .order("created_at", { ascending: true });

      const grouped: Record<string, AnonymousReply[]> = {};
      for (const r of anonReplies || []) {
        const key = String(r.post_id);
        if (!grouped[key]) grouped[key] = [];
        grouped[key].push(r);
      }
      setRepliesByPost(grouped);
    } else {
      setRepliesByPost({});
    }
  };

  useEffect(() => {
    fetchWellnessData();
  }, []);

  // Enregistrer le niveau de stress personnel
  const handleSaveStress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      alert("Veuillez vous connecter pour enregistrer votre baromètre de stress.");
      return;
    }
    setSavingLog(true);
    try {
      const { error } = await supabase.from("wellness_logs").insert({
        user_id: user.id,
        stress_level: stressLevel,
        note: stressNote.trim(),
      });
      if (error) throw error;
      setStressNote("");
      await fetchWellnessData();
    } catch (err: any) {
      alert("Erreur : " + err.message);
    } finally {
      setSavingLog(false);
    }
  };

  // Supprimer un suivi de stress personnel
  const handleDeleteLog = async (id: string | number) => {
    if (!user) return;
    if (!window.confirm("Voulez-vous vraiment supprimer cet enregistrement ?")) return;

    setDeletingLogId(id);
    try {
      const { error } = await supabase
        .from("wellness_logs")
        .delete()
        .eq("id", id)
        .eq("user_id", user.id);
      if (error) throw error;
      await fetchWellnessData();
    } catch (err: any) {
      alert("Erreur suppression : " + err.message);
    } finally {
      setDeletingLogId(null);
    }
  };

  // Publier un message 100% anonyme
  const handlePostAnonymous = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postContent.trim()) return;
    setPostingAnon(true);
    try {
      const { error } = await supabase.from("anonymous_posts").insert({
        category: postCategory,
        content: postContent.trim(),
      });
      if (error) throw error;
      setPostContent("");
      await fetchWellnessData();
    } catch (err: any) {
      alert("Erreur : " + err.message);
    } finally {
      setPostingAnon(false);
    }
  };

  // Publier une réponse anonyme sur un message
  const handleSendReply = async (e: React.FormEvent, postId: string | number) => {
    e.preventDefault();
    const key = String(postId);
    const text = (replyDrafts[key] || "").trim();
    if (!text) return;

    setSendingReplyId(postId);
    try {
      const { error } = await supabase.from("anonymous_replies").insert({
        post_id: postId,
        content: text,
      });
      if (error) throw error;
      setReplyDrafts((prev) => ({ ...prev, [key]: "" }));
      setOpenReplyPostId(null);
      await fetchWellnessData();
    } catch (err: any) {
      alert("Erreur réponse : " + err.message);
    } finally {
      setSendingReplyId(null);
    }
  };

  // Supprimer un message anonyme (modération / compte connecté)
  const handleDeletePost = async (id: string | number) => {
    if (!user) {
      alert("Veuillez vous connecter pour supprimer un message.");
      return;
    }
    if (!window.confirm("Voulez-vous vraiment supprimer ce message anonyme ?")) return;

    setDeletingPostId(id);
    try {
      const { error } = await supabase
        .from("anonymous_posts")
        .delete()
        .eq("id", id);
      if (error) throw error;
      await fetchWellnessData();
    } catch (err: any) {
      alert("Erreur suppression : " + err.message);
    } finally {
      setDeletingPostId(null);
    }
  };

  // Interroger le Chatbot FAQ École
  const askFaqAI = async (presetQuestion?: string) => {
    const question = (presetQuestion ?? faqInput).trim();
    if (!question || faqLoading) return;

    const updated = [...faqMessages, { role: "user" as const, text: question }];
    setFaqMessages(updated);
    if (!presetQuestion) setFaqInput("");
    setFaqLoading(true);

    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "faq",
          prompt: question,
        }),
      });
      const data = await res.json();
      setFaqMessages([
        ...updated,
        { role: "ai", text: data.reply || data.error || "Erreur de réponse." },
      ]);
    } catch {
      setFaqMessages([
        ...updated,
        { role: "ai", text: "Impossible de joindre l'assistant pour le moment." },
      ]);
    } finally {
      setFaqLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex items-center gap-2.5 p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
            title="Retour à l'accueil"
          >
            <ArrowLeft className="w-5 h-5" />
            <img
              src="/logo-ensa-tanger.png"
              alt="Logo ENSA Tanger"
              className="h-9 w-auto object-contain shrink-0"
            />
          </Link>
          <div>
            <h1 className="text-lg font-bold text-rose-700">
              4. Bien-être, Entraide &amp; FAQ École
            </h1>
            <p className="text-xs text-slate-500">
              Suivi personnel du stress, soutien psychologique, mur anonyme et assistant procédures
            </p>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Colonne Gauche : Bien-être & Entraide Anonyme (7 colonnes) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Contacts d'aide & Écoute */}
          <section className="bg-rose-50 border border-rose-200 rounded-2xl p-6">
            <h2 className="font-bold text-rose-900 flex items-center gap-2 mb-3">
              <PhoneCall className="w-5 h-5 text-rose-600" />
              Contacts d&apos;Écoute &amp; Aide Psychologique
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="bg-white p-3.5 rounded-xl border border-rose-100">
                <p className="font-bold text-slate-900">Cellule d&apos;Écoute Étudiante UAE / ENSA</p>
                <p className="text-slate-600 mt-1">
                  Accompagnement confidentiel et orientation médicale sur le campus de Boukhalef.
                </p>
                <p className="font-semibold text-rose-700 mt-1.5">
                  Service Affaires Estudiantines — Bloc Administration
                </p>
              </div>
              <div className="bg-white p-3.5 rounded-xl border border-rose-100">
                <p className="font-bold text-slate-900">Ligne d&apos;Écoute &amp; Soutien (Maroc)</p>
                <p className="text-slate-600 mt-1">
                  Écoute anonyme et gratuite en cas de détresse psychologique ou d&apos;urgence.
                </p>
                <p className="font-semibold text-rose-700 mt-1.5">
                  SOS Détresse / Urgences : 141 (SAMU) • 19 (Police)
                </p>
              </div>
            </div>
          </section>

          {/* Baromètre personnel du stress */}
          <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-bold text-slate-800 flex items-center gap-2">
                <HeartHandshake className="w-5 h-5 text-rose-600" />
                Mon Baromètre de Stress (Confidentiel)
              </h2>
              <span className="text-[11px] text-slate-500">Visible uniquement par toi</span>
            </div>

            <form onSubmit={handleSaveStress} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Comment te sens-tu aujourd&apos;hui ? ({STRESS_LABELS[stressLevel]?.label})
                </label>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={stressLevel}
                  onChange={(e) => setStressLevel(Number(e.target.value))}
                  className="w-full accent-rose-600"
                />
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>1 (Serein)</span>
                  <span>3 (Modéré)</span>
                  <span>5 (Surchargé)</span>
                </div>
              </div>

              <input
                type="text"
                placeholder="Note personnelle (ex: Préparation DS d'Analyse, besoin de pause...)"
                value={stressNote}
                onChange={(e) => setStressNote(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />

              <button
                type="submit"
                disabled={savingLog}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 disabled:opacity-50"
              >
                {savingLog ? "Enregistrement..." : "Enregistrer mon état du jour"}
              </button>
            </form>

            {!user && (
              <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
                Connecte-toi pour enregistrer et consulter ton historique privé.
              </p>
            )}

            {user && logs.length > 0 && (
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <p className="text-xs font-semibold text-slate-500">Ton historique récent :</p>
                {logs.map((l) => (
                  <div
                    key={l.id}
                    className="flex items-center justify-between gap-2 text-xs bg-slate-50 p-2.5 rounded-lg"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span
                        className={`px-2 py-0.5 rounded font-semibold shrink-0 ${STRESS_LABELS[l.stress_level]?.color}`}
                      >
                        {STRESS_LABELS[l.stress_level]?.label}
                      </span>
                      <span className="text-[11px] text-slate-400 shrink-0">
                        {formatLogDate(l.created_at)}
                      </span>
                      <span className="text-slate-600 truncate">{l.note || "—"}</span>
                    </div>
                    {l.user_id === user.id && (
                      <button
                        type="button"
                        disabled={deletingLogId === l.id}
                        onClick={() => handleDeleteLog(l.id)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-red-200 text-red-600 hover:bg-red-50 text-[11px] font-medium disabled:opacity-50 shrink-0"
                        title="Supprimer"
                      >
                        <Trash2 className="w-3 h-3" />
                        {deletingLogId === l.id ? "..." : "Supprimer"}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Mur d'Entraide Anonyme */}
          <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-slate-800 flex items-center gap-2">
                <MessageSquareHeart className="w-5 h-5 text-indigo-600" />
                Espace d&apos;Entraide &amp; Soutien Anonyme ({posts.length})
              </h2>
              <span className="text-xs text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full flex items-center gap-1 font-medium">
                <ShieldCheck className="w-3.5 h-3.5" /> 100% Anonyme
              </span>
            </div>

            <form onSubmit={handlePostAnonymous} className="space-y-3">
              <select
                value={postCategory}
                onChange={(e) => setPostCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="Motivation & Examens">Motivation &amp; Examens</option>
                <option value="Conseil d'organisation">Conseil d&apos;organisation</option>
                <option value="Besoin d'encouragement">Besoin d&apos;encouragement</option>
              </select>
              <textarea
                rows={2}
                required
                maxLength={400}
                placeholder="Partage un conseil, un mot d'encouragement ou ce que tu traverses sans révéler ton identité..."
                value={postContent}
                onChange={(e) => setPostContent(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={postingAnon}
                className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
              >
                {postingAnon ? "Publication..." : "Publier anonymement"}
              </button>
            </form>

            <div className="space-y-3 max-h-96 overflow-y-auto pr-1 pt-2">
              {posts.map((p) => {
                const key = String(p.id);
                const postReplies = repliesByPost[key] || [];
                const isReplyOpen = openReplyPostId === p.id;

                return (
                  <div
                    key={p.id}
                    className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-block px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-semibold">
                        {p.category}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenReplyPostId(isReplyOpen ? null : p.id)
                          }
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-indigo-200 text-indigo-700 hover:bg-indigo-50 text-[11px] font-medium"
                        >
                          <CornerDownRight className="w-3 h-3" />
                          Répondre ({postReplies.length})
                        </button>
                        {user && (
                          <button
                            type="button"
                            disabled={deletingPostId === p.id}
                            onClick={() => handleDeletePost(p.id)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-red-200 text-red-600 hover:bg-red-50 text-[11px] font-medium disabled:opacity-50 shrink-0"
                            title="Supprimer ce message"
                          >
                            <Trash2 className="w-3 h-3" />
                            {deletingPostId === p.id ? "..." : "Supprimer"}
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-slate-800 text-sm leading-relaxed">{p.content}</p>

                    {p.category === "Besoin d'encouragement" && (
                      <p className="text-[11px] text-rose-700 bg-rose-50 border border-rose-100 rounded-lg px-2.5 py-1.5">
                        Besoin d&apos;un soutien immédiat ? Cellule d&apos;Écoute ENSA (Bloc Admin) ou 141.
                      </p>
                    )}

                    {postReplies.length > 0 && (
                      <div className="pl-3 border-l-2 border-indigo-200 space-y-1.5">
                        {postReplies.map((r) => (
                          <div
                            key={r.id}
                            className="bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-700"
                          >
                            <span className="font-semibold text-indigo-700 mr-1.5">
                              Anonyme :
                            </span>
                            {r.content}
                          </div>
                        ))}
                      </div>
                    )}

                    {isReplyOpen && (
                      <form
                        onSubmit={(e) => handleSendReply(e, p.id)}
                        className="flex gap-2 pt-1"
                      >
                        <input
                          type="text"
                          required
                          maxLength={400}
                          value={replyDrafts[key] || ""}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({
                              ...prev,
                              [key]: e.target.value,
                            }))
                          }
                          placeholder="Écrire un mot de soutien anonyme..."
                          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                        />
                        <button
                          type="submit"
                          disabled={sendingReplyId === p.id}
                          className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50"
                        >
                          {sendingReplyId === p.id ? "..." : "Envoyer"}
                        </button>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Colonne Droite : Chatbot Administratif FAQ École (5 colonnes) */}
        <div className="lg:col-span-5">
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col h-[720px] sticky top-6">
            <div className="p-4 border-b border-slate-200 bg-slate-900 text-white rounded-t-2xl">
              <div className="flex items-center gap-2 font-bold">
                <Bot className="w-5 h-5 text-blue-400" />
                <span>Chatbot FAQ &amp; Procédures ENSA Tanger</span>
              </div>
              <p className="text-xs text-slate-300 mt-1">
                Attestations, conventions de stage, absences, rattrapages
              </p>
            </div>

            {/* Questions fréquentes en 1 clic */}
            <div className="p-2.5 bg-slate-100 border-b border-slate-200 flex flex-wrap gap-1.5">
              <button
                type="button"
                disabled={faqLoading}
                onClick={() =>
                  askFaqAI("Comment obtenir une attestation de scolarité ou un relevé de notes à l'ENSA Tanger ?")
                }
                className="text-xs bg-white border border-slate-300 text-slate-700 px-2.5 py-1 rounded-lg hover:bg-slate-50 flex items-center gap-1 disabled:opacity-50"
              >
                <Sparkles className="w-3 h-3 text-blue-600" /> Attestation de scolarité
              </button>
              <button
                type="button"
                disabled={faqLoading}
                onClick={() =>
                  askFaqAI("Quelle est la procédure pour demander et signer une convention de stage ?")
                }
                className="text-xs bg-white border border-slate-300 text-slate-700 px-2.5 py-1 rounded-lg hover:bg-slate-50 flex items-center gap-1 disabled:opacity-50"
              >
                <Sparkles className="w-3 h-3 text-blue-600" /> Convention de stage
              </button>
              <button
                type="button"
                disabled={faqLoading}
                onClick={() =>
                  askFaqAI("Comment justifier une absence à un TP ou un contrôle continu ?")
                }
                className="text-xs bg-white border border-slate-300 text-slate-700 px-2.5 py-1 rounded-lg hover:bg-slate-50 flex items-center gap-1 disabled:opacity-50"
              >
                <Sparkles className="w-3 h-3 text-blue-600" /> Justifier une absence
              </button>
            </div>

            {/* Fil de discussion */}
            <div className="flex-1 p-4 overflow-y-auto space-y-3">
              {faqMessages.map((m, idx) => (
                <div
                  key={idx}
                  className={`p-3 rounded-xl text-sm whitespace-pre-wrap ${
                    m.role === "user"
                      ? "bg-slate-900 text-white ml-8"
                      : "bg-slate-100 text-slate-800 mr-8"
                  }`}
                >
                  {m.text}
                </div>
              ))}
              {faqLoading && (
                <div className="text-xs text-slate-500 italic">
                  Recherche de la procédure...
                </div>
              )}
            </div>

            {/* Saisie */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                askFaqAI();
              }}
              className="p-3 border-t border-slate-200 flex gap-2"
            >
              <input
                type="text"
                value={faqInput}
                onChange={(e) => setFaqInput(e.target.value)}
                placeholder="Posez votre question administrative..."
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={faqLoading}
                className="p-2.5 rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}
