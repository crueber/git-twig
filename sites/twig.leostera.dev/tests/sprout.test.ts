import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { LEAVES, MARK, SETTLED_MS, STEM, VEIN, growth, stemPoint } from "../src/sprout";

const svg = readFileSync(new URL("../public/twig.svg", import.meta.url), "utf8");
const attributes = (element: string) =>
  [...svg.matchAll(new RegExp(`<${element} ([^>]*)/>`, "g"))].map(([, body]) =>
    Object.fromEntries([...body.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value])),
  );

test("draws exactly the shapes and colors of twig.svg", () => {
  const [stem, ...rest] = attributes("path");
  const veins = rest.pop()!;
  expect(svg).toContain(`viewBox="${MARK.x} ${MARK.y} ${MARK.size} ${MARK.size}"`);
  expect(stem).toMatchObject({ d: STEM.d, stroke: STEM.color, "stroke-width": String(STEM.width) });
  expect(rest).toEqual(
    LEAVES.map((leaf) => ({ d: leaf.d, fill: leaf.fill, stroke: MARK.ink, "stroke-width": "2.5" })),
  );
  expect(veins).toMatchObject({ stroke: MARK.ink, "stroke-width": String(VEIN.width) });
  // The SVG draws the three veins as one path of relative moves and lines.
  let at = [0, 0];
  const segments = veins.d.split("m").filter(Boolean).map((part: string) => {
    const [mx, my, lx, ly] = part.match(/-?\d+/g)!.map(Number);
    const from = [at[0] + mx, at[1] + my];
    at = [from[0] + lx, from[1] + ly];
    return [from, at].sort().join(" ");
  });
  expect(segments).toEqual(LEAVES.map((leaf) => [...leaf.vein].sort().join(" ")));
  expect(attributes("circle")).toEqual(
    LEAVES.flatMap((leaf) => leaf.eyes.map(([cx, cy]) => ({ cx: String(cx), cy: String(cy), r: "1.5", fill: MARK.eye }))),
  );
});

test("nothing has grown before the sprout starts", () => {
  const start = growth(0);
  expect(start.stem).toBe(0);
  expect(start.eyes).toBe(0);
  for (const leaf of start.leaves) expect(leaf).toEqual({ open: 0, width: 0, vein: 0 });
});

test("leaves open from the bottom up, each once the stem has reached it", () => {
  const opened = LEAVES.map((_, index) => {
    let ms = 0;
    while (growth(ms).leaves[index].open === 0) ms += 1;
    return ms;
  });
  const byHeight = LEAVES.map((leaf, index) => ({ y: leaf.base[1], ms: opened[index] }))
    .sort((a, b) => b.y - a.y)
    .map(({ ms }) => ms);
  expect(byHeight).toEqual([...byHeight].sort((a, b) => a - b));
  LEAVES.forEach((leaf, index) => {
    expect(stemPoint(growth(opened[index]).stem)[1]).toBeLessThanOrEqual(leaf.base[1]);
  });
});

test("the face opens its eyes last", () => {
  let ms = 0;
  while (growth(ms).eyes === 0) ms += 1;
  for (const leaf of growth(ms).leaves) expect(leaf.open).toBeGreaterThan(0.9);
});

test("settles into the twig mark and stays there", () => {
  for (const ms of [SETTLED_MS, SETTLED_MS + 1, 10_000_000]) {
    const settled = growth(ms);
    expect(settled.stem).toBe(1);
    expect(settled.eyes).toBe(1);
    for (const leaf of settled.leaves) expect(leaf).toEqual({ open: 1, width: 1, vein: 1 });
  }
});
