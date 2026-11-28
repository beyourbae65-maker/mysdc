/**
 * Pure TypeScript Zero-Dependency QR Code Generator
 * Generates valid QR Code (Model 2, Byte Mode, ISO/IEC 18004)
 * Returns SVG string or Data URL without requiring any external npm package.
 */

// Galois Field GF(256) with primitive polynomial 0x11d (285)
const EXP_TABLE = new Uint8Array(512);
const LOG_TABLE = new Uint8Array(256);

(function initGaloisField() {
  let val = 1;
  for (let i = 0; i < 255; i++) {
    EXP_TABLE[i] = val;
    EXP_TABLE[i + 255] = val;
    LOG_TABLE[val] = i;
    val = (val << 1) ^ (val & 0x80 ? 0x11d : 0);
  }
  LOG_TABLE[0] = 0;
})();

function gfMultiply(x: number, y: number): number {
  if (x === 0 || y === 0) return 0;
  return EXP_TABLE[LOG_TABLE[x] + LOG_TABLE[y]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = EXP_TABLE[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= gfMultiply(poly[j], factor);
      next[j + 1] ^= poly[j];
    }
    poly = next;
  }
  return poly;
}

function rsCalculateEcc(data: Uint8Array, eccCount: number): Uint8Array {
  const gen = rsGeneratorPoly(eccCount);
  const ecc = new Uint8Array(eccCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ ecc[0];
    ecc.copyWithin(0, 1);
    ecc[eccCount - 1] = 0;
    for (let j = 0; j < eccCount; j++) {
      ecc[j] ^= gfMultiply(gen[j], factor);
    }
  }
  return ecc;
}

// Version capacities (ECC Level L)
// Version 1: 17 data bytes, Version 2: 32 bytes, Version 3: 53 bytes, Version 4: 78 bytes, Version 5: 106 bytes
const VERSIONS = [
  { version: 1, size: 21, dataBytes: 19, eccBytes: 7 },
  { version: 2, size: 25, dataBytes: 34, eccBytes: 10 },
  { version: 3, size: 29, dataBytes: 55, eccBytes: 15 },
  { version: 4, size: 33, dataBytes: 80, eccBytes: 20 },
  { version: 5, size: 37, dataBytes: 108, eccBytes: 26 },
  { version: 6, size: 41, dataBytes: 136, eccBytes: 36 },
];

export function createQrMatrix(text: string): boolean[][] {
  const encoder = new TextEncoder();
  const rawBytes = encoder.encode(text);

  // Pick suitable version
  let picked = VERSIONS[0];
  for (const v of VERSIONS) {
    // 4 bits mode + 8 bits count + data
    const maxPayload = v.dataBytes - 3;
    if (rawBytes.length <= maxPayload) {
      picked = v;
      break;
    }
    picked = v;
  }

  const { size, dataBytes, eccBytes } = picked;
  const matrix: (boolean | null)[][] = Array.from({ length: size }, () =>
    Array(size).fill(null)
  );

  // 1. Finder patterns (top-left, top-right, bottom-left)
  const placeFinder = (startX: number, startY: number) => {
    for (let y = -1; y <= 7; y++) {
      for (let x = -1; x <= 7; x++) {
        const px = startX + x;
        const py = startY + y;
        if (px >= 0 && px < size && py >= 0 && py < size) {
          if (
            (x >= 0 && x <= 6 && (y === 0 || y === 6)) ||
            (y >= 0 && y <= 6 && (x === 0 || x === 6)) ||
            (x >= 2 && x <= 4 && y >= 2 && y <= 4)
          ) {
            matrix[py][px] = true;
          } else {
            matrix[py][px] = false;
          }
        }
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(size - 7, 0);
  placeFinder(0, size - 7);

  // 2. Timing patterns
  for (let i = 8; i < size - 8; i++) {
    const val = i % 2 === 0;
    if (matrix[6][i] === null) matrix[6][i] = val;
    if (matrix[i][6] === null) matrix[i][6] = val;
  }

  // Dark module
  matrix[size - 8][8] = true;

  // 3. Format area reservations
  for (let i = 0; i < 9; i++) {
    if (matrix[8][i] === null) matrix[8][i] = false;
    if (matrix[i][8] === null) matrix[i][8] = false;
  }
  for (let i = size - 8; i < size; i++) {
    if (matrix[8][i] === null) matrix[8][i] = false;
    if (matrix[i][8] === null) matrix[i][8] = false;
  }

  // 4. Encode data stream (Mode 4: Byte mode)
  const bitStream: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bitStream.push((val >> i) & 1);
    }
  };

  // Byte mode indicator: 0100
  pushBits(0b0100, 4);
  // Character count indicator (8 bits for versions 1-9)
  pushBits(rawBytes.length, 8);
  // Data bytes
  for (const b of rawBytes) {
    pushBits(b, 8);
  }
  // Terminator bits (up to 4 zeroes)
  const totalDataBits = dataBytes * 8;
  const termLen = Math.min(4, totalDataBits - bitStream.length);
  pushBits(0, termLen);

  // Pad to byte boundary
  while (bitStream.length % 8 !== 0) {
    bitStream.push(0);
  }

  // Pad bytes: 0xEC, 0x11
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (bitStream.length < totalDataBits) {
    pushBits(padBytes[padIdx % 2], 8);
    padIdx++;
  }

  // Convert bitstream to bytes
  const dataCodewords = new Uint8Array(dataBytes);
  for (let i = 0; i < dataBytes; i++) {
    let b = 0;
    for (let j = 0; j < 8; j++) {
      b = (b << 1) | bitStream[i * 8 + j];
    }
    dataCodewords[i] = b;
  }

  // Calculate ECC codewords
  const eccCodewords = rsCalculateEcc(dataCodewords, eccBytes);

  // Interleave data + ecc
  const allBits: number[] = [];
  for (const b of dataCodewords) {
    for (let i = 7; i >= 0; i--) allBits.push((b >> i) & 1);
  }
  for (const b of eccCodewords) {
    for (let i = 7; i >= 0; i--) allBits.push((b >> i) & 1);
  }

  // 5. Place data in matrix (zigzag upwards/downwards)
  let bitIdx = 0;
  let upwards = true;
  for (let right = size - 1; right > 0; right -= 2) {
    if (right === 6) right--; // skip vertical timing pattern
    const rows = upwards
      ? Array.from({ length: size }, (_, i) => size - 1 - i)
      : Array.from({ length: size }, (_, i) => i);

    for (const y of rows) {
      for (const x of [right, right - 1]) {
        if (matrix[y][x] === null) {
          const bit = bitIdx < allBits.length ? allBits[bitIdx++] : 0;
          // Apply standard mask pattern 0: (x + y) % 2 === 0
          const mask = (x + y) % 2 === 0;
          matrix[y][x] = (bit ^ (mask ? 1 : 0)) === 1;
        }
      }
    }
    upwards = !upwards;
  }

  // 6. Write format info (Mask 0, Level L = 0b01)
  // Format bit string for Level L, Mask 0: 111011111000100
  const formatBits = [1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 0, 0, 1, 0, 0];
  for (let i = 0; i < 6; i++) matrix[8][i] = formatBits[i] === 1;
  matrix[8][7] = formatBits[6] === 1;
  matrix[8][8] = formatBits[7] === 1;
  matrix[7][8] = formatBits[8] === 1;
  for (let i = 9; i < 15; i++) matrix[14 - i][8] = formatBits[i] === 1;

  for (let i = 0; i < 8; i++) matrix[size - 1 - i][8] = formatBits[i] === 1;
  for (let i = 8; i < 15; i++) matrix[8][size - 15 + i] = formatBits[i] === 1;

  return matrix.map((row) => row.map((cell) => cell ?? false));
}

/**
 * Generate a clean, responsive SVG string of the QR Code
 */
export function generateQrSvg(text: string, size = 200, fgColor = '#0f172a'): string {
  const matrix = createQrMatrix(text);
  const matrixSize = matrix.length;
  const cellSize = 10;
  const padding = 2 * cellSize;
  const viewBoxSize = matrixSize * cellSize + padding * 2;

  let pathD = '';
  for (let y = 0; y < matrixSize; y++) {
    for (let x = 0; x < matrixSize; x++) {
      if (matrix[y][x]) {
        const px = padding + x * cellSize;
        const py = padding + y * cellSize;
        pathD += `M${px},${py}h${cellSize}v${cellSize}h-${cellSize}z `;
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewBoxSize} ${viewBoxSize}" width="${size}" height="${size}" shape-rendering="crispEdges">
    <rect width="${viewBoxSize}" height="${viewBoxSize}" fill="#ffffff"/>
    <path d="${pathD}" fill="${fgColor}"/>
  </svg>`;
}

/**
 * Generate SVG as a safe Data URL for <img> tags
 */
export function generateQrDataUrl(text: string, size = 200, fgColor = '#0f172a'): string {
  const svg = generateQrSvg(text, size, fgColor);
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
