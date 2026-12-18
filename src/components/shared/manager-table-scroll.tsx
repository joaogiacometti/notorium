"use client";

import {
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useLayoutEffect,
  useRef,
} from "react";

type Position = { href: string; tableTop: number; pageTop: number } | null;
const TablePosition = createContext<RefObject<Position> | null>(null);

/** The list and its detail pages share one position until we leave the section. */
export function ManagerTableScrollProvider({
  children,
}: Readonly<{ children: ReactNode }>) {
  const position = useRef<Position>(null);
  return (
    <TablePosition.Provider value={position}>{children}</TablePosition.Provider>
  );
}

export function useManagerTableScroll(
  href: string | undefined,
  loading: boolean,
) {
  const position = useContext(TablePosition);
  const container = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = container.current;
    if (!position || !element || !href || loading) return;
    // On short screens FeaturePageShell scrolls around the table as well.
    const page = element.closest("main");
    const saved = position.current?.href === href ? position.current : null;
    element.scrollTop = saved?.tableTop ?? 0;
    if (page) page.scrollTop = saved?.pageTop ?? 0;
    return () => {
      position.current = {
        href,
        tableTop: element.scrollTop,
        pageTop: page?.scrollTop ?? 0,
      };
    };
  }, [position, href, loading]);
  return container;
}
