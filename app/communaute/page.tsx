"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import {
  ArrowLeft,
  Mail,
  GraduationCap,
  Calendar,
  Trophy,
  Send,
  PlusCircle,
} from "lucide-react";

export default function CommunautePage() {
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);

  // 1. Contact Professeurs / Administration
  const [recipient, setRecipient] = useState("Direction des Études / Scolarité");
  const [subject, setSubject] = useState("");
  const [msgBody, setMsgBody] = useState("");
  const [sentMessages, setSentMessages] = useState<any[]>([]);
  const [sendingMsg, setSendingMsg] = useState(false);

  // 2. Parrainage 1AP - 2AP
  const [mentors, setMentors] = useState<any[]>([]);
  const [mSpecialty, setMSpecialty] = useState("");
  const [mContact, setMContact] = useState("");
  const [postingMentor, setPostingMentor] = useState(false);

  // 3. Clubs & Événements
  const [events, setEvents] = useState<any[]>([]);
  const [clubName, setClubName] = useState("");
  const [eventTitle, setEventTitle] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [eventLocation, setEventLocation] = useState("Amphi A — ENSA Tanger");
  const [eventDesc, setEventDesc] = useState("");
  const [postingEvent, setPostingEvent] = useState(false);

  // 4. Équipes Hackathons
  const [teams, setTeams] = useState<any[]>([]);
  const [hackName, setHackName] = useState("");
  const [skillsNeeded, setSkillsNeeded] = useState("");
  const [teamDesc, setTeamDesc] = useState("");
  const [teamContact, setTeamContact] = useState("");
  const [postingTeam, setPostingTeam] = useState(false);

  const fetchCommunityData = async () => {
    const { data: authData } = await supabase.auth.getUser();
    if (authData.user) {
      setUser(authData.user);
      const { data: prof } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", authData.user.id)
        .single();
      setProfile(prof);

      const { data: msgs } = await supabase
        .from("faculty_messages")
        .select("*")
        .eq("sender_id", authData.user.id)
        .order("created_at", { ascending: false });
      setSentMessages(msgs || []);
    }

    const { data: mData } = await supabase
      .from("mentorship_offers")
      .select("*")
      .order("created_at", { ascending: false });
    setMentors(mData || []);

    const { data: eData } = await supabase
      .from("club_events")
      .select("*")
      .order("created_at", { ascending: false });
    setEvents(eData || []);

    const { data: tData } = await supabase
      .from("hackathon_teams")
      .select("*")
      .order("created_at", { ascending: false });
    setTeams(tData || []);
  };

  useEffect(() => {
    fetchCommunityData();
  }, []);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSendingMsg(true);
    try {
      const { error } = await supabase.from("faculty_messages").insert({
        recipient_name: recipient,
        subject,
        message: msgBody,
        sender_id: user.id,
      });
      if (error) throw error;
      setSubject("");
      setMsgBody("");
      await fetchCommunityData();
      alert("Message transmis avec succès !");
    } catch (err: any) {
      alert("Erreur : " + err.message);
    } finally {
      setSendingMsg(false);
    }
  };

  const handleOfferMentorship = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setPostingMentor(true);
    try {
      const { error } = await supabase.from("mentorship_offers").insert({
        mentor_name: profile?.full_name || "Étudiant Parrain",
        mentor_level: profile?.filiere || profile?.role || "2AP / Cycle Ingénieur",
        specialty: mSpecialty,
        contact_info: mContact,
        author_id: user.id,
      });
      if (error) throw error;
      setMSpecialty("");
      setMContact("");
      await fetchCommunityData();
    } catch (err: any) {
      alert("Erreur : " + err.message);
    } finally {
      setPostingMentor(false);
    }
  };

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setPostingEvent(true);
    try {
      const { error } = await supabase.from("club_events").insert({
        club_name: clubName,
        title: eventTitle,
        event_date: eventDate,
        location: eventLocation,
        description: eventDesc,
        author_id: user.id,
      });
      if (error) throw error;
      setClubName("");
      setEventTitle("");
      setEventDate("");
      setEventDesc("");
      await fetchCommunityData();
    } catch (err: any) {
      alert("Erreur : " + err.message);
    } finally {
      setPostingEvent(false);
    }
  };

  const handleAddTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setPostingTeam(true);
    try {
      const { error } = await supabase.from("hackathon_teams").insert({
        event_name: hackName,
        needed_skills: skillsNeeded,
        description: teamDesc,
        contact_info: teamContact,
        author_id: user.id,
      });
      if (error) throw error;
      setHackName("");
      setSkillsNeeded("");
      setTeamDesc("");
      setTeamContact("");
      await fetchCommunityData();
    } catch (err: any) {
      alert("Erreur : " + err.message);
    } finally {
      setPostingTeam(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/" className="p-2 rounded-lg hover:bg-slate-100 text-slate-600">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-lg font-bold text-purple-700">
              3. Communauté, Clubs & Mentorat
            </h1>
            <p className="text-xs text-slate-500">
              Contact professeurs/administration, parrainage 1AP–2AP, clubs et hackathons
            </p>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-6 grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* BLOC 1 : Contact Professeurs & Administration */}
        <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <h2 className="font-bold text-slate-800 flex items-center gap-2">
            <Mail className="w-5 h-5 text-purple-600" />
            Contacter un Professeur ou l&apos;Administration
          </h2>

          <form onSubmit={handleSendMessage} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Destinataire
              </label>
              <select
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="Direction des Études / Scolarité">
                  Direction des Études / Scolarité
                </option>
                <option value="Coordination Cycle Préparatoire (1AP / 2AP)">
                  Coordination Cycle Préparatoire (1AP / 2AP)
                </option>
                <option value="Coordination Filière Cybersécurité">
                  Coordination Filière Cybersécurité
                </option>
                <option value="Coordination Filière GINF / GSTR / GSEA / G3EI / GIL">
                  Coordination Filière GINF / GSTR / GSEA / G3EI / GIL
                </option>
                <option value="Service des Stages & Relations Entreprises">
                  Service des Stages & Relations Entreprises
                </option>
              </select>
            </div>

            <input
              type="text"
              required
              placeholder="Objet (ex: Demande de rendez-vous PFE / Convention de stage)"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />

            <textarea
              rows={3}
              required
              placeholder="Rédigez votre message clair et courtois..."
              value={msgBody}
              onChange={(e) => setMsgBody(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />

            <button
              type="submit"
              disabled={sendingMsg}
              className="px-4 py-2 rounded-lg bg-purple-600 text-white text-sm font-semibold hover:bg-purple-700 flex items-center gap-2 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              {sendingMsg ? "Envoi..." : "Envoyer le message"}
            </button>
          </form>

          {sentMessages.length > 0 && (
            <div className="pt-3 border-t border-slate-100">
              <p className="text-xs font-semibold text-slate-500 mb-2">
                Vos derniers messages envoyés ({sentMessages.length})
              </p>
              <div className="space-y-2 max-h-36 overflow-y-auto">
                {sentMessages.map((m) => (
                  <div key={m.id} className="p-2.5 rounded-lg bg-slate-50 text-xs">
                    <span className="font-semibold text-purple-700">{m.recipient_name}</span> —{" "}
                    <span className="font-medium">{m.subject}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* BLOC 2 : Parrainage 1AP - 2AP */}
        <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <h2 className="font-bold text-slate-800 flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-indigo-600" />
            Parrainage 1AP – 2AP & Entraide Filières ({mentors.length})
          </h2>

          <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
            {mentors.length === 0 ? (
              <p className="text-sm text-slate-500 py-3 text-center">
                Aucun parrain inscrit pour l&apos;instant. Proposez votre aide ci-dessous !
              </p>
            ) : (
              mentors.map((m) => (
                <div key={m.id} className="p-3 rounded-xl border border-slate-200 text-xs">
                  <div className="flex justify-between font-bold text-slate-900">
                    <span>{m.mentor_name}</span>
                    <span className="text-indigo-600">{m.mentor_level}</span>
                  </div>
                  <p className="text-slate-600 mt-1">Aide proposée : {m.specialty}</p>
                  <p className="text-slate-800 font-medium mt-1">Contact : {m.contact_info}</p>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleOfferMentorship} className="space-y-2.5 pt-3 border-t border-slate-100">
            <p className="text-xs font-semibold text-slate-700 flex items-center gap-1">
              <PlusCircle className="w-3.5 h-3.5 text-indigo-600" />
              Devenir parrain / tuteur étudiant
            </p>
            <input
              type="text"
              required
              placeholder="Modules ou conseils (ex: Algèbre 1AP, C/Python, choix de filière)"
              value={mSpecialty}
              onChange={(e) => setMSpecialty(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              placeholder="Votre contact (WhatsApp / Email / Instagram)"
              value={mContact}
              onChange={(e) => setMContact(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={postingMentor}
              className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
            >
              {postingMentor ? "Publication..." : "M'inscrire comme parrain"}
            </button>
          </form>
        </section>

        {/* BLOC 3 : Agenda & Actualités des Clubs */}
        <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <h2 className="font-bold text-slate-800 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-emerald-600" />
            Agenda des Clubs ENSA Tanger ({events.length})
          </h2>

          <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
            {events.length === 0 ? (
              <p className="text-sm text-slate-500 py-3 text-center">
                Aucun événement club annoncé pour le moment.
              </p>
            ) : (
              events.map((ev) => (
                <div key={ev.id} className="p-3 rounded-xl border border-slate-200 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                      {ev.club_name}
                    </span>
                    <span className="text-slate-500 font-medium">{ev.event_date}</span>
                  </div>
                  <p className="font-bold text-slate-900 mt-1 text-sm">{ev.title}</p>
                  <p className="text-slate-600 mt-0.5">
                    📍 {ev.location} {ev.description ? `— ${ev.description}` : ""}
                  </p>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleAddEvent} className="space-y-2.5 pt-3 border-t border-slate-100">
            <p className="text-xs font-semibold text-slate-700 flex items-center gap-1">
              <PlusCircle className="w-3.5 h-3.5 text-emerald-600" />
              Annoncer un événement ou atelier de club
            </p>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                placeholder="Nom du club (ex: Club SecOps, Robotics...)"
                value={clubName}
                onChange={(e) => setClubName(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Date & Heure (ex: Jeudi 18h)"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <input
              type="text"
              required
              placeholder="Titre de l'événement (ex: Workshop CTF & Pentesting)"
              value={eventTitle}
              onChange={(e) => setEventTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Lieu (ex: Amphi A)"
              value={eventLocation}
              onChange={(e) => setEventLocation(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={postingEvent}
              className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50"
            >
              {postingEvent ? "Publication..." : "Publier l'événement"}
            </button>
          </form>
        </section>

        {/* BLOC 4 : Recherche de Coéquipiers Hackathons */}
        <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <h2 className="font-bold text-slate-800 flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-600" />
            Coéquipiers Hackathons & Projets ({teams.length})
          </h2>

          <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
            {teams.length === 0 ? (
              <p className="text-sm text-slate-500 py-3 text-center">
                Aucune équipe en recrutement. Lancez votre annonce ci-dessous !
              </p>
            ) : (
              teams.map((t) => (
                <div key={t.id} className="p-3 rounded-xl border border-slate-200 text-xs">
                  <p className="font-bold text-slate-900 text-sm">{t.event_name}</p>
                  <p className="text-amber-700 font-semibold mt-0.5">
                    Profils recherchés : {t.needed_skills}
                  </p>
                  {t.description && <p className="text-slate-600 mt-0.5">{t.description}</p>}
                  <p className="text-slate-800 font-medium mt-1">Contact : {t.contact_info}</p>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleAddTeam} className="space-y-2.5 pt-3 border-t border-slate-100">
            <p className="text-xs font-semibold text-slate-700 flex items-center gap-1">
              <PlusCircle className="w-3.5 h-3.5 text-amber-600" />
              Recruter des coéquipiers
            </p>
            <input
              type="text"
              required
              placeholder="Compétition / Hackathon (ex: Hackathon IA Tanger, CTF National)"
              value={hackName}
              onChange={(e) => setHackName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              placeholder="Compétences recherchées (ex: Dev React, Cybersécurité, Pitch/Design)"
              value={skillsNeeded}
              onChange={(e) => setSkillsNeeded(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              placeholder="Votre contact (Téléphone / Discord / Email)"
              value={teamContact}
              onChange={(e) => setTeamContact(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={postingTeam}
              className="px-4 py-2 rounded-lg bg-amber-600 text-white text-sm font-semibold hover:bg-amber-700 disabled:opacity-50"
            >
              {postingTeam ? "Publication..." : "Publier l'annonce d'équipe"}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}