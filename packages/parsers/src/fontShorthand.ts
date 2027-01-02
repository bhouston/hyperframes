import type { int } from "@verifyscript/core";
const FONT_SIZE_KEYWORD =
  /^(?:xx-small|x-small|small|medium|large|x-large|xx-large|xxx-large|smaller|larger)$/i;
const FONT_SIZE_VALUE =
  /^(?:\d*\.?\d+(?!(?:deg|grad|rad|turn)$)[a-z%]+|(?:calc|min|max|clamp)\(.*\))$/is;
const PRE_SIZE_KEYWORD =
  /^(?:normal|italic|oblique|small-caps|bold|bolder|lighter|(?:ultra-|extra-|semi-)?(?:condensed|expanded)|[+-]?\d*\.?\d+(?:deg|grad|rad|turn)?)$/i;
const CUSTOM_PROPERTY = /^var\(.*\)$/is;
const NO_FAMILY =
  /^(?:caption|icon|menu|message-box|small-caption|status-bar|inherit|initial|unset|revert|revert-layer)$/i;

function maskGroups(value: string): string {
  let depth = 0;
  let quote: string | null = null;
  return value.replace(/[\s\S]/g, (char) => {
    if (quote) {
      if (char === quote) quote = null;
      return "_";
    }
    if (char === '"' || char === "'") {
      quote = char;
      return "_";
    }
    if (char === "(") depth += 1;
    const inside = depth > 0;
    if (char === ")") depth -= 1;
    return inside ? "_" : char;
  });
}

interface Token {
  text: string;
  masked: string;
  start: number;
}

function tokens(value: string): Token[] {
  return [...maskGroups(value).matchAll(/\S+/g)].map(({ 0: masked, index }) => ({
    text: value.slice(index, index + masked.length),
    masked,
    start: index,
  }));
}

/**
 * @ensures implies(text === "12px" || text === "1.5em" || text === "large" || text === "80%", result)
 * @ensures implies(text === "" || text === "Arial" || text === "bold" || text === "400", !result)
 */
const isSize = (text: string) => FONT_SIZE_KEYWORD.test(text) || FONT_SIZE_VALUE.test(text);

/**
 * Index of the first family token after the size at `at`, skipping a `/ line-height` in any spacing.
 * @requires 0 <= at && at < list.length
 * @ensures at < result && result <= at + 3
 */
function familyStart(list: Token[], at: int): int {
  const size = list[at]!;
  const slash = size.masked.indexOf("/");
  if (slash >= 0) return slash === size.masked.length - 1 ? at + 2 : at + 1;
  if (at + 1 >= list.length) return at + 1;
  const next = list[at + 1]!.masked;
  if (next === "/") return at + 3;
  return next.startsWith("/") ? at + 2 : at + 1;
}

/**
 * @requires 0 <= at && at < list.length
 * @ensures implies(list[at].masked.includes("/"), result)
 * @ensures implies(at === list.length - 1 && !list[at].masked.includes("/"), !result)
 */
const carriesLineHeight = (list: Token[], at: int): boolean =>
  list[at]!.masked.includes("/") || (at + 1 < list.length && list[at + 1]!.masked.startsWith("/"));

interface FontShorthandFamilies {
  families: string;
  /** False when the shorthand's size cannot be told from its family: `families` is a best guess. */
  certain: boolean;
}

/**
 * @ensures implies(!masked.includes("/"), result === text)
 * @ensures text.startsWith(result)
 */
const headOf = ({ text, masked }: Token) =>
  masked.includes("/") ? text.slice(0, masked.indexOf("/")) : text;

/** @ensures -1 <= result.at && result.at < list.length */
function findSize(list: Token[]): { at: int; unsure: boolean } {
  let unsure = false;
  /**
   * @invariant 0 <= i && i <= list.length
   * @decreases list.length - i
   */
  for (let i = 0; i < list.length; i++) {
    const head = headOf(list[i]!);
    const isVar = CUSTOM_PROPERTY.test(head);
    if (isSize(head) || (isVar && carriesLineHeight(list, i))) return { at: i, unsure };
    if (!isVar && !PRE_SIZE_KEYWORD.test(head)) unsure = true;
  }
  return { at: -1, unsure };
}

/**
 * @ensures result === -1 || (0 <= result && result < list.length - 1 && CUSTOM_PROPERTY.test(list[result].text))
 * @ensures itIsTheLast: list.every((token, index) => index <= result || index >= list.length - 1 || !CUSTOM_PROPERTY.test(token.text))
 */
function lastLeadingVar(list: Token[]): int {
  let last: int = -1;
  /**
   * @invariant 0 <= i && -1 <= last && (last < i) && (i === 0 || i <= list.length - 1)
   * @invariant last === -1 || CUSTOM_PROPERTY.test(list[last].text)
   * @invariant list.every((token, index) => index <= last || index >= i || !CUSTOM_PROPERTY.test(token.text))
   * @decreases list.length - i
   */
  for (let i = 0; i < list.length - 1; i++) if (CUSTOM_PROPERTY.test(list[i]!.text)) last = i;
  return last;
}

/** The family list of a `font` shorthand, after its optional style/weight/width, size and line height. */
export function parseFontShorthand(value: string): FontShorthandFamilies {
  const list = tokens(value);
  if (list.length === 1 && NO_FAMILY.test(list[0]!.text)) return { families: "", certain: true };
  const rest = (from: number) => (list[from] ? value.slice(list[from].start).trim() : "");
  const size = findSize(list);
  if (size.at >= 0) return { families: rest(familyStart(list, size.at)), certain: !size.unsure };
  const lastVar = lastLeadingVar(list);
  if (lastVar < 0) return { families: "", certain: !size.unsure };
  return { families: rest(lastVar + 1), certain: false };
}

export function fontShorthandFamilies(value: string): string {
  return parseFontShorthand(value).families;
}
