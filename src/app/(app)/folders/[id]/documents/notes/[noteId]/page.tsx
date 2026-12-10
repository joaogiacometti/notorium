import { redirect } from "next/navigation";
import { RememberLastDocument } from "@/components/documents/remember-last-document";
import { NoteDetail } from "@/components/notes/note-detail";
import { getFolderByIdForUser } from "@/features/folders/queries";
import { getNoteByIdForUser } from "@/features/notes/queries";
import { requireSession } from "@/lib/auth/auth";
import { getNoteDetailHref } from "@/lib/navigation/detail-page-back-link";

interface NotePageProps {
  params: Promise<{ id: string; noteId: string }>;
}

export default async function NotePage({ params }: Readonly<NotePageProps>) {
  const session = await requireSession();

  const { id, noteId } = await params;
  const [note, folder] = await Promise.all([
    getNoteByIdForUser(session.user.id, noteId),
    getFolderByIdForUser(session.user.id, id),
  ]);

  if (!note) {
    redirect("/");
  }

  if (note.folderId !== id) {
    redirect(getNoteDetailHref(note.folderId, note.id));
  }

  return (
    <main>
      <RememberLastDocument kind="note" id={note.id} />
      <NoteDetail note={note} folderName={folder?.name ?? ""} />
    </main>
  );
}
