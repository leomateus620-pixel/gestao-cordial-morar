import { StrictMode, startTransition } from "react";
import { hydrateRoot } from "react-dom/client";
import { StartClient } from "@tanstack/react-start/client";

export function hydrate() {
  startTransition(() => {
    hydrateRoot(
      import.meta.env.PROD && document.documentElement.hasAttribute("data-public-site")
        ? document.documentElement
        : document,
      <StrictMode>
        <StartClient />
      </StrictMode>,
    );
  });
}
