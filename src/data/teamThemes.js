export const TEAM_COLOR_THEMES = [
  {
    id: 'cobalt',
    name: 'Cobalt Blue',
    primary: '#0058BC',
    dark: '#0B193C',
    soft: '#EBF5FF',
    border: '#93C5FD',
    text: '#004290',
  },
  {
    id: 'sunset',
    name: 'Sunset Orange',
    primary: '#E46A2A',
    dark: '#9A3412',
    soft: '#FFF4ED',
    border: '#FDBA74',
    text: '#9A3412',
  },
  {
    id: 'emerald',
    name: 'Emerald Teal',
    primary: '#0F766E',
    dark: '#115E59',
    soft: '#F0FDFA',
    border: '#5EEAD4',
    text: '#0F766E',
  },
  {
    id: 'indigo',
    name: 'Royal Indigo',
    primary: '#4338CA',
    dark: '#312E81',
    soft: '#EEF2FF',
    border: '#A5B4FC',
    text: '#3730A3',
  },
  {
    id: 'rose',
    name: 'Crimson Rose',
    primary: '#BE123C',
    dark: '#881337',
    soft: '#FFF1F2',
    border: '#FDA4AF',
    text: '#9F1239',
  },
  {
    id: 'amber',
    name: 'Amber Gold',
    primary: '#B45309',
    dark: '#78350F',
    soft: '#FFFBEB',
    border: '#FCD34D',
    text: '#92400E',
  },
  {
    id: 'violet',
    name: 'Violet Plum',
    primary: '#7C3AED',
    dark: '#4C1D95',
    soft: '#F5F3FF',
    border: '#C4B5FD',
    text: '#5B21B6',
  },
  {
    id: 'cyan',
    name: 'Ocean Cyan',
    primary: '#0E7490',
    dark: '#164E63',
    soft: '#ECFEFF',
    border: '#67E8F9',
    text: '#155E75',
  },
  {
    id: 'forest',
    name: 'Forest Sage',
    primary: '#15803D',
    dark: '#14532D',
    soft: '#F0FDF4',
    border: '#86EFAC',
    text: '#166534',
  },
  {
    id: 'magenta',
    name: 'Berry Magenta',
    primary: '#A21CAF',
    dark: '#701A75',
    soft: '#FDF4FF',
    border: '#F0ABFC',
    text: '#86198F',
  },
];

export function getTeamTheme(team) {
  const found = TEAM_COLOR_THEMES.find((t) => t.id === team?.themeColor);
  return found || TEAM_COLOR_THEMES[0];
}

export function pickRandomTeamTheme(existingTeams = []) {
  const used = new Set(
    existingTeams.filter((t) => !t.archived && t.themeColor).map((t) => t.themeColor)
  );
  const available = TEAM_COLOR_THEMES.filter((t) => !used.has(t.id));
  const pool = available.length > 0 ? available : TEAM_COLOR_THEMES;
  const idx = Math.floor(Math.random() * pool.length);
  return pool[idx].id;
}
