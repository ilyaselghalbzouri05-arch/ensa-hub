"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  Circle,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

type Category = "campus" | "logement" | "transport";

export type HousingListingPin = {
  id: string;
  title?: string;
  rent?: number | string;
  neighborhood?: string;
  address?: string;
  details?: string;
  contact?: string;
  coords?: [number, number] | null;
};

type CampusPoint = {
  id: string;
  name: string;
  category: Category;
  desc: string;
  coords: [number, number];
};

type OsmBusStop = {
  osm_id: string | number;
  name?: string;
  lat: number | string;
  lon: number | string;
  ref?: string;
};

type RouteStep = {
  instruction: string;
  distanceM: number;
};

type RouteInfo = {
  km: string;
  minutes: number | null;
  approximate: boolean;
};

type CampusMapProps = {
  housingListings?: HousingListingPin[];
  selectedHousingId?: string | null;
  onSelectHousing?: (id: string | null) => void;
  draftCoords?: [number, number] | null;
  pickingHousingCoords?: boolean;
  onPickHousingCoords?: (coords: [number, number]) => void;
};

/**
 * Zone volontairement large autour de Tanger.
 * À adapter si l’application doit afficher des logements hors de cette zone.
 */
const TANGER_BOUNDS = {
  minLat: 35.5,
  maxLat: 35.95,
  minLon: -6.15,
  maxLon: -5.55,
};

const BUS_LINES_BY_STOP: Record<string, string[]> = {
  "boukhalef cite universitaire": [
    "L1",
    "L1B",
    "L2",
    "L20",
    "L21",
    "L30",
    "LI19",
  ],
  boukhalef: ["L1", "L1B", "L2", "L20", "L21", "L30", "LI19"],
  "gare ferroviaire": ["AE", "L2", "L13", "L20B", "L30", "LI9", "LI18"],
  iberia: ["L2", "L3", "L4", "L5", "L6", "L7", "L12", "L18"],
  castilla: ["L2A", "L16", "L26"],
  dradeb: ["L9A", "L10", "L11", "L21"],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function safePlainText(value: unknown, maxLength = 120): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, maxLength);
}

/**
 * Accepte uniquement des coordonnées numériques situées dans la zone
 * approximative de Tanger.
 */
function parseTangerCoords(value: unknown): [number, number] | null {
  if (!Array.isArray(value) || value.length !== 2) return null;

  const rawLat = value[0];
  const rawLon = value[1];

  if (
    (typeof rawLat !== "number" && typeof rawLat !== "string") ||
    (typeof rawLon !== "number" && typeof rawLon !== "string")
  ) {
    return null;
  }

  if (
    (typeof rawLat === "string" && rawLat.trim() === "") ||
    (typeof rawLon === "string" && rawLon.trim() === "")
  ) {
    return null;
  }

  const lat = Number(rawLat);
  const lon = Number(rawLon);

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;

  if (
    lat < TANGER_BOUNDS.minLat ||
    lat > TANGER_BOUNDS.maxLat ||
    lon < TANGER_BOUNDS.minLon ||
    lon > TANGER_BOUNDS.maxLon
  ) {
    return null;
  }

  return [lat, lon];
}

function normalizeStopName(name?: string) {
  return (name || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function parseOsmStops(data: unknown): OsmBusStop[] {
  if (!Array.isArray(data)) return [];

  return data.flatMap((item): OsmBusStop[] => {
    if (!isRecord(item)) return [];

    const coords = parseTangerCoords([item.lat, item.lon]);
    const osmId = item.osm_id;

    const validId =
      (typeof osmId === "string" && osmId.trim().length > 0) ||
      (typeof osmId === "number" && Number.isFinite(osmId));

    if (!coords || !validId || String(osmId).length > 80) {
      return [];
    }

    const name = safePlainText(item.name, 100);
    const ref = safePlainText(item.ref, 100);

    return [
      {
        osm_id: osmId as string | number,
        name: name || undefined,
        lat: coords[0],
        lon: coords[1],
        ref: ref || undefined,
      },
    ];
  });
}

function getStopBuses(stop: OsmBusStop): string[] {
  if (stop.ref) {
    return Array.from(
      new Set(
        stop.ref
          .split(/[;,/|]+/)
          .map((line) => line.trim().slice(0, 16))
          .filter((line) => /^[A-Za-z0-9][A-Za-z0-9 -]{0,15}$/.test(line))
      )
    ).slice(0, 10);
  }

  const key = normalizeStopName(stop.name);

  for (const [stopName, lines] of Object.entries(BUS_LINES_BY_STOP)) {
    if (key.includes(stopName)) return lines;
  }

  return [];
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[character] || character;
  });
}

/**
 * Leaflet divIcon reçoit du HTML. On échappe donc les données externes
 * avant de les insérer dans son contenu.
 */
function createBusBadgeIcon(buses: string[]) {
  const shortBuses = buses.slice(0, 3).map((bus) => bus.slice(0, 12));
  const label = shortBuses.length > 0 ? shortBuses.join("·") : "BUS";
  const safeLabel = escapeHtml(label);
  const width = Math.min(120, Math.max(42, label.length * 6 + 24));

  return L.divIcon({
    className: "osm-bus-stop-marker",
    html: `<div style="display:inline-flex;align-items:center;gap:3px;padding:2px 6px;border-radius:6px;background:#0284c7;color:#ffffff;border:2px solid #ffffff;font-size:10px;font-weight:800;white-space:nowrap;box-shadow:0 2px 6px rgba(2,132,199,0.45);"><span>🚌</span><span>${safeLabel}</span></div>`,
    iconSize: [width, 24],
    iconAnchor: [width / 2, 12],
    popupAnchor: [0, -14],
  });
}

function parseOsrmGeometry(value: unknown): [number, number][] | null {
  if (!Array.isArray(value) || value.length < 2 || value.length > 10000) {
    return null;
  }

  const result: [number, number][] = [];

  for (const coordinate of value) {
    if (!Array.isArray(coordinate) || coordinate.length < 2) {
      return null;
    }

    // OSRM renvoie [longitude, latitude].
    const parsed = parseTangerCoords([coordinate[1], coordinate[0]]);

    if (!parsed) return null;
    result.push(parsed);
  }

  return result;
}

function formatRent(value?: number | string): string | null {
  if (value === undefined || value === null) return null;

  const normalized = String(value)
    .trim()
    .replace(/\s*(?:DH|MAD)$/i, "")
    .replace(/\s/g, "")
    .replace(",", ".");

  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;

  const amount = Number(normalized);

  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) {
    return null;
  }

  return `${new Intl.NumberFormat("fr-FR", {
    maximumFractionDigits: 2,
  }).format(amount)} DH`;
}

function listingLocationKey(listing: HousingListingPin) {
  const neighborhood = safePlainText(listing.neighborhood, 100);
  return `${listing.id}|${normalizeStopName(neighborhood)}`;
}

const defaultIcon = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

const housingIcon = L.divIcon({
  className: "housing-pin-marker",
  html: `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px;background:#059669;color:#ffffff;border:2px solid #ffffff;font-size:11px;font-weight:700;box-shadow:0 2px 6px rgba(0,0,0,0.28);">LOG</div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 14],
  popupAnchor: [0, -14],
});

const draftHousingIcon = L.divIcon({
  className: "draft-housing-marker",
  html: `<div style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9999px;background:#d97706;color:#ffffff;border:2.5px solid #ffffff;font-size:10px;font-weight:800;box-shadow:0 2px 8px rgba(0,0,0,0.35);">NEW</div>`,
  iconSize: [30, 30],
  iconAnchor: [15, 15],
  popupAnchor: [0, -15],
});

const userIcon = L.divIcon({
  className: "user-gps-marker",
  html: `<div style="width:16px;height:16px;border-radius:9999px;background:#2563eb;border:3px solid #ffffff;box-shadow:0 0 0 5px rgba(37,99,235,0.28);"></div>`,
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

const CAMPUS_POINTS: CampusPoint[] = [
  {
    id: "entree",
    name: "ENSA Tanger — Entrée Principale & Administration",
    category: "campus",
    desc: "Scolarité, direction, bureaux administratifs et amphithéâtres principaux.",
    coords: [35.7369, -5.8946],
  },
  {
    id: "blocs",
    name: "Blocs Pédagogiques & Laboratoires (A, B, C)",
    category: "campus",
    desc: "Salles de cours, TP Réseaux/Cybersécurité, Électronique et Informatique.",
    coords: [35.7372, -5.8942],
  },
  {
    id: "biblio",
    name: "Bibliothèque & Espace Révision",
    category: "campus",
    desc: "Ouvrages techniques, PFE et salles de travail calme.",
    coords: [35.7374, -5.8945],
  },
  {
    id: "buvette",
    name: "Buvette & Espace Étudiant",
    category: "campus",
    desc: "Restauration rapide, café et espace détente entre les séances.",
    coords: [35.7367, -5.8943],
  },
];

const NEIGHBORHOOD_FALLBACKS: Record<string, [number, number]> = {
  boukhalef: [35.73585, -5.89079],
  "al irfane": [35.7365, -5.8925],
  irfane: [35.7365, -5.8925],
  ensa: [35.7369, -5.8946],
};

function distanceMeters(a: [number, number], b: [number, number]) {
  const validA = parseTangerCoords(a);
  const validB = parseTangerCoords(b);

  if (!validA || !validB) return 0;

  const R = 6371000;
  const toRad = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRad(validB[0] - validA[0]);
  const dLon = toRad(validB[1] - validA[1]);
  const lat1 = toRad(validA[0]);
  const lat2 = toRad(validB[0]);

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) *
      Math.cos(lat2) *
      Math.sin(dLon / 2) ** 2;

  return 2 * R * Math.asin(Math.sqrt(h));
}

function MapController({
  focusTarget,
  boundsTarget,
}: {
  focusTarget: [number, number] | null;
  boundsTarget: [[number, number], [number, number]] | null;
}) {
  const map = useMap();

  useEffect(() => {
    if (boundsTarget) {
      map.fitBounds(boundsTarget, {
        padding: [45, 45],
        maxZoom: 17,
      });
    } else if (focusTarget) {
      map.flyTo(focusTarget, 16, { duration: 0.7 });
    }
  }, [focusTarget, boundsTarget, map]);

  return null;
}

function PickLocationHandler({
  enabled,
  onPick,
  onPickError,
}: {
  enabled: boolean;
  onPick?: (coords: [number, number]) => void;
  onPickError?: (message: string | null) => void;
}) {
  const map = useMapEvents({
    click(event) {
      if (!enabled || !onPick) return;

      const coords = parseTangerCoords([
        Number(event.latlng.lat.toFixed(6)),
        Number(event.latlng.lng.toFixed(6)),
      ]);

      if (!coords) {
        onPickError?.(
          "Choisis un emplacement dans la zone de Tanger affichée sur la carte."
        );
        return;
      }

      onPickError?.(null);
      onPick(coords);
    },
  });

  useEffect(() => {
    const container = map.getContainer();
    container.style.cursor = enabled ? "crosshair" : "";

    return () => {
      container.style.cursor = "";
    };
  }, [enabled, map]);

  return null;
}

export default function CampusMap({
  housingListings = [],
  selectedHousingId = null,
  onSelectHousing,
  draftCoords = null,
  pickingHousingCoords = false,
  onPickHousingCoords,
}: CampusMapProps) {
  const watchIdRef = useRef<number | null>(null);
  const geocodeCacheRef = useRef<Record<string, [number, number]>>({});
  const lastNominatimRequestRef = useRef(0);
  const followUserRef = useRef(true);

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"all" | Category>("all");
  const [mapLayer, setMapLayer] = useState<"osm" | "satellite">("osm");

  const [gpsActive, setGpsActive] = useState(false);
  const [followUser, setFollowUser] = useState(true);
  const [userPos, setUserPos] = useState<[number, number] | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [gpsStatus, setGpsStatus] = useState("GPS arrêté");

  const [selectedId, setSelectedId] = useState("entree");
  const [resolvedHousingCoords, setResolvedHousingCoords] = useState<
    Record<string, [number, number]>
  >({});
  const [osmStops, setOsmStops] = useState<OsmBusStop[]>([]);
  const [showOsmStops, setShowOsmStops] = useState(true);
  const [locationPickError, setLocationPickError] = useState("");

  const [profile, setProfile] = useState<"foot" | "driving">("foot");
  const [routeEnabled, setRouteEnabled] = useState(false);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeCoords, setRouteCoords] = useState<[number, number][]>([]);
  const [routeSteps, setRouteSteps] = useState<RouteStep[]>([]);
  const [routeInfo, setRouteInfo] = useState<RouteInfo | null>(null);
  const [showSteps, setShowSteps] = useState(false);

  const [focusTarget, setFocusTarget] = useState<[number, number] | null>(
    null
  );
  const [boundsTarget, setBoundsTarget] = useState<
    [[number, number], [number, number]] | null
  >(null);

  const validDraftCoords = useMemo(
    () => parseTangerCoords(draftCoords),
    [draftCoords]
  );

  useEffect(() => {
    followUserRef.current = followUser;
  }, [followUser]);

  useEffect(() => {
    let active = true;

    fetch("/arrets_ensa.json")
      .then((response) => (response.ok ? response.json() : []))
      .then((data: unknown) => {
        if (!active) return;
        setOsmStops(parseOsmStops(data));
      })
      .catch(() => {
        if (active) setOsmStops([]);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!validDraftCoords) return;

    setBoundsTarget(null);
    setFocusTarget(validDraftCoords);
  }, [validDraftCoords]);

  useEffect(() => {
    if (!pickingHousingCoords) {
      setLocationPickError("");
    }
  }, [pickingHousingCoords]);

  /**
   * Les coordonnées enregistrées sont prioritaires.
   * Si elles manquent, la recherche externe utilise seulement le quartier
   * (pas l'adresse précise) et est limitée à une requête par seconde.
   */
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const activeKeys = new Set(
      housingListings
        .filter(
          (listing) =>
            !parseTangerCoords(listing.coords) &&
            safePlainText(listing.neighborhood, 100)
        )
        .map(listingLocationKey)
    );

    setResolvedHousingCoords((previous) => {
      const next: Record<string, [number, number]> = {};

      for (const [key, coords] of Object.entries(previous)) {
        if (activeKeys.has(key)) next[key] = coords;
      }

      return next;
    });

    const resolveListings = async () => {
      for (const listing of housingListings) {
        if (controller.signal.aborted) return;

        // Ne remplace pas des coordonnées fournies et valides.
        if (parseTangerCoords(listing.coords)) continue;

        // On ne transmet pas une adresse précise au géocodeur public.
        const neighborhood = safePlainText(listing.neighborhood, 100);
        if (!neighborhood) continue;

        const listingKey = listingLocationKey(listing);
        const searchKey = normalizeStopName(neighborhood);

        const cached = geocodeCacheRef.current[searchKey];

        if (cached) {
          if (active) {
            setResolvedHousingCoords((previous) => ({
              ...previous,
              [listingKey]: cached,
            }));
          }
          continue;
        }

        const fallbackEntry = Object.entries(
          NEIGHBORHOOD_FALLBACKS
        ).find(([fallbackName]) => searchKey.includes(fallbackName));

        let resolvedCoords: [number, number] | null = null;

        try {
          // Respecte un intervalle minimal entre les requêtes Nominatim.
          const delay = Math.max(
            0,
            1100 - (Date.now() - lastNominatimRequestRef.current)
          );

          if (delay > 0) {
            await new Promise<void>((resolve) => {
              setTimeout(resolve, delay);
            });
          }

          if (controller.signal.aborted) return;

          lastNominatimRequestRef.current = Date.now();

          const params = new URLSearchParams({
            format: "jsonv2",
            limit: "1",
            countrycodes: "ma",
            bounded: "1",
            viewbox: `${TANGER_BOUNDS.minLon},${TANGER_BOUNDS.maxLat},${TANGER_BOUNDS.maxLon},${TANGER_BOUNDS.minLat}`,
            "accept-language": "fr",
            q: `${neighborhood}, Tanger, Maroc`,
          });

          const response = await fetch(
            `https://nominatim.openstreetmap.org/search?${params.toString()}`,
            {
              signal: controller.signal,
              headers: {
                Accept: "application/json",
                "Accept-Language": "fr",
              },
            }
          );

          if (response.ok) {
            const data: unknown = await response.json();

            if (Array.isArray(data) && isRecord(data[0])) {
              resolvedCoords = parseTangerCoords([
                data[0].lat,
                data[0].lon,
              ]);
            }
          }
        } catch {
          if (controller.signal.aborted) return;
          // Le repli de quartier ci-dessous reste disponible.
        }

        if (!resolvedCoords && fallbackEntry) {
          resolvedCoords = parseTangerCoords(fallbackEntry[1]);
        }

        if (!resolvedCoords) continue;

        geocodeCacheRef.current[searchKey] = resolvedCoords;

        if (active) {
          setResolvedHousingCoords((previous) => ({
            ...previous,
            [listingKey]: resolvedCoords!,
          }));
        }
      }
    };

    void resolveListings();

    return () => {
      active = false;
      controller.abort();
    };
  }, [housingListings]);

  useEffect(() => {
    if (!selectedHousingId) return;

    const housingPoint = housingListings.find(
      (listing) => listing.id === selectedHousingId
    );

    if (!housingPoint) return;

    const pointId = `housing:${selectedHousingId}`;
    setSelectedId(pointId);

    const pointCoords =
      parseTangerCoords(housingPoint.coords) ||
      parseTangerCoords(
        resolvedHousingCoords[listingLocationKey(housingPoint)]
      );

    if (pointCoords) {
      setBoundsTarget(null);
      setFocusTarget(pointCoords);
    }
  }, [selectedHousingId, housingListings, resolvedHousingCoords]);

  useEffect(() => {
    if (!selectedHousingId || housingListings.length === 0) return;

    const stillExists = housingListings.some(
      (listing) => listing.id === selectedHousingId
    );

    if (!stillExists) {
      onSelectHousing?.(null);

      if (selectedId === `housing:${selectedHousingId}`) {
        setSelectedId("entree");
        setRouteEnabled(false);
        setRouteCoords([]);
        setRouteSteps([]);
        setRouteInfo(null);
      }
    }
  }, [
    housingListings,
    selectedHousingId,
    selectedId,
    onSelectHousing,
  ]);

  const housingPoints: CampusPoint[] = useMemo(() => {
    return housingListings.flatMap((listing): CampusPoint[] => {
      const neighborhood = safePlainText(listing.neighborhood, 100);
      const locationKey = listingLocationKey(listing);

      const coords =
        parseTangerCoords(listing.coords) ||
        parseTangerCoords(resolvedHousingCoords[locationKey]);

      if (!coords) return [];

      const title = safePlainText(listing.title, 80);
      const address = safePlainText(listing.address, 120);
      const details = safePlainText(listing.details, 160);
      const contact = safePlainText(listing.contact, 80);
      const rent = formatRent(listing.rent);

      return [
        {
          id: `housing:${listing.id}`,
          name: title ? `Logement — ${title}` : "Offre de logement",
          category: "logement",
          desc: [
            neighborhood || address,
            rent,
            details,
            contact ? `Contact : ${contact}` : null,
          ]
            .filter(Boolean)
            .join(" • "),
          coords,
        },
      ];
    });
  }, [housingListings, resolvedHousingCoords]);

  const allPoints = useMemo(
    () => [...CAMPUS_POINTS, ...housingPoints],
    [housingPoints]
  );

  const filteredPoints = useMemo(() => {
    const normalizedQuery = normalizeStopName(query);

    return allPoints.filter((point) => {
      const matchesCategory =
        category === "all" || point.category === category;

      const matchesQuery =
        !normalizedQuery ||
        normalizeStopName(point.name).includes(normalizedQuery) ||
        normalizeStopName(point.desc).includes(normalizedQuery);

      return matchesCategory && matchesQuery;
    });
  }, [allPoints, query, category]);

  const filteredOsmStops = useMemo(() => {
    if (
      !showOsmStops ||
      category === "campus" ||
      category === "logement"
    ) {
      return [];
    }

    const normalizedQuery = normalizeStopName(query);

    return osmStops.filter((stop) => {
      const buses = getStopBuses(stop);

      if (!normalizedQuery) return true;

      return (
        normalizeStopName(stop.name).includes(normalizedQuery) ||
        buses.some((bus) =>
          normalizeStopName(bus).includes(normalizedQuery)
        ) ||
        String(stop.osm_id).includes(query.trim())
      );
    });
  }, [osmStops, query, showOsmStops, category]);

  const selectedPoint = useMemo(() => {
    if (selectedHousingId) {
      const housingPoint = housingPoints.find(
        (point) => point.id === `housing:${selectedHousingId}`
      );

      if (housingPoint) return housingPoint;
    }

    return (
      filteredPoints.find((point) => point.id === selectedId) ||
      allPoints.find((point) => point.id === selectedId) ||
      CAMPUS_POINTS[0]
    );
  }, [
    selectedHousingId,
    housingPoints,
    filteredPoints,
    allPoints,
    selectedId,
  ]);

  const selectablePoints = useMemo(() => {
    if (
      filteredPoints.some((point) => point.id === selectedPoint.id)
    ) {
      return filteredPoints;
    }

    return [selectedPoint, ...filteredPoints];
  }, [filteredPoints, selectedPoint]);

  const clearGPSWatch = () => {
    if (
      watchIdRef.current !== null &&
      typeof navigator !== "undefined" &&
      navigator.geolocation
    ) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }

    watchIdRef.current = null;
  };

  const stopGPS = () => {
    clearGPSWatch();
    setGpsActive(false);
    setUserPos(null);
    setAccuracy(null);
    setGpsStatus("GPS arrêté");
  };

  const toggleGPS = () => {
    if (gpsActive) {
      stopGPS();
      return;
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.geolocation
    ) {
      setGpsStatus("GPS non supporté par ce navigateur.");
      return;
    }

    setGpsActive(true);
    setGpsStatus("Recherche du signal GPS...");

    try {
      watchIdRef.current = navigator.geolocation.watchPosition(
        (position) => {
          const coords = parseTangerCoords([
            position.coords.latitude,
            position.coords.longitude,
          ]);

          if (!coords) {
            clearGPSWatch();
            setGpsActive(false);
            setUserPos(null);
            setAccuracy(null);
            setGpsStatus(
              "Position hors de la zone de Tanger : elle n'est pas affichée."
            );
            return;
          }

          const nextAccuracy = Number(position.coords.accuracy);

          setUserPos(coords);
          setAccuracy(
            Number.isFinite(nextAccuracy)
              ? Math.max(0, Math.round(nextAccuracy))
              : null
          );
          setGpsStatus(
            Number.isFinite(nextAccuracy)
              ? `GPS actif (±${Math.round(nextAccuracy)} m)`
              : "GPS actif"
          );

          if (followUserRef.current) {
            setBoundsTarget(null);
            setFocusTarget(coords);
          }
        },
        (error) => {
          clearGPSWatch();
          setGpsActive(false);
          setUserPos(null);
          setAccuracy(null);

          if (error.code === 1) {
            setGpsStatus("Autorisation GPS refusée.");
          } else if (error.code === 2) {
            setGpsStatus("Position GPS indisponible.");
          } else {
            setGpsStatus("Délai de recherche GPS dépassé.");
          }
        },
        {
          enableHighAccuracy: true,
          maximumAge: 3000,
          timeout: 12000,
        }
      );
    } catch {
      clearGPSWatch();
      setGpsActive(false);
      setGpsStatus("Impossible d'activer le GPS.");
    }
  };

  useEffect(() => {
    return () => {
      if (
        watchIdRef.current !== null &&
        typeof navigator !== "undefined" &&
        navigator.geolocation
      ) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const origin = useMemo(
    () => parseTangerCoords(userPos) || CAMPUS_POINTS[0].coords,
    [userPos]
  );

  const originLabel = userPos ? "Position GPS" : "Entrée de l'ENSA";

  const directDistanceM = useMemo(
    () => Math.round(distanceMeters(origin, selectedPoint.coords)),
    [origin, selectedPoint.coords]
  );

  useEffect(() => {
    if (!routeEnabled) {
      setRouteCoords([]);
      setRouteSteps([]);
      setRouteInfo(null);
      setShowSteps(false);
      setRouteLoading(false);
      return;
    }

    const controller = new AbortController();
    let active = true;

    const directDistance = distanceMeters(origin, selectedPoint.coords);
    const fallbackCoords: [number, number][] = [
      origin,
      selectedPoint.coords,
    ];
    const fallbackInfo: RouteInfo = {
      km: (directDistance / 1000).toFixed(2),
      minutes: null,
      approximate: true,
    };

    setRouteCoords(fallbackCoords);
    setRouteSteps([]);
    setRouteInfo(fallbackInfo);
    setRouteLoading(true);
    setShowSteps(false);

    const fetchRoute = async () => {
      let nextCoords = fallbackCoords;
      let nextSteps: RouteStep[] = [];
      let nextInfo = fallbackInfo;

      // Le serveur public OSRM est utilisé ici pour la voiture.
      // Pour la marche, Google Maps est proposé comme itinéraire externe.
      if (profile === "driving") {
        try {
          const url =
            `https://router.project-osrm.org/route/v1/driving/` +
            `${origin[1]},${origin[0]};${selectedPoint.coords[1]},${selectedPoint.coords[0]}` +
            "?overview=full&geometries=geojson&steps=true";

          const response = await fetch(url, {
            signal: controller.signal,
          });

          if (!response.ok) {
            throw new Error("Service d'itinéraire indisponible.");
          }

          const data: unknown = await response.json();

          if (
            !isRecord(data) ||
            data.code !== "Ok" ||
            !Array.isArray(data.routes) ||
            !isRecord(data.routes[0])
          ) {
            throw new Error("Réponse d'itinéraire invalide.");
          }

          const route = data.routes[0];
          const geometry = isRecord(route.geometry)
            ? route.geometry.coordinates
            : null;

          const validatedCoords = parseOsrmGeometry(geometry);
          const distance = Number(route.distance);
          const duration = Number(route.duration);

          if (
            !validatedCoords ||
            !Number.isFinite(distance) ||
            distance < 0 ||
            !Number.isFinite(duration) ||
            duration < 0
          ) {
            throw new Error("Données d'itinéraire invalides.");
          }

          // Vérifie que la route reçue correspond bien à la zone demandée.
          const firstPoint = validatedCoords[0];
          const lastPoint = validatedCoords[validatedCoords.length - 1];

          if (
            distanceMeters(firstPoint, origin) > 5000 ||
            distanceMeters(lastPoint, selectedPoint.coords) > 5000
          ) {
            throw new Error("L'itinéraire reçu ne correspond pas à la destination.");
          }

          const legs = Array.isArray(route.legs) ? route.legs : [];
          const firstLeg = legs[0];
          const rawSteps =
            isRecord(firstLeg) && Array.isArray(firstLeg.steps)
              ? firstLeg.steps
              : [];

          nextSteps = rawSteps
            .slice(0, 8)
            .flatMap((rawStep): RouteStep[] => {
              if (!isRecord(rawStep)) return [];

              const maneuver = isRecord(rawStep.maneuver)
                ? rawStep.maneuver
                : {};
              const type = safePlainText(maneuver.type, 40);
              const roadName = safePlainText(rawStep.name, 80);
              const stepDistance = Number(rawStep.distance);

              if (
                !Number.isFinite(stepDistance) ||
                stepDistance < 0
              ) {
                return [];
              }

              const instruction =
                type === "arrive"
                  ? "Arrivée à destination"
                  : `${type || "Continuer"}${
                      roadName ? ` sur ${roadName}` : ""
                    }`;

              return [
                {
                  instruction,
                  distanceM: Math.round(stepDistance),
                },
              ];
            });

          nextCoords = validatedCoords;
          nextInfo = {
            km: (distance / 1000).toFixed(2),
            minutes: Math.max(1, Math.round(duration / 60)),
            approximate: false,
          };
        } catch {
          // En cas d'erreur, on conserve la ligne directe pointillée.
        }
      }

      if (!active || controller.signal.aborted) return;

      setRouteCoords(nextCoords);
      setRouteSteps(nextSteps);
      setRouteInfo(nextInfo);
      setRouteLoading(false);
    };

    void fetchRoute();

    return () => {
      active = false;
      controller.abort();
    };
  }, [routeEnabled, origin, selectedPoint, profile]);

  const showRoute = () => {
    setRouteEnabled(true);
    setFocusTarget(null);
    setBoundsTarget([origin, selectedPoint.coords]);
  };

  const clearRoute = () => {
    setRouteEnabled(false);
    setBoundsTarget(null);
    setRouteCoords([]);
    setRouteSteps([]);
    setRouteInfo(null);
    setShowSteps(false);
  };

  const googleMapsUrl =
    `https://www.google.com/maps/dir/?api=1` +
    `&origin=${origin[0]},${origin[1]}` +
    `&destination=${selectedPoint.coords[0]},${selectedPoint.coords[1]}` +
    `&travelmode=${profile === "foot" ? "walking" : "driving"}`;

  return (
    <div className="space-y-3">
      {pickingHousingCoords && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
          Clique sur la carte pour placer le logement dans la zone de
          Tanger.
        </div>
      )}

      {locationPickError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
        >
          {locationPickError}
        </div>
      )}

      {draftCoords !== null && !validDraftCoords && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
        >
          Les coordonnées provisoires sont invalides ou hors de la zone
          de Tanger.
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
        <input
          type="text"
          maxLength={100}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Rechercher un lieu, un logement ou une ligne de bus..."
          className="min-w-[200px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-slate-800"
        />

        <div className="inline-flex overflow-hidden rounded-lg border border-slate-300 bg-white">
          {(
            [
              ["all", "Tous"],
              ["campus", "Campus"],
              ["logement", "Logement"],
              ["transport", "Transport"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={category === value}
              onClick={() => setCategory(value)}
              className={`px-2.5 py-1.5 ${
                category === value
                  ? "bg-blue-600 text-white"
                  : "text-slate-700"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          aria-pressed={showOsmStops}
          onClick={() => setShowOsmStops((current) => !current)}
          className={`rounded-lg border px-2.5 py-1.5 font-medium ${
            showOsmStops
              ? "border-sky-300 bg-sky-50 text-sky-800"
              : "border-slate-300 bg-white text-slate-700"
          }`}
        >
          Bus : {showOsmStops ? "ON" : "OFF"}
        </button>

        <button
          type="button"
          onClick={() =>
            setMapLayer((layer) =>
              layer === "osm" ? "satellite" : "osm"
            )
          }
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-medium text-slate-800 hover:bg-slate-100"
        >
          {mapLayer === "osm" ? "Vue Satellite" : "Vue Plan"}
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleGPS}
            className={`rounded-lg px-3 py-1.5 font-semibold text-white ${
              gpsActive
                ? "bg-rose-600 hover:bg-rose-700"
                : "bg-blue-600 hover:bg-blue-700"
            }`}
          >
            {gpsActive ? "Arrêter le GPS" : "Activer mon GPS"}
          </button>

          <button
            type="button"
            aria-pressed={followUser}
            onClick={() => setFollowUser((current) => !current)}
            className={`rounded-lg border px-2.5 py-1.5 ${
              followUser
                ? "border-blue-300 bg-blue-50 font-medium text-blue-700"
                : "border-slate-300 bg-white text-slate-700"
            }`}
          >
            Suivi auto : {followUser ? "ON" : "OFF"}
          </button>

          <select
            value={selectedPoint.id}
            onChange={(event) => {
              const pointId = event.target.value;
              const point = allPoints.find(
                (item) => item.id === pointId
              );

              if (!point) return;

              setSelectedId(pointId);

              if (pointId.startsWith("housing:")) {
                onSelectHousing?.(pointId.replace("housing:", ""));
              } else {
                onSelectHousing?.(null);
              }

              if (routeEnabled) {
                setFocusTarget(null);
                setBoundsTarget([origin, point.coords]);
              } else {
                setBoundsTarget(null);
                setFocusTarget(point.coords);
              }
            }}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-800"
          >
            {selectablePoints.map((point) => (
              <option key={point.id} value={point.id}>
                {point.name}
              </option>
            ))}
          </select>

          <div className="inline-flex overflow-hidden rounded-lg border border-slate-300 bg-white">
            <button
              type="button"
              aria-pressed={profile === "foot"}
              onClick={() => setProfile("foot")}
              className={`px-2.5 py-1.5 ${
                profile === "foot"
                  ? "bg-slate-900 text-white"
                  : "text-slate-700"
              }`}
            >
              À pied
            </button>

            <button
              type="button"
              aria-pressed={profile === "driving"}
              onClick={() => setProfile("driving")}
              className={`px-2.5 py-1.5 ${
                profile === "driving"
                  ? "bg-slate-900 text-white"
                  : "text-slate-700"
              }`}
            >
              Voiture
            </button>
          </div>

          <button
            type="button"
            onClick={showRoute}
            disabled={routeLoading}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-800 hover:bg-slate-100 disabled:cursor-wait disabled:opacity-50"
          >
            {routeLoading ? "Calcul..." : "Voir trajet"}
          </button>

          {routeEnabled && (
            <button
              type="button"
              onClick={clearRoute}
              className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 font-medium text-rose-700 hover:bg-rose-100"
            >
              Effacer trajet
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-slate-600">
          <span>{gpsStatus}</span>
          <span>Départ : {originLabel}</span>
          <span>Vol d&apos;oiseau : {directDistanceM} m</span>

          {routeEnabled && routeInfo && (
            <span className="font-semibold text-blue-700">
              {routeInfo.approximate
                ? `Distance directe approximative : ${routeInfo.km} km`
                : `${routeInfo.km} km • ~${routeInfo.minutes ?? 1} min`}
            </span>
          )}

          {routeEnabled && routeSteps.length > 0 && (
            <button
              type="button"
              onClick={() => setShowSteps((current) => !current)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-800 hover:bg-slate-100"
            >
              {showSteps ? "Masquer étapes" : "Étapes"}
            </button>
          )}

          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-medium text-slate-800 hover:bg-slate-100"
          >
            Google Maps
          </a>
        </div>
      </div>

      {routeEnabled && routeInfo?.approximate && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
          Le tracé pointillé est une ligne directe, pas un itinéraire réel.
          Pour un trajet à pied ou si le calcul routier échoue, vérifie le
          trajet dans Google Maps.
        </p>
      )}

      <div className="relative z-0 h-[420px] w-full overflow-hidden rounded-xl border border-slate-200">
        <MapContainer
          center={CAMPUS_POINTS[0].coords}
          zoom={16}
          scrollWheelZoom
          className="h-full w-full"
        >
          {mapLayer === "osm" ? (
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
          ) : (
            <TileLayer
              attribution="Tiles &copy; Esri — Sources: Esri, Maxar, Earthstar Geographics, and the GIS User Community"
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
            />
          )}

          <MapController
            focusTarget={focusTarget}
            boundsTarget={boundsTarget}
          />

          <PickLocationHandler
            enabled={pickingHousingCoords}
            onPick={onPickHousingCoords}
            onPickError={(message) =>
              setLocationPickError(message || "")
            }
          />

          {routeEnabled && routeCoords.length > 1 && (
            <Polyline
              positions={routeCoords}
              pathOptions={{
                color: routeInfo?.approximate ? "#d97706" : "#2563eb",
                weight: 4.5,
                opacity: 0.9,
                dashArray: routeInfo?.approximate ? "8 8" : undefined,
              }}
            />
          )}

          {userPos && (
            <>
              <Marker position={userPos} icon={userIcon}>
                <Popup>Votre position GPS actuelle</Popup>
              </Marker>

              {accuracy !== null && (
                <Circle
                  center={userPos}
                  radius={Math.max(accuracy, 1)}
                  pathOptions={{
                    color: "#2563eb",
                    fillOpacity: 0.12,
                    weight: 1,
                  }}
                />
              )}
            </>
          )}

          {validDraftCoords && (
            <Marker position={validDraftCoords} icon={draftHousingIcon}>
              <Popup>
                <div className="text-xs">
                  <p className="font-bold text-amber-800">
                    Localisation du logement
                  </p>
                  <p className="mt-0.5 text-slate-600">
                    {validDraftCoords[0]}, {validDraftCoords[1]}
                  </p>
                </div>
              </Popup>
            </Marker>
          )}

          {filteredOsmStops.map((stop) => {
            const buses = getStopBuses(stop);

            return (
              <Marker
                key={`osm-${stop.osm_id}`}
                position={[Number(stop.lat), Number(stop.lon)]}
                icon={createBusBadgeIcon(buses)}
              >
                <Popup>
                  <div className="text-xs">
                    <p className="font-bold text-slate-900">
                      {stop.name || `Arrêt #${stop.osm_id}`}
                    </p>
                    <p className="mt-1 font-semibold text-sky-700">
                      {buses.length > 0
                        ? `Bus : ${buses.join(", ")}`
                        : "Ligne non renseignée dans les données disponibles"}
                    </p>
                  </div>
                </Popup>
              </Marker>
            );
          })}

          {filteredPoints.map((point) => {
            const isHousing = point.id.startsWith("housing:");

            return (
              <Marker
                key={point.id}
                position={point.coords}
                icon={isHousing ? housingIcon : defaultIcon}
                eventHandlers={{
                  click: () => {
                    setSelectedId(point.id);

                    if (isHousing) {
                      onSelectHousing?.(
                        point.id.replace("housing:", "")
                      );
                    } else {
                      onSelectHousing?.(null);
                    }

                    if (routeEnabled) {
                      setFocusTarget(null);
                      setBoundsTarget([origin, point.coords]);
                    } else {
                      setBoundsTarget(null);
                      setFocusTarget(point.coords);
                    }
                  },
                }}
              >
                <Popup>
                  <div className="text-xs">
                    <p className="font-bold text-slate-900">
                      {point.name}
                    </p>
                    <p className="mt-1 text-slate-600">{point.desc}</p>
                  </div>
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>
      </div>

      {routeEnabled && showSteps && routeSteps.length > 0 && (
        <div className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-3 text-xs">
          <p className="font-semibold text-slate-800">
            Aperçu de l&apos;itinéraire vers {selectedPoint.name}
          </p>

          <ol className="list-decimal space-y-1 pl-5 text-slate-600">
            {routeSteps.map((step, index) => (
              <li key={`${index}-${step.instruction}`}>
                {step.instruction}{" "}
                <span className="text-slate-400">
                  ({step.distanceM} m)
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
