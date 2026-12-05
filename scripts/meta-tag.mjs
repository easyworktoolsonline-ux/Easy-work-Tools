/* ---------------------------------------------------------------------------
 * Shared <meta> tag reader.
 *
 * The original inline helper in build-indexes.mjs used a `[^"']*` content
 * class, which stops at the FIRST apostrophe inside a double-quoted value.
 * That silently truncated any description containing an apostrophe (e.g.
 * "a character's want" became "a character"), so the meta description on the
 * built page disagreed with og:description / twitter:description and read as
 * a broken, half-finished sentence in search results.
 *
 * This version matches the opening quote and back-references it, so the value
 * may contain the other quote character (apostrophes inside double-quoted
 * attributes and double quotes inside single-quoted attributes both work).
 * ------------------------------------------------------------------------- */

/**
 * Read the content of `<meta name="TAG" content="...">` (or property=).
 * Returns '' when the tag is absent. Handles both attribute orders and both
 * quote styles, and never truncates on an embedded apostrophe.
 *
 * @param {string} text full HTML source
 * @param {string} tag  meta name/property value, e.g. 'description'
 * @returns {string}
 */
export function meta(text, tag) {
  if (!text || !tag) return '';
  const nameFirst = new RegExp(
    `<meta\\s+(?:name|property)=["']${tag}["']\\s+content=(["'])([\\s\\S]*?)\\1`,
    'i',
  );
  const contentFirst = new RegExp(
    `<meta\\s+content=(["'])([\\s\\S]*?)\\1\\s+(?:name|property)=["']${tag}["']`,
    'i',
  );
  const m = text.match(nameFirst) || text.match(contentFirst);
  return m ? m[2] : '';
}

export default meta;