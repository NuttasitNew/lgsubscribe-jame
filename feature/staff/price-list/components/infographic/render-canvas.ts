const MIN_WEBKIT_PASSES = 3;
const MAX_WEBKIT_PASSES = 6;

/** Every iPhone/iPad browser (Safari, Chrome, LINE) and Safari on Mac. */
function isWebKit() {
  return navigator.vendor.startsWith("Apple");
}

function fingerprint(source: HTMLCanvasElement) {
  const small = document.createElement("canvas");
  small.width = Math.max(1, Math.round(source.width / 8));
  small.height = Math.max(1, Math.round(source.height / 8));
  const context = small.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(source, 0, 0, small.width, small.height);
  return context.getImageData(0, 0, small.width, small.height).data;
}

function samePixels(a: Uint8ClampedArray, b: Uint8ClampedArray) {
  return a.length === b.length && a.every((value, i) => value === b[i]);
}

/**
 * Repeat `draw` until two passes in a row give the same picture; the last pass is returned.
 * @why WebKit reports the SVG as loaded before the pictures inside it are decoded, so early passes miss the logo.
 * @invariant Never settles before MIN_WEBKIT_PASSES: the first two passes can both miss the same picture.
 */
export async function drawUntilStable(draw: () => Promise<HTMLCanvasElement>): Promise<HTMLCanvasElement> {
  let canvas = await draw();
  let previous = fingerprint(canvas);
  for (let pass = 2; pass <= MAX_WEBKIT_PASSES; pass++) {
    canvas.width = 0;
    canvas.height = 0;
    canvas = await draw();
    const current = fingerprint(canvas);
    if (pass >= MIN_WEBKIT_PASSES && samePixels(previous, current)) break;
    previous = current;
  }
  return canvas;
}

/** One template node as a canvas (2× pixels so text stays sharp when zoomed or printed). */
export async function renderCanvas(node: HTMLElement): Promise<HTMLCanvasElement> {
  const { toCanvas } = await import("html-to-image");
  const draw = () => toCanvas(node, { pixelRatio: 2, backgroundColor: "#ffffff", cacheBust: false });
  return isWebKit() ? drawUntilStable(draw) : draw();
}
