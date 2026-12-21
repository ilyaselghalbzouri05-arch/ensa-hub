components/AcademicAI.tsx
"use client";

import { useEffect, useRef, useState } from "react";

import ReactMarkdown from "react-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";

import "katex/dist/katex.min.css";

import {
  Bot,
  Send,
  Sparkles,
  Brain,
  FileText,
  BookOpen,
  GraduationCap,
  Calculator,
  Copy,
  Download,
  RotateCcw,
  X,
  Loader2,
  CheckCircle2,
  XCircle,
  ChevronRight,
  ChevronLeft,
  Languages,
  Trophy,
  CalendarDays,
  Code2,
} from "lucide-react";

import {
  askAI,
  type AIMode,
  type AILanguage,
  type AIDifficulty,
} from "@/lib/aiRequest";

// =====================================================
// TYPES
// =====================================================

export type AcademicDocument = {
  id: string | number;
  title: string;
  module: string;
  level: string;
  filiere: string | null;
  type: string;
  file_url: string | null;
  content_summary: string | null;
  uploaded_by: string;
};

type Question = {
  question: string;
  options: string[];
  correctAnswer: number;
  explanation: string;
};

type Quiz = {
  title: string;
  questions: Question[];
};

type Flashcard = {
  front: string;
  back: string;
};

type FlashcardSet = {
  title: string;
  cards: Flashcard[];
};

type Message = {
  role: "user" | "assistant";
  text: string;
  quiz?: Quiz;
  flashcards?: FlashcardSet;
  warning?: string;
  fileAttached?: boolean;
  error?: boolean;
};

type Props = {
  selectedDoc: AcademicDocument | null;
  onClearDocument: () => void;
};

// =====================================================
// ACTIONS IA
// =====================================================

const ACTIONS = [
  {
    mode: "explain",
    label: "Expliquer",
    icon: BookOpen,
    prompt:
      "Explique ce sujet progressivement avec des exemples détaillés.",
    style: "bg-blue-50 text-blue-700 border-blue-100",
  },
  {
    mode: "summarize",
    label: "Résumer",
    icon: FileText,
    prompt:
      "Prépare une fiche de révision structurée de ce cours.",
    style: "bg-emerald-50 text-emerald-700 border-emerald-100",
  },
  {
    mode: "solve",
    label: "Résoudre",
    icon: Calculator,
    prompt:
      "Résous les exercices en détaillant les méthodes et les calculs.",
    style: "bg-orange-50 text-orange-700 border-orange-100",
  },
  {
    mode: "quiz",
    label: "QCM",
    icon: Brain,
    prompt:
      "Génère un QCM interactif sur les notions importantes.",
    style: "bg-violet-50 text-violet-700 border-violet-100",
  },
  {
    mode: "flashcards",
    label: "Flashcards",
    icon: Sparkles,
    prompt:
      "Crée des flashcards pour mémoriser les notions essentielles.",
    style: "bg-pink-50 text-pink-700 border-pink-100",
  },
  {
    mode: "exam",
    label: "Examen blanc",
    icon: GraduationCap,
    prompt:
      "Crée un examen blanc original avec un barème sur 20 et sa correction.",
    style: "bg-indigo-50 text-indigo-700 border-indigo-100",
  },
  {
    mode: "exercises",
    label: "Exercices",
    icon: BookOpen,
    prompt:
      "Génère cinq exercices progressifs avec leurs corrections détaillées.",
    style: "bg-cyan-50 text-cyan-700 border-cyan-100",
  },
  {
    mode: "formulas",
    label: "Formules",
    icon: Calculator,
    prompt:
      "Donne toutes les formules importantes et explique leur utilisation.",
    style: "bg-amber-50 text-amber-700 border-amber-100",
  },
  {
    mode: "revision",
    label: "Révisions",
    icon: CalendarDays,
    prompt:
      "Crée un programme de révision réaliste sur sept jours.",
    style: "bg-green-50 text-green-700 border-green-100",
  },
  {
    mode: "code",
    label: "Programmation",
    icon: Code2,
    prompt:
      "Explique le programme fourni avec des exemples d'exécution.",
    style: "bg-slate-100 text-slate-700 border-slate-200",
  },
  {
    mode: "correction",
    label: "Corriger",
    icon: CheckCircle2,
    prompt:
      "Corrige mon travail et explique les éventuelles erreurs.",
    style: "bg-teal-50 text-teal-700 border-teal-100",
  },
  {
    mode: "translate",
    label: "Traduire",
    icon: Languages,
    prompt:
      "Traduis le contenu dans la langue que j'ai sélectionnée.",
    style: "bg-purple-50 text-purple-700 border-purple-100",
  },
] satisfies {
  mode: AIMode;
  label: string;
  icon: typeof Bot;
  prompt: string;
  style: string;
}[];

// =====================================================
// AFFICHAGE DES REPONSES MATHEMATIQUES
// =====================================================

function MarkdownContent({ text }: { text: string }) {
  return (
    <div
      dir="auto"
      className="
        min-w-0 break-words text-sm leading-7
        [&_h1]:text-xl [&_h1]:font-bold [&_h1]:my-3
        [&_h2]:text-lg [&_h2]:font-bold [&_h2]:my-3
        [&_h3]:font-bold [&_h3]:my-2
        [&_p]:mb-2
        [&_ul]:list-disc [&_ul]:pl-5
        [&_ol]:list-decimal [&_ol]:pl-5
        [&_li]:mb-1
        [&_strong]:font-bold
        [&_pre]:overflow-x-auto
        [&_pre]:rounded-xl
        [&_pre]:bg-slate-900
        [&_pre]:p-4
        [&_pre]:text-slate-100
        [&_code]:text-xs
        [&_hr]:my-4
        [&_.katex-display]:overflow-x-auto
        [&_.katex-display]:py-2
      "
    >
      <ReactMarkdown
        remarkPlugins={[remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          img: () => null,
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 underline"
            >
              {children}
            </a>
          ),
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}

// =====================================================
// QCM INTERACTIF
// =====================================================

function InteractiveQuiz({ quiz }: { quiz: Quiz }) {
  const [index, setIndex] = useState(0);

  const [answers, setAnswers] = useState<number[]>([]);

  const [finished, setFinished] = useState(false);

  const question = quiz.questions[index];

  const selected = answers[index];

  const answered = selected !== undefined;

  const total = quiz.questions.length;

  const correct = answers.reduce(
    (count, answer, i) =>
      count +
      (answer === quiz.questions[i]?.correctAnswer ? 1 : 0),
    0
  );

  const grade = total ? (correct / total) * 20 : 0;

  if (!question || !total) {
    return <p>Ce QCM est indisponible.</p>;
  }

  function restart() {
    setIndex(0);
    setAnswers([]);
    setFinished(false);
  }

  if (finished) {
    return (
      <div className="rounded-2xl border border-violet-200 bg-white p-5 text-center">
        <Trophy className="mx-auto h-12 w-12 text-amber-500" />

        <h3 className="mt-3 font-bold text-lg">
          Quiz terminé !
        </h3>

        <p className="mt-4 text-4xl font-black text-violet-600">
          {grade.toFixed(2)}/20
        </p>

        <p className="mt-2 text-sm text-slate-500">
          {correct} bonnes réponses sur {total}
        </p>

        <div className="mt-4 h-3 overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-violet-600"
            style={{
              width: `${(correct / total) * 100}%`,
            }}
          />
        </div>

        <p className="mt-4 text-sm font-medium">
          {grade >= 16
            ? "Excellent travail !"
            : grade >= 10
              ? "Bon travail, continue à progresser."
              : "Révise les corrections et réessaie."}
        </p>

        <details className="mt-5 text-left">
          <summary className="cursor-pointer text-sm font-semibold text-violet-700">
            Voir toutes les corrections
          </summary>

          {quiz.questions.map((q, i) => (
            <div
              key={i}
              className="mt-3 rounded-xl bg-slate-50 p-3"
            >
              <MarkdownContent text={`${i + 1}. ${q.question}`} />

              <p className="text-xs font-semibold text-emerald-700">
                Réponse : {q.options[q.correctAnswer]}
              </p>

              <MarkdownContent text={q.explanation} />
            </div>
          ))}
        </details>

        <button
          type="button"
          onClick={restart}
          className="mt-5 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white"
        >
          Recommencer le quiz
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-violet-200 bg-white p-4">
      <div className="mb-3 flex items-center gap-2">
        <Brain className="h-5 w-5 text-violet-600" />

        <h3 className="font-bold text-violet-800">
          {quiz.title}
        </h3>
      </div>

      <div className="flex justify-between text-xs text-slate-500">
        <span>
          Question {index + 1} / {total}
        </span>

        <span>
          Score : {correct}/{total}
        </span>
      </div>

      <div className="my-3 h-2 overflow-hidden rounded-full bg-slate-100">
        <div
          className="h-full rounded-full bg-violet-600 transition-all"
          style={{
            width: `${((index + 1) / total) * 100}%`,
          }}
        />
      </div>

      <div className="my-4 font-semibold">
        <MarkdownContent text={question.question} />
      </div>

      <div className="space-y-2">
        {question.options.map((option, i) => {
          const isCorrect = i === question.correctAnswer;

          const isSelected = selected === i;

          let style =
            "border-slate-200 hover:border-violet-400 hover:bg-violet-50";

          if (answered && isCorrect) {
            style =
              "border-emerald-400 bg-emerald-50 text-emerald-800";
          } else if (answered && isSelected) {
            style = "border-red-400 bg-red-50 text-red-700";
          }

          return (
            <button
              key={i}
              type="button"
              disabled={answered}
              onClick={() => {
                setAnswers((previous) => {
                  const next = [...previous];

                  next[index] = i;

                  return next;
                });
              }}
              className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left text-sm transition ${style}`}
            >
              <span className="font-bold">
                {String.fromCharCode(65 + i)}.
              </span>

              <span dir="auto" className="flex-1">
                {option}
              </span>

              {answered && isCorrect && (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
              )}

              {answered && isSelected && !isCorrect && (
                <XCircle className="h-5 w-5 shrink-0 text-red-500" />
              )}
            </button>
          );
        })}
      </div>

      {answered && (
        <div className="mt-4">
          <div className="rounded-xl bg-blue-50 p-3">
            <p className="mb-2 text-sm font-bold text-blue-800">
              {selected === question.correctAnswer
                ? "Bonne réponse !"
                : "Réponse incorrecte"}
            </p>

            <MarkdownContent text={question.explanation} />
          </div>

          <button
            type="button"
            onClick={() => {
              if (index === total - 1) {
                setFinished(true);
              } else {
                setIndex((previous) => previous + 1);
              }
            }}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 py-3 text-sm font-semibold text-white hover:bg-violet-700"
          >
            {index === total - 1
              ? "Voir mon résultat"
              : "Question suivante"}

            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}

// =====================================================
// FLASHCARDS INTERACTIVES
// =====================================================

function InteractiveFlashcards({
  deck,
}: {
  deck: FlashcardSet;
}) {
  const [index, setIndex] = useState(0);

  const [flipped, setFlipped] = useState(false);

  const [known, setKnown] = useState<number[]>([]);

  const card = deck.cards[index];

  if (!card) {
    return <p>Aucune carte disponible.</p>;
  }

  function move(nextIndex: number) {
    setIndex(nextIndex);
    setFlipped(false);
  }

  return (
    <div className="rounded-2xl border border-pink-200 bg-white p-4">
      <h3 className="font-bold text-pink-700">
        {deck.title}
      </h3>

      <div className="mt-2 flex justify-between text-xs text-slate-500">
        <span>
          Carte {index + 1} / {deck.cards.length}
        </span>

        <span>
          Mémorisées : {known.length}/{deck.cards.length}
        </span>
      </div>

      <div className="my-3 h-2 overflow-hidden rounded-full bg-pink-100">
        <div
          className="h-full bg-pink-500 transition-all"
          style={{
            width: `${(known.length / deck.cards.length) * 100}%`,
          }}
        />
      </div>

      <div
        className={`flex min-h-48 flex-col items-center justify-center rounded-2xl border p-5 text-center transition ${
          flipped
            ? "border-emerald-200 bg-emerald-50"
            : "border-violet-200 bg-violet-50"
        }`}
      >
        <span className="mb-4 text-xs font-bold uppercase tracking-widest text-slate-500">
          {flipped ? "Réponse" : "Question"}
        </span>

        <MarkdownContent
          text={flipped ? card.back : card.front}
        />
      </div>

      <button
        type="button"
        onClick={() => setFlipped(!flipped)}
        className="mt-3 w-full rounded-xl bg-pink-600 py-2.5 text-sm font-semibold text-white hover:bg-pink-700"
      >
        {flipped ? "Voir la question" : "Voir la réponse"}
      </button>

      <button
        type="button"
        onClick={() => {
          setKnown((previous) =>
            previous.includes(index)
              ? previous.filter((item) => item !== index)
              : [...previous, index]
          );
        }}
        className="mt-2 w-full rounded-xl bg-emerald-50 py-2 text-sm font-medium text-emerald-700"
      >
        {known.includes(index)
          ? "✓ Carte mémorisée — annuler"
          : "J'ai mémorisé cette carte"}
      </button>

      <div className="mt-3 flex justify-between">
        <button
          type="button"
          disabled={index === 0}
          onClick={() => move(index - 1)}
          className="flex items-center gap-1 rounded-lg border px-3 py-2 text-xs disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" />
          Précédente
        </button>

        <button
          type="button"
          disabled={index === deck.cards.length - 1}
          onClick={() => move(index + 1)}
          className="flex items-center gap-1 rounded-lg border px-3 py-2 text-xs disabled:opacity-40"
        >
          Suivante
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

// =====================================================
// COMPOSANT PRINCIPAL IA
// =====================================================

export default function AcademicAI({
  selectedDoc,
  onClearDocument,
}: Props) {
  const [messages, setMessages] = useState<Message[]>([]);

  const [input, setInput] = useState("");

  const [language, setLanguage] =
    useState<AILanguage>("fr");

  const [difficulty, setDifficulty] =
    useState<AIDifficulty>("medium");

  const [questionCount, setQuestionCount] = useState(10);

  const [loading, setLoading] = useState(false);

  const [notice, setNotice] = useState("");

  const chatRef = useRef<HTMLDivElement>(null);

  const pendingRef = useRef(false);

  useEffect(() => {
    if (chatRef.current) {
      chatRef.current.scrollTop =
        chatRef.current.scrollHeight;
    }
  }, [messages, loading]);

  function newConversation() {
    if (loading) return;

    setMessages([]);
    setInput("");
    setNotice("");
  }

  async function sendMessage(
    mode: AIMode = "chat",
    actionPrompt?: string
  ) {
    if (pendingRef.current) return;

    const typedText = input.trim();

    if (!actionPrompt && !typedText) return;

    if (actionPrompt && !typedText && !selectedDoc) {
      setNotice(
        "Sélectionne un document ou écris un sujet dans la zone de discussion."
      );

      return;
    }

    const question = actionPrompt
      ? `${actionPrompt}${
          typedText ? `\n\nSujet ou consigne : ${typedText}` : ""
        }`
      : typedText;

    if (question.length > 12000) {
      setNotice("La question est trop longue.");

      return;
    }

    const context = selectedDoc
      ? [
          `Titre : ${selectedDoc.title}`,
          `Module : ${selectedDoc.module}`,
          `Niveau : ${selectedDoc.level}`,
          `Filière : ${selectedDoc.filiere || "Non précisée"}`,
          `Type : ${selectedDoc.type}`,
          selectedDoc.content_summary || "",
        ].join("\n")
      : "";

    const history = messages
      .filter(
        (message) =>
          !message.error &&
          !message.quiz &&
          !message.flashcards
      )
      .slice(-10)
      .map((message) => ({
        role: message.role,
        text: message.text,
      }));

    pendingRef.current = true;

    setLoading(true);
    setNotice("");
    setInput("");

    setMessages((previous) => [
      ...previous,
      {
        role: "user",
        text: question,
      },
    ]);

    try {
      const result = await askAI({
        mode:
          mode === "chat" && selectedDoc
            ? "document"
            : mode,

        prompt: question,

        documentContext: context,

        fileUrl: selectedDoc?.file_url || undefined,

        language,

        difficulty,

        questionCount,

        history,
      });

      if (
        selectedDoc?.file_url &&
        !result.fileAttached &&
        !selectedDoc.content_summary?.trim()
      ) {
        throw new Error(
          "Le fichier n'a pas pu être lu et aucun résumé n'est disponible."
        );
      }

      const response: Message = {
        role: "assistant",
        text: result.reply,
        warning: result.fileWarning || undefined,
        fileAttached: result.fileAttached,
      };

      if (mode === "quiz") {
        const quiz = result.data as Quiz | null;

        if (!quiz || !Array.isArray(quiz.questions)) {
          throw new Error(
            "Le QCM reçu est invalide. Réessaie."
          );
        }

        response.quiz = quiz;
        response.text = quiz.title;
      }

      if (mode === "flashcards") {
        const flashcards = result.data as FlashcardSet | null;

        if (!flashcards || !Array.isArray(flashcards.cards)) {
          throw new Error(
            "Les flashcards reçues sont invalides."
          );
        }

        response.flashcards = flashcards;
        response.text = flashcards.title;
      }

      setMessages((previous) => [...previous, response]);
    } catch (error) {
      setMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          error: true,
          text:
            error instanceof Error
              ? error.message
              : "Impossible de contacter Gemini.",
        },
      ]);

      setInput((previous) => previous || typedText);
    } finally {
      pendingRef.current = false;

      setLoading(false);
    }
  }

  async function copyText(text: string) {
    try {
      await navigator.clipboard.writeText(text);

      setNotice("Réponse copiée.");
    } catch {
      setNotice("Impossible de copier automatiquement.");
    }
  }

  function downloadText(text: string) {
    const blob = new Blob([text], {
      type: "text/markdown;charset=utf-8",
    });

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;

    link.download = `ENSA-AI-${Date.now()}.md`;

    document.body.appendChild(link);

    link.click();

    link.remove();

    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  return (
    <section
      id="assistant-ia"
      className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm"
    >
      {/* HEADER IA */}

      <div className="bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 p-5 text-white">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-white/20 p-3">
              <Bot className="h-7 w-7" />
            </div>

            <div>
              <h2 className="flex items-center gap-2 text-xl font-black">
                ENSA AI
                <Sparkles className="h-5 w-5" />
              </h2>

              <p className="text-xs text-blue-100">
                Ton assistant pédagogique • Gemini
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={newConversation}
            title="Nouvelle conversation"
            aria-label="Nouvelle conversation"
            className="rounded-xl bg-white/15 p-2.5 hover:bg-white/25 disabled:opacity-50"
          >
            <RotateCcw className="h-5 w-5" />
          </button>
        </div>

        {selectedDoc ? (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-white/15 p-3">
            <div className="min-w-0">
              <p className="text-xs text-blue-100">
                Document sélectionné
              </p>

              <p className="truncate text-sm font-semibold">
                {selectedDoc.title}
              </p>
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={onClearDocument}
              aria-label="Retirer le document"
              className="rounded-lg p-1 hover:bg-white/20"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <p className="mt-3 text-xs text-blue-100">
            Sélectionne un document ou écris directement ton sujet.
          </p>
        )}
      </div>

      {/* OPTIONS */}

      <div className="grid grid-cols-3 gap-2 border-b border-slate-100 p-4">
        <label className="min-w-0">
          <span className="mb-1 block text-xs font-semibold text-slate-500">
            Langue
          </span>

          <select
            value={language}
            onChange={(e) =>
              setLanguage(e.target.value as AILanguage)
            }
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2 py-2.5 text-xs"
          >
            <option value="fr">Français</option>
            <option value="en">English</option>
            <option value="ar">العربية</option>
            <option value="darija">Darija</option>
          </select>
        </label>

        <label className="min-w-0">
          <span className="mb-1 block text-xs font-semibold text-slate-500">
            Difficulté
          </span>

          <select
            value={difficulty}
            onChange={(e) =>
              setDifficulty(
                e.target.value as AIDifficulty
              )
            }
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2 py-2.5 text-xs"
          >
            <option value="easy">Facile</option>
            <option value="medium">Moyenne</option>
            <option value="hard">Avancée</option>
          </select>
        </label>

        <label className="min-w-0">
          <span className="mb-1 block text-xs font-semibold text-slate-500">
            Questions
          </span>

          <select
            value={questionCount}
            onChange={(e) =>
              setQuestionCount(Number(e.target.value))
            }
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2 py-2.5 text-xs"
          >
            <option value={5}>5</option>
            <option value={10}>10</option>
            <option value={15}>15</option>
            <option value={20}>20</option>
          </select>
        </label>
      </div>

      {/* ACTIONS RAPIDES */}

      <div className="border-b border-slate-100 p-4">
        <div className="mb-3 flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-indigo-600" />

          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Outils intelligents
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {ACTIONS.map((action) => {
            const Icon = action.icon;

            return (
              <button
                key={action.mode}
                type="button"
                disabled={loading}
                onClick={() =>
                  sendMessage(action.mode, action.prompt)
                }
                className={`flex min-h-12 items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-semibold transition hover:-translate-y-0.5 hover:shadow-sm disabled:opacity-50 ${action.style}`}
              >
                <Icon className="h-4 w-4 shrink-0" />

                {action.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* CONVERSATION */}

      <div
        ref={chatRef}
        className="h-[450px] space-y-4 overflow-y-auto bg-slate-50/70 p-4"
        aria-live="polite"
      >
        {messages.length === 0 && !loading && (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <div className="mb-4 rounded-3xl bg-indigo-100 p-5">
              <Brain className="h-10 w-10 text-indigo-600" />
            </div>

            <h3 className="font-bold text-slate-800">
              Que souhaites-tu apprendre ?
            </h3>

            <p className="mt-2 max-w-xs text-sm leading-6 text-slate-500">
              Analyse tes cours, entraîne-toi avec des QCM
              et prépare tes examens avec Gemini.
            </p>

            <button
              type="button"
              onClick={() =>
                setInput(
                  "Explique-moi les matrices avec un exemple corrigé."
                )
              }
              className="mt-4 rounded-xl border border-blue-200 bg-white px-4 py-2 text-xs text-blue-700 hover:bg-blue-50"
            >
              Essayer un exemple
            </button>
          </div>
        )}

        {messages.map((message, index) => (
          <div key={index}>
            {message.role === "user" ? (
              <div
                dir="auto"
                className="ml-8 whitespace-pre-wrap break-words rounded-2xl rounded-br-sm bg-blue-600 p-4 text-sm leading-6 text-white"
              >
                {message.text}
              </div>
            ) : (
              <div
                className={`rounded-2xl rounded-bl-sm border p-4 ${
                  message.error
                    ? "border-red-200 bg-red-50 text-red-700"
                    : "border-slate-200 bg-white text-slate-800"
                }`}
              >
                <div className="mb-3 flex items-center gap-2">
                  <Bot className="h-4 w-4 text-indigo-600" />

                  <span className="text-xs font-bold text-indigo-600">
                    ENSA AI
                  </span>
                </div>

                {message.fileAttached && (
                  <p className="mb-3 text-xs font-medium text-emerald-700">
                    ✓ Fichier transmis à Gemini
                  </p>
                )}

                {message.warning && (
                  <p className="mb-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
                    {message.warning}
                  </p>
                )}

                {message.quiz ? (
                  <InteractiveQuiz quiz={message.quiz} />
                ) : message.flashcards ? (
                  <InteractiveFlashcards
                    deck={message.flashcards}
                  />
                ) : (
                  <MarkdownContent text={message.text} />
                )}

                {!message.error &&
                  !message.quiz &&
                  !message.flashcards && (
                    <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                      <button
                        type="button"
                        onClick={() =>
                          copyText(message.text)
                        }
                        className="flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-200"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copier
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          downloadText(message.text)
                        }
                        className="flex items-center gap-1 rounded-lg bg-blue-50 px-3 py-1.5 text-xs text-blue-700 hover:bg-blue-100"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Télécharger .md
                      </button>
                    </div>
                  )}
              </div>
            )}
          </div>
        ))}

        {loading && (
          <div className="flex items-center gap-3 rounded-2xl border border-indigo-100 bg-white p-4 text-sm text-indigo-600">
            <Loader2 className="h-5 w-5 animate-spin" />

            <span>Gemini prépare ta réponse...</span>
          </div>
        )}
      </div>

      {/* MESSAGE INFORMATIF */}

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 bg-blue-50 px-4 py-2 text-xs text-blue-800"
        >
          {notice}

          <button
            type="button"
            onClick={() => setNotice("")}
            aria-label="Fermer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* SAISIE */}

      <form
        onSubmit={(event) => {
          event.preventDefault();

          sendMessage();
        }}
        className="border-t border-slate-200 p-4"
      >
        <div className="flex items-end gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-2 focus-within:border-blue-400">
          <textarea
            rows={3}
            value={input}
            maxLength={12000}
            onChange={(event) =>
              setInput(event.target.value)
            }
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing
              ) {
                event.preventDefault();

                sendMessage();
              }
            }}
            placeholder="Pose une question ou écris un sujet..."
            className="min-w-0 flex-1 resize-none bg-transparent p-2 text-sm outline-none"
          />

          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Envoyer"
            className="rounded-xl bg-blue-600 p-3 text-white transition hover:bg-blue-700 disabled:opacity-40"
          >
            {loading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Send className="h-5 w-5" />
            )}
          </button>
        </div>

        <p className="mt-3 text-center text-[11px] leading-5 text-slate-400">
          Les réponses de Gemini peuvent contenir des erreurs.
          Vérifie les résultats importants. Les documents
          sélectionnés sont transmis à Gemini lors de l'analyse.
        </p>
      </form>
    </section>
  );
}
