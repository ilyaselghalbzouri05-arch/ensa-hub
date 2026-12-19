"use client";

import { useEffect, useMemo, useState } from "react";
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

const defaultIcon = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

const userIcon = L.divIcon({
  className: "user-gps-marker",
  html: `<div style="width:16px;height:16px;border-radius:9999px;background:#2563eb;border:3px solid #ffffff;box-shadow:0 0 0 4px rgba(37,99,235,0.25);"></div>`,
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

const CAMPUS_POINTS = [
  {
    id: "entree",
    name: "ENSA Tanger — Entrée Principale & Administration",
    desc: "Scolarité, direction, bureaux administratifs et amphithéâtres principaux.",
    coords: [35.7374, -5.8944] as [number, number],
  },
  {
    id: "blocs",
    name: "Blocs Pédagogiques & Laboratoires (A, B, C)",
    desc: "Salles de cours, salles TP Réseaux/Cybersécurité, Électronique et Informatique.",
    coords: [35.7369, -5.8938] as [number, number],
  },
  {
    id: "biblio",
    name: "Bibliothèque & Espace Révision",
    desc: "Emprunt d'ouvrages techniques, PFE et salles de travail calme.",
    coords: [35.7377, -5.8949] as [number, number],
  },
  {
    id: "buvette",
    name: "Buvette & Espace Étudiant",
    desc: "Restauration rapide, café et espace détente entre les séances.",
    coords: [35.7371, -5.8951] as [number, number],
  },
  {
    id: "boukhalef",
    name: "Zone Résidences Étudiantes Boukhalef",
    desc: "Quartier principal des logements étudiants et colocations à 5 min à pied.",
    coords: [35.7395, -5.8915] as [number, number],
  },
  {
    id: "transport",
    name: "Arrêt Bus / Grands Taxis (Route de Rabat)",
    desc: "Liaisons directes vers le centre-ville de Tanger, Ibn Battouta et la gare Tanger-Ville.",
    coords: [35.7362, -5.8962] as [number, number],
  },
];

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

function RecenterControl({ target }: { target: [number, number] | null }) {
  const map = useMap();
  useEffect(() => {
    if (target) {
      map.flyTo(target, 16, { duration: 0.8 });
    }
  }, [target, map]);
  return null;
}

export default function CampusMap() {
  const [userPos, setUserPos] = useState<[number, number] | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string>("GPS inactif");
  const [selectedId, setSelectedId] = useState<string>(CAMPUS_POINTS[0].id);
  const [profile, setProfile] = useState<"foot" | "driving">("foot");
  const [routeCoords, setRouteCoords] = useState<[number, number][]>([]);
  const [routeInfo, setRouteInfo] = useState<{ km: string; min: number } | null>(null);
  const [flyTarget, setFlyTarget] = useState<[number, number] | null>(null);

  const selectedPoint = useMemo(
    () => CAMPUS_POINTS.find((p) => p.id === selectedId) || CAMPUS_POINTS[0],
    [selectedId]
  );

  const startGPS = () => {
    if (!navigator.geolocation) {
      setGpsStatus("GPS non supporté par ce navigateur.");
      return;
    }
    setGpsStatus("Recherche du signal GPS...");
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const coords: [number, number] = [pos.coords.latitude, pos.coords.longitude];
        setUserPos(coords);
        setAccuracy(Math.round(pos.coords.accuracy));
        setGpsStatus(`GPS actif (±${Math.round(pos.coords.accuracy)} m)`);
      },
      (err) => {
        setGpsStatus(`GPS refusé ou indisponible (${err.message})`);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  };

  useEffect(() => {
    const origin = userPos || CAMPUS_POINTS[0].coords;
    const dest = selectedPoint.coords;
    const controller = new AbortController();

    const fetchRoute = async () => {
      try {
        const url = `https://router.project-osrm.org/route/v1/${profile}/${origin[1]},${origin[0]};${dest[1]},${dest[0]}?overview=full&geometries=geojson`;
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
          return;
        }
      } catch {
        // Fallback ligne droite si OSRM est indisponible
      }
      setRouteCoords([origin, dest]);
      const dist = distanceMeters(origin, dest);
      const speed = profile === "foot" ? 80 : 500; // m/min approx
      setRouteInfo({
        km: (dist / 1000).toFixed(2),
        min: Math.max(1, Math.round(dist / speed)),
      });
    };

    fetchRoute();
    return () => controller.abort();
  }, [userPos, selectedPoint, profile]);

  const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${selectedPoint.coords[0]},${selectedPoint.coords[1]}&travelmode=${profile === "foot" ? "walking" : "driving"}`;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={startGPS}
            className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700"
          >
            Activer mon GPS
          </button>
          <select
            value={selectedId}
            onChange={(e) => {
              setSelectedId(e.target.value);
              const pt = CAMPUS_POINTS.find((p) => p.id === e.target.value);
              if (pt) setFlyTarget(pt.coords);
            }}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-800"
          >
            {CAMPUS_POINTS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <div className="inline-flex rounded-lg border border-slate-300 bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setProfile("foot")}
              className={`px-2.5 py-1.5 ${profile === "foot" ? "bg-slate-900 text-white" : "text-slate-700"}`}
            >
              À pied
            </button>
            <button
              type="button"
              onClick={() => setProfile("driving")}
              className={`px-2.5 py-1.5 ${profile === "driving" ? "bg-slate-900 text-white" : "text-slate-700"}`}
            >
              Voiture
            </button>
          </div>
        </div>

        <div className="flex items-center gap-3 text-slate-600">
          <span>{gpsStatus}</span>
          {routeInfo && (
            <span className="font-semibold text-blue-700">
              {routeInfo.km} km • ~{routeInfo.min} min
            </span>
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

      <div className="h-[400px] w-full rounded-xl overflow-hidden border border-slate-200 z-0 relative">
        <MapContainer
          center={[35.7374, -5.8944]}
          zoom={16}
          scrollWheelZoom={true}
          className="h-full w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <RecenterControl target={flyTarget} />

          {routeCoords.length > 1 && (
            <Polyline
              positions={routeCoords}
              pathOptions={{ color: "#2563eb", weight: 4, opacity: 0.85 }}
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

          {CAMPUS_POINTS.map((point) => (
            <Marker
              key={point.id}
              position={point.coords}
              icon={defaultIcon}
              eventHandlers={{ click: () => setSelectedId(point.id) }}
            >
              <Popup>
                <div className="text-xs">
                  <p className="font-bold text-slate-900">{point.name}</p>
                  <p className="text-slate-600 mt-1">{point.desc}</p>
                </div>
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>
    </div>
  );
}
