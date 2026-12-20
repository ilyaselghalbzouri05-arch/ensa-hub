"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import { supabase } from "@/lib/supabase";
import {
  ArrowLeft,
  Upload,
  FileText,
  Bot,
  Send,
  BellPlus,
  Sparkles,
  ExternalLink,
  Trash2,
} from "lucide-react";

type ChatMessage = { role: "user" | "ai"; text: string };

const ENGINEERING_LEVELS = ["CI1", "CI2", "CI3"] as const;

const FILIERES_ENSA_TANGER = [
  { value: "GINF", label: "GINF — Génie Informatique" },
  { value: "GSR", label: "GSR — Génie Systèmes et Réseaux" },
  { value: "GSEA", label: "GSEA — Génie des Systèmes Électroniques et Automatique" },
  { value: "GIND", label: "GIND — Génie Industriel" },
  { value: "G2EI", label: "G2EI — Génie Énergétique et Environnement Industriel" },
  { value: "CSI", label: "CSI — Cybersecurity and Cyberintelligence" },
] as const;

function isEngineeringLevel(lvl: string): boolean {
  return (ENGINEERING_LEVELS as readonly string[]).includes(lvl);
}

function extractStoragePathFromPublicUrl(
  publicUrl: string,
  bucketName: string
): string | null {
  try {
    const url = new URL(publicUrl);
    const marker = `/storage/v1/object/public/${bucketName}/`;
    const idx = url.pathname.indexOf(marker);
    if (idx === -1) return null;
    return decodeURIComponent(url.pathname.slice(idx + marker.length));
  } catch {
    return null;
  }
}

export default function AcademiquePage() {
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);

  // États pour les documents (TDs / Examens)
  const [resources, setResources] = useState<any[]>([]);
  const [filterLevel, setFilterLevel] = useState("all");
  const [filterFiliere, setFilterFiliere] = useState("all");
  const [title, setTitle] = useState("");
  const [moduleName, setModuleName] = useState("");
  const [level, setLevel] = useState("1AP");
  const [filiere, setFiliere] = useState("");
  const [docType, setDocType] = useState("TD");
  const [summaryText, setSummaryText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deletingDocId, setDeletingDocId] = useState<string | number | null>(null);

  // États pour les alertes emploi du temps
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [alertTitle, setAlertTitle] = useState("");
  const [alertMessage, setAlertMessage] = useState("");
  const [alertLevel, setAlertLevel] = useState("1AP");
  const [alertFiliere, setAlertFiliere] = useState("");
  const [postingAlert, setPostingAlert] = useState(false);
  const [deletingAnnouncementId, setDeletingAnnouncementId] = useState<string | number | null>(null);

  // États pour le Chatbot IA
  const [selectedDoc, setSelectedDoc] = useState<any>(null);
  const [chatInput, setChatInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "ai",
      text: "Bonjour ! Sélectionne un TD/Examen dans la liste ou colle un exercice, et demande-moi une explication détaillée ou de générer un exercice similaire pour t'entraîner.",
    },
  ]);
  const [aiLoading, setAiLoading] = useState(false);

  const fetchData = async () => {
    const { data: authData } = await supabase.auth.getUser();
    if (authData.user) {
      setUser(authData.user);
      const { data: prof } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", authData.user.id)
        .maybeSingle();
      setProfile(prof);
    } else {
      setUser(null);
      setProfile(null);
    }

    const { data: docs, error: docsError } = await supabase
      .from("academic_resources")
      .select("*")
      .order("created_at", { ascending: false });

    if (docsError) {
      console.error("Erreur chargement academic_resources:", docsError);
    }
    setResources(docs || []);

    const { data: alerts, error: alertsError } = await supabase
      .from("announcements")
      .select("*")
      .order("created_at", { ascending: false });

    if (alertsError) {
      console.error("Erreur chargement announcements:", alertsError);
    }
    setAnnouncements(alerts || []);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const requireAuth = () => {
    if (!user) {
      alert("Veuillez vous connecter pour effectuer cette action.");
      return false;
    }
    return true;
  };

  // Upload d'un fichier vers Supabase Storage + insertion en base
  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireAuth()) return;

    const cleanTitle = title.trim();
    const cleanModule = moduleName.trim();
    if (!cleanTitle || !cleanModule) {
      alert("Veuillez renseigner le titre et le module.");
      return;
    }

    const isEng = isEngineeringLevel(level);
    if (isEng && !filiere) {
      alert("Veuillez choisir la filière du cycle ingénieur.");
      return;
    }

    setUploading(true);

    try {
      let publicUrl = "";

      if (file) {
        const rawExt = file.name.split(".").pop()?.toLowerCase() || "bin";
        const safeExt = rawExt.replace(/[^a-z0-9]/g, "") || "bin";
        const fileName = `${user.id}/${Date.now()}-${Math.random()
          .toString(36)
          .substring(2)}.${safeExt}`;

        const { error: uploadError } = await supabase.storage
          .from("academic-files")
          .upload(fileName, file);

        if (uploadError) throw uploadError;

        const { data: urlData } = supabase.storage
          .from("academic-files")
          .getPublicUrl(fileName);
        publicUrl = urlData?.publicUrl || "";
      }

      const { error: insertError } = await supabase.from("academic_resources").insert({
        title: cleanTitle,
        module: cleanModule,
        level,
        filiere: isEng ? filiere : null,
        type: docType,
        file_url: publicUrl,
        content_summary: summaryText.trim(),
        uploaded_by: user.id,
      });

      if (insertError) throw insertError;

      setTitle("");
      setModuleName("");
      setFiliere("");
      setSummaryText("");
      setFile(null);
      await fetchData();
    } catch (err: any) {
      alert("Erreur lors du partage : " + (err?.message || "Erreur inconnue"));
    } finally {
      setUploading(false);
    }
  };

  // Supprimer un document partagé (+ fichier Storage si présent)
  const handleDeleteDoc = async (doc: any) => {
    if (!requireAuth()) return;
    if (!window.confirm("Voulez-vous vraiment supprimer ce document ?")) return;

    setDeletingDocId(doc.id);
    try {
      if (typeof doc.file_url === "string" && doc.file_url.trim()) {
        const storagePath = extractStoragePathFromPublicUrl(
          doc.file_url,
          "academic-files"
        );
        if (storagePath) {
          const { error: storageError } = await supabase.storage
            .from("academic-files")
            .remove([storagePath]);
          if (storageError) {
            console.error("Erreur suppression fichier Storage:", storageError);
          }
        }
      }

      const { error } = await supabase
        .from("academic_resources")
        .delete()
        .eq("id", doc.id);
      if (error) throw error;

      if (selectedDoc?.id === doc.id) {
        setSelectedDoc(null);
      }
      await fetchData();
    } catch (err: any) {
      alert("Erreur suppression : " + (err?.message || "Erreur inconnue"));
    } finally {
      setDeletingDocId(null);
    }
  };

  // Publication d'une notification d'emploi du temps
  const handlePostAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireAuth()) return;

    const isEng = isEngineeringLevel(alertLevel);
    if (isEng && !alertFiliere) {
      alert("Veuillez choisir la filière du cycle ingénieur pour cette alerte.");
      return;
    }

    setPostingAlert(true);
    try {
      const { error } = await supabase.from("announcements").insert({
        title: alertTitle.trim(),
        message: alertMessage.trim(),
        target_level: alertLevel,
        target_filiere: isEng ? alertFiliere : null,
        author_id: user.id,
      });
      if (error) throw error;
      setAlertTitle("");
      setAlertMessage("");
      setAlertFiliere("");
      await fetchData();
      alert("Notification publiée avec succès !");
    } catch (err: any) {
      alert("Erreur : " + (err?.message || "Erreur inconnue"));
    } finally {
      setPostingAlert(false);
    }
  };

  // Supprimer une alerte emploi du temps
  const handleDeleteAnnouncement = async (id: string | number) => {
    if (!requireAuth()) return;
    if (!window.confirm("Voulez-vous vraiment supprimer cette alerte ?")) return;

    setDeletingAnnouncementId(id);
    try {
      const { error } = await supabase
        .from("announcements")
        .delete()
        .eq("id", id);
      if (error) throw error;
      await fetchData();
    } catch (err: any) {
      alert("Erreur suppression : " + (err?.message || "Erreur inconnue"));
    } finally {
      setDeletingAnnouncementId(null);
    }
  };

  // Envoi d'une question au Chatbot Tuteur IA (avec document + fileUrl)
  const sendToAI = async (customPrompt?: string, docOverride?: any) => {
    const question = (customPrompt ?? chatInput).trim();
    if (!question || aiLoading) return;

    const targetDoc = docOverride !== undefined ? docOverride : selectedDoc;
    setMessages((prev) => [...prev, { role: "user", text: question }]);
    if (!customPrompt) {
      setChatInput("");
    }
    setAiLoading(true);

    const filiereLabel = targetDoc?.filiere ? `, Filière ${targetDoc.filiere}` : "";
    const context = targetDoc
      ? `Document sélectionné : ${targetDoc.title} (${targetDoc.type} - Module ${targetDoc.module}, Niveau ${targetDoc.level}${filiereLabel}). Contenu / Énoncé : ${targetDoc.content_summary || "Non renseigné"}`
      : "Aucun document spécifique sélectionné.";

    const fileUrl =
      typeof targetDoc?.file_url === "string" && targetDoc.file_url.trim()
        ? targetDoc.file_url.trim()
        : undefined;

    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "document",
          prompt: question,
          documentContext: context,
          fileUrl,
        }),
      });

      const data = await res.json().catch(() => ({}));
      const replyText = res.ok
        ? data.reply || "Aucune réponse reçue."
        : data.error || data.reply || `Erreur API (${res.status}).`;

      setMessages((prev) => [...prev, { role: "ai", text: replyText }]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "ai", text: "Erreur de connexion avec l'assistant IA." },
      ]);
    } finally {
      setAiLoading(false);
    }
  };

  // Sélectionne le document et lance immédiatement l'analyse étape par étape
  const handleAnalyzeDoc = (doc: any) => {
    setSelectedDoc(doc);
    sendToAI(
      "Explique-moi étape par étape la méthode pour résoudre ce document.",
      doc
    );
  };

  const filteredResources = resources.filter((r) => {
    const matchesLevel = filterLevel === "all" || r.level === filterLevel;
    const matchesFiliere =
      filterFiliere === "all" || r.filiere === filterFiliere;
    return matchesLevel && matchesFiliere;
  });

  const filteredAnnouncements = announcements.filter((a) => {
    const matchesLevel = filterLevel === "all" || a.target_level === filterLevel;
    const matchesFiliere =
      filterFiliere === "all" ||
      !a.target_filiere ||
      a.target_filiere === filterFiliere;
    return matchesLevel && matchesFiliere;
  });

  const showFiliereFilter =
    filterLevel === "all" || isEngineeringLevel(filterLevel);

  const isEngineeringAlert = isEngineeringLevel(alertLevel);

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
            <h1 className="text-lg font-bold text-blue-700">
              1. Académique &amp; Assistant IA
            </h1>
            <p className="text-xs text-slate-500">
              TDs, anciens examens, tuteur IA et alertes de cours
            </p>
          </div>
        </div>
        {profile?.full_name && (
          <span className="text-xs text-slate-600 hidden sm:inline">
            {profile.full_name}
          </span>
        )}
      </header>

      <main className="max-w-7xl mx-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Colonne Gauche : Bibliothèque & Formulaires (7 colonnes) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Liste des TDs / Examens */}
          <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h2 className="font-bold text-slate-800 flex items-center gap-2">
                <FileText className="w-5 h-5 text-blue-600" />
                Ressources partagées ({filteredResources.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={filterLevel}
                  onChange={(e) => {
                    const nextLevel = e.target.value;
                    setFilterLevel(nextLevel);
                    if (
                      nextLevel !== "all" &&
                      !isEngineeringLevel(nextLevel)
                    ) {
                      setFilterFiliere("all");
                    }
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                >
                  <option value="all">Tous les niveaux</option>
                  <option value="1AP">1AP</option>
                  <option value="2AP">2AP</option>
                  <option value="CI1">Cycle Ingénieur 1A</option>
                  <option value="CI2">Cycle Ingénieur 2A</option>
                  <option value="CI3">Cycle Ingénieur 3A</option>
                </select>

                {showFiliereFilter && (
                  <select
                    value={filterFiliere}
                    onChange={(e) => setFilterFiliere(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  >
                    <option value="all">Toutes les filières</option>
                    {FILIERES_ENSA_TANGER.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.value}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {filteredResources.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 text-center">
                Aucun document pour ce filtre. Soyez le premier à en partager un
                ci-dessous !
              </p>
            ) : (
              <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                {filteredResources.map((doc) => (
                  <div
                    key={doc.id}
                    className={`p-4 rounded-xl border transition ${selectedDoc?.id === doc.id
                      ? "border-blue-500 bg-blue-50/40"
                      : "border-slate-200 hover:border-blue-300"
                      }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-block px-2 py-0.5 text-xs font-semibold rounded bg-blue-100 text-blue-700 mr-2">
                          {doc.level}
                          {doc.filiere ? ` • ${doc.filiere}` : ""} • {doc.type}
                        </span>
                        <span className="text-xs font-medium text-slate-500">
                          {doc.module}
                        </span>
                        <h3 className="font-semibold text-slate-900 mt-1">
                          {doc.title}
                        </h3>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {doc.file_url && (
                          <a
                            href={doc.file_url}
                            target="_blank"
                            rel="noreferrer"
                            className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs flex items-center gap-1"
                          >
                            <ExternalLink className="w-3.5 h-3.5" /> PDF
                          </a>
                        )}
                        <button
                          type="button"
                          disabled={aiLoading}
                          onClick={() => handleAnalyzeDoc(doc)}
                          className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 disabled:opacity-50"
                        >
                          Analyser avec IA
                        </button>
                        {user && doc.uploaded_by === user.id && (
                          <button
                            type="button"
                            disabled={deletingDocId === doc.id}
                            onClick={() => handleDeleteDoc(doc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-medium disabled:opacity-50"
                            title="Supprimer le document"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            {deletingDocId === doc.id ? "..." : "Supprimer"}
                          </button>
                        )}
                      </div>
                    </div>
                    {doc.content_summary && (
                      <p className="text-xs text-slate-600 mt-2 line-clamp-2">
                        {doc.content_summary}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Formulaire de partage de document */}
          <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <h2 className="font-bold text-slate-800 flex items-center gap-2 mb-4">
              <Upload className="w-5 h-5 text-blue-600" />
              Partager un TD, un Cours ou un Ancien Examen
            </h2>
            <form onSubmit={handleUpload} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Titre (ex: Examen Algèbre 2025)"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  required
                  placeholder="Module (ex: Réseaux CCNA, Analyse...)"
                  value={moduleName}
                  onChange={(e) => setModuleName(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={level}
                  onChange={(e) => {
                    const nextLevel = e.target.value;
                    setLevel(nextLevel);
                    if (!isEngineeringLevel(nextLevel)) {
                      setFiliere("");
                    }
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="1AP">1AP</option>
                  <option value="2AP">2AP</option>
                  <option value="CI1">Cycle Ingénieur 1A</option>
                  <option value="CI2">Cycle Ingénieur 2A</option>
                  <option value="CI3">Cycle Ingénieur 3A</option>
                </select>
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="TD">TD</option>
                  <option value="Examen">Ancien Examen</option>
                  <option value="Cours">Cours / Résumé</option>
                </select>
              </div>

              {isEngineeringLevel(level) && (
                <div>
                  <select
                    required
                    value={filiere}
                    onChange={(e) => setFiliere(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="">Choisir la filière (Cycle Ingénieur)...</option>
                    {FILIERES_ENSA_TANGER.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <textarea
                rows={3}
                placeholder="Collez ici l'énoncé clé ou un résumé du contenu (permet à l'IA d'expliquer l'exercice et d'en générer d'autres)..."
                value={summaryText}
                onChange={(e) => setSummaryText(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />

              <div>
                <label className="block text-xs text-slate-500 mb-1">
                  Fichier PDF ou Image (optionnel)
                </label>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                  className="text-sm text-slate-600"
                />
              </div>

              <button
                type="submit"
                disabled={uploading}
                className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-50"
              >
                {uploading ? "Envoi en cours..." : "Publier le document"}
              </button>
            </form>
          </section>

          {/* Publier une notification d'emploi du temps / cours annulé */}
          <section className="bg-amber-50 p-6 rounded-2xl border border-amber-200 space-y-4">
            <h2 className="font-bold text-amber-900 flex items-center gap-2">
              <BellPlus className="w-5 h-5 text-amber-700" />
              Signaler un changement d&apos;emploi du temps ou un cours annulé
            </h2>
            <form onSubmit={handlePostAlert} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Objet (ex: Cours de Physique 1AP annulé demain)"
                  value={alertTitle}
                  onChange={(e) => setAlertTitle(e.target.value)}
                  className="sm:col-span-2 rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm"
                />
                <select
                  value={alertLevel}
                  onChange={(e) => {
                    const nextLevel = e.target.value;
                    setAlertLevel(nextLevel);
                    if (!isEngineeringLevel(nextLevel)) {
                      setAlertFiliere("");
                    }
                  }}
                  className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="1AP">1AP</option>
                  <option value="2AP">2AP</option>
                  <option value="CI1">Cycle Ingénieur 1A</option>
                  <option value="CI2">Cycle Ingénieur 2A</option>
                  <option value="CI3">Cycle Ingénieur 3A</option>
                </select>
              </div>

              {isEngineeringAlert && (
                <div>
                  <select
                    required
                    value={alertFiliere}
                    onChange={(e) => setAlertFiliere(e.target.value)}
                    className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Choisir la filière (Cycle Ingénieur)...</option>
                    {FILIERES_ENSA_TANGER.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <input
                type="text"
                required
                placeholder="Détails (ex: Reporté à vendredi 14h en Amphi B)"
                value={alertMessage}
                onChange={(e) => setAlertMessage(e.target.value)}
                className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={postingAlert}
                className="px-4 py-2 rounded-lg bg-amber-600 text-white text-sm font-semibold hover:bg-amber-700 disabled:opacity-50"
              >
                {postingAlert ? "Publication..." : "Diffuser l'alerte"}
              </button>
            </form>

            {filteredAnnouncements.length > 0 && (
              <div className="pt-3 border-t border-amber-200 space-y-2">
                <p className="text-xs font-semibold text-amber-900">
                  Alertes récentes ({filteredAnnouncements.length})
                </p>
                {filteredAnnouncements.map((a) => (
                  <div
                    key={a.id}
                    className="bg-white border border-amber-200 rounded-xl p-3 flex items-start justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="inline-block px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold mr-2">
                        {a.target_level}
                        {a.target_filiere ? ` • ${a.target_filiere}` : ""}
                      </span>
                      <span className="font-semibold text-slate-900">
                        {a.title}
                      </span>
                      <p className="text-slate-600 mt-1">{a.message}</p>
                    </div>
                    {user && (
                      <button
                        type="button"
                        disabled={deletingAnnouncementId === a.id}
                        onClick={() => handleDeleteAnnouncement(a.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-red-200 text-red-600 hover:bg-red-50 text-[11px] font-medium disabled:opacity-50 shrink-0"
                        title="Supprimer cette alerte"
                      >
                        <Trash2 className="w-3 h-3" />
                        {deletingAnnouncementId === a.id ? "..." : "Supprimer"}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Colonne Droite : Chatbot Tuteur IA (5 colonnes) */}
        <div className="lg:col-span-5">
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col h-[720px] sticky top-6">
            <div className="p-4 border-b border-slate-200 bg-blue-600 text-white rounded-t-2xl">
              <div className="flex items-center gap-2 font-bold">
                <Bot className="w-5 h-5" />
                <span>Tuteur IA — TDs &amp; Examens</span>
              </div>
              <p className="text-xs text-blue-100 mt-1">
                {selectedDoc
                  ? `Document actif : ${selectedDoc.title}`
                  : "Aucun document sélectionné (cliquez sur 'Analyser avec IA' à gauche)"}
              </p>
            </div>

            {/* Boutons d'actions rapides IA */}
            {selectedDoc && (
              <div className="p-2.5 bg-blue-50 border-b border-blue-100 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() =>
                    sendToAI(
                      "Explique-moi étape par étape la méthode pour résoudre ce document."
                    )
                  }
                  className="text-xs bg-white border border-blue-200 text-blue-700 px-2.5 py-1 rounded-lg hover:bg-blue-100 flex items-center gap-1 disabled:opacity-50"
                >
                  <Sparkles className="w-3 h-3" /> Expliquer ce TD/Examen
                </button>
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() =>
                    sendToAI(
                      "Génère un nouvel exercice d'entraînement similaire avec son corrigé détaillé."
                    )
                  }
                  className="text-xs bg-white border border-blue-200 text-blue-700 px-2.5 py-1 rounded-lg hover:bg-blue-100 flex items-center gap-1 disabled:opacity-50"
                >
                  <Sparkles className="w-3 h-3" /> Générer un exercice similaire
                </button>
              </div>
            )}

            {/* Fil de discussion */}
            <div className="flex-1 p-4 overflow-y-auto space-y-3">
              {messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`p-3 rounded-xl text-sm ${m.role === "user"
                    ? "bg-blue-600 text-white ml-8 whitespace-pre-wrap"
                    : "bg-slate-100 text-slate-800 mr-8 space-y-2 [&_h3]:font-bold [&_h3]:text-sm [&_h4]:font-semibold [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_hr]:my-2 [&_pre]:bg-slate-900 [&_pre]:text-slate-100 [&_pre]:p-2.5 [&_pre]:rounded-lg [&_pre]:overflow-x-auto [&_code]:text-xs"
                    }`}
                >
                  {m.role === "user" ? (
                    m.text
                  ) : (
                    <ReactMarkdown>{m.text}</ReactMarkdown>
                  )}
                </div>
              ))}
              {aiLoading && (
                <div className="text-xs text-slate-500 italic">
                  L&apos;assistant rédige la solution...
                </div>
              )}
            </div>

            {/* Zone de saisie */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendToAI();
              }}
              className="p-3 border-t border-slate-200 flex gap-2"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Posez votre question ou collez un énoncé..."
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={aiLoading}
                className="p-2.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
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
