"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { QuizGrades } from "@/components/quizzes/quiz-attempt";
import type { QuizVerdict } from "@/features/quizzes/contract";
import type { QuizPreviousTry } from "@/features/quizzes/grading-contract";
import { readAssistantErrorMessage } from "@/lib/ai/chat-error";
import { LIMITS } from "@/lib/config/limits";
import { fetchQuizGrade } from "@/lib/read-api/quiz-grade";

/**
 * The model grades of an attempt's written answers. Tries go on until one is
 * correct; each keeps the first try's verdict, which is the score. Grades in
 * flight are aborted on `reset`, so a late grade never lands in the next
 * round or after the results show, and on unmount, so the model stops early.
 *
 * @example const { grades, grading, grade, reset } = useQuizGrading(quiz.id);
 */
export function useQuizGrading(
  quizId: string,
  onGraded?: (verdict: QuizVerdict) => void,
) {
  const [grades, setGrades] = useState<QuizGrades>({});
  const [grading, setGrading] = useState<Readonly<Record<string, true>>>({});
  const requests = useRef(new Map<string, AbortController>());
  useEffect(() => {
    const inFlight = requests.current;
    return () => abortAll(inFlight);
  }, []);

  async function grade(id: string, answer: string) {
    const prior = grades[id];
    const attempt = (prior?.tries ?? 0) + 1;
    const previousTries = triesOf(prior);
    const controller = new AbortController();
    requests.current.get(id)?.abort();
    requests.current.set(id, controller);
    setGrading((current) => ({ ...current, [id]: true }));
    try {
      const result = await fetchQuizGrade(
        {
          quizId,
          questionId: id,
          answer,
          attempt,
          ...(previousTries.length > 0 ? { previousTries } : {}),
        },
        controller.signal,
      );
      if (controller.signal.aborted) {
        return;
      }
      setGrades((current) => {
        const currentPrior = current[id];
        return {
          ...current,
          [id]: {
            ...result,
            answer,
            firstVerdict: currentPrior?.firstVerdict ?? result.verdict,
            tries: attempt,
            history: [
              ...triesOf(currentPrior),
              { answer, verdict: result.verdict, feedback: result.feedback },
            ].slice(-LIMITS.quizPreviousTriesMax),
          },
        };
      });
      onGraded?.(result.verdict);
    } catch (error) {
      if (!controller.signal.aborted) {
        toast.error(readAssistantErrorMessage(error));
      }
    } finally {
      // After `cancel`, the map no longer holds this request.
      if (requests.current.get(id) === controller) {
        requests.current.delete(id);
        setGrading(({ [id]: _done, ...rest }) => rest);
      }
    }
  }

  /** Stops grades in flight, keeping the ones already in. */
  function cancel() {
    abortAll(requests.current);
    setGrading({});
  }

  /** Stops grades in flight and forgets every grade, for a new round. */
  function reset() {
    cancel();
    setGrades({});
  }

  return { grades, grading, grade, cancel, reset };
}

function triesOf(grade: QuizGrades[string] | undefined): QuizPreviousTry[] {
  if (!grade) return [];
  return (
    grade.history ?? [
      {
        answer: grade.answer,
        verdict: grade.verdict,
        feedback: grade.feedback,
      },
    ]
  ).slice(-LIMITS.quizPreviousTriesMax);
}

function abortAll(requests: Map<string, AbortController>) {
  for (const controller of requests.values()) controller.abort();
  requests.clear();
}
