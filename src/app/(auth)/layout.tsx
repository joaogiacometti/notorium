import { NotoriumMark, StudyBuddy } from "@/components/shared/study-buddy";

export default function AuthLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <main className="grid min-h-svh place-items-center bg-scene px-4 py-6 sm:px-8">
      <div className="grid w-full max-w-md items-center gap-5 lg:max-w-5xl lg:grid-cols-2 lg:gap-16">
        <div className="flex flex-col items-center text-center">
          <div className="flex items-center gap-2 text-2xl font-extrabold tracking-tight lg:text-3xl">
            <NotoriumMark className="size-10 lg:hidden" />
            Notorium
          </div>
          <StudyBuddy className="hidden w-full max-w-sm lg:my-6 lg:block" />
          <p className="hidden text-4xl font-extrabold tracking-tight lg:block">
            One page at a time.
          </p>
          <p className="mt-2 hidden max-w-xs text-lg text-muted-foreground lg:block">
            Turn your notes and books into flashcards and quizzes.
          </p>
        </div>
        <div className="w-full max-w-md">{children}</div>
      </div>
    </main>
  );
}
