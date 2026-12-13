import { useEffect, useCallback, useRef, useState, type PointerEvent, type RefObject } from "react";
import { toast } from "sonner";
import { ACTIVE_PIPELINE_STAGES, type Atendimento, type PipelineStage } from "@/types/atendimento";

type Drag = {
  item: Atendimento;
  startX: number;
  startY: number;
  x: number;
  y: number;
  handle: HTMLButtonElement;
  pointerId: number;
  railX: number;
  scrolls: Map<Element, number>;
  frame: number;
  active: boolean;
};
type Options = {
  items: Atendimento[];
  rail: RefObject<HTMLDivElement | null>;
  move: (id: string, stage: PipelineStage) => Promise<void> | void;
  open: (item: Atendimento) => void;
};
function edgeSpeed(pointer: number, min: number, max: number) {
  const inset = 48;
  return pointer < min + inset
    ? -Math.min(14, (min + inset - pointer) / 3)
    : pointer > max - inset
      ? Math.min(14, (pointer - max + inset) / 3)
      : 0;
}
export function useStageDrag({ rail, items, move, open }: Options) {
  const drag = useRef<Drag | null>(null);
  const [source, setSource] = useState<string | null>(null);
  const [target, setTarget] = useState<PipelineStage | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  function destination(d: Drag) {
    const el = document.elementFromPoint(d.x, d.y)?.closest<HTMLElement>("[data-drop-stage]");
    const stage = el?.dataset.dropStage as PipelineStage;
    return el &&
      rail.current?.contains(el) &&
      ACTIVE_PIPELINE_STAGES.includes(stage) &&
      stage !== d.item.pipelineStage
      ? stage
      : null;
  }
  function tick() {
    const d = drag.current;
    const board = rail.current;
    if (!d || !d.active || !board) return;
    d.frame = 0;
    const box = board.getBoundingClientRect();
    const column = document
      .elementFromPoint(d.x, d.y)
      ?.closest("[data-drop-stage]")
      ?.querySelector(".att-stack");
    const bounds = column?.getBoundingClientRect();
    const dx = d.y > box.top && d.y < box.bottom ? edgeSpeed(d.x, box.left, box.right) : 0;
    const dy = bounds ? edgeSpeed(d.y, bounds.top, Math.min(innerHeight, bounds.bottom)) : 0;
    const left = board.scrollLeft;
    const top = column?.scrollTop;
    setTarget(destination(d));
    if (dx) board.scrollLeft += dx;
    if (column && dy) column.scrollTop += dy;
    // Keep the frame loop only while edge scrolling actually advances.
    if (board.scrollLeft !== left || column?.scrollTop !== top)
      d.frame = requestAnimationFrame(tick);
  }
  const restore = useCallback(
    (d: Drag) => {
      if (rail.current) rail.current.scrollLeft = d.railX;
      d.scrolls.forEach((top, el) => {
        el.scrollTop = top;
      });
      if (d.handle.isConnected) d.handle.focus({ preventScroll: true });
    },
    [rail],
  );
  const stop = useCallback(
    (cancel = true) => {
      const d = drag.current;
      if (!d) return;
      cancelAnimationFrame(d.frame);
      drag.current = null;
      setSource(null);
      setTarget(null);
      if (cancel && d.active) restore(d);
    },
    [restore],
  );
  useEffect(() => {
    const cancel = () => stop();
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") cancel();
    }
    window.addEventListener("keydown", escape);
    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("keydown", escape);
      window.removeEventListener("blur", cancel);
      if (drag.current) cancelAnimationFrame(drag.current.frame);
    };
  }, [stop]);
  // Delegate once to the rail. Updating the drop position must not pass a new
  // callback or React element to every visible card on every pointer move.
  const bind = {
    onPointerDown(e: PointerEvent<HTMLDivElement>) {
      if (!e.isPrimary || e.button !== 0 || !rail.current || drag.current || saving) return;
      const handle = (e.target as Element).closest<HTMLButtonElement>("button.att-grip");
      if (!handle || handle.disabled || !rail.current.contains(handle)) return;
      const id = handle.closest<HTMLElement>("[data-attendance-card]")?.dataset.attendanceCard;
      const item = items.find((row) => row.id === id);
      if (!item) return;
      handle.setPointerCapture(e.pointerId);
      handle.focus({ preventScroll: true });
      drag.current = {
        item,
        handle,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        x: e.clientX,
        y: e.clientY,
        frame: 0,
        active: false,
        railX: rail.current.scrollLeft,
        scrolls: new Map(
          [...rail.current.querySelectorAll(".att-stack")].map((el) => [el, el.scrollTop]),
        ),
      };
    },
    onPointerMove(e: PointerEvent<HTMLDivElement>) {
      const d = drag.current;
      if (!d || d.pointerId !== e.pointerId) return;
      d.x = e.clientX;
      d.y = e.clientY;
      if (!d.active && Math.hypot(d.x - d.startX, d.y - d.startY) > 6) {
        d.active = true;
        setSource(d.item.id);
      }
      if (d.active && !d.frame) d.frame = requestAnimationFrame(tick);
    },
    onPointerUp(e: PointerEvent<HTMLDivElement>) {
      const d = drag.current;
      if (!d || d.pointerId !== e.pointerId) return;
      const { item } = d;
      if (!d.active) {
        stop();
        return;
      }
      d.x = e.clientX;
      d.y = e.clientY;
      const to = destination(d);
      stop(!to || to === "visita" || to === "fechamento");
      if (!to) return;
      // Visita opens the existing planning dialog. Closing requires the confirmations in the record.
      if (to === "fechamento") {
        open(item);
        return;
      }
      setSaving(item.id);
      Promise.resolve()
        .then(() => move(item.id, to))
        .catch((error) => {
          restore(d);
          toast.error(
            error instanceof Error ? error.message : "Não foi possível mover o atendimento.",
          );
        })
        .finally(() => setSaving(null));
    },
    onPointerCancel(e: PointerEvent<HTMLDivElement>) {
      if (e.pointerId === drag.current?.pointerId) stop();
    },
    onLostPointerCapture(e: PointerEvent<HTMLDivElement>) {
      if (e.pointerId === drag.current?.pointerId) stop();
    },
  };
  return { bind, source, target, saving };
}
