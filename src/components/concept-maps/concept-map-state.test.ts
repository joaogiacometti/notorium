import { describe, expect, it } from "vitest";
import {
  type ConceptMapAction,
  conceptMapReducer,
  createConceptMapState,
  withoutBlankConcepts,
} from "@/components/concept-maps/concept-map-state";
import { emptyConceptMap } from "@/features/concept-maps/contract";

const RAIN = { id: "rain", text: "Rain", x: 0, y: 0 };
const FLOODS = { id: "floods", text: "Floods", x: 0, y: 130 };
const CAUSES = { id: "l1", from: "rain", to: "floods", label: "causes" };
const weather = { concepts: [RAIN, FLOODS], links: [CAUSES] };

function run(content: typeof weather, ...actions: ConceptMapAction[]) {
  return actions.reduce(conceptMapReducer, createConceptMapState(content));
}

describe("conceptMapReducer", () => {
  it("adds and names a concept as one undo step", () => {
    const named = run(
      emptyConceptMap(),
      { type: "add-concept", id: "rain", x: 5, y: 6 },
      { type: "commit-text", id: "rain", text: "  Heavy \n rain " },
    );
    expect(named.content.concepts).toEqual([
      { id: "rain", text: "Heavy rain", x: 5, y: 6 },
    ]);
    const undone = conceptMapReducer(named, { type: "undo" });
    expect(undone.content).toEqual(emptyConceptMap());
    expect(conceptMapReducer(undone, { type: "redo" }).content).toEqual(
      named.content,
    );
  });

  it("asks for the link's words after naming a concept added from another", () => {
    const state = run(
      weather,
      {
        type: "add-concept",
        id: "mud",
        x: 0,
        y: 260,
        link: { id: "l2", from: "floods" },
      },
      { type: "commit-text", id: "mud", text: "Mud" },
    );
    expect(state.editingId).toBe("l2");
    expect(state.content.links).toContainEqual({
      id: "l2",
      from: "floods",
      to: "mud",
      label: "",
    });
  });

  it("colors concepts, and a branch takes the color it grows from", () => {
    const { content, past } = run(
      weather,
      { type: "color", ids: ["floods"], color: "leaf" },
      {
        type: "add-concept",
        id: "mud",
        x: 0,
        y: 260,
        link: { id: "l2", from: "floods" },
      },
      { type: "commit-text", id: "mud", text: "Mud" },
    );
    expect(content.concepts.map(({ color }) => color)).toEqual([
      undefined,
      "leaf",
      "leaf",
    ]);
    expect(past).toHaveLength(2);
  });

  it("forgets a concept left unnamed, with its link", () => {
    const adding = run(weather, {
      type: "add-concept",
      id: "mud",
      x: 0,
      y: 0,
      link: { id: "l2", from: "floods" },
    });
    expect(withoutBlankConcepts(adding.content)).toEqual(weather);
    const left = conceptMapReducer(adding, {
      type: "commit-text",
      id: "mud",
      text: " ",
    });
    expect(left.content).toEqual(weather);
    expect(left.past).toEqual([]);
  });

  it("keeps a concept's name when it is cleared, but lets a link lose its words", () => {
    const state = run(
      weather,
      { type: "edit", id: "rain" },
      { type: "commit-text", id: "rain", text: "" },
      { type: "edit", id: "l1" },
      { type: "commit-text", id: "l1", text: "" },
    );
    expect(state.content.concepts).toEqual(weather.concepts);
    expect(state.content.links).toEqual([{ ...CAUSES, label: "" }]);
  });

  it("links two concepts once per direction and never to themselves", () => {
    const again = run(weather, {
      type: "connect",
      id: "new",
      from: "rain",
      to: "floods",
    });
    expect(again.content).toEqual(weather);
    expect(again.editingId).toBe("l1");
    expect(
      run(weather, { type: "connect", id: "new", from: "rain", to: "rain" })
        .content,
    ).toEqual(weather);
    expect(
      run(weather, { type: "connect", id: "new", from: "floods", to: "rain" })
        .content.links,
    ).toHaveLength(2);
  });

  it("deletes a concept with its links and brings both back on undo", () => {
    const removed = run(weather, { type: "remove", ids: ["rain"] });
    expect(removed.content).toEqual({ concepts: [FLOODS], links: [] });
    expect(conceptMapReducer(removed, { type: "undo" }).content).toEqual(
      weather,
    );
  });

  it("undoes a whole drag at once, but separate drags one by one", () => {
    const at = (x: number): ConceptMapAction => ({
      type: "move",
      positions: [{ id: "rain", x, y: 0 }],
    });
    const twoDrags = run(
      weather,
      { type: "start-move" },
      at(1),
      at(20),
      { type: "start-move" },
      at(30),
      at(40),
    );
    const once = conceptMapReducer(twoDrags, { type: "undo" });
    expect(once.content.concepts[0].x).toBe(20);
    expect(conceptMapReducer(once, { type: "undo" }).content).toEqual(weather);
  });
});
