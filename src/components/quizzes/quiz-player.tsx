"use client";

import { ArrowLeft, ArrowRight, Flag } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { removeQuizQuestion } from "@/app/actions/quizzes";
import { useStudyContext } from "@/components/assistant/use-study-context";
import {
  optionDisplayOrder,
  type QuizAnswers,
} from "@/components/quizzes/quiz-attempt";
import { QuizQuestionView } from "@/components/quizzes/quiz-question-view";
import { QuizResults } from "@/components/quizzes/quiz-results";
import {
  buildQuizQuestionContext,
  buildQuizResultsContext,
} from "@/components/quizzes/quiz-study-context";
import { useQuizShortcuts } from "@/components/quizzes/use-quiz-shortcuts";
import { ActionConfirmationDialog } from "@/components/shared/action-confirmation-dialog";
import { Button } from "@/components/ui/button";
import type { QuizQuestion } from "@/features/quizzes/contract";
import { useLeaveGuard } from "@/lib/navigation/use-leave-guard";
import { resolveActionErrorMessage } from "@/lib/server/server-action-errors";

interface QuizPlayerProps {
  quiz: { id: string; title: string; questions: QuizQuestion[] };
  folderPath: string;
  /** Seeds the first attempt's option order; the server picks it per visit. */
  initialSeed: string;
}

/**
 * Takes a quiz one question at a time, then shows the results. Attempts are
 * stateless: answers live only here, so leaving mid-quiz asks to confirm.
 *
 * @example <QuizPlayer quiz={quiz} folderPath="Calculus::Exam 1" initialSeed={seed} />
 */
export function QuizPlayer({
  quiz,
  folderPath,
  initialSeed,
}: Readonly<QuizPlayerProps>) {
  const [questions, setQuestions] = useState(quiz.questions);
  const [seed, setSeed] = useState(initialSeed);
  const [phase, setPhase] = useState<"question" | "results">("question");
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<QuizAnswers>({});
  const [confirmingFinish, setConfirmingFinish] = useState(false);
  const [leaveHref, setLeaveHref] = useState<string | null>(null);
  const router = useRouter();
  useLeaveGuard(
    phase === "question" && Object.keys(answers).length > 0,
    setLeaveHref,
  );

  const source = { title: quiz.title, folderPath, questions, seed };
  useStudyContext(
    phase === "question"
      ? buildQuizQuestionContext(source, index)
      : buildQuizResultsContext(source, answers),
  );

  const question = questions[index];
  const isLast = index === questions.length - 1;
  const unanswered = questions.filter(
    (candidate) => answers[candidate.id] === undefined,
  ).length;

  function choose(storedIndex: number) {
    if (question) setAnswers({ ...answers, [question.id]: storedIndex });
  }

  function next() {
    if (isLast) requestFinish();
    else setIndex(index + 1);
  }

  function requestFinish() {
    if (unanswered > 0) setConfirmingFinish(true);
    else finish();
  }

  function finish() {
    setConfirmingFinish(false);
    setPhase("results");
    window.scrollTo?.({ top: 0 });
  }

  function retake() {
    setSeed(crypto.randomUUID());
    setAnswers({});
    setIndex(0);
    setPhase("question");
    window.scrollTo?.({ top: 0 });
  }

  async function removeQuestion(questionId: string): Promise<boolean> {
    const result = await removeQuizQuestion({ id: quiz.id, questionId });
    if (!result.success) {
      toast.error(resolveActionErrorMessage(result));
      return false;
    }
    setQuestions(questions.filter((candidate) => candidate.id !== questionId));
    toast.success("Question removed.");
    return true;
  }

  useQuizShortcuts(
    phase === "question" && !confirmingFinish && leaveHref === null,
    question?.options.length ?? 0,
    {
      onChoose: (displayIndex) => {
        if (!question) return;
        const stored = optionDisplayOrder(
          question.id,
          question.options.length,
          seed,
        )[displayIndex];
        if (stored !== undefined) choose(stored);
      },
      onNext: next,
      onPrevious: () => setIndex(Math.max(0, index - 1)),
    },
  );

  if (phase === "results") {
    return (
      <QuizResults
        questions={questions}
        answers={answers}
        seed={seed}
        onRetake={retake}
        onRemoveQuestion={removeQuestion}
      />
    );
  }

  if (!question) return null;

  return (
    <div className="space-y-6">
      <QuizQuestionView
        key={`${seed}:${question.id}`}
        question={question}
        number={index + 1}
        total={questions.length}
        seed={seed}
        selected={answers[question.id]}
        onSelect={choose}
      />
      <div className="flex items-center justify-between gap-2 border-t pt-4">
        <Button
          type="button"
          variant="outline"
          disabled={index === 0}
          onClick={() => setIndex(index - 1)}
        >
          <ArrowLeft className="size-4" />
          Previous
        </Button>
        {isLast ? (
          <Button type="button" onClick={requestFinish}>
            <Flag className="size-4" />
            Finish
          </Button>
        ) : (
          <Button type="button" onClick={next}>
            Next
            <ArrowRight className="size-4" />
          </Button>
        )}
      </div>
      <ActionConfirmationDialog
        open={confirmingFinish}
        onOpenChange={setConfirmingFinish}
        title="Finish quiz"
        description={`${unanswered} ${unanswered === 1 ? "question is" : "questions are"} unanswered and will count as wrong.`}
        confirmLabel="Finish"
        pendingLabel="Finishing…"
        confirmVariant="default"
        isPending={false}
        onConfirm={finish}
        cancelLabel="Keep answering"
      />
      <ActionConfirmationDialog
        open={leaveHref !== null}
        onOpenChange={(open) => {
          if (!open) setLeaveHref(null);
        }}
        title="Leave quiz"
        description="Answers aren't saved, so leaving ends this attempt."
        confirmLabel="Leave"
        pendingLabel="Leaving…"
        confirmVariant="destructive"
        isPending={false}
        onConfirm={() => {
          if (leaveHref) router.push(leaveHref);
          setLeaveHref(null);
        }}
        cancelLabel="Keep answering"
      />
    </div>
  );
}
