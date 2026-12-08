"use client";

import { useMemo } from "react";

export type MenuCategoryRow = { id: string; name: string };
export type MenuProductRow = { id: string; name: string; category_id: string | null };

type Props = {
  categories: MenuCategoryRow[];
  products: MenuProductRow[];
  selectedCategoryIds: string[];
  onChangeSelected: (ids: string[]) => void;
  accent: "orange" | "amber";
  emptyHint: string;
};

export function RestaurantKotCategoryProductPicker({
  categories,
  products,
  selectedCategoryIds,
  onChangeSelected,
  accent,
  emptyHint,
}: Props) {
  const border = accent === "orange" ? "border-orange-200" : "border-amber-200";
  const hover = accent === "orange" ? "hover:bg-orange-50" : "hover:bg-amber-50";
  const chk = accent === "orange" ? "border-orange-400" : "border-amber-400";
  const btn =
    accent === "orange"
      ? "text-orange-800 bg-orange-100 hover:bg-orange-200"
      : "text-amber-900 bg-amber-100 hover:bg-amber-200";

  const productsByCategory = useMemo(() => {
    const m = new Map<string, MenuProductRow[]>();
    for (const p of products) {
      const cid = p.category_id?.trim() || "";
      if (!cid) continue;
      const list = m.get(cid) || [];
      list.push(p);
      m.set(cid, list);
    }
    for (const [, list] of m) {
      list.sort((a, b) => a.name.localeCompare(b.name));
    }
    return m;
  }, [products]);

  const uncategorized = useMemo(
    () =>
      products
        .filter((p) => !p.category_id?.trim())
        .sort((a, b) => a.name.localeCompare(b.name)),
    [products]
  );

  const allCategoryIds = useMemo(() => categories.map((c) => c.id), [categories]);

  const toggleCategory = (catId: string, selected: boolean) => {
    const next = selected
      ? selectedCategoryIds.filter((id) => id !== catId)
      : [...selectedCategoryIds, catId];
    onChangeSelected(next);
  };

  if (categories.length === 0) {
    return <p className={`p-3 text-[10px] text-slate-500 rounded-lg border ${border}`}>{emptyHint}</p>;
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={`text-[10px] font-bold uppercase px-2.5 py-1 rounded-md ${btn}`}
          onClick={() => onChangeSelected([...allCategoryIds])}
        >
          Select all categories
        </button>
        <button
          type="button"
          className={`text-[10px] font-bold uppercase px-2.5 py-1 rounded-md ${btn}`}
          onClick={() => onChangeSelected([])}
        >
          Clear all
        </button>
        <span className="text-[10px] text-slate-600 self-center">
          {products.length} POS product(s) · tick category = all its items on this slip
        </span>
      </div>
      <div className={`max-h-[min(420px,55vh)] overflow-y-auto rounded-lg border ${border} divide-y`}>
        {categories.map((cat) => {
          const selected = selectedCategoryIds.includes(cat.id);
          const prods = productsByCategory.get(cat.id) || [];
          return (
            <div key={cat.id} className={hover}>
              <label className="flex items-center gap-2 px-3 py-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={selected}
                  onChange={() => toggleCategory(cat.id, selected)}
                  className={`rounded ${chk}`}
                />
                <span className="font-bold text-slate-900">{cat.name}</span>
                <span className="text-[10px] text-slate-500 font-normal">
                  ({prods.length} item{prods.length === 1 ? "" : "s"})
                </span>
              </label>
              {prods.length > 0 && (
                <ul className="pb-2 pl-9 pr-3 text-[10px] text-slate-700 leading-relaxed">
                  {prods.map((p) => (
                    <li key={p.id} className="list-disc ml-3">
                      {p.name}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
        {uncategorized.length > 0 && (
          <div className="px-3 py-2 bg-slate-50/80">
            <p className="text-[10px] font-bold text-slate-600 uppercase mb-1">
              No category ({uncategorized.length})
            </p>
            <ul className="text-[10px] text-slate-700">
              {uncategorized.map((p) => (
                <li key={p.id} className="list-disc ml-4">
                  {p.name}
                </li>
              ))}
            </ul>
            <p className="text-[9px] text-slate-500 mt-1">
              Assign a category in Menu for name-based routing only.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}