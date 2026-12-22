import { emptyConceptMap } from "@/features/concept-maps/contract";
import {
  deleteConceptMapForUser,
  moveConceptMapForUser,
  renameConceptMapForUser,
  saveConceptMapForUser,
} from "@/features/concept-maps/mutations";
import { createConceptMap, listConceptMaps } from "./support/concept-maps";
import { expect, test } from "./support/isolation-test";

test("concept maps are readable and writable only by their owner", async ({
  isolation,
}) => {
  // Seeded here, not in the shared isolation data, so other isolation specs
  // keep their exact document lists.
  const maps = await Promise.all(
    isolation.accounts.map(({ user, data }, index) => {
      const name = `${isolation.term}-${index}`;
      return createConceptMap(user.userId, data.folderId, `${name} map`, [
        `${name} idea`,
        "needs",
        `${name} other`,
      ]);
    }),
  );
  const listAll = () =>
    Promise.all(
      isolation.accounts.map(({ user }) => listConceptMaps(user.userId)),
    );

  for (const [index, current] of isolation.accounts.entries()) {
    const foreign = isolation.accounts[1 - index].data;
    const { id } = maps[1 - index];
    const { userId } = current.user;
    const foreignTerm = `${isolation.term}-${1 - index}`;
    const before = await listAll();

    for (const folderId of [foreign.folderId, current.data.folderId]) {
      const response = await current.page.request.get(
        `/folders/${folderId}/documents/maps/${id}`,
        { maxRedirects: 0 },
      );
      expect(await response.text()).not.toContain(foreignTerm);
    }
    const search = await current.page.request.get(
      `/api/search?q=${foreignTerm}`,
    );
    expect(await search.text()).not.toContain(id);

    for (const result of [
      await renameConceptMapForUser(userId, { id, title: "stolen" }),
      await saveConceptMapForUser(userId, {
        id,
        content: emptyConceptMap(),
      }),
      await moveConceptMapForUser(userId, {
        id,
        folderId: current.data.folderId,
      }),
      await deleteConceptMapForUser(userId, { id }),
    ]) {
      expect(result).toMatchObject({ errorCode: "conceptMaps.notFound" });
    }
    expect(
      await moveConceptMapForUser(userId, {
        id: maps[index].id,
        folderId: foreign.folderId,
      }),
    ).toMatchObject({ errorCode: "folders.notFound" });
    expect(await listAll()).toEqual(before);
  }

  const [owner] = isolation.accounts;
  expect(
    await moveConceptMapForUser(owner.user.userId, {
      id: maps[0].id,
      folderId: owner.data.destinationId,
    }),
  ).toMatchObject({ success: true });
  expect(await listConceptMaps(owner.user.userId)).toMatchObject([
    { folderId: owner.data.destinationId, content: maps[0].content },
  ]);
});
