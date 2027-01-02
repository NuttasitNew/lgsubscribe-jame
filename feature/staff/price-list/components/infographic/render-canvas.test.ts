import { afterEach, describe, expect, it, vi } from "vitest";
import { drawUntilStable } from "./render-canvas";

/** Canvas stand-in whose every pixel is `value`. */
function fakeCanvas(value: number) {
  return { width: 80, height: 80, value } as unknown as HTMLCanvasElement;
}

function stubDocument() {
  vi.stubGlobal("document", {
    createElement: () => {
      let drawn = 0;
      return {
        getContext: () => ({
          drawImage: (source: { value: number }) => {
            drawn = source.value;
          },
          getImageData: () => ({ data: new Uint8ClampedArray([drawn]) }),
        }),
      };
    },
  });
}

async function run(values: number[]) {
  stubDocument();
  const draw = vi.fn(async () => fakeCanvas(values[Math.min(draw.mock.calls.length, values.length) - 1]));
  const canvas = (await drawUntilStable(draw)) as unknown as { value: number };
  return { value: canvas.value, passes: draw.mock.calls.length };
}

describe("drawUntilStable", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("skips a first pass without the logo", async () => {
    expect(await run([0, 1])).toEqual({ value: 1, passes: 3 });
  });
  it("does not settle on two early passes that both miss the logo", async () => {
    expect(await run([0, 0, 1])).toEqual({ value: 1, passes: 4 });
  });
  it("stops at the pass limit when the picture never settles", async () => {
    expect(await run([0, 1, 2, 3, 4, 5, 6, 7])).toEqual({ value: 5, passes: 6 });
  });
});
