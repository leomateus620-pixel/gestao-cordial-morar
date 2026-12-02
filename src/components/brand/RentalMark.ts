import { createLucideIcon } from "lucide-react";

/** Casa e chave, com a mesma grade de 24 px dos ícones da navegação. */
export const RentalMark = createLucideIcon("RentalMark", [
  ["path", { d: "m2.5 10 8-7 8 7M5 8v10a2 2 0 0 0 2 2h3", key: "casa" }],
  ["circle", { cx: "17.5", cy: "13.5", r: "3.5", key: "argola" }],
  ["path", { d: "m15 16-5 5v1h3v-2h2v-2l1.5-1.5", key: "chave" }],
]);
