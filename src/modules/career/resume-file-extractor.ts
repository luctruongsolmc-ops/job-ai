// ============================================================================
// BINARY RESUME FILE TEXT EXTRACTOR (PDF / DOCX / TXT) — JOBINTEL AI
// Pure Node.js binary parser using built-in `zlib` for:
// 1. DOCX (ZIP container -> `word/document.xml` inflateRaw + paragraph extraction)
// 2. PDF (Per-Object & PDF 1.5+ `/ObjStm` decompression + Per-Font `/ToUnicode`
//    CMap binding + Graphics State `cm`/`Tm`/`Td` coordinate tracking so mid-word
//    Vietnamese diacritic font switches concatenate seamlessly without breaks)
// ============================================================================

import zlib from 'zlib';

// Anti-Decompression Bomb limit (SEC-10): cap single inflated stream at 10MB
const MAX_INFLATE_OUTPUT_BYTES = 10 * 1024 * 1024;

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
      String.fromCodePoint(parseInt(hex, 16))
    )
    .replace(/&#(\d+);/g, (_, dec) =>
      String.fromCodePoint(parseInt(dec, 10))
    );
}

/**
 * Extracts structured text from a DOCX buffer by locating `word/document.xml`
 * inside the ZIP archive and decompressing it with `zlib.inflateRawSync`.
 */
export function extractTextFromDocxBuffer(buffer: Buffer): string {
  const xmlParts: string[] = [];

  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset !== -1) {
    const cdEntries = buffer.readUInt16LE(eocdOffset + 10);
    const cdOffset = buffer.readUInt32LE(eocdOffset + 16);
    let ptr = cdOffset;

    for (let e = 0; e < cdEntries && ptr + 46 <= buffer.length; e++) {
      if (buffer.readUInt32LE(ptr) !== 0x02014b50) break;
      const compressionMethod = buffer.readUInt16LE(ptr + 10);
      const compressedSize = buffer.readUInt32LE(ptr + 20);
      const fileNameLen = buffer.readUInt16LE(ptr + 28);
      const extraLen = buffer.readUInt16LE(ptr + 30);
      const commentLen = buffer.readUInt16LE(ptr + 32);
      const localHeaderOffset = buffer.readUInt32LE(ptr + 42);

      const entryName = buffer.toString(
        'utf-8',
        ptr + 46,
        ptr + 46 + fileNameLen
      );
      ptr += 46 + fileNameLen + extraLen + commentLen;

      if (
        /^word\/(document|header\d*|footer\d*)\.xml$/i.test(entryName) &&
        localHeaderOffset + 30 <= buffer.length
      ) {
        const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
        const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
        const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
        const dataEnd = Math.min(buffer.length, dataStart + compressedSize);
        const slice = buffer.subarray(dataStart, dataEnd);

        try {
          const rawXml =
            compressionMethod === 0
              ? slice.toString('utf-8')
              : compressionMethod === 8
              ? zlib
                  .inflateRawSync(slice, {
                    maxOutputLength: MAX_INFLATE_OUTPUT_BYTES,
                  })
                  .toString('utf-8')
              : '';
          if (rawXml) {
            xmlParts.push(rawXml);
          }
        } catch {
          // Continue scanning other XML parts
        }
      }
    }
  }

  if (xmlParts.length === 0) {
    let offset = 0;
    while (offset + 30 <= buffer.length) {
      const sig = buffer.readUInt32LE(offset);
      if (sig !== 0x04034b50) {
        offset++;
        continue;
      }
      const compressionMethod = buffer.readUInt16LE(offset + 8);
      const compressedSize = buffer.readUInt32LE(offset + 18);
      const fileNameLen = buffer.readUInt16LE(offset + 26);
      const extraLen = buffer.readUInt16LE(offset + 28);
      const entryName = buffer.toString(
        'utf-8',
        offset + 30,
        offset + 30 + fileNameLen
      );
      const dataStart = offset + 30 + fileNameLen + extraLen;

      if (
        /^word\/(document|header\d*|footer\d*)\.xml$/i.test(entryName) &&
        compressedSize > 0 &&
        dataStart + compressedSize <= buffer.length
      ) {
        const slice = buffer.subarray(dataStart, dataStart + compressedSize);
        try {
          const rawXml =
            compressionMethod === 0
              ? slice.toString('utf-8')
              : compressionMethod === 8
              ? zlib
                  .inflateRawSync(slice, {
                    maxOutputLength: MAX_INFLATE_OUTPUT_BYTES,
                  })
                  .toString('utf-8')
              : '';
          if (rawXml) {
            xmlParts.push(rawXml);
          }
        } catch {
          // Ignore malformed entry
        }
      }

      offset =
        compressedSize > 0
          ? dataStart + compressedSize
          : dataStart + 1;
    }
  }

  if (xmlParts.length === 0) {
    return '';
  }

  const combinedXml = xmlParts.join('\n');
  const withLineBreaks = combinedXml
    .replace(/<\/w:p>/gi, '\n')
    .replace(/<\/w:tr>/gi, '\n')
    .replace(/<w:br\b[^>]*\/?>/gi, '\n')
    .replace(/<w:cr\b[^>]*\/?>/gi, '\n')
    .replace(/<w:tab\b[^>]*\/?>/gi, ' | ')
    .replace(/<\/w:tc>/gi, ' | ')
    .replace(/<[^>]+>/g, '');

  return decodeXmlEntities(withLineBreaks)
    .split('\n')
    .map((line) =>
      line
        .replace(/\s+/g, ' ')
        .replace(/^(?:\s*\|\s*)+|(?:\s*\|\s*)+$/g, '')
        .trim()
    )
    .filter((line) => line.length > 0)
    .join('\n');
}

interface FontCMap {
  objId: number;
  map: Map<number, string>;
  isTwoByte: boolean;
}

function hexToUnicodeString(hex: string): string {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '');
  if (!clean) return '';
  if (clean.length % 4 === 0) {
    let out = '';
    for (let i = 0; i < clean.length; i += 4) {
      const code = parseInt(clean.slice(i, i + 4), 16);
      if (code > 0) {
        out += String.fromCharCode(code);
      }
    }
    return out;
  }
  let out = '';
  for (let i = 0; i < clean.length; i += 2) {
    const code = parseInt(clean.slice(i, i + 2), 16);
    if (code > 0) {
      out += String.fromCharCode(code);
    }
  }
  return out;
}

/**
 * Parses an individual font's `/ToUnicode` CMap stream into an isolated FontCMap.
 */
function parseSingleToUnicodeCMap(
  objId: number,
  streamText: string
): FontCMap | null {
  if (
    !streamText.includes('beginbfchar') &&
    !streamText.includes('beginbfrange')
  ) {
    return null;
  }

  const map = new Map<number, string>();
  let twoByteCount = 0;
  let oneByteCount = 0;

  const csBlocks =
    streamText.match(/begincodespacerange[\s\S]*?endcodespacerange/g) ?? [];
  for (const cs of csBlocks) {
    const m = cs.match(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/);
    if (m?.[1]) {
      if (m[1].length >= 4) twoByteCount += 10;
      else oneByteCount += 10;
    }
  }

  const bfCharBlocks =
    streamText.match(/beginbfchar[\s\S]*?endbfchar/g) ?? [];
  for (const block of bfCharBlocks) {
    const pairRegex = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g;
    let m: RegExpExecArray | null;
    while ((m = pairRegex.exec(block)) !== null) {
      const srcHex = m[1]!;
      const dstHex = m[2]!;
      const srcCode = parseInt(srcHex, 16);
      const dstStr = hexToUnicodeString(dstHex);
      if (!Number.isNaN(srcCode) && dstStr) {
        map.set(srcCode, dstStr);
        if (srcHex.length >= 4) twoByteCount++;
        else oneByteCount++;
      }
    }
  }

  const bfRangeBlocks =
    streamText.match(/beginbfrange[\s\S]*?endbfrange/g) ?? [];
  for (const block of bfRangeBlocks) {
    const rangeRegex =
      /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(?:<([0-9a-fA-F]+)>|\[([^\]]+)\])/g;
    let m: RegExpExecArray | null;
    while ((m = rangeRegex.exec(block)) !== null) {
      const startHex = m[1]!;
      const endHex = m[2]!;
      const startCode = parseInt(startHex, 16);
      const endCode = parseInt(endHex, 16);
      if (
        Number.isNaN(startCode) ||
        Number.isNaN(endCode) ||
        endCode < startCode
      ) {
        continue;
      }
      if (startHex.length >= 4) twoByteCount++;
      else oneByteCount++;

      const maxSpan = Math.min(endCode, startCode + 2048);

      if (m[3]) {
        const targetStartHex = m[3];
        if (targetStartHex.length <= 4) {
          const baseTarget = parseInt(targetStartHex, 16);
          for (let c = startCode; c <= maxSpan; c++) {
            map.set(c, String.fromCharCode(baseTarget + (c - startCode)));
          }
        } else {
          const prefixHex = targetStartHex.slice(0, -4);
          const lastWord = parseInt(targetStartHex.slice(-4), 16);
          const prefixStr = hexToUnicodeString(prefixHex);
          for (let c = startCode; c <= maxSpan; c++) {
            map.set(
              c,
              prefixStr + String.fromCharCode(lastWord + (c - startCode))
            );
          }
        }
      } else if (m[4]) {
        const arrayItems = m[4].match(/<([0-9a-fA-F]+)>/g) ?? [];
        for (
          let idx = 0;
          idx < arrayItems.length && startCode + idx <= maxSpan;
          idx++
        ) {
          const itemHex = arrayItems[idx]!.replace(/[<>]/g, '');
          map.set(startCode + idx, hexToUnicodeString(itemHex));
        }
      }
    }
  }

  if (map.size === 0) return null;
  return {
    objId,
    map,
    isTwoByte: twoByteCount >= oneByteCount,
  };
}

/**
 * Evaluates how well a candidate FontCMap decodes a sequence of glyph bytes.
 */
function tryDecodeWithSingleCMap(
  bytes: number[],
  cmap: FontCMap
): { text: string; hitCount: number; totalGlyphs: number } {
  if (cmap.isTwoByte && bytes.length >= 2 && bytes.length % 2 === 0) {
    let out = '';
    let hits = 0;
    const total = bytes.length / 2;
    for (let i = 0; i < bytes.length; i += 2) {
      const code = (bytes[i]! << 8) | bytes[i + 1]!;
      const mapped = cmap.map.get(code);
      if (mapped !== undefined) {
        out += mapped;
        hits++;
      } else if (code >= 0x20 && code <= 0x7e) {
        out += String.fromCharCode(code);
      }
    }
    return { text: out, hitCount: hits, totalGlyphs: total };
  }

  let out1 = '';
  let hits1 = 0;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i]!;
    const mapped = cmap.map.get(b);
    if (mapped !== undefined) {
      out1 += mapped;
      hits1++;
    } else if (b >= 32 && b <= 126) {
      out1 += String.fromCharCode(b);
    }
  }
  return { text: out1, hitCount: hits1, totalGlyphs: bytes.length };
}

/**
 * Decodes raw bytes from a PDF literal `(...)` or hex `<...>` string using the active font's CMap,
 * with automatic fallback verification if multiple CMaps share the same font name.
 */
function decodePdfBytesWithFontCMap(
  bytes: number[],
  activeCmap: FontCMap | undefined,
  sameNameCandidates?: FontCMap[]
): string {
  if (bytes.length === 0) return '';

  // UTF-16BE BOM check
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    let out = '';
    for (let i = 2; i + 1 < bytes.length; i += 2) {
      out += String.fromCharCode((bytes[i]! << 8) | bytes[i + 1]!);
    }
    return out;
  }

  if (activeCmap && activeCmap.map.size > 0) {
    const primary = tryDecodeWithSingleCMap(bytes, activeCmap);
    // If all glyphs hit in the primary active CMap (or there are no conflicting same-name CMaps), return immediately
    if (
      primary.hitCount === primary.totalGlyphs ||
      !sameNameCandidates ||
      sameNameCandidates.length <= 1
    ) {
      if (primary.hitCount > 0) {
        return primary.text;
      }
    } else {
      // Check if another CMap bound to the same font name has 100% glyph coverage for this string
      let best = primary;
      for (const cand of sameNameCandidates) {
        if (cand.objId === activeCmap.objId) continue;
        const res = tryDecodeWithSingleCMap(bytes, cand);
        if (res.hitCount > best.hitCount) {
          best = res;
        }
      }
      if (best.hitCount > 0) {
        return best.text;
      }
    }
  }

  // Fallback when font has no ToUnicode CMap (Standard PDF encoding / UTF-8 / Latin1)
  const buf = Buffer.from(bytes);
  const utf8 = buf.toString('utf-8');
  if (!utf8.includes('\uFFFD')) {
    return utf8;
  }
  return buf.toString('latin1');
}

/**
 * Balanced-parenthesis PDF literal string reader starting at index `startIdx` (where str[startIdx] === '(').
 */
function readPdfLiteralStringBytes(
  stream: string,
  startIdx: number
): { bytes: number[]; nextIdx: number } {
  const bytes: number[] = [];
  let depth = 0;
  let i = startIdx;

  while (i < stream.length) {
    const ch = stream[i]!;
    if (ch === '(' && depth === 0) {
      depth = 1;
      i++;
      continue;
    }

    if (ch === '\\') {
      i++;
      if (i >= stream.length) break;
      const next = stream[i]!;
      if (next === '\r') {
        if (stream[i + 1] === '\n') i += 2;
        else i++;
        continue;
      }
      if (next === '\n') {
        i++;
        continue;
      }
      if (next >= '0' && next <= '7') {
        let oct = next;
        if (
          i + 1 < stream.length &&
          stream[i + 1]! >= '0' &&
          stream[i + 1]! <= '7'
        ) {
          oct += stream[i + 1]!;
          i++;
          if (
            i + 1 < stream.length &&
            stream[i + 1]! >= '0' &&
            stream[i + 1]! <= '7'
          ) {
            oct += stream[i + 1]!;
            i++;
          }
        }
        bytes.push(parseInt(oct, 8) & 0xff);
        i++;
        continue;
      }
      if (next === 'n') bytes.push(10);
      else if (next === 'r') bytes.push(13);
      else if (next === 't') bytes.push(9);
      else if (next === 'b') bytes.push(8);
      else if (next === 'f') bytes.push(12);
      else bytes.push(next.charCodeAt(0) & 0xff);
      i++;
      continue;
    }

    if (ch === '(') {
      depth++;
      bytes.push(0x28);
      i++;
      continue;
    }

    if (ch === ')') {
      depth--;
      if (depth <= 0) {
        i++;
        break;
      }
      bytes.push(0x29);
      i++;
      continue;
    }

    if (ch === '\r') {
      bytes.push(10);
      if (stream[i + 1] === '\n') i += 2;
      else i++;
      continue;
    }

    bytes.push(ch.charCodeAt(0) & 0xff);
    i++;
  }

  return { bytes, nextIdx: i };
}

/**
 * Reads a PDF hex string `<...>` starting at `startIdx` (where stream[startIdx] === '<').
 */
function readPdfHexStringBytes(
  stream: string,
  startIdx: number
): { bytes: number[]; nextIdx: number } {
  let i = startIdx + 1;
  let hex = '';
  while (i < stream.length && stream[i] !== '>') {
    const c = stream[i]!;
    if (
      (c >= '0' && c <= '9') ||
      (c >= 'a' && c <= 'f') ||
      (c >= 'A' && c <= 'F')
    ) {
      hex += c;
    }
    i++;
  }
  if (i < stream.length && stream[i] === '>') i++;
  if (hex.length % 2 === 1) hex += '0';

  const bytes: number[] = [];
  for (let k = 0; k < hex.length; k += 2) {
    bytes.push(parseInt(hex.slice(k, k + 2), 16));
  }
  return { bytes, nextIdx: i };
}

/**
 * Parses a single PDF content stream using its page-level and document-level font maps,
 * tracking exact X/Y coordinates across `cm`, `Tm`, `Td`, `TD`, `T*` so mid-word font switches
 * (e.g. Vietnamese diacritic vowels rendered in a secondary font in separate BT..ET blocks)
 * are joined seamlessly without breaking words.
 */
function extractLinesFromContentStream(
  stream: string,
  pageFontMap: Map<string, FontCMap>,
  globalFontMap: Map<string, FontCMap>,
  cmapsByFontName: Map<string, FontCMap[]>,
  orderedFallbackCmaps: FontCMap[]
): string[] {
  if (
    !stream.includes('BT') &&
    !stream.includes('Tj') &&
    !stream.includes('TJ')
  ) {
    return [];
  }

  const lines: string[] = [];
  let currentLine = '';
  let currentFontName = '';
  let activeCmap: FontCMap | undefined = orderedFallbackCmaps[0];
  let currentFontSize = 10;
  let tmScale = 1;

  // Graphics state CTM tracking (`q`, `Q`, `cm`)
  let cmX = 0;
  let cmY = 0;
  const cmStack: Array<{ x: number; y: number }> = [];

  // Text matrix positioning (`Tm`, `Td`, `TD`)
  let tmX = 0;
  let tmY = 0;
  let lastLineY: number | null = null;
  let expectedRightX: number | null = null;

  function handleCoordinateMove(newAbsX: number, newAbsY: number) {
    if (lastLineY !== null) {
      const dy = Math.abs(newAbsY - lastLineY);
      const lineThreshold = Math.max(2.8, currentFontSize * 0.42);
      if (dy > lineThreshold) {
        if (currentLine.trim()) {
          lines.push(currentLine.trim());
          currentLine = '';
        }
        lastLineY = newAbsY;
        expectedRightX = newAbsX;
        return;
      }

      // Same visual Y line: check horizontal X jump
      if (expectedRightX !== null) {
        const dxGap = newAbsX - expectedRightX;
        // If X jumped backward to the left column on the same Y coordinate
        if (dxGap < -currentFontSize * 2.5) {
          if (currentLine.trim()) {
            lines.push(currentLine.trim());
            currentLine = '';
          }
        } else if (
          dxGap > currentFontSize * 0.55 &&
          currentLine.length > 0 &&
          !currentLine.endsWith(' ')
        ) {
          currentLine += ' ';
        }
      }
    } else {
      lastLineY = newAbsY;
    }
    expectedRightX = newAbsX;
  }

  function appendDecodedText(text: string) {
    if (!text) return;
    currentLine += text;
    if (expectedRightX !== null) {
      expectedRightX += text.length * currentFontSize * 0.48;
    }
  }

  let i = 0;
  const len = stream.length;
  const tokenStack: string[] = [];

  while (i < len) {
    const ch = stream[i]!;

    if (
      ch === ' ' ||
      ch === '\n' ||
      ch === '\r' ||
      ch === '\t' ||
      ch === '\f' ||
      ch === '\x00'
    ) {
      i++;
      continue;
    }

    if (ch === '%') {
      while (i < len && stream[i] !== '\n' && stream[i] !== '\r') i++;
      continue;
    }

    // Literal string `(...)`
    if (ch === '(') {
      const { bytes, nextIdx } = readPdfLiteralStringBytes(stream, i);
      i = nextIdx;
      const decoded = decodePdfBytesWithFontCMap(
        bytes,
        activeCmap,
        cmapsByFontName.get(currentFontName)
      );
      appendDecodedText(decoded);
      continue;
    }

    // Dict `<<` or Hex string `<...>`
    if (ch === '<') {
      if (stream[i + 1] === '<') {
        i += 2;
        continue;
      }
      const { bytes, nextIdx } = readPdfHexStringBytes(stream, i);
      i = nextIdx;
      const decoded = decodePdfBytesWithFontCMap(
        bytes,
        activeCmap,
        cmapsByFontName.get(currentFontName)
      );
      appendDecodedText(decoded);
      continue;
    }

    if (ch === '>' && stream[i + 1] === '>') {
      i += 2;
      continue;
    }

    // Array `[...]` (for `[...] TJ`)
    if (ch === '[') {
      i++;
      while (i < len && stream[i] !== ']') {
        const c = stream[i]!;
        if (c === ' ' || c === '\n' || c === '\r' || c === '\t') {
          i++;
          continue;
        }
        if (c === '(') {
          const { bytes, nextIdx } = readPdfLiteralStringBytes(stream, i);
          i = nextIdx;
          const decoded = decodePdfBytesWithFontCMap(
            bytes,
            activeCmap,
            cmapsByFontName.get(currentFontName)
          );
          appendDecodedText(decoded);
        } else if (c === '<' && stream[i + 1] !== '<') {
          const { bytes, nextIdx } = readPdfHexStringBytes(stream, i);
          i = nextIdx;
          const decoded = decodePdfBytesWithFontCMap(
            bytes,
            activeCmap,
            cmapsByFontName.get(currentFontName)
          );
          appendDecodedText(decoded);
        } else {
          let numStr = '';
          while (
            i < len &&
            stream[i] !== ']' &&
            stream[i] !== '(' &&
            stream[i] !== '<' &&
            stream[i] !== ' ' &&
            stream[i] !== '\n' &&
            stream[i] !== '\r' &&
            stream[i] !== '\t'
          ) {
            numStr += stream[i]!;
            i++;
          }
          const kern = parseFloat(numStr);
          if (!Number.isNaN(kern) && kern < -140) {
            if (currentLine.length > 0 && !currentLine.endsWith(' ')) {
              appendDecodedText(' ');
            }
          }
        }
      }
      if (i < len && stream[i] === ']') i++;
      continue;
    }

    // Read regular PDF token (operator, number, or `/Name`)
    let tok = '';
    while (
      i < len &&
      stream[i] !== ' ' &&
      stream[i] !== '\n' &&
      stream[i] !== '\r' &&
      stream[i] !== '\t' &&
      stream[i] !== '\f' &&
      stream[i] !== '(' &&
      stream[i] !== ')' &&
      stream[i] !== '<' &&
      stream[i] !== '>' &&
      stream[i] !== '[' &&
      stream[i] !== ']' &&
      stream[i] !== '%'
    ) {
      tok += stream[i]!;
      i++;
      if (tok.length > 1 && stream[i] === '/') break;
    }

    if (!tok) {
      i++;
      continue;
    }

    if (tok === 'q') {
      cmStack.push({ x: cmX, y: cmY });
      tokenStack.length = 0;
    } else if (tok === 'Q') {
      const popped = cmStack.pop();
      if (popped) {
        cmX = popped.x;
        cmY = popped.y;
      }
      tokenStack.length = 0;
    } else if (tok === 'cm') {
      const f = parseFloat(tokenStack.pop() ?? '0');
      const e = parseFloat(tokenStack.pop() ?? '0');
      tokenStack.pop();
      tokenStack.pop();
      tokenStack.pop();
      tokenStack.pop();
      if (!Number.isNaN(e) && !Number.isNaN(f)) {
        cmX += e;
        cmY += f;
      }
      tokenStack.length = 0;
    } else if (tok === 'Tf') {
      const sizeStr = tokenStack.pop() ?? '10';
      const rawFontName = tokenStack.pop() ?? '';
      const cleanFontName = rawFontName.replace(/^\//, '');
      const parsedSize = parseFloat(sizeStr);
      if (!Number.isNaN(parsedSize) && parsedSize > 0) {
        currentFontSize = parsedSize;
      }

      if (cleanFontName) {
        currentFontName = cleanFontName;
        const matchedCmap =
          pageFontMap.get(cleanFontName) ?? globalFontMap.get(cleanFontName);
        if (matchedCmap) {
          activeCmap = matchedCmap;
        } else {
          const idxMatch = cleanFontName.match(/(\d+)$/);
          if (idxMatch?.[1]) {
            const idx = parseInt(idxMatch[1], 10);
            const fallback =
              orderedFallbackCmaps[idx] ?? orderedFallbackCmaps[idx - 1];
            if (fallback) activeCmap = fallback;
          }
        }
      }
      tokenStack.length = 0;
    } else if (tok === 'Td' || tok === 'TD') {
      const ty = parseFloat(tokenStack.pop() ?? '0');
      const tx = parseFloat(tokenStack.pop() ?? '0');
      const scale = tmScale > 1 ? tmScale : 1;
      if (!Number.isNaN(tx) && !Number.isNaN(ty)) {
        tmX += tx * scale;
        tmY += ty * scale;
        handleCoordinateMove(cmX + tmX, cmY + tmY);
      }
      tokenStack.length = 0;
    } else if (tok === 'Tm') {
      const f = parseFloat(tokenStack.pop() ?? '0');
      const e = parseFloat(tokenStack.pop() ?? '0');
      const d = parseFloat(tokenStack.pop() ?? '1');
      tokenStack.pop(); // c
      tokenStack.pop(); // b
      const a = parseFloat(tokenStack.pop() ?? '1');
      const scaleCandidate = Math.max(Math.abs(a || 1), Math.abs(d || 1));
      if (!Number.isNaN(scaleCandidate) && scaleCandidate > 0) {
        tmScale = scaleCandidate;
        if (scaleCandidate > 1) {
          currentFontSize = scaleCandidate;
        }
      }
      if (!Number.isNaN(e) && !Number.isNaN(f)) {
        tmX = e;
        tmY = f;
        handleCoordinateMove(cmX + tmX, cmY + tmY);
      }
      tokenStack.length = 0;
    } else if (tok === 'T*' || tok === "'" || tok === '"') {
      if (currentLine.trim()) {
        lines.push(currentLine.trim());
        currentLine = '';
      }
      lastLineY = null;
      expectedRightX = null;
      tokenStack.length = 0;
    } else if (tok === 'BT') {
      tmX = 0;
      tmY = 0;
      tmScale = 1;
      tokenStack.length = 0;
    } else if (tok === 'ET' || tok === 'Tj' || tok === 'TJ') {
      // Do NOT force a newline on ET so mid-word font switches stay joined on the same Y coordinate
      tokenStack.length = 0;
    } else {
      tokenStack.push(tok);
      if (tokenStack.length > 16) {
        tokenStack.shift();
      }
    }
  }

  if (currentLine.trim()) {
    lines.push(currentLine.trim());
  }

  return lines;
}

/**
 * Extracts text from a PDF buffer with strict Per-Font `/ToUnicode` CMap resolution
 * and PDF 1.5+ `/ObjStm` object stream unpacking.
 */
export function extractTextFromPdfBuffer(buffer: Buffer): string {
  const rawLatin1 = buffer.toString('latin1');
  const objDictByNum = new Map<number, string>();
  const objStreamByNum = new Map<number, string>();

  // Step 1: Parse all indirect objects `<objNum> <gen> obj ... endobj`
  const objRegex = /(\d+)\s+\d+\s+obj\b([\s\S]*?)endobj/g;
  let match: RegExpExecArray | null;

  while ((match = objRegex.exec(rawLatin1)) !== null) {
    const objNum = parseInt(match[1]!, 10);
    const body = match[2]!;
    const streamMatch = body.match(
      /([\s\S]*?)stream[ \t]*(?:\r\n|\n|\r)([\s\S]*?)(?:\r\n|\n|\r)?endstream/
    );

    if (streamMatch) {
      const dictPart = streamMatch[1]!.trim();
      const streamBodyLatin1 = streamMatch[2]!;
      objDictByNum.set(objNum, dictPart);

      const streamBuf = Buffer.from(streamBodyLatin1, 'latin1');
      let decoded: string | null = null;
      try {
        decoded = zlib
          .inflateSync(streamBuf, {
            maxOutputLength: MAX_INFLATE_OUTPUT_BYTES,
          })
          .toString('latin1');
      } catch {
        try {
          decoded = zlib
            .inflateRawSync(streamBuf, {
              maxOutputLength: MAX_INFLATE_OUTPUT_BYTES,
            })
            .toString('latin1');
        } catch {
          decoded = streamBodyLatin1;
        }
      }
      if (decoded !== null) {
        objStreamByNum.set(objNum, decoded);
      }
    } else {
      objDictByNum.set(objNum, body.trim());
    }
  }

  // Step 2: Unpack PDF 1.5+ Compressed Object Streams (`/Type /ObjStm`)
  for (const [objNum, dictStr] of Array.from(objDictByNum.entries())) {
    if (!/\/Type\s*\/ObjStm\b/.test(dictStr)) continue;
    const decoded = objStreamByNum.get(objNum);
    if (!decoded) continue;

    const firstMatch = dictStr.match(/\/First\s+(\d+)/);
    if (!firstMatch?.[1]) continue;
    const firstOffset = parseInt(firstMatch[1], 10);
    if (
      Number.isNaN(firstOffset) ||
      firstOffset <= 0 ||
      firstOffset >= decoded.length
    ) {
      continue;
    }

    const headerPart = decoded.slice(0, firstOffset).trim();
    const bodyPart = decoded.slice(firstOffset);
    const tokens = headerPart.split(/\s+/);
    const entries: Array<{ id: number; offset: number }> = [];

    for (let k = 0; k + 1 < tokens.length; k += 2) {
      const id = parseInt(tokens[k]!, 10);
      const off = parseInt(tokens[k + 1]!, 10);
      if (!Number.isNaN(id) && !Number.isNaN(off)) {
        entries.push({ id, offset: off });
      }
    }

    for (let idx = 0; idx < entries.length; idx++) {
      const curr = entries[idx]!;
      const nextOff =
        idx + 1 < entries.length ? entries[idx + 1]!.offset : bodyPart.length;
      if (curr.offset >= 0 && curr.offset < bodyPart.length) {
        const subObjText = bodyPart.slice(curr.offset, nextOff).trim();
        if (!objDictByNum.has(curr.id)) {
          objDictByNum.set(curr.id, subObjText);
        }
      }
    }
  }

  // Step 3: Build isolated FontCMap for each `/ToUnicode` stream object
  const cmapByObjNum = new Map<number, FontCMap>();
  const orderedCmaps: FontCMap[] = [];
  for (const [objNum, streamText] of objStreamByNum.entries()) {
    const parsedCmap = parseSingleToUnicodeCMap(objNum, streamText);
    if (parsedCmap) {
      cmapByObjNum.set(objNum, parsedCmap);
      orderedCmaps.push(parsedCmap);
    }
  }

  // Step 4: Link Font Object IDs -> FontCMap
  const fontObjToCmap = new Map<number, FontCMap>();
  for (const [objNum, dictStr] of objDictByNum.entries()) {
    const toUniMatch = dictStr.match(/\/ToUnicode\s+(\d+)\s+\d+\s+R/);
    if (toUniMatch?.[1]) {
      const toUniObjId = parseInt(toUniMatch[1], 10);
      const cmap = cmapByObjNum.get(toUniObjId);
      if (cmap) {
        fontObjToCmap.set(objNum, cmap);
      }
    }
  }

  for (const [objNum, dictStr] of objDictByNum.entries()) {
    const descMatch = dictStr.match(
      /\/DescendantFonts\s*\[\s*(\d+)\s+\d+\s+R/
    );
    if (descMatch?.[1]) {
      const descId = parseInt(descMatch[1], 10);
      if (fontObjToCmap.has(objNum) && !fontObjToCmap.has(descId)) {
        fontObjToCmap.set(descId, fontObjToCmap.get(objNum)!);
      } else if (fontObjToCmap.has(descId) && !fontObjToCmap.has(objNum)) {
        fontObjToCmap.set(objNum, fontObjToCmap.get(descId)!);
      }
    }
  }

  // Step 5: Build Global and Per-Page/Per-XObject `/FontName -> FontCMap` lookup tables
  const globalFontMap = new Map<string, FontCMap>();
  const cmapsByFontName = new Map<string, FontCMap[]>();

  function collectFontRefsFromText(
    text: string,
    targetMap: Map<string, FontCMap>
  ) {
    const refRegex = /\/([A-Za-z0-9_.+-]+)\s+(\d+)\s+\d+\s+R/g;
    let m: RegExpExecArray | null;
    while ((m = refRegex.exec(text)) !== null) {
      const name = m[1]!;
      const targetId = parseInt(m[2]!, 10);
      const cmap = fontObjToCmap.get(targetId);
      if (cmap) {
        targetMap.set(name, cmap);
        // In globalFontMap, prefer keeping the CMap with more glyphs if name collides
        const existingGlobal = globalFontMap.get(name);
        if (!existingGlobal || cmap.map.size > existingGlobal.map.size) {
          globalFontMap.set(name, cmap);
        }
        const list = cmapsByFontName.get(name) ?? [];
        if (!list.some((c) => c.objId === cmap.objId)) {
          list.push(cmap);
          cmapsByFontName.set(name, list);
        }
      }
    }
  }

  for (const dictStr of objDictByNum.values()) {
    collectFontRefsFromText(dictStr, new Map());
  }

  function resolveResourcesFonts(
    dictStr: string,
    targetMap: Map<string, FontCMap>
  ) {
    collectFontRefsFromText(dictStr, targetMap);

    const parentRef = dictStr.match(/\/Parent\s+(\d+)\s+\d+\s+R/);
    if (parentRef?.[1]) {
      const pDict = objDictByNum.get(parseInt(parentRef[1], 10));
      if (pDict) collectFontRefsFromText(pDict, targetMap);
    }

    const resRef = dictStr.match(/\/Resources\s+(\d+)\s+\d+\s+R/);
    if (resRef?.[1]) {
      const resDict = objDictByNum.get(parseInt(resRef[1], 10));
      if (resDict) {
        collectFontRefsFromText(resDict, targetMap);
        const fontDictRef = resDict.match(/\/Font\s+(\d+)\s+\d+\s+R/);
        if (fontDictRef?.[1]) {
          const fDict = objDictByNum.get(parseInt(fontDictRef[1], 10));
          if (fDict) collectFontRefsFromText(fDict, targetMap);
        }
      }
    }

    const inlineFontRef = dictStr.match(/\/Font\s+(\d+)\s+\d+\s+R/);
    if (inlineFontRef?.[1]) {
      const fDict = objDictByNum.get(parseInt(inlineFontRef[1], 10));
      if (fDict) collectFontRefsFromText(fDict, targetMap);
    }
  }

  const contentStreamFontMaps = new Map<number, Map<string, FontCMap>>();
  const orderedContentStreamIds: number[] = [];
  const seenContentIds = new Set<number>();

  for (const [, dictStr] of objDictByNum.entries()) {
    if (!/\/Type\s*\/Page\b/.test(dictStr)) continue;

    const pageFonts = new Map<string, FontCMap>();
    resolveResourcesFonts(dictStr, pageFonts);

    const contentIds: number[] = [];
    const arrayContents = dictStr.match(/\/Contents\s*\[([\s\S]*?)\]/);
    if (arrayContents?.[1]) {
      const idRefs = arrayContents[1].match(/(\d+)\s+\d+\s+R/g) ?? [];
      for (const r of idRefs) {
        const cid = parseInt(r, 10);
        if (!Number.isNaN(cid)) contentIds.push(cid);
      }
    } else {
      const singleContent = dictStr.match(/\/Contents\s+(\d+)\s+\d+\s+R/);
      if (singleContent?.[1]) {
        const cid = parseInt(singleContent[1], 10);
        if (!Number.isNaN(cid)) contentIds.push(cid);
      }
    }

    for (const cid of contentIds) {
      contentStreamFontMaps.set(cid, pageFonts);
      if (!seenContentIds.has(cid)) {
        seenContentIds.add(cid);
        orderedContentStreamIds.push(cid);
      }
    }
  }

  // Also resolve local `/Resources` on any Form XObject or unindexed content stream
  for (const [objNum, streamText] of objStreamByNum.entries()) {
    if (cmapByObjNum.has(objNum)) continue;
    const ownDict = objDictByNum.get(objNum);
    if (ownDict && (ownDict.includes('/Resources') || ownDict.includes('/Font'))) {
      const localFonts = new Map<string, FontCMap>(
        contentStreamFontMaps.get(objNum) ?? []
      );
      resolveResourcesFonts(ownDict, localFonts);
      contentStreamFontMaps.set(objNum, localFonts);
    }
    if (!seenContentIds.has(objNum)) {
      if (streamText.includes('BT') && streamText.includes('ET')) {
        seenContentIds.add(objNum);
        orderedContentStreamIds.push(objNum);
      }
    }
  }

  // Step 6: Extract text lines from all content streams
  const allLines: string[] = [];
  for (const cid of orderedContentStreamIds) {
    const streamText = objStreamByNum.get(cid);
    if (!streamText) continue;
    const pageFontMap = contentStreamFontMaps.get(cid) ?? globalFontMap;
    const streamLines = extractLinesFromContentStream(
      streamText,
      pageFontMap,
      globalFontMap,
      cmapsByFontName,
      orderedCmaps
    );
    allLines.push(...streamLines);
  }

  return allLines
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 0)
    .join('\n');
}

/**
 * Unified entry point to extract readable resume text from an uploaded PDF, DOCX, or TXT buffer.
 */
export function extractTextFromResumeBuffer(params: {
  buffer: Buffer;
  fileName: string;
  mimeType?: string;
}): string {
  const { buffer, fileName } = params;
  if (!buffer || buffer.length === 0) return '';

  const lowerName = fileName.toLowerCase();
  const isPdfMagic =
    buffer.length >= 4 &&
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46;
  const isZipMagic =
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04;

  if (lowerName.endsWith('.docx') || isZipMagic) {
    const docxText = extractTextFromDocxBuffer(buffer);
    if (docxText.trim().length >= 10) {
      return docxText;
    }
  }

  if (lowerName.endsWith('.pdf') || isPdfMagic) {
    const pdfText = extractTextFromPdfBuffer(buffer);
    if (pdfText.trim().length >= 10) {
      return pdfText;
    }
  }

  const utf8Text = buffer
    .toString('utf-8')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, ' ')
    .trim();
  return utf8Text;
}
