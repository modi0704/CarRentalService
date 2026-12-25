"use client";

import { buttonStyle } from "@/components/button";

/** A normal link, because this is a file and not a page. */
export const Download = ({ look = "main" }: { look?: "main" | "second" }) => (
  <a href="/dashboard/more/data/file" download className={buttonStyle(look, "w-full sm:w-auto")}>
    Download my data
  </a>
);
