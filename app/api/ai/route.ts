import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY manquante dans les variables d'environnement.");
  }
  return new GoogleGenAI({ apiKey });
}

export async function POST(req: NextRequest) {
  try {
    const { mode, prompt, documentContext, fileUrl } = await req.json();

    if (typeof prompt !== "string" || !prompt.trim()) {
      return NextResponse.json(
        { error: "Le champ prompt est requis." },
        { status: 400 }
      );
    }

    const contextParts = [
      typeof documentContext === "string" && documentContext.trim()
        ? documentContext.trim()
        : "",
      typeof fileUrl === "string" && fileUrl.trim()
        ? `URL du fichier joint : ${fileUrl.trim()}`
        : "",
    ].filter(Boolean);

    const combinedContext = contextParts.join("\n");

    const systemInstruction =
      mode === "document"
        ? `Tu es un tuteur pédagogique pour les étudiants de l'ENSA Tanger. Tu analyses les documents fournis (TDs, anciens examens, cours), tu expliques étape par étape avec clarté et tu peux générer des exercices d'entraînement similaires.\n\n${combinedContext || "Aucun document sélectionné."}`
        : `Tu es l'assistant virtuel officiel de l'ENSA Tanger. Réponds de manière précise, concise et structurée aux questions fréquentes sur les procédures administratives, les attestations, les absences, les stages et la vie du campus.`;

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
      contents: prompt.trim(),
      config: {
        systemInstruction,
        temperature: 0.3,
      },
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
