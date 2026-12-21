import { supabase } from "@/lib/supabase";

// =====================================================
// TYPES EXPORTES — utilisés par components/AcademicAI.tsx
// =====================================================

export type AIMode =
  | "document"
  | "chat"
  | "faq"
  | "explain"
  | "summarize"
  | "solve"
  | "quiz"
  | "flashcards"
  | "exam"
  | "exercises"
  | "revision"
  | "formulas"
  | "translate"
  | "code"
  | "correction";

export type AILanguage = "fr" | "en" | "ar" | "darija";

export type AIDifficulty = "easy" | "medium" | "hard";

export type AIHistoryMessage = {
  role: "user" | "assistant" | "model";
  text: string;
};

// =====================================================
// OPTIONS ET REPONSES
// =====================================================

export interface AIRequestOptions {
  mode?: AIMode;

  prompt: string;

  documentContext?: string;

  fileUrl?: string;

  language?: AILanguage;

  difficulty?: AIDifficulty;

  questionCount?: number;

  history?: AIHistoryMessage[];
}

export interface AIResponse {
  success: boolean;

  reply: string;

  mode: AIMode;

  language: AILanguage;

  difficulty: AIDifficulty;

  fileAttached: boolean;

  fileWarning?: string | null;

  data: unknown;

  usage?: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
  };
}

// =====================================================
// RECUPERATION DE LA SESSION ETUDIANTE
// =====================================================

async function getAccessToken(): Promise<string> {
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();

  if (error || !session?.access_token) {
    throw new Error(
      "Tu dois être connecté avec ton compte étudiant pour utiliser ENSA AI."
    );
  }

  return session.access_token;
}

// =====================================================
// APPEL HTTP VERS /api/ai
// =====================================================

export async function fetchAI(
  options: AIRequestOptions
): Promise<Response> {
  const accessToken = await getAccessToken();

  return fetch("/api/ai", {
    method: "POST",

    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },

    body: JSON.stringify({
      mode: options.mode || "chat",

      prompt: options.prompt,

      documentContext: options.documentContext || "",

      fileUrl: options.fileUrl || "",

      language: options.language || "fr",

      difficulty: options.difficulty || "medium",

      questionCount: options.questionCount || 10,

      history: options.history || [],
    }),
  });
}

// =====================================================
// APPEL SIMPLE AVEC GESTION DES ERREURS
// =====================================================

export async function askAI(
  options: AIRequestOptions
): Promise<AIResponse> {
  const response = await fetchAI(options);

  const result = await response
    .json()
    .catch(() => null);

  if (!result) {
    throw new Error(
      "Impossible de contacter ENSA AI. Vérifie ta connexion internet."
    );
  }

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error(
        "Ta session a expiré. Reconnecte-toi puis réessaie."
      );
    }

    if (response.status === 429) {
      throw new Error(
        result.error ||
          "Le quota Gemini est atteint. Réessaie dans quelques instants."
      );
    }

    throw new Error(
      result.error ||
        `Une erreur est survenue avec Gemini (${response.status}).`
    );
  }

  if (typeof result.reply !== "string") {
    throw new Error(
      "La réponse reçue d'ENSA AI est invalide. Réessaie."
    );
  }

  return result as AIResponse;
}
