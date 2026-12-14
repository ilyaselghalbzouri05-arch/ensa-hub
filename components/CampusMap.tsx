"use client";

import { useEffect } from "react";
import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

// Correction des icônes par défaut de Leaflet dans Next.js
const defaultIcon = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

const CAMPUS_POINTS = [
  {
    name: "ENSA Tanger — Entrée Principale & Administration",
    desc: "Scolarité, direction, bureaux administratifs et amphithéâtres principaux.",
    coords: [35.7374, -5.8944] as [number, number],
  },
  {
    name: "Blocs Pédagogiques & Laboratoires (A, B, C)",
    desc: "Salles de cours, salles TP Réseaux/Cybersécurité, Électronique et Informatique.",
    coords: [35.7369, -5.8938] as [number, number],
  },
  {
    name: "Bibliothèque & Espace Révision",
    desc: "Emprunt d'ouvrages techniques, PFE et salles de travail calme.",
    coords: [35.7377, -5.8949] as [number, number],
  },
  {
    name: "Buvette & Espace Étudiant",
    desc: "Restauration rapide, café et espace détente entre les séances.",
    coords: [35.7371, -5.8951] as [number, number],
  },
  {
    name: "Zone Résidences Étudiantes Boukhalef",
    desc: "Quartier principal des logements étudiants et colocations à 5 min à pied.",
    coords: [35.7395, -5.8915] as [number, number],
  },
  {
    name: "Arrêt Bus / Grands Taxis (Route de Rabat)",
    desc: "Liaisons directes vers le centre-ville de Tanger, Ibn Battouta et la gare Tanger-Ville.",
    coords: [35.7362, -5.8962] as [number, number],
  },
];

export default function CampusMap() {
  useEffect(() => {
    L.Marker.prototype.options.icon = defaultIcon;
  }, []);

  return (
    <div className="h-[400px] w-full rounded-xl overflow-hidden border border-slate-200 z-0 relative">
      <MapContainer
        center={[35.7374, -5.8944]}
        zoom={16}
        scrollWheelZoom={false}
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {CAMPUS_POINTS.map((point, idx) => (
          <Marker key={idx} position={point.coords} icon={defaultIcon}>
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
  );
}