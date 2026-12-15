export const BIN_IDS = ['trash', 'yard_waste', 'recycling'] as const;

export type BinId = (typeof BIN_IDS)[number];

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
