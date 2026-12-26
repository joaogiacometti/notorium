"use client";

import { PlusIcon } from "@phosphor-icons/react/ssr";
import {
  BaseEdge,
  type Edge,
  EdgeLabelRenderer,
  type EdgeProps,
  Handle,
  type Node,
  type NodeProps,
  Position,
  useConnection,
  useInternalNode,
} from "@xyflow/react";
import { createContext, useContext, useState } from "react";
import { CONCEPT_TINTS } from "@/components/concept-maps/concept-map-colors";
import {
  type Box,
  CONCEPT_BOX,
  linkLine,
  type Side,
} from "@/components/concept-maps/concept-map-geometry";
import { ConceptMapTextField } from "@/components/concept-maps/concept-map-text-field";
import type { Concept, ConceptLink } from "@/features/concept-maps/contract";
import { LIMITS } from "@/lib/config/limits";
import { cn } from "@/lib/utils";

export type ConceptNode = Node<Concept, "concept">;
export type LinkEdge = Edge<
  { link: ConceptLink; description: string; isBowed: boolean },
  "link"
>;

interface ConceptMapEditing {
  editingId: string | null;
  isLinking: boolean;
  hasOneSelected: boolean;
  /** Selects a link, or edits its words when it is selected or has none. */
  openLink: (link: ConceptLink) => void;
  /** Adds a concept linked from this one, on the given side of it. */
  grow: (fromId: string, side: Side) => void;
  commitText: (id: string, text: string, finishedByKey: boolean) => void;
}

/** What the map's concepts and links need from the editor around them. */
export const ConceptMapEditingContext = createContext<ConceptMapEditing>({
  editingId: null,
  isLinking: false,
  hasOneSelected: false,
  openLink: () => {},
  grow: () => {},
  commitText: () => {},
});

// Just outside the box, so reaching for the concept never presses a plus.
const PLUS_POSITIONS: Record<Side, string> = {
  top: "-translate-y-3.5",
  right: "translate-x-3.5",
  bottom: "translate-y-3.5",
  left: "-translate-x-3.5",
};
const SIDES = [Position.Top, Position.Right, Position.Bottom, Position.Left];

/**
 * A concept's box. Each side has a plus: a click grows a linked concept that
 * way, a drag links to another concept.
 */
export function ConceptNodeBox({
  id,
  data,
  selected,
  dragging,
}: Readonly<NodeProps<ConceptNode>>) {
  const { editingId, isLinking, hasOneSelected, grow, commitText } = useContext(
    ConceptMapEditingContext,
  );
  const isEditing = editingId === id;
  // Named as soon as it is added, so only a new concept mounts being edited.
  const [isNew] = useState(isEditing);
  const isLinkTarget = useConnection(
    ({ inProgress, fromNode }) => inProgress && fromNode.id !== id,
  );
  const canGrow = !isEditing && !isLinking && !dragging;
  return (
    <div
      className={cn(
        "group/concept max-w-60 min-w-24 rounded-lg border border-b-4 bg-card px-4 py-2.5 text-center text-sm font-semibold text-card-foreground motion-safe:transition-[box-shadow,background-color,border-color,scale,rotate]",
        isNew && "concept-pop",
        data.color && [
          CONCEPT_TINTS[data.color].tint,
          "border-(--tint) bg-[color-mix(in_oklab,var(--tint)_18%,var(--card))]",
        ],
        selected && "ring-2 ring-primary",
        dragging && "scale-103 rotate-1 shadow-md",
        (isLinking || isLinkTarget) &&
          "cursor-pointer hover:scale-103 hover:ring-2 hover:ring-primary",
      )}
    >
      {isEditing ? (
        <ConceptMapTextField
          value={data.text}
          label="Concept"
          placeholder="Name an idea"
          maxLength={LIMITS.conceptTextMax}
          onCommit={(text, byKey) => commitText(id, text, byKey)}
        />
      ) : (
        <span className="wrap-anywhere">{data.text}</span>
      )}
      {SIDES.map((side) => (
        <Handle
          key={side}
          id={side}
          type="source"
          position={side}
          isConnectable={canGrow}
          aria-hidden
          // The ::after gives touch and mouse more room to grab it.
          className={cn(
            "pointer-events-none grid size-5 place-items-center rounded-full border-2 border-background bg-primary text-primary-foreground scale-50 opacity-0 after:absolute after:-inset-2 after:rounded-full after:content-[''] motion-safe:transition-[opacity,scale] motion-safe:active:scale-90",
            PLUS_POSITIONS[side],
            canGrow &&
              "group-hover/concept:pointer-events-auto group-hover/concept:scale-100 group-hover/concept:opacity-100",
            canGrow &&
              selected &&
              hasOneSelected &&
              "pointer-events-auto scale-100 opacity-100",
          )}
          onClick={(event) => {
            event.stopPropagation();
            if (canGrow) grow(id, side);
          }}
        >
          <PlusIcon
            aria-hidden
            weight="bold"
            className="pointer-events-none size-3"
          />
        </Handle>
      ))}
    </div>
  );
}

function useConceptBox(id: string): Box | null {
  const node = useInternalNode(id);
  return node
    ? {
        ...node.internals.positionAbsolute,
        width: node.measured.width ?? CONCEPT_BOX.width,
        height: node.measured.height ?? CONCEPT_BOX.height,
      }
    : null;
}

/** A link's arrow and the words on it, which say how the two ideas relate. */
export function LinkEdgeLine({
  id,
  source,
  target,
  data,
  selected,
  markerEnd,
}: Readonly<EdgeProps<LinkEdge>>) {
  const { editingId, openLink, commitText } = useContext(
    ConceptMapEditingContext,
  );
  // Its words, or the concept it brings along, are being typed when it is added.
  const [isNew] = useState(editingId === id || editingId === target);
  const from = useConceptBox(source);
  const to = useConceptBox(target);
  if (!from || !to || !data) return null;

  const { path, label } = linkLine(from, to, data.isBowed);
  const words = data.link.label;
  return (
    <>
      <BaseEdge
        path={path}
        // Measured as one unit, so any link can draw itself in.
        pathLength={isNew ? 1 : undefined}
        className={cn(
          "motion-safe:transition-[stroke]",
          isNew && "concept-link-draw",
        )}
        markerEnd={markerEnd}
        interactionWidth={24}
      />
      <EdgeLabelRenderer>
        <div
          className="nodrag nopan pointer-events-auto absolute max-w-48 rounded-md bg-background"
          style={{
            transform: `translate(-50%, -50%) translate(${label.x}px, ${label.y}px)`,
          }}
        >
          {editingId === id ? (
            <div className="rounded-md px-2 py-1 ring-2 ring-ring motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-150">
              <ConceptMapTextField
                value={words}
                label="Words on the link"
                placeholder="causes, is part of…"
                maxLength={LIMITS.conceptLinkLabelMax}
                onCommit={(text, byKey) => commitText(id, text, byKey)}
              />
            </div>
          ) : (
            <button
              type="button"
              data-map-item={id}
              aria-label={`Link: ${data.description}`}
              aria-pressed={selected}
              onClick={() => openLink(data.link)}
              className={cn(
                "min-h-6 min-w-6 rounded-md px-2 py-0.5 text-sm text-muted-foreground outline-none wrap-anywhere motion-safe:transition-[color,background-color,box-shadow] hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring",
                !words &&
                  "border border-dashed border-muted-foreground/70 text-xs",
                selected && "text-foreground ring-2 ring-primary",
              )}
            >
              {words || "Add words"}
            </button>
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}
