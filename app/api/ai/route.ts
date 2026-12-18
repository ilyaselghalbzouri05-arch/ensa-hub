import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

export const maxDuration = 60;

const MAX_INLINE_BYTES = 4 * 1024 * 1024; // 4 Mo pour rester sous le timeout Vercel
const ALLOWED_INLINE_MIMES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
]);

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY manquante dans les variables d'environnement.");
  }
  return new GoogleGenAI({ apiKey });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const { mode, prompt, documentContext, fileUrl } = body ?? {};

    if (typeof prompt !== "string" || !prompt.trim()) {
      return NextResponse.json(
        { error: "Le champ prompt est requis." },
        { status: 400 }
      );
    }

    const cleanPrompt = prompt.trim();
    const cleanContext =
      typeof documentContext === "string"
        ? documentContext.trim().slice(0, 6000)
        : "";
    const cleanFileUrl = typeof fileUrl === "string" ? fileUrl.trim() : "";

    const parts: any[] = [{ text: cleanPrompt }];
    let fileAttached = false;

    if (mode === "document" && cleanFileUrl) {
      try {
        const res = await fetch(cleanFileUrl, {
          signal: AbortSignal.timeout(7000),
        });
        if (res.ok) {
          const mimeType = (res.headers.get("content-type") || "application/pdf")
            .split(";")[0]
            .trim()
            .toLowerCase();
          const len = Number(res.headers.get("content-length") || 0);

          if (
            ALLOWED_INLINE_MIMES.has(mimeType) &&
            (!len || len <= MAX_INLINE_BYTES)
          ) {
            const buf = Buffer.from(await res.arrayBuffer());
            if (buf.byteLength <= MAX_INLINE_BYTES) {
              parts.push({
                inlineData: { data: buf.toString("base64"), mimeType },
              });
              fileAttached = true;
            }
          }
        }
      } catch {
        // Repli sur le contexte texte si le téléchargement échoue ou expire
      }
    }

    const systemInstruction =
      mode === "document"
        ? `Tu es un tuteur pédagogique pour l'ENSA Tanger. Analyse le contenu du fichier joint si présent, sinon appuie-toi sur le contexte fourni. Réponds de façon claire, structurée et concise.\n\n${
            cleanContext || "Aucun résumé texte fourni."
          }`
        : `Tu es l'assistant virtuel officiel de l'ENSA Tanger. Réponds de manière précise et concise.`;

    const modelName = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
    const ai = getGeminiClient();

    const response = await ai.models.generateContent({
      model: modelName,
      contents: [{ role: "user", parts }],
      config: {
        systemInstruction,
        temperature: 0.25,
        maxOutputTokens: 1200,
      },
    });

    const reply = response.text?.trim();
    if (!reply) {
      return NextResponse.json(
        { error: "Aucune réponse textuelle retournée par le modèle." },
        { status: 502 }
      );
    }

    return NextResponse.json({ reply, fileAttached });
  } catch (error: any) {
    const rawMessage = error?.message || "Erreur inconnue";
    const status =
      typeof error?.status === "number"
        ? error.status
        : rawMessage.includes("429")
          ? 429
          : 500;

    return NextResponse.json(
      {
        error:
          status === 429
            ? "Quota Gemini atteint. Réessayez dans quelques instants."
            : `Impossible de générer une réponse pour le moment (${rawMessage}).`,
        details: rawMessage,
      },
      { status }
    );
  }
}
