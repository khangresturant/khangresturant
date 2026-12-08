"use client";

import React from "react";
import { PANEL_CATALOG, type PanelAccess, type AccessLevel } from "@/lib/auth/rbac";

type Props = {
  value: Record<string, PanelAccess>;
  onChange: (next: Record<string, PanelAccess>) => void;
  disabled?: boolean;
};

const GROUP_LABEL: Record<string, string> = {
  core: "Core",
  restaurant: "Restaurant",
  admin: "Admin",
  reports: "Reports",
};

const LEVELS: AccessLevel[] = ["read", "write", "edit", "delete"];

export function PanelPermissionMatrix({ value, onChange, disabled }: Props) {
  const groups = ["core", "restaurant", "admin", "reports"] as const;

  const setLevel = (key: string, level: AccessLevel, on: boolean) => {
    const cur = value[key] ?? { read: false, write: false, edit: false, delete: false };
    onChange({
      ...value,
      [key]: { ...cur, [level]: on },
    });
  };

  return (
    <div className="space-y-5">
      {groups.map((group) => {
        const rows = PANEL_CATALOG.filter((p) => p.group === group);
        if (!rows.length) return null;
        return (
          <div key={group}>
            <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2">
              {GROUP_LABEL[group] || group}
            </h4>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="text-left p-2 font-bold">Panel</th>
                    {LEVELS.map((lvl) => (
                      <th key={lvl} className="p-2 font-bold w-14 capitalize">
                        {lvl}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((p) => {
                    const acc = value[p.key] ?? {
                      read: false,
                      write: false,
                      edit: false,
                      delete: false,
                    };
                    return (
                      <tr key={p.key} className="border-t border-slate-100">
                        <td className="p-2 font-semibold text-slate-800">{p.label}</td>
                        {LEVELS.map((level) => (
                          <td key={level} className="p-2 text-center">
                            <input
                              type="checkbox"
                              disabled={disabled}
                              checked={!!acc[level]}
                              onChange={(e) => setLevel(p.key, level, e.target.checked)}
                              className="h-4 w-4 rounded border-slate-300"
                              aria-label={`${p.label} ${level}`}
                            />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
    </div>
  );
}