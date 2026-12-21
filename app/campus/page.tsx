"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { supabase } from "@/lib/supabase";
import type { HousingListingPin } from "@/components/CampusMap";
import {
  ArrowLeft,
  CheckCircle2,
  Crosshair,
  Home,
  MapPin,
  Navigation,
  Phone,
  PlusCircle,
  Search,
  Trash2,
  X,
} from "lucide-react";

const CampusMap = dynamic(() => import("@/components/CampusMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[420px] w-full items-center justify-center rounded-xl bg-slate-100 text-sm text-slate-500">
      Chargement de la carte interactive de l&apos;ENSA Tanger...
    </div>
  ),
});

type Coordinates = [number, number];

type AuthUser = {
  id: string;
  email?: string | null;
  email_confirmed_at?: string | null;
};

type VerifiedStudentUser = AuthUser & {
  id: string;
  email: string;
  email_confirmed_at: string;
};

type HousingRow = {
  id: string;
  title: string;
  price_dh: number;
  location: string;
  description: string | null;
  contact_info: string;
  author_id: string | null;
  created_at: string | null;
  coords: unknown;
};

type LostItemRow = {
  id: string;
  type: string;
  title: string;
  location: string;
  description: string | null;
  contact_info: string;
  status: string | null;
  author_id: string | null;
  created_at: string | null;
};

type CampusPlaceKind =
  | "room"
  | "building"
  | "service"
  | "restaurant"
  | "pharmacy"
  | "bus_stop"
  | "study_room";

type CampusPlace = {
  id: string;
  name: string;
  kind: CampusPlaceKind;
  building?: string;
  floor?: string;
  room?: string;
  description?: string;
  coords?: Coordinates | null;
  floorPlanUrl?: string;
  openingHours?: string;
  openingHoursVerifiedAt?: string;
  busTimes?: string;
  busScheduleVerifiedAt?: string;
  accessibilityNotes?: string;
  accessibilityVerifiedAt?: string;
  availability?: "available" | "occupied" | "unknown";
  availabilityCheckedAt?: string;
};

type CoursePlan = {
  module: string;
  room: string;
  startsAt: string;
  placeId: string;
};

const EMPTY_COURSE: CoursePlan = {
  module: "",
  room: "",
  startsAt: "",
  placeId: "",
};

const STUDENT_EMAIL_REGEX = /^[^@\s]+@etu\.uae\.ac\.ma$/i;

const TANGER_BOUNDS = {
  minLat: 35.5,
  maxLat: 35.95,
  minLon: -6.15,
  maxLon: -5.55,
};

const PLACE_KIND_LABELS: Record<CampusPlaceKind, string> = {
  room: "Salle",
  building: "Bâtiment",
  service: "Service",
  restaurant: "Restaurant",
  pharmacy: "Pharmacie",
  bus_stop: "Arrêt de bus",
  study_room: "Salle de travail",
};

const CAMPUS_PLACES: CampusPlace[] = [];

const EXTERNAL_MAP_SEARCHES = [
  {
    label: "Restaurants universitaires",
    query: "restaurant universitaire près de ENSA Tanger",
    emoji: "🍽️",
  },
  {
    label: "Pharmacies proches",
    query: "pharmacie près de ENSA Tanger",
    emoji: "💊",
  },
  {
    label: "Arrêts de bus",
    query: "arrêt de bus près de ENSA Tanger Tanger",
    emoji: "🚌",
  },
];

function isVerifiedStudent(user: AuthUser | null): user is VerifiedStudentUser {
  return Boolean(
    user?.id &&
      user.email &&
      user.email_confirmed_at &&
      STUDENT_EMAIL_REGEX.test(user.email)
  );
}

function isTangerCoords(lat: number, lon: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= TANGER_BOUNDS.minLat &&
    lat <= TANGER_BOUNDS.maxLat &&
    lon >= TANGER_BOUNDS.minLon &&
    lon <= TANGER_BOUNDS.maxLon
  );
}

function parseTangerCoords(value: unknown): Coordinates | null {
  if (!Array.isArray(value) || value.length < 2) return null;

  const lat = Number(value[0]);
  const lon = Number(value[1]);

  if (!isTangerCoords(lat, lon)) return null;

  return [Number(lat.toFixed(6)), Number(lon.toFixed(6))];
}

function getErrorMessage(error: unknown): string {
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof (error as { message?: unknown }).message === "string"
  ) {
    return (error as { message: string }).message;
  }

  return "Une erreur inconnue est survenue.";
}

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("fr")
    .trim();
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat("fr-MA", {
    dateStyle: "medium",
  }).format(date);
}

function calculateDistanceMeters(from: Coordinates, to: Coordinates): number {
  const earthRadius = 6_371_000;
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

  const lat1 = toRadians(from[0]);
  const lat2 = toRadians(to[0]);
  const deltaLat = toRadians(to[0] - from[0]);
  const deltaLon = toRadians(to[1] - from[1]);

  const a =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLon / 2) ** 2;

  return earthRadius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function googleMapsDirectionsUrl(coords: Coordinates): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${coords[0]},${coords[1]}&travelmode=walking`;
}

function googleMapsSearchUrl(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    query
  )}`;
}

export default function CampusPage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);
  const [pageError, setPageError] = useState("");

  const [housings, setHousings] = useState<HousingRow[]>([]);
  const [lostItems, setLostItems] = useState<LostItemRow[]>([]);
  const [selectedHousingId, setSelectedHousingId] = useState<string | null>(null);

  const [hTitle, setHTitle] = useState("");
  const [hPrice, setHPrice] = useState("");
  const [hLocation, setHLocation] = useState("Boukhalef (à 5 min de l'ENSA)");
  const [hDesc, setHDesc] = useState("");
  const [hContact, setHContact] = useState("");
  const [hCoords, setHCoords] = useState<Coordinates | null>(null);
  const [hLatInput, setHLatInput] = useState("");
  const [hLonInput, setHLonInput] = useState("");
  const [coordinateError, setCoordinateError] = useState("");
  const [pickingHousingCoords, setPickingHousingCoords] = useState(false);
  const [locatingHousing, setLocatingHousing] = useState(false);
  const [postingHousing, setPostingHousing] = useState(false);
  const [deletingHousingId, setDeletingHousingId] = useState<string | null>(null);

  const [lType, setLType] = useState<"lost" | "found">("lost");
  const [lTitle, setLTitle] = useState("");
  const [lLocation, setLLocation] = useState("");
  const [lDesc, setLDesc] = useState("");
  const [lContact, setLContact] = useState("");
  const [postingLost, setPostingLost] = useState(false);
  const [deletingLostId, setDeletingLostId] = useState<string | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  const [placeSearch, setPlaceSearch] = useState("");
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [copyMessage, setCopyMessage] = useState("");
  const [currentCoords, setCurrentCoords] = useState<Coordinates | null>(null);
  const [navigationLocationError, setNavigationLocationError] = useState("");

  const [courseDraft, setCourseDraft] = useState<CoursePlan>(EMPTY_COURSE);
  const [savedCourse, setSavedCourse] = useState<CoursePlan | null>(null);
  const [currentTime, setCurrentTime] = useState<number | null>(null);

  const fetchCampusData = useCallback(async () => {
    setPageLoading(true);
    setPageError("");

    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;

      const currentUser = (authData.user ?? null) as AuthUser | null;
      setUser(currentUser);
      setAuthReady(true);

      if (!isVerifiedStudent(currentUser)) {
        setHousings([]);
        setLostItems([]);
        setSelectedHousingId(null);
        return;
      }

      const [housingRes, lostRes] = await Promise.all([
        supabase
          .from("housing_listings")
          .select(
            "id,title,price_dh,location,description,contact_info,author_id,created_at,coords"
          )
          .order("created_at", { ascending: false }),
        supabase
          .from("lost_and_found")
          .select(
            "id,type,title,location,description,contact_info,status,author_id,created_at"
          )
          .order("created_at", { ascending: false }),
      ]);

      if (housingRes.error) throw housingRes.error;
      if (lostRes.error) throw lostRes.error;

      const housingData = (housingRes.data ?? []) as HousingRow[];
      setHousings(housingData);
      setLostItems((lostRes.data ?? []) as LostItemRow[]);

      setSelectedHousingId((previous) =>
        previous && housingData.some((housing) => String(housing.id) === previous)
          ? previous
          : null
      );
    } catch (error) {
      setAuthReady(true);
      setPageError(getErrorMessage(error));
    } finally {
      setPageLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchCampusData();
  }, [fetchCampusData]);

  useEffect(() => {
    const placeId = new URLSearchParams(window.location.search).get("place");
    if (placeId) setSelectedPlaceId(placeId);
  }, []);

  useEffect(() => {
    setCurrentTime(Date.now());
    const interval = window.setInterval(() => {
      setCurrentTime(Date.now());
    }, 30_000);

    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!user?.id) return;

    const storageKey = `ensa-next-course-${user.id}`;
    setCourseDraft({ ...EMPTY_COURSE });
    setSavedCourse(null);

    try {
      const rawCourse = window.localStorage.getItem(storageKey);
      if (!rawCourse) return;

      const parsed = JSON.parse(rawCourse) as Partial<CoursePlan>;
      const course: CoursePlan = {
        module: String(parsed.module ?? ""),
        room: String(parsed.room ?? ""),
        startsAt: String(parsed.startsAt ?? ""),
        placeId: String(parsed.placeId ?? ""),
      };

      if (course.module || course.room || course.startsAt) {
        setCourseDraft(course);
        setSavedCourse(course);
      }
    } catch {
      setSavedCourse(null);
      setCourseDraft({ ...EMPTY_COURSE });
    }
  }, [user?.id]);

  const housingPins: HousingListingPin[] = useMemo(
    () =>
      housings.map((housing) => ({
        id: String(housing.id),
        title: housing.title,
        rent: housing.price_dh,
        neighborhood: housing.location,
        address: housing.location,
        details: housing.description ?? "",
        contact: housing.contact_info,
        coords: parseTangerCoords(housing.coords),
      })),
    [housings]
  );

  const visiblePlaces = useMemo(() => {
    const query = normalizeText(placeSearch);
    if (!query) return CAMPUS_PLACES;

    return CAMPUS_PLACES.filter((place) => {
      const searchableText = normalizeText(
        [
          place.id,
          place.name,
          place.kind,
          place.building,
          place.floor,
          place.room,
          place.description,
        ]
          .filter(Boolean)
          .join(" ")
      );

      return searchableText.includes(query);
    });
  }, [placeSearch]);

  const selectedPlace = useMemo(
    () => CAMPUS_PLACES.find((place) => place.id === selectedPlaceId) ?? null,
    [selectedPlaceId]
  );

  const selectedPlaceCoords = selectedPlace
    ? parseTangerCoords(selectedPlace.coords)
    : null;

  const selectedPlaceLink =
    selectedPlace && typeof window !== "undefined"
      ? `${window.location.origin}/campus?place=${encodeURIComponent(
          selectedPlace.id
        )}`
      : "";

  const qrImageUrl = selectedPlaceLink
    ? `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(
        selectedPlaceLink
      )}`
    : "";

  const coursePlace = useMemo(() => {
    if (!savedCourse) return null;

    if (savedCourse.placeId) {
      const selected = CAMPUS_PLACES.find(
        (place) => place.id === savedCourse.placeId
      );
      if (selected) return selected;
    }

    const room = normalizeText(savedCourse.room);
    if (!room) return null;

    return (
      CAMPUS_PLACES.find(
        (place) =>
          place.kind === "room" &&
          [place.id, place.name, place.room].some(
            (value) => value && normalizeText(value) === room
          )
      ) ?? null
    );
  }, [savedCourse]);

  const courseCoords = coursePlace ? parseTangerCoords(coursePlace.coords) : null;

  const courseStartTimestamp = savedCourse?.startsAt
    ? new Date(savedCourse.startsAt).getTime()
    : Number.NaN;

  const minutesUntilCourse =
    currentTime !== null && Number.isFinite(courseStartTimestamp)
      ? Math.ceil((courseStartTimestamp - currentTime) / 60_000)
      : null;

  const distanceToCourse =
    currentCoords && courseCoords
      ? Math.round(calculateDistanceMeters(currentCoords, courseCoords))
      : null;

  const estimatedWalkingMinutes =
    distanceToCourse === null
      ? null
      : Math.max(1, Math.ceil(distanceToCourse / 80));

  const getStudentUser = async (): Promise<VerifiedStudentUser | null> => {
    const { data, error } = await supabase.auth.getUser();

    if (error) {
      alert("Impossible de vérifier la connexion : " + error.message);
      return null;
    }

    const currentUser = (data.user ?? null) as AuthUser | null;
    setUser(currentUser);

    if (!isVerifiedStudent(currentUser)) {
      alert(
        "Cette action est réservée aux étudiants connectés avec une adresse @etu.uae.ac.ma confirmée."
      );
      return null;
    }

    return currentUser;
  };

  const setHousingCoordinates = (coords: Coordinates | null) => {
    setHCoords(coords);
    setHLatInput(coords ? String(coords[0]) : "");
    setHLonInput(coords ? String(coords[1]) : "");
    setCoordinateError("");
  };

  const handleManualCoordinateChange = (field: "lat" | "lon", value: string) => {
    const nextLat = field === "lat" ? value : hLatInput;
    const nextLon = field === "lon" ? value : hLonInput;

    if (field === "lat") setHLatInput(value);
    else setHLonInput(value);

    if (!nextLat.trim() && !nextLon.trim()) {
      setHCoords(null);
      setCoordinateError("");
      return;
    }

    if (!nextLat.trim() || !nextLon.trim()) {
      setHCoords(null);
      setCoordinateError("Renseignez la latitude et la longitude.");
      return;
    }

    const lat = Number(nextLat);
    const lon = Number(nextLon);

    if (!isTangerCoords(lat, lon)) {
      setHCoords(null);
      setCoordinateError(
        "Coordonnées invalides ou hors de la zone approximative de Tanger."
      );
      return;
    }

    setHCoords([Number(lat.toFixed(6)), Number(lon.toFixed(6))]);
    setCoordinateError("");
  };

  const handleUseCurrentGpsForHousing = () => {
    if (!navigator.geolocation) {
      alert("La géolocalisation n'est pas supportée par ce navigateur.");
      return;
    }

    setLocatingHousing(true);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords: Coordinates = [
          Number(position.coords.latitude.toFixed(6)),
          Number(position.coords.longitude.toFixed(6)),
        ];

        if (!isTangerCoords(coords[0], coords[1])) {
          alert(
            "La position obtenue est hors de la zone approximative de Tanger."
          );
          setLocatingHousing(false);
          return;
        }

        setHousingCoordinates(coords);
        setPickingHousingCoords(false);
        setLocatingHousing(false);
      },
      (error) => {
        alert("Impossible de récupérer la position GPS : " + error.message);
        setLocatingHousing(false);
      },
      { enableHighAccuracy: true, timeout: 12_000 }
    );
  };

  const handleUseCurrentGpsForNavigation = () => {
    setNavigationLocationError("");

    if (!navigator.geolocation) {
      setNavigationLocationError(
        "La géolocalisation n'est pas disponible sur ce navigateur."
      );
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords: Coordinates = [
          Number(position.coords.latitude.toFixed(6)),
          Number(position.coords.longitude.toFixed(6)),
        ];

        if (!isTangerCoords(coords[0], coords[1])) {
          setNavigationLocationError(
            "Position en dehors de la zone approximative de Tanger."
          );
          return;
        }

        setCurrentCoords(coords);
        setNavigationLocationError("");
      },
      (error) => {
        setNavigationLocationError(
          "Impossible de récupérer la position GPS : " + error.message
        );
      },
      { enableHighAccuracy: true, timeout: 12_000 }
    );
  };

  const handleAddHousing = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (postingHousing) return;

    const currentUser = await getStudentUser();
    if (!currentUser) return;

    const title = hTitle.trim();
    const price = Number(hPrice);
    const location = hLocation.trim();
    const description = hDesc.trim();
    const contact = hContact.trim();

    if (!title || title.length > 100) {
      alert("Le titre est obligatoire (max 100 caractères).");
      return;
    }

    if (!Number.isInteger(price) || price < 1 || price > 100_000) {
      alert("Le loyer doit être un entier entre 1 et 100 000 DH.");
      return;
    }

    if (!location || location.length > 120) {
      alert("Le quartier est obligatoire (max 120 caractères).");
      return;
    }

    if (description.length > 1_000 || !contact || contact.length > 120) {
      alert("Description max 1 000 caractères et contact max 120 caractères.");
      return;
    }

    if (hCoords && !isTangerCoords(hCoords[0], hCoords[1])) {
      alert("Les coordonnées du logement ne sont pas valides.");
      return;
    }

    setPostingHousing(true);

    try {
      const { data, error } = await supabase
        .from("housing_listings")
        .insert({
          title,
          price_dh: price,
          location,
          description,
          contact_info: contact,
          coords: hCoords,
          author_id: currentUser.id,
        })
        .select(
          "id,title,price_dh,location,description,contact_info,author_id,created_at,coords"
        )
        .single();

      if (error) throw error;

      const newHousing = data as HousingRow;
      setHousings((previous) => [newHousing, ...previous]);
      setSelectedHousingId(String(newHousing.id));

      setHTitle("");
      setHPrice("");
      setHDesc("");
      setHContact("");
      setHousingCoordinates(null);
      setPickingHousingCoords(false);
    } catch (error) {
      alert("Erreur publication logement : " + getErrorMessage(error));
    } finally {
      setPostingHousing(false);
    }
  };

  const handleDeleteHousing = async (id: string) => {
    const currentUser = await getStudentUser();
    if (!currentUser) return;

    if (!window.confirm("Voulez-vous vraiment supprimer cette annonce ?")) return;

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
      if (!data) throw new Error("Aucune annonce supprimée (RLS).");

      setHousings((previous) =>
        previous.filter((housing) => String(housing.id) !== id)
      );
      setSelectedHousingId((previous) => (previous === id ? null : previous));
    } catch (error) {
      alert("Erreur suppression : " + getErrorMessage(error));
    } finally {
      setDeletingHousingId(null);
    }
  };

  const handleAddLostItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (postingLost) return;

    const currentUser = await getStudentUser();
    if (!currentUser) return;

    const title = lTitle.trim();
    const location = lLocation.trim();
    const description = lDesc.trim();
    const contact = lContact.trim();

    if (!title || title.length > 100) {
      alert("Le titre est obligatoire (max 100 caractères).");
      return;
    }

    if (!location || location.length > 120) {
      alert("Le lieu est obligatoire (max 120 caractères).");
      return;
    }

    if (description.length > 500 || !contact || contact.length > 120) {
      alert("Description max 500 caractères et contact max 120 caractères.");
      return;
    }

    setPostingLost(true);

    try {
      const { error } = await supabase.from("lost_and_found").insert({
        type: lType,
        title,
        location,
        description,
        contact_info: contact,
        status: "open",
        author_id: currentUser.id,
      });

      if (error) throw error;

      setLTitle("");
      setLLocation("");
      setLDesc("");
      setLContact("");

      await fetchCampusData();
    } catch (error) {
      alert("Erreur publication objet : " + getErrorMessage(error));
    } finally {
      setPostingLost(false);
    }
  };

  const handleDeleteLostItem = async (id: string) => {
    const currentUser = await getStudentUser();
    if (!currentUser) return;

    if (!window.confirm("Voulez-vous vraiment supprimer ce signalement ?")) return;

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
      if (!data) throw new Error("Aucun signalement supprimé (RLS).");

      setLostItems((previous) =>
        previous.filter((item) => String(item.id) !== id)
      );
    } catch (error) {
      alert("Erreur suppression : " + getErrorMessage(error));
    } finally {
      setDeletingLostId(null);
    }
  };

  const handleResolveItem = async (id: string) => {
    const currentUser = await getStudentUser();
    if (!currentUser) return;

    const item = lostItems.find((currentItem) => String(currentItem.id) === id);

    if (!item || item.author_id !== currentUser.id || item.status !== "open") {
      alert("Seul l'auteur peut modifier le statut de ce signalement.");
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
      if (!data) throw new Error("Mise à jour refusée (RLS).");

      setLostItems((previous) =>
        previous.map((currentItem) =>
          String(currentItem.id) === id
            ? { ...currentItem, status: "resolved" }
            : currentItem
        )
      );
    } catch (error) {
      alert("Erreur mise à jour : " + getErrorMessage(error));
    } finally {
      setResolvingId(null);
    }
  };

  const handleSaveCourse = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user?.id) return;

    const course: CoursePlan = {
      module: courseDraft.module.trim(),
      room: courseDraft.room.trim(),
      startsAt: courseDraft.startsAt,
      placeId: courseDraft.placeId,
    };

    if (!course.module || !course.room || !course.startsAt) {
      alert("Renseigne le module, la salle et l'heure du prochain cours.");
      return;
    }

    if (Number.isNaN(new Date(course.startsAt).getTime())) {
      alert("L'heure du cours n'est pas valide.");
      return;
    }

    setSavedCourse(course);
    setCourseDraft(course);

    try {
      window.localStorage.setItem(
        `ensa-next-course-${user.id}`,
        JSON.stringify(course)
      );
    } catch {
      alert("Le cours est affiché mais n'a pas pu être enregistré localement.");
    }
  };

  const handleClearCourse = () => {
    if (!user?.id) return;

    setSavedCourse(null);
    setCourseDraft({ ...EMPTY_COURSE });

    try {
      window.localStorage.removeItem(`ensa-next-course-${user.id}`);
    } catch {
      // Ignore storage errors
    }
  };

  const handleCopyPlaceLink = async () => {
    if (!selectedPlaceLink) return;

    try {
      await navigator.clipboard.writeText(selectedPlaceLink);
      setCopyMessage("Lien copié.");
    } catch {
      setCopyMessage(
        "Copie automatique indisponible. Copie le lien depuis la barre d'adresse."
      );
    }
  };

  if (!authReady || pageLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-600">
        Chargement de l&apos;espace campus...
      </div>
    );
  }

  if (!isVerifiedStudent(user)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-bold text-slate-900">
            Espace réservé aux étudiants
          </h1>
          <p className="mt-3 text-sm text-slate-600">
            Connecte-toi avec une adresse étudiante @etu.uae.ac.ma confirmée
            pour accéder à la vie de campus.
          </p>
          {pageError && (
            <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {pageError}
            </p>
          )}
          <Link
            href="/login"
            className="mt-6 inline-flex rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Aller à la connexion
          </Link>
        </div>
      </div>
    );
  }

  const verifiedUser: VerifiedStudentUser = user;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
            title="Retour à l'accueil"
          >
            <ArrowLeft className="h-5 w-5" />
            <img
              src="/logo-ensa-tanger.png"
              alt="Logo ENSA Tanger"
              className="h-9 w-auto shrink-0 object-contain"
            />
          </Link>

          <div>
            <h1 className="text-lg font-bold text-emerald-700">
              Vie de Campus &amp; Logistique
            </h1>
            <p className="text-xs text-slate-500">
              Carte, logements, salles et objets perdus/trouvés
            </p>
          </div>
        </div>

        <span className="hidden text-xs text-slate-500 sm:inline">
          Étudiant connecté : {verifiedUser.email}
        </span>
      </header>

      <main className="mx-auto max-w-7xl space-y-8 p-6">
        {pageError && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            Erreur de chargement des données : {pageError}
            <button
              type="button"
              onClick={() => void fetchCampusData()}
              className="ml-3 font-semibold underline"
            >
              Réessayer
            </button>
          </div>
        )}

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-bold text-slate-800">
              <MapPin className="h-5 w-5 text-emerald-600" />
              Carte interactive — ENSA Tanger &amp; alentours
            </h2>
            <span className="text-xs text-slate-500">
              Les logements géolocalisés apparaissent sur la carte
            </span>
          </div>

          <CampusMap
            housingListings={housingPins}
            selectedHousingId={selectedHousingId}
            onSelectHousing={setSelectedHousingId}
            draftCoords={hCoords}
            pickingHousingCoords={pickingHousingCoords}
            onPickHousingCoords={(coords) => {
              const validCoords = parseTangerCoords(coords);
              setPickingHousingCoords(false);

              if (!validCoords) {
                setCoordinateError(
                  "La position choisie est hors de la zone approximative de Tanger."
                );
                return;
              }

              setHousingCoordinates(validCoords);
            }}
          />
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5">
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-800">
              <Search className="h-5 w-5 text-emerald-600" />
              Smart Navigation — annuaire du campus
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Recherche par salle, bâtiment, étage ou service via{" "}
              <code>CAMPUS_PLACES</code>.
            </p>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <div>
              <label
                htmlFor="campus-place-search"
                className="mb-2 block text-sm font-medium text-slate-700"
              >
                Rechercher une salle ou un lieu
              </label>

              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="campus-place-search"
                  type="search"
                  value={placeSearch}
                  onChange={(event) => setPlaceSearch(event.target.value)}
                  placeholder="Ex. TP2, bâtiment, salle de travail..."
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
                />
              </div>

              {CAMPUS_PLACES.length === 0 ? (
                <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                  L&apos;annuaire des salles n&apos;est pas encore rempli.
                </p>
              ) : (
                <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">
                  {visiblePlaces.length === 0 ? (
                    <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-500">
                      Aucun résultat pour cette recherche.
                    </p>
                  ) : (
                    visiblePlaces.map((place) => (
                      <button
                        key={place.id}
                        type="button"
                        onClick={() => {
                          setSelectedPlaceId(place.id);
                          setShowQr(false);
                          setCopyMessage("");
                        }}
                        className={`w-full rounded-lg border p-3 text-left transition ${
                          selectedPlaceId === place.id
                            ? "border-emerald-500 bg-emerald-50"
                            : "border-slate-200 hover:border-emerald-300"
                        }`}
                      >
                        <span className="block font-semibold text-slate-800">
                          {place.name}
                        </span>
                        <span className="mt-1 block text-xs text-slate-500">
                          {PLACE_KIND_LABELS[place.kind]}
                          {place.building ? ` — ${place.building}` : ""}
                          {place.floor ? ` — étage ${place.floor}` : ""}
                          {place.room ? ` — salle ${place.room}` : ""}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}

              <div className="mt-5">
                <h3 className="mb-2 text-sm font-semibold text-slate-700">
                  Recherches externes
                </h3>
                <div className="flex flex-wrap gap-2">
                  {EXTERNAL_MAP_SEARCHES.map((search) => (
                    <a
                      key={search.label}
                      href={googleMapsSearchUrl(search.query)}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 hover:bg-slate-50"
                    >
                      {search.emoji} {search.label}
                    </a>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              {!selectedPlace ? (
                <div className="text-sm text-slate-600">
                  <p className="font-semibold text-slate-800">Détails du lieu</p>
                  <p className="mt-2">
                    Sélectionne un résultat pour voir son étage, son plan, ses
                    horaires et son lien de navigation.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                        {PLACE_KIND_LABELS[selectedPlace.kind]}
                      </p>
                      <h3 className="text-lg font-bold text-slate-900">
                        {selectedPlace.name}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPlaceId(null);
                        setShowQr(false);
                      }}
                      className="rounded-lg p-1 text-slate-500 hover:bg-white"
                      aria-label="Fermer les détails"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {selectedPlace.building && (
                    <p className="text-sm text-slate-700">
                      <strong>Bâtiment :</strong> {selectedPlace.building}
                    </p>
                  )}
                  {selectedPlace.floor && (
                    <p className="text-sm text-slate-700">
                      <strong>Étage :</strong> {selectedPlace.floor}
                    </p>
                  )}
                  {selectedPlace.room && (
                    <p className="text-sm text-slate-700">
                      <strong>Salle :</strong> {selectedPlace.room}
                    </p>
                  )}
                  {selectedPlace.description && (
                    <p className="text-sm text-slate-600">
                      {selectedPlace.description}
                    </p>
                  )}

                  <div className="rounded-lg bg-white p-3 text-sm">
                    <p>
                      <strong>Horaires :</strong>{" "}
                      {selectedPlace.openingHours || "non renseignés"}
                    </p>
                    {selectedPlace.openingHoursVerifiedAt && (
                      <p className="mt-1 text-xs text-slate-500">
                        Vérifiés le {formatDate(selectedPlace.openingHoursVerifiedAt)}.
                      </p>
                    )}
                  </div>

                  {selectedPlace.floorPlanUrl && (
                    <div className="rounded-lg bg-white p-3">
                      <img
                        src={selectedPlace.floorPlanUrl}
                        alt={`Plan de ${selectedPlace.name}`}
                        className="max-h-72 w-full rounded-lg border border-slate-200 object-contain"
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    {selectedPlaceCoords && (
                      <a
                        href={googleMapsDirectionsUrl(selectedPlaceCoords)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                      >
                        <Navigation className="h-4 w-4" />
                        Itinéraire piéton
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => setShowQr((previous) => !previous)}
                      disabled={!selectedPlaceLink}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      {showQr ? "Masquer le QR" : "Afficher le QR du lieu"}
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCopyPlaceLink()}
                      disabled={!selectedPlaceLink}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      Copier le lien
                    </button>
                  </div>

                  {copyMessage && (
                    <p className="text-xs text-emerald-700">{copyMessage}</p>
                  )}

                  {showQr && qrImageUrl && (
                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <img
                        src={qrImageUrl}
                        alt={`QR code vers ${selectedPlace.name}`}
                        className="h-44 w-44 rounded-lg"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-bold text-slate-800">
            Prochain cours — Smart Navigation
          </h2>

          <div className="grid gap-6 lg:grid-cols-2">
            <form onSubmit={handleSaveCourse} className="space-y-3">
              <input
                type="text"
                maxLength={100}
                required
                placeholder="Module (ex. Informatique)"
                value={courseDraft.module}
                onChange={(event) =>
                  setCourseDraft((previous) => ({
                    ...previous,
                    module: event.target.value,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />

              <input
                type="text"
                maxLength={80}
                required
                placeholder="Salle (ex. TP2)"
                value={courseDraft.room}
                onChange={(event) =>
                  setCourseDraft((previous) => ({
                    ...previous,
                    room: event.target.value,
                    placeId: "",
                  }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />

              <input
                type="datetime-local"
                required
                value={courseDraft.startsAt}
                onChange={(event) =>
                  setCourseDraft((previous) => ({
                    ...previous,
                    startsAt: event.target.value,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />

              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  Enregistrer le prochain cours
                </button>
                <button
                  type="button"
                  onClick={handleClearCourse}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Effacer
                </button>
              </div>
            </form>

            <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-5">
              {savedCourse ? (
                <>
                  <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                    Prochain cours enregistré
                  </p>
                  <h3 className="mt-1 text-lg font-bold text-slate-900">
                    {savedCourse.module}
                  </h3>
                  <p className="text-sm text-slate-700">
                    Salle : {savedCourse.room}
                  </p>

                  {minutesUntilCourse !== null && currentTime !== null && (
                    <p className="mt-3 text-sm font-semibold text-emerald-800">
                      {courseStartTimestamp < currentTime
                        ? "L'heure de début est passée."
                        : `Début dans ${minutesUntilCourse} min.`}
                    </p>
                  )}

                  {distanceToCourse !== null && (
                    <p className="mt-2 text-sm text-slate-700">
                      Distance estimée : {distanceToCourse} m
                      {estimatedWalkingMinutes !== null
                        ? ` — environ ${estimatedWalkingMinutes} min à pied`
                        : ""}
                      .
                    </p>
                  )}

                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleUseCurrentGpsForNavigation}
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Crosshair className="h-4 w-4" />
                      Ma position GPS
                    </button>

                    {courseCoords && (
                      <a
                        href={googleMapsDirectionsUrl(courseCoords)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                      >
                        <Navigation className="h-4 w-4" />
                        Démarrer la navigation
                      </a>
                    )}
                  </div>

                  {navigationLocationError && (
                    <p className="mt-2 text-xs text-red-700">
                      {navigationLocationError}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-sm text-slate-600">
                  Enregistre un cours pour afficher le compte à rebours.
                </p>
              )}
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <div className="space-y-6">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="mb-4 flex items-center gap-2 font-bold text-slate-800">
                <Home className="h-5 w-5 text-emerald-600" />
                Logements &amp; colocations ({housings.length})
              </h2>

              {housings.length === 0 ? (
                <p className="py-4 text-center text-sm text-slate-500">
                  Aucune annonce de logement pour le moment.
                </p>
              ) : (
                <div className="max-h-80 space-y-3 overflow-y-auto pr-1">
                  {housings.map((housing) => {
                    const id = String(housing.id);
                    const isSelected = selectedHousingId === id;
                    const isOwner = housing.author_id === verifiedUser.id;
                    const coords = parseTangerCoords(housing.coords);

                    return (
                      <div
                        key={id}
                        className={`rounded-xl border p-4 ${
                          isSelected
                            ? "border-emerald-500 bg-emerald-50/40"
                            : "border-slate-200"
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <h3 className="font-semibold text-slate-900">
                            {housing.title}
                          </h3>

                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
                              {housing.price_dh} DH / mois
                            </span>

                            <button
                              type="button"
                              onClick={() => setSelectedHousingId(id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50"
                            >
                              <Navigation className="h-3.5 w-3.5" />
                              Voir sur la carte
                            </button>

                            {isOwner && (
                              <button
                                type="button"
                                disabled={deletingHousingId === id}
                                onClick={() => void handleDeleteHousing(id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                {deletingHousingId === id
                                  ? "Suppression..."
                                  : "Supprimer"}
                              </button>
                            )}
                          </div>
                        </div>

                        <p className="mt-2 text-xs font-medium text-emerald-700">
                          📍 {housing.location}
                        </p>

                        {coords && (
                          <p className="mt-1 text-xs text-slate-500">
                            Position GPS disponible sur la carte.
                          </p>
                        )}

                        {housing.description && (
                          <p className="mt-2 text-sm text-slate-600">
                            {housing.description}
                          </p>
                        )}

                        <p className="mt-2 flex items-center gap-1 text-sm font-medium text-slate-800">
                          <Phone className="h-3.5 w-3.5 text-slate-500" />
                          Contact : {housing.contact_info}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-800">
                <PlusCircle className="h-4 w-4 text-emerald-600" />
                Publier une offre de logement
              </h3>

              <form onSubmit={handleAddHousing} className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input
                    type="text"
                    required
                    maxLength={100}
                    placeholder="Ex. Chambre en coloc"
                    value={hTitle}
                    onChange={(event) => setHTitle(event.target.value)}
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
                    onChange={(event) => setHPrice(event.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <input
                  type="text"
                  required
                  maxLength={120}
                  placeholder="Quartier / résidence"
                  value={hLocation}
                  onChange={(event) => setHLocation(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />

                <textarea
                  rows={2}
                  maxLength={1000}
                  placeholder="Détails du logement"
                  value={hDesc}
                  onChange={(event) => setHDesc(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />

                <input
                  type="text"
                  required
                  maxLength={120}
                  placeholder="Téléphone / WhatsApp / Email de contact"
                  value={hContact}
                  onChange={(event) => setHContact(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />

                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setPickingHousingCoords((previous) => !previous)
                      }
                      className={`rounded-lg border px-3 py-1.5 font-medium ${
                        pickingHousingCoords
                          ? "border-amber-400 bg-amber-50 text-amber-900"
                          : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <MapPin className="mr-1 inline h-3.5 w-3.5" />
                      {pickingHousingCoords
                        ? "Clique sur la carte"
                        : "Choisir sur la carte"}
                    </button>

                    <button
                      type="button"
                      disabled={locatingHousing}
                      onClick={handleUseCurrentGpsForHousing}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                    >
                      <Crosshair className="mr-1 inline h-3.5 w-3.5" />
                      {locatingHousing ? "GPS..." : "Ma position GPS"}
                    </button>

                    {hCoords && (
                      <button
                        type="button"
                        onClick={() => setHousingCoordinates(null)}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1.5 font-medium text-rose-700"
                      >
                        <X className="mr-1 inline h-3.5 w-3.5" />
                        Effacer GPS
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      step="any"
                      placeholder="Latitude"
                      value={hLatInput}
                      onChange={(event) =>
                        handleManualCoordinateChange("lat", event.target.value)
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />

                    <input
                      type="number"
                      step="any"
                      placeholder="Longitude"
                      value={hLonInput}
                      onChange={(event) =>
                        handleManualCoordinateChange("lon", event.target.value)
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>

                  {coordinateError && (
                    <p className="text-red-700">{coordinateError}</p>
                  )}

                  <p className="text-slate-600">
                    {hCoords
                      ? `Position sélectionnée : ${hCoords[0]}, ${hCoords[1]}`
                      : "Position facultative."}
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={postingHousing}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {postingHousing ? "Publication..." : "Publier le logement"}
                </button>
              </form>
            </section>
          </div>

          <div className="space-y-6">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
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
                    const id = String(item.id);
                    const isOwner = item.author_id === verifiedUser.id;
                    const isResolved = item.status === "resolved";

                    return (
                      <div
                        key={id}
                        className={`rounded-xl border p-4 ${
                          isResolved
                            ? "border-slate-200 bg-slate-50 opacity-75"
                            : "border-slate-200"
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <span
                              className={`mr-2 inline-block rounded px-2 py-0.5 text-xs font-semibold ${
                                item.type === "lost"
                                  ? "bg-red-100 text-red-700"
                                  : "bg-blue-100 text-blue-700"
                              }`}
                            >
                              {item.type === "lost" ? "PERDU" : "TROUVÉ"}
                            </span>
                            <span className="font-semibold text-slate-900">
                              {item.title}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {isResolved && (
                              <span className="flex items-center gap-1 text-xs font-semibold text-emerald-600">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Résolu
                              </span>
                            )}

                            {isOwner && item.status === "open" && (
                              <button
                                type="button"
                                disabled={resolvingId === id}
                                onClick={() => void handleResolveItem(id)}
                                className="text-xs text-slate-500 underline hover:text-emerald-700 disabled:opacity-50"
                              >
                                {resolvingId === id
                                  ? "Mise à jour..."
                                  : "Marquer résolu"}
                              </button>
                            )}

                            {isOwner && (
                              <button
                                type="button"
                                disabled={deletingLostId === id}
                                onClick={() => void handleDeleteLostItem(id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                {deletingLostId === id
                                  ? "Suppression..."
                                  : "Supprimer"}
                              </button>
                            )}
                          </div>
                        </div>

                        <p className="mt-2 text-sm text-slate-600">
                          Lieu : {item.location}
                          {item.description ? ` — ${item.description}` : ""}
                        </p>

                        <p className="mt-2 text-sm font-medium text-slate-800">
                          Contact : {item.contact_info}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-800">
                <PlusCircle className="h-4 w-4 text-amber-600" />
                Signaler un objet perdu ou trouvé
              </h3>

              <form onSubmit={handleAddLostItem} className="space-y-3">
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
                    placeholder="Objet"
                    value={lTitle}
                    onChange={(event) => setLTitle(event.target.value)}
                    className="col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <input
                  type="text"
                  required
                  maxLength={120}
                  placeholder="Lieu : amphi, salle, buvette..."
                  value={lLocation}
                  onChange={(event) => setLLocation(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />

                <input
                  type="text"
                  maxLength={500}
                  placeholder="Description de l'objet"
                  value={lDesc}
                  onChange={(event) => setLDesc(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />

                <input
                  type="text"
                  required
                  maxLength={120}
                  placeholder="Votre contact"
                  value={lContact}
                  onChange={(event) => setLContact(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />

                <button
                  type="submit"
                  disabled={postingLost}
                  className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                >
                  {postingLost ? "Envoi..." : "Publier le signalement"}
                </button>
              </form>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
