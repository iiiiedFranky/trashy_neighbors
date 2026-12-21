export const BIN_IDS = ['trash', 'yard_waste', 'recycling'] as const;

export type BinId = (typeof BIN_IDS)[number];

export const BIN_COLOR_OPTIONS = [
  { name: 'Slate', value: '#59645B' },
  { name: 'Forest', value: '#48704E' },
  { name: 'Blue', value: '#477DA2' },
  { name: 'Terracotta', value: '#A64F32' },
  { name: 'Purple', value: '#80529B' },
  { name: 'Amber', value: '#9A6D00' },
  { name: 'Teal', value: '#207A75' },
  { name: 'Berry', value: '#9E4560' },
] as const;

export type BinColor = (typeof BIN_COLOR_OPTIONS)[number]['value'];
export type BinColors = Record<BinId, BinColor>;

export const DEFAULT_BIN_COLORS: BinColors = {
  trash: '#59645B',
  yard_waste: '#48704E',
  recycling: '#477DA2',
};

export type BinCatalogItem = {
  id: string;
  label: string;
};

export type BinDefinition = {
  id: BinId;
  label: string;
  acceptedItems: readonly BinCatalogItem[];
  prohibitedItems: readonly BinCatalogItem[];
};

export type BinRuleSelection = {
  accepted: string[];
  prohibited: string[];
};

export type BinRules = Record<BinId, BinRuleSelection>;

export const PICKUP_DAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const;

export type PickupDay = (typeof PICKUP_DAYS)[number];

export const PICKUP_FREQUENCIES = [
  'every_week',
  'every_other_week',
  'once_a_month',
] as const;

export type PickupFrequency = (typeof PICKUP_FREQUENCIES)[number];
export type PickupAlternateWeekStart = 'first' | 'second';

export type PickupScheduleEntry = {
  day: PickupDay;
  time: string;
  binFrequencies: Partial<Record<BinId, PickupFrequency>>;
  binFrequencyStartWeeks: Partial<Record<BinId, PickupAlternateWeekStart>>;
  bins: BinId[];
};

export const PICKUP_FREQUENCY_LABELS: Record<PickupFrequency, string> = {
  every_week: 'Every week',
  every_other_week: 'Every other week',
  once_a_month: 'Once a month',
};

export const PICKUP_DAY_LABELS: Record<PickupDay, string> = {
  monday: 'Monday',
  tuesday: 'Tuesday',
  wednesday: 'Wednesday',
  thursday: 'Thursday',
  friday: 'Friday',
  saturday: 'Saturday',
  sunday: 'Sunday',
};

export const BIN_CATALOG: readonly BinDefinition[] = [
  {
    id: 'trash',
    label: 'Trash',
    acceptedItems: [
      {
        id: 'general_non_recyclable',
        label:
          'General non-recyclable waste (not recycling, yard waste, or food waste)',
      },
      { id: 'household_items', label: 'Household items' },
      { id: 'styrofoam', label: 'Styrofoam' },
      {
        id: 'small_non_hazardous_items',
        label: 'Small non-hazardous odds and ends',
      },
    ],
    prohibitedItems: [
      { id: 'dirt', label: 'Dirt' },
      { id: 'rocks', label: 'Rocks' },
      { id: 'concrete', label: 'Concrete' },
      { id: 'sod', label: 'Sod' },
      { id: 'hot_ashes', label: 'Hot ashes' },
      { id: 'chemicals', label: 'Chemicals' },
      { id: 'pesticides', label: 'Pesticides' },
      { id: 'paint', label: 'Paint' },
      { id: 'motor_oil', label: 'Motor oil' },
      { id: 'cleaners', label: 'Cleaners' },
      { id: 'sharps_needles', label: 'Sharps and needles' },
      { id: 'batteries', label: 'Batteries' },
    ],
  },
  {
    id: 'yard_waste',
    label: 'Yard Waste',
    acceptedItems: [
      { id: 'branches', label: 'Branches' },
      { id: 'brush', label: 'Brush' },
      { id: 'roots', label: 'Roots' },
      { id: 'produce', label: 'Produce' },
      { id: 'grains', label: 'Grains' },
      { id: 'protein_scraps', label: 'Protein scraps' },
      { id: 'beverage_kitchen_scraps', label: 'Beverage and kitchen scraps' },
      { id: 'plants', label: 'Plants' },
      { id: 'garden_trimmings', label: 'Garden trimmings' },
    ],
    prohibitedItems: [
      { id: 'noxious_weeds', label: 'Noxious weeds' },
      { id: 'invasive_plants', label: 'Invasive plants' },
      {
        id: 'landscaping_building_materials',
        label: 'Landscaping and building materials',
      },
      { id: 'bags_compostable_items', label: 'Bags and compostable items' },
      { id: 'pet_waste', label: 'Pet waste' },
      { id: 'regular_garbage', label: 'Regular garbage' },
      { id: 'glass', label: 'Glass' },
      { id: 'metal', label: 'Metal' },
      { id: 'hazardous_materials', label: 'Hazardous materials' },
      { id: 'oil', label: 'Oil' },
    ],
  },
  {
    id: 'recycling',
    label: 'Recycling',
    acceptedItems: [
      { id: 'paper', label: 'Paper' },
      { id: 'cardboard', label: 'Cardboard' },
      { id: 'cartons', label: 'Cartons' },
      { id: 'plastics', label: 'Plastics' },
      { id: 'metals', label: 'Metals' },
    ],
    prohibitedItems: [
      { id: 'glass', label: 'Glass' },
      { id: 'plastic_bags_film_wraps', label: 'Plastic bags, film, and wraps' },
      { id: 'foam_styrofoam', label: 'Foam and Styrofoam' },
      { id: 'yard_waste', label: 'Yard waste' },
      { id: 'food_scraps', label: 'Food scraps' },
      { id: 'batteries', label: 'Batteries' },
      { id: 'electronics', label: 'Electronics' },
      { id: 'light_bulbs', label: 'Light bulbs' },
      {
        id: 'hazardous_chemical_containers',
        label: 'Hazardous chemical containers',
      },
    ],
  },
];

export const MIN_SEARCH_RADIUS_MILES = 0.05;
export const MAX_SEARCH_RADIUS_MILES = 0.25;
export const SEARCH_RADIUS_STEP_MILES = 0.05;
export const DEFAULT_SEARCH_RADIUS_MILES = 0.1;

export function createEmptyBinRules(): BinRules {
  return {
    trash: { accepted: [], prohibited: [] },
    yard_waste: { accepted: [], prohibited: [] },
    recycling: { accepted: [], prohibited: [] },
  };
}

export function isBinId(value: unknown): value is BinId {
  return (
    typeof value === 'string' &&
    (BIN_IDS as readonly string[]).includes(value)
  );
}

export function isBinColor(value: unknown): value is BinColor {
  return BIN_COLOR_OPTIONS.some((color) => color.value === value);
}

export function normalizeBinColors(value: unknown): BinColors {
  const colors = { ...DEFAULT_BIN_COLORS };
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return colors;
  }

  const storedColors = value as Record<string, unknown>;
  for (const binId of BIN_IDS) {
    if (isBinColor(storedColors[binId])) {
      colors[binId] = storedColors[binId];
    }
  }
  return colors;
}

export function isPickupDay(value: unknown): value is PickupDay {
  return (
    typeof value === 'string' &&
    (PICKUP_DAYS as readonly string[]).includes(value)
  );
}

export function isPickupFrequency(
  value: unknown,
): value is PickupFrequency {
  return (
    typeof value === 'string' &&
    (PICKUP_FREQUENCIES as readonly string[]).includes(value)
  );
}

export function filterPickupFrequencies(
  frequencies: Partial<Record<BinId, PickupFrequency>>,
  bins: readonly BinId[],
): Partial<Record<BinId, PickupFrequency>> {
  const filtered: Partial<Record<BinId, PickupFrequency>> = {};
  for (const binId of bins) {
    const frequency = frequencies[binId];
    if (frequency) {
      filtered[binId] = frequency;
    }
  }
  return filtered;
}

export function filterPickupFrequencyStartWeeks(
  starts: Partial<Record<BinId, PickupAlternateWeekStart>>,
  bins: readonly BinId[],
  frequencies: Partial<Record<BinId, PickupFrequency>>,
): Partial<Record<BinId, PickupAlternateWeekStart>> {
  const filtered: Partial<Record<BinId, PickupAlternateWeekStart>> = {};
  for (const binId of bins) {
    if (frequencies[binId] === 'every_other_week') {
      filtered[binId] = starts[binId] ?? 'first';
    }
  }
  return filtered;
}

export function isValidPickupTime(value: string) {
  return /^((0?[1-9]|1[0-2]):[0-5]\d\s?(AM|PM)|([01]?\d|2[0-3]):[0-5]\d)$/i.test(
    value.trim(),
  );
}

export function normalizePickupSchedule(value: unknown): PickupScheduleEntry[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const seenDays = new Set<PickupDay>();
  const schedule: PickupScheduleEntry[] = [];
  for (const entry of value) {
    if (
      typeof entry !== 'object' ||
      entry === null ||
      Array.isArray(entry)
    ) {
      continue;
    }

    const storedEntry = entry as Record<string, unknown>;
    if (
      !isPickupDay(storedEntry.day) ||
      typeof storedEntry.time !== 'string' ||
      seenDays.has(storedEntry.day)
    ) {
      continue;
    }

    seenDays.add(storedEntry.day);
    const bins = Array.isArray(storedEntry.bins)
      ? [...new Set(storedEntry.bins.filter(isBinId))]
      : [];
    const storedFrequencies =
      typeof storedEntry.binFrequencies === 'object' &&
      storedEntry.binFrequencies !== null &&
      !Array.isArray(storedEntry.binFrequencies)
        ? (storedEntry.binFrequencies as Record<string, unknown>)
        : {};
    const storedWeekStarts =
      typeof storedEntry.binFrequencyStartWeeks === 'object' &&
      storedEntry.binFrequencyStartWeeks !== null &&
      !Array.isArray(storedEntry.binFrequencyStartWeeks)
        ? (storedEntry.binFrequencyStartWeeks as Record<string, unknown>)
        : {};
    const legacyFrequency = isPickupFrequency(storedEntry.frequency)
      ? storedEntry.frequency
      : null;
    const binFrequencies: Partial<Record<BinId, PickupFrequency>> = {};
    const binFrequencyStartWeeks: Partial<
      Record<BinId, PickupAlternateWeekStart>
    > = {};
    for (const binId of bins) {
      const frequency = isPickupFrequency(storedFrequencies[binId])
        ? storedFrequencies[binId]
        : legacyFrequency;
      if (frequency) {
        binFrequencies[binId] = frequency;
        if (frequency === 'every_other_week') {
          binFrequencyStartWeeks[binId] =
            storedWeekStarts[binId] === 'second' ? 'second' : 'first';
        }
      }
    }
    schedule.push({
      day: storedEntry.day,
      time: storedEntry.time,
      binFrequencies,
      binFrequencyStartWeeks,
      bins,
    });
  }

  return schedule;
}

export function normalizeBinRules(value: unknown): BinRules {
  const rules = createEmptyBinRules();
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return rules;
  }

  const storedRules = value as Record<string, unknown>;
  for (const bin of BIN_CATALOG) {
    const storedBin = storedRules[bin.id];
    if (
      typeof storedBin !== 'object' ||
      storedBin === null ||
      Array.isArray(storedBin)
    ) {
      continue;
    }

    const storedSelection = storedBin as Record<string, unknown>;
    const acceptedIds = new Set(bin.acceptedItems.map((item) => item.id));
    const prohibitedIds = new Set(bin.prohibitedItems.map((item) => item.id));
    rules[bin.id] = {
      accepted: readSelectedIds(storedSelection.accepted, acceptedIds),
      prohibited: readSelectedIds(storedSelection.prohibited, prohibitedIds),
    };
  }

  return rules;
}

function readSelectedIds(value: unknown, allowedIds: ReadonlySet<string>) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter(
    (item): item is string =>
      typeof item === 'string' && allowedIds.has(item),
  );
}
