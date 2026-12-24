"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};

/**
 * The one-time code from an email link. It is read in the browser, so it
 * never slows down the page. `undefined` while the page is still loading.
 */
export function useToken() {
  return useSyncExternalStore(
    never,
    () => new URLSearchParams(window.location.search).get("token") ?? "",
    () => undefined,
  );
}
