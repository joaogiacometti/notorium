import { HouseIcon } from "@phosphor-icons/react/ssr";
import { CONCEPT_ICONS } from "@/components/shared/concept-icons";
import type { IconComponent } from "@/components/shared/icon-component";
import { getReviewSessionHref } from "@/lib/navigation/detail-page-back-link";

interface SidebarSection {
  href: string;
  label: string;
  icon: IconComponent;
  /** Current only on `href` itself, not on the pages under it. */
  exact: boolean;
  /** Shows the count of due cards. */
  review: boolean;
  /** Words besides the label that find its "Go to" command in search. */
  keywords: string[];
}

/**
 * The global sections, shared by the full sidebar, the collapsed rail, and
 * search's "Go to" commands. Review starts a session over every folder;
 * folder badges scope one.
 */
export const sidebarSections: SidebarSection[] = [
  {
    href: "/home",
    label: "Home",
    icon: HouseIcon,
    exact: true,
    review: false,
    keywords: ["dashboard"],
  },
  {
    href: getReviewSessionHref(),
    label: "Review",
    icon: CONCEPT_ICONS.review,
    exact: true,
    review: true,
    keywords: ["start", "study", "practice", "due"],
  },
  {
    href: "/flashcards",
    label: "Flashcards",
    icon: CONCEPT_ICONS.flashcards,
    exact: false,
    review: false,
    keywords: ["cards"],
  },
];
