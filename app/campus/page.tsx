"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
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
} from "lucide-react";

const CampusMap = dynamic(() => import("@/components/CampusMap"), {
  ssr: false,
  loading: () => (
    <div className="h-[420px] w-full rounded-xl bg-slate-100 flex items-center justify-center text-sm text-slate-500">
      Chargement de la carte interactive de l&apos;ENSA Tanger...
    </div>
  ),
});

export default function CampusPage() {
  const [user, setUser] = useState<any>(null);

  // États Logements
  const [housings, setHousings] = useState<any[]>([]);
  const [selectedHousingId, setSelectedHousingId] = useState<string | null>(null);
  const [hTitle, setHTitle] = useState("");
  const [hPrice, setHPrice] = useState("");
  const [hLocation, setHLocation] = useState("Boukhalef (à 5 min de l'ENSA)");
  const [hDesc, setHDesc] = useState("");
  const [hContact, setHContact] = useState("");
  const [hCoords, setHCoords] = useState<[number, number] | null>(null);
  const [hLatInput, setHLatInput] = useState("");
  const [hLonInput, setHLonInput] = useState("");
  const [pickingHousingCoords, setPickingHousingCoords] = useState(false);
  const [locatingHousing, setLocatingHousing] = useState(false);
  const [postingHousing, setPostingHousing] = useState(false);
  const [deletingHousingId, setDeletingHousingId] = useState<string | number | null>(null);

  // États Objets Perdus / Trouvés
  const [lostItems, setLostItems] = useState<any[]>([]);
  const [lType, setLType] = useState("lost");
  const [lTitle, setLTitle] = useState("");
  const [lLocation, setLLocation] = useState("");
  const [lDesc, setLDesc] = useState("");
  const [lContact, setLContact] = useState("");
  const [postingLost, setPostingLost] = useState(false);
  const [deletingLostId, setDeletingLostId] = useState<string | number | null>(null);
  const [resolvingId, setResolvingId] = useState<string | number | null>(null);

  const fetchCampusData = async () => {
    const { data: authData } = await supabase.auth.getUser();
    setUser(authData.user ?? null);

    const [housingRes, lostRes] = await Promise.all([
      supabase.from("housing_listings").select("*").order("created_at", { ascending: false }),
      supabase.from("lost_and_found").select("*").order("created_at", { ascending: false }),
    ]);

    const housingData = housingRes.data || [];
    setHousings(housingData);
    setLostItems(lostRes.data || []);

    setSelectedHousingId((prev) =>
      prev && housingData.some((h) => String(h.id) === String(prev)) ? prev : null
    );
  };

  useEffect(() => {
    fetchCampusData();
  }, []);

  useEffect(() => {
    if (hCoords) {
      setHLatInput(String(hCoords[0]));
      setHLonInput(String(hCoords[1]));
    } else {
      setHLatInput("");
      setHLonInput("");
    }
  }, [hCoords]);

  const applyManualCoords = (latStr: string, lonStr: string) => {
    setHLatInput(latStr);
    setHLonInput(lonStr);
    const lat = Number(latStr);
    const lon = Number(lonStr);
    if (
      latStr.trim() !== "" &&
      lonStr.trim() !== "" &&
      Number.isFinite(lat) &&
      Number.isFinite(lon) &&
      lat >= -90 &&
      lat <= 90 &&
      lon >= -180 &&
      lon <= 180
    ) {
      setHCoords([Number(lat.toFixed(6)), Number(lon.toFixed(6))]);
    } else if (latStr.trim() === "" && lonStr.trim() === "") {
      setHCoords(null);
    }
  };

  // Conversion des annonces Supabase vers le format attendu par CampusMap
  const housingPins: HousingListingPin[] = useMemo(
    () =>
      housings.map((h) => ({
        id: String(h.id),
        title: h.title,
        rent: h.price_dh,
        neighborhood: h.location,
        address: h.location,
        details: h.description,
        contact: h.contact_info,
        coords:
          Array.isArray(h.coords) && h.coords.length === 2
            ? [Number(h.coords[0]), Number(h.coords[1])]
            : null,
      })),
    [housings]
  );

  const requireAuth = () => {
    if (!user) {
      alert("Veuillez vous connecter pour supprimer une annonce.");
      return false;
    }
    return true;
  };

  const handleUseCurrentGpsForHousing = () => {
    if (!navigator.geolocation) {
      alert("La géolocalisation n'est pas supportée par ce navigateur.");
      return;
    }
    setLocatingHousing(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setHCoords([
          Number(pos.coords.latitude.toFixed(6)),
          Number(pos.coords.longitude.toFixed(6)),
        ]);
        setPickingHousingCoords(false);
        setLocatingHousing(false);
      },
      (err) => {
        alert("Impossible de récupérer la position GPS : " + err.message);
        setLocatingHousing(false);
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };

  // Publier une annonce logement
  const handleAddHousing = async (e: React.FormEvent) => {
    e.preventDefault();
    setPostingHousing(true);
    try {
      const payload: Record<string, any> = {
        title: hTitle.trim(),
        price_dh: parseInt(hPrice, 10) || 0,
        location: hLocation.trim(),
        description: hDesc.trim(),
        contact_info: hContact.trim(),
      };
      if (user?.id) payload.author_id = user.id;
      if (hCoords) payload.coords = hCoords;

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
      setHCoords(null);
      setHLatInput("");
      setHLonInput("");
      setPickingHousingCoords(false);

      if (data?.id) {
        setHousings((prev) => [data, ...prev]);
        setSelectedHousingId(String(data.id));
      } else {
        await fetchCampusData();
      }
    } catch (err: any) {
      alert("Erreur publication logement : " + err.message);
    } finally {
      setPostingHousing(false);
    }
  };

  // Supprimer une annonce logement (retire aussi le marqueur GPS immédiatement)
  const handleDeleteHousing = async (id: string | number) => {
    if (!requireAuth()) return;
    if (!window.confirm("Voulez-vous vraiment supprimer cette annonce ?")) return;

    setDeletingHousingId(id);
    try {
      const { error } = await supabase.from("housing_listings").delete().eq("id", id);
      if (error) throw error;

      setHousings((prev) => prev.filter((item) => item.id !== id));
      setSelectedHousingId((prev) => (prev === String(id) ? null : prev));
    } catch (err: any) {
      alert("Erreur suppression : " + err.message);
    } finally {
      setDeletingHousingId(null);
    }
  };

  // Publier un objet perdu / trouvé
  const handleAddLostItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setPostingLost(true);
    try {
      const payload: Record<string, any> = {
        type: lType,
        title: lTitle.trim(),
        location: lLocation.trim(),
        description: lDesc.trim(),
        contact_info: lContact.trim(),
        status: "open",
      };
      if (user?.id) payload.author_id = user.id;

      const { error } = await supabase.from("lost_and_found").insert(payload);
      if (error) throw error;
      setLTitle("");
      setLLocation("");
      setLDesc("");
      setLContact("");
      await fetchCampusData();
    } catch (err: any) {
      alert("Erreur publication objet : " + err.message);
    } finally {
      setPostingLost(false);
    }
  };

  // Supprimer un objet perdu / trouvé
  const handleDeleteLostItem = async (id: string | number) => {
    if (!requireAuth()) return;
    if (!window.confirm("Voulez-vous vraiment supprimer ce signalement ?")) return;

    setDeletingLostId(id);
    try {
      const { error } = await supabase.from("lost_and_found").delete().eq("id", id);
      if (error) throw error;
      await fetchCampusData();
    } catch (err: any) {
      alert("Erreur suppression : " + err.message);
    } finally {
      setDeletingLostId(null);
    }
  };

  // Marquer un objet comme résolu / retrouvé
  const handleResolveItem = async (id: string | number) => {
    setResolvingId(id);
    try {
      const { error } = await supabase
        .from("lost_and_found")
        .update({ status: "resolved" })
        .eq("id", id);
      if (error) throw error;
      await fetchCampusData();
    } catch (err: any) {
      alert("Erreur mise à jour : " + err.message);
    } finally {
      setResolvingId(null);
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
            <h1 className="text-lg font-bold text-emerald-700">
              2. Vie de Campus &amp; Logistique
            </h1>
            <p className="text-xs text-slate-500">
              Carte interactive ENSA Tanger, logements étudiants et objets perdus/trouvés
            </p>
          </div>
        </div>
        <span className="text-xs text-slate-500 hidden sm:inline">
          {user ? `Connecté : ${user.email}` : "Mode invité (publication ouverte)"}
        </span>
      </header>

      <main className="max-w-7xl mx-auto p-6 space-y-8">
        {/* Section 1 : Carte Interactive */}
        <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="font-bold text-slate-800 flex items-center gap-2">
              <MapPin className="w-5 h-5 text-emerald-600" />
              Carte Interactive — ENSA Tanger &amp; Alentours (Boukhalef)
            </h2>
            <span className="text-xs text-slate-500">
              Bus sur la carte, logements (LOG) synchronisés et localisation exacte
            </span>
          </div>
          <CampusMap
            housingListings={housingPins}
            selectedHousingId={selectedHousingId}
            onSelectHousing={setSelectedHousingId}
            draftCoords={hCoords}
            pickingHousingCoords={pickingHousingCoords}
            onPickHousingCoords={(coords) => {
              setHCoords(coords);
              setPickingHousingCoords(false);
            }}
          />
        </section>

        {/* Section 2 & 3 : Logements + Objets Perdus/Trouvés */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Colonne Logements */}
          <div className="space-y-6">
            <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
              <h2 className="font-bold text-slate-800 flex items-center gap-2 mb-4">
                <Home className="w-5 h-5 text-emerald-600" />
                Logements &amp; Colocations près de l&apos;ENSA ({housings.length})
              </h2>

              {housings.length === 0 ? (
                <p className="text-sm text-slate-500 py-4 text-center">
                  Aucune annonce de logement pour le moment. Publiez une offre ci-dessous !
                </p>
              ) : (
                <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                  {housings.map((h) => {
                    const isSelected = selectedHousingId === String(h.id);
                    return (
                      <div
                        key={h.id}
                        className={`p-4 rounded-xl border transition ${
                          isSelected
                            ? "border-emerald-500 bg-emerald-50/40"
                            : "border-slate-200 hover:border-emerald-300"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-semibold text-slate-900">{h.title}</h3>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                              {h.price_dh} DH / mois
                            </span>
                            <button
                              type="button"
                              onClick={() => setSelectedHousingId(String(h.id))}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-emerald-200 text-emerald-700 hover:bg-emerald-50 text-xs font-medium"
                              title="Voir sur la carte"
                            >
                              <Navigation className="w-3.5 h-3.5" />
                              GPS
                            </button>
                            {user && h.author_id === user.id && (
                              <button
                                type="button"
                                disabled={deletingHousingId === h.id}
                                onClick={() => handleDeleteHousing(h.id)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-medium disabled:opacity-50"
                                title="Supprimer l'annonce"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                {deletingHousingId === h.id ? "..." : "Supprimer"}
                              </button>
                            )}
                          </div>
                        </div>
                        <p className="text-xs text-emerald-700 font-medium mt-1">
                          📍 {h.location}
                        </p>
                        {Array.isArray(h.coords) && h.coords.length === 2 && (
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            GPS exact : {Number(h.coords[0]).toFixed(5)},{" "}
                            {Number(h.coords[1]).toFixed(5)}
                          </p>
                        )}
                        {h.description && (
                          <p className="text-xs text-slate-600 mt-1">{h.description}</p>
                        )}
                        <p className="text-xs text-slate-800 font-medium mt-2 flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5 text-slate-500" /> Contact :{" "}
                          {h.contact_info}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Formulaire Ajout Logement */}
            <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
              <h3 className="font-bold text-slate-800 flex items-center gap-2 mb-3 text-sm">
                <PlusCircle className="w-4 h-4 text-emerald-600" />
                Publier une offre de logement / colocation
              </h3>
              <form onSubmit={handleAddHousing} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Ex: Chambre en coloc 3 personnes"
                    value={hTitle}
                    onChange={(e) => setHTitle(e.target.value)}
                    className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="number"
                    required
                    placeholder="Loyer (DH)"
                    value={hPrice}
                    onChange={(e) => setHPrice(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <input
                  type="text"
                  required
                  placeholder="Quartier / Résidence (ex: Résidence Al Irfane, Boukhalef)"
                  value={hLocation}
                  onChange={(e) => setHLocation(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <textarea
                  rows={2}
                  placeholder="Détails (meublé, Wi-Fi, distance de l'école...)"
                  value={hDesc}
                  onChange={(e) => setHDesc(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  required
                  placeholder="Téléphone / WhatsApp / Email de contact"
                  value={hContact}
                  onChange={(e) => setHContact(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />

                {/* Localisation exacte du logement */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPickingHousingCoords((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-medium ${
                        pickingHousingCoords
                          ? "border-amber-400 bg-amber-50 text-amber-900"
                          : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      {pickingHousingCoords
                        ? "Cliquez sur la carte..."
                        : "Choisir sur la carte"}
                    </button>
                    <button
                      type="button"
                      disabled={locatingHousing}
                      onClick={handleUseCurrentGpsForHousing}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 font-medium disabled:opacity-50"
                    >
                      <Crosshair className="w-3.5 h-3.5" />
                      {locatingHousing ? "GPS..." : "Ma position GPS"}
                    </button>
                    {hCoords && (
                      <button
                        type="button"
                        onClick={() => setHCoords(null)}
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 font-medium"
                      >
                        <X className="w-3.5 h-3.5" />
                        Effacer GPS
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <input
                      type="number"
                      step="any"
                      placeholder="Latitude (ex: 35.7369)"
                      value={hLatInput}
                      onChange={(e) => applyManualCoords(e.target.value, hLonInput)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      step="any"
                      placeholder="Longitude (ex: -5.8946)"
                      value={hLonInput}
                      onChange={(e) => applyManualCoords(hLatInput, e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <p className="text-slate-600">
                    {hCoords
                      ? `Position exacte sélectionnée : ${hCoords[0]}, ${hCoords[1]}`
                      : "Optionnel : indiquez la position exacte via la carte, votre GPS ou latitude/longitude."}
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={postingHousing}
                  className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50"
                >
                  {postingHousing ? "Publication..." : "Publier le logement"}
                </button>
              </form>
            </section>
          </div>

          {/* Colonne Objets Perdus / Trouvés */}
          <div className="space-y-6">
            <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
              <h2 className="font-bold text-slate-800 flex items-center gap-2 mb-4">
                <Search className="w-5 h-5 text-amber-600" />
                Objets Perdus &amp; Trouvés ({lostItems.length})
              </h2>

              {lostItems.length === 0 ? (
                <p className="text-sm text-slate-500 py-4 text-center">
                  Aucun objet signalé pour le moment.
                </p>
              ) : (
                <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                  {lostItems.map((item) => (
                    <div
                      key={item.id}
                      className={`p-4 rounded-xl border ${
                        item.status === "resolved"
                          ? "border-slate-200 bg-slate-50 opacity-70"
                          : "border-slate-200"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span
                            className={`inline-block px-2 py-0.5 text-xs font-semibold rounded mr-2 ${
                              item.type === "lost"
                                ? "bg-red-100 text-red-700"
                                : "bg-blue-100 text-blue-700"
                            }`}
                          >
                            {item.type === "lost" ? "PERDU" : "TROUVÉ"}
                          </span>
                          <span className="font-semibold text-slate-900 text-sm">
                            {item.title}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {item.status === "resolved" ? (
                            <span className="text-xs text-emerald-600 font-semibold flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Restitué
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={resolvingId === item.id}
                              onClick={() => handleResolveItem(item.id)}
                              className="text-xs text-slate-500 hover:text-emerald-600 underline disabled:opacity-50"
                            >
                              {resolvingId === item.id ? "..." : "Marquer retrouvé"}
                            </button>
                          )}
                          {user && item.author_id === user.id && (
                            <button
                              type="button"
                              disabled={deletingLostId === item.id}
                              onClick={() => handleDeleteLostItem(item.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-medium disabled:opacity-50"
                              title="Supprimer le signalement"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              {deletingLostId === item.id ? "..." : "Supprimer"}
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">
                        Lieu : {item.location} {item.description ? `— ${item.description}` : ""}
                      </p>
                      <p className="text-xs text-slate-800 font-medium mt-1.5">
                        Contact : {item.contact_info}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Formulaire Signalement Objet */}
            <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
              <h3 className="font-bold text-slate-800 flex items-center gap-2 mb-3 text-sm">
                <PlusCircle className="w-4 h-4 text-amber-600" />
                Signaler un objet perdu ou trouvé sur le campus
              </h3>
              <form onSubmit={handleAddLostItem} className="space-y-3">
                <div className="grid grid-cols-3 gap-3">
                  <select
                    value={lType}
                    onChange={(e) => setLType(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="lost">J&apos;ai perdu</option>
                    <option value="found">J&apos;ai trouvé</option>
                  </select>
                  <input
                    type="text"
                    required
                    placeholder="Objet (ex: Calculatrice Casio, Clé USB...)"
                    value={lTitle}
                    onChange={(e) => setLTitle(e.target.value)}
                    className="col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <input
                  type="text"
                  required
                  placeholder="Lieu (ex: Amphi A, Salle TP2, Buvette)"
                  value={lLocation}
                  onChange={(e) => setLLocation(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  placeholder="Description rapide (couleur, signe distinctif...)"
                  value={lDesc}
                  onChange={(e) => setLDesc(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  required
                  placeholder="Votre contact (Téléphone / Instagram / Email)"
                  value={lContact}
                  onChange={(e) => setLContact(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  disabled={postingLost}
                  className="px-4 py-2 rounded-lg bg-amber-600 text-white text-sm font-semibold hover:bg-amber-700 disabled:opacity-50"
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
