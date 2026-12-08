import {
  FLAME9_LOCAL_SHOP_ID,
  FLAME9_STATION_IDS,
} from "./seed-data";

const SHOP = FLAME9_LOCAL_SHOP_ID;
const ST = {
  ...FLAME9_STATION_IDS,
  bar: "st-bar",
};

export const FLAME9_MENU_CAT = {
  trending: "cat-pz-trending",
  signature: "cat-pz-signature",
  premium: "cat-pz-premium",
  ultimate: "cat-pz-ultimate",
  pasta: "cat-pasta",
  burgers: "cat-burgers",
  sandwiches: "cat-sandwiches",
  wraps: "cat-wraps",
  rolls: "cat-rolls",
  wings: "cat-wings",
  fries: "cat-fries",
  platters: "cat-platters",
  beverages: "cat-beverages",
  dealZone: "cat-deal-zone",
  genz: "cat-genz-deals",
} as const;

type SizeDef = { size_name: string; price: number; sort?: number };

function slug(label: string): string {
  return label
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
}

function pid(prefix: string, label: string): string {
  return `${prefix}-${slug(label)}`;
}

function menuProduct(opts: {
  id: string;
  name: string;
  category_id: string;
  station: string;
  sale_price_single?: number;
  note?: string;
}) {
  return {
    id: opts.id,
    shop_id: SHOP,
    name: opts.name,
    unit: null,
    purchase_price_single: 0,
    sale_price_single: opts.sale_price_single ?? 0,
    current_stock: 0,
    min_stock_level: 0,
    category_id: opts.category_id,
    is_ingredient: false,
    not_discounted: false,
    show_in_restaurant_pos: true,
    kitchen_station_id: opts.station,
    ...(opts.note ? { note: opts.note } : {}),
  };
}

function menuSizes(productId: string, defs: SizeDef[]) {
  return defs.map((d, i) => ({
    id: `${productId}__${slug(d.size_name)}`,
    shop_id: SHOP,
    product_id: productId,
    size_name: d.size_name,
    price: d.price,
    sort_order: d.sort ?? i,
    is_available: true,
  }));
}

function addFlavours(
  products: Record<string, unknown>[],
  sizesOut: Record<string, unknown>[],
  opts: {
    prefix: string;
    category_id: string;
    station: string;
    flavours: string[];
    sizes: SizeDef[];
  }
) {
  for (const flavour of opts.flavours) {
    const id = pid(opts.prefix, flavour);
    const base = opts.sizes[0]?.price ?? 0;
    products.push(
      menuProduct({
        id,
        name: flavour,
        category_id: opts.category_id,
        station: opts.station,
        sale_price_single: base,
      })
    );
    sizesOut.push(...menuSizes(id, opts.sizes));
  }
}

function addNamedItems(
  products: Record<string, unknown>[],
  sizesOut: Record<string, unknown>[],
  opts: {
    prefix: string;
    category_id: string;
    station: string;
    items: { name: string; sizes: SizeDef[]; note?: string }[];
  }
) {
  for (const item of opts.items) {
    const id = pid(opts.prefix, item.name);
    products.push(
      menuProduct({
        id,
        name: item.name,
        category_id: opts.category_id,
        station: opts.station,
        sale_price_single: item.sizes[0]?.price ?? 0,
        note: item.note,
      })
    );
    sizesOut.push(...menuSizes(id, item.sizes));
  }
}

const PIZZA_SM = [
  { size_name: "Small (7\")", price: 550 },
  { size_name: "Medium (10\")", price: 1150 },
  { size_name: "Large (13\")", price: 1550 },
  { size_name: "X-Large (16\")", price: 2200 },
];

const PIZZA_SIG = [
  { size_name: "Small (7\")", price: 580 },
  { size_name: "Medium (10\")", price: 1230 },
  { size_name: "Large (13\")", price: 1680 },
  { size_name: "X-Large (16\")", price: 2300 },
];

const PIZZA_PREM = [
  { size_name: "Medium (10\")", price: 1400 },
  { size_name: "Large (13\")", price: 1890 },
  { size_name: "X-Large (16\")", price: 2400 },
];

const PIZZA_ULT = [
  { size_name: "Medium (10\")", price: 1600 },
  { size_name: "Large (13\")", price: 2100 },
  { size_name: "X-Large (16\")", price: 2550 },
];

const HALF_FULL_500 = [
  { size_name: "Half", price: 500 },
  { size_name: "Full", price: 850 },
];

export function buildFlame9FullMenuCatalog() {
  const categories = [
    { id: FLAME9_MENU_CAT.trending, shop_id: SHOP, name: "It's Trending" },
    { id: FLAME9_MENU_CAT.signature, shop_id: SHOP, name: "Signature Flavours" },
    { id: FLAME9_MENU_CAT.premium, shop_id: SHOP, name: "Premium Crust" },
    { id: FLAME9_MENU_CAT.ultimate, shop_id: SHOP, name: "Ultimate Crust" },
    { id: FLAME9_MENU_CAT.pasta, shop_id: SHOP, name: "Pasta" },
    { id: FLAME9_MENU_CAT.burgers, shop_id: SHOP, name: "Burgers" },
    { id: FLAME9_MENU_CAT.sandwiches, shop_id: SHOP, name: "Sandwiches (Fries & Dip)" },
    { id: FLAME9_MENU_CAT.wraps, shop_id: SHOP, name: "Wraps & Calzone" },
    { id: FLAME9_MENU_CAT.rolls, shop_id: SHOP, name: "Rolls" },
    { id: FLAME9_MENU_CAT.wings, shop_id: SHOP, name: "Wings" },
    { id: FLAME9_MENU_CAT.fries, shop_id: SHOP, name: "Fries & Chicken" },
    { id: FLAME9_MENU_CAT.platters, shop_id: SHOP, name: "Platters" },
    { id: FLAME9_MENU_CAT.beverages, shop_id: SHOP, name: "Cold Beverages" },
    { id: FLAME9_MENU_CAT.dealZone, shop_id: SHOP, name: "The Deal Zone" },
    { id: FLAME9_MENU_CAT.genz, shop_id: SHOP, name: "Gen-Z Deals" },
  ];

  const products: Record<string, unknown>[] = [];
  const restaurant_menu_sizes: Record<string, unknown>[] = [];

  addFlavours(products, restaurant_menu_sizes, {
    prefix: "pz-tr",
    category_id: FLAME9_MENU_CAT.trending,
    station: ST.oven,
    flavours: [
      "Hot & Spicy",
      "Chicken Tikka",
      "Fajita Sicilian",
      "Fajita",
      "Chicken Supreme",
      "Achari",
      "Vegi Lovers",
      "Cheese Lovers",
    ],
    sizes: PIZZA_SM,
  });

  addFlavours(products, restaurant_menu_sizes, {
    prefix: "pz-sig",
    category_id: FLAME9_MENU_CAT.signature,
    station: ST.oven,
    flavours: [
      "Flame9 Signature",
      "Super Supreme",
      "Cheese Brust No Vegi",
      "Creamy Delight",
      "Thin Crust Brust",
      "Malai Boti",
      "Half & Half",
    ],
    sizes: PIZZA_SIG,
  });

  addFlavours(products, restaurant_menu_sizes, {
    prefix: "pz-pre",
    category_id: FLAME9_MENU_CAT.premium,
    station: ST.oven,
    flavours: [
      "Flame9 Crust",
      "Crown Crust",
      "Arabic Crust",
      "Cheese Crust",
      "Creamy Melt",
      "Behari Kabab",
    ],
    sizes: PIZZA_PREM,
  });

  addFlavours(products, restaurant_menu_sizes, {
    prefix: "pz-ult",
    category_id: FLAME9_MENU_CAT.ultimate,
    station: ST.oven,
    flavours: [
      "Kabab Stuff Crust",
      "Wehshi Crunchy",
      "Kabab Royal Crust",
      "Turkish",
    ],
    sizes: PIZZA_ULT,
  });

  const pastaNames = [
    "Flame9 Pasta",
    "Chicken Kabab Pasta",
    "Mexican Crispy Pasta",
    "Classic Pasta",
  ];
  addNamedItems(products, restaurant_menu_sizes, {
    prefix: "ff-pasta",
    category_id: FLAME9_MENU_CAT.pasta,
    station: ST.grill,
    items: pastaNames.map((name) => ({ name, sizes: HALF_FULL_500 })),
  });

  addNamedItems(products, restaurant_menu_sizes, {
    prefix: "ff-burger",
    category_id: FLAME9_MENU_CAT.burgers,
    station: ST.grill,
    items: [
      { name: "Flame9 Signature Burger", sizes: [{ size_name: "Regular", price: 600 }] },
      { name: "Wehshi Burger", sizes: [{ size_name: "Regular", price: 550 }] },
      { name: "Zinger Burger", sizes: [{ size_name: "Regular", price: 420 }] },
      { name: "Tender Chicken", sizes: [{ size_name: "Regular", price: 390 }] },
      { name: "Crunchy Madness", sizes: [{ size_name: "Regular", price: 390 }] },
      { name: "Patty Burger", sizes: [{ size_name: "Regular", price: 320 }] },
      { name: "Chapli Burger", sizes: [{ size_name: "Regular", price: 320 }] },
      {
        name: "Make Your Own Burger",
        sizes: [{ size_name: "Custom", price: 0 }],
        note: "CUSTOM_PRICE",
      },
    ],
  });

  addNamedItems(products, restaurant_menu_sizes, {
    prefix: "ff-sand",
    category_id: FLAME9_MENU_CAT.sandwiches,
    station: ST.grill,
    items: [
      { name: "Flame9 Sandwich", sizes: [{ size_name: "Regular", price: 790 }] },
      { name: "Mexican Sandwich", sizes: [{ size_name: "Regular", price: 740 }] },
      { name: "Kabab Sandwich", sizes: [{ size_name: "Regular", price: 740 }] },
    ],
  });

  addNamedItems(products, restaurant_menu_sizes, {
    prefix: "ff-wrap",
    category_id: FLAME9_MENU_CAT.wraps,
    station: ST.grill,
    items: [
      { name: "Flame9 Wrap", sizes: [{ size_name: "Regular", price: 650 }] },
      { name: "Monster Wrap", sizes: [{ size_name: "Regular", price: 650 }] },
      { name: "Turkish Wrap", sizes: [{ size_name: "Regular", price: 650 }] },
      { name: "Calzone", sizes: [{ size_name: "Regular", price: 1050 }] },
      { name: "Cheesy Sticks", sizes: [{ size_name: "Regular", price: 550 }] },
      { name: "Pizza Pocket", sizes: [{ size_name: "Regular", price: 550 }] },
    ],
  });

  addNamedItems(products, restaurant_menu_sizes, {
    prefix: "ff-roll",
    category_id: FLAME9_MENU_CAT.rolls,
    station: ST.grill,
    items: [
      { name: "Stuffed Chicken Roll", sizes: [{ size_name: "4-Pcs", price: 590 }] },
      { name: "Stuffed Kabab Roll", sizes: [{ size_name: "4-Pcs", price: 650 }] },
      { name: "Tempeli Roll", sizes: [{ size_name: "4-Pcs", price: 650 }] },
      { name: "Behari Roll", sizes: [{ size_name: "4-Pcs", price: 650 }] },
    ],
  });

  const wingSizes = [
    { size_name: "5-Pcs", price: 400 },
    { size_name: "10-Pcs", price: 750 },
  ];
  const wingSpecial = [
    { size_name: "5-Pcs", price: 450 },
    { size_name: "10-Pcs", price: 850 },
  ];
  const wingStd = [
    { size_name: "5-Pcs", price: 370 },
    { size_name: "10-Pcs", price: 700 },
  ];

  addNamedItems(products, restaurant_menu_sizes, {
    prefix: "ff-wing",
    category_id: FLAME9_MENU_CAT.wings,
    station: ST.fry,
    items: [
      { name: "Honey Wings", sizes: wingSizes },
      { name: "Special Baked Wings", sizes: wingSpecial },
      { name: "Crispy Hot Wings", sizes: wingStd },
      { name: "Oven Baked Wings", sizes: wingStd },
    ],
  });

  const regLg = (r: number, l: number) => [
    { size_name: "Regular", price: r },
    { size_name: "Large", price: l },
  ];

  addNamedItems(products, restaurant_menu_sizes, {
    prefix: "ff-fries",
    category_id: FLAME9_MENU_CAT.fries,
    station: ST.fry,
    items: [
      { name: "Pizza Fries", sizes: regLg(500, 950) },
      { name: "Loaded Crunchy Fries", sizes: regLg(550, 1050) },
      { name: "Loaded Fries", sizes: regLg(500, 900) },
      { name: "Mayo Fries", sizes: regLg(350, 650) },
      { name: "Plain / Masala Fries", sizes: regLg(290, 550) },
      {
        name: "Nuggets",
        sizes: [
          { size_name: "5-Pcs", price: 280 },
          { size_name: "10-Pcs", price: 550 },
        ],
      },
      {
        name: "Arabian Nuggets",
        sizes: [
          { size_name: "5-Pcs", price: 350 },
          { size_name: "10-Pcs", price: 650 },
        ],
      },
      {
        name: "Crispy Drumsticks (w/ Dip)",
        sizes: [
          { size_name: "2-Pcs", price: 480 },
          { size_name: "4-Pcs", price: 920 },
          { size_name: "6-Pcs", price: 1400 },
        ],
      },
    ],
  });

  addNamedItems(products, restaurant_menu_sizes, {
    prefix: "ff-platter",
    category_id: FLAME9_MENU_CAT.platters,
    station: ST.grill,
    items: [
      {
        name: "Flame9 Platter",
        sizes: [{ size_name: "Regular", price: 1270 }],
      },
      {
        name: "Malai Boti Platter",
        sizes: [{ size_name: "Regular", price: 1310 }],
      },
    ],
  });

  addNamedItems(products, restaurant_menu_sizes, {
    prefix: "bev",
    category_id: FLAME9_MENU_CAT.beverages,
    station: ST.bar,
    items: [
      {
        name: "Soft Drink",
        sizes: [
          { size_name: "Tin-Pack", price: 130 },
          { size_name: "500 ml", price: 130 },
          { size_name: "1 Liter", price: 180 },
          { size_name: "1.5 Liter", price: 230 },
        ],
      },
      {
        name: "Water",
        sizes: [
          { size_name: "Small", price: 70 },
          { size_name: "Large", price: 130 },
        ],
      },
    ],
  });

  const signatureIds = products
    .filter((p) => p.category_id === FLAME9_MENU_CAT.signature)
    .map((p) => String(p.id));
  const trendingIds = products
    .filter((p) => p.category_id === FLAME9_MENU_CAT.trending)
    .map((p) => String(p.id));
  const softDrinkId = pid("bev", "Soft Drink");
  const classicPastaId = pid("ff-pasta", "Classic Pasta");
  const zingerId = pid("ff-burger", "Zinger Burger");
  const monsterWrapId = pid("ff-wrap", "Monster Wrap");
  const stuffedChickenRollId = pid("ff-roll", "Stuffed Chicken Roll");
  const honeyWingsId = pid("ff-wing", "Honey Wings");
  const crispyHotWingsId = pid("ff-wing", "Crispy Hot Wings");

  type DealDef = {
    id: string;
    name: string;
    description: string;
    deal_price: number;
    category: typeof FLAME9_MENU_CAT.dealZone | typeof FLAME9_MENU_CAT.genz;
    slots: {
      slot_label: string;
      item_type: "choice" | "fixed";
      size_name: string | null;
      product_id?: string | null;
      allowed?: string[];
      quantity?: number;
    }[];
  };

  const dealDefs: DealDef[] = [
    {
      id: "deal-01",
      name: "Deal 01",
      description: "1 Signature Large Pizza, 1L Drink",
      deal_price: 1770,
      category: FLAME9_MENU_CAT.dealZone,
      slots: [
        { slot_label: "Signature Large Pizza", item_type: "choice", size_name: "Large (13\")", allowed: signatureIds },
        { slot_label: "1L Drink", item_type: "fixed", size_name: "1 Liter", product_id: softDrinkId },
      ],
    },
    {
      id: "deal-02",
      name: "Deal 02",
      description: "1 Signature Medium Pizza, 5 Hot Wings, 1L Drink",
      deal_price: 1690,
      category: FLAME9_MENU_CAT.dealZone,
      slots: [
        { slot_label: "Signature Medium Pizza", item_type: "choice", size_name: "Medium (10\")", allowed: signatureIds },
        { slot_label: "5 Hot Wings", item_type: "fixed", size_name: "5-Pcs", product_id: crispyHotWingsId },
        { slot_label: "1L Drink", item_type: "fixed", size_name: "1 Liter", product_id: softDrinkId },
      ],
    },
    {
      id: "deal-03",
      name: "Deal 03",
      description: "1 Signature Large + 1 Signature Medium Pizza, 1.5L Drink",
      deal_price: 2990,
      category: FLAME9_MENU_CAT.dealZone,
      slots: [
        { slot_label: "Signature Large Pizza", item_type: "choice", size_name: "Large (13\")", allowed: signatureIds },
        { slot_label: "Signature Medium Pizza", item_type: "choice", size_name: "Medium (10\")", allowed: signatureIds },
        { slot_label: "1.5L Drink", item_type: "fixed", size_name: "1.5 Liter", product_id: softDrinkId },
      ],
    },
    {
      id: "deal-04",
      name: "Deal 04",
      description: "1 Signature Large Pizza, 1 Half Classic Pasta, 1.5L Drink",
      deal_price: 2290,
      category: FLAME9_MENU_CAT.dealZone,
      slots: [
        { slot_label: "Signature Large Pizza", item_type: "choice", size_name: "Large (13\")", allowed: signatureIds },
        { slot_label: "Half Classic Pasta", item_type: "fixed", size_name: "Half", product_id: classicPastaId },
        { slot_label: "1.5L Drink", item_type: "fixed", size_name: "1.5 Liter", product_id: softDrinkId },
      ],
    },
    { id: "deal-05", name: "Deal 05", description: "2 Signature Large Pizza, 1.5L Drink", deal_price: 3480, category: FLAME9_MENU_CAT.dealZone, slots: [
      { slot_label: "Signature Large Pizza (1)", item_type: "choice", size_name: "Large (13\")", allowed: signatureIds },
      { slot_label: "Signature Large Pizza (2)", item_type: "choice", size_name: "Large (13\")", allowed: signatureIds },
      { slot_label: "1.5L Drink", item_type: "fixed", size_name: "1.5 Liter", product_id: softDrinkId },
    ]},
    { id: "deal-06", name: "Deal 06", description: "1 Signature Medium Pizza, 10 Hot Wings, 1.5L Drink", deal_price: 3290, category: FLAME9_MENU_CAT.dealZone, slots: [
      { slot_label: "Signature Medium Pizza", item_type: "choice", size_name: "Medium (10\")", allowed: signatureIds },
      { slot_label: "10 Hot Wings", item_type: "fixed", size_name: "10-Pcs", product_id: crispyHotWingsId },
      { slot_label: "1.5L Drink", item_type: "fixed", size_name: "1.5 Liter", product_id: softDrinkId },
    ]},
    { id: "deal-07", name: "Deal 07", description: "1 Signature Medium Pizza, 1 Monster Wrap, 1L Drink", deal_price: 1960, category: FLAME9_MENU_CAT.dealZone, slots: [
      { slot_label: "Signature Medium Pizza", item_type: "choice", size_name: "Medium (10\")", allowed: signatureIds },
      { slot_label: "Monster Wrap", item_type: "fixed", size_name: "Regular", product_id: monsterWrapId },
      { slot_label: "1L Drink", item_type: "fixed", size_name: "1 Liter", product_id: softDrinkId },
    ]},
    { id: "deal-08", name: "Deal 08", description: "1 Signature Small Pizza, 1 Half Classic Pasta, 1L Drink", deal_price: 1690, category: FLAME9_MENU_CAT.dealZone, slots: [
      { slot_label: "Signature Small Pizza", item_type: "choice", size_name: "Small (7\")", allowed: signatureIds },
      { slot_label: "Half Classic Pasta", item_type: "fixed", size_name: "Half", product_id: classicPastaId },
      { slot_label: "1L Drink", item_type: "fixed", size_name: "1 Liter", product_id: softDrinkId },
    ]},
    { id: "deal-09", name: "Deal 09", description: "1 Signature XL Pizza, 1.5L Drink", deal_price: 2500, category: FLAME9_MENU_CAT.dealZone, slots: [
      { slot_label: "Signature XL Pizza", item_type: "choice", size_name: "X-Large (16\")", allowed: signatureIds },
      { slot_label: "1.5L Drink", item_type: "fixed", size_name: "1.5 Liter", product_id: softDrinkId },
    ]},
    { id: "deal-10", name: "Deal 10", description: "1 Signature XL + 1 Signature Large Pizza, 10 Hot Wings, 1.5L Drink", deal_price: 4760, category: FLAME9_MENU_CAT.dealZone, slots: [
      { slot_label: "Signature XL Pizza", item_type: "choice", size_name: "X-Large (16\")", allowed: signatureIds },
      { slot_label: "Signature Large Pizza", item_type: "choice", size_name: "Large (13\")", allowed: signatureIds },
      { slot_label: "10 Hot Wings", item_type: "fixed", size_name: "10-Pcs", product_id: crispyHotWingsId },
      { slot_label: "1.5L Drink", item_type: "fixed", size_name: "1.5 Liter", product_id: softDrinkId },
    ]},
    { id: "deal-11", name: "Deal 11", description: "4 Zinger Burgers, 1 Monster Wrap, 1.5L Drink", deal_price: 2530, category: FLAME9_MENU_CAT.dealZone, slots: [
      { slot_label: "Zinger Burgers (4×)", item_type: "fixed", size_name: "Regular", product_id: zingerId, quantity: 4 },
      { slot_label: "Monster Wrap", item_type: "fixed", size_name: "Regular", product_id: monsterWrapId },
      { slot_label: "1.5L Drink", item_type: "fixed", size_name: "1.5 Liter", product_id: softDrinkId },
    ]},
    { id: "deal-12", name: "Deal 12", description: "1 Signature Medium Pizza, 2 Zingers, 1L Drink", deal_price: 2180, category: FLAME9_MENU_CAT.dealZone, slots: [
      { slot_label: "Signature Medium Pizza", item_type: "choice", size_name: "Medium (10\")", allowed: signatureIds },
      { slot_label: "Zinger Burgers (2×)", item_type: "fixed", size_name: "Regular", product_id: zingerId, quantity: 2 },
      { slot_label: "1L Drink", item_type: "fixed", size_name: "1 Liter", product_id: softDrinkId },
    ]},
    { id: "deal-13", name: "Deal 13 (Birthday)", description: "2 Signature XL Pizza, 1 Full Classic Pasta, 2×1.5L Drinks", deal_price: 5830, category: FLAME9_MENU_CAT.dealZone, slots: [
      { slot_label: "Signature XL Pizza (1)", item_type: "choice", size_name: "X-Large (16\")", allowed: signatureIds },
      { slot_label: "Signature XL Pizza (2)", item_type: "choice", size_name: "X-Large (16\")", allowed: signatureIds },
      { slot_label: "Full Classic Pasta", item_type: "fixed", size_name: "Full", product_id: classicPastaId },
      { slot_label: "1.5L Drink (1)", item_type: "fixed", size_name: "1.5 Liter", product_id: softDrinkId },
      { slot_label: "1.5L Drink (2)", item_type: "fixed", size_name: "1.5 Liter", product_id: softDrinkId },
    ]},
    { id: "deal-14", name: "Deal 14 (Birthday Pro)", description: "3 Signature Large Pizza, 20 Hot Wings, 2L Drink", deal_price: 6600, category: FLAME9_MENU_CAT.dealZone, slots: [
      { slot_label: "Signature Large (1)", item_type: "choice", size_name: "Large (13\")", allowed: signatureIds },
      { slot_label: "Signature Large (2)", item_type: "choice", size_name: "Large (13\")", allowed: signatureIds },
      { slot_label: "Signature Large (3)", item_type: "choice", size_name: "Large (13\")", allowed: signatureIds },
      { slot_label: "20 Hot Wings", item_type: "fixed", size_name: "10-Pcs", product_id: crispyHotWingsId, quantity: 2 },
      { slot_label: "2L Drink", item_type: "fixed", size_name: "1.5 Liter", product_id: softDrinkId },
    ]},
    { id: "deal-15", name: "Deal 15", description: "1 Signature XL + 1 Large + 1 Medium Pizza, 2×1.5L Drinks", deal_price: 5600, category: FLAME9_MENU_CAT.dealZone, slots: [
      { slot_label: "Signature XL", item_type: "choice", size_name: "X-Large (16\")", allowed: signatureIds },
      { slot_label: "Signature Large", item_type: "choice", size_name: "Large (13\")", allowed: signatureIds },
      { slot_label: "Signature Medium", item_type: "choice", size_name: "Medium (10\")", allowed: signatureIds },
      { slot_label: "1.5L Drink (1)", item_type: "fixed", size_name: "1.5 Liter", product_id: softDrinkId },
      { slot_label: "1.5L Drink (2)", item_type: "fixed", size_name: "1.5 Liter", product_id: softDrinkId },
    ]},
    { id: "deal-16", name: "Deal 16", description: "2 Signature XL Pizza, 1 Full Classic Pasta, 20 Hot Wings, 2×1.5L + 1L Drink", deal_price: 7100, category: FLAME9_MENU_CAT.dealZone, slots: [
      { slot_label: "Signature XL (1)", item_type: "choice", size_name: "X-Large (16\")", allowed: signatureIds },
      { slot_label: "Signature XL (2)", item_type: "choice", size_name: "X-Large (16\")", allowed: signatureIds },
      { slot_label: "Full Classic Pasta", item_type: "fixed", size_name: "Full", product_id: classicPastaId },
      { slot_label: "20 Hot Wings", item_type: "fixed", size_name: "10-Pcs", product_id: crispyHotWingsId, quantity: 2 },
      { slot_label: "1.5L Drink (1)", item_type: "fixed", size_name: "1.5 Liter", product_id: softDrinkId },
      { slot_label: "1.5L Drink (2)", item_type: "fixed", size_name: "1.5 Liter", product_id: softDrinkId },
      { slot_label: "1L Drink", item_type: "fixed", size_name: "1 Liter", product_id: softDrinkId },
    ]},
    { id: "genz-01", name: "Gen-Z Deal 01", description: "1 Signature Small Pizza, 5 Hot Wings, 1 Half Classic Pasta, 1L Drink", deal_price: 1550, category: FLAME9_MENU_CAT.genz, slots: [
      { slot_label: "Signature Small Pizza", item_type: "choice", size_name: "Small (7\")", allowed: signatureIds },
      { slot_label: "5 Hot Wings", item_type: "fixed", size_name: "5-Pcs", product_id: crispyHotWingsId },
      { slot_label: "Half Classic Pasta", item_type: "fixed", size_name: "Half", product_id: classicPastaId },
      { slot_label: "1L Drink", item_type: "fixed", size_name: "1 Liter", product_id: softDrinkId },
    ]},
    { id: "genz-02", name: "Gen-Z Deal 02", description: "1 Signature Medium Pizza, 1 Chicken Stuffed Roll, 1L Drink", deal_price: 1900, category: FLAME9_MENU_CAT.genz, slots: [
      { slot_label: "Signature Medium Pizza", item_type: "choice", size_name: "Medium (10\")", allowed: signatureIds },
      { slot_label: "Chicken Stuffed Roll", item_type: "fixed", size_name: "4-Pcs", product_id: stuffedChickenRollId },
      { slot_label: "1L Drink", item_type: "fixed", size_name: "1 Liter", product_id: softDrinkId },
    ]},
    { id: "genz-03", name: "Gen-Z Deal 03", description: "1 Chicken Stuffed Roll, 2 Zinger Burgers, 1L Drink", deal_price: 1530, category: FLAME9_MENU_CAT.genz, slots: [
      { slot_label: "Chicken Stuffed Roll", item_type: "fixed", size_name: "4-Pcs", product_id: stuffedChickenRollId },
      { slot_label: "Zinger Burgers (2×)", item_type: "fixed", size_name: "Regular", product_id: zingerId, quantity: 2 },
      { slot_label: "1L Drink", item_type: "fixed", size_name: "1 Liter", product_id: softDrinkId },
    ]},
    { id: "genz-04", name: "Gen-Z Deal 04", description: "1 Signature Large Pizza, 1 Chicken Stuffed Roll, 5 Hot Wings, 1.5L Drink", deal_price: 2800, category: FLAME9_MENU_CAT.genz, slots: [
      { slot_label: "Signature Large Pizza", item_type: "choice", size_name: "Large (13\")", allowed: signatureIds },
      { slot_label: "Chicken Stuffed Roll", item_type: "fixed", size_name: "4-Pcs", product_id: stuffedChickenRollId },
      { slot_label: "5 Hot Wings", item_type: "fixed", size_name: "5-Pcs", product_id: crispyHotWingsId },
      { slot_label: "1.5L Drink", item_type: "fixed", size_name: "1.5 Liter", product_id: softDrinkId },
    ]},
  ];

  const restaurant_deals = dealDefs.map((d) => ({
    id: d.id,
    shop_id: SHOP,
    name: d.name,
    description: d.description,
    original_price: Math.round(d.deal_price * 1.12),
    deal_price: d.deal_price,
    discount_percentage: 0,
    is_active: true,
  }));

  const restaurant_deal_items: Record<string, unknown>[] = [];
  for (const d of dealDefs) {
    d.slots.forEach((slot, idx) => {
      restaurant_deal_items.push({
        id: `${d.id}-slot-${idx + 1}`,
        deal_id: d.id,
        product_id: slot.product_id ?? null,
        quantity: slot.quantity ?? 1,
        size_name: slot.size_name,
        item_type: slot.item_type,
        slot_label: slot.slot_label,
        allowed_product_ids:
          slot.item_type === "choice" && slot.allowed?.length ? slot.allowed : null,
      });
    });
  }

  const pizzaToppingSizes = [
    { label: "Small (S)", price: 100 },
    { label: "Medium (M)", price: 140 },
    { label: "Large (L)", price: 200 },
    { label: "X-Large (XL)", price: 250 },
  ];

  const restaurant_modifiers: Record<string, unknown>[] = [];
  let sort = 0;
  for (const topping of ["Extra Chicken", "Extra Cheese"]) {
    for (const s of pizzaToppingSizes) {
      restaurant_modifiers.push({
        id: `mod-${slug(topping)}-${slug(s.label)}`,
        shop_id: SHOP,
        name: `${topping} — ${s.label}`,
        price_add: s.price,
        is_active: true,
        sort_order: sort++,
        applies_to: "pizza",
      });
    }
  }
  for (const sauce of ["Extra Dip Sauce", "Special Sauce", "Thousand Sauce"]) {
    restaurant_modifiers.push({
      id: `mod-${slug(sauce)}`,
      shop_id: SHOP,
      name: sauce,
      price_add: 80,
      is_active: true,
      sort_order: sort++,
      applies_to: "all",
    });
  }

  return {
    categories,
    products,
    restaurant_menu_sizes,
    restaurant_deals,
    restaurant_deal_items,
    restaurant_modifiers,
    meta: {
      menuProductCount: products.length,
      signatureIds,
      trendingIds,
    },
  };
}