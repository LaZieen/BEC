export interface ModulePastelTheme {
  bg: string;
  border: string;
  ink: string;
  accent: string;
}

const MODULE_INDEX_MAP: Record<string, number> = {
  'the-human-dimension': 1,
  quality: 2,
  'competitive-strategy': 3,
  marketing: 4,
  logistics: 5,
  'the-internet-and-its-uses': 6,
  'company-finance': 7,
  'boom-and-bust': 8,
  'corporate-responsibility': 9,
  'the-global-economy': 10,
  'intercultural-issues': 11,
  writing: 12,
};

export function getModulePastelTheme(moduleId: string): ModulePastelTheme {
  const n = MODULE_INDEX_MAP[moduleId] ?? 1;
  return {
    bg: `var(--pastel-${n}-bg)`,
    border: `var(--pastel-${n}-border)`,
    ink: `var(--pastel-${n}-ink)`,
    accent: `var(--pastel-${n}-accent)`,
  };
}

/**
 * Return the cohesive neutral-pastel theme for units inside a module path.
 */
export function getUnitCardTint(moduleId: string): ModulePastelTheme {
  return getModulePastelTheme(moduleId);
}
