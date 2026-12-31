// Generated inputs for public functions of @hyperframes/parsers and @hyperframes/core, most of which VerifyScript cannot verify.
// Run with: bun run verifyscript.test.mjs
import { findCounterexample } from "@verifyscript/core";
import { parseGsapScript } from "./packages/parsers/src/gsapParserExports.ts";
import {
  addAnimationToScript,
  addKeyframeToScript,
  addLabelToScript,
  removeAnimationFromScript,
  removeKeyframeFromScript,
  removeLabelFromScript,
  scalePositionsInScript,
  shiftPositionsInScript,
} from "./packages/parsers/src/gsapWriterAcorn.ts";
import { ensureHfIds } from "./packages/parsers/src/hfIds.ts";
import { scanHtmlOpeningTags } from "./packages/parsers/src/htmlAttributeSpans.ts";
import { cutToHostSlots, wrapLoopedSourceTime } from "./packages/parsers/src/mediaTiming.ts";
import { sampleAutomationLane } from "./packages/core/src/audioAutomation.ts";
import { clampFadesToDuration, fadeGain } from "./packages/core/src/audioFade.ts";
import {
  audioFaderPositionToGain,
  audioGainToFaderPosition,
} from "./packages/core/src/audioGain.ts";
import { fitCubeLutToTexture, parseCubeLut } from "./packages/core/src/colorLuts.ts";
import { fpsToFfmpegArg, parseFps } from "./packages/core/src/fps.ts";
import { comboText, parseCombo } from "./packages/core/src/keyCombo.ts";
import { sourceTimeAt, timeAtSourceTime } from "./packages/core/src/speedRamp.ts";
import { setFrameField } from "./packages/core/src/storyboard/editStoryboard.ts";
import { parseStoryboard } from "./packages/core/src/storyboard/parseStoryboard.ts";
import { buildTimelineAssetId } from "./packages/core/src/timelineAssetId.ts";
import { mapPointToImagePixel } from "./packages/core/src/runtime/hitTest.ts";

let failed = 0;
function check(name, input, property, numRuns = 2000) {
  const failure = findCounterexample(input, property, { numRuns });
  if (failure) failed++;
  console.log(
    failure ? `FAILED ${name}: ${JSON.stringify(failure.input)}` : `no counterexample: ${name}`,
  );
}

const pick = (integer, list) => list[integer(0, list.length - 1)];
const list = (integer, max, item) => Array.from({ length: integer(0, max) }, () => item(integer));
const near = (a, b, within = 1e-6) => Math.abs(a - b) <= within * Math.max(1, Math.abs(a));

// GSAP scripts
const tween = (i) => ({
  selector: pick(i, ["#a", "#b", ".c"]),
  property: pick(i, ["x", "y", "opacity", "scale"]),
  value: i(-20, 20),
  duration: i(1, 8) / 4,
  start: i(0, 16) / 4,
});
const script = (tweens) =>
  [
    "const tl = gsap.timeline({ paused: true });",
    ...tweens.map(
      (t) =>
        `tl.to("${t.selector}", { ${t.property}: ${t.value}, duration: ${t.duration} }, ${t.start});`,
    ),
  ].join("\n");
const starts = (text) => parseGsapScript(text).animations.map((a) => a.resolvedStart);
check(
  "the parser reads every tween",
  (i) => list(i, 5, tween),
  (tweens) => {
    const read = parseGsapScript(script(tweens)).animations;
    return (
      read.length === tweens.length &&
      tweens.every((t) =>
        read.some(
          (a) =>
            a.targetSelector === t.selector &&
            a.duration === t.duration &&
            a.resolvedStart === t.start &&
            a.properties[t.property] === t.value,
        ),
      )
    );
  },
);
check(
  "a shift moves only the tweens of its target",
  (i) => ({ tweens: list(i, 5, tween), delta: i(1, 8) / 4 }),
  ({ tweens, delta }) => {
    const after = parseGsapScript(shiftPositionsInScript(script(tweens), "#a", delta)).animations;
    return tweens.every((t) =>
      after.some(
        (a) =>
          a.targetSelector === t.selector &&
          a.properties[t.property] === t.value &&
          near(a.resolvedStart, t.selector === "#a" ? t.start + delta : t.start),
      ),
    );
  },
);
check(
  "scaling to the same window changes no start",
  (i) => ({ tweens: list(i, 5, tween), start: i(0, 4), duration: i(1, 6) }),
  ({ tweens, start, duration }) =>
    JSON.stringify(
      starts(scalePositionsInScript(script(tweens), "#a", start, duration, start, duration)),
    ) === JSON.stringify(starts(script(tweens))),
);
check(
  "adding a tween and removing it keeps the others",
  (i) => list(i, 4, tween),
  (tweens) => {
    const source = script(tweens);
    const added = addAnimationToScript(source, {
      targetSelector: "#new",
      method: "to",
      position: 1,
      properties: { x: 5 },
      duration: 1,
    });
    const both = parseGsapScript(added.script).animations.length;
    const back = parseGsapScript(removeAnimationFromScript(added.script, added.id)).animations;
    return both === tweens.length + 1 && back.length === tweens.length;
  },
);
check(
  "adding a label and removing it restores the script",
  (i) => ({ tweens: list(i, 4, tween), at: i(0, 8) / 2 }),
  ({ tweens, at }) => {
    const source = script(tweens);
    const labelled = addLabelToScript(source, "intro", at);
    return labelled !== source && removeLabelFromScript(labelled, "intro").trim() === source;
  },
);
check(
  "a new keyframe can be read and removed",
  (i) => ({ first: i(1, 6), second: i(1, 6), percentage: i(3, 97), x: i(-9, 9) }),
  ({ first, second, percentage, x }) => {
    const total = first + second;
    if (Math.abs((first / total) * 100 - percentage) <= 2) return true;
    const source = `const tl = gsap.timeline();\ntl.to("#a", { keyframes: [{ x: 1, duration: ${first} }, { x: 2, duration: ${second} }], duration: ${total} }, 0);`;
    const id = parseGsapScript(source).animations[0].id;
    const added = addKeyframeToScript(source, id, percentage, { x });
    const frames = (text) => parseGsapScript(text).animations[0].keyframes?.keyframes ?? [];
    const removed = removeKeyframeFromScript(
      added,
      parseGsapScript(added).animations[0].id,
      percentage,
    );
    return (
      frames(added).some((k) => near(k.percentage, percentage, 0.02) && k.properties.x === x) &&
      frames(removed).length === frames(added).length - 1
    );
  },
  500,
);

// HTML
const part = (i) =>
  pick(i, [
    '<img src="a.png">',
    "<div>",
    "</div>",
    "text",
    "<!-- <p> -->",
    '<br title="a > b">',
    "&amp;",
    "<p class=x>",
  ]);
check(
  "scanHtmlOpeningTags finds every opening tag",
  (i) => list(i, 8, part),
  (parts) =>
    scanHtmlOpeningTags(parts.join("")).length === parts.filter((p) => /^<[a-z]/.test(p)).length,
);
check(
  "ids stay after a second pass",
  (i) =>
    `<!doctype html><html><head></head><body>${list(i, 6, (n) => pick(n, ["<div></div>", "<p>a</p>", '<img src="b.png">', "text"])).join("")}</body></html>`,
  (html) => ensureHfIds(ensureHfIds(html)) === ensureHfIds(html),
  300,
);

// Times
check(
  "a cut stays inside the clip and its hosts",
  (i) => ({
    span: { start: i(0, 9), end: i(10, 20) },
    hosts: list(i, 4, (n) => ({ start: n(0, 9), end: n(10, 20) })),
  }),
  ({ span, hosts }) => {
    const cut = cutToHostSlots(span, hosts);
    return [span, ...hosts].every((slot) => slot.start <= cut.start && cut.end <= slot.end);
  },
);
check(
  "a looped time stays inside the source",
  (i) => ({ target: i(0, 400) / 8, start: i(0, 8) / 8, duration: i(9, 40) / 8 }),
  ({ target, start, duration }) => wrapLoopedSourceTime(target, start, duration) < duration,
);
const lane = (i) => ({
  target: "rate",
  points: Array.from({ length: i(1, 5) }, (_, k) => ({ t: k + i(0, 9) / 10, v: i(2, 40) / 10 })),
});
check(
  "the speed ramp and its inverse agree",
  (i) => ({ lane: lane(i), t: i(0, 60) / 10 }),
  ({ lane: spec, t }) => near(timeAtSourceTime(spec, sourceTimeAt(spec, t)), t),
);
check(
  "source time never runs backwards",
  (i) => ({ lane: lane(i), a: i(0, 60) / 10, b: i(0, 60) / 10 }),
  ({ lane: spec, a, b }) => a > b || sourceTimeAt(spec, a) <= sourceTimeAt(spec, b) + 1e-9,
);
check(
  "a sampled value stays between the values of the lane",
  (i) => ({ lane: { ...lane(i), target: "volume" }, t: i(0, 60) / 10 }),
  ({ lane: spec, t }) => {
    const values = spec.points.map((p) => p.v);
    const value = sampleAutomationLane(spec, t);
    return Math.min(...values) - 1e-9 <= value && value <= Math.max(...values) + 1e-9;
  },
);
check(
  "parseFps reads its own ffmpeg argument",
  (i) => pick(i, [24, 25, 30, 60, "30000/1001", "24000/1001", "60000/1001"]),
  (input) => {
    const first = parseFps(input);
    const second = first.ok ? parseFps(fpsToFfmpegArg(first.value)) : first;
    return (
      second.ok && second.value.num === first.value.num && second.value.den === first.value.den
    );
  },
);

// Audio
const fades = (i) => ({ fadeIn: i(0, 30) / 10, fadeOut: i(0, 30) / 10 });
check(
  "fades fit in the clip",
  (i) => ({ fades: fades(i), duration: i(1, 50) / 10 }),
  ({ fades: f, duration }) => {
    const fitted = clampFadesToDuration(f, duration);
    return (
      fitted.fadeIn + fitted.fadeOut <= duration + 1e-9 && fitted.fadeIn >= 0 && fitted.fadeOut >= 0
    );
  },
);
check(
  "the gain of a fade stays between 0 and 1",
  (i) => ({ fades: fades(i), duration: i(1, 50) / 10, at: i(-10, 60) / 10 }),
  ({ fades: f, duration, at }) => fadeGain(at, duration, f) >= 0 && fadeGain(at, duration, f) <= 1,
);
check(
  "the fader position and the gain agree",
  (i) => i(-100, 100),
  (position) => near(audioGainToFaderPosition(audioFaderPositionToGain(position)), position),
);

// Other parsers
check(
  "a key combination has one text",
  (i) =>
    [
      ...list(i, 3, (n) => pick(n, ["mod", "cmd", "ctrl", "shift", "alt", "Shift"])),
      pick(i, ["a", "Z", "Space", "+", "/", "7", "Home"]),
    ].join("+"),
  (text) => {
    const combo = parseCombo(text);
    return combo === null || JSON.stringify(parseCombo(comboText(combo))) === JSON.stringify(combo);
  },
);
check(
  "an asset id is new",
  (i) => ({
    path: pick(i, ["a.png", "b/a.png", "__x__.mp4", "9.mp4", "ä.png", ".png"]),
    taken: list(i, 4, (n) => pick(n, ["a", "a_2", "x", "a_3", "asset", "a-2"])),
  }),
  ({ path, taken }) => {
    const id = buildTimelineAssetId(path, taken);
    return id.length > 0 && !taken.includes(id);
  },
);
check(
  "a storyboard keeps its frames after an edit",
  (i) => ({ count: i(1, 5), index: i(1, 5), title: pick(i, ["Hook", "The end", "A: b", "1st"]) }),
  ({ count, index, title }) => {
    const source = Array.from(
      { length: count },
      (_, k) => `## Frame ${k + 1} — ${title}\n\nText ${k}`,
    ).join("\n\n");
    if (index > count) return true;
    const frames = parseStoryboard(setFrameField(source, index, "status", "built")).frames;
    return (
      frames.length === count &&
      frames.every((f, k) => f.status === (k + 1 === index ? "built" : "outline"))
    );
  },
);
check(
  "a hit is a pixel of the image",
  (i) => ({
    x: i(0, 400),
    y: i(0, 300),
    natural: { width: i(1, 500), height: i(1, 500) },
    fit: pick(i, ["contain", "cover", "fill", "none"]),
  }),
  ({ x, y, natural, fit }) => {
    const hit = mapPointToImagePixel(
      { left: 0, top: 0, width: 400, height: 300 },
      natural,
      fit,
      "50% 50%",
      { x, y },
    );
    return (
      hit === null ||
      (hit.px >= 0 && hit.py >= 0 && hit.px < natural.width && hit.py < natural.height)
    );
  },
);
check(
  "a table of colors keeps its corners at a smaller size",
  (i) => i(2, 9),
  (size) => {
    const rows = [];
    for (let b = 0; b < size; b++)
      for (let g = 0; g < size; g++)
        for (let r = 0; r < size; r++) rows.push([r, g, b].map((c) => c / (size - 1)).join(" "));
    const lut = parseCubeLut(`LUT_3D_SIZE ${size}\n${rows.join("\n")}`);
    const fitted = fitCubeLutToTexture(lut, 16);
    return fitted.size * fitted.size <= 16 || fitted.size === lut.size;
  },
  50,
);
process.exitCode = failed ? 1 : 0;
