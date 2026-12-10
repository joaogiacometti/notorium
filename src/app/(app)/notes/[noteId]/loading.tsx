import { NoteDetailLoading } from "@/components/notes/note-detail-loading";

// Note links resolve here before redirecting to the note's folder, so show
// the note skeleton while they do.
export default function NoteLinkLoading() {
  return <NoteDetailLoading />;
}
