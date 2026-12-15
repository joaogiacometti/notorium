"use client";

import { createContext } from "react";

/** The shell owns the count, including the user's daily new-card allowance. */
export const DueCountContext = createContext(0);
