import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, expect, it, vi } from "vitest";
import {
  FEATURED_PHOTO_INTERVAL,
  useFeaturedAutoplay,
} from "../../src/components/cordial-site/useFeaturedAutoplay";

function setup() {
  let observe: IntersectionObserverCallback;
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: IntersectionObserverCallback) {
        observe = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  const preferences = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal("matchMedia", () => preferences);
  const advance = vi.fn(async (_direction: number, _current: () => boolean) => {});
  vi.useFakeTimers();
  function Card() {
    const root = useRef<HTMLDivElement>(null);
    const player = useFeaturedAutoplay(root, true, 1, advance);
    return (
      <div ref={root} data-testid="media">
        {player.available && (
          <button onClick={player.toggle}>{player.paused ? "Retomar" : "Pausar"}</button>
        )}
      </div>
    );
  }
  const view = render(<Card />);
  const root = view.getByTestId("media");
  return {
    view,
    root,
    advance,
    preferences,
    intersect: (visible: boolean) =>
      act(() => {
        observe(
          [
            {
              isIntersecting: visible,
              intersectionRatio: visible ? 0.9 : 0,
            } as IntersectionObserverEntry,
          ],
          {} as IntersectionObserver,
        );
      }),
  };
}
const time = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(FEATURED_PHOTO_INTERVAL + 800);
  });
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("advances only while visible and respects pause, page interaction and reduced motion", async () => {
  const { root, view, advance, preferences, intersect } = setup();
  await time();
  expect(advance).not.toHaveBeenCalled();
  intersect(true);
  await time();
  expect(advance).toHaveBeenCalledTimes(1);
  act(() => root.dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" })));
  await time();
  expect(advance).toHaveBeenCalledTimes(1);
  act(() => root.dispatchEvent(new PointerEvent("pointerleave", { pointerType: "mouse" })));
  fireEvent.click(view.getByRole("button", { name: "Pausar" }));
  await time();
  expect(advance).toHaveBeenCalledTimes(1);
  fireEvent.click(view.getByRole("button", { name: "Retomar" }));
  intersect(true);
  await time();
  expect(advance).toHaveBeenCalledTimes(2);
  act(() => {
    preferences.matches = true;
    preferences.dispatchEvent(new Event("change"));
  });
  expect(view.queryByRole("button", { name: "Pausar" })).toBeNull();
  await time();
  expect(advance).toHaveBeenCalledTimes(2);
});

it("withdraws permission for a decoded photo to replace the image when the card leaves the viewport", async () => {
  const { advance, intersect } = setup();
  let mayChange: (() => boolean) | undefined;
  advance.mockImplementation(async (_direction, current) => {
    mayChange = current;
  });
  intersect(true);
  await time();
  expect(mayChange?.()).toBe(true);
  intersect(false);
  expect(mayChange?.()).toBe(false);
  await time();
  expect(advance).toHaveBeenCalledTimes(1);
});
