// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";
import { bindRunway } from "./gestures";
import { pixelsPerPlace, runwayLayout } from "./place";
import { createRunway, type Runway } from "./runway";

const layout = runwayLayout({ width: 1440, height: 900 }), one = pixelsPerPlace(layout);
let el: HTMLElement, runway: Runway, now = 0, off: () => void;
const hit = vi.fn((x: number) => (x > 70 ? 1 : x > 40 ? 0 : null)), onFront = vi.fn();
beforeEach(() => {
  off?.(); hit.mockClear(); onFront.mockClear(); now = 0;
  document.body.innerHTML = "<div><button>x</button></div>"; el = document.body.firstElementChild as HTMLElement;
  el.getBoundingClientRect = () => new DOMRect(0, 0, 100, 100);
  runway = createRunway({ layout, clock: { now: () => now, request: () => 1, cancel: () => undefined } });
  off = bindRunway(el, runway, { hit, onFront });
});
const fire = (type: string, x: number, y: number, target: Element = el) => {
  const e = new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, isPrimary: true, button: 0 });
  Object.defineProperty(e, "timeStamp", { value: (now += 100) }); target.dispatchEvent(e);
};
const turn = () => { let t = 0; const stop = runway.onFrame((f) => { t = f.turn; }); stop(); return t; };

it("drag follows the finger one to one, with no jump at the start", () => {
  fire("pointerdown", 50, 50); fire("pointermove", 42, 50); expect(turn()).toBe(0);
  fire("pointermove", 42 - one / 2, 50); expect(turn()).toBeCloseTo(0.5, 12); fire("pointermove", 42 + one / 5, 90); expect(turn()).toBeCloseTo(-0.2, 12);
});
it("leaves vertical scrolling to the page", () => {
  expect(el.style.touchAction).toBe("pan-y");
  fire("pointerdown", 50, 50); fire("pointermove", 58, 90); fire("pointercancel", 58, 90); expect(turn()).toBe(0); expect(hit).not.toHaveBeenCalled(); expect(runway.state().resting).toBe(true);
});
it("a press chooses a neighbour, or opens the front one; a drag presses nothing", () => {
  fire("pointerdown", 50, 50); fire("pointerup", 50, 50); expect(onFront).toHaveBeenCalledWith(0);
  fire("pointerdown", 80, 50); fire("pointerup", 81, 50); expect(runway.state().chosen).toBe(1);
  hit.mockClear(); fire("pointerdown", 80, 50); fire("pointermove", 60, 50); fire("pointerup", 60, 50); expect(hit).not.toHaveBeenCalled();
  const click = vi.fn(); el.addEventListener("click", click); el.click(); expect(click).not.toHaveBeenCalled(); el.click(); expect(click).toHaveBeenCalledOnce();
});
it("arrow keys turn it; buttons on it keep their press", () => {
  const key = (k: string) => el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
  key("ArrowLeft"); expect(runway.state().chosen).toBe(8); expect(key("ArrowDown")).toBe(true); expect(key("ArrowRight")).toBe(false); expect(runway.state().chosen).toBe(0);
  const grab = vi.spyOn(runway, "grab"); fire("pointerdown", 50, 50, el.querySelector("button")!); expect(grab).not.toHaveBeenCalled();
});
it("lets go when it is taken away", () => { fire("pointerdown", 50, 50); fire("pointermove", 20, 50); off(); expect(el.style.touchAction).toBe(""); fire("pointermove", 0, 50); expect(turn()).toBe(0); });
