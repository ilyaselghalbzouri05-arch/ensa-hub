import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
export const maxDuration = 60;
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY manquante dans les variables d'environnement.");
  }
  return new GoogleGenAI({ apiKey });
}

export async function POST(req: NextRequest) {
  try {
    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Corps de requête JSON invalide." },
        { status: 400 }
      );
    }

    const { mode, prompt, documentContext, fileUrl } = body ?? {};

    if (typeof prompt !== "string" || !prompt.trim()) {
      return NextResponse.json(
        { error: "Le champ prompt est requis." },
        { status: 400 }
      );
    }

    const contextParts = [
      typeof documentContext === "string" && documentContext.trim()
        ? documentContext.trim().slice(0, 15000)
        : "",
      typeof fileUrl === "string" && fileUrl.trim()
        ? `URL du fichier joint : ${fileUrl.trim()}`
        : "",
    ].filter(Boolean);

    const combinedContext = contextParts.join("\n\n");

    const systemInstruction =
      mode === "document"
        ? `Tu es un tuteur pédagogique pour les étudiants de l'ENSA Tanger. Tu analyses les documents fournis (TDs, anciens examens, cours), tu expliques étape par étape avec clarté et tu peux générer des exercices d'entraînement similaires.\n\n${combinedContext || "Aucun document sélectionné."}`
        : `Tu es l'assistant virtuel officiel de l'ENSA Tanger. Réponds de manière précise, concise et structurée aux questions fréquentes sur les procédures administratives, les attestations, les absences, les stages et la vie du campus.`;

    const modelName = process.env.GEMINI_MODEL?.trim() || "gemini-4-hydrogen";
    const ai = getGeminiClient();

    const parts: any[] = [{ text: prompt.trim() }];

    if (typeof fileUrl === "string" && fileUrl.trim()) {
      const fileRes = await fetch(fileUrl.trim());
      if (fileRes.ok) {
        const contentType = fileRes.headers.get("content-type") || "application/pdf";
        const buffer = Buffer.from(await fileRes.arrayBuffer());
        parts.push({
          inlineData: {
            data: buffer.toString("base64"),
            mimeType: contentType.split(";")[0],
          },
        });
      }
    }

    const response = await ai.models.generateContent({
      model: modelName,
      contents: [{ role: "user", parts }],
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

    const rawMessage = error?.message || "Erreur inconnue";
    const status =
      typeof error?.status === "number"
        ? error.status
        : rawMessage.includes("429")
          ? 429
          : rawMessage.includes("API_KEY_INVALID") || rawMessage.includes("401")
            ? 401
            : rawMessage.includes("404") || rawMessage.includes("not found")
              ? 404
              : 500;

    let message = "Impossible de générer une réponse pour le moment.";
    if (status === 429) {
      message = "Quota ou limite de requêtes Gemini atteint. Réessayez dans quelques instants.";
    } else if (status === 401 || status === 403) {
      message = "Clé API Gemini invalide ou non autorisée.";
    } else if (status === 404) {
      message = "Modèle Gemini introuvable ou indisponible.";
    }

    return NextResponse.json(
      { error: message, details: rawMessage },
      { status }
    );
  }
}
