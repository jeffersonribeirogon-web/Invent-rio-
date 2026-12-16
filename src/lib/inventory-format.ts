import { format } from 'date-fns';
import type { InventoryList, ReferenceItem } from './types';

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function findHeaderByKeywords(headers: string[], keywords: string[]): string | null {
  for (const keyword of keywords) {
    const exact = headers.find((h) => normalizeText(h) === keyword);
    if (exact) return exact;
  }
  for (const keyword of keywords) {
    const partial = headers.find((h) => normalizeText(h).includes(keyword));
    if (partial) return partial;
  }
  return null;
}

export function findLotHeader(headers: string[]): string | null {
  return findHeaderByKeywords(headers, ['lote', 'lot', 'batch']);
}

export function findCompoundHeader(headers: string[]): string | null {
  return findHeaderByKeywords(headers, ['composto', 'compound', 'material', 'codigo', 'cod']);
}

export function findWeightHeader(headers: string[]): string | null {
  return findHeaderByKeywords(headers, ['peso', 'weight', 'massa', 'kg', 'qtd']);
}

export function detectCsvDelimiter(headerLine: string): string {
  const candidates = [';', ',', '\t'];
  let bestDelimiter = ',';
  let bestCount = 0;

  for (const delimiter of candidates) {
    let count = 0;
    let inQuotes = false;
    for (let i = 0; i < headerLine.length; i++) {
      const ch = headerLine[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (!inQuotes && ch === delimiter) {
        count++;
      }
    }
    if (count > bestCount) {
      bestCount = count;
      bestDelimiter = delimiter;
    }
  }

  return bestDelimiter;
}

function parseCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function deduplicateHeaders(rawHeaders: string[]): string[] {
  const seen = new Map<string, number>();
  const result: string[] = [];

  for (let i = 0; i < rawHeaders.length; i++) {
    const trimmed = rawHeaders[i].trim();
    if (!trimmed) continue;
    const count = seen.get(trimmed) ?? 0;
    seen.set(trimmed, count + 1);
    result.push(count === 0 ? trimmed : `${trimmed} (${count + 1})`);
  }

  return result;
}

export function parseCsvText(rawContent: string): {
  headers: string[];
  rows: Record<string, string>[];
  delimiter: string;
} {
  const cleanContent = rawContent.replace(/^\uFEFF/, '');
  const lines = cleanContent.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) {
    return { headers: [], rows: [], delimiter: ',' };
  }

  const delimiter = detectCsvDelimiter(lines[0]);
  const headers = deduplicateHeaders(parseCsvLine(lines[0], delimiter));
  const rawRows = lines.slice(1).map((line) => parseCsvLine(line, delimiter));

  const rows = rawRows.map((row) => {
    const rowObject: Record<string, string> = {};
    for (let index = 0; index < headers.length; index++) {
      rowObject[headers[index]] = row[index] ?? '';
    }
    return rowObject;
  });

  return { headers, rows, delimiter };
}

export async function parseSpreadsheetBuffer(buffer: ArrayBuffer): Promise<{
  headers: string[];
  rows: Record<string, string>[];
}> {
  const XLSX = await import('xlsx');
  const workbook = XLSX.read(buffer, { type: 'array', raw: false });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return { headers: [], rows: [] };
  }
  const sheet = workbook.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json<string[]>(sheet, {
    header: 1,
    raw: false,
    defval: '',
  });

  if (matrix.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = deduplicateHeaders(matrix[0].map((cell) => String(cell ?? '')));
  const rows: Record<string, string>[] = [];

  for (let rowIdx = 1; rowIdx < matrix.length; rowIdx++) {
    const row = matrix[rowIdx];
    let hasContent = false;
    for (let c = 0; c < row.length; c++) {
      if (String(row[c] ?? '').trim() !== '') {
        hasContent = true;
        break;
      }
    }
    if (!hasContent) continue;

    const rowObject: Record<string, string> = {};
    for (let index = 0; index < headers.length; index++) {
      rowObject[headers[index]] = String(row[index] ?? '').trim();
    }
    rows.push(rowObject);
  }

  return { headers, rows };
}

export function buildLotLookupMap(items: ReferenceItem[]): Map<string, number> {
  const map = new Map<string, number>();
  for (let i = 0; i < items.length; i++) {
    const key = (items[i].lotNumber ?? '').trim();
    if (key && !map.has(key)) {
      map.set(key, i);
    }
  }
  return map;
}

export function findMatchingItemIndexWithMap(
  lotLookupMap: Map<string, number>,
  scannedLot: string
): number {
  const target = scannedLot.trim();
  if (!target) return -1;

  const exactIndex = lotLookupMap.get(target);
  if (exactIndex !== undefined) return exactIndex;

  // Fallback: base file may store 7-digit lot prefixed with '1' (e.g. '1' + 6-digit lot)
  const prefixedIndex = lotLookupMap.get(`1${target}`);
  if (prefixedIndex !== undefined) return prefixedIndex;

  // Fallback: target may include leading '1' when base stored 6 digits
  if (target.startsWith('1') && target.length >= 7) {
    const strippedIndex = lotLookupMap.get(target.substring(1, 7));
    if (strippedIndex !== undefined) return strippedIndex;
  }

  return -1;
}

export function findMatchingItemIndex(items: ReferenceItem[], scannedLot: string): number {
  return findMatchingItemIndexWithMap(buildLotLookupMap(items), scannedLot);
}

export function formatLotForBaseList(lot: string, items: ReferenceItem[]): string {
  const trimmed = lot.trim();
  if (!trimmed) return trimmed;

  const lengthCounts = new Map<number, number>();
  const startsWithOneByLength = new Map<number, number>();
  let totalBaseLots = 0;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.status === 'off-list-found' || !item.lotNumber) continue;
    const val = item.lotNumber.trim();
    if (!/^\d+$/.test(val)) continue;

    totalBaseLots++;
    const len = val.length;
    lengthCounts.set(len, (lengthCounts.get(len) ?? 0) + 1);
    if (val.startsWith('1')) {
      startsWithOneByLength.set(len, (startsWithOneByLength.get(len) ?? 0) + 1);
    }
  }

  if (totalBaseLots === 0) return trimmed;

  let dominantLength = 0;
  let dominantCount = 0;
  for (const [len, count] of lengthCounts.entries()) {
    if (count > dominantCount) {
      dominantLength = len;
      dominantCount = count;
    }
  }

  if (dominantLength > 0 && dominantCount / totalBaseLots >= 0.7) {
    const startsWithOneCount = startsWithOneByLength.get(dominantLength) ?? 0;

    if (
      dominantLength === 7 &&
      trimmed.length === 6 &&
      startsWithOneCount / dominantCount >= 0.8
    ) {
      return `1${trimmed}`;
    }

    if (/^\d+$/.test(trimmed) && trimmed.length < dominantLength) {
      return trimmed.padStart(dominantLength, '0');
    }
  }

  return trimmed;
}

export function formatWeightForBaseList(
  weight: string,
  items: ReferenceItem[],
  weightHeader: string | null
): string {
  const trimmed = weight.trim();
  if (!trimmed || !weightHeader) return trimmed;

  let commaDecimals = 0;
  let dotDecimals = 0;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.status === 'off-list-found') continue;
    const w = (item.data[weightHeader] ?? '').trim();
    if (!w) continue;
    if (/^\d+,\d+$/.test(w)) commaDecimals++;
    else if (/^\d+\.\d+$/.test(w)) dotDecimals++;
  }

  if (commaDecimals > dotDecimals) {
    return trimmed.replace('.', ',');
  }
  if (dotDecimals > commaDecimals) {
    return trimmed.replace(',', '.');
  }
  return trimmed;
}

function getStatusLabel(status: ReferenceItem['status']): string {
  if (status === 'found') return 'Encontrado';
  if (status === 'off-list-found') return 'Fora do Coin Mix';
  return 'Pendente';
}

export function buildCsvReport(inventoryData: InventoryList): string {
  const headers = inventoryData.headers || [];
  const delimiter = inventoryData.sourceDelimiter || ',';
  const csvHeaders = [...headers, 'Status', 'Local Leitura', 'Data Leitura'];

  const escapeCell = (cell: string | undefined | null) => {
    const cellValue = cell === null || cell === undefined ? '' : String(cell);
    if (
      cellValue.includes(delimiter) ||
      /[",\n\r]/.test(cellValue)
    ) {
      return `"${cellValue.replace(/"/g, '""')}"`;
    }
    return cellValue;
  };

  const headerLine = csvHeaders.map(escapeCell).join(delimiter);
  const items = inventoryData.items || [];
  const rows: string[] = new Array(items.length);

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const baseCells = headers.map((header) => escapeCell(item.data[header]));
    const status = escapeCell(getStatusLabel(item.status));
    const location = escapeCell(item.scanLocation);
    const timestamp = escapeCell(
      item.scanTimestamp ? format(new Date(item.scanTimestamp), 'yyyy-MM-dd HH:mm:ss') : ''
    );
    rows[i] = [...baseCells, status, location, timestamp].join(delimiter);
  }

  return [headerLine, ...rows].join('\n');
}

export async function exportInventoryToExcel(
  inventoryData: InventoryList,
  fileName: string
): Promise<void> {
  const XLSX = await import('xlsx');
  const headers = inventoryData.headers || [];
  const lotHeader = findLotHeader(headers) || (headers.length > 0 ? headers[0] : null);
  const lotColumnIndex = lotHeader ? headers.indexOf(lotHeader) : -1;

  const allHeaders = [...headers, 'Status', 'Local Leitura', 'Data Leitura'];
  const aoa: string[][] = [allHeaders];

  for (const item of inventoryData.items || []) {
    const baseCells = headers.map((header) => String(item.data[header] ?? ''));
    const status = getStatusLabel(item.status);
    const location = String(item.scanLocation ?? '');
    const timestamp = item.scanTimestamp
      ? format(new Date(item.scanTimestamp), 'dd/MM/yyyy HH:mm:ss')
      : '';
    aoa.push([...baseCells, status, location, timestamp]);
  }

  const worksheet = XLSX.utils.aoa_to_sheet(aoa);

  // Preserve exact string formatting for lots (and any leading-zero values) so Excel never drops zeros or alters lot IDs.
  const range = XLSX.utils.decode_range(worksheet['!ref'] || 'A1');
  for (let row = 1; row <= range.e.r; row++) {
    for (let col = 0; col <= range.e.c; col++) {
      const cellAddress = XLSX.utils.encode_cell({ r: row, c: col });
      const cell = worksheet[cellAddress];
      if (!cell) continue;
      const strVal = String(cell.v ?? '');
      const isLotColumn = col === lotColumnIndex;
      const hasLeadingZero = /^0\d+$/.test(strVal);

      if (isLotColumn || hasLeadingZero) {
        cell.t = 's';
        cell.v = strVal;
        cell.z = '@';
      }
    }
  }

  worksheet['!cols'] = allHeaders.map((header, colIdx) => {
    let maxLen = header.length;
    for (let rowIdx = 1; rowIdx < aoa.length; rowIdx++) {
      const len = String(aoa[rowIdx][colIdx] ?? '').length;
      if (len > maxLen) maxLen = len;
    }
    return { wch: Math.min(Math.max(maxLen + 3, 12), 40) };
  });

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Inventario');
  XLSX.writeFile(workbook, fileName);
}
