"use client";

import { useMemo } from "react";

type BlockSpec = {
  count: number;
  totalCodewords: number;
  dataCodewords: number;
};

type VersionSpec = {
  version: number;
  maxBytes: number;
  alignmentCenters: number[];
  blocks: BlockSpec[];
};

// Error Correction Level M (15% recovery) capacities and RS block layouts (ISO/IEC 18004)
const VERSION_SPECS: VersionSpec[] = [
  {
    version: 1,
    maxBytes: 14,
    alignmentCenters: [],
    blocks: [{ count: 1, totalCodewords: 26, dataCodewords: 16 }],
  },
  {
    version: 2,
    maxBytes: 26,
    alignmentCenters: [6, 18],
    blocks: [{ count: 1, totalCodewords: 44, dataCodewords: 28 }],
  },
  {
    version: 3,
    maxBytes: 42,
    alignmentCenters: [6, 22],
    blocks: [{ count: 1, totalCodewords: 70, dataCodewords: 44 }],
  },
  {
    version: 4,
    maxBytes: 62,
    alignmentCenters: [6, 26],
    blocks: [{ count: 2, totalCodewords: 50, dataCodewords: 32 }],
  },
  {
    version: 5,
    maxBytes: 84,
    alignmentCenters: [6, 30],
    blocks: [{ count: 2, totalCodewords: 67, dataCodewords: 43 }],
  },
  {
    version: 6,
    maxBytes: 106,
    alignmentCenters: [6, 34],
    blocks: [{ count: 4, totalCodewords: 43, dataCodewords: 27 }],
  },
  {
    version: 7,
    maxBytes: 122,
    alignmentCenters: [6, 22, 38],
    blocks: [{ count: 4, totalCodewords: 49, dataCodewords: 31 }],
  },
  {
    version: 8,
    maxBytes: 152,
    alignmentCenters: [6, 24, 42],
    blocks: [
      { count: 2, totalCodewords: 56, dataCodewords: 38 },
      { count: 2, totalCodewords: 57, dataCodewords: 39 },
    ],
  },
  {
    version: 9,
    maxBytes: 180,
    alignmentCenters: [6, 26, 46],
    blocks: [
      { count: 3, totalCodewords: 58, dataCodewords: 36 },
      { count: 2, totalCodewords: 59, dataCodewords: 37 },
    ],
  },
  {
    version: 10,
    maxBytes: 213,
    alignmentCenters: [6, 28, 50],
    blocks: [
      { count: 4, totalCodewords: 69, dataCodewords: 43 },
      { count: 1, totalCodewords: 70, dataCodewords: 44 },
    ],
  },
];

// GF(256) lookup tables for Reed-Solomon with primitive polynomial 0x11D
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) {
      x ^= 0x11d;
    }
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function buildRsGenerator(ecCount: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < ecCount; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function computeRsEcc(data: Uint8Array, ecCount: number): Uint8Array {
  const generator = buildRsGenerator(ecCount);
  const remainder = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ remainder[0];
    remainder.copyWithin(0, 1);
    remainder[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j++) {
        remainder[j] ^= gfMul(generator[j + 1], factor);
      }
    }
  }
  return remainder;
}

function encodeDataCodewords(bytes: Uint8Array, spec: VersionSpec): Uint8Array {
  const totalDataCodewords = spec.blocks.reduce(
    (sum, b) => sum + b.count * b.dataCodewords,
    0,
  );
  const totalBits = totalDataCodewords * 8;
  const bits: number[] = [];

  const pushBits = (val: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1);
    }
  };

  // Byte mode indicator: 0100
  pushBits(0b0100, 4);
  const countBits = spec.version >= 10 ? 16 : 8;
  pushBits(bytes.length, countBits);

  for (const byte of bytes) {
    pushBits(byte, 8);
  }

  const terminatorLen = Math.min(4, totalBits - bits.length);
  pushBits(0, terminatorLen);

  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const codewords = new Uint8Array(totalDataCodewords);
  let idx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let b = 0; b < 8; b++) {
      val = (val << 1) | bits[i + b];
    }
    codewords[idx++] = val;
  }

  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (idx < totalDataCodewords) {
    codewords[idx++] = padBytes[padIdx % 2];
    padIdx++;
  }

  return codewords;
}

function interleaveBlocks(dataCodewords: Uint8Array, spec: VersionSpec): Uint8Array {
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];

  let offset = 0;
  for (const group of spec.blocks) {
    const ecCount = group.totalCodewords - group.dataCodewords;
    for (let i = 0; i < group.count; i++) {
      const block = dataCodewords.subarray(offset, offset + group.dataCodewords);
      offset += group.dataCodewords;
      dataBlocks.push(block);
      ecBlocks.push(computeRsEcc(block, ecCount));
    }
  }

  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
  const maxEcLen = Math.max(...ecBlocks.map((b) => b.length));
  const totalLen = spec.blocks.reduce((sum, g) => sum + g.count * g.totalCodewords, 0);
  const out = new Uint8Array(totalLen);

  let outIdx = 0;
  for (let i = 0; i < maxDataLen; i++) {
    for (const block of dataBlocks) {
      if (i < block.length) out[outIdx++] = block[i];
    }
  }
  for (let i = 0; i < maxEcLen; i++) {
    for (const block of ecBlocks) {
      if (i < block.length) out[outIdx++] = block[i];
    }
  }

  return out;
}

function computeFormatBits(mask: number): number {
  // EC Level M = 00
  const data = (0b00 << 3) | (mask & 7);
  let rem = data << 10;
  const poly = 0x537;
  for (let bit = 14; bit >= 10; bit--) {
    if ((rem >>> bit) & 1) {
      rem ^= poly << (bit - 10);
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function computeVersionBits(version: number): number {
  let rem = version << 12;
  const poly = 0x1f25;
  for (let bit = 17; bit >= 12; bit--) {
    if ((rem >>> bit) & 1) {
      rem ^= poly << (bit - 12);
    }
  }
  return (version << 12) | rem;
}

function maskMatches(mask: number, row: number, col: number): boolean {
  switch (mask) {
    case 0:
      return (row + col) % 2 === 0;
    case 1:
      return row % 2 === 0;
    case 2:
      return col % 3 === 0;
    case 3:
      return (row + col) % 3 === 0;
    case 4:
      return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
    case 5:
      return ((row * col) % 2) + ((row * col) % 3) === 0;
    case 6:
      return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
    default:
      return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0;
  }
}

function evaluatePenalty(matrix: Uint8Array, size: number): number {
  let penalty = 0;

  const at = (r: number, c: number) => matrix[r * size + c];

  // N1: 5+ consecutive same-color modules in rows/cols
  for (let r = 0; r < size; r++) {
    let runColor = at(r, 0);
    let runLen = 1;
    for (let c = 1; c < size; c++) {
      const color = at(r, c);
      if (color === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = color;
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  for (let c = 0; c < size; c++) {
    let runColor = at(0, c);
    let runLen = 1;
    for (let r = 1; r < size; r++) {
      const color = at(r, c);
      if (color === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = color;
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  // N2: 2x2 same-color blocks
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const color = at(r, c);
      if (
        color === at(r, c + 1) &&
        color === at(r + 1, c) &&
        color === at(r + 1, c + 1)
      ) {
        penalty += 3;
      }
    }
  }

  // N3: Finder-like 1:1:3:1:1 patterns
  const matchesFinderPattern = (get: (offset: number) => number): boolean => {
    const a =
      get(0) === 1 &&
      get(1) === 0 &&
      get(2) === 1 &&
      get(3) === 1 &&
      get(4) === 1 &&
      get(5) === 0 &&
      get(6) === 1;
    if (!a) return false;
    const whiteBefore = get(-4) === 0 && get(-3) === 0 && get(-2) === 0 && get(-1) === 0;
    const whiteAfter = get(7) === 0 && get(8) === 0 && get(9) === 0 && get(10) === 0;
    return whiteBefore || whiteAfter;
  };

  for (let r = 0; r < size; r++) {
    for (let c = 0; c <= size - 11; c++) {
      if (
        matchesFinderPattern((o) => {
          const idx = c + 4 + o;
          return idx >= 0 && idx < size ? at(r, idx) : 0;
        })
      ) {
        penalty += 40;
      }
    }
  }

  for (let c = 0; c < size; c++) {
    for (let r = 0; r <= size - 11; r++) {
      if (
        matchesFinderPattern((o) => {
          const idx = r + 4 + o;
          return idx >= 0 && idx < size ? at(idx, c) : 0;
        })
      ) {
        penalty += 40;
      }
    }
  }

  // N4: Dark module ratio
  let darkCount = 0;
  for (let i = 0; i < matrix.length; i++) {
    if (matrix[i] === 1) darkCount++;
  }
  const percent = (darkCount * 100) / matrix.length;
  const prev5 = Math.floor(Math.abs(percent - 50) / 5);
  penalty += prev5 * 10;

  return penalty;
}

export function encodeQrMatrix(value: string): { size: number; modules: Uint8Array } | null {
  const bytes = new TextEncoder().encode(value);
  const spec = VERSION_SPECS.find((v) => bytes.length <= v.maxBytes);
  if (!spec) return null;

  const size = spec.version * 4 + 17;
  const base = new Uint8Array(size * size);
  const isFunction = new Uint8Array(size * size);

  const setFunction = (r: number, c: number, dark: boolean) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    base[r * size + c] = dark ? 1 : 0;
    isFunction[r * size + c] = 1;
  };

  const drawFinder = (topR: number, leftC: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = topR + dr;
        const c = leftC + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const isBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const isCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFunction(r, c, inOuter && (isBorder || isCenter));
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment patterns
  const centers = spec.alignmentCenters;
  for (const rCenter of centers) {
    for (const cCenter of centers) {
      const overlapsTopLeft = rCenter <= 8 && cCenter <= 8;
      const overlapsTopRight = rCenter <= 8 && cCenter >= size - 9;
      const overlapsBottomLeft = rCenter >= size - 9 && cCenter <= 8;
      if (overlapsTopLeft || overlapsTopRight || overlapsBottomLeft) continue;

      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const isDark =
            Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
          setFunction(rCenter + dr, cCenter + dc, isDark);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    const dark = i % 2 === 0;
    if (!isFunction[6 * size + i]) setFunction(6, i, dark);
    if (!isFunction[i * size + 6]) setFunction(i, 6, dark);
  }

  // Dark module
  setFunction(size - 8, 8, true);

  // Reserve format info modules
  for (let i = 0; i <= 8; i++) {
    if (!isFunction[8 * size + i]) setFunction(8, i, false);
    if (!isFunction[i * size + 8]) setFunction(i, 8, false);
  }
  for (let i = 0; i < 8; i++) {
    if (!isFunction[8 * size + (size - 1 - i)]) setFunction(8, size - 1 - i, false);
    if (!isFunction[(size - 1 - i) * size + 8]) setFunction(size - 1 - i, 8, false);
  }

  // Version info for v7+
  if (spec.version >= 7) {
    const versionBits = computeVersionBits(spec.version);
    for (let i = 0; i < 18; i++) {
      const dark = ((versionBits >>> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = (i % 3) + size - 11;
      setFunction(a, b, dark);
      setFunction(b, a, dark);
    }
  }

  const dataCodewords = encodeDataCodewords(bytes, spec);
  const fullCodewords = interleaveBlocks(dataCodewords, spec);

  // Place data bits in zig-zag order
  let bitIndex = 0;
  const totalBits = fullCodewords.length * 8;
  for (let rightCol = size - 1; rightCol >= 1; rightCol -= 2) {
    if (rightCol === 6) rightCol = 5;
    const upward = ((size - 1 - rightCol) / 2) % 2 === 0;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (const dc of [0, -1]) {
        const c = rightCol + dc;
        if (isFunction[r * size + c]) continue;
        let dark = false;
        if (bitIndex < totalBits) {
          const byte = fullCodewords[bitIndex >>> 3];
          dark = ((byte >>> (7 - (bitIndex & 7))) & 1) === 1;
          bitIndex++;
        }
        base[r * size + c] = dark ? 1 : 0;
      }
    }
  }

  const applyFormatInfo = (target: Uint8Array, mask: number) => {
    const fmt = computeFormatBits(mask);
    for (let i = 0; i < 15; i++) {
      const dark = ((fmt >>> i) & 1) === 1 ? 1 : 0;
      // Vertical copy (top-left + bottom-left)
      if (i < 6) target[i * size + 8] = dark;
      else if (i < 8) target[(i + 1) * size + 8] = dark;
      else target[(size - 15 + i) * size + 8] = dark;

      // Horizontal copy (top-right + top-left)
      if (i < 8) target[8 * size + (size - 1 - i)] = dark;
      else if (i < 9) target[8 * size + 7] = dark;
      else target[8 * size + (14 - i)] = dark;
    }
  };

  let bestMask = 0;
  let bestPenalty = Number.POSITIVE_INFINITY;
  let bestMatrix = base;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = new Uint8Array(base);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!isFunction[r * size + c] && maskMatches(mask, r, c)) {
          candidate[r * size + c] ^= 1;
        }
      }
    }
    applyFormatInfo(candidate, mask);
    const penalty = evaluatePenalty(candidate, size);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMask = mask;
      bestMatrix = candidate;
    }
  }

  void bestMask;
  return { size, modules: bestMatrix };
}

export function QrCodeSvg({
  value,
  size = 160,
  label,
  className,
}: {
  value: string;
  size?: number;
  label?: string;
  className?: string;
}) {
  const qr = useMemo(() => encodeQrMatrix(value), [value]);

  if (!qr) {
    return (
      <div
        className={`flex items-center justify-center rounded border bg-white p-3 text-xs text-black ${className ?? ""}`}
        style={{ width: size, height: size }}
      >
        QR unavailable
      </div>
    );
  }

  const quietZone = 4;
  const totalSize = qr.size + quietZone * 2;
  const parts: string[] = [];

  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (qr.modules[r * qr.size + c] === 1) {
        parts.push(`M${c + quietZone},${r + quietZone}h1v1h-1z`);
      }
    }
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${totalSize} ${totalSize}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      role="img"
      aria-label={label ?? `QR code for ticket ${value}`}
      className={`rounded-md bg-white p-1 border ${className ?? ""}`}
    >
      <rect width={totalSize} height={totalSize} fill="#ffffff" />
      <path d={parts.join("")} fill="#000000" />
    </svg>
  );
}
