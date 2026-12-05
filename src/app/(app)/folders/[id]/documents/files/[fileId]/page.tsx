import { redirect } from "next/navigation";
import { EpubDetail } from "@/components/epubs/epub-detail";
import { PdfDetail } from "@/components/pdfs/pdf-detail";
import { getFileByIdForUser } from "@/features/files/queries";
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

  // Each file type has its own reader.
  switch (file.type) {
    case "pdf":
      return (
        <main>
          <PdfDetail
            pdf={{
              id: file.id,
              title: file.title,
              folderId: file.folderId,
              fileName: file.fileName,
              blobPathname: file.blobPathname,
              lastPage: file.lastPage,
            }}
            folderName={folder?.name ?? ""}
          />
        </main>
      );
    case "epub":
      return (
        <main>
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
            folderName={folder?.name ?? ""}
          />
        </main>
      );
    default: {
      const unsupported: never = file.type;
      throw new Error(`No reader for file type ${unsupported}`);
    }
  }
}
