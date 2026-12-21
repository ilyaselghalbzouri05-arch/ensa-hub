"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import type { User } from "@supabase/supabase-js";

import { supabase } from "@/lib/supabase";
import type { HousingListingPin } from "@/components/CampusMap";

import {
  ArrowLeft,
  MapPin,
  Home,
  Search,
  PlusCircle,
  Phone,
  CheckCircle2,
  Trash2,
  Navigation,
  Crosshair,
  X,
  LogIn,
  Loader2,
} from "lucide-react";

const CampusMap = dynamic(() => import("@/components/CampusMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[420px] w-full items-center justify-center rounded-xl bg-slate-100 text-sm text-slate-500">
      Chargement de la carte interactive de l&apos;ENSA Tanger...
    </div>
  ),
});

const STUDENT_EMAIL_REGEX = /^[^@\s]+@etu\.uae\.ac\.ma$/i;

/**
 * Zone approximative de Tanger, cohérente avec celle de CampusMap.
 * Ce n'est pas une frontière géographique officielle.
 */
const TANGER_BOUNDS = {
  minLat: 35.5,
  maxLat: 35.95,
  minLon: -6.15,
  maxLon: -5.55,
};

type AccessState = "loading" | "allowed" | "denied" | "error";

type HousingRow = {
  id: string | number;
  author_id?: string | null;
  title?: string | null;
  price_dh?: number | string | null;
  location?: string | null;
  description?: string | null;
  contact_info?: string | null;
  coords?: unknown;
  created_at?: string;
};

type LostFoundRow = {
  id: string | number;
  author_id?: string | null;
  type?: string | null;
  title?: string | null;
  location?: string | null;
  description?: string | null;
  contact_info?: string | null;
  status?: string | null;
  created_at?: string;
};

function isConfirmedStudent(user: User | null): boolean {
  const email = user?.email?.trim().toLowerCase();

  return Boolean(
    user?.email_confirmed_at &&
    email &&
    STUDENT_EMAIL_REGEX.test(email)
  );
}

function parseTangerCoords(value: unknown): [number, number] | null {
  if (!Array.isArray(value) || value.length !== 2) return null;

  const [rawLat, rawLon] = value;

  if (
    (typeof rawLat !== "number" && typeof rawLat !== "string") ||
    (typeof rawLon !== "number" && typeof rawLon !== "string") ||
    (typeof rawLat === "string" && rawLat.trim() === "") ||
    (typeof rawLon === "string" && rawLon.trim() === "")
  ) {
    return null;
  }

  const lat = Number(rawLat);
  const lon = Number(rawLon);

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;

  if (
    lat < TANGER_BOUNDS.minLat ||
    lat > TANGER_BOUNDS.maxLat ||
    lon < TANGER_BOUNDS.minLon ||
    lon > TANGER_BOUNDS.maxLon
  ) {
    return null;
  }

  return [Number(lat.toFixed(6)), Number(lon.toFixed(6))];
}

function cleanText(value: unknown, maxLength = 500): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

function formatRent(value: unknown): string {
  if (
    (typeof value !== "number" && typeof value !== "string") ||
    String(value).trim() === ""
  ) {
    return "Loyer non renseigné";
  }

  const amount = Number(value);

  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) {
    return "Loyer à vérifier";
  }

  return `${new Intl.NumberFormat("fr-FR", {
    maximumFractionDigits: 2,
  }).format(amount)} DH`;
}

function getErrorMessage(error: unknown): string {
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

export default function CampusPage() {
  const [user, setUser] = useState<User | null>(null);
  const [accessState, setAccessState] = useState<AccessState>("loading");
  const [loadingPage, setLoadingPage] = useState(true);
  const [pageError, setPageError] = useState("");

  // Annonces de logement
  const [housings, setHousings] = useState<HousingRow[]>([]);
  const [selectedHousingId, setSelectedHousingId] = useState<string | null>(
    null
  );
  const [hTitle, setHTitle] = useState("");
  const [hPrice, setHPrice] = useState("");
  const [hLocation, setHLocation] = useState(
    "Boukhalef (à 5 min de l'ENSA)"
  );
  const [hDesc, setHDesc] = useState("");
  const [hContact, setHContact] = useState("");
  const [hCoords, setHCoords] = useState<[number, number] | null>(null);
  const [hLatInput, setHLatInput] = useState("");
  const [hLonInput, setHLonInput] = useState("");
  const [pickingHousingCoords, setPickingHousingCoords] = useState(false);
  const [locatingHousing, setLocatingHousing] = useState(false);
  const [postingHousing, setPostingHousing] = useState(false);
  const [deletingHousingId, setDeletingHousingId] = useState<
    string | number | null
  >(null);

  // Objets perdus / trouvés
  const [lostItems, setLostItems] = useState<LostFoundRow[]>([]);
  const [lType, setLType] = useState<"lost" | "found">("lost");
  const [lTitle, setLTitle] = useState("");
  const [lLocation, setLLocation] = useState("");
  const [lDesc, setLDesc] = useState("");
  const [lContact, setLContact] = useState("");
  const [postingLost, setPostingLost] = useState(false);
  const [deletingLostId, setDeletingLostId] = useState<
    string | number | null
  >(null);
  const [resolvingId, setResolvingId] = useState<
    string | number | null
  >(null);

  const fetchCampusData = useCallback(
    async (showInitialLoader = false) => {
      if (showInitialLoader) {
        setLoadingPage(true);
      }

      setPageError("");

      try {
        const { data: authData, error: authError } =
          await supabase.auth.getUser();

        if (authError) throw authError;

        const currentUser = authData.user ?? null;
        setUser(currentUser);

        // Ne charge pas les annonces ni les coordonnées de contact
        // si le compte n'est pas un compte étudiant confirmé.
        if (!isConfirmedStudent(currentUser)) {
          setAccessState("denied");
          setHousings([]);
          setLostItems([]);
          setSelectedHousingId(null);
          return;
        }

        setAccessState("allowed");

        const [housingRes, lostRes] = await Promise.all([
          supabase
            .from("housing_listings")
            .select("*")
            .order("created_at", { ascending: false }),

          supabase
            .from("lost_and_found")
            .select("*")
            .order("created_at", { ascending: false }),
        ]);

        const messages: string[] = [];

        const housingData = housingRes.error
          ? []
          : ((housingRes.data || []) as HousingRow[]);

        const lostData = lostRes.error
          ? []
          : ((lostRes.data || []) as LostFoundRow[]);

        setHousings(housingData);
        setLostItems(lostData);

        if (housingRes.error) {
          messages.push(
            "Impossible de charger les annonces de logement. Vérifie les permissions RLS de housing_listings."
          );
        }

        if (lostRes.error) {
          messages.push(
            "Impossible de charger les objets perdus/trouvés. Vérifie les permissions RLS de lost_and_found."
          );
        }

        setSelectedHousingId((previous) =>
          previous &&
            housingData.some(
              (housing) => String(housing.id) === String(previous)
            )
            ? previous
            : null
        );

        if (messages.length > 0) {
          setPageError(messages.join(" "));
        }
      } catch (error) {
        setAccessState("error");
        setPageError(getErrorMessage(error));
        setUser(null);
        setHousings([]);
        setLostItems([]);
        setSelectedHousingId(null);
      } finally {
        if (showInitialLoader) {
          setLoadingPage(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    void fetchCampusData(true);

    let refreshTimer: ReturnType<typeof setTimeout> | null = null;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        setUser(null);
        setAccessState("denied");
        setHousings([]);
        setLostItems([]);
        setSelectedHousingId(null);
        return;
      }

      if (
        event === "SIGNED_IN" ||
        event === "TOKEN_REFRESHED" ||
        event === "USER_UPDATED"
      ) {
        setUser(session?.user ?? null);

        // On diffère la requête afin de ne pas lancer d'appel Supabase
        // directement depuis le callback d'authentification.
        if (refreshTimer) clearTimeout(refreshTimer);
        refreshTimer = setTimeout(() => {
          void fetchCampusData(false);
        }, 0);
      }
    });

    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      subscription.unsubscribe();
    };
  }, [fetchCampusData]);

  const isStudent = isConfirmedStudent(user);

  const requireStudent = async (): Promise<User | null> => {
    try {
      const { data, error } = await supabase.auth.getUser();

      if (error) throw error;

      const currentUser = data.user ?? null;
      setUser(currentUser);

      if (!isConfirmedStudent(currentUser)) {
        setAccessState("denied");
        setHousings([]);
        setLostItems([]);
        setSelectedHousingId(null);

        alert(
          "Cette action est réservée aux étudiants connectés avec une adresse @etu.uae.ac.ma confirmée."
        );

        return null;
      }

      setAccessState("allowed");
      return currentUser;
    } catch (error) {
      alert(
        `Impossible de vérifier ton compte : ${getErrorMessage(error)}`
      );
      return null;
    }
  };

  const setHousingCoordinates = (
    value: [number, number] | null
  ) => {
    const coords = value ? parseTangerCoords(value) : null;

    setHCoords(coords);

    if (coords) {
      setHLatInput(String(coords[0]));
      setHLonInput(String(coords[1]));
    } else {
      setHLatInput("");
      setHLonInput("");
    }
  };

  const applyManualCoords = (latStr: string, lonStr: string) => {
    setHLatInput(latStr);
    setHLonInput(lonStr);

    if (latStr.trim() === "" && lonStr.trim() === "") {
      setHCoords(null);
      return;
    }

    // Une saisie incomplète ou hors zone reste visible dans les champs,
    // mais n'est pas considérée comme une coordonnée valide.
    setHCoords(parseTangerCoords([latStr, lonStr]));
  };

  const housingPins: HousingListingPin[] = useMemo(
    () =>
      housings.map((housing) => ({
        id: String(housing.id),
        title: cleanText(housing.title, 100) || undefined,
        rent: housing.price_dh ?? undefined,
        neighborhood: cleanText(housing.location, 120) || undefined,
        address: cleanText(housing.location, 120) || undefined,
        details: cleanText(housing.description, 500) || undefined,
        contact: cleanText(housing.contact_info, 120) || undefined,
        coords: parseTangerCoords(housing.coords),
      })),
    [housings]
  );

  const handleUseCurrentGpsForHousing = () => {
    if (
      typeof navigator === "undefined" ||
      !navigator.geolocation
    ) {
      alert("La géolocalisation n'est pas supportée par ce navigateur.");
      return;
    }

    setLocatingHousing(true);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords = parseTangerCoords([
          position.coords.latitude,
          position.coords.longitude,
        ]);

        if (!coords) {
          alert(
            "La position GPS reçue se trouve hors de la zone approximative de Tanger."
          );
          setLocatingHousing(false);
          return;
        }

        setHousingCoordinates(coords);
        setPickingHousingCoords(false);
        setLocatingHousing(false);
      },
      (error) => {
        alert(
          `Impossible de récupérer la position GPS : ${error.message}`
        );
        setLocatingHousing(false);
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 3000,
      }
    );
  };

  // Publier une annonce logement
  const handleAddHousing = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    const currentUser = await requireStudent();
    if (!currentUser) return;

    const title = hTitle.trim();
    const location = hLocation.trim();
    const description = hDesc.trim();
    const contact = hContact.trim();
    const price = Number(hPrice);

    if (!title || title.length > 100) {
      alert(
        "Le titre est obligatoire et ne doit pas dépasser 100 caractères."
      );
      return;
    }

    if (
      !Number.isSafeInteger(price) ||
      price < 1 ||
      price > 100000
    ) {
      alert("Indique un loyer valide en DH, supérieur à zéro.");
      return;
    }

    if (!location || location.length > 120) {
      alert(
        "Le quartier est obligatoire et ne doit pas dépasser 120 caractères."
      );
      return;
    }

    if (description.length > 1000) {
      alert("La description ne doit pas dépasser 1 000 caractères.");
      return;
    }

    if (!contact || contact.length > 120) {
      alert(
        "Le contact est obligatoire et ne doit pas dépasser 120 caractères."
      );
      return;
    }

    const hasCoordinateInput =
      hLatInput.trim() !== "" || hLonInput.trim() !== "";

    let coords: [number, number] | null = null;

    if (hasCoordinateInput) {
      if (hLatInput.trim() === "" || hLonInput.trim() === "") {
        alert("Saisis les deux coordonnées : latitude et longitude.");
        return;
      }

      coords = parseTangerCoords([hLatInput, hLonInput]);

      if (!coords) {
        alert(
          "Les coordonnées ne sont pas valides ou se trouvent hors de la zone approximative de Tanger."
        );
        return;
      }
    } else if (hCoords) {
      coords = parseTangerCoords(hCoords);

      if (!coords) {
        alert(
          "La position du logement est invalide ou hors de la zone de Tanger."
        );
        return;
      }
    }

    setPostingHousing(true);

    try {
      const payload: Record<string, any> = {
        title,
        price_dh: price,
        location,
        description,
        contact_info: contact,
        author_id: currentUser.id,
      };

      if (coords) {
        payload.coords = coords;
      }

      const { data, error } = await supabase
        .from("housing_listings")
        .insert(payload)
        .select()
        .single();

      if (error) throw error;

      setHTitle("");
      setHPrice("");
      setHDesc("");
      setHContact("");
      setHousingCoordinates(null);
      setPickingHousingCoords(false);

      if (data?.id !== undefined && data?.id !== null) {
        const createdHousing = data as HousingRow;

        setHousings((previous) => [
          createdHousing,
          ...previous,
        ]);
        setSelectedHousingId(String(createdHousing.id));
      } else {
        await fetchCampusData(false);
      }
    } catch (error) {
      alert(
        `Erreur publication logement : ${getErrorMessage(error)}`
      );
    } finally {
      setPostingHousing(false);
    }
  };

  // Supprimer sa propre annonce logement
  const handleDeleteHousing = async (
    id: string | number
  ) => {
    const currentUser = await requireStudent();
    if (!currentUser) return;

    const listing = housings.find(
      (housing) => String(housing.id) === String(id)
    );

    if (!listing || listing.author_id !== currentUser.id) {
      alert("Tu peux supprimer uniquement ta propre annonce.");
      return;
    }

    if (
      !window.confirm(
        "Voulez-vous vraiment supprimer cette annonce ?"
      )
    ) {
      return;
    }

    setDeletingHousingId(id);

    try {
      const { data, error } = await supabase
        .from("housing_listings")
        .delete()
        .eq("id", id)
        .eq("author_id", currentUser.id)
        .select("id")
        .maybeSingle();

      if (error) throw error;

      if (!data) {
        throw new Error(
          "Aucune annonce supprimée. Vérifie les règles RLS de Supabase."
        );
      }

      setHousings((previous) =>
        previous.filter(
          (housing) => String(housing.id) !== String(id)
        )
      );

      setSelectedHousingId((previous) =>
        previous && String(previous) === String(id) ? null : previous
      );
    } catch (error) {
      alert(`Erreur suppression : ${getErrorMessage(error)}`);
    } finally {
      setDeletingHousingId(null);
    }
  };

  // Publier un objet perdu / trouvé
  const handleAddLostItem = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    const currentUser = await requireStudent();
    if (!currentUser) return;

    const title = lTitle.trim();
    const location = lLocation.trim();
    const description = lDesc.trim();
    const contact = lContact.trim();

    if (lType !== "lost" && lType !== "found") {
      alert("Le type de signalement est invalide.");
      return;
    }

    if (!title || title.length > 100) {
      alert(
        "Le nom de l'objet est obligatoire et ne doit pas dépasser 100 caractères."
      );
      return;
    }

    if (!location || location.length > 120) {
      alert(
        "Le lieu est obligatoire et ne doit pas dépasser 120 caractères."
      );
      return;
    }

    if (description.length > 500) {
      alert("La description ne doit pas dépasser 500 caractères.");
      return;
    }

    if (!contact || contact.length > 120) {
      alert(
        "Le contact est obligatoire et ne doit pas dépasser 120 caractères."
      );
      return;
    }

    setPostingLost(true);

    try {
      const payload: Record<string, any> = {
        type: lType,
        title,
        location,
        description,
        contact_info: contact,
        status: "open",
        author_id: currentUser.id,
      };

      const { error } = await supabase
        .from("lost_and_found")
        .insert(payload);

      if (error) throw error;

      setLTitle("");
      setLLocation("");
      setLDesc("");
      setLContact("");

      await fetchCampusData(false);
    } catch (error) {
      alert(`Erreur publication objet : ${getErrorMessage(error)}`);
    } finally {
      setPostingLost(false);
    }
  };

  // Supprimer son propre signalement
  const handleDeleteLostItem = async (
    id: string | number
  ) => {
    const currentUser = await requireStudent();
    if (!currentUser) return;

    const item = lostItems.find(
      (entry) => String(entry.id) === String(id)
    );

    if (!item || item.author_id !== currentUser.id) {
      alert("Tu peux supprimer uniquement ton propre signalement.");
      return;
    }

    if (
      !window.confirm(
        "Voulez-vous vraiment supprimer ce signalement ?"
      )
    ) {
      return;
    }

    setDeletingLostId(id);

    try {
      const { data, error } = await supabase
        .from("lost_and_found")
        .delete()
        .eq("id", id)
        .eq("author_id", currentUser.id)
        .select("id")
        .maybeSingle();

      if (error) throw error;

      if (!data) {
        throw new Error(
          "Aucun signalement supprimé. Vérifie les règles RLS de Supabase."
        );
      }

      setLostItems((previous) =>
        previous.filter(
          (entry) => String(entry.id) !== String(id)
        )
      );
    } catch (error) {
      alert(`Erreur suppression : ${getErrorMessage(error)}`);
    } finally {
      setDeletingLostId(null);
    }
  };

  // Seul l'auteur peut marquer son signalement comme résolu
  const handleResolveItem = async (
    id: string | number
  ) => {
    const currentUser = await requireStudent();
    if (!currentUser) return;

    const item = lostItems.find(
      (entry) => String(entry.id) === String(id)
    );

    if (!item || item.author_id !== currentUser.id) {
      alert(
        "Seul l'auteur du signalement peut le marquer comme retrouvé."
      );
      return;
    }

    if (item.status !== "open") {
      alert("Ce signalement n'est plus en attente.");
      return;
    }

    setResolvingId(id);

    try {
      const { data, error } = await supabase
        .from("lost_and_found")
        .update({ status: "resolved" })
        .eq("id", id)
        .eq("author_id", currentUser.id)
        .eq("status", "open")
        .select("id")
        .maybeSingle();

      if (error) throw error;

      if (!data) {
        throw new Error(
          "Mise à jour refusée. Vérifie les règles RLS de Supabase."
        );
      }

      setLostItems((previous) =>
        previous.map((entry) =>
          String(entry.id) === String(id)
            ? { ...entry, status: "resolved" }
            : entry
        )
      );
    } catch (error) {
      alert(`Erreur mise à jour : ${getErrorMessage(error)}`);
    } finally {
      setResolvingId(null);
    }
  };

  if (loadingPage || accessState === "loading") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50">
        <Loader2 className="h-9 w-9 animate-spin text-emerald-600" />
        <p className="text-sm text-slate-500">
          Vérification de ton compte étudiant...
        </p>
      </main>
    );
  }

  if (accessState !== "allowed" || !isStudent) {
    const accessMessage =
      accessState === "error"
        ? pageError ||
        "Impossible de vérifier ton compte pour le moment."
        : pageError ||
        "Cette page est réservée aux étudiants utilisant une adresse @etu.uae.ac.ma confirmée.";

    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-sm">
          <Home className="mx-auto h-12 w-12 text-emerald-600" />

          <h1 className="mt-4 text-xl font-bold text-slate-900">
            Espace réservé aux étudiants
          </h1>

          <p className="mt-3 text-sm leading-6 text-slate-600">
            {accessMessage}
          </p>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <LogIn className="h-4 w-4" />
              Se connecter
            </Link>

            {accessState === "error" && (
              <button
                type="button"
                onClick={() => void fetchCampusData(true)}
                className="rounded-xl border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Réessayer
              </button>
            )}
          </div>
        </section>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2.5 rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
            title="Retour à l'accueil"
            aria-label="Retour à l'accueil"
          >
            <ArrowLeft className="h-5 w-5" />
            <img
              src="/logo-ensa-tanger.png"
              alt="Logo ENSA Tanger"
              className="h-9 w-auto shrink-0 object-contain"
            />
          </Link>

          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold text-emerald-700">
              Vie de Campus &amp; Logistique
            </h1>
            <p className="hidden text-xs text-slate-500 sm:block">
              Carte interactive, logements étudiants et objets perdus/trouvés
            </p>
          </div>
        </div>

        <span className="hidden max-w-56 truncate text-xs text-slate-500 sm:block">
          {user?.email}
        </span>
      </header>

      <main className="mx-auto max-w-7xl space-y-8 p-4 sm:p-6">
        {pageError && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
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

        {/* CARTE INTERACTIVE */}

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-bold text-slate-800">
              <MapPin className="h-5 w-5 text-emerald-600" />
              Carte Interactive — ENSA Tanger &amp; alentours
            </h2>

            <span className="text-xs text-slate-500">
              Bus, logements et localisation des annonces
            </span>
          </div>

          <CampusMap
            housingListings={housingPins}
            selectedHousingId={selectedHousingId}
            onSelectHousing={setSelectedHousingId}
            draftCoords={hCoords}
            pickingHousingCoords={pickingHousingCoords}
            onPickHousingCoords={(coords) => {
              const validatedCoords = parseTangerCoords(coords);

              if (!validatedCoords) {
                alert(
                  "Les coordonnées sélectionnées sont invalides ou hors de la zone approximative de Tanger."
                );
                return;
              }

              setHousingCoordinates(validatedCoords);
              setPickingHousingCoords(false);
            }}
          />
        </section>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          {/* LOGEMENTS */}

          <div className="space-y-6">
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
              <h2 className="mb-4 flex items-center gap-2 font-bold text-slate-800">
                <Home className="h-5 w-5 text-emerald-600" />
                Logements &amp; colocations près de l&apos;ENSA (
                {housings.length})
              </h2>

              {housings.length === 0 ? (
                <p className="py-4 text-center text-sm text-slate-500">
                  Aucune annonce de logement pour le moment.
                </p>
              ) : (
                <div className="max-h-80 space-y-3 overflow-y-auto pr-1">
                  {housings.map((housing) => {
                    const housingId = String(housing.id);
                    const isSelected =
                      selectedHousingId === housingId;
                    const isOwner =
                      housing.author_id === user?.id;
                    const title =
                      cleanText(housing.title, 100) ||
                      "Offre de logement";
                    const location =
                      cleanText(housing.location, 120) ||
                      "Quartier non renseigné";
                    const description = cleanText(
                      housing.description,
                      1000
                    );
                    const contact = cleanText(
                      housing.contact_info,
                      120
                    );
                    const coords = parseTangerCoords(
                      housing.coords
                    );

                    return (
                      <article
                        key={housing.id}
                        className={`rounded-xl border p-4 transition ${isSelected
                            ? "border-emerald-500 bg-emerald-50/40"
                            : "border-slate-200 hover:border-emerald-300"
                          }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <h3 className="min-w-0 flex-1 font-semibold text-slate-900">
                            {title}
                          </h3>

                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
                              {formatRent(housing.price_dh)} / mois
                            </span>

                            <button
                              type="button"
                              onClick={() =>
                                setSelectedHousingId(housingId)
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50"
                              title="Voir sur la carte"
                            >
                              <Navigation className="h-3.5 w-3.5" />
                              GPS
                            </button>

                            {isOwner && (
                              <button
                                type="button"
                                disabled={
                                  String(deletingHousingId) ===
                                  housingId
                                }
                                onClick={() =>
                                  void handleDeleteHousing(housing.id)
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                                title="Supprimer ta propre annonce"
                              >
                                {String(deletingHousingId) ===
                                  housingId ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
                                )}
                                Supprimer
                              </button>
                            )}
                          </div>
                        </div>

                        <p className="mt-2 text-xs font-medium text-emerald-700">
                          📍 {location}
                        </p>

                        {coords && (
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            GPS : {coords[0].toFixed(5)},{" "}
                            {coords[1].toFixed(5)}
                          </p>
                        )}

                        {description && (
                          <p className="mt-1 break-words text-xs text-slate-600">
                            {description}
                          </p>
                        )}

                        <p className="mt-2 flex items-start gap-1 text-xs font-medium text-slate-800">
                          <Phone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                          <span>
                            Contact : {contact || "Non renseigné"}
                          </span>
                        </p>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* FORMULAIRE LOGEMENT */}

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-800">
                <PlusCircle className="h-4 w-4 text-emerald-600" />
                Publier une offre de logement / colocation
              </h3>

              <form
                onSubmit={handleAddHousing}
                className="space-y-3"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input
                    type="text"
                    required
                    maxLength={100}
                    placeholder="Ex. : Chambre en coloc"
                    value={hTitle}
                    onChange={(event) =>
                      setHTitle(event.target.value)
                    }
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
                  />

                  <input
                    type="number"
                    required
                    min={1}
                    max={100000}
                    step={1}
                    placeholder="Loyer (DH)"
                    value={hPrice}
                    onChange={(event) =>
                      setHPrice(event.target.value)
                    }
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <input
                  type="text"
                  required
                  maxLength={120}
                  placeholder="Quartier / résidence (ex. : Boukhalef)"
                  value={hLocation}
                  onChange={(event) =>
                    setHLocation(event.target.value)
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />

                <textarea
                  rows={2}
                  maxLength={1000}
                  placeholder="Détails : meublé, Wi-Fi, distance de l'école..."
                  value={hDesc}
                  onChange={(event) =>
                    setHDesc(event.target.value)
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />

                <input
                  type="text"
                  required
                  maxLength={120}
                  placeholder="Téléphone / WhatsApp / email de contact"
                  value={hContact}
                  onChange={(event) =>
                    setHContact(event.target.value)
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />

                {/* LOCALISATION */}

                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setPickingHousingCoords((current) => !current)
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-medium ${pickingHousingCoords
                          ? "border-amber-400 bg-amber-50 text-amber-900"
                          : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                        }`}
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      {pickingHousingCoords
                        ? "Clique sur la carte..."
                        : "Choisir sur la carte"}
                    </button>

                    <button
                      type="button"
                      disabled={locatingHousing}
                      onClick={handleUseCurrentGpsForHousing}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {locatingHousing ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Crosshair className="h-3.5 w-3.5" />
                      )}
                      {locatingHousing ? "GPS..." : "Ma position GPS"}
                    </button>

                    {hCoords && (
                      <button
                        type="button"
                        onClick={() => setHousingCoordinates(null)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1.5 font-medium text-rose-700"
                      >
                        <X className="h-3.5 w-3.5" />
                        Effacer GPS
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <input
                      type="number"
                      step="any"
                      placeholder="Latitude"
                      value={hLatInput}
                      onChange={(event) =>
                        applyManualCoords(
                          event.target.value,
                          hLonInput
                        )
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />

                    <input
                      type="number"
                      step="any"
                      placeholder="Longitude"
                      value={hLonInput}
                      onChange={(event) =>
                        applyManualCoords(
                          hLatInput,
                          event.target.value
                        )
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>

                  <p className="text-slate-600">
                    {hCoords
                      ? `Position sélectionnée : ${hCoords[0]}, ${hCoords[1]}`
                      : "Optionnel : choisis la position sur la carte, avec le GPS ou en saisissant les coordonnées."}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    La zone vérifiée est approximative et limitée aux
                    alentours de Tanger.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={postingHousing}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {postingHousing && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  {postingHousing
                    ? "Publication..."
                    : "Publier le logement"}
                </button>
              </form>
            </section>
          </div>

          {/* OBJETS PERDUS / TROUVÉS */}

          <div className="space-y-6">
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
              <h2 className="mb-4 flex items-center gap-2 font-bold text-slate-800">
                <Search className="h-5 w-5 text-amber-600" />
                Objets perdus &amp; trouvés ({lostItems.length})
              </h2>

              {lostItems.length === 0 ? (
                <p className="py-4 text-center text-sm text-slate-500">
                  Aucun objet signalé pour le moment.
                </p>
              ) : (
                <div className="max-h-80 space-y-3 overflow-y-auto pr-1">
                  {lostItems.map((item) => {
                    const isOwner = item.author_id === user?.id;
                    const isResolved = item.status === "resolved";
                    const itemType =
                      item.type === "lost"
                        ? "PERDU"
                        : item.type === "found"
                          ? "TROUVÉ"
                          : "SIGNALÉ";

                    return (
                      <article
                        key={item.id}
                        className={`rounded-xl border p-4 ${isResolved
                            ? "border-slate-200 bg-slate-50"
                            : "border-slate-200"
                          }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <span
                              className={`mr-2 inline-block rounded px-2 py-0.5 text-xs font-semibold ${item.type === "lost"
                                  ? "bg-red-100 text-red-700"
                                  : "bg-blue-100 text-blue-700"
                                }`}
                            >
                              {itemType}
                            </span>

                            <span className="break-words text-sm font-semibold text-slate-900">
                              {cleanText(item.title, 100) ||
                                "Objet sans titre"}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {isResolved ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Résolu
                              </span>
                            ) : (
                              isOwner && (
                                <button
                                  type="button"
                                  disabled={
                                    String(resolvingId) ===
                                    String(item.id)
                                  }
                                  onClick={() =>
                                    void handleResolveItem(item.id)
                                  }
                                  className="text-xs text-slate-500 underline hover:text-emerald-600 disabled:opacity-50"
                                >
                                  {String(resolvingId) ===
                                    String(item.id)
                                    ? "Mise à jour..."
                                    : "Marquer retrouvé"}
                                </button>
                              )
                            )}

                            {isOwner && (
                              <button
                                type="button"
                                disabled={
                                  String(deletingLostId) ===
                                  String(item.id)
                                }
                                onClick={() =>
                                  void handleDeleteLostItem(item.id)
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                                title="Supprimer ton signalement"
                              >
                                {String(deletingLostId) ===
                                  String(item.id) ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
                                )}
                                Supprimer
                              </button>
                            )}
                          </div>
                        </div>

                        <p className="mt-2 break-words text-xs text-slate-600">
                          Lieu :{" "}
                          {cleanText(item.location, 120) ||
                            "Non renseigné"}
                          {cleanText(item.description, 500)
                            ? ` — ${cleanText(item.description, 500)}`
                            : ""}
                        </p>

                        <p className="mt-1.5 break-words text-xs font-medium text-slate-800">
                          Contact :{" "}
                          {cleanText(item.contact_info, 120) ||
                            "Non renseigné"}
                        </p>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* FORMULAIRE OBJET PERDU / TROUVÉ */}

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-800">
                <PlusCircle className="h-4 w-4 text-amber-600" />
                Signaler un objet perdu ou trouvé
              </h3>

              <form
                onSubmit={handleAddLostItem}
                className="space-y-3"
              >
                <div className="grid grid-cols-3 gap-3">
                  <select
                    value={lType}
                    onChange={(event) =>
                      setLType(event.target.value as "lost" | "found")
                    }
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="lost">J&apos;ai perdu</option>
                    <option value="found">J&apos;ai trouvé</option>
                  </select>

                  <input
                    type="text"
                    required
                    maxLength={100}
                    placeholder="Objet (ex. : calculatrice)"
                    value={lTitle}
                    onChange={(event) =>
                      setLTitle(event.target.value)
                    }
                    className="col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <input
                  type="text"
                  required
                  maxLength={120}
                  placeholder="Lieu (ex. : amphi A, salle TP2)"
                  value={lLocation}
                  onChange={(event) =>
                    setLLocation(event.target.value)
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />

                <input
                  type="text"
                  maxLength={500}
                  placeholder="Description rapide (couleur, signe distinctif...)"
                  value={lDesc}
                  onChange={(event) =>
                    setLDesc(event.target.value)
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />

                <input
                  type="text"
                  required
                  maxLength={120}
                  placeholder="Ton contact : téléphone, Instagram ou email"
                  value={lContact}
                  onChange={(event) =>
                    setLContact(event.target.value)
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />

                <p className="text-xs leading-5 text-slate-500">
                  Ne publie pas les coordonnées personnelles d’une autre
                  personne sans son accord.
                </p>

                <button
                  type="submit"
                  disabled={postingLost}
                  className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {postingLost && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  {postingLost
                    ? "Envoi..."
                    : "Publier le signalement"}
                </button>
              </form>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
