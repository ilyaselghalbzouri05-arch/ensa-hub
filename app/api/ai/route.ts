import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

export const maxDuration = 60;

const MAX_INLINE_BYTES = 6 * 1024 * 1024; // 6 Mo max pour éviter les timeouts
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

function shouldAttachFile(mode: unknown, prompt: string, fileUrl: unknown): fileUrl is string {
  if (typeof fileUrl !== "string" || !fileUrl.trim()) return false;
  if (mode !== "document") return false;

  const lower = prompt.toLowerCase();
  const asksAboutDoc =
    lower.includes("document") ||
    lower.includes("pdf") ||
    lower.includes("td") ||
    lower.includes("examen") ||
    lower.includes("exercice") ||
    lower.includes("explique") ||
    lower.includes("résum") ||
    lower.includes("cours") ||
    lower.includes("fichier");

  return asksAboutDoc;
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

    const cleanPrompt = prompt.trim();
    const contextParts = [
      typeof documentContext === "string" && documentContext.trim()
        ? documentContext.trim().slice(0, 8000)
        : "",
      typeof fileUrl === "string" && fileUrl.trim()
        ? `URL du fichier joint : ${fileUrl.trim()}`
        : "",
    ].filter(Boolean);

    const combinedContext = contextParts.join("\n\n");

    const systemInstruction =
      mode === "document"
        ? `Tu es un tuteur pédagogique pour les étudiants de l'ENSA Tanger. Réponds de manière claire, structurée et concise (sans répétitions). Utilise du LaTeX valide ($...$ ou $$...$$) uniquement si nécessaire.\n\n${combinedContext || "Aucun document sélectionné."}`
        : `Tu es l'assistant virtuel officiel de l'ENSA Tanger. Réponds de manière précise, concise et structurée aux questions fréquentes sur les procédures administratives, les attestations, les absences, les stages et la vie du campus.`;

    const modelName = process.env.GEMINI_MODEL?.trim() || "gemini-4-hydrogen";
    const ai = getGeminiClient();
    const parts: any[] = [{ text: cleanPrompt }];

    if (shouldAttachFile(mode, cleanPrompt, fileUrl)) {
      try {
        const fileRes = await fetch(fileUrl.trim(), {
          signal: AbortSignal.timeout(8000),
        });
        if (fileRes.ok) {
          const mimeType = (fileRes.headers.get("content-type") || "application/pdf")
            .split(";")[0]
            .trim()
            .toLowerCase();

          const contentLength = Number(fileRes.headers.get("content-length") || 0);
          if (ALLOWED_INLINE_MIMES.has(mimeType) && (!contentLength || contentLength <= MAX_INLINE_BYTES)) {
            const buffer = Buffer.from(await fileRes.arrayBuffer());
            if (buffer.byteLength <= MAX_INLINE_BYTES) {
              parts.push({
                inlineData: {
                  data: buffer.toString("base64"),
                  mimeType,
                },
              });
            }
          }
        }
      } catch {
        // Si le téléchargement est lent ou échoue, on répond quand même avec le contexte texte
      }
    }

    const response = await ai.models.generateContent({
      model: modelName,
      contents: [{ role: "user", parts }],
      config: {
        systemInstruction,
        temperature: 0.25,
        maxOutputTokens: 1400,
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
