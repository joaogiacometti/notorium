"use client";

import "@xyflow/react/dist/base.css";

import {
  Background,
  ConnectionMode,
  type EdgeChangeset,
  MarkerType,
  type NodeChangeset,
  type OnConnectEnd,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  SelectionMode,
  useReactFlow,
} from "@xyflow/react";
import {
  type MouseEvent,
  useEffect,
  useEffectEvent,
  useReducer,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import {
  EmptyMapPrompt,
  FIT_VIEW,
  LinkingPrompt,
  MapDock,
  SelectionToolbar,
  viewGlide,
} from "@/components/concept-maps/concept-map-controls";
import {
  CONCEPT_BOX,
  freeSpot,
  linkedSpot,
  type Side,
} from "@/components/concept-maps/concept-map-geometry";
import {
  ConceptMapEditingContext,
  type ConceptNode,
  ConceptNodeBox,
  type LinkEdge,
  LinkEdgeLine,
} from "@/components/concept-maps/concept-map-items";
import {
  type ConceptMapAction,
  conceptMapReducer,
  createConceptMapState,
  withoutBlankConcepts,
} from "@/components/concept-maps/concept-map-state";
import {
  type MapTool,
  useConceptMapShortcuts,
} from "@/components/concept-maps/use-concept-map-shortcuts";
import { useMediaQuery } from "@/components/reader/use-media-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  type ConceptMapContent,
  conceptLinkText,
} from "@/features/concept-maps/contract";
import { LIMITS } from "@/lib/config/limits";
import { runViewMotion } from "@/lib/ui/view-motion";

const NODE_TYPES = { concept: ConceptNodeBox };
const EDGE_TYPES = { link: LinkEdgeLine };
// A concept's position is its center, so it stays put as its text grows.
const NODE_ORIGIN: [number, number] = [0.5, 0.5];
// With the select tool, the middle and right buttons still move the canvas.
const PAN_BUTTONS = [1, 2];
const ADD_TO_SELECTION_KEYS = ["Shift", "Meta", "Control"];

const ARIA_LABELS = {
  "node.a11yDescription.default":
    "Press Enter to select a concept, and Enter again to edit it. Once selected, arrow keys move it, Alt and an arrow key adds a linked concept that way, Delete removes it and Escape deselects it.",
};

interface ConceptMapEditorProps {
  initialContent: ConceptMapContent;
  /** Receives the map after every change, without concepts left unnamed. */
  onChange: (content: ConceptMapContent) => void;
}

/**
 * The canvas a concept map is drawn on: concepts as boxes, links as arrows
 * with words on them. Reads `initialContent` once, then owns the map.
 *
 * @example <ConceptMapEditor key={map.id} initialContent={map.content} onChange={setContent} />
 */
export function ConceptMapEditor(props: Readonly<ConceptMapEditorProps>) {
  return (
    <ReactFlowProvider>
      <TooltipProvider>
        <ConceptMapCanvas {...props} />
      </TooltipProvider>
    </ReactFlowProvider>
  );
}

function ConceptMapCanvas({
  initialContent,
  onChange,
}: Readonly<ConceptMapEditorProps>) {
  const [state, applyAction] = useReducer(
    conceptMapReducer,
    initialContent,
    createConceptMapState,
  );
  const [sizes, setSizes] = useState<
    Record<string, { width: number; height: number }>
  >({});
  const [pickedTool, setTool] = useState<MapTool | null>(null);
  const [isDrawingBox, setIsDrawingBox] = useState(false);
  // A finger is expected to move the canvas; a mouse has its wheel for that.
  const isTouch = useMediaQuery("(pointer: coarse)");
  const tool = pickedTool ?? (isTouch ? "hand" : "select");
  const canvas = useRef<HTMLDivElement>(null);
  const focusAfterEditing = useRef<string | null>(null);
  const flow = useReactFlow<ConceptNode, LinkEdge>();
  const { content, selectedIds, editingId, linkingFromId } = state;
  const { concepts, links } = content;
  const selected = new Set(selectedIds);
  // While linking, the canvas moves so any concept can be reached.
  const canDrawBox = tool === "select" && !linkingFromId;

  function dispatch(action: ConceptMapAction) {
    // These can change the map anywhere, so the old one fades into the new.
    if (["remove", "undo", "redo"].includes(action.type)) {
      runViewMotion("map-step", action.type, () => applyAction(action));
    } else applyAction(action);
  }

  const reportChange = useEffectEvent(onChange);
  useEffect(() => reportChange(withoutBlankConcepts(content)), [content]);

  // Enter and Esc hand the keyboard back to what was being edited.
  useEffect(() => {
    const id = focusAfterEditing.current;
    if (editingId || !id) return;
    focusAfterEditing.current = null;
    canvas.current
      ?.querySelector<HTMLElement>(
        `.react-flow__node[data-id="${id}"], [data-map-item="${id}"]`,
      )
      ?.focus({ preventScroll: true });
  }, [editingId]);

  const nodes: ConceptNode[] = concepts.map((concept) => ({
    id: concept.id,
    type: "concept",
    className:
      "rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    position: { x: concept.x, y: concept.y },
    data: concept,
    selected: selected.has(concept.id),
    measured: sizes[concept.id],
    // A concept being named shows before it is measured, so its field can take
    // focus. The rest wait, so the first view fits their real sizes.
    ...(concept.text
      ? {}
      : {
          initialWidth: CONCEPT_BOX.width,
          initialHeight: CONCEPT_BOX.height,
        }),
    ariaLabel: concept.text || "New concept",
  }));
  const textById = new Map(concepts.map(({ id, text }) => [id, text]));
  const directions = new Set(links.map(({ from, to }) => `${from} ${to}`));
  const edges: LinkEdge[] = links.map((link) => ({
    id: link.id,
    type: "link",
    source: link.from,
    target: link.to,
    className: "cursor-pointer",
    selected: selected.has(link.id),
    // Else a box around concepts would also select every link they have.
    selectable: false,
    markerEnd: {
      type: MarkerType.ArrowClosed,
      width: 18,
      height: 18,
      color: selected.has(link.id)
        ? "var(--primary)"
        : "var(--muted-foreground)",
    },
    data: {
      link,
      description: conceptLinkText(link, textById),
      isBowed: directions.has(`${link.to} ${link.from}`),
    },
  }));

  function hasRoom(kind: "concepts" | "links"): boolean {
    const max =
      kind === "concepts"
        ? LIMITS.conceptsPerMapMax
        : LIMITS.conceptLinksPerMapMax;
    if (content[kind].length < max) return true;
    toast.error(`A map can hold up to ${max} ${kind}.`);
    return false;
  }

  function addConcept(spot: { x: number; y: number }, linkFrom?: string) {
    if (!hasRoom("concepts") || (linkFrom && !hasRoom("links"))) return;
    dispatch({
      type: "add-concept",
      id: crypto.randomUUID(),
      ...spot,
      link: linkFrom ? { id: crypto.randomUUID(), from: linkFrom } : undefined,
    });
  }

  function addConceptInView() {
    const view = canvas.current?.getBoundingClientRect();
    if (!view) return;
    const middle = flow.screenToFlowPosition({
      x: view.left + view.width / 2,
      y: view.top + view.height / 2,
    });
    showSpot(freeSpot(concepts, middle));
  }

  function grow(fromId: string, side: Side) {
    const from = concepts.find((concept) => concept.id === fromId);
    if (from) showSpot(linkedSpot(concepts, from, side), fromId);
  }

  /** Adds a concept, panning there first when the spot is out of view. */
  function showSpot(spot: { x: number; y: number }, linkFrom?: string) {
    addConcept(spot, linkFrom);
    const view = canvas.current?.getBoundingClientRect();
    if (!view) return;
    const start = flow.flowToScreenPosition({
      x: spot.x - CONCEPT_BOX.width / 2,
      y: spot.y - CONCEPT_BOX.height / 2,
    });
    const end = flow.flowToScreenPosition({
      x: spot.x + CONCEPT_BOX.width / 2,
      y: spot.y + CONCEPT_BOX.height / 2,
    });
    const isInView =
      start.x >= view.left &&
      start.y >= view.top &&
      end.x <= view.right &&
      end.y <= view.bottom;
    if (isInView) return;
    void flow.setCenter(spot.x, spot.y, {
      zoom: flow.getZoom(),
      ...viewGlide(),
    });
  }

  function connect(from: string, to: string) {
    if (hasRoom("links")) {
      dispatch({ type: "connect", id: crypto.randomUUID(), from, to });
    }
  }

  function handleNodesChange(changes: NodeChangeset<ConceptNode>) {
    const measured: typeof sizes = {};
    const positions: { id: string; x: number; y: number }[] = [];
    const selections: { id: string; selected: boolean }[] = [];
    for (const change of changes) {
      if (change.type === "dimensions" && change.dimensions) {
        measured[change.id] = change.dimensions;
      } else if (change.type === "position" && change.position) {
        positions.push({ id: change.id, ...change.position });
      } else if (change.type === "select") {
        selections.push(change);
      }
    }
    if (Object.keys(measured).length > 0) {
      setSizes((current) => ({ ...current, ...measured }));
    }
    if (positions.length > 0) dispatch({ type: "move", positions });
    // Click or Enter on a concept picks it as the other end of the link.
    const picked = selections.find(
      (change) => change.selected && change.id !== linkingFromId,
    );
    if (linkingFromId && picked) connect(linkingFromId, picked.id);
    else if (selections.length > 0) {
      dispatch({ type: "select", changes: selections });
    }
  }

  function handleEdgesChange(changes: EdgeChangeset<LinkEdge>) {
    const selections = [...changes].filter(
      (change) => change.type === "select",
    );
    if (selections.length > 0) {
      dispatch({ type: "select", changes: selections });
    }
  }

  // A link dropped anywhere on a concept joins it; dropped on the canvas, it
  // brings a new concept along.
  const handleConnectEnd: OnConnectEnd = (event, connection) => {
    if (!connection.fromNode) return;
    const from = connection.fromNode.id;
    const { clientX, clientY } =
      "changedTouches" in event ? event.changedTouches[0] : event;
    const dropped = document.elementFromPoint(clientX, clientY);
    const to =
      connection.toNode?.id ??
      dropped?.closest<HTMLElement>(".react-flow__node")?.dataset.id;
    if (to) connect(from, to);
    else if (dropped?.closest(".react-flow__pane")) {
      addConcept(flow.screenToFlowPosition({ x: clientX, y: clientY }), from);
    }
  };

  function handleDoubleClick(event: MouseEvent) {
    if (!(event.target instanceof Element)) return;
    // Concepts and links sit inside the pane, so only the pane itself is empty.
    if (event.target.matches(".react-flow__pane")) {
      addConcept(
        flow.screenToFlowPosition({ x: event.clientX, y: event.clientY }),
      );
    }
  }

  useConceptMapShortcuts(canvas, state, dispatch, grow, setTool);

  return (
    <ConceptMapEditingContext
      value={{
        editingId,
        isLinking: linkingFromId !== null,
        hasOneSelected: selectedIds.length === 1,
        openLink: ({ id, label }) =>
          dispatch(
            selected.has(id) || !label
              ? { type: "edit", id }
              : { type: "select-only", ids: [id] },
          ),
        grow,
        commitText: (id, text, finishedByKey) => {
          if (finishedByKey) focusAfterEditing.current = id;
          dispatch({ type: "commit-text", id, text });
        },
      }}
    >
      <ReactFlow
        ref={canvas}
        aria-label="Concept map"
        data-concept-map=""
        className="[--xy-background-color:transparent] [--xy-background-pattern-dots-color:var(--border)] [--xy-connectionline-stroke:var(--primary)] [--xy-edge-stroke-selected:var(--primary)] [--xy-edge-stroke-width:1.5] [--xy-edge-stroke:var(--muted-foreground)] [--xy-selection-background-color:color-mix(in_oklab,var(--primary)_10%,transparent)] [--xy-selection-border:1px_solid_var(--primary)]"
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        onNodesChange={handleNodesChange}
        onEdgesChange={handleEdgesChange}
        onNodeDragStart={() => dispatch({ type: "start-move" })}
        onNodeDoubleClick={(_event, node) =>
          dispatch({ type: "edit", id: node.id })
        }
        onEdgeClick={(_event, edge) =>
          dispatch({ type: "select-only", ids: [edge.id] })
        }
        onEdgeDoubleClick={(_event, edge) =>
          dispatch({ type: "edit", id: edge.id })
        }
        onDoubleClick={handleDoubleClick}
        onConnectEnd={handleConnectEnd}
        onSelectionStart={() => setIsDrawingBox(true)}
        onSelectionEnd={() => setIsDrawingBox(false)}
        selectionOnDrag={canDrawBox}
        // Any panning at all would keep a finger from drawing a box.
        panOnDrag={canDrawBox ? !isTouch && PAN_BUTTONS : true}
        panOnScroll={canDrawBox}
        selectionMode={SelectionMode.Partial}
        multiSelectionKeyCode={ADD_TO_SELECTION_KEYS}
        onPaneClick={() => dispatch({ type: "stop-linking" })}
        ariaLabelConfig={ARIA_LABELS}
        nodeOrigin={NODE_ORIGIN}
        connectionMode={ConnectionMode.Loose}
        connectOnClick={false}
        // A tap that wobbles still counts as a click on the plus.
        connectionDragThreshold={6}
        // The words on a link are its tab stop.
        edgesFocusable={false}
        deleteKeyCode={null}
        // A raised line would cross out its own words.
        elevateEdgesOnSelect={false}
        zoomOnDoubleClick={false}
        minZoom={0.2}
        fitView
        fitViewOptions={FIT_VIEW}
      >
        <Background />
        {concepts.length === 0 ? (
          <EmptyMapPrompt onAdd={addConceptInView} />
        ) : null}
        <Panel
          position="bottom-center"
          className="flex flex-col items-center gap-2"
        >
          {selectedIds.length > 0 &&
          !editingId &&
          !linkingFromId &&
          !isDrawingBox ? (
            <SelectionToolbar state={state} dispatch={dispatch} />
          ) : null}
          {linkingFromId ? (
            <LinkingPrompt dispatch={dispatch} />
          ) : (
            <MapDock
              state={state}
              dispatch={dispatch}
              tool={tool}
              onToolChange={setTool}
              onAdd={addConceptInView}
            />
          )}
        </Panel>
      </ReactFlow>
    </ConceptMapEditingContext>
  );
}
