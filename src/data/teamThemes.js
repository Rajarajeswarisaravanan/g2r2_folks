export const TEAM_COLOR_THEMES = [
  {
    id: 'orange',
    name: 'Vibrant Orange',
    primary: '#ff6400',
    onPrimary: '#FFFFFF',
    dark: '#9A3412',
    gradient: 'linear-gradient(135deg, #ff6400 0%, #c2410c 100%)',
    cardBg: 'linear-gradient(145deg, #FFDCC4 0%, #FFF2E8 100%)',
    cardBorder: '#ff6400',
    pageBg: '#FFF7F1',
    sidebarBg: 'linear-gradient(180deg, #FFE8D9 0%, #FFFFFF 100%)',
    soft: '#FFDCC4',
    border: '#FF9B59',
    text: '#9A3412',
  },
  {
    id: 'crimson',
    name: 'Crimson',
    primary: '#dc143c',
    onPrimary: '#FFFFFF',
    dark: '#881337',
    gradient: 'linear-gradient(135deg, #dc143c 0%, #9f1239 100%)',
    cardBg: 'linear-gradient(145deg, #FFD6DE 0%, #FFF0F3 100%)',
    cardBorder: '#dc143c',
    pageBg: '#FFF5F7',
    sidebarBg: 'linear-gradient(180deg, #FFE4EA 0%, #FFFFFF 100%)',
    soft: '#FFD6DE',
    border: '#F06A84',
    text: '#881337',
  },
  {
    id: 'pink',
    name: 'Hot Pink',
    primary: '#ff69b4',
    onPrimary: '#FFFFFF',
    dark: '#9D174D',
    gradient: 'linear-gradient(135deg, #ff69b4 0%, #db2777 100%)',
    cardBg: 'linear-gradient(145deg, #FFD8EC 0%, #FFF0F8 100%)',
    cardBorder: '#ff69b4',
    pageBg: '#FFF5FA',
    sidebarBg: 'linear-gradient(180deg, #FFE3F2 0%, #FFFFFF 100%)',
    soft: '#FFD8EC',
    border: '#FF98CC',
    text: '#831843',
  },
  {
    id: 'gold',
    name: 'Gold',
    primary: '#ffd700',
    onPrimary: '#422006',
    dark: '#854D0E',
    gradient: 'linear-gradient(135deg, #ffd700 0%, #eab308 100%)',
    cardBg: 'linear-gradient(145deg, #FFF0A6 0%, #FFFBE5 100%)',
    cardBorder: '#ffd700',
    pageBg: '#FFFEF2',
    sidebarBg: 'linear-gradient(180deg, #FEF5C3 0%, #FFFFFF 100%)',
    soft: '#FFF0A6',
    border: '#EAB308',
    text: '#713F12',
  },
  {
    id: 'royal',
    name: 'Royal Blue',
    primary: '#4169e1',
    onPrimary: '#FFFFFF',
    dark: '#1E3A8A',
    gradient: 'linear-gradient(135deg, #4169e1 0%, #2748B5 100%)',
    cardBg: 'linear-gradient(145deg, #D8E2FF 0%, #EFF4FF 100%)',
    cardBorder: '#4169e1',
    pageBg: '#F4F7FF',
    sidebarBg: 'linear-gradient(180deg, #E3EBFF 0%, #FFFFFF 100%)',
    soft: '#D8E2FF',
    border: '#7B96EB',
    text: '#1E3A8A',
  },
  {
    id: 'purple',
    name: 'Medium Purple',
    primary: '#9370db',
    onPrimary: '#FFFFFF',
    dark: '#4C1D95',
    gradient: 'linear-gradient(135deg, #9370db 0%, #6D48C5 100%)',
    cardBg: 'linear-gradient(145deg, #E7DFFF 0%, #F5F2FF 100%)',
    cardBorder: '#9370db',
    pageBg: '#F7F5FF',
    sidebarBg: 'linear-gradient(180deg, #EFEAFF 0%, #FFFFFF 100%)',
    soft: '#E7DFFF',
    border: '#B59EE8',
    text: '#4C1D95',
  },
  {
    id: 'emerald',
    name: 'Emerald Green',
    primary: '#00926c',
    onPrimary: '#FFFFFF',
    dark: '#064E3B',
    gradient: 'linear-gradient(135deg, #00926c 0%, #006B4F 100%)',
    cardBg: 'linear-gradient(145deg, #C7F2E3 0%, #ECFBF5 100%)',
    cardBorder: '#00926c',
    pageBg: '#F2FCF8',
    sidebarBg: 'linear-gradient(180deg, #D9F7EC 0%, #FFFFFF 100%)',
    soft: '#C7F2E3',
    border: '#4DC4A3',
    text: '#064E3B',
  },
  {
    id: 'mint',
    name: 'Spring Mint',
    primary: '#00e583',
    onPrimary: '#022C22',
    dark: '#065F46',
    gradient: 'linear-gradient(135deg, #00e583 0%, #00B868 100%)',
    cardBg: 'linear-gradient(145deg, #C4FFE4 0%, #EBFFF5 100%)',
    cardBorder: '#00e583',
    pageBg: '#F0FFF7',
    sidebarBg: 'linear-gradient(180deg, #D6FFEC 0%, #FFFFFF 100%)',
    soft: '#C4FFE4',
    border: '#34E599',
    text: '#064E3B',
  },
];

const LEGACY_THEME_MAP = {
  sunset: 'orange',
  rose: 'crimson',
  magenta: 'pink',
  amber: 'gold',
  cobalt: 'royal',
  indigo: 'royal',
  violet: 'purple',
  emerald: 'emerald',
  forest: 'emerald',
  cyan: 'mint',
};

export function getTeamTheme(team) {
  const rawId = team?.themeColor;
  const resolvedId = LEGACY_THEME_MAP[rawId] || rawId;
  const found = TEAM_COLOR_THEMES.find((t) => t.id === resolvedId);
  if (found) return found;
  if (team?.id) {
    let hash = 0;
    for (let i = 0; i < team.id.length; i += 1) {
      hash = (hash * 31 + team.id.charCodeAt(i)) % TEAM_COLOR_THEMES.length;
    }
    return TEAM_COLOR_THEMES[Math.abs(hash) % TEAM_COLOR_THEMES.length];
  }
  return TEAM_COLOR_THEMES[4];
}

export function pickRandomTeamTheme(existingTeams = []) {
  const used = new Set(
    existingTeams
      .filter((t) => !t.archived && t.themeColor)
      .map((t) => LEGACY_THEME_MAP[t.themeColor] || t.themeColor)
  );
  const available = TEAM_COLOR_THEMES.filter((t) => !used.has(t.id));
  const pool = available.length > 0 ? available : TEAM_COLOR_THEMES;
  const idx = Math.floor(Math.random() * pool.length);
  return pool[idx].id;
}
