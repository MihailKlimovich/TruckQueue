const KNOWN_COUNTRY_CODES = new Set([
  'EU', 'MD', 'RO', 'UA', 'PL', 'DE', 'LT', 'LV', 'EE', 'BG', 'HU', 'SK',
  'CZ', 'AT', 'IT', 'FR', 'NL', 'BE', 'ES', 'PT', 'GR', 'SE', 'FI', 'DK',
  'SI', 'HR', 'RS', 'TR', 'BY', 'RU', 'AM', 'GE', 'AZ', 'KZ', 'UZ', 'KG',
]);

export interface NormalizedPlate {
  countryCode: string;
  plate: string;
}

export function normalizePlate(input: string): NormalizedPlate {
  const cleaned = input.trim().toUpperCase().replace(/\s+/g, ' ');
  const parts = cleaned.split(' ');
  if (
    parts.length >= 2 &&
    KNOWN_COUNTRY_CODES.has(parts[0]) &&
    parts[0] !== 'EU'
  ) {
    return { countryCode: parts[0], plate: parts.slice(1).join('') };
  }
  return { countryCode: 'EU', plate: cleaned.replace(/\s+/g, '') };
}

export function parsePlateList(text: string): NormalizedPlate[] {
  const result: NormalizedPlate[] = [];
  const seen = new Set<string>();
  for (const item of text.split(/[,;\n]+/)) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    const normalized = normalizePlate(trimmed);
    if (!normalized.plate) continue;
    const key = `${normalized.countryCode} ${normalized.plate}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push(normalized);
    }
  }
  return result;
}
