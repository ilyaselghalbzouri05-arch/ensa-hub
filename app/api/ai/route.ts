import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

export const maxDuration = 60;

const MAX_INLINE_BYTES = 6 * 1024 * 1024;
const CACHE_TTL_MS = 1000 * 60 * 60; // 1 heure
const ROUTE_DEADLINE_MS = 25000; // Garde de la marge avant le timeout Vercel
const ALLOWED_INLINE_MIMES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
]);

const DEFAULT_MODEL_CHAIN = [
  "gemini-2.5-flash",
  "gemini-2.0-flash",
  "gemini-4-hydrogen",
];

type CacheEntry = { reply: string; expiresAt: number };
const responseCache = new Map<string, CacheEntry>();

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
  return (
    lower.includes("document") ||
    lower.includes("pdf") ||
    lower.includes("td") ||
    lower.includes("examen") ||
    lower.includes("exercice") ||
    lower.includes("explique") ||
    lower.includes("résum") ||
    lower.includes("cours") ||
    lower.includes("fichier")
  );
}

function buildFallbackReply(mode: unknown, prompt: string, documentContext: unknown) {
  const ctx = typeof documentContext === "string" ? documentContext.trim() : "";
  if (mode === "document" && ctx) {
    return (
      `Le quota ou le délai Gemini est temporairement saturé, mais voici un appui direct sur ton document :\n\n` +
      `- **Contexte retenu :** ${ctx.slice(0, 400)}${ctx.length > 400 ? "..." : ""}\n` +
      `- **Méthode conseillée pour « ${prompt.trim().slice(0, 80)} » :**\n` +
      `  1. Identifie les notions clés / mots-clés de la question.\n` +
      `  2. Repère la définition ou la règle correspondante dans le PDF.\n` +
      `  3. Refais un exemple court à la main avant de relancer l'IA dans 1–2 minutes.`
    );
  }
  return (
    `Le quota ou le délai Gemini est temporairement atteint. Réessaie dans quelques instants, ou consulte directement ` +
    `les ressources partagées (cours PHP, SQL notes) dans la colonne de gauche.`
  );
}

export async function POST(req: NextRequest) {
  const startedAt = Date.now();

  try {
    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Corps de requête JSON invalide." }, { status: 400 });
    }

    const { mode, prompt, documentContext, fileUrl } = body ?? {};
    if (typeof prompt !== "string" || !prompt.trim()) {
      return NextResponse.json({ error: "Le champ prompt est requis." }, { status: 400 });
    }

    const cleanPrompt = prompt.trim();
    const cleanContext =
      typeof documentContext === "string" ? documentContext.trim().slice(0, 8000) : "";
    const cleanFileUrl = typeof fileUrl === "string" ? fileUrl.trim() : "";

    const cacheKey = JSON.stringify({
      mode: mode || "campus",
      prompt: cleanPrompt.toLowerCase(),
      ctx: cleanContext.slice(0, 500),
      fileUrl: cleanFileUrl,
    });

    const cached = responseCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return NextResponse.json({ reply: cached.reply, cached: true });
    }

    const contextParts = [
      cleanContext,
      cleanFileUrl ? `URL du fichier joint : ${cleanFileUrl}` : "",
    ].filter(Boolean);

    const systemInstruction =
      mode === "document"
        ? `Tu es un tuteur pédagogique pour les étudiants de l'ENSA Tanger. Réponds de manière claire, structurée et concise (sans répétitions). Utilise du LaTeX valide ($...$ ou $$...$$) uniquement si nécessaire.\n\n${contextParts.join("\n\n") || "Aucun document sélectionné."}`
        : `Tu es l'assistant virtuel officiel de l'ENSA Tanger. Réponds de manière précise, concise et structurée aux questions fréquentes sur les procédures administratives, les attestations, les absences, les stages et la vie du campus.`;

    const parts: any[] = [{ text: cleanPrompt }];

    if (shouldAttachFile(mode, cleanPrompt, cleanFileUrl)) {
      try {
        const fileRes = await fetch(cleanFileUrl, { signal: AbortSignal.timeout(8000) });
        if (fileRes.ok) {
          const mimeType = (fileRes.headers.get("content-type") || "application/pdf")
            .split(";")[0]
            .trim()
            .toLowerCase();
          const contentLength = Number(fileRes.headers.get("content-length") || 0);
          if (
            ALLOWED_INLINE_MIMES.has(mimeType) &&
            (!contentLength || contentLength <= MAX_INLINE_BYTES)
          ) {
            const buffer = Buffer.from(await fileRes.arrayBuffer());
            if (buffer.byteLength <= MAX_INLINE_BYTES) {
              parts.push({
                inlineData: { data: buffer.toString("base64"), mimeType },
              });
            }
          }
        }
      } catch {
        // On continue sans pièce jointe si le téléchargement est lent
      }
    }

    const envModel = process.env.GEMINI_MODEL?.trim();
    const modelsToTry = Array.from(
      new Set([envModel, ...DEFAULT_MODEL_CHAIN].filter(Boolean) as string[])
    );

    const ai = getGeminiClient();
    let reply = "";
    let lastError: any = null;

    for (const modelName of modelsToTry) {
      if (Date.now() - startedAt > ROUTE_DEADLINE_MS) {
        break;
      }

      try {
        const response = await ai.models.generateContent({
          model: modelName,
          contents: [{ role: "user", parts }],
          config: {
            systemInstruction,
            temperature: 0.25,
            maxOutputTokens: 1200,
          },
        });
        const text = response.text?.trim();
        if (text) {
          reply = text;
          break;
        }
      } catch (err: any) {
        lastError = err;
        const msg = String(err?.message || "");
        const status = err?.status;
        const retryable =
          status === 429 ||
          status === 404 ||
          status === 503 ||
          status === 504 ||
          msg.includes("429") ||
          msg.includes("404") ||
          msg.includes("504") ||
          msg.includes("timeout") ||
          msg.includes("not found");
        if (!retryable) throw err;
      }
    }

    if (!reply) {
      const msg = String(lastError?.message || "");
      const isQuotaOrTimeout =
        lastError?.status === 429 ||
        lastError?.status === 504 ||
        msg.includes("429") ||
        msg.includes("504") ||
        msg.includes("timeout") ||
        Date.now() - startedAt > ROUTE_DEADLINE_MS;

      if (isQuotaOrTimeout) {
        return NextResponse.json({
          reply: buildFallbackReply(mode, cleanPrompt, cleanContext),
          degraded: true,
        });
      }

      return NextResponse.json(
        { error: "Aucune réponse textuelle retournée par le modèle." },
        { status: 502 }
      );
    }

    responseCache.set(cacheKey, { reply, expiresAt: Date.now() + CACHE_TTL_MS });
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

    return NextResponse.json({ error: message, details: rawMessage }, { status });
  }
}
