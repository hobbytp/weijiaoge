// fetchers/adaptors/rsc-utils.mjs
// Shared utilities for extracting structured prompt data from Next.js App Router RSC payloads

/**
 * Decode all Next.js App Router `self.__next_f.push([1, "..."])` chunks into a unified string.
 * @param {string} html
 * @returns {string}
 */
export function extractNextFPayload(html) {
  if (!html || typeof html !== 'string') return '';
  const chunks = [];
  const rx = /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g;
  let match;
  while ((match = rx.exec(html)) !== null) {
    try {
      chunks.push(JSON.parse(`"${match[1]}"`));
    } catch {
      // Skip malformed RSC chunk
    }
  }
  return chunks.join('');
}

/**
 * Extract a balanced JSON array or object literal starting at `startIndex` inside `source`.
 * @param {string} source
 * @param {number} startIndex
 * @returns {string|null}
 */
export function extractBalancedJson(source, startIndex) {
  if (!source || startIndex < 0 || startIndex >= source.length) return null;
  const openChar = source[startIndex];
  if (openChar !== '[' && openChar !== '{') return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = startIndex; i < source.length; i++) {
    const ch = source[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\' && inString) {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (!inString) {
      if (ch === '[' || ch === '{') depth++;
      else if (ch === ']' || ch === '}') {
        depth--;
        if (depth === 0) {
          return source.slice(startIndex, i + 1);
        }
      }
    }
  }
  return null;
}

/**
 * Build a map of Next.js RSC out-of-line text chunks (`<hexId>:T<hexByteLen>,<utf8Text>`),
 * allowing `"$<hexId>"` string references inside JSON payloads to be resolved cleanly.
 * @param {string} rscText
 * @returns {Map<string, string>}
 */
export function buildRscTextRefMap(rscText) {
  const refMap = new Map();
  if (!rscText || typeof rscText !== 'string') return refMap;

  const buf = Buffer.from(rscText, 'utf8');
  const headerRx = /(?:^|\n)([0-9a-f]+):T([0-9a-f]+),/g;
  let match;

  while ((match = headerRx.exec(rscText)) !== null) {
    const id = match[1];
    const byteLen = parseInt(match[2], 16);
    if (!Number.isFinite(byteLen) || byteLen <= 0 || byteLen > 200_000) continue;

    // Convert character offset to UTF-8 byte offset accurately
    const prefixByteLen = Buffer.byteLength(rscText.slice(0, match.index + match[0].length), 'utf8');
    const endByte = Math.min(prefixByteLen + byteLen, buf.length);
    const resolved = buf.subarray(prefixByteLen, endByte).toString('utf8').trim();
    if (resolved) {
      refMap.set(`$${id}`, resolved);
    }
  }

  return refMap;
}

/**
 * Resolve a potentially RSC-referenced string value (`"$42"` -> full text).
 * @param {string} value
 * @param {Map<string, string>} refMap
 * @returns {string}
 */
export function resolveRscString(value, refMap) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (/^\$[0-9a-f]+$/i.test(trimmed)) {
    return refMap.get(trimmed) || '';
  }
  return trimmed;
}
