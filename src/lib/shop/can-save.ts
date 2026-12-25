import type { Shop } from "./shop";

/** Why this person can only look at the shop's settings, if so. */
export const cantSave = ({ isOwner, canChange }: Pick<Shop, "isOwner" | "canChange">) =>
  !isOwner
    ? "You can look, but only the shop owner can change this."
    : !canChange
      ? "Your shop is locked. You can look, but not change this."
      : undefined;
