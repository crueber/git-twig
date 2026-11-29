/**
 * The twig mark (public/twig.svg), drawn on a canvas as it sprouts: the stem
 * grows out of the soil, each leaf unfurls once the stem reaches it, and the
 * face opens its eyes last. Afterwards it blinks and sways in a breeze now and
 * then. Coordinates are the SVG's, and from SETTLED_MS on, growth() draws
 * exactly the mark (tests/sprout.test.ts and the browser tests hold it to that).
 */
export type Point = readonly [number, number];

export const MARK = { x: 5, y: -7, size: 96, ink: "#516d42", eye: "#2f432d" } as const;

export const STEM = {
  d: "M43 83c2-20 7-38 14-61",
  color: "#79664a",
  width: 5,
  /** The same cubic Bézier, in absolute coordinates. */
  points: [[43, 83], [45, 63], [50, 45], [57, 22]] as readonly Point[],
};

export const VEIN = { width: 2 };

export interface Leaf {
  d: string;
  fill: string;
  /** Where the leaf meets the stem, and its far end. */
  base: Point;
  tip: Point;
  /** From the stem outward. */
  vein: readonly [Point, Point];
  eyes: readonly Point[];
}

export const LEAVES: readonly Leaf[] = [
  {
    d: "M51 52C29 55 18 42 19 25c21-2 35 7 32 27Z",
    fill: "#a4bc7c",
    base: [51, 52],
    tip: [19, 25],
    vein: [[48, 50], [31, 37]],
    eyes: [[40, 41], [46, 43]],
  },
  {
    d: "M56 34C54 16 65 7 80 10c2 17-6 27-24 24Z",
    fill: "#c4d79d",
    base: [56, 34],
    tip: [80, 10],
    vein: [[57, 32], [65, 21]],
    eyes: [],
  },
  {
    d: "M48 66c4-18 17-24 32-19-1 18-13 25-32 19Z",
    fill: "#789c5f",
    base: [48, 66],
    tip: [80, 47],
    vein: [[51, 65], [66, 56]],
    eyes: [],
  },
];

/** How far each part has grown, from 0 (not yet) to 1 (as in the mark). */
export interface Growth {
  stem: number;
  leaves: { open: number; width: number; vein: number }[];
  eyes: number;
}

/** Idle motion on top of growth: none of it changes the settled mark. */
export interface Pose {
  /** Sideways lean of the stem tip, in SVG units; the base stays planted. */
  bend: number;
  /** Extra rotation of each leaf about its base, in radians. */
  flutter: readonly number[];
  /** 0 with eyes open, 1 shut. */
  blink: number;
}

export const STILL: Pose = { bend: 0, flutter: LEAVES.map(() => 0), blink: 0 };

const STEM_START = 80;
const STEM_MS = 950;
const LEAF_MS = 650;
const WIDTH_LAG = 90;
const VEIN_DELAY = 300;
const VEIN_MS = 280;
const EYES_MS = 200;
export const BREEZE_MS = 2400;
export const BLINK_MS = 160;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const easeOut = (value: number) => 1 - (1 - clamp(value)) ** 3;

/** A leaf's springy unfurl: a slight overshoot, landing on exactly 1 at `duration`. */
function spring(ms: number, duration: number) {
  if (ms <= 0) return 0;
  if (ms >= duration) return 1;
  const damping = 0.72;
  const frequency = 4.6 / (damping * duration);
  const damped = frequency * Math.sqrt(1 - damping * damping);
  const residual =
    Math.exp(-damping * frequency * ms) *
    (Math.cos(damped * ms) + ((damping * frequency) / damped) * Math.sin(damped * ms));
  return 1 - residual * (1 - (ms / duration) ** 6);
}

/** The stem's point at Bézier parameter `t`. */
export function stemPoint(t: number, points: readonly Point[] = STEM.points): Point {
  const [a, b, c, d] = points;
  const u = 1 - t;
  const blend = (i: 0 | 1) =>
    u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i];
  return [blend(0), blend(1)];
}

/** The stem's parameter where it first reaches height `y`; it only rises. */
function stemReaches(y: number) {
  let low = 0;
  let high = 1;
  for (let step = 0; step < 40; step++) {
    const middle = (low + high) / 2;
    if (stemPoint(middle)[1] > y) low = middle;
    else high = middle;
  }
  return high;
}

/** When the growing stem reaches each leaf's base. */
const LEAF_STARTS = LEAVES.map(
  (leaf) => STEM_START + STEM_MS * (1 - Math.cbrt(1 - stemReaches(leaf.base[1]))),
);
const EYES_START = Math.max(...LEAF_STARTS) + LEAF_MS;

export const SETTLED_MS = Math.max(
  STEM_START + STEM_MS,
  ...LEAF_STARTS.map((start) => start + WIDTH_LAG + LEAF_MS),
  EYES_START + EYES_MS,
);

export function growth(ms: number): Growth {
  return {
    stem: easeOut((ms - STEM_START) / STEM_MS),
    leaves: LEAF_STARTS.map((start) => ({
      open: spring(ms - start, LEAF_MS),
      width: spring(ms - start - WIDTH_LAG, LEAF_MS),
      vein: easeOut((ms - start - VEIN_DELAY) / VEIN_MS),
    })),
    eyes: easeOut((ms - EYES_START) / EYES_MS),
  };
}

/** A gust: the stem leans back and forth and the leaves flutter, then all is still. */
export function breeze(ms: number): Pose {
  const strength = Math.sin(Math.PI * clamp(ms / BREEZE_MS)) ** 2;
  return {
    bend: 1.8 * strength * Math.sin((2 * Math.PI * ms) / 1100),
    flutter: LEAVES.map((_, index) => 0.07 * strength * Math.sin((2 * Math.PI * ms) / 700 + index * 1.9)),
    blink: 0,
  };
}

export function blink(ms: number) {
  return Math.sin(Math.PI * clamp(ms / BLINK_MS));
}

/** Sideways shift of the stem at height `y` when its tip leans by `bend`. */
function lean(y: number, bend: number) {
  const [base, , , tip] = STEM.points;
  return bend * ((base[1] - y) / (base[1] - tip[1])) ** 2;
}

/** Split the cubic at `t` and keep the part from the base: de Casteljau. */
function grown(points: readonly Point[], t: number): Point[] {
  const mix = (p: Point, q: Point): Point => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const [a, b, c, d] = points;
  const ab = mix(a, b);
  const bc = mix(b, c);
  const cd = mix(c, d);
  const abc = mix(ab, bc);
  const bcd = mix(bc, cd);
  return [a, ab, abc, mix(abc, bcd)];
}

function angle(from: Point, to: Point) {
  return Math.atan2(to[1] - from[1], to[0] - from[0]);
}

/** How far a closed bud is turned from its open leaf: folded up along the stem. */
const FOLDS = LEAVES.map((leaf) => {
  const t = stemReaches(leaf.base[1]);
  const along = angle(stemPoint(t), stemPoint(Math.min(1, t + 0.05)));
  const turn = along - angle(leaf.base, leaf.tip);
  return 0.85 * Math.atan2(Math.sin(turn), Math.cos(turn));
});

/** Place a leaf as it unfurls: turned toward the stem, and short and narrow along its own axis. */
function placeLeaf(context: CanvasRenderingContext2D, index: number, open: number, width: number, pose: Pose) {
  const leaf = LEAVES[index];
  const shift = lean(leaf.base[1], pose.bend);
  const turn = FOLDS[index] * (1 - open) + pose.flutter[index];
  if (open === 1 && width === 1 && turn === 0 && shift === 0) return;
  const [x, y] = leaf.base;
  const axis = angle(leaf.base, leaf.tip);
  context.translate(x + shift, y);
  context.rotate(turn + axis);
  context.scale(open, 0.12 + 0.88 * width);
  context.rotate(-axis);
  context.translate(-x, -y);
}

/** Draw one frame onto a square canvas `pixels` wide. */
export function draw(
  context: CanvasRenderingContext2D,
  pixels: number,
  shapes: readonly Path2D[],
  state: Growth,
  pose: Pose = STILL,
) {
  const scale = pixels / MARK.size;
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, pixels, pixels);
  context.setTransform(scale, 0, 0, scale, -MARK.x * scale, -MARK.y * scale);
  context.lineCap = "round";

  if (state.stem > 0) {
    const bent = STEM.points.map(([x, y]): Point => [x + lean(y, pose.bend), y]);
    const [a, b, c, d] = grown(bent, state.stem);
    context.beginPath();
    context.moveTo(...a);
    context.bezierCurveTo(...b, ...c, ...d);
    context.lineWidth = STEM.width * (0.6 + 0.4 * state.stem);
    context.strokeStyle = STEM.color;
    context.stroke();
  }

  const each = (paint: (leaf: Leaf, index: number) => void) =>
    LEAVES.forEach((leaf, index) => {
      const { open, width } = state.leaves[index];
      if (open <= 0) return;
      context.save();
      placeLeaf(context, index, open, width, pose);
      paint(leaf, index);
      context.restore();
    });

  context.lineCap = "butt";
  context.lineWidth = 2.5;
  context.strokeStyle = MARK.ink;
  each((leaf, index) => {
    context.fillStyle = leaf.fill;
    context.fill(shapes[index]);
    context.stroke(shapes[index]);
  });

  context.lineCap = "round";
  context.lineWidth = VEIN.width;
  each((leaf, index) => {
    const grownVein = state.leaves[index].vein;
    if (grownVein <= 0) return;
    const [[x1, y1], [x2, y2]] = leaf.vein;
    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x1 + (x2 - x1) * grownVein, y1 + (y2 - y1) * grownVein);
    context.stroke();
  });

  const open = state.eyes * Math.max(0.12, 1 - pose.blink);
  if (state.eyes <= 0) return;
  context.fillStyle = MARK.eye;
  each((leaf) => {
    for (const [x, y] of leaf.eyes) {
      context.beginPath();
      context.ellipse(x, y, 1.5, 1.5 * open, 0, 0, 2 * Math.PI);
      context.fill();
    }
  });
}

type Moment = { kind: "breeze" | "blink"; at: number };
const LASTS = { breeze: BREEZE_MS, blink: BLINK_MS };
const between = (low: number, high: number) => low + Math.random() * (high - low);

/**
 * Sprout on `canvas`, then keep the twig alive while it's on screen: a blink
 * every few seconds, a breeze now and then, and one when the pointer comes by.
 * Frames are drawn only while something moves. With reduced motion it is
 * drawn settled, once. Returns a function that stops everything.
 */
export function sprout(canvas: HTMLCanvasElement, context: CanvasRenderingContext2D): () => void {
  const shapes = LEAVES.map((leaf) => new Path2D(leaf.d));
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let pixels = 0;
  let born: number | undefined;
  let settled = still;
  let moments: Moment[] = [];
  let frame = 0;
  let timers: number[] = [];
  let onscreen = true;
  let alive = false;

  const render = (now: number) => {
    const age = settled ? SETTLED_MS : born === undefined ? 0 : now - born;
    let pose = STILL;
    for (const moment of moments) {
      const since = now - moment.at;
      pose =
        moment.kind === "breeze"
          ? { ...breeze(since), blink: pose.blink }
          : { ...pose, blink: blink(since) };
    }
    draw(context, pixels, shapes, growth(age), pose);
  };
  const tick = () => {
    frame = 0;
    const now = performance.now();
    born ??= now;
    moments = moments.filter((moment) => now - moment.at < LASTS[moment.kind]);
    if (!settled && now - born >= SETTLED_MS) {
      settled = true;
      live();
      // Wake up: one blink soon after the eyes open.
      later("blink", 650, false);
    }
    render(now);
    if (!settled || moments.length) frame = requestAnimationFrame(tick);
  };
  const begin = (kind: Moment["kind"]) => {
    if (moments.some((moment) => moment.kind === kind)) return;
    moments.push({ kind, at: performance.now() });
    frame ||= requestAnimationFrame(tick);
  };
  const later = (kind: Moment["kind"], ms: number, again = true) => {
    timers.push(
      window.setTimeout(() => {
        begin(kind);
        if (again) later(kind, kind === "blink" ? between(3200, 7000) : between(7000, 12000));
      }, ms),
    );
  };
  // Idle motion runs only while the twig can be seen.
  const live = () => {
    const visible = onscreen && document.visibilityState === "visible";
    if (still || !settled || visible === alive) return;
    alive = visible;
    timers.forEach((timer) => clearTimeout(timer));
    timers = [];
    if (alive) {
      later("blink", between(3200, 7000));
      later("breeze", between(5000, 9000));
    }
  };

  const resize = (size: number) => {
    if (size === pixels || size === 0) return;
    pixels = canvas.width = canvas.height = size;
    render(performance.now());
  };
  const measure = () => resize(Math.round(canvas.clientWidth * devicePixelRatio));
  measure();
  const resizes = new ResizeObserver(measure);
  resizes.observe(canvas);
  // Zooming or moving to another display changes the pixel ratio, not the canvas size.
  let ratio: MediaQueryList | undefined;
  const rescale = () => {
    ratio?.removeEventListener("change", rescale);
    ratio = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
    ratio.addEventListener("change", rescale);
    measure();
  };
  rescale();
  const sight = new IntersectionObserver(([entry]) => {
    onscreen = entry.isIntersecting;
    live();
  });
  sight.observe(canvas);
  document.addEventListener("visibilitychange", live);
  const host = canvas.parentElement;
  const gust = () => settled && !still && begin("breeze");
  host?.addEventListener("pointerenter", gust);
  if (!still) frame = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(frame);
    timers.forEach((timer) => clearTimeout(timer));
    resizes.disconnect();
    ratio?.removeEventListener("change", rescale);
    sight.disconnect();
    document.removeEventListener("visibilitychange", live);
    host?.removeEventListener("pointerenter", gust);
  };
}
