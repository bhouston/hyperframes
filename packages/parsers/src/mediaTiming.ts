import { readMediaOffsetSeconds } from "./mediaDuration.js";

export const MEDIA_START_BASIS_ATTR = "data-hf-media-start-basis";

export type MediaStartBasis = "local" | "global";

/**
 * @ensures implies(value === null || value === undefined || value === "" || value === "local", result === "local")
 * @ensures implies(value === "global", result === "global")
 */
export function readMediaStartBasis(value: string | null | undefined): MediaStartBasis {
  return value?.trim().toLowerCase() === "global" ? "global" : "local";
}

// Nested media time is local by default; only an explicit compatibility marker keeps a root-global value.
/**
 * @ensures localByDefault: implies(input.basis === undefined || input.basis === null, Object.is(result, input.hostStart + input.authoredStart))
 * @ensures implies(input.basis === "global", Object.is(result, input.authoredStart))
 */
export function resolveAbsoluteMediaStartSeconds(input: {
  authoredStart: number;
  hostStart: number;
  basis?: string | null;
}): number {
  return readMediaStartBasis(input.basis) === "global"
    ? input.authoredStart
    : input.hostStart + input.authoredStart;
}

/** The one rule for a media element's root-timeline start; the runtime and the CLI both call it.
 * `hostStart` is the composition's origin. With no literal start, an auto-injected start, or an
 * origin at 0 there is nothing for the basis to disambiguate, so ordinary resolution applies. */
export function resolveMediaStartSeconds(
  input: MediaStartInput & { ordinaryStart: () => number },
): number {
  if (input.authoredStart === null || !hasLiteralNestedStart(input)) return input.ordinaryStart();
  return resolveAbsoluteMediaStartSeconds({
    authoredStart: input.authoredStart,
    hostStart: input.hostStart,
    basis: input.basis,
  });
}

/**
 * True when the authored start is already root time, so no host offset applies.
 * @ensures implies(result, !input.hasAutoStart && input.authoredStart !== null && input.hostStart !== 0)
 * @ensures implies(input.basis === undefined || input.basis === null, !result)
 */
export function isRootGlobalMediaStart(input: MediaStartInput): boolean {
  return hasLiteralNestedStart(input) && readMediaStartBasis(input.basis) === "global";
}

export interface MediaStartInput {
  authoredStart: number | null;
  hostStart: number;
  hasAutoStart: boolean;
  basis?: string | null;
}

/** @ensures result === (!input.hasAutoStart && input.authoredStart !== null && input.hostStart !== 0) */
function hasLiteralNestedStart(input: MediaStartInput): boolean {
  return !input.hasAutoStart && input.authoredStart !== null && input.hostStart !== 0;
}

/** A composition host's in-point; only a host with one shifts or cuts what it holds. */
export function hostInPointSeconds(host: Pick<Element, "getAttribute">): number {
  return readMediaOffsetSeconds((name) => host.getAttribute(name));
}

/** Main-timeline time of a sub-composition's local t=0: its host's start minus its in-point. */
export function compositionOriginSeconds(
  hostStart: number,
  host: Pick<Element, "getAttribute">,
): number {
  return hostStart - hostInPointSeconds(host);
}

export interface HostSlot {
  start: number;
  end: number;
}

/** Each in-point host cuts the span to its own window. */
export function cutToHostSlots(
  span: { start: number; end: number },
  hosts: readonly HostSlot[],
): { start: number; end: number } {
  return hosts.reduce((kept, host) => {
    const start = Math.max(kept.start, host.start);
    return { start, end: Math.max(start, Math.min(kept.end, host.end)) };
  }, span);
}

/**
 * @requires Math.abs(target) <= 1e9 && 0 <= mediaStart && mediaStart <= 1e9 && 0 <= sourceDuration && sourceDuration <= 1e9
 * @ensures implies(target < sourceDuration, result === target)
 * @ensures implies(sourceDuration <= mediaStart, result === target)
 * @ensures implies(target >= sourceDuration && sourceDuration > mediaStart, result >= mediaStart)
 */
export function wrapLoopedSourceTime(
  target: number,
  mediaStart: number,
  sourceDuration: number,
): number {
  const loopLength = sourceDuration - mediaStart;
  return loopLength > 0 && target >= sourceDuration
    ? mediaStart + ((target - mediaStart) % loopLength)
    : target;
}
