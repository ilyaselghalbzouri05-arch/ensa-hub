import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "Clé API Gemini manquante côté serveur." },
        { status: 500 }
      );
    }

    const { mode, prompt, documentContext } = await req.json();

    if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
      return NextResponse.json(
        { error: "Le message (prompt) est requis." },
        { status: 400 }
      );
    }

    const ai = new GoogleGenAI({ apiKey });

    const systemInstruction =
      mode === "document"
        ? `Tu es un tuteur pédagogique pour les étudiants de l'ENSA Tanger. Tu analyses les documents fournis (TDs, anciens examens, cours), tu expliques étape par étape avec clarté et tu peux générer des exercices d'entraînement similaires. Contexte du document :\n${documentContext || "Aucun document sélectionné."}`
        : `Tu es l'assistant virtuel officiel de l'ENSA Tanger. Réponds de manière précise, concise et structurée aux questions fréquentes sur les procédures administratives, les attestations, les absences, les stages et la vie du campus.`;

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: prompt.trim(),
      config: {
        systemInstruction,
        temperature: 0.3,
        maxOutputTokens: mode === "document" ? 900 : 400,
        // Réduit la latence sur les requêtes FAQ si ton SDK/API accepte thinkingConfig
        thinkingConfig: {
          thinkingLevel: mode === "document" ? "medium" : "low",
        },
      } as any,
    });

    const reply = response.text?.trim();
    if (!reply) {
      return NextResponse.json(
        { error: "Aucune réponse textuelle retournée par le modèle." },
        { status: 502 }
      );
    }

    return NextResponse.json({ reply });
  } catch (error: any) {
    console.error("Erreur API Gemini:", error);

    const status =
      typeof error?.status === "number"
        ? error.status
        : error?.message?.includes("429")
          ? 429
          : 500;

    const message =
      status === 429
        ? "Quota ou limite de requêtes Gemini atteint. Réessayez dans quelques instants."
        : "Impossible de générer une réponse pour le moment.";

    return NextResponse.json({ error: message }, { status });
  }
}
