import { redirect } from "next/navigation";
import { ConceptMapDetail } from "@/components/concept-maps/concept-map-detail";
import { RememberLastDocument } from "@/components/documents/remember-last-document";
import { getConceptMapByIdForUser } from "@/features/concept-maps/queries";
import { getFolderPathForUser } from "@/features/folders/queries";
import { requireSession } from "@/lib/auth/auth";
import { getDocumentDetailHref } from "@/lib/navigation/detail-page-back-link";

interface ConceptMapPageProps {
  params: Promise<{ id: string; mapId: string }>;
}

export default async function ConceptMapPage({
  params,
}: Readonly<ConceptMapPageProps>) {
  const session = await requireSession();
  const { id, mapId } = await params;
  const [conceptMap, folderPath] = await Promise.all([
    getConceptMapByIdForUser(session.user.id, mapId),
    getFolderPathForUser(session.user.id, id),
  ]);

  if (!conceptMap) {
    redirect("/");
  }

  const { folderId, title, content } = conceptMap;
  if (folderId !== id) {
    redirect(getDocumentDetailHref({ kind: "map", folderId, id: mapId }));
  }

  return (
    <main>
      <RememberLastDocument kind="map" id={mapId} />
      <ConceptMapDetail
        key={mapId}
        conceptMap={{ id: mapId, folderId, title, content }}
        folderPath={folderPath}
      />
    </main>
  );
}
