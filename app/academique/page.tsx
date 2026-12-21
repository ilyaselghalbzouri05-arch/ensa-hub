"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

import Link from "next/link";

import { useRouter } from "next/navigation";

import type { User } from "@supabase/supabase-js";

import { supabase } from "@/lib/supabase";

import AcademicAI, {
  type AcademicDocument,
} from "@/components/AcademicAI";

import {
  ArrowLeft,
  Upload,
  FileText,
  BellPlus,
  Sparkles,
  ExternalLink,
  Trash2,
  Search,
  Plus,
  X,
  BookOpen,
  Bell,
  Brain,
  Loader2,
  CheckCircle2,
} from "lucide-react";

// =====================================================
// CONFIGURATION
// =====================================================

const BUCKET = "academic-files";

const MAX_FILE_SIZE = 4 * 1024 * 1024;

const FILE_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

const LEVELS = ["1AP", "2AP", "CI1", "CI2", "CI3"];

const FILIERES_ENSA_TANGER = [
  {
    value: "GINF",
    label: "GINF — Génie Informatique",
  },
  {
    value: "GSR",
    label: "GSR — Génie Systèmes et Réseaux",
  },
  {
    value: "GSEA",
    label:
      "GSEA — Génie des Systèmes Électroniques et Automatique",
  },
  {
    value: "GIND",
    label: "GIND — Génie Industriel",
  },
  {
    value: "G2EI",
    label:
      "G2EI — Génie Énergétique et Environnement Industriel",
  },
  {
    value: "CSI",
    label: "CSI — Cybersecurity and Cyberintelligence",
  },
];

type Announcement = {
  id: string | number;
  title: string;
  message: string;
  target_level: string;
  target_filiere: string | null;
  author_id: string;
};

type Profile = {
  full_name?: string | null;
};

const inputStyle =
  "w-full min-w-0 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

function isEngineeringLevel(level: string) {
  return ["CI1", "CI2", "CI3"].includes(level);
}

function errorMessage(error: unknown) {
  if (
    error &&
    typeof error === "object" &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message;
  }

  return "Une erreur est survenue.";
}

// =====================================================
// CHEMIN STORAGE
// =====================================================

function extractStoragePath(
  fileUrl: string
): string | null {
  try {
    const parsed = new URL(fileUrl);

    const { data } = supabase.storage
      .from(BUCKET)
      .getPublicUrl("reference");

    const expectedOrigin = new URL(
      data.publicUrl
    ).origin;

    if (parsed.origin !== expectedOrigin) {
      return null;
    }

    const markers = [
      `/storage/v1/object/public/${BUCKET}/`,
      `/storage/v1/object/authenticated/${BUCKET}/`,
      `/storage/v1/object/sign/${BUCKET}/`,
    ];

    const marker = markers.find((value) =>
      parsed.pathname.startsWith(value)
    );

    if (!marker) return null;

    const encodedPath = parsed.pathname.slice(
      marker.length
    );

    const segments = encodedPath
      .split("/")
      .map((segment) => decodeURIComponent(segment));

    if (
      segments.some(
        (segment) =>
          !segment ||
          segment === "." ||
          segment === ".." ||
          /[\/\\\u0000-\u001F]/.test(segment)
      )
    ) {
      return null;
    }

    return segments.join("/");
  } catch {
    return null;
  }
}

// =====================================================
// PAGE PRINCIPALE
// =====================================================

export default function AcademiquePage() {
  const router = useRouter();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [user, setUser] = useState<User | null>(null);

  const [profile, setProfile] =
    useState<Profile | null>(null);

  const [loading, setLoading] = useState(true);

  const [resources, setResources] = useState<
    AcademicDocument[]
  >([]);

  const [announcements, setAnnouncements] = useState<
    Announcement[]
  >([]);

  const [selectedDoc, setSelectedDoc] =
    useState<AcademicDocument | null>(null);

  const [notice, setNotice] = useState("");

  const [error, setError] = useState("");

  // Filtres

  const [search, setSearch] = useState("");

  const [filterLevel, setFilterLevel] =
    useState("all");

  const [filterFiliere, setFilterFiliere] =
    useState("all");

  const [filterType, setFilterType] =
    useState("all");

  // Documents

  const [showUpload, setShowUpload] =
    useState(false);

  const [title, setTitle] = useState("");

  const [moduleName, setModuleName] = useState("");

  const [level, setLevel] = useState("1AP");

  const [filiere, setFiliere] = useState("");

  const [docType, setDocType] = useState("TD");

  const [summaryText, setSummaryText] =
    useState("");

  const [file, setFile] = useState<File | null>(
    null
  );

  const [uploading, setUploading] = useState(false);

  const [deletingDocId, setDeletingDocId] =
    useState<string | number | null>(null);

  const [openingDocId, setOpeningDocId] =
    useState<string | number | null>(null);

  // Alertes

  const [showAlertForm, setShowAlertForm] =
    useState(false);

  const [alertTitle, setAlertTitle] = useState("");

  const [alertMessage, setAlertMessage] =
    useState("");

  const [alertLevel, setAlertLevel] =
    useState("1AP");

  const [alertFiliere, setAlertFiliere] =
    useState("");

  const [postingAlert, setPostingAlert] =
    useState(false);

  const [
    deletingAnnouncementId,
    setDeletingAnnouncementId,
  ] = useState<string | number | null>(null);

  // =====================================================
  // CHARGEMENT DES DONNEES
  // =====================================================

  const fetchData = useCallback(async () => {
    try {
      const { data: authData } =
        await supabase.auth.getUser();

      const currentUser = authData.user;

      if (!currentUser) {
        setUser(null);

        setResources([]);

        setAnnouncements([]);

        router.replace("/login");

        return;
      }

      const email =
        currentUser.email?.trim().toLowerCase() || "";

      if (
        !currentUser.email_confirmed_at ||
        !email.endsWith("@etu.uae.ac.ma")
      ) {
        setUser(null);

        setError(
          "Une adresse étudiante universitaire vérifiée est nécessaire."
        );

        return;
      }

      setUser(currentUser);

      const [profileResult, docsResult, alertsResult] =
        await Promise.all([
          supabase
            .from("profiles")
            .select("full_name")
            .eq("id", currentUser.id)
            .maybeSingle(),

          supabase
            .from("academic_resources")
            .select("*")
            .order("created_at", {
              ascending: false,
            }),

          supabase
            .from("announcements")
            .select("*")
            .order("created_at", {
              ascending: false,
            }),
        ]);

      setProfile(profileResult.data || null);

      if (docsResult.error) {
        setError(
          "Impossible de charger les documents."
        );
      } else {
        setResources(docsResult.data || []);
      }

      if (alertsResult.error) {
        setError(
          "Impossible de charger les alertes."
        );
      } else {
        setAnnouncements(alertsResult.data || []);
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void fetchData();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        setUser(null);

        setResources([]);

        setAnnouncements([]);

        setSelectedDoc(null);

        router.replace("/login");
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [fetchData, router]);

  // =====================================================
  // PUBLICATION DOCUMENT
  // =====================================================

  async function handleUpload(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!user || uploading) return;

    setError("");

    setNotice("");

    if (!title.trim() || !moduleName.trim()) {
      setError("Renseigne le titre et le module.");

      return;
    }

    if (isEngineeringLevel(level) && !filiere) {
      setError("Choisis une filière.");

      return;
    }

    if (!file && !summaryText.trim()) {
      setError(
        "Ajoute un fichier ou un énoncé avant de publier."
      );

      return;
    }

    if (file && !FILE_TYPES[file.type]) {
      setError(
        "Formats acceptés : PDF, PNG, JPEG et WebP."
      );

      return;
    }

    if (file && file.size > MAX_FILE_SIZE) {
      setError(
        "Le fichier dépasse 4 Mo. Compresse-le avant l'envoi."
      );

      return;
    }

    setUploading(true);

    let uploadedPath: string | null = null;

    let inserted = false;

    try {
      let publicUrl = "";

      if (file) {
        const extension = FILE_TYPES[file.type];

        const fileName =
          `${user.id}/${crypto.randomUUID()}.${extension}`;

        const { error: uploadError } =
          await supabase.storage
            .from(BUCKET)
            .upload(fileName, file, {
              contentType: file.type,

              upsert: false,
            });

        if (uploadError) throw uploadError;

        uploadedPath = fileName;

        const { data } = supabase.storage
          .from(BUCKET)
          .getPublicUrl(fileName);

        publicUrl = data.publicUrl;
      }

      const { error: insertError } = await supabase
        .from("academic_resources")
        .insert({
          title: title.trim(),

          module: moduleName.trim(),

          level,

          filiere: isEngineeringLevel(level)
            ? filiere
            : null,

          type: docType,

          file_url: publicUrl,

          content_summary: summaryText.trim(),

          uploaded_by: user.id,
        });

      if (insertError) throw insertError;

      inserted = true;

      setTitle("");

      setModuleName("");

      setSummaryText("");

      setFiliere("");

      setFile(null);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      setShowUpload(false);

      setNotice(
        "Ton document a été partagé avec succès."
      );

      await fetchData();
    } catch (err) {
      if (uploadedPath && !inserted) {
        await supabase.storage
          .from(BUCKET)
          .remove([uploadedPath]);
      }

      setError(errorMessage(err));
    } finally {
      setUploading(false);
    }
  }

  // =====================================================
  // OUVRIR UN DOCUMENT
  // =====================================================

  async function openDocument(doc: AcademicDocument) {
    if (!user || !doc.file_url) return;

    const path = extractStoragePath(doc.file_url);

    if (!path) {
      setError("Adresse du document invalide.");

      return;
    }

    setOpeningDocId(doc.id);

    setError("");

    try {
      const { data, error: storageError } =
        await supabase.storage
          .from(BUCKET)
          .download(path);

      if (storageError || !data) {
        throw storageError || new Error(
          "Fichier indisponible."
        );
      }

      const url = URL.createObjectURL(data);

      const link = document.createElement("a");

      link.href = url;

      link.download =
        doc.title.replace(/[/\\]/g, "-") +
        "." +
        (path.split(".").pop() || "pdf");

      document.body.appendChild(link);

      link.click();

      link.remove();

      window.setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 1000);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setOpeningDocId(null);
    }
  }

  // =====================================================
  // SUPPRESSION DOCUMENT
  // =====================================================

  async function handleDeleteDoc(
    doc: AcademicDocument
  ) {
    if (!user || doc.uploaded_by !== user.id) {
      return;
    }

    if (
      !window.confirm(
        "Voulez-vous supprimer définitivement ce document ?"
      )
    ) {
      return;
    }

    setError("");

    setNotice("");

    setDeletingDocId(doc.id);

    try {
      const { data, error: deleteError } =
        await supabase
          .from("academic_resources")
          .delete()
          .eq("id", doc.id)
          .eq("uploaded_by", user.id)
          .select("id")
          .maybeSingle();

      if (deleteError) throw deleteError;

      if (!data) {
        throw new Error(
          "Document introuvable ou suppression non autorisée."
        );
      }

      if (selectedDoc?.id === doc.id) {
        setSelectedDoc(null);
      }

      if (doc.file_url) {
        const path = extractStoragePath(doc.file_url);

        if (path && path.startsWith(`${user.id}/`)) {
          const { error: storageError } =
            await supabase.storage
              .from(BUCKET)
              .remove([path]);

          if (storageError) {
            setError(
              "La publication a été supprimée mais le fichier conservé dans Storage n'a pas pu être effacé."
            );
          }
        }
      }

      setNotice("Publication supprimée.");

      await fetchData();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setDeletingDocId(null);
    }
  }

  // =====================================================
  // PUBLICATION DES ALERTES
  // =====================================================

  async function handlePostAlert(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!user || postingAlert) return;

    setError("");

    setNotice("");

    if (!alertTitle.trim() || !alertMessage.trim()) {
      setError("Complète le titre et les détails.");

      return;
    }

    if (
      isEngineeringLevel(alertLevel) &&
      !alertFiliere
    ) {
      setError("Choisis une filière.");

      return;
    }

    setPostingAlert(true);

    try {
      const { error: alertError } = await supabase
        .from("announcements")
        .insert({
          title: alertTitle.trim(),

          message: alertMessage.trim(),

          target_level: alertLevel,

          target_filiere: isEngineeringLevel(alertLevel)
            ? alertFiliere
            : null,

          author_id: user.id,
        });

      if (alertError) throw alertError;

      setAlertTitle("");

      setAlertMessage("");

      setAlertFiliere("");

      setShowAlertForm(false);

      setNotice("Alerte étudiante publiée.");

      await fetchData();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPostingAlert(false);
    }
  }

  // =====================================================
  // SUPPRESSION DES ALERTES
  // =====================================================

  async function handleDeleteAnnouncement(
    announcement: Announcement
  ) {
    if (
      !user ||
      announcement.author_id !== user.id
    ) {
      return;
    }

    if (
      !window.confirm(
        "Supprimer cette alerte ?"
      )
    ) {
      return;
    }

    setDeletingAnnouncementId(announcement.id);

    setError("");

    try {
      const { data, error: deleteError } =
        await supabase
          .from("announcements")
          .delete()
          .eq("id", announcement.id)
          .eq("author_id", user.id)
          .select("id")
          .maybeSingle();

      if (deleteError) throw deleteError;

      if (!data) {
        throw new Error(
          "Suppression impossible ou non autorisée."
        );
      }

      setNotice("Alerte supprimée.");

      await fetchData();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setDeletingAnnouncementId(null);
    }
  }

  // =====================================================
  // SELECTION POUR GEMINI
  // =====================================================

  function selectDocument(doc: AcademicDocument) {
    if (
      !doc.file_url &&
      !doc.content_summary?.trim()
    ) {
      setError(
        "Ce document ne contient ni fichier ni énoncé."
      );

      return;
    }

    setSelectedDoc(doc);

    setError("");

    window.setTimeout(() => {
      document
        .getElementById("assistant-ia")
        ?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
    }, 100);
  }

  // =====================================================
  // FILTRES
  // =====================================================

  const filteredResources = resources.filter((doc) => {
    const searchText = [
      doc.title,
      doc.module,
      doc.level,
      doc.filiere,
      doc.type,
      doc.content_summary,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return (
      (filterLevel === "all" ||
        doc.level === filterLevel) &&
      (filterFiliere === "all" ||
        doc.filiere === filterFiliere) &&
      (filterType === "all" ||
        doc.type === filterType) &&
      searchText.includes(
        search.trim().toLowerCase()
      )
    );
  });

  const filteredAnnouncements =
    announcements.filter((announcement) => {
      return (
        (filterLevel === "all" ||
          announcement.target_level ===
            filterLevel) &&
        (filterFiliere === "all" ||
          !announcement.target_filiere ||
          announcement.target_filiere ===
            filterFiliere)
      );
    });

  // =====================================================
  // CHARGEMENT
  // =====================================================

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50">
        <Loader2 className="h-10 w-10 animate-spin text-blue-600" />

        <p className="text-sm font-medium text-slate-500">
          Chargement de ton espace académique...
        </p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md rounded-3xl bg-white p-8 text-center shadow-sm">
          <p className="mb-5 text-slate-700">
            {error ||
              "Connexion étudiante nécessaire."}
          </p>

          <Link
            href="/login"
            className="inline-block rounded-xl bg-blue-600 px-5 py-3 text-white"
          >
            Se connecter
          </Link>
        </div>
      </div>
    );
  }

  // =====================================================
  // INTERFACE
  // =====================================================

  return (
    <div className="min-h-screen bg-[#F5F7FB] text-slate-900">
      {/* HEADER */}

      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-4 px-4 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              aria-label="Retour à l'accueil"
              className="rounded-xl border border-slate-200 p-2.5 text-slate-600 hover:bg-slate-100"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>

            <Link href="/" className="flex items-center gap-3">
              <img
                src="/logo-ensa-tanger.png"
                alt="Logo ENSA Tanger"
                className="h-10 w-10 rounded-xl border border-slate-200 bg-white object-contain p-1"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />

              <div>
                <h1 className="text-lg font-black tracking-tight text-blue-700 sm:text-xl">
                  ENSA Tanger Life
                </h1>

                <p className="text-xs text-slate-500">
                  Espace académique étudiant
                </p>
              </div>
            </Link>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden text-sm font-medium text-slate-600 sm:block">
              {profile?.full_name || "Étudiant"}
            </span>

            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100 font-bold text-blue-700">
              {(profile?.full_name ||
                user.email ||
                "E")
                .charAt(0)
                .toUpperCase()}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1500px] space-y-6 p-4 sm:p-8">
        {/* BANNIERE */}

        <section className="overflow-hidden rounded-3xl bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-600 p-6 text-white sm:p-8">
          <div className="flex items-center justify-between gap-5">
            <div>
              <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium">
                <Sparkles className="h-4 w-4" />
                Apprentissage assisté par Gemini
              </div>

              <h2 className="text-2xl font-black sm:text-3xl">
                Apprends à ton rythme.
              </h2>

              <p className="mt-3 max-w-xl text-sm leading-6 text-blue-100">
                Accède à tes cours, partage tes ressources
                et prépare tes examens avec ton assistant IA.
              </p>

              <a
                href="#assistant-ia"
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-blue-700 transition hover:bg-blue-50"
              >
                <Brain className="h-5 w-5" />
                Utiliser ENSA AI
              </a>
            </div>

            <Brain className="hidden h-32 w-32 text-white/20 md:block" />
          </div>
        </section>

        {/* STATISTIQUES */}

        <div className="grid grid-cols-3 gap-3 sm:gap-5">
          {[
            {
              label: "Documents",
              value: resources.length,
              icon: FileText,
              style: "bg-blue-50 text-blue-600",
            },
            {
              label: "Mes partages",
              value: resources.filter(
                (doc) => doc.uploaded_by === user.id
              ).length,
              icon: Upload,
              style: "bg-emerald-50 text-emerald-600",
            },
            {
              label: "Alertes",
              value: filteredAnnouncements.length,
              icon: Bell,
              style: "bg-amber-50 text-amber-600",
            },
          ].map((stat) => {
            const Icon = stat.icon;

            return (
              <div
                key={stat.label}
                className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:p-5"
              >
                <div
                  className={`w-fit rounded-xl p-3 ${stat.style}`}
                >
                  <Icon className="h-5 w-5" />
                </div>

                <div>
                  <p className="text-2xl font-black">
                    {stat.value}
                  </p>

                  <p className="text-xs text-slate-500 sm:text-sm">
                    {stat.label}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* NOTIFICATIONS */}

        {notice && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5" />

              {notice}
            </span>

            <button
              type="button"
              onClick={() => setNotice("")}
              aria-label="Fermer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            <span>{error}</span>

            <button
              type="button"
              onClick={() => setError("")}
              aria-label="Fermer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* DEUX COLONNES */}

        <div className="grid min-w-0 grid-cols-1 items-start gap-6 xl:grid-cols-2">
          {/* COLONNE DOCUMENTS */}

          <div className="min-w-0 space-y-6">
            <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-lg font-bold">
                    <BookOpen className="h-5 w-5 text-blue-600" />
                    Bibliothèque
                  </h2>

                  <p className="mt-1 text-xs text-slate-500">
                    {filteredResources.length} ressource(s)
                    disponible(s)
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setShowUpload(!showUpload)
                  }
                  className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  {showUpload ? (
                    <X className="h-4 w-4" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}

                  {showUpload ? "Fermer" : "Partager"}
                </button>
              </div>

              {/* FORMULAIRE DOCUMENT */}

              {showUpload && (
                <form
                  onSubmit={handleUpload}
                  className="mt-5 space-y-4 rounded-2xl border border-blue-100 bg-blue-50/50 p-4"
                >
                  <h3 className="flex items-center gap-2 font-bold text-blue-800">
                    <Upload className="h-5 w-5" />
                    Partager un document
                  </h3>

                  <input
                    required
                    maxLength={150}
                    value={title}
                    onChange={(e) =>
                      setTitle(e.target.value)
                    }
                    placeholder="Titre du document"
                    className={inputStyle}
                  />

                  <input
                    required
                    maxLength={100}
                    value={moduleName}
                    onChange={(e) =>
                      setModuleName(e.target.value)
                    }
                    placeholder="Module : Analyse, Python..."
                    className={inputStyle}
                  />

                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={level}
                      onChange={(e) => {
                        setLevel(e.target.value);

                        setFiliere("");
                      }}
                      className={inputStyle}
                    >
                      {LEVELS.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>

                    <select
                      value={docType}
                      onChange={(e) =>
                        setDocType(e.target.value)
                      }
                      className={inputStyle}
                    >
                      <option value="TD">TD</option>

                      <option value="Examen">
                        Examen
                      </option>

                      <option value="Cours">Cours</option>
                    </select>
                  </div>

                  {isEngineeringLevel(level) && (
                    <select
                      required
                      value={filiere}
                      onChange={(e) =>
                        setFiliere(e.target.value)
                      }
                      className={inputStyle}
                    >
                      <option value="">
                        Choisir une filière
                      </option>

                      {FILIERES_ENSA_TANGER.map((item) => (
                        <option
                          key={item.value}
                          value={item.value}
                        >
                          {item.label}
                        </option>
                      ))}
                    </select>
                  )}

                  <textarea
                    rows={5}
                    maxLength={14000}
                    value={summaryText}
                    onChange={(e) =>
                      setSummaryText(e.target.value)
                    }
                    placeholder="Énoncé, résumé ou contenu du cours..."
                    className={inputStyle}
                  />

                  <div className="rounded-2xl border-2 border-dashed border-blue-200 bg-white p-4">
                    <label className="mb-3 block text-sm font-semibold text-blue-700">
                      PDF ou image • 4 Mo maximum
                    </label>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.webp"
                      onChange={(e) =>
                        setFile(
                          e.target.files?.[0] || null
                        )
                      }
                      className="w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-100 file:px-3 file:py-2 file:text-blue-700"
                    />

                    {file && (
                      <p className="mt-3 break-all text-xs text-slate-500">
                        {file.name} •{" "}
                        {(
                          file.size /
                          1024 /
                          1024
                        ).toFixed(2)}{" "}
                        Mo
                      </p>
                    )}
                  </div>

                  <p className="text-xs leading-5 text-slate-500">
                    Partage uniquement les documents que tu
                    es autorisé à diffuser. Ne publie pas
                    de données personnelles confidentielles.
                  </p>

                  <button
                    type="submit"
                    disabled={uploading}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {uploading ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <Upload className="h-5 w-5" />
                    )}

                    {uploading
                      ? "Publication..."
                      : "Publier le document"}
                  </button>
                </form>
              )}

              {/* RECHERCHE */}

              <div className="relative mt-5">
                <Search className="absolute left-4 top-3.5 h-5 w-5 text-slate-400" />

                <input
                  type="search"
                  value={search}
                  onChange={(e) =>
                    setSearch(e.target.value)
                  }
                  placeholder="Rechercher un cours, TD ou module..."
                  className={`${inputStyle} pl-12`}
                />
              </div>

              {/* FILTRES */}

              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                <select
                  value={filterLevel}
                  onChange={(e) => {
                    setFilterLevel(e.target.value);

                    if (
                      e.target.value !== "all" &&
                      !isEngineeringLevel(
                        e.target.value
                      )
                    ) {
                      setFilterFiliere("all");
                    }
                  }}
                  className={inputStyle}
                >
                  <option value="all">
                    Tous niveaux
                  </option>

                  {LEVELS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>

                <select
                  value={filterType}
                  onChange={(e) =>
                    setFilterType(e.target.value)
                  }
                  className={inputStyle}
                >
                  <option value="all">Tous types</option>

                  <option value="TD">TD</option>

                  <option value="Cours">Cours</option>

                  <option value="Examen">Examen</option>
                </select>

                {(filterLevel === "all" ||
                  isEngineeringLevel(filterLevel)) && (
                  <select
                    value={filterFiliere}
                    onChange={(e) =>
                      setFilterFiliere(e.target.value)
                    }
                    className={inputStyle}
                  >
                    <option value="all">
                      Toutes filières
                    </option>

                    {FILIERES_ENSA_TANGER.map(
                      (item) => (
                        <option
                          key={item.value}
                          value={item.value}
                        >
                          {item.value}
                        </option>
                      )
                    )}
                  </select>
                )}
              </div>

              {/* DOCUMENTS */}

              <div className="mt-5 max-h-[650px] space-y-3 overflow-y-auto pr-1">
                {filteredResources.length === 0 ? (
                  <div className="rounded-2xl bg-slate-50 p-8 text-center">
                    <FileText className="mx-auto mb-3 h-10 w-10 text-slate-300" />

                    <p className="font-semibold text-slate-600">
                      Aucun document trouvé
                    </p>

                    <p className="mt-2 text-xs text-slate-400">
                      Modifie tes filtres ou partage une
                      nouvelle ressource.
                    </p>
                  </div>
                ) : (
                  filteredResources.map((doc) => (
                    <article
                      key={doc.id}
                      className={`rounded-2xl border p-4 transition ${
                        selectedDoc?.id === doc.id
                          ? "border-blue-400 bg-blue-50"
                          : "border-slate-200 hover:border-blue-300 hover:shadow-sm"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="rounded-xl bg-blue-100 p-3">
                          <FileText className="h-5 w-5 text-blue-600" />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap gap-2 text-xs">
                            <span className="rounded-lg bg-blue-100 px-2 py-1 font-semibold text-blue-700">
                              {doc.level}
                            </span>

                            {doc.filiere && (
                              <span className="rounded-lg bg-purple-100 px-2 py-1 font-semibold text-purple-700">
                                {doc.filiere}
                              </span>
                            )}

                            <span className="rounded-lg bg-slate-100 px-2 py-1 font-medium text-slate-600">
                              {doc.type}
                            </span>
                          </div>

                          <h3 className="mt-2 break-words font-bold text-slate-800">
                            {doc.title}
                          </h3>

                          <p className="mt-1 text-xs font-medium text-blue-600">
                            {doc.module}
                          </p>
                        </div>
                      </div>

                      {doc.content_summary && (
                        <p className="mt-3 line-clamp-3 text-sm leading-6 text-slate-500">
                          {doc.content_summary}
                        </p>
                      )}

                      <div className="mt-4 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            selectDocument(doc)
                          }
                          className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                        >
                          <Sparkles className="h-4 w-4" />

                          {selectedDoc?.id === doc.id
                            ? "Document sélectionné"
                            : "Utiliser avec IA"}
                        </button>

                        {doc.file_url && (
                          <button
                            type="button"
                            disabled={
                              openingDocId === doc.id
                            }
                            onClick={() =>
                              openDocument(doc)
                            }
                            className="flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50"
                          >
                            <ExternalLink className="h-4 w-4" />

                            {openingDocId === doc.id
                              ? "Chargement..."
                              : "Télécharger"}
                          </button>
                        )}

                        {doc.uploaded_by === user.id && (
                          <button
                            type="button"
                            disabled={
                              deletingDocId === doc.id
                            }
                            onClick={() =>
                              handleDeleteDoc(doc)
                            }
                            className="flex items-center gap-1.5 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-100 disabled:opacity-50"
                          >
                            <Trash2 className="h-4 w-4" />

                            {deletingDocId === doc.id
                              ? "Suppression..."
                              : "Supprimer"}
                          </button>
                        )}
                      </div>
                    </article>
                  ))
                )}
              </div>
            </section>

            {/* ALERTES ETUDIANTES */}

            <section className="rounded-3xl border border-amber-200 bg-amber-50/80 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-lg font-bold text-amber-900">
                  <BellPlus className="h-5 w-5" />
                  Alertes de cours
                </h2>

                <button
                  type="button"
                  onClick={() =>
                    setShowAlertForm(!showAlertForm)
                  }
                  className="flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-700"
                >
                  <Plus className="h-4 w-4" />

                  {showAlertForm ? "Fermer" : "Signaler"}
                </button>
              </div>

              <p className="mt-3 text-xs leading-5 text-amber-800">
                Informations partagées par les étudiants.
                Elles ne constituent pas des annonces
                officielles de l'établissement.
              </p>

              {showAlertForm && (
                <form
                  onSubmit={handlePostAlert}
                  className="mt-5 space-y-3"
                >
                  <input
                    required
                    maxLength={150}
                    value={alertTitle}
                    onChange={(e) =>
                      setAlertTitle(e.target.value)
                    }
                    placeholder="Ex. Changement de salle"
                    className={inputStyle}
                  />

                  <select
                    value={alertLevel}
                    onChange={(e) => {
                      setAlertLevel(e.target.value);

                      setAlertFiliere("");
                    }}
                    className={inputStyle}
                  >
                    {LEVELS.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>

                  {isEngineeringLevel(alertLevel) && (
                    <select
                      required
                      value={alertFiliere}
                      onChange={(e) =>
                        setAlertFiliere(e.target.value)
                      }
                      className={inputStyle}
                    >
                      <option value="">
                        Choisir une filière
                      </option>

                      {FILIERES_ENSA_TANGER.map(
                        (item) => (
                          <option
                            key={item.value}
                            value={item.value}
                          >
                            {item.label}
                          </option>
                        )
                      )}
                    </select>
                  )}

                  <textarea
                    required
                    rows={3}
                    maxLength={2000}
                    value={alertMessage}
                    onChange={(e) =>
                      setAlertMessage(e.target.value)
                    }
                    placeholder="Précise la date, l'heure et les détails..."
                    className={inputStyle}
                  />

                  <button
                    type="submit"
                    disabled={postingAlert}
                    className="w-full rounded-xl bg-amber-600 py-3 text-sm font-bold text-white hover:bg-amber-700 disabled:opacity-50"
                  >
                    {postingAlert
                      ? "Publication..."
                      : "Diffuser l'alerte"}
                  </button>
                </form>
              )}

              <div className="mt-5 space-y-3">
                {filteredAnnouncements.length === 0 ? (
                  <p className="rounded-xl bg-white p-4 text-center text-sm text-slate-500">
                    Aucune alerte pour le moment.
                  </p>
                ) : (
                  filteredAnnouncements.map(
                    (announcement) => (
                      <article
                        key={announcement.id}
                        className="rounded-2xl border border-amber-200 bg-white p-4"
                      >
                        <span className="rounded-lg bg-amber-100 px-2 py-1 text-xs font-bold text-amber-800">
                          {announcement.target_level}

                          {announcement.target_filiere
                            ? ` • ${announcement.target_filiere}`
                            : ""}
                        </span>

                        <h3 className="mt-3 break-words font-semibold">
                          {announcement.title}
                        </h3>

                        <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-600">
                          {announcement.message}
                        </p>

                        {announcement.author_id ===
                          user.id && (
                          <button
                            type="button"
                            disabled={
                              deletingAnnouncementId ===
                              announcement.id
                            }
                            onClick={() =>
                              handleDeleteAnnouncement(
                                announcement
                              )
                            }
                            className="mt-3 flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-1.5 text-xs font-medium text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />

                            {deletingAnnouncementId ===
                            announcement.id
                              ? "Suppression..."
                              : "Supprimer"}
                          </button>
                        )}
                      </article>
                    )
                  )
                )}
              </div>
            </section>
          </div>

          {/* COLONNE INTELLIGENCE ARTIFICIELLE */}

          <div className="min-w-0">
            <AcademicAI
              key={
                selectedDoc
                  ? `document-${selectedDoc.id}`
                  : "general-chat"
              }
              selectedDoc={selectedDoc}
              onClearDocument={() =>
                setSelectedDoc(null)
              }
            />
          </div>
        </div>
      </main>
    </div>
  );
}
