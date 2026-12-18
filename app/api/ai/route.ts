import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

export async function POST(req: NextRequest) {
  try {
    const { mode, prompt, documentContext } = await req.json();

    if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
      return NextResponse.json(
        { error: "Le message (prompt) est requis." },
        { status: 400 }
      );
    }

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
      },
    });

    return NextResponse.json({ reply: response.text });
  } catch (error) {
    console.error("Erreur API Gemini:", error);
    return NextResponse.json(
      { error: "Impossible de générer une réponse pour le moment." },
      { status: 500 }
    );
  }
}
