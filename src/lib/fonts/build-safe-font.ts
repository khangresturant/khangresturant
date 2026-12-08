/**
 * Font tokens without `next/font/google` — Docker builds must not fetch Google at compile time.
 * Visual fallbacks are set on CSS variables in globals.css.
 */
export type BuildSafeFont = {
  variable: string;
  className: string;
};

export function buildSafeFont(variable: `--${string}`, className = ""): BuildSafeFont {
  return { variable, className };
}