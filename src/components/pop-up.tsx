import { useLayoutEffect, useRef } from "react";

/**
 * For a <dialog>. An open one freezes everything behind it, so it must close when
 * its page is left, also with the Back button. Pages stay in memory after that.
 */
export function usePopUp({ openNow = false } = {}) {
  const box = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = box.current;
    if (openNow) dialog?.showModal();
    return () => dialog?.close();
  }, [openNow]);
  return box;
}
