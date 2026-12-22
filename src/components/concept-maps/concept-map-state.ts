import type {
  ConceptColor,
  ConceptMapContent,
} from "@/features/concept-maps/contract";

const HISTORY_MAX = 100;

export interface ConceptMapState {
  content: ConceptMapContent;
  past: ConceptMapContent[];
  future: ConceptMapContent[];
  /** Selected concepts and links; their ids never collide. */
  selectedIds: string[];
  /** The concept or link whose text is being typed. */
  editingId: string | null;
  /** The concept waiting for the other end of a new link. */
  linkingFromId: string | null;
  /** Whether the next move continues the last one, as a single undo step. */
  isMoving: boolean;
}

export type ConceptMapAction =
  | {
      type: "add-concept";
      id: string;
      x: number;
      y: number;
      /** Links the new concept from an existing one. */
      link?: { id: string; from: string };
    }
  | { type: "connect"; id: string; from: string; to: string }
  | { type: "edit"; id: string }
  | { type: "commit-text"; id: string; text: string }
  | { type: "start-move" }
  | { type: "move"; positions: { id: string; x: number; y: number }[] }
  | { type: "color"; ids: string[]; color: ConceptColor | undefined }
  | { type: "remove"; ids: string[] }
  | { type: "select"; changes: { id: string; selected: boolean }[] }
  | { type: "select-only"; ids: string[] }
  | { type: "start-linking"; from: string }
  | { type: "stop-linking" }
  | { type: "undo" }
  | { type: "redo" };

export function createConceptMapState(
  content: ConceptMapContent,
): ConceptMapState {
  return {
    content,
    past: [],
    future: [],
    selectedIds: [],
    editingId: null,
    linkingFromId: null,
    isMoving: false,
  };
}

/** Drops concepts still waiting for their first text, which cannot be saved. */
export function withoutBlankConcepts(
  content: ConceptMapContent,
): ConceptMapContent {
  const blank = content.concepts.filter((concept) => !concept.text);
  return blank.length > 0
    ? withoutItems(
        content,
        blank.map((concept) => concept.id),
      )
    : content;
}

function withoutItems(
  { concepts, links }: ConceptMapContent,
  ids: string[],
): ConceptMapContent {
  const removed = new Set(ids);
  return {
    concepts: concepts.filter((concept) => !removed.has(concept.id)),
    links: links.filter(
      (link) =>
        !removed.has(link.id) &&
        !removed.has(link.from) &&
        !removed.has(link.to),
    ),
  };
}

/** Replaces the content as one undoable step. */
function change(
  state: ConceptMapState,
  content: ConceptMapContent,
): ConceptMapState {
  return {
    ...state,
    content,
    past: [...state.past, state.content].slice(-HISTORY_MAX),
    future: [],
    isMoving: false,
  };
}

function commitText(
  state: ConceptMapState,
  id: string,
  typed: string,
): ConceptMapState {
  // Leaving the field after Enter or Esc commits a second time.
  if (state.editingId !== id) return state;
  const { concepts, links } = state.content;
  const text = typed.replace(/\s+/g, " ").trim();
  const idle = { ...state, editingId: null };

  const link = links.find((candidate) => candidate.id === id);
  if (link) {
    if (link.label === text) return idle;
    return change(idle, {
      concepts,
      links: links.map((each) =>
        each.id === id ? { ...each, label: text } : each,
      ),
    });
  }

  const concept = concepts.find((candidate) => candidate.id === id);
  if (!concept || (concept.text && (!text || text === concept.text))) {
    return idle;
  }
  if (!text) {
    // Never named, so adding it leaves no trace, in the history either.
    return {
      ...idle,
      content: withoutItems(state.content, [id]),
      past: state.past.slice(0, -1),
      selectedIds: [],
    };
  }
  const content = {
    concepts: concepts.map((each) =>
      each.id === id ? { ...each, text } : each,
    ),
    links,
  };
  if (concept.text) return change(idle, content);
  // Naming a new concept belongs to the step that added it. When it came with
  // a link, the words on that link are next.
  const newLink = links.find((each) => each.to === id && !each.label);
  return {
    ...idle,
    content,
    editingId: newLink?.id ?? null,
    selectedIds: [newLink?.id ?? id],
  };
}

function connect(
  state: ConceptMapState,
  { id, from, to }: { id: string; from: string; to: string },
): ConceptMapState {
  const idle = { ...state, linkingFromId: null };
  if (from === to) return idle;
  const { concepts, links } = state.content;
  const existing = links.find((link) => link.from === from && link.to === to);
  const linkId = existing?.id ?? id;
  return {
    ...(existing
      ? idle
      : change(idle, {
          concepts,
          links: [...links, { id, from, to, label: "" }],
        })),
    selectedIds: [linkId],
    editingId: linkId,
  };
}

function move(
  state: ConceptMapState,
  positions: { id: string; x: number; y: number }[],
): ConceptMapState {
  const byId = new Map(positions.map((position) => [position.id, position]));
  const content = {
    ...state.content,
    concepts: state.content.concepts.map((concept) => {
      const position = byId.get(concept.id);
      return position ? { ...concept, x: position.x, y: position.y } : concept;
    }),
  };
  return state.isMoving
    ? { ...state, content }
    : { ...change(state, content), isMoving: true };
}

function select(
  state: ConceptMapState,
  changes: { id: string; selected: boolean }[],
): ConceptMapState {
  const selected = new Set(state.selectedIds);
  for (const { id, selected: isSelected } of changes) {
    if (isSelected) selected.add(id);
    else selected.delete(id);
  }
  return { ...state, selectedIds: [...selected] };
}

function timeTravel(
  state: ConceptMapState,
  content: ConceptMapContent | undefined,
  history: Pick<ConceptMapState, "past" | "future">,
): ConceptMapState {
  return content ? { ...createConceptMapState(content), ...history } : state;
}

/**
 * Every change to an open concept map, with undo and redo.
 *
 * @example
 * const [state, dispatch] = useReducer(conceptMapReducer, content, createConceptMapState);
 */
export function conceptMapReducer(
  state: ConceptMapState,
  action: ConceptMapAction,
): ConceptMapState {
  const { content, past, future } = state;
  switch (action.type) {
    case "add-concept": {
      const { id, x, y, link } = action;
      // A branch keeps the color of the concept it grows from.
      const color = content.concepts.find(
        (concept) => concept.id === link?.from,
      )?.color;
      return {
        ...change(state, {
          concepts: [...content.concepts, { id, text: "", x, y, color }],
          links: link
            ? [...content.links, { ...link, to: id, label: "" }]
            : content.links,
        }),
        selectedIds: [id],
        editingId: id,
        linkingFromId: null,
      };
    }
    case "connect":
      return connect(state, action);
    case "edit":
      return { ...state, selectedIds: [action.id], editingId: action.id };
    case "commit-text":
      return commitText(state, action.id, action.text);
    case "start-move":
      return { ...state, isMoving: false };
    case "move":
      return move(state, action.positions);
    case "color": {
      const { ids, color } = action;
      return change(state, {
        ...content,
        concepts: content.concepts.map((concept) =>
          ids.includes(concept.id) ? { ...concept, color } : concept,
        ),
      });
    }
    case "remove":
      return {
        ...change(state, withoutItems(content, action.ids)),
        selectedIds: [],
        editingId: null,
        linkingFromId: null,
      };
    case "select":
      return select(state, action.changes);
    case "select-only":
      return { ...state, selectedIds: action.ids };
    case "start-linking":
      return { ...state, linkingFromId: action.from };
    case "stop-linking":
      return { ...state, linkingFromId: null };
    case "undo":
      return timeTravel(state, past.at(-1), {
        past: past.slice(0, -1),
        future: [content, ...future],
      });
    case "redo":
      return timeTravel(state, future[0], {
        past: [...past, content],
        future: future.slice(1),
      });
  }
}
