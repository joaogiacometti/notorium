// @vitest-environment jsdom

import { describe, expect, it } from "vitest";
import {
  isEditableTarget,
  isReaderControl,
} from "@/lib/shortcuts/event-target";

describe("isEditableTarget", () => {
  it("recognizes fields inside a frame, such as a book's chapter", () => {
    const frame = document.createElement("iframe");
    document.body.append(frame);
    try {
      const frameDocument = frame.contentDocument;
      if (!frameDocument) throw new Error("Expected a frame document");
      const field = frameDocument.createElement("input");
      frameDocument.body.append(field);

      expect(isEditableTarget(field)).toBe(true);
      expect(isEditableTarget(frameDocument.body)).toBe(false);
    } finally {
      frame.remove();
    }
  });

  it("treats form controls and contenteditable hosts as editable", () => {
    const editingHost = document.createElement("div");
    editingHost.setAttribute("contenteditable", "true");

    expect(isEditableTarget(document.createElement("input"))).toBe(true);
    expect(isEditableTarget(document.createElement("textarea"))).toBe(true);
    expect(isEditableTarget(document.createElement("select"))).toBe(true);
    expect(isEditableTarget(editingHost)).toBe(true);
  });

  it("treats elements and text nodes inside an editing host as editable", () => {
    const editingHost = document.createElement("div");
    editingHost.setAttribute("contenteditable", "true");
    const nestedSpan = document.createElement("span");
    const nestedText = document.createTextNode("label");
    nestedSpan.append(nestedText);
    editingHost.append(nestedSpan);

    expect(isEditableTarget(nestedSpan)).toBe(true);
    expect(isEditableTarget(nestedText)).toBe(true);
  });

  it("keeps a read-only node view inside an editor editable", () => {
    const editingHost = document.createElement("div");
    editingHost.setAttribute("contenteditable", "true");
    const nodeView = document.createElement("figure");
    nodeView.setAttribute("contenteditable", "false");
    editingHost.append(nodeView);

    expect(isEditableTarget(nodeView)).toBe(true);
  });

  it.each(["false", "FALSE"])(
    'treats read-only rich text (contenteditable="%s") as not a field',
    (value) => {
      const readOnlyHost = document.createElement("div");
      readOnlyHost.setAttribute("contenteditable", value);
      const text = document.createElement("p");
      readOnlyHost.append(text);

      expect(isEditableTarget(text)).toBe(false);
      expect(isReaderControl(text)).toBe(false);
    },
  );

  it("treats plain elements and null as not editable", () => {
    expect(isEditableTarget(document.createElement("div"))).toBe(false);
    expect(isEditableTarget(null)).toBe(false);
  });
});
