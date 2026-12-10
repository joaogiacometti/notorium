import { redirect } from "next/navigation";
import { RememberLastDocument } from "@/components/documents/remember-last-document";
import { EpubDetail } from "@/components/epubs/epub-detail";
import { PdfDetail } from "@/components/pdfs/pdf-detail";
import { getFileByIdForUser } from "@/features/files/queries";
import type { FileEntity } from "@/features/files/types";
import { getFolderByIdForUser } from "@/features/folders/queries";
import { requireSession } from "@/lib/auth/auth";
import { getDocumentDetailHref } from "@/lib/navigation/detail-page-back-link";

interface FilePageProps {
  params: Promise<{ id: string; fileId: string }>;
}

export default async function FilePage({ params }: Readonly<FilePageProps>) {
  const session = await requireSession();

  const { id, fileId } = await params;
  const [file, folder] = await Promise.all([
    getFileByIdForUser(session.user.id, fileId),
    getFolderByIdForUser(session.user.id, id),
  ]);

  if (!file) {
    redirect("/");
  }

  if (file.folderId !== id) {
    redirect(
      getDocumentDetailHref({
        kind: "file",
        folderId: file.folderId,
        id: file.id,
      }),
    );
  }

  return (
    <main>
      <RememberLastDocument kind="file" id={file.id} />
      <FileReader file={file} folderName={folder?.name ?? ""} />
    </main>
  );
}

/** Each file type has its own reader. */
function FileReader({
  file,
  folderName,
}: Readonly<{ file: FileEntity; folderName: string }>) {
  switch (file.type) {
    case "pdf":
      return (
        <PdfDetail
          pdf={{
            id: file.id,
            title: file.title,
            folderId: file.folderId,
            fileName: file.fileName,
            blobPathname: file.blobPathname,
            lastPage: file.lastPage,
          }}
          folderName={folderName}
        />
      );
    case "epub":
      return (
        <EpubDetail
          book={{
            id: file.id,
            title: file.title,
            folderId: file.folderId,
            fileName: file.fileName,
            blobPathname: file.blobPathname,
            lastLocation: file.lastLocation,
            progress: file.progress,
          }}
          folderName={folderName}
        />
      );
    default: {
      const unsupported: never = file.type;
      throw new Error(`No reader for file type ${unsupported}`);
    }
  }
}
