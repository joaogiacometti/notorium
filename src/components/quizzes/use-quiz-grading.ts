"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { QuizGrades } from "@/components/quizzes/quiz-attempt";
import type { QuizVerdict } from "@/features/quizzes/contract";
import { readAssistantErrorMessage } from "@/lib/ai/chat-error";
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
    const attempt = (grades[id]?.tries ?? 0) + 1;
    const controller = new AbortController();
    requests.current.get(id)?.abort();
    requests.current.set(id, controller);
    setGrading((current) => ({ ...current, [id]: true }));
    try {
      const result = await fetchQuizGrade(
        { quizId, questionId: id, answer, attempt },
        controller.signal,
      );
      if (controller.signal.aborted) {
        return;
      }
      setGrades((current) => ({
        ...current,
        [id]: {
          ...result,
          answer,
          firstVerdict: current[id]?.firstVerdict ?? result.verdict,
          tries: attempt,
        },
      }));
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

function abortAll(requests: Map<string, AbortController>) {
  for (const controller of requests.values()) controller.abort();
  requests.clear();
}
