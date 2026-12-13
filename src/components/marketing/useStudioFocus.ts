import { useLayoutEffect, useRef, useState, type RefObject } from "react";

/** Focus the new step in the commit that renders it. A later animation frame could
 * steal focus from a field the user has already started editing in WebKit. */
export function useStudioFocus(root: RefObject<HTMLDivElement | null>, working: boolean) {
  const [request, setRequest] = useState<{ path?: string }>();
  const handled = useRef<typeof request>(undefined);
  useLayoutEffect(() => {
    if (!request || request === handled.current || working) return;
    const frame = root.current;
    if (!frame) return;
    handled.current = request;
    const key = request.path && CSS.escape(request.path);
    frame.scrollTop = 0;
    const group = key && frame.querySelector<HTMLElement>(`[data-field="${key}"]`);
    const field = key && frame.querySelector<HTMLElement>(`[name="${key}"]:not(:disabled)`);
    const target =
      field ||
      (group &&
        group.querySelector<HTMLElement>(
          "input:not(:disabled):not([type=file]),button:not(:disabled),select:not(:disabled),textarea:not(:disabled)",
        )) ||
      group ||
      frame.querySelector<HTMLElement>(".studio-body");
    target?.focus({ preventScroll: true });
    if (key) target?.scrollIntoView({ block: "center" });
  }, [request, root, working]);
  return (path?: string) => setRequest({ path });
}
