"use client";

import { useEffect } from "react";
import { clearSent } from "./kept";

/** On the page a sent form lands on: what was typed is saved now, so the kept copy goes. */
export function ClearSent() {
  useEffect(clearSent, []);
  return null;
}
