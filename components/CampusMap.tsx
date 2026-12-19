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
  buses?: string[];
  busesIndicative?: boolean;
};

type RouteStep = {
  instruction: string;
  distanceM: number;
};

type CampusMapProps = {
  housingListings?: HousingListingPin[];
  selectedHousingId?: string | null;
  onSelectHousing?: (id: string | null) => void;
};

const defaultIcon = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

const busIcon = L.divIcon({
  className: "bus-stop-marker",
  html: `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px;background:#0f172a;color:#fbbf24;border:2px solid #f59e0b;font-size:10px;font-weight:700;box-shadow:0 2px 6px rgba(0,0,0,0.25);">BUS</div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 14],
  popupAnchor: [0, -14],
});

const housingIcon = L.divIcon({
  className: "housing-pin-marker",
  html: `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px;background:#059669;color:#ffffff;border:2px solid #ffffff;font-size:11px;font-weight:700;box-shadow:0 2px 6px rgba(0,0,0,0.28);">LOG</div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 14],
  popupAnchor: [0, -14],
});

const userIcon = L.divIcon({
  className: "user-gps-marker",
  html: `<div style="width:16px;height:16px;border-radius:9999px;background:#2563eb;border:3px solid #ffffff;box-shadow:0 0 0 5px rgba(37,99,235,0.28);"></div>`,
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

// Repères recalibrés autour de la zone ENSA Tanger (P4M4+RM3) / Boukhalef / Route de Rabat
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
  {
    id: "boukhalef",
    name: "Zone Résidences Étudiantes Boukhalef",
    category: "logement",
    desc: "Secteur résidentiel proche du campus (repère de zone à affiner selon l'immeuble).",
    coords: [35.73585, -5.89079],
    buses: ["L21"],
    busesIndicative: true,
  },
  {
    id: "transport",
    name: "Arrêt Bus / Grands Taxis (Route de Rabat)",
    category: "transport",
    desc: "Liaisons indicatives vers Boukhalef, centre-ville et gare (à vérifier sur place).",
    coords: [35.7357, -5.8959],
    buses: ["L2", "L20", "L30"],
    busesIndicative: true,
  },
];

const NEIGHBORHOOD_FALLBACKS: Record<string, [number, number]> = {
  boukhalef: [35.73585, -5.89079],
  "al irfane": [35.7365, -5.8925],
  irfane: [35.7365, -5.8925],
  "route de rabat": [35.7357, -5.8959],
  ensa: [35.7369, -5.8946],
};

function distanceMeters(a: [number, number], b: [number, number]) {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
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
      map.fitBounds(boundsTarget, { padding: [45, 45], maxZoom: 17 });
    } else if (focusTarget) {
      map.flyTo(focusTarget, 16, { duration: 0.7 });
    }
  }, [focusTarget, boundsTarget, map]);

  return null;
}

export default function CampusMap({
  housingListings = [],
  selectedHousingId = null,
  onSelectHousing,
}: CampusMapProps) {
  const watchIdRef = useRef<number | null>(null);
  const geocodeCacheRef = useRef<Record<string, [number, number]>>({});

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"all" | Category>("all");
  const [mapLayer, setMapLayer] = useState<"osm" | "satellite">("osm");

  const [gpsActive, setGpsActive] = useState(false);
  const [followUser, setFollowUser] = useState(true);
  const [userPos, setUserPos] = useState<[number, number] | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [gpsStatus, setGpsStatus] = useState("GPS arrêté");

  const [selectedId, setSelectedId] = useState<string>("entree");
  const [resolvedHousingCoords, setResolvedHousingCoords] = useState<
    Record<string, [number, number]>
  >({});

  const [profile, setProfile] = useState<"foot" | "driving">("foot");
  const [routeEnabled, setRouteEnabled] = useState(false);
  const [routeCoords, setRouteCoords] = useState<[number, number][]>([]);
  const [routeSteps, setRouteSteps] = useState<RouteStep[]>([]);
  const [routeInfo, setRouteInfo] = useState<{ km: string; min: number } | null>(null);
  const [showSteps, setShowSteps] = useState(false);

  const [focusTarget, setFocusTarget] = useState<[number, number] | null>(null);
  const [boundsTarget, setBoundsTarget] = useState<
    [[number, number], [number, number]] | null
  >(null);

  // Géocodage des offres de logement publiées + purge automatique quand une offre est supprimée
  useEffect(() => {
    let active = true;
    const activeIds = new Set(housingListings.map((h) => h.id));

    setResolvedHousingCoords((prev) => {
      const next: Record<string, [number, number]> = {};
      for (const [id, c] of Object.entries(prev)) {
        if (activeIds.has(id)) next[id] = c;
      }
      return next;
    });

    const resolveListings = async () => {
      for (const listing of housingListings) {
        if (listing.coords && listing.coords.length === 2) {
          if (active) {
            setResolvedHousingCoords((prev) => ({
              ...prev,
              [listing.id]: listing.coords as [number, number],
            }));
          }
          continue;
        }

        const label = (listing.address || listing.neighborhood || "").trim();
        if (!label) continue;

        const key = label.toLowerCase();
        if (geocodeCacheRef.current[key]) {
          if (active) {
            setResolvedHousingCoords((prev) => ({
              ...prev,
              [listing.id]: geocodeCacheRef.current[key],
            }));
          }
          continue;
        }

        const fallbackEntry = Object.entries(NEIGHBORHOOD_FALLBACKS).find(([k]) =>
          key.includes(k)
        );

        try {
          const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
            `${label}, Tanger, Maroc`
          )}`;
          const res = await fetch(url, { headers: { Accept: "application/json" } });
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data) && data[0]?.lat && data[0]?.lon) {
              const coords: [number, number] = [
                parseFloat(data[0].lat),
                parseFloat(data[0].lon),
              ];
              geocodeCacheRef.current[key] = coords;
              if (active) {
                setResolvedHousingCoords((prev) => ({ ...prev, [listing.id]: coords }));
              }
              continue;
            }
          }
        } catch {
          // Utilise le fallback local si le géocodage échoue
        }

        if (fallbackEntry && active) {
          geocodeCacheRef.current[key] = fallbackEntry[1];
          setResolvedHousingCoords((prev) => ({
            ...prev,
            [listing.id]: fallbackEntry[1],
          }));
        }
      }
    };

    resolveListings();
    return () => {
      active = false;
    };
  }, [housingListings]);

  // Si l'offre sélectionnée est supprimée, revenir au campus et effacer un trajet éventuel
  useEffect(() => {
    if (!selectedHousingId) return;
    const stillExists = housingListings.some((h) => h.id === selectedHousingId);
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
  }, [housingListings, selectedHousingId, selectedId, onSelectHousing]);

  const housingPoints: CampusPoint[] = useMemo(() => {
    return housingListings
      .map((h) => {
        const coords = h.coords || resolvedHousingCoords[h.id];
        if (!coords) return null;
        return {
          id: `housing:${h.id}`,
          name: h.title ? `Logement — ${h.title}` : "Offre de logement",
          category: "logement" as Category,
          desc: [
            h.neighborhood || h.address,
            h.rent ? `${h.rent} DH` : null,
            h.contact ? `Contact : ${h.contact}` : null,
          ]
            .filter(Boolean)
            .join(" • "),
          coords,
        };
      })
      .filter(Boolean) as CampusPoint[];
  }, [housingListings, resolvedHousingCoords]);

  const allPoints = useMemo(
    () => [...CAMPUS_POINTS, ...housingPoints],
    [housingPoints]
  );

  const filteredPoints = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allPoints.filter((p) => {
      const okCat = category === "all" || p.category === category;
      const busMatch = (p.buses || []).some((b) => b.toLowerCase().includes(q));
      const okQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.desc.toLowerCase().includes(q) ||
        busMatch;
      return okCat && okQuery;
    });
  }, [allPoints, query, category]);

  const selectedPoint = useMemo(() => {
    if (selectedHousingId) {
      const hp = housingPoints.find((p) => p.id === `housing:${selectedHousingId}`);
      if (hp) return hp;
    }
    return (
      filteredPoints.find((p) => p.id === selectedId) ||
      allPoints.find((p) => p.id === selectedId) ||
      CAMPUS_POINTS[0]
    );
  }, [selectedHousingId, housingPoints, filteredPoints, allPoints, selectedId]);

  useEffect(() => {
    if (selectedHousingId) {
      const hp = housingPoints.find((p) => p.id === `housing:${selectedHousingId}`);
      if (hp) {
        setSelectedId(hp.id);
        setBoundsTarget(null);
        setFocusTarget(hp.coords);
      }
    }
  }, [selectedHousingId, housingPoints]);

  const busStops = useMemo(
    () => CAMPUS_POINTS.filter((p) => p.buses && p.buses.length > 0),
    []
  );

  const stopGPS = () => {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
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
    if (!navigator.geolocation) {
      setGpsStatus("GPS non supporté par ce navigateur.");
      return;
    }
    setGpsActive(true);
    setGpsStatus("Recherche du signal GPS...");

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const coords: [number, number] = [pos.coords.latitude, pos.coords.longitude];
        setUserPos(coords);
        setAccuracy(Math.round(pos.coords.accuracy));
        setGpsStatus(`GPS actif (±${Math.round(pos.coords.accuracy)} m)`);
        if (followUser) {
          setBoundsTarget(null);
          setFocusTarget(coords);
        }
      },
      (err) => {
        setGpsActive(false);
        setGpsStatus(`GPS indisponible (${err.message})`);
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 12000 }
    );
  };

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const origin = userPos || CAMPUS_POINTS[0].coords;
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
      return;
    }

    const dest = selectedPoint.coords;
    const controller = new AbortController();

    const fetchRoute = async () => {
      try {
        const url = `https://router.project-osrm.org/route/v1/${profile}/${origin[1]},${origin[0]};${dest[1]},${dest[0]}?overview=full&geometries=geojson&steps=true`;
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) throw new Error("OSRM");
        const data = await res.json();
        const route = data?.routes?.[0];
        if (route?.geometry?.coordinates?.length) {
          const latLngs: [number, number][] = route.geometry.coordinates.map(
            (c: [number, number]) => [c[1], c[0]]
          );
          setRouteCoords(latLngs);
          setRouteInfo({
            km: (route.distance / 1000).toFixed(2),
            min: Math.max(1, Math.round(route.duration / 60)),
          });
          const rawSteps = route?.legs?.[0]?.steps || [];
          setRouteSteps(
            rawSteps.slice(0, 8).map((s: any) => ({
              instruction:
                s?.maneuver?.type === "arrive"
                  ? "Arrivée à destination"
                  : `${s?.maneuver?.type || "Continuer"} ${s?.name ? `sur ${s.name}` : ""}`.trim(),
              distanceM: Math.round(s?.distance || 0),
            }))
          );
          return;
        }
      } catch {
        // Fallback ligne droite
      }
      const dist = distanceMeters(origin, dest);
      setRouteCoords([origin, dest]);
      setRouteSteps([]);
      setRouteInfo({
        km: (dist / 1000).toFixed(2),
        min: Math.max(1, Math.round(dist / (profile === "foot" ? 80 : 500))),
      });
    };

    fetchRoute();
    return () => controller.abort();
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

  const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${origin[0]},${origin[1]}&destination=${selectedPoint.coords[0]},${selectedPoint.coords[1]}&travelmode=${profile === "foot" ? "walking" : "driving"}`;

  return (
    <div className="space-y-3">
      {/* Recherche, catégories & couche */}
      <div className="flex flex-wrap items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher un lieu, logement, bus (ex: L21)..."
          className="flex-1 min-w-[200px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-slate-800"
        />
        <div className="inline-flex rounded-lg border border-slate-300 bg-white overflow-hidden">
          {(
            [
              ["all", "Tous"],
              ["campus", "Campus"],
              ["logement", "Logement"],
              ["transport", "Transport"],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setCategory(val)}
              className={`px-2.5 py-1.5 ${
                category === val ? "bg-blue-600 text-white" : "text-slate-700"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setMapLayer((l) => (l === "osm" ? "satellite" : "osm"))}
          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 font-medium"
        >
          {mapLayer === "osm" ? "Vue Satellite" : "Vue Plan"}
        </button>
      </div>

      {/* Contrôles GPS & trajet */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleGPS}
            className={`px-3 py-1.5 rounded-lg text-white font-semibold ${
              gpsActive
                ? "bg-rose-600 hover:bg-rose-700"
                : "bg-blue-600 hover:bg-blue-700"
            }`}
          >
            {gpsActive ? "Arrêter le GPS" : "Activer mon GPS"}
          </button>

          <button
            type="button"
            onClick={() => setFollowUser((f) => !f)}
            className={`px-2.5 py-1.5 rounded-lg border ${
              followUser
                ? "border-blue-300 bg-blue-50 text-blue-700 font-medium"
                : "border-slate-300 bg-white text-slate-700"
            }`}
          >
            Suivi auto : {followUser ? "ON" : "OFF"}
          </button>

          <select
            value={selectedPoint.id}
            onChange={(e) => {
              const val = e.target.value;
              setSelectedId(val);
              if (val.startsWith("housing:")) {
                onSelectHousing?.(val.replace("housing:", ""));
              } else {
                onSelectHousing?.(null);
              }
              const pt = allPoints.find((p) => p.id === val);
              if (pt) {
                setBoundsTarget(null);
                setFocusTarget(pt.coords);
              }
            }}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-800"
          >
            {filteredPoints.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-lg border border-slate-300 bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setProfile("foot")}
              className={`px-2.5 py-1.5 ${
                profile === "foot" ? "bg-slate-900 text-white" : "text-slate-700"
              }`}
            >
              À pied
            </button>
            <button
              type="button"
              onClick={() => setProfile("driving")}
              className={`px-2.5 py-1.5 ${
                profile === "driving" ? "bg-slate-900 text-white" : "text-slate-700"
              }`}
            >
              Voiture
            </button>
          </div>

          <button
            type="button"
            onClick={showRoute}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
          >
            Voir trajet
          </button>

          {routeEnabled && (
            <button
              type="button"
              onClick={clearRoute}
              className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 font-medium"
            >
              Effacer trajet
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-slate-600">
          <span>{gpsStatus}</span>
          <span>Vol d&apos;oiseau : {directDistanceM} m</span>
          {routeEnabled && routeInfo && (
            <span className="font-semibold text-blue-700">
              {routeInfo.km} km • ~{routeInfo.min} min
            </span>
          )}
          {routeEnabled && routeSteps.length > 0 && (
            <button
              type="button"
              onClick={() => setShowSteps((s) => !s)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
            >
              {showSteps ? "Masquer étapes" : "Étapes"}
            </button>
          )}
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noreferrer"
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 font-medium"
          >
            Google Maps
          </a>
        </div>
      </div>

      {/* Carte */}
      <div className="h-[420px] w-full rounded-xl overflow-hidden border border-slate-200 z-0 relative">
        <MapContainer
          center={[35.7369, -5.8946]}
          zoom={16}
          scrollWheelZoom={true}
          className="h-full w-full"
        >
          {mapLayer === "osm" ? (
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
          ) : (
            <TileLayer
              attribution="Tiles &copy; Esri"
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
            />
          )}

          <MapController focusTarget={focusTarget} boundsTarget={boundsTarget} />

          {routeEnabled && routeCoords.length > 1 && (
            <Polyline
              positions={routeCoords}
              pathOptions={{ color: "#2563eb", weight: 4.5, opacity: 0.9 }}
            />
          )}

          {userPos && (
            <>
              <Marker position={userPos} icon={userIcon}>
                <Popup>Votre position GPS actuelle</Popup>
              </Marker>
              {accuracy && (
                <Circle
                  center={userPos}
                  radius={accuracy}
                  pathOptions={{ color: "#2563eb", fillOpacity: 0.12, weight: 1 }}
                />
              )}
            </>
          )}

          {filteredPoints.map((point) => {
            const isHousing = point.id.startsWith("housing:");
            const hasBuses = Boolean(point.buses && point.buses.length > 0);
            const icon = isHousing ? housingIcon : hasBuses ? busIcon : defaultIcon;

            return (
              <div key={point.id}>
                {hasBuses && (
                  <Circle
                    center={point.coords}
                    radius={45}
                    pathOptions={{
                      color: "#f59e0b",
                      fillColor: "#f59e0b",
                      fillOpacity: 0.12,
                      weight: 1.5,
                      dashArray: "4 4",
                    }}
                  />
                )}
                <Marker
                  position={point.coords}
                  icon={icon}
                  eventHandlers={{
                    click: () => {
                      setSelectedId(point.id);
                      if (isHousing) {
                        onSelectHousing?.(point.id.replace("housing:", ""));
                      } else {
                        onSelectHousing?.(null);
                      }
                    },
                  }}
                >
                  <Popup>
                    <div className="text-xs">
                      <p className="font-bold text-slate-900">{point.name}</p>
                      <p className="text-slate-600 mt-1">{point.desc}</p>
                      {point.buses && point.buses.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-2">
                          {point.buses.map((bus) => (
                            <span
                              key={bus}
                              className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold text-[10px]"
                            >
                              Bus {bus}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </Popup>
                </Marker>
              </div>
            );
          })}
        </MapContainer>
      </div>

      {/* Schéma visuel des arrêts & lignes */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 text-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-bold text-slate-900">
            Schéma des arrêts &amp; correspondances (indicatif)
          </p>
          <span className="text-[11px] text-slate-500">
            Logements actifs sur la carte : {housingPoints.length} • Repères indicatifs
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {busStops.map((stop) => {
            const isSelected = stop.id === selectedPoint.id;
            return (
              <button
                key={stop.id}
                type="button"
                onClick={() => {
                  onSelectHousing?.(null);
                  setSelectedId(stop.id);
                  setBoundsTarget(null);
                  setFocusTarget(stop.coords);
                }}
                className={`text-left rounded-xl border p-3 transition ${
                  isSelected
                    ? "border-amber-400 bg-amber-50/60"
                    : "border-slate-200 bg-slate-50 hover:bg-slate-100"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center justify-center h-6 px-2 rounded-full bg-slate-900 text-amber-300 font-bold text-[10px]">
                    ARRÊT
                  </span>
                  <span className="font-semibold text-slate-900 truncate">
                    {stop.name}
                  </span>
                </div>
                <div className="mt-2.5 flex items-center gap-1.5 flex-wrap">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500 shrink-0" />
                  <span className="h-0.5 w-5 bg-slate-300 shrink-0" />
                  {stop.buses?.map((bus, idx) => (
                    <div key={bus} className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-blue-600 text-white font-semibold text-[11px]">
                        {bus}
                      </span>
                      {idx < (stop.buses?.length ?? 0) - 1 && (
                        <span className="h-0.5 w-3 bg-slate-300" />
                      )}
                    </div>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Feuille de route optionnelle */}
      {routeEnabled && showSteps && routeSteps.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-3 text-xs space-y-1.5">
          <p className="font-semibold text-slate-800">
            Aperçu de l&apos;itinéraire vers {selectedPoint.name}
          </p>
          <ol className="list-decimal pl-5 text-slate-600 space-y-1">
            {routeSteps.map((step, i) => (
              <li key={i}>
                {step.instruction}{" "}
                <span className="text-slate-400">({step.distanceM} m)</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
