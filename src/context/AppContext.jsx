import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { pickRandomTeamTheme } from '../data/teamThemes';
import {
  buildInitialWikiGardenFromLegacy,
  fetchAllSupabaseWiki,
  fileToAttachmentRecord,
  friendlyWikiError,
  getWikiAttachmentDownloadUrl,
  isSupabaseWikiAvailable,
  slugify,
  uploadFilesToSupabaseWiki,
} from '../lib/wikiService';
import {
  ADMIN_ACCOUNTS,
  ALL_TEAM_CATALOG,
  INITIAL_BUILDS,
  INITIAL_JOBS,
  INITIAL_MEETUPS,
  INITIAL_NOTIFICATIONS,
  INITIAL_SKILLS,
  INITIAL_STUDENTS,
  INITIAL_SUBMISSIONS,
  INITIAL_TALKS,
  INITIAL_TASKS,
  INITIAL_WIKIS,
  INITIAL_WIKI_EDIT_REQUESTS,
  INITIAL_WIKI_POSTS,
  INITIAL_WIKI_PROPOSALS,
} from '../data/seedData';

const STORAGE_KEY = 'g2r2_folks_pwa_state_v7';
const LEGACY_APP_STATE_ID = 'default_cohort';

const ARRAY_COLLECTIONS = [
  { key: 'teams', prefix: 'team' },
  { key: 'students', prefix: 'student' },
  { key: 'skills', prefix: 'skill' },
  { key: 'tasks', prefix: 'task' },
  { key: 'submissions', prefix: 'submission' },
  { key: 'builds', prefix: 'build' },
  { key: 'jobs', prefix: 'job' },
  { key: 'meetups', prefix: 'meetup' },
  { key: 'talks', prefix: 'talk' },
  { key: 'wikiProposals', prefix: 'wikiProposal' },
  { key: 'wikiPosts', prefix: 'wikiPost' },
  { key: 'wikiArticles', prefix: 'wikiArt' },
  { key: 'wikiVersions', prefix: 'wikiVer' },
  { key: 'wikiEditRequests', prefix: 'wikiEditRequest' },
  { key: 'wikiAttachments', prefix: 'wikiAtt' },
  { key: 'notifications', prefix: 'notification' },
  { key: 'registrationLogs', prefix: 'registrationLog' },
];

const PREFIX_TO_COLLECTION = Object.fromEntries(
  ARRAY_COLLECTIONS.map((c) => [c.prefix, c.key])
);

function makeId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function getIdTimestamp(id) {
  const match = String(id || '').match(/-(\d{10,})/);
  return match ? Number(match[1]) : 0;
}

function getInitials(name) {
  const parts = String(name || 'U')
    .trim()
    .split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || 'GF';
}

function buildDefaultAdminConfig() {
  const base = ADMIN_ACCOUNTS[0];
  return {
    id: base.id,
    name: base.name,
    username: base.username,
    email: base.email,
    password: base.password,
  };
}

function generateUniqueTeamCode(existingTeams = []) {
  const used = new Set(existingTeams.map((t) => String(t.teamCode || '').toUpperCase()));
  for (let i = 0; i < 40; i += 1) {
    const code = `TEAM-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    if (!used.has(code)) return code;
  }
  return `TEAM-${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

export function getLocalTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function normalizeTalkStatus(talk, todayIso = getLocalTodayIso()) {
  if (!talk || typeof talk !== 'object') return talk;
  if (talk.status === 'Scheduled' && talk.scheduledDate && talk.scheduledDate < todayIso) {
    return { ...talk, status: 'Completed' };
  }
  return talk;
}

function buildDefaultState() {
  const seedGarden = buildInitialWikiGardenFromLegacy(
    INITIAL_WIKI_POSTS,
    INITIAL_WIKI_EDIT_REQUESTS
  );
  return {
    teams: ALL_TEAM_CATALOG.map((t) => ({ ...t, archived: false })),
    students: INITIAL_STUDENTS,
    skills: INITIAL_SKILLS,
    tasks: INITIAL_TASKS,
    submissions: INITIAL_SUBMISSIONS,
    builds: INITIAL_BUILDS,
    jobs: INITIAL_JOBS,
    meetups: INITIAL_MEETUPS,
    talks: INITIAL_TALKS,
    wikis: INITIAL_WIKIS,
    wikiProposals: INITIAL_WIKI_PROPOSALS,
    wikiPosts: INITIAL_WIKI_POSTS,
    wikiArticles: seedGarden.articles,
    wikiVersions: seedGarden.versions,
    wikiEditRequests: seedGarden.editRequests,
    wikiAttachments: seedGarden.attachments,
    notifications: INITIAL_NOTIFICATIONS,
    registrationLogs: [],
    adminConfig: buildDefaultAdminConfig(),
  };
}

function normalizeState(rawState) {
  const base = buildDefaultState();
  if (!rawState || typeof rawState !== 'object') return base;
  const next = { ...base };
  for (const { key } of ARRAY_COLLECTIONS) {
    next[key] = Array.isArray(rawState[key]) ? rawState[key] : base[key];
  }
  if (!Array.isArray(rawState.wikiArticles) || rawState.wikiArticles.length === 0) {
    const legacyPosts = Array.isArray(rawState.wikiPosts) ? rawState.wikiPosts : INITIAL_WIKI_POSTS;
    const legacyReqs = Array.isArray(rawState.wikiEditRequests)
      ? rawState.wikiEditRequests
      : INITIAL_WIKI_EDIT_REQUESTS;
    const migrated = buildInitialWikiGardenFromLegacy(legacyPosts, legacyReqs);
    next.wikiArticles = migrated.articles;
    next.wikiVersions = migrated.versions;
    next.wikiEditRequests = migrated.editRequests;
    next.wikiAttachments = migrated.attachments;
  }
  if (
    (!Array.isArray(next.wikiAttachments) || next.wikiAttachments.length === 0) &&
    (next.wikiArticles || []).some((a) => a.id === 'wikipost-git-workflow')
  ) {
    next.wikiAttachments = base.wikiAttachments;
  }
  const todayIso = getLocalTodayIso();
  next.talks = (next.talks || []).map((t) => normalizeTalkStatus(t, todayIso));
  next.wikis =
    rawState.wikis && typeof rawState.wikis === 'object' && !Array.isArray(rawState.wikis)
      ? rawState.wikis
      : base.wikis;
  next.adminConfig =
    rawState.adminConfig && typeof rawState.adminConfig === 'object'
      ? { ...base.adminConfig, ...rawState.adminConfig }
      : base.adminConfig;
  return next;
}

function parseRowKey(rowId) {
  const idx = String(rowId || '').indexOf(':');
  if (idx === -1) return null;
  return {
    prefix: rowId.slice(0, idx),
    entityId: rowId.slice(idx + 1),
  };
}

function rowsToState(rows) {
  const legacyRow = rows.find((r) => r.id === LEGACY_APP_STATE_ID);
  const state = legacyRow?.data && Array.isArray(legacyRow.data.teams)
    ? normalizeState(legacyRow.data)
    : buildDefaultState();

  const maps = {};
  for (const { key } of ARRAY_COLLECTIONS) {
    const map = new Map();
    for (const item of state[key]) {
      if (item?.id) map.set(item.id, item);
    }
    maps[key] = map;
  }
  const wikisMap = { ...(state.wikis || {}) };
  let adminConfig = state.adminConfig || buildDefaultAdminConfig();

  for (const row of rows) {
    if (!row || row.id === LEGACY_APP_STATE_ID) continue;
    if (row.id === 'adminConfig:default' && row.data?.item) {
      adminConfig = { ...adminConfig, ...row.data.item };
      continue;
    }
    const parsed = parseRowKey(row.id);
    if (!parsed) continue;
    const { prefix, entityId } = parsed;
    const payload = row.data;

    if (prefix === 'wiki') {
      if (payload?.deleted) {
        delete wikisMap[entityId];
      } else if (payload?.item) {
        wikisMap[entityId] = payload.item;
      }
      continue;
    }

    const colKey = PREFIX_TO_COLLECTION[prefix];
    if (!colKey) continue;
    const map = maps[colKey];
    if (payload?.deleted) {
      map.delete(entityId);
    } else if (payload?.item && payload.item.id) {
      map.set(payload.item.id, payload.item);
    }
  }

  const rebuilt = { wikis: wikisMap, adminConfig };
  const todayIso = getLocalTodayIso();
  for (const { key } of ARRAY_COLLECTIONS) {
    rebuilt[key] = Array.from(maps[key].values()).sort(
      (a, b) => getIdTimestamp(b.id) - getIdTimestamp(a.id)
    );
  }
  rebuilt.talks = (rebuilt.talks || []).map((t) => normalizeTalkStatus(t, todayIso));
  return rebuilt;
}

function computeChangedRows(prevData, nextData) {
  const rows = [];
  const nowIso = new Date().toISOString();
  const prev = normalizeState(prevData);
  const next = normalizeState(nextData);

  for (const { key, prefix } of ARRAY_COLLECTIONS) {
    const prevMap = new Map((prev[key] || []).map((item) => [item.id, item]));
    const nextMap = new Map((next[key] || []).map((item) => [item.id, item]));

    for (const [id, item] of nextMap.entries()) {
      const prevItem = prevMap.get(id);
      if (!prevItem || JSON.stringify(prevItem) !== JSON.stringify(item)) {
        rows.push({
          id: `${prefix}:${id}`,
          data: { kind: prefix, item },
          updated_at: nowIso,
        });
      }
    }

    for (const [id, prevItem] of prevMap.entries()) {
      if (!nextMap.has(id)) {
        rows.push({
          id: `${prefix}:${id}`,
          data: { kind: prefix, deleted: true, item: prevItem },
          updated_at: nowIso,
        });
      }
    }
  }

  const prevWikis = prev.wikis || {};
  const nextWikis = next.wikis || {};
  for (const groupId of Object.keys(nextWikis)) {
    if (
      !prevWikis[groupId] ||
      JSON.stringify(prevWikis[groupId]) !== JSON.stringify(nextWikis[groupId])
    ) {
      rows.push({
        id: `wiki:${groupId}`,
        data: { kind: 'wiki', groupId, item: nextWikis[groupId] },
        updated_at: nowIso,
      });
    }
  }
  for (const groupId of Object.keys(prevWikis)) {
    if (!nextWikis[groupId]) {
      rows.push({
        id: `wiki:${groupId}`,
        data: { kind: 'wiki', groupId, deleted: true },
        updated_at: nowIso,
      });
    }
  }

  if (
    next.adminConfig &&
    JSON.stringify(prev.adminConfig || {}) !== JSON.stringify(next.adminConfig)
  ) {
    rows.push({
      id: 'adminConfig:default',
      data: { kind: 'adminConfig', item: next.adminConfig },
      updated_at: nowIso,
    });
  }

  return rows;
}

function buildAllAppStateRows(stateData) {
  const next = normalizeState(stateData);
  const nowIso = new Date().toISOString();
  const rows = [];
  for (const { key, prefix } of ARRAY_COLLECTIONS) {
    for (const item of next[key] || []) {
      if (!item?.id) continue;
      rows.push({
        id: `${prefix}:${item.id}`,
        data: { kind: prefix, item },
        updated_at: nowIso,
      });
    }
  }
  for (const groupId of Object.keys(next.wikis || {})) {
    rows.push({
      id: `wiki:${groupId}`,
      data: { kind: 'wiki', groupId, item: next.wikis[groupId] },
      updated_at: nowIso,
    });
  }
  if (next.adminConfig) {
    rows.push({
      id: 'adminConfig:default',
      data: { kind: 'adminConfig', item: next.adminConfig },
      updated_at: nowIso,
    });
  }
  return rows;
}

function applyRowToState(prevState, row, eventType = 'UPSERT') {
  if (!row || !row.id) return prevState;
  if (row.id === 'adminConfig:default' && row.data?.item) {
    return {
      ...prevState,
      adminConfig: { ...(prevState.adminConfig || buildDefaultAdminConfig()), ...row.data.item },
    };
  }
  if (row.id === LEGACY_APP_STATE_ID) {
    if (row.data && Array.isArray(row.data.teams)) {
      return normalizeState(row.data);
    }
    return prevState;
  }

  const parsed = parseRowKey(row.id);
  if (!parsed) return prevState;
  const { prefix, entityId } = parsed;
  const payload = row.data;
  const isDeleted = eventType === 'DELETE' || Boolean(payload?.deleted);

  if (prefix === 'wiki') {
    const nextWikis = { ...(prevState.wikis || {}) };
    if (isDeleted) {
      delete nextWikis[entityId];
    } else if (payload?.item) {
      nextWikis[entityId] = payload.item;
    }
    return { ...prevState, wikis: nextWikis };
  }

  const colKey = PREFIX_TO_COLLECTION[prefix];
  if (!colKey) return prevState;
  const list = prevState[colKey] || [];

  if (isDeleted) {
    return {
      ...prevState,
      [colKey]: list.filter((item) => item.id !== entityId),
    };
  }

  if (!payload?.item?.id) return prevState;
  const exists = list.some((item) => item.id === payload.item.id);
  const nextList = exists
    ? list.map((item) => (item.id === payload.item.id ? payload.item : item))
    : [payload.item, ...list].sort(
        (a, b) => getIdTimestamp(b.id) - getIdTimestamp(a.id)
      );

  return {
    ...prevState,
    [colKey]: nextList,
  };
}

function toLeadEmail(leadName) {
  const slug = String(leadName || 'lead')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '');
  return `${slug || 'lead'}@g2r2.edu`;
}

function loadState() {
  try {
    if (
      localStorage.getItem('g2r2_folks_pwa_state_v1') ||
      localStorage.getItem('g2r2_folks_pwa_state_v2') ||
      localStorage.getItem('g2r2_folks_pwa_state_v3')
    ) {
      localStorage.removeItem('g2r2_folks_pwa_state_v1');
      localStorage.removeItem('g2r2_folks_pwa_state_v2');
      localStorage.removeItem('g2r2_folks_pwa_state_v3');
      localStorage.removeItem('g2r2_auth_role');
      localStorage.removeItem('g2r2_student_id');
      localStorage.removeItem('g2r2_active_group');
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return buildDefaultState();
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.teams)) return buildDefaultState();
    return normalizeState(parsed);
  } catch {
    return buildDefaultState();
  }
}

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [data, setData] = useState(loadState);
  const [authRole, setAuthRole] = useState(() => {
    try {
      return localStorage.getItem('g2r2_auth_role') || null;
    } catch {
      return null;
    }
  });
  const [currentStudentId, setCurrentStudentId] = useState(() => {
    try {
      const val = localStorage.getItem('g2r2_student_id');
      return val && val !== 'null' ? val : null;
    } catch {
      return null;
    }
  });
  const [activeGroupId, setActiveGroupId] = useState(() => {
    try {
      const urlParam = new URLSearchParams(window.location.search).get('group');
      return urlParam || localStorage.getItem('g2r2_active_group') || null;
    } catch {
      return null;
    }
  });
  const initialIsWiki =
    typeof window !== 'undefined' && window.location.pathname.startsWith('/wiki');
  const [wikiRoute, setWikiRoute] = useState(() =>
    typeof window !== 'undefined' && window.location.pathname.startsWith('/wiki')
      ? window.location.pathname
      : '/wiki'
  );
  const [studentPage, setStudentPage] = useState(initialIsWiki ? 'wiki' : 'overview');
  const [studentHubTab, setStudentHubTab] = useState('meetups');
  const [redirectNotice, setRedirectNotice] = useState(false);

  const [leadGroupId, setLeadGroupId] = useState(() => {
    try {
      const val = localStorage.getItem('g2r2_lead_group');
      return val && val !== 'null' ? val : null;
    } catch {
      return null;
    }
  });
  const [leadPage, setLeadPage] = useState(initialIsWiki ? 'wiki' : 'dashboard');
  const [leadMeetupsTab, setLeadMeetupsTab] = useState('meetups');

  const [adminPage, setAdminPage] = useState(initialIsWiki ? 'wiki' : 'teams');
  const [adminHubTab, setAdminHubTab] = useState('calendar');

  const [supabaseWikiReady, setSupabaseWikiReady] = useState(false);
  const [supabaseWikiData, setSupabaseWikiData] = useState(null);
  const [wikiLoading, setWikiLoading] = useState(false);

  const [toast, setToast] = useState(null);
  const [supabaseSyncStatus, setSupabaseSyncStatus] = useState(
    isSupabaseConfigured ? 'syncing' : 'disabled'
  );
  const [authUser, setAuthUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [dbGroups, setDbGroups] = useState([]);
  const [memberships, setMemberships] = useState([]);
  const [allProfiles, setAllProfiles] = useState([]);

  const hasLoadedRemoteRef = useRef(false);
  const latestDataRef = useRef(data);
  const prevSnapshotRef = useRef(data);
  const pendingRowsRef = useRef(new Map());
  const flushTimerRef = useRef(null);
  const hydratePromiseRef = useRef(null);
  const inFlightIdsRef = useRef(new Set());
  const rlsAlertShownRef = useRef(false);

  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [deferredPrompt, setDeferredPrompt] = useState(null);

  useEffect(() => {
    latestDataRef.current = data;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore quota errors
    }
  }, [data]);

  const flushPendingRows = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) return { ok: true };
    if (flushTimerRef.current) {
      window.clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }

    const entries = Array.from(pendingRowsRef.current.entries());
    if (entries.length === 0) {
      setSupabaseSyncStatus('synced');
      return { ok: true };
    }

    const batch = entries.map(([, row]) => row);
    const batchIds = entries.map(([id]) => id);
    batchIds.forEach((id) => {
      pendingRowsRef.current.delete(id);
      inFlightIdsRef.current.add(id);
    });

    setSupabaseSyncStatus('syncing');
    const { error } = await supabase.from('app_state').upsert(batch, {
      onConflict: 'id',
    });

    batchIds.forEach((id) => inFlightIdsRef.current.delete(id));

    if (error) {
      console.error('Supabase sync failed:', error.message);
      // Re-queue failed rows unless newer local edits superseded them
      entries.forEach(([id, row]) => {
        if (!pendingRowsRef.current.has(id)) {
          pendingRowsRef.current.set(id, row);
        }
      });
      setSupabaseSyncStatus('error');
      if (
        !rlsAlertShownRef.current &&
        (error.code === '42501' || /row-level security/i.test(error.message || ''))
      ) {
        rlsAlertShownRef.current = true;
        setToast({
          id: Date.now(),
          type: 'info',
          message:
            'Database sync blocked by Supabase RLS. Run supabase/migrations/003_app_state_public_sync.sql in Supabase SQL Editor.',
        });
      }
      return { ok: false, error: error.message };
    }

    rlsAlertShownRef.current = false;
    if (pendingRowsRef.current.size > 0) {
      return flushPendingRows();
    }

    setSupabaseSyncStatus('synced');
    return { ok: true };
  }, []);

  const applyLocalChange = useCallback(
    (updater, { immediate = false } = {}) => {
      const prev = latestDataRef.current;
      const next = normalizeState(typeof updater === 'function' ? updater(prev) : updater);
      const changedRows = computeChangedRows(prevSnapshotRef.current, next);

      latestDataRef.current = next;
      prevSnapshotRef.current = next;
      setData(next);

      if (changedRows.length > 0 && isSupabaseConfigured && supabase) {
        changedRows.forEach((row) => pendingRowsRef.current.set(row.id, row));
        setSupabaseSyncStatus('syncing');

        if (hasLoadedRemoteRef.current) {
          if (immediate) {
            return flushPendingRows();
          }
          if (flushTimerRef.current) {
            window.clearTimeout(flushTimerRef.current);
          }
          flushTimerRef.current = window.setTimeout(() => {
            flushPendingRows();
          }, 80);
        }
      }

      return Promise.resolve({ ok: true });
    },
    [flushPendingRows]
  );

  const hydrateFromSupabase = useCallback(
    async ({ silent = false } = {}) => {
      if (!isSupabaseConfigured || !supabase) return latestDataRef.current;

      const task = (async () => {
        if (!silent) setSupabaseSyncStatus('syncing');
        const { data: rows, error } = await supabase
          .from('app_state')
          .select('id, data, updated_at');

        if (error) {
          console.error('Supabase fetch failed:', error.message);
          setSupabaseSyncStatus('error');
          hasLoadedRemoteRef.current = true;
          return latestDataRef.current;
        }

        let merged;
        if (!rows || rows.length === 0) {
          merged = normalizeState(latestDataRef.current);
          const seedRows = buildAllAppStateRows(merged);
          seedRows.forEach((row) => {
            if (!pendingRowsRef.current.has(row.id)) {
              pendingRowsRef.current.set(row.id, row);
            }
          });
        } else {
          merged = rowsToState(rows);
        }

        // Overlay any un-flushed local mutations so early offline/pre-load edits aren't lost
        for (const [, pendingRow] of pendingRowsRef.current.entries()) {
          merged = applyRowToState(merged, pendingRow, 'UPSERT');
        }

        latestDataRef.current = merged;
        prevSnapshotRef.current = merged;
        setData(merged);
        hasLoadedRemoteRef.current = true;

        if (pendingRowsRef.current.size > 0) {
          await flushPendingRows();
        } else {
          setSupabaseSyncStatus('synced');
        }

        return merged;
      })();

      hydratePromiseRef.current = task;
      return task;
    },
    [flushPendingRows]
  );

  const hydrateRelationalData = useCallback(async (userOverride = undefined) => {
    if (!isSupabaseConfigured || !supabase) return null;

    const activeUser =
      userOverride !== undefined
        ? userOverride
        : (await supabase.auth.getUser()).data?.user || null;

    setAuthUser(activeUser);

    const { data: groupsRows, error: groupsErr } = await supabase
      .from('groups')
      .select('*')
      .order('created_at', { ascending: false });

    if (!groupsErr && Array.isArray(groupsRows)) {
      setDbGroups(groupsRows);
    }

    if (!activeUser) {
      setProfile(null);
      setMemberships([]);
      setAllProfiles([]);
      return { user: null, profile: null, groups: groupsRows || [], memberships: [], profiles: [] };
    }

    const { data: ownProfile } = await supabase
      .from('profiles')
      .select('*')
      .eq('user_id', activeUser.id)
      .maybeSingle();

    const { data: memberRows } = await supabase
      .from('group_members')
      .select('*')
      .order('created_at', { ascending: false });

    const { data: visibleProfiles } = await supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false });

    setProfile(ownProfile || null);
    setMemberships(Array.isArray(memberRows) ? memberRows : []);
    setAllProfiles(Array.isArray(visibleProfiles) ? visibleProfiles : ownProfile ? [ownProfile] : []);

    return {
      user: activeUser,
      profile: ownProfile || null,
      groups: groupsRows || [],
      memberships: memberRows || [],
      profiles: visibleProfiles || [],
    };
  }, []);

  // Initial load + Realtime subscription + foreground refresh from Supabase
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return undefined;

    hydrateFromSupabase();
    hydrateRelationalData();

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        setAuthRole(null);
        setCurrentStudentId(null);
        setLeadGroupId(null);
      }
      hydrateRelationalData(session?.user || null);
    });

    const channel = supabase
      .channel('app_state_sync')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'app_state',
        },
        (payload) => {
          const row = payload.eventType === 'DELETE' ? payload.old : payload.new;
          if (!row?.id) return;
          if (pendingRowsRef.current.has(row.id) || inFlightIdsRef.current.has(row.id)) {
            return;
          }
          const next = applyRowToState(latestDataRef.current, row, payload.eventType);
          latestDataRef.current = next;
          prevSnapshotRef.current = next;
          setData(next);
          setSupabaseSyncStatus('synced');
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'groups' },
        () => hydrateRelationalData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'group_members' },
        () => hydrateRelationalData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles' },
        () => hydrateRelationalData()
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          hydrateFromSupabase({ silent: true });
          hydrateRelationalData();
        }
      });

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        hydrateFromSupabase({ silent: true });
        hydrateRelationalData();
      }
    };
    const onOnlineRefresh = () => {
      hydrateFromSupabase({ silent: true });
      hydrateRelationalData();
    };

    document.addEventListener('visibilitychange', onVisibilityOrFocus);
    window.addEventListener('focus', onVisibilityOrFocus);
    window.addEventListener('online', onOnlineRefresh);

    return () => {
      if (flushTimerRef.current) {
        window.clearTimeout(flushTimerRef.current);
      }
      authListener?.subscription?.unsubscribe();
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
      window.removeEventListener('focus', onVisibilityOrFocus);
      window.removeEventListener('online', onOnlineRefresh);
      supabase.removeChannel(channel);
    };
  }, [hydrateFromSupabase, hydrateRelationalData]);

  useEffect(() => {
    try {
      if (authRole) localStorage.setItem('g2r2_auth_role', authRole);
      else localStorage.removeItem('g2r2_auth_role');
    } catch {
      // ignore
    }
  }, [authRole]);

  useEffect(() => {
    try {
      if (currentStudentId) localStorage.setItem('g2r2_student_id', currentStudentId);
      else localStorage.removeItem('g2r2_student_id');
    } catch {
      // ignore
    }
  }, [currentStudentId]);

  useEffect(() => {
    try {
      if (leadGroupId) localStorage.setItem('g2r2_lead_group', leadGroupId);
      else localStorage.removeItem('g2r2_lead_group');
    } catch {
      // ignore
    }
  }, [leadGroupId]);

  useEffect(() => {
    try {
      if (activeGroupId) {
        localStorage.setItem('g2r2_active_group', activeGroupId);
        const url = new URL(window.location.href);
        url.searchParams.set('group', activeGroupId);
        window.history.replaceState({}, '', url.toString());
      } else {
        localStorage.removeItem('g2r2_active_group');
        const url = new URL(window.location.href);
        url.searchParams.delete('group');
        window.history.replaceState({}, '', url.toString());
      }
    } catch {
      // ignore
    }
  }, [activeGroupId]);

  // Automatically mark past-date Scheduled TalkUps as Completed
  useEffect(() => {
    const todayIso = getLocalTodayIso();
    const hasExpiredScheduled = (data.talks || []).some(
      (t) => t.status === 'Scheduled' && t.scheduledDate && t.scheduledDate < todayIso
    );
    if (!hasExpiredScheduled) return;
    applyLocalChange(
      (prev) => ({
        ...prev,
        talks: (prev.talks || []).map((t) => normalizeTalkStatus(t, todayIso)),
      }),
      { immediate: true }
    );
  }, [data.talks]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    const onBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, []);

  const showToast = (message, tone = 'success') => {
    const id = Date.now();
    setToast({ id, message, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3600);
  };

  const promptInstall = async () => {
    if (!deferredPrompt) {
      showToast('Use browser menu → "Install app" or "Add to Home Screen".', 'info');
      return;
    }
    deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice?.outcome === 'accepted') {
      showToast('g2r2 folks installed as a standalone app.');
    }
    setDeferredPrompt(null);
  };

  const mergedData = useMemo(() => {
    if (!isSupabaseConfigured) return data;

    const profilesById = new Map(allProfiles.map((p) => [p.user_id, p]));
    const existingTeamsById = new Map((data.teams || []).map((t) => [t.id, t]));
    const teamsMap = new Map(existingTeamsById);

    dbGroups.forEach((g) => {
      const existing = existingTeamsById.get(g.group_id);
      const leadProf = g.lead_user_id ? profilesById.get(g.lead_user_id) : null;
      teamsMap.set(g.group_id, {
        ...(existing || {}),
        id: g.group_id,
        name: g.group_name,
        description: g.group_description || '',
        leadUserId: g.lead_user_id || null,
        leadName: leadProf?.full_name || existing?.leadName || 'Unassigned',
        leadEmail: leadProf?.email || existing?.leadEmail || '',
        icon: g.icon || existing?.icon || 'groups',
        progress: g.progress ?? existing?.progress ?? 0,
        archived: Boolean(g.archived),
      });
    });

    const existingStudentsById = new Map((data.students || []).map((s) => [s.id, s]));
    const studentsMap = new Map(existingStudentsById);

    const activeGroupsByUser = new Map();
    memberships.forEach((m) => {
      if (m.status === 'active' && m.membership_role === 'member') {
        const list = activeGroupsByUser.get(m.user_id) || [];
        if (!list.includes(m.group_id)) list.push(m.group_id);
        activeGroupsByUser.set(m.user_id, list);
      }
    });

    allProfiles
      .filter((p) => p.role === 'student')
      .forEach((p) => {
        const existing = existingStudentsById.get(p.user_id);
        studentsMap.set(p.user_id, {
          ...(existing || {}),
          id: p.user_id,
          name: p.full_name || existing?.name || p.email,
          initials: p.initials || getInitials(p.full_name || p.email),
          email: p.email,
          college: p.college || existing?.college || 'Cohort 2026',
          groupIds: activeGroupsByUser.get(p.user_id) || [],
          lastActiveDaysAgo: existing?.lastActiveDaysAgo ?? 0,
        });
      });

    return {
      ...data,
      teams: Array.from(teamsMap.values()),
      students: Array.from(studentsMap.values()),
      wikiArticles: supabaseWikiReady && supabaseWikiData ? supabaseWikiData.articles : data.wikiArticles,
      wikiVersions: supabaseWikiReady && supabaseWikiData ? supabaseWikiData.versions : data.wikiVersions,
      wikiEditRequests:
        supabaseWikiReady && supabaseWikiData
          ? [
              ...(data.wikiEditRequests || []).filter((r) => r.requestType === 'document'),
              ...supabaseWikiData.editRequests,
            ]
          : data.wikiEditRequests,
      wikiAttachments:
        supabaseWikiReady && supabaseWikiData ? supabaseWikiData.attachments : data.wikiAttachments,
    };
  }, [data, dbGroups, allProfiles, memberships, supabaseWikiReady, supabaseWikiData]);

  const currentStudent = useMemo(() => {
    if (profile && profile.role === 'student') {
      const fromList = mergedData.students.find((s) => s.id === profile.user_id);
      if (fromList) return fromList;
      return {
        id: profile.user_id,
        name: profile.full_name || profile.email,
        initials: profile.initials || getInitials(profile.full_name || profile.email),
        email: profile.email,
        college: profile.college || 'Cohort 2026',
        groupIds: memberships
          .filter((m) => m.user_id === profile.user_id && m.status === 'active')
          .map((m) => m.group_id),
        lastActiveDaysAgo: 0,
      };
    }
    return mergedData.students.find((s) => s.id === currentStudentId) || null;
  }, [mergedData.students, currentStudentId, profile, memberships]);

  const studentGroups = useMemo(() => {
    if (isSupabaseConfigured && authUser && profile?.role === 'student') {
      const activeIds = new Set(
        memberships
          .filter((m) => m.user_id === authUser.id && m.status === 'active')
          .map((m) => m.group_id)
      );
      return mergedData.teams.filter((t) => !t.archived && activeIds.has(t.id));
    }
    const ids = currentStudent?.groupIds || [];
    return mergedData.teams.filter((t) => !t.archived && ids.includes(t.id));
  }, [mergedData.teams, currentStudent, authUser, profile, memberships]);

  const pendingStudentGroups = useMemo(() => {
    if (!authUser) return [];
    const pendingIds = new Set(
      memberships
        .filter((m) => m.user_id === authUser.id && m.status === 'pending')
        .map((m) => m.group_id)
    );
    return mergedData.teams.filter((t) => !t.archived && pendingIds.has(t.id));
  }, [mergedData.teams, authUser, memberships]);

  const rejectedStudentGroups = useMemo(() => {
    if (!authUser) return [];
    const rejectedIds = new Set(
      memberships
        .filter((m) => m.user_id === authUser.id && m.status === 'rejected')
        .map((m) => m.group_id)
    );
    return mergedData.teams.filter((t) => !t.archived && rejectedIds.has(t.id));
  }, [mergedData.teams, authUser, memberships]);

  const activeGroup = useMemo(() => {
    const found = mergedData.teams.find((t) => t.id === activeGroupId && !t.archived) || null;
    if (!found) return null;
    if (authRole === 'student' && isSupabaseConfigured && authUser) {
      const hasActive = studentGroups.some((g) => g.id === found.id);
      return hasActive ? found : null;
    }
    return found;
  }, [mergedData.teams, activeGroupId, authRole, authUser, studentGroups]);

  const leadGroup = useMemo(
    () => mergedData.teams.find((t) => t.id === leadGroupId && !t.archived) || null,
    [mergedData.teams, leadGroupId]
  );

  // Auth Actions
  const registerStudent = async ({ fullName, email, password, primaryTeamId, secondaryTeamId }) => {
    const cleanName = fullName.trim();
    const cleanSlug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '.') || 'student';
    const studentEmail = String(email || '').trim().toLowerCase() || `${cleanSlug}@g2r2.edu`;

    if (isSupabaseConfigured && supabase) {
      const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
        email: studentEmail,
        password: String(password || ''),
        options: {
          data: {
            full_name: cleanName,
            primary_team_id: primaryTeamId || '',
            secondary_team_id:
              secondaryTeamId && secondaryTeamId !== 'none' && secondaryTeamId !== primaryTeamId
                ? secondaryTeamId
                : '',
          },
        },
      });

      if (signUpErr) {
        return { ok: false, error: signUpErr.message };
      }

      const createdUser = signUpData?.user;
      if (!createdUser) {
        return { ok: false, error: 'Could not create student account.' };
      }

      if (!signUpData.session) {
        showToast('Account created! Please check your email to confirm before signing in.', 'info');
        return { ok: true, requiresEmailConfirmation: true };
      }

      const rel = await hydrateRelationalData(createdUser);
      await hydrateFromSupabase({ silent: true });

      const activeIds = (rel?.memberships || [])
        .filter((m) => m.user_id === createdUser.id && m.status === 'active')
        .map((m) => m.group_id);

      const newStudent = {
        id: createdUser.id,
        name: cleanName,
        initials: getInitials(cleanName),
        email: studentEmail,
        college: 'Cohort 2026',
        groupIds: activeIds,
        lastActiveDaysAgo: 0,
      };

      const requestedTeams = [];
      if (primaryTeamId) requestedTeams.push(primaryTeamId);
      if (secondaryTeamId && secondaryTeamId !== 'none' && secondaryTeamId !== primaryTeamId) {
        requestedTeams.push(secondaryTeamId);
      }

      await applyLocalChange(
        (prev) => ({
          ...prev,
          students: [newStudent, ...prev.students.filter((s) => s.id !== createdUser.id)],
          registrationLogs: [
            {
              id: makeId('reg'),
              name: newStudent.name,
              teams: requestedTeams,
              createdAt: new Date().toISOString(),
            },
            ...prev.registrationLogs,
          ],
        }),
        { immediate: true }
      );

      setCurrentStudentId(createdUser.id);
      if (activeIds.length === 1) {
        setActiveGroupId(activeIds[0]);
        setStudentPage('tasks');
      } else {
        setActiveGroupId(null);
        setStudentPage('overview');
      }
      setAuthRole('student');
      showToast('Account created! Your team membership request is pending Admin approval.');
      return { ok: true };
    }

    const existing = latestDataRef.current.students.find(
      (s) => s.email?.trim().toLowerCase() === studentEmail
    );
    if (existing) {
      return {
        ok: false,
        error: 'An account with this email already exists. Please sign in instead.',
      };
    }

    const id = makeId('stu');
    const groupIds = [];
    if (primaryTeamId) groupIds.push(primaryTeamId);
    if (secondaryTeamId && secondaryTeamId !== 'none' && secondaryTeamId !== primaryTeamId) {
      groupIds.push(secondaryTeamId);
    }

    const newStudent = {
      id,
      name: cleanName,
      initials: getInitials(cleanName),
      email: studentEmail,
      password: password || '',
      college: 'Member',
      groupIds,
      lastActiveDaysAgo: 0,
    };

    const syncRes = await applyLocalChange(
      (prev) => ({
        ...prev,
        students: [newStudent, ...prev.students],
        registrationLogs: [
          {
            id: makeId('reg'),
            name: newStudent.name,
            teams: groupIds,
            createdAt: new Date().toISOString(),
          },
          ...prev.registrationLogs,
        ],
      }),
      { immediate: true }
    );

    if (!syncRes.ok) {
      return {
        ok: false,
        error: `Could not save account to database (${syncRes.error}). Please check Supabase connection.`,
      };
    }

    setCurrentStudentId(id);
    if (groupIds.length === 1) {
      setActiveGroupId(groupIds[0]);
      setStudentPage('tasks');
    } else {
      setActiveGroupId(null);
      setStudentPage('overview');
    }
    setAuthRole('student');
    showToast('Account created and saved to cohort database.');
    return { ok: true };
  };

  const matchCredentials = (stateSnapshot, ident, pass) => {
    const adminCandidates = [
      ...(stateSnapshot.adminConfig ? [stateSnapshot.adminConfig] : []),
      ...ADMIN_ACCOUNTS.filter(
        (a) => !stateSnapshot.adminConfig || a.id !== stateSnapshot.adminConfig.id
      ),
    ];
    const adminMatch = adminCandidates.find(
      (a) =>
        (a.username?.toLowerCase() === ident ||
          a.name?.trim().toLowerCase() === ident ||
          a.email?.toLowerCase() === ident) &&
        a.password === pass
    );
    if (adminMatch) return { type: 'admin', account: adminMatch };

    const leadMatch = stateSnapshot.teams.find(
      (t) =>
        !t.archived &&
        ((t.leadDno && t.leadDno.trim().toLowerCase() === ident) ||
          t.leadName?.trim().toLowerCase() === ident ||
          t.leadEmail?.toLowerCase() === ident) &&
        t.temporaryPassword === pass
    );
    if (leadMatch) return { type: 'lead', team: leadMatch };

    const studentMatch = stateSnapshot.students.find(
      (s) =>
        ((s.dno && s.dno.trim().toLowerCase() === ident) ||
          s.name?.trim().toLowerCase() === ident ||
          s.email?.trim().toLowerCase() === ident) &&
        s.password === pass
    );
    if (studentMatch) return { type: 'student', student: studentMatch };

    return null;
  };

  const signInWithCredentials = async (identifierInput, passwordInput) => {
    const ident = String(identifierInput || '').trim().toLowerCase();
    const pass = String(passwordInput || '');
    if (!ident || !pass) {
      return { ok: false, error: 'Please enter your D.No / Username and password.' };
    }

    if (isSupabaseConfigured && !hasLoadedRemoteRef.current && hydratePromiseRef.current) {
      await hydratePromiseRef.current;
    }

    // Team Leads must strictly use the Admin-provided password
    const leadTeamCandidate = (latestDataRef.current.teams || []).find(
      (t) =>
        !t.archived &&
        ((t.leadDno && t.leadDno.trim().toLowerCase() === ident) ||
          t.leadName?.trim().toLowerCase() === ident ||
          t.leadEmail?.toLowerCase() === ident)
    );
    if (
      leadTeamCandidate &&
      leadTeamCandidate.temporaryPassword &&
      pass !== leadTeamCandidate.temporaryPassword
    ) {
      return {
        ok: false,
        error: 'Invalid password. Only the Admin-provided Team Lead password is valid.',
      };
    }

    const appStateMatch = matchCredentials(latestDataRef.current, ident, pass);

    if (appStateMatch?.type === 'admin') {
      setAdminPage('teams');
      setAuthRole('admin');
      showToast(`Signed in as ${appStateMatch.account.name}.`);
      return { ok: true, role: 'admin' };
    }

    if (appStateMatch?.type === 'lead') {
      setLeadGroupId(appStateMatch.team.id);
      setLeadPage('dashboard');
      setAuthRole('lead');
      showToast(`Signed in to ${appStateMatch.team.name}.`);
      return { ok: true, role: 'lead' };
    }

    if (appStateMatch?.type === 'student') {
      setCurrentStudentId(appStateMatch.student.id);
      if (appStateMatch.student.groupIds.length === 1) {
        setActiveGroupId(appStateMatch.student.groupIds[0]);
        setStudentPage('tasks');
      } else {
        setActiveGroupId(null);
        setStudentPage('overview');
      }
      setAuthRole('student');
      showToast(`Welcome back, ${appStateMatch.student.name}.`);
      return { ok: true, role: 'student' };
    }

    if (isSupabaseConfigured && supabase) {
      let emailToUse = ident;
      if (!ident.includes('@')) {
        const { data: resolvedEmail } = await supabase.rpc('resolve_login_email', {
          identifier: ident,
        });
        emailToUse = resolvedEmail || (ident === 'admin' ? 'admin@g2r2.edu' : ident);
      }

      const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
        email: emailToUse,
        password: pass,
      });

      if (!authErr && authData?.user) {
        const rel = await hydrateRelationalData(authData.user);
        await hydrateFromSupabase({ silent: true });

        const userProfile = rel?.profile;
        const role = userProfile?.role || 'student';

        if (role === 'admin') {
          setAdminPage('teams');
          setAuthRole('admin');
          showToast(`Signed in as ${userProfile?.full_name || 'Admin'}.`);
          return { ok: true, role: 'admin' };
        }

        if (role === 'lead') {
          const activeLeadMembership = (rel?.memberships || []).find(
            (m) =>
              m.user_id === authData.user.id &&
              m.membership_role === 'lead' &&
              m.status === 'active'
          );
          const assignedGroup =
            activeLeadMembership?.group_id ||
            (rel?.groups || []).find((g) => g.lead_user_id === authData.user.id && !g.archived)
              ?.group_id ||
            null;

          if (!assignedGroup) {
            await supabase.auth.signOut();
            return {
              ok: false,
              error: 'No active team is assigned to this Team Lead account yet.',
            };
          }

          setLeadGroupId(assignedGroup);
          setLeadPage('dashboard');
          setAuthRole('lead');
          showToast(`Signed in as ${userProfile?.full_name || 'Team Lead'}.`);
          return { ok: true, role: 'lead' };
        }

        const activeGroupIds = (rel?.memberships || [])
          .filter((m) => m.user_id === authData.user.id && m.status === 'active')
          .map((m) => m.group_id);

        setCurrentStudentId(authData.user.id);
        if (activeGroupIds.length === 1) {
          setActiveGroupId(activeGroupIds[0]);
          setStudentPage('tasks');
        } else {
          setActiveGroupId(null);
          setStudentPage('overview');
        }
        setAuthRole('student');
        showToast(`Welcome back, ${userProfile?.full_name || 'Student'}.`);
        return { ok: true, role: 'student' };
      }

      return {
        ok: false,
        error: authErr?.message || 'Invalid credentials. Check your D.No / Username and password.',
      };
    }

    return { ok: false, error: 'Invalid credentials. Check your D.No / Username and password.' };
  };

  const changeLeadPassword = async (newPassword) => {
    const clean = String(newPassword || '');
    if (clean.length < 6) {
      return { ok: false, error: 'New password must be at least 6 characters.' };
    }
    if (!isSupabaseConfigured || !supabase || !authUser) {
      return { ok: false, error: 'Active Supabase session is required.' };
    }

    const { error: authErr } = await supabase.auth.updateUser({ password: clean });
    if (authErr) {
      return { ok: false, error: authErr.message };
    }

    const { error: profErr } = await supabase
      .from('profiles')
      .update({ must_change_password: false })
      .eq('user_id', authUser.id);

    if (profErr) {
      return { ok: false, error: profErr.message };
    }

    setProfile((prev) => (prev ? { ...prev, must_change_password: false } : prev));
    showToast('Password updated. Welcome to your Team Lead dashboard.');
    return { ok: true };
  };

  const signOut = async () => {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut().catch(() => {});
    }
    setAuthUser(null);
    setProfile(null);
    setMemberships([]);
    setAllProfiles([]);
    setAuthRole(null);
    setCurrentStudentId(null);
    setActiveGroupId(null);
    setLeadGroupId(null);
    setStudentPage('overview');
  };

  // Student Workspace Navigation
  const selectGroup = (groupId, targetPage = 'tasks') => {
    setActiveGroupId(groupId);
    setStudentPage(targetPage);
    setRedirectNotice(false);
  };

  const clearGroupToOverview = (withRedirectBanner = false) => {
    setActiveGroupId(null);
    setStudentPage('overview');
    setRedirectNotice(withRedirectBanner);
  };

  const markAllNotificationsRead = (targetIds = null) => {
    const idSet = Array.isArray(targetIds) ? new Set(targetIds) : null;
    applyLocalChange((prev) => ({
      ...prev,
      notifications: (prev.notifications || []).map((n) =>
        !idSet || idSet.has(n.id) ? { ...n, read: true } : n
      ),
    }));
  };

  const submitTaskEvidence = ({ taskId, link, images, notes }) => {
    if (!activeGroupId || !currentStudent) return;
    applyLocalChange(
      (prev) => {
        const existing = prev.submissions.find(
          (s) => s.taskId === taskId && s.studentId === currentStudent.id
        );
        const nextVer = existing ? `v${parseInt(existing.version.replace('v', ''), 10) + 1}` : 'v1';
        const newSub = {
          id: existing ? existing.id : makeId('sub'),
          taskId,
          groupId: activeGroupId,
          studentId: currentStudent.id,
          studentName: currentStudent.name,
          studentInitials: currentStudent.initials,
          version: nextVer,
          status: 'Completed',
          link,
          images,
          notes,
          leadNote: '',
          submittedAt: new Date().toISOString().slice(0, 10),
        };
        const nextSubs = existing
          ? prev.submissions.map((s) => (s.id === existing.id ? newSub : s))
          : [newSub, ...prev.submissions];
        return {
          ...prev,
          submissions: nextSubs,
        };
      },
      { immediate: true }
    );
    showToast('Project submitted and marked as completed.');
  };

  const publishBuild = ({ title, link, techStack }) => {
    if (!activeGroupId || !currentStudent) return;
    const item = {
      id: makeId('build'),
      groupId: activeGroupId,
      studentId: currentStudent.id,
      studentName: currentStudent.name,
      title,
      link,
      techStack,
      date: new Date().toISOString().slice(0, 10),
    };
    applyLocalChange((prev) => ({ ...prev, builds: [item, ...prev.builds] }), {
      immediate: true,
    });
    showToast('Build published to team showcase.');
  };

  const deleteBuild = (buildId) => {
    applyLocalChange(
      (prev) => ({
        ...prev,
        builds: prev.builds.filter((b) => b.id !== buildId),
      }),
      { immediate: true }
    );
    showToast('Build removed from your showcase.', 'info');
  };

  const rsvpMeetup = (meetupId, status) => {
    if (!currentStudent) return;
    applyLocalChange((prev) => ({
      ...prev,
      meetups: prev.meetups.map((m) =>
        m.id === meetupId
          ? { ...m, rsvps: { ...m.rsvps, [currentStudent.id]: status } }
          : m
      ),
    }));
    showToast(`RSVP updated: ${status}`);
  };

  const submitTalkRequest = ({ topic, preferredSpeaker, reason }) => {
    if (!activeGroup || !currentStudent) return;
    const newTalk = {
      id: makeId('talk'),
      groupId: activeGroup.id,
      teamName: activeGroup.name,
      requesterId: currentStudent.id,
      requesterName: currentStudent.name,
      topic,
      preferredSpeaker: preferredSpeaker || 'Open to Lead suggestion',
      reason,
      status: 'Pending',
      votes: [currentStudent.id],
      proposedDate: '',
      scheduledDate: '',
      scheduledTime: '',
      leadNote: '',
      adminDeclineReason: '',
      requestedAt: 'Just now',
      ratings: {},
    };
    applyLocalChange(
      (prev) => ({
        ...prev,
        talks: [newTalk, ...prev.talks],
      }),
      {
        immediate: true,
      }
    );
    showToast('Talk request submitted to your Team Lead.');
  };

  const toggleTalkVote = (talkId) => {
    if (!currentStudent) return;
    applyLocalChange((prev) => ({
      ...prev,
      talks: prev.talks.map((t) => {
        if (t.id !== talkId) return t;
        const has = t.votes.includes(currentStudent.id);
        return {
          ...t,
          votes: has
            ? t.votes.filter((id) => id !== currentStudent.id)
            : [...t.votes, currentStudent.id],
        };
      }),
    }));
  };

  const rateCompletedTalk = (talkId, stars, comment) => {
    if (!currentStudent) return;
    applyLocalChange((prev) => ({
      ...prev,
      talks: prev.talks.map((t) =>
        t.id === talkId
          ? {
              ...t,
              ratings: {
                ...(t.ratings || {}),
                [currentStudent.id]: { stars, comment },
              },
            }
          : t
      ),
    }));
    showToast('Thank you for rating this session.');
  };

  const submitWikiProposal = ({ summary, contentText }) => {
    if (!activeGroupId || !currentStudent) return;
    const currentWiki = data.wikis[activeGroupId] || { revision: 'rev-1' };
    const proposedGuidelines = contentText
      .split('\n')
      .map((line) => line.replace(/^\d+[\).\s]+/, '').trim())
      .filter(Boolean);
    const proposal = {
      id: makeId('wp'),
      groupId: activeGroupId,
      authorId: currentStudent.id,
      authorName: currentStudent.name,
      baseRevision: currentWiki.revision,
      summary,
      proposedGuidelines,
      status: 'pending',
      leadNote: '',
      createdAt: new Date().toISOString().slice(0, 10),
    };
    applyLocalChange(
      (prev) => ({
        ...prev,
        wikiProposals: [proposal, ...prev.wikiProposals],
      }),
      { immediate: true }
    );
    showToast('Wiki edit proposal submitted for Lead approval.');
  };

  // Lead Actions
  const syncSkillsFromTags = (prevSkills, groupId, tags) => {
    const existingNames = new Set(
      prevSkills.filter((s) => s.groupId === groupId).map((s) => s.name.toLowerCase())
    );
    const added = [];
    tags.forEach((rawTag) => {
      const clean = rawTag.trim();
      if (!clean || existingNames.has(clean.toLowerCase())) return;
      existingNames.add(clean.toLowerCase());
      added.push({
        id: makeId('sk'),
        groupId,
        name: clean,
        category: 'Synced from Jobs',
        description: `Automatically synced from job role tags in ${groupId}.`,
        status: 'Active',
        history: ['Synced from Jobs module'],
      });
    });
    return added.length ? [...prevSkills, ...added] : prevSkills;
  };

  const saveJob = (jobInput, editingId = null) => {
    const normalizedTags = Array.from(
      new Set(
        String(jobInput.skillsText || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
    const payload = {
      id: editingId || makeId('job'),
      groupId: leadGroupId,
      title: jobInput.title,
      company: jobInput.company,
      location: jobInput.location,
      type: jobInput.type,
      link: jobInput.link,
      description: jobInput.description,
      skills: normalizedTags,
    };
    applyLocalChange(
      (prev) => ({
        ...prev,
        jobs: editingId
          ? prev.jobs.map((j) => (j.id === editingId ? payload : j))
          : [payload, ...prev.jobs],
        skills: syncSkillsFromTags(prev.skills, leadGroupId, normalizedTags),
      }),
      { immediate: true }
    );
    showToast(editingId ? 'Job post updated & skills synced.' : 'Job post added & skills synced.');
  };

  const deleteJob = (jobId) => {
    applyLocalChange(
      (prev) => ({ ...prev, jobs: prev.jobs.filter((j) => j.id !== jobId) }),
      { immediate: true }
    );
    showToast('Job post deleted.', 'info');
  };

  const addSkill = ({ name, category, description }) => {
    const item = {
      id: makeId('sk'),
      groupId: leadGroupId,
      name: name.trim(),
      category: category.trim() || 'Core',
      description: description.trim(),
      status: 'Active',
      history: ['Added to group catalog'],
    };
    applyLocalChange((prev) => ({ ...prev, skills: [item, ...prev.skills] }), {
      immediate: true,
    });
    showToast(`Skill "${item.name}" added.`);
  };

  const renameSkill = (skillId, newName) => {
    if (!newName.trim()) return;
    applyLocalChange((prev) => ({
      ...prev,
      skills: prev.skills.map((s) =>
        s.id === skillId
          ? {
              ...s,
              name: newName.trim(),
              history: [`Renamed from "${s.name}"`, ...(s.history || [])],
            }
          : s
      ),
    }));
    showToast('Skill renamed.');
  };

  const createTask = (taskInput) => {
    const item = {
      id: makeId('task'),
      groupId: leadGroupId,
      title: taskInput.title,
      type: taskInput.type,
      dueDate: taskInput.dueDate,
      instructions: taskInput.instructions,
      linkedSkills: taskInput.linkedSkills,
      referenceLinks: [],
      requireEvidence: taskInput.requireEvidence,
      createdBy: leadGroup?.leadName || 'Team Lead',
      createdAt: new Date().toISOString().slice(0, 10),
    };
    const notif = {
      id: makeId('notif'),
      scope: 'group',
      groupId: leadGroupId,
      teamName: leadGroup?.name || 'Team',
      icon: 'assignment',
      title: `New ${taskInput.type}: ${taskInput.title}`,
      body: `${item.createdBy} posted "${taskInput.title}" (Due ${taskInput.dueDate}) for ${leadGroup?.name || 'your team'}.`,
      time: 'Just now',
      read: false,
    };
    applyLocalChange(
      (prev) => ({
        ...prev,
        tasks: [item, ...prev.tasks],
        notifications: [notif, ...(prev.notifications || [])],
      }),
      {
        immediate: true,
      }
    );
    showToast(`${taskInput.type} published to team workspace.`);
  };

  const reviewSubmission = (submissionId, status, leadNote) => {
    applyLocalChange(
      (prev) => ({
        ...prev,
        submissions: prev.submissions.map((s) =>
          s.id === submissionId ? { ...s, status, leadNote } : s
        ),
      }),
      { immediate: true }
    );
    showToast(`Submission marked as ${status}.`);
  };

  const scheduleMeetup = ({ title, location, date, time, meetingLink, linkEnabled }) => {
    const format = meetingLink ? 'Online' : 'In-person';
    const isEnabled = linkEnabled !== undefined ? Boolean(linkEnabled) : Boolean(meetingLink);
    const item = {
      id: makeId('meet'),
      groupId: leadGroupId,
      teamName: leadGroup?.name || 'Team',
      leadName: leadGroup?.leadName || 'Team Lead',
      title,
      description: `Cohort meetup led by ${leadGroup?.leadName || 'Team Lead'}.`,
      date,
      time: time || '05:00 PM',
      startAt: `${date}T17:00:00`,
      endAt: `${date}T18:00:00`,
      format,
      location: location || 'Online Room',
      meetingLink: meetingLink || '',
      linkEnabled: isEnabled,
      status: 'Scheduled',
      notes: '',
    };
    const notif = isEnabled
      ? {
          id: makeId('notif'),
          scope: 'group',
          groupId: leadGroupId,
          teamName: leadGroup?.name || 'Team',
          icon: 'event',
          title: `Meetup Event Enabled: ${title}`,
          body: `${title} on ${date} at ${time || '05:00 PM'} (${format}) for ${leadGroup?.name || 'your team'}.`,
          time: 'Just now',
          read: false,
        }
      : null;
    applyLocalChange(
      (prev) => ({
        ...prev,
        meetups: [item, ...prev.meetups],
        notifications: notif ? [notif, ...(prev.notifications || [])] : prev.notifications,
      }),
      {
        immediate: true,
      }
    );
    showToast(isEnabled ? 'Meetup enabled & team notified.' : 'Meetup saved on calendar.');
  };

  const updateMeetup = (meetupId, patch) => {
    applyLocalChange(
      (prev) => {
        const target = prev.meetups.find((m) => m.id === meetupId);
        const targetGroupId = target?.groupId || leadGroupId;
        const targetTeamName = target?.teamName || leadGroup?.name || 'Team';
        const justEnabled = patch.linkEnabled === true && !target?.linkEnabled;
        const notif =
          justEnabled && targetGroupId
            ? {
                id: makeId('notif'),
                scope: 'group',
                groupId: targetGroupId,
                teamName: targetTeamName,
                icon: 'event',
                title: `Meetup Event Enabled: ${patch.title || target?.title || 'Meetup'}`,
                body: `${patch.title || target?.title || 'Meetup'} on ${target?.date || ''} at ${target?.time || ''} is now live for ${targetTeamName}.`,
                time: 'Just now',
                read: false,
              }
            : null;
        return {
          ...prev,
          meetups: prev.meetups.map((m) => (m.id === meetupId ? { ...m, ...patch } : m)),
          notifications: notif ? [notif, ...(prev.notifications || [])] : prev.notifications,
        };
      },
      { immediate: true }
    );
    showToast(patch.linkEnabled === true ? 'Meetup event enabled & team notified.' : 'Meetup updated.');
  };

  const cancelMeetup = (meetupId) => {
    applyLocalChange(
      (prev) => ({
        ...prev,
        meetups: prev.meetups.filter((m) => m.id !== meetupId),
      }),
      { immediate: true }
    );
    showToast('Meetup cancelled.', 'info');
  };

  const createLeadTalk = ({ topic, preferredSpeaker, reason }) => {
    const item = {
      id: makeId('talk'),
      groupId: leadGroupId,
      teamName: leadGroup?.name || 'Team',
      requesterId: 'lead',
      requesterName: `${leadGroup?.leadName || 'Team Lead'} (Lead)`,
      topic,
      preferredSpeaker: preferredSpeaker || leadGroup?.leadName || 'Team Lead',
      reason,
      status: 'Lead approved',
      votes: [],
      proposedDate: '',
      scheduledDate: '',
      scheduledTime: '',
      leadNote: 'Approved by Team Lead for Admin scheduling.',
      adminDeclineReason: '',
      requestedAt: 'Just now',
      ratings: {},
    };
    applyLocalChange(
      (prev) => ({
        ...prev,
        talks: [item, ...prev.talks],
      }),
      {
        immediate: true,
      }
    );
    showToast('Talk sent to Admin Hub for scheduling.');
  };

  const reviewTalkRequest = (talkId, decision, _proposedDate, leadNote) => {
    applyLocalChange(
      (prev) => ({
        ...prev,
        talks: prev.talks.map((t) => {
          if (t.id !== talkId) return t;
          if (decision === 'approve') {
            return {
              ...t,
              status: 'Lead approved',
              proposedDate: '',
              scheduledDate: '',
              scheduledTime: '',
              leadNote,
            };
          }
          return { ...t, status: 'Rejected', leadNote };
        }),
      }),
      { immediate: true }
    );
    showToast(
      decision === 'approve'
        ? 'Approved and forwarded to Admin Hub for scheduling.'
        : 'Talk request rejected.',
      decision === 'approve' ? 'success' : 'info'
    );
  };

  const reviewWikiProposal = (proposalId, decision, leadNote) => {
    applyLocalChange(
      (prev) => {
        const target = prev.wikiProposals.find((p) => p.id === proposalId);
        if (!target) return prev;
        let nextWikis = prev.wikis;
        if (decision === 'approved') {
          const current = prev.wikis[target.groupId] || { revision: 'rev-0', guidelines: [] };
          const revNum = parseInt(current.revision.replace('rev-', ''), 10) || 1;
          nextWikis = {
            ...prev.wikis,
            [target.groupId]: {
              revision: `rev-${revNum + 1}`,
              updatedBy: `${leadGroup?.leadName || 'Team Lead'} (Lead)`,
              updatedAt: new Date().toISOString().slice(0, 10),
              guidelines: target.proposedGuidelines,
            },
          };
        }
        return {
          ...prev,
          wikis: nextWikis,
          wikiProposals: prev.wikiProposals.map((p) =>
            p.id === proposalId ? { ...p, status: decision, leadNote } : p
          ),
        };
      },
      { immediate: true }
    );
    showToast(
      decision === 'approved' ? 'Wiki proposal published as live revision.' : 'Wiki proposal rejected.',
      decision === 'approved' ? 'success' : 'info'
    );
  };

  // Admin Actions
  const findLeadConflict = (teamsList, { leadEmail, leadDno, leadName }, excludeTeamId = null) => {
    const cleanEmail = String(leadEmail || '').trim().toLowerCase();
    const cleanDno = String(leadDno || '').trim().toUpperCase();
    const cleanName = String(leadName || '').trim().toLowerCase();
    return teamsList.find((t) => {
      if (t.archived || t.id === excludeTeamId) return false;
      if (cleanDno && t.leadDno && t.leadDno.trim().toUpperCase() === cleanDno) return true;
      if (cleanEmail && t.leadEmail && t.leadEmail.trim().toLowerCase() === cleanEmail) return true;
      if (!cleanDno && cleanName && t.leadName && t.leadName.trim().toLowerCase() === cleanName) {
        return true;
      }
      return false;
    });
  };

  const addTeam = async ({ name, leadName, leadEmail, leadDno, temporaryPassword, description = '' }) => {
    const id = makeId('team');
    const resolvedLeadEmail = String(leadEmail || '').trim().toLowerCase() || toLeadEmail(leadName);
    const cleanLeadDno = String(leadDno || '').trim().toUpperCase();
    const tempPass = String(temporaryPassword || '');
    const cleanDescription = String(description || '').trim();

    const conflict = findLeadConflict(mergedData.teams, {
      leadEmail: resolvedLeadEmail,
      leadDno: cleanLeadDno,
      leadName,
    });
    if (conflict) {
      const msg = `${leadName} is already Team Lead for "${conflict.name}". One student/lead cannot lead 2 teams, though they can be a member in other teams.`;
      showToast(msg, 'info');
      return { ok: false, error: msg };
    }

    const teamCode = generateUniqueTeamCode(mergedData.teams);
    const themeColor = pickRandomTeamTheme(mergedData.teams);

    if (isSupabaseConfigured && supabase && authUser) {
      const { data: fnData, error: fnErr } = await supabase.functions.invoke('create-team-lead', {
        body: {
          email: resolvedLeadEmail,
          fullName: leadName.trim(),
          temporaryPassword: tempPass,
          groupId: id,
          groupName: name.trim(),
          groupDescription: cleanDescription,
        },
      });

      if (fnErr || fnData?.error) {
        let msg = fnData?.error || fnErr?.message || 'Failed to invoke create-team-lead function.';
        if (fnErr?.context) {
          try {
            const errJson = await fnErr.context.json();
            if (errJson?.error) msg = errJson.error;
            else if (errJson?.message) msg = errJson.message;
          } catch {
            // ignore non-JSON body
          }
        }
        showToast(msg, 'info');
        return { ok: false, error: msg };
      }

      await hydrateRelationalData();

      const item = {
        id,
        teamCode,
        themeColor,
        name: name.trim(),
        leadUserId: fnData.leadUserId,
        leadId: fnData.leadUserId,
        leadDno: cleanLeadDno,
        leadName: leadName.trim(),
        leadEmail: resolvedLeadEmail,
        description: description.trim(),
        icon: 'groups',
        progress: 0,
        archived: false,
      };
      await applyLocalChange(
        (prev) => ({ ...prev, teams: [item, ...prev.teams.filter((t) => t.id !== id)] }),
        { immediate: true }
      );
      showToast(`Team "${name}" (${teamCode}) created.`);
      return { ok: true, groupId: id, teamCode, themeColor };
    }

    const item = {
      id,
      teamCode,
      themeColor,
      name: name.trim(),
      leadId: makeId('lead'),
      leadDno: cleanLeadDno,
      leadName: leadName.trim(),
      leadEmail: resolvedLeadEmail,
      temporaryPassword: tempPass || 'lead123',
      description: cleanDescription,
      icon: 'groups',
      progress: 0,
      archived: false,
    };
    const res = await applyLocalChange(
      (prev) => ({ ...prev, teams: [item, ...prev.teams] }),
      { immediate: true }
    );
    if (!res.ok) {
      showToast(`Team saved locally only — database error: ${res.error}`, 'info');
      return { ok: false, error: res.error };
    }
    showToast(`Team "${name}" (${teamCode}) created & synced.`);
    return { ok: true, groupId: id, teamCode, themeColor };
  };

  const updateTeam = async (teamId, patch) => {
    const existing = mergedData.teams.find((t) => t.id === teamId);
    const nextLeadName = (patch.leadName ?? existing?.leadName ?? '').trim();
    const nextLeadDno = String(patch.leadDno ?? existing?.leadDno ?? '').trim().toUpperCase();
    const nextLeadEmail =
      String(patch.leadEmail || '').trim().toLowerCase() ||
      (patch.leadName ? toLeadEmail(nextLeadName) : existing?.leadEmail || toLeadEmail(nextLeadName));
    const nextName = (patch.name ?? existing?.name ?? '').trim();
    const nextDesc = (patch.description ?? existing?.description ?? '').trim();

    const conflict = findLeadConflict(
      mergedData.teams,
      { leadEmail: nextLeadEmail, leadDno: nextLeadDno, leadName: nextLeadName },
      teamId
    );
    if (conflict) {
      const msg = `${nextLeadName} is already leading "${conflict.name}". One student/lead cannot lead 2 teams.`;
      showToast(msg, 'info');
      return { ok: false, error: msg };
    }

    if (isSupabaseConfigured && supabase && authUser) {
      const leadChanged =
        Boolean(patch.temporaryPassword) ||
        (patch.leadName && patch.leadName.trim() !== existing?.leadName) ||
        (patch.leadEmail && nextLeadEmail !== existing?.leadEmail);

      if (leadChanged && nextLeadEmail) {
        const { data: fnData, error: fnErr } = await supabase.functions.invoke('create-team-lead', {
          body: {
            email: nextLeadEmail,
            fullName: nextLeadName,
            temporaryPassword: patch.temporaryPassword || '',
            groupId: teamId,
            groupName: nextName,
            groupDescription: nextDesc,
          },
        });
        if (fnErr || fnData?.error) {
          let msg = fnData?.error || fnErr?.message || 'Failed to update Team Lead assignment.';
          if (fnErr?.context) {
            try {
              const errJson = await fnErr.context.json();
              if (errJson?.error) msg = errJson.error;
              else if (errJson?.message) msg = errJson.message;
            } catch {
              // ignore non-JSON body
            }
          }
          showToast(msg, 'info');
          return { ok: false, error: msg };
        }
      } else {
        const { error: grpErr } = await supabase
          .from('groups')
          .update({ group_name: nextName, group_description: nextDesc })
          .eq('group_id', teamId);
        if (grpErr) {
          showToast(`Database error: ${grpErr.message}`, 'info');
          return { ok: false, error: grpErr.message };
        }
      }
      await hydrateRelationalData();
    }

    const res = await applyLocalChange(
      (prev) => ({
        ...prev,
        teams: prev.teams.map((t) => {
          if (t.id !== teamId) return t;
          return {
            ...t,
            ...patch,
            teamCode: t.teamCode || generateUniqueTeamCode(prev.teams),
            themeColor: t.themeColor || pickRandomTeamTheme(prev.teams),
            leadDno: nextLeadDno,
            leadEmail: nextLeadEmail,
            temporaryPassword: patch.temporaryPassword
              ? patch.temporaryPassword
              : t.temporaryPassword,
          };
        }),
      }),
      { immediate: true }
    );
    if (!res.ok) {
      showToast(`Updated locally only — database error: ${res.error}`, 'info');
      return { ok: false, error: res.error };
    }
    showToast('Team details updated & synced.');
    return { ok: true };
  };

  const deleteTeam = async (teamId) => {
    if (isSupabaseConfigured && supabase && authUser) {
      const { error } = await supabase
        .from('groups')
        .delete()
        .eq('group_id', teamId);
      if (error) {
        showToast(`Could not delete team: ${error.message}`, 'info');
        return;
      }
      await hydrateRelationalData();
    }
    await applyLocalChange(
      (prev) => {
        const deletedTaskIds = new Set(
          (prev.tasks || []).filter((t) => t.groupId === teamId).map((t) => t.id)
        );
        const nextWikis = { ...(prev.wikis || {}) };
        delete nextWikis[teamId];

        return {
          ...prev,
          teams: (prev.teams || []).filter((t) => t.id !== teamId),
          students: (prev.students || []).map((s) => ({
            ...s,
            groupIds: (s.groupIds || []).filter((gid) => gid !== teamId),
          })),
          skills: (prev.skills || []).filter((sk) => sk.groupId !== teamId),
          tasks: (prev.tasks || []).filter((t) => t.groupId !== teamId),
          submissions: (prev.submissions || []).filter(
            (sub) => sub.groupId !== teamId && !deletedTaskIds.has(sub.taskId)
          ),
          builds: (prev.builds || []).filter((b) => b.groupId !== teamId),
          jobs: (prev.jobs || []).filter((j) => j.groupId !== teamId),
          meetups: (prev.meetups || []).filter((m) => m.groupId !== teamId),
          talks: (prev.talks || []).filter((tk) => tk.groupId !== teamId),
          wikiProposals: (prev.wikiProposals || []).filter((wp) => wp.groupId !== teamId),
          wikis: nextWikis,
          wikiArticles: (prev.wikiArticles || []).map((a) =>
            a.originGroupId === teamId ? { ...a, originGroupId: null } : a
          ),
          notifications: (prev.notifications || []).filter((n) => n.groupId !== teamId),
        };
      },
      { immediate: true }
    );
    if (activeGroupId === teamId) setActiveGroupId(null);
    if (leadGroupId === teamId) setLeadGroupId(null);
    showToast('Team and all related team data deleted (Wiki preserved).', 'info');
  };

  const approveMembership = async (groupId, userId) => {
    if (!isSupabaseConfigured || !supabase) return;
    const { error } = await supabase
      .from('group_members')
      .update({ status: 'active' })
      .eq('group_id', groupId)
      .eq('user_id', userId);
    if (error) {
      showToast(`Approval failed: ${error.message}`, 'info');
      return;
    }
    await hydrateRelationalData();
    await applyLocalChange(
      (prev) => ({
        ...prev,
        students: prev.students.map((s) =>
          s.id === userId && !s.groupIds.includes(groupId)
            ? { ...s, groupIds: [...s.groupIds, groupId] }
            : s
        ),
      }),
      { immediate: true }
    );
    showToast('Student membership approved.');
  };

  const rejectMembership = async (groupId, userId) => {
    if (!isSupabaseConfigured || !supabase) return;
    const { error } = await supabase
      .from('group_members')
      .update({ status: 'rejected' })
      .eq('group_id', groupId)
      .eq('user_id', userId);
    if (error) {
      showToast(`Rejection failed: ${error.message}`, 'info');
      return;
    }
    await hydrateRelationalData();
    await applyLocalChange(
      (prev) => ({
        ...prev,
        students: prev.students.map((s) =>
          s.id === userId
            ? { ...s, groupIds: s.groupIds.filter((id) => id !== groupId) }
            : s
        ),
      }),
      { immediate: true }
    );
    showToast('Membership request rejected.', 'info');
  };

  const addStudentToTeam = async (teamId, { dno, name, email, password }) => {
    const cleanDno = String(dno || '').trim().toUpperCase();
    const cleanEmail =
      String(email || '').trim().toLowerCase() ||
      (cleanDno ? `${cleanDno.toLowerCase().replace(/[^a-z0-9]+/g, '')}@g2r2.edu` : '');

    if (isSupabaseConfigured && supabase && authUser) {
      const { data: targetProf } = await supabase
        .from('profiles')
        .select('*')
        .ilike('email', cleanEmail)
        .maybeSingle();

      if (targetProf) {
        const { error: memErr } = await supabase.from('group_members').upsert(
          {
            group_id: teamId,
            user_id: targetProf.user_id,
            membership_role: 'member',
            status: 'active',
          },
          { onConflict: 'group_id,user_id' }
        );

        if (memErr) {
          showToast(`Could not add student to team: ${memErr.message}`, 'info');
          return;
        }

        await hydrateRelationalData();
        showToast(`Added ${targetProf.full_name || cleanDno} to team roster & synced.`);
        return;
      }
    }

    const dupDnoConflict = cleanDno
      ? latestDataRef.current.students.find(
          (s) =>
            String(s.dno || '').trim().toUpperCase() === cleanDno &&
            s.email?.trim().toLowerCase() !== cleanEmail
        )
      : null;
    if (dupDnoConflict && email) {
      showToast(
        `D.No "${cleanDno}" already belongs to ${dupDnoConflict.name}. Each student must have a unique D.No.`,
        'info'
      );
      return;
    }

    const res = await applyLocalChange(
      (prev) => {
        const existing = prev.students.find(
          (s) =>
            (cleanDno && String(s.dno || '').trim().toUpperCase() === cleanDno) ||
            (cleanEmail && s.email?.trim().toLowerCase() === cleanEmail)
        );
        if (existing) {
          return {
            ...prev,
            students: prev.students.map((s) =>
              s.id === existing.id
                ? {
                    ...s,
                    dno: cleanDno || s.dno,
                    groupIds: s.groupIds.includes(teamId)
                      ? s.groupIds
                      : [...s.groupIds, teamId],
                    password: password?.trim() ? password.trim() : s.password,
                  }
                : s
            ),
          };
        }
        const newStu = {
          id: makeId('stu'),
          dno: cleanDno || `DNO-${Date.now().toString().slice(-4)}`,
          name: name.trim(),
          initials: getInitials(name),
          email: cleanEmail,
          password: password?.trim() || 'student123',
          college: 'Cohort 2026',
          groupIds: [teamId],
          lastActiveDaysAgo: 0,
        };
        return { ...prev, students: [newStu, ...prev.students] };
      },
      { immediate: true }
    );
    if (!res.ok) {
      showToast(`Added locally only — database error: ${res.error}`, 'info');
      return;
    }
    showToast(`Added ${name} to team roster & synced.`);
  };

  const transferStudent = async (studentId, fromTeamId, toTeamId) => {
    if (isSupabaseConfigured && supabase && authUser) {
      await supabase
        .from('group_members')
        .delete()
        .eq('group_id', fromTeamId)
        .eq('user_id', studentId);

      const { error } = await supabase.from('group_members').upsert(
        {
          group_id: toTeamId,
          user_id: studentId,
          membership_role: 'member',
          status: 'active',
        },
        { onConflict: 'group_id,user_id' }
      );
      if (error) {
        showToast(`Transfer failed: ${error.message}`, 'info');
        return;
      }
      await hydrateRelationalData();
    }

    applyLocalChange(
      (prev) => ({
        ...prev,
        students: prev.students.map((s) => {
          if (s.id !== studentId) return s;
          const filtered = s.groupIds.filter((id) => id !== fromTeamId);
          return {
            ...s,
            groupIds: filtered.includes(toTeamId) ? filtered : [...filtered, toTeamId],
          };
        }),
      }),
      { immediate: true }
    );
    showToast('Student transferred to destination team.');
  };

  const removeStudentFromTeam = async (studentId, teamId) => {
    if (isSupabaseConfigured && supabase && authUser) {
      const { error } = await supabase
        .from('group_members')
        .delete()
        .eq('group_id', teamId)
        .eq('user_id', studentId);
      if (error) {
        showToast(`Removal failed: ${error.message}`, 'info');
        return;
      }
      await hydrateRelationalData();
    }

    applyLocalChange(
      (prev) => ({
        ...prev,
        students: prev.students.map((s) =>
          s.id === studentId
            ? { ...s, groupIds: s.groupIds.filter((id) => id !== teamId) }
            : s
        ),
      }),
      { immediate: true }
    );
    showToast('Student removed from team.', 'info');
  };

  const acceptTalkUp = (talkId, scheduleInput = {}) => {
    const todayIso = getLocalTodayIso();
    const currentTarget = latestDataRef.current.talks.find((t) => t.id === talkId);
    const chosenDate = scheduleInput?.date || currentTarget?.scheduledDate || '';
    if (!chosenDate || chosenDate < todayIso) {
      showToast('Past dates cannot be scheduled. Choose today or a future date.', 'error');
      return false;
    }
    applyLocalChange(
      (prev) => {
        const target = prev.talks.find((t) => t.id === talkId);
        const schedDate = scheduleInput?.date || target?.scheduledDate || todayIso;
        const schedTime = scheduleInput?.time || target?.scheduledTime || '06:00 PM';
        const schedLink =
          scheduleInput?.meetingLink ||
          target?.meetingLink ||
          'https://meet.google.com/g2r2-talkup-live';
        const notif = target
          ? {
              id: makeId('notif'),
              scope: 'group',
              groupId: target.groupId,
              teamName: target.teamName || 'Team',
              icon: 'campaign',
              title: `TalkUp Scheduled: ${target.topic}`,
              body: `Scheduled on ${schedDate} at ${schedTime} for ${target.teamName || 'your team'}.`,
              time: 'Just now',
              read: false,
            }
          : null;
        return {
          ...prev,
          talks: prev.talks.map((t) =>
            t.id === talkId
              ? {
                  ...t,
                  status: 'Scheduled',
                  scheduledDate: schedDate,
                  scheduledTime: schedTime,
                  meetingLink: schedLink,
                }
              : t
          ),
          notifications: notif ? [notif, ...(prev.notifications || [])] : prev.notifications,
        };
      },
      { immediate: true }
    );
    showToast('TalkUp scheduled and team notified.');
    return true;
  };

  const declineTalkUp = (talkId, reason) => {
    applyLocalChange(
      (prev) => ({
        ...prev,
        talks: prev.talks.map((t) =>
          t.id === talkId
            ? { ...t, status: 'Rejected', adminDeclineReason: reason }
            : t
        ),
      }),
      { immediate: true }
    );
    showToast('TalkUp declined.', 'info');
  };

  const completeTalkUp = (talkId) => {
    applyLocalChange(
      (prev) => ({
        ...prev,
        talks: prev.talks.map((t) =>
          t.id === talkId ? { ...t, status: 'Completed' } : t
        ),
      }),
      { immediate: true }
    );
    showToast('TalkUp marked as completed.');
  };

  const clearAllData = async () => {
    const fresh = buildDefaultState();
    await applyLocalChange(fresh, { immediate: true });
    if (isSupabaseConfigured && supabase) {
      await supabase
        .from('app_state')
        .upsert(
          {
            id: LEGACY_APP_STATE_ID,
            data: fresh,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        );
    }
    setCurrentStudentId(null);
    setActiveGroupId(null);
    setLeadGroupId(null);
    showToast('All workspace data cleared.', 'info');
  };

  // User Management (Excel Bulk Import + Unique D.No Students)
  const importStudentsFromExcel = async (rows = []) => {
    let addedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;

    const res = await applyLocalChange(
      (prev) => {
        const byDno = new Map();
        (prev.students || []).forEach((s) => {
          const key = String(s.dno || '').trim().toUpperCase();
          if (key) byDno.set(key, s);
        });

        const nextStudents = [...(prev.students || [])];
        const seenInBatch = new Set();

        rows.forEach((raw) => {
          const dno = String(raw.dno || '').trim().toUpperCase();
          const name = String(raw.name || '').trim();
          const password = String(raw.password || '').trim();
          if (!dno || !name || !password || seenInBatch.has(dno)) {
            skippedCount += 1;
            return;
          }
          seenInBatch.add(dno);

          const derivedEmail =
            String(raw.email || '').trim().toLowerCase() ||
            `${dno.toLowerCase().replace(/[^a-z0-9]+/g, '')}@g2r2.edu`;

          const existing = byDno.get(dno);
          if (existing) {
            const idx = nextStudents.findIndex((s) => s.id === existing.id);
            if (idx !== -1) {
              nextStudents[idx] = {
                ...nextStudents[idx],
                dno,
                name,
                initials: getInitials(name),
                password,
                email: nextStudents[idx].email || derivedEmail,
              };
              updatedCount += 1;
            }
          } else {
            const created = {
              id: makeId('stu'),
              dno,
              name,
              initials: getInitials(name),
              email: derivedEmail,
              password,
              college: 'Cohort 2026',
              groupIds: [],
              lastActiveDaysAgo: 0,
            };
            nextStudents.unshift(created);
            byDno.set(dno, created);
            addedCount += 1;
          }
        });

        return { ...prev, students: nextStudents };
      },
      { immediate: true }
    );

    if (!res.ok) {
      showToast(`Excel import saved locally only: ${res.error}`, 'info');
      return { ok: false, error: res.error };
    }

    showToast(
      `Imported ${addedCount} new, updated ${updatedCount}${
        skippedCount ? `, skipped ${skippedCount}` : ''
      }.`
    );
    return { ok: true, addedCount, updatedCount, skippedCount };
  };

  const addOrUpdateStudentUser = async ({ id = null, dno, name, email, password, groupIds = [] }) => {
    const cleanDno = String(dno || '').trim().toUpperCase();
    const cleanName = String(name || '').trim();
    const cleanPass = String(password || '').trim();
    if (!cleanDno || !cleanName || (!id && !cleanPass)) {
      return { ok: false, error: 'D.No, Name, and Password are required.' };
    }

    const duplicateDno = latestDataRef.current.students.find(
      (s) => s.id !== id && String(s.dno || '').trim().toUpperCase() === cleanDno
    );
    if (duplicateDno) {
      return {
        ok: false,
        error: `D.No "${cleanDno}" is already assigned to ${duplicateDno.name}. Each student must have a unique D.No.`,
      };
    }

    const cleanEmail =
      String(email || '').trim().toLowerCase() ||
      `${cleanDno.toLowerCase().replace(/[^a-z0-9]+/g, '')}@g2r2.edu`;

    const res = await applyLocalChange(
      (prev) => {
        if (id) {
          return {
            ...prev,
            students: prev.students.map((s) =>
              s.id === id
                ? {
                    ...s,
                    dno: cleanDno,
                    name: cleanName,
                    initials: getInitials(cleanName),
                    email: cleanEmail,
                    password: cleanPass || s.password,
                    groupIds: Array.isArray(groupIds) ? groupIds : s.groupIds,
                  }
                : s
            ),
          };
        }
        const created = {
          id: makeId('stu'),
          dno: cleanDno,
          name: cleanName,
          initials: getInitials(cleanName),
          email: cleanEmail,
          password: cleanPass,
          college: 'Cohort 2026',
          groupIds: Array.isArray(groupIds) ? groupIds : [],
          lastActiveDaysAgo: 0,
        };
        return { ...prev, students: [created, ...prev.students] };
      },
      { immediate: true }
    );

    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    showToast(id ? `Updated ${cleanName} (${cleanDno}).` : `Added ${cleanName} (${cleanDno}).`);
    return { ok: true };
  };

  const deleteStudentUser = async (studentId) => {
    await applyLocalChange(
      (prev) => ({
        ...prev,
        students: prev.students.filter((s) => s.id !== studentId),
      }),
      { immediate: true }
    );
    showToast('Student removed from directory.', 'info');
  };

  // Admin Profile & Password Update
  const updateAdminProfile = async ({ name, username, email, currentPassword, newPassword }) => {
    const cleanName = String(name || '').trim();
    const currentCfg = latestDataRef.current.adminConfig || buildDefaultAdminConfig();
    const cleanUsername = String(username || currentCfg.username || 'admin').trim().toLowerCase();
    const cleanEmail = String(email || currentCfg.email || 'admin@g2r2.edu').trim().toLowerCase();
    if (!cleanName || !cleanUsername) {
      return { ok: false, error: 'Name and Username are required.' };
    }

    if (newPassword) {
      if (newPassword.length < 6) {
        return { ok: false, error: 'New password must be at least 6 characters.' };
      }
      if (!authUser && currentPassword !== currentCfg.password) {
        return { ok: false, error: 'Current password is incorrect.' };
      }
      if (isSupabaseConfigured && supabase && authUser) {
        const { error: authErr } = await supabase.auth.updateUser({ password: newPassword });
        if (authErr) {
          return { ok: false, error: authErr.message };
        }
      }
    }

    if (isSupabaseConfigured && supabase && authUser) {
      await supabase
        .from('profiles')
        .update({ full_name: cleanName })
        .eq('user_id', authUser.id);
    }

    const nextCfg = {
      ...currentCfg,
      name: cleanName,
      username: cleanUsername,
      email: cleanEmail,
      password: newPassword ? newPassword : currentCfg.password,
    };

    const res = await applyLocalChange(
      (prev) => ({
        ...prev,
        adminConfig: nextCfg,
      }),
      { immediate: true }
    );

    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    showToast(newPassword ? 'Admin profile and password updated.' : 'Admin profile updated.');
    return { ok: true };
  };

  // Global Shared Wiki Actions
  const postGlobalWiki = ({ title, category, content, attachment, actor }) => {
    const today = new Date().toISOString().slice(0, 10);
    const post = {
      id: makeId('wpst'),
      title,
      category: category || 'General',
      content,
      attachment: attachment || null,
      authorId: actor?.id || 'user',
      authorName: actor?.name || 'Member',
      authorEmail: actor?.email || '',
      authorRole: actor?.role || 'Member',
      createdAt: today,
      updatedAt: today,
      lastEditedBy: null,
    };
    const notif = {
      id: makeId('notif'),
      scope: 'global',
      groupId: null,
      icon: 'menu_book',
      title: 'New Wiki Posted',
      body: `${post.authorName} posted "${post.title}" to the Global Wiki.`,
      time: 'Just now',
      read: false,
    };
    applyLocalChange(
      (prev) => ({
        ...prev,
        wikiPosts: [post, ...(prev.wikiPosts || [])],
        notifications: [notif, ...(prev.notifications || [])],
      }),
      { immediate: true }
    );
    showToast('Wiki posted to global knowledge base.');
  };

  const requestWikiEdit = ({ wikiId, proposedTitle, proposedContent, reason, actor }) => {
    const target = (latestDataRef.current.wikiPosts || []).find((p) => p.id === wikiId);
    if (!target) return;

    const req = {
      id: makeId('wreq'),
      wikiId,
      authorId: target.authorId,
      authorName: target.authorName,
      requesterId: actor?.id || 'user',
      requesterName: actor?.name || 'Member',
      requesterEmail: actor?.email || '',
      requesterRole: actor?.role || 'Member',
      proposedTitle,
      proposedContent,
      reason: reason || '',
      status: 'pending',
      createdAt: new Date().toISOString().slice(0, 10),
    };
    const notif = {
      id: makeId('notif'),
      scope: 'user',
      groupId: null,
      recipientId: target.authorId,
      recipientName: target.authorName,
      icon: 'edit_notifications',
      title: 'Wiki Edit Requested',
      body: `${req.requesterName} requested an edit to "${target.title}" (sent to ${target.authorName}).`,
      time: 'Just now',
      read: false,
    };
    applyLocalChange(
      (prev) => ({
        ...prev,
        wikiEditRequests: [req, ...(prev.wikiEditRequests || [])],
        notifications: [notif, ...(prev.notifications || [])],
      }),
      { immediate: true }
    );
    showToast(`Edit request sent to ${target.authorName}.`);
  };

  const reviewGlobalWikiEditRequest = (requestId, decision, actor) => {
    const req = (latestDataRef.current.wikiEditRequests || []).find((r) => r.id === requestId);
    if (!req) return;
    const today = new Date().toISOString().slice(0, 10);
    const reviewerName = actor?.name || req.authorName || 'Author';

    const notif = {
      id: makeId('notif'),
      scope: 'global',
      groupId: null,
      icon: decision === 'accepted' ? 'check_circle' : 'cancel',
      title: decision === 'accepted' ? 'Wiki Correction Accepted' : 'Wiki Edit Declined',
      body:
        decision === 'accepted'
          ? `${reviewerName} accepted ${req.requesterName}'s edit for "${req.proposedTitle}".`
          : `${reviewerName} declined ${req.requesterName}'s edit request for "${req.proposedTitle}".`,
      time: 'Just now',
      read: false,
    };

    applyLocalChange(
      (prev) => ({
        ...prev,
        wikiPosts:
          decision === 'accepted'
            ? (prev.wikiPosts || []).map((p) =>
                p.id === req.wikiId
                  ? {
                      ...p,
                      title: req.proposedTitle,
                      content: req.proposedContent,
                      updatedAt: today,
                      lastEditedBy: req.requesterName,
                    }
                  : p
              )
            : prev.wikiPosts,
        wikiEditRequests: (prev.wikiEditRequests || []).map((r) =>
          r.id === requestId ? { ...r, status: decision } : r
        ),
        notifications: [notif, ...(prev.notifications || [])],
      }),
      { immediate: true }
    );

    showToast(
      decision === 'accepted'
        ? 'Correction accepted, wiki updated, and notifications sent.'
        : 'Edit request declined and requester notified.',
      decision === 'accepted' ? 'success' : 'info'
    );
  };

  // ============================================================================
  // Knowledge Garden Wiki Routing, Supabase + AppState Actions
  // ============================================================================
  const refreshSupabaseWiki = useCallback(async () => {
    if (!authUser) {
      setSupabaseWikiReady(false);
      setSupabaseWikiData(null);
      return false;
    }
    setWikiLoading(true);
    try {
      const available = await isSupabaseWikiAvailable();
      setSupabaseWikiReady(available);
      if (available) {
        const fetched = await fetchAllSupabaseWiki();
        setSupabaseWikiData(fetched);
      } else {
        setSupabaseWikiData(null);
      }
      return available;
    } catch {
      setSupabaseWikiReady(false);
      return false;
    } finally {
      setWikiLoading(false);
    }
  }, [authUser]);

  useEffect(() => {
    refreshSupabaseWiki();
  }, [refreshSupabaseWiki]);

  const navigateWiki = useCallback(
    (nextPath = '/wiki') => {
      const cleanPath = String(nextPath || '/wiki').startsWith('/wiki') ? nextPath : '/wiki';
      setWikiRoute(cleanPath);
      if (typeof window !== 'undefined' && window.location.pathname !== cleanPath) {
        window.history.pushState({}, '', cleanPath);
      }
      if (authRole === 'student') setStudentPage('wiki');
      else if (authRole === 'lead') setLeadPage('wiki');
      else if (authRole === 'admin') setAdminPage('wiki');
    },
    [authRole]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onPopState = () => {
      const path = window.location.pathname || '/';
      if (path.startsWith('/wiki')) {
        setWikiRoute(path);
        if (authRole === 'student') setStudentPage('wiki');
        else if (authRole === 'lead') setLeadPage('wiki');
        else if (authRole === 'admin') setAdminPage('wiki');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [authRole]);

  const createWikiArticle = async ({
    title,
    slug,
    summary,
    category,
    tags,
    emoji,
    originGroupId,
    content,
    files = [],
    actor,
  }) => {
    const cleanSlug = slugify(slug || title) || `article-${Date.now()}`;
    const ownerId = actor?.id || authUser?.id || 'user';
    const ownerName = actor?.name || 'Member';
    const ownerRole = actor?.role || 'student';

    if (supabaseWikiReady && authUser) {
      try {
        const { data: artRow, error: artErr } = await supabase
          .from('wiki_articles')
          .insert({
            slug: cleanSlug,
            title,
            summary,
            category: category || 'General',
            tags: tags || [],
            emoji: emoji || '📝',
            content,
            version: 1,
            origin_group_id: originGroupId || null,
            owner_id: authUser.id,
            owner_name: ownerName,
            owner_role: ownerRole.toLowerCase(),
            contributors: [],
            archived: false,
          })
          .select()
          .single();
        if (artErr) throw artErr;

        const { error: verErr } = await supabase.from('wiki_versions').insert({
          article_id: artRow.id,
          version: 1,
          title,
          summary,
          content,
          editor_id: authUser.id,
          editor_name: ownerName,
          note: 'Initial article published',
        });
        if (verErr) throw verErr;

        if (files && files.length > 0) {
          await uploadFilesToSupabaseWiki(artRow.id, files, authUser.id);
        }

        await refreshSupabaseWiki();
        showToast('Article published to Knowledge Garden!');
        return { ok: true, slug: artRow.slug };
      } catch (err) {
        return { ok: false, error: friendlyWikiError(err) };
      }
    }

    const dup = (latestDataRef.current.wikiArticles || []).some(
      (a) => a.slug === cleanSlug
    );
    if (dup) {
      return { ok: false, error: 'That article URL slug is already taken.' };
    }

    const now = new Date().toISOString();
    const articleId = makeId('wikiArt');
    const attachmentRecords = [];
    for (const file of files || []) {
      const rec = await fileToAttachmentRecord(articleId, file, ownerId);
      attachmentRecords.push(rec);
    }

    const article = {
      id: articleId,
      slug: cleanSlug,
      title,
      summary,
      category: category || 'General',
      tags: tags || [],
      emoji: emoji || '📝',
      content,
      version: 1,
      originGroupId: originGroupId || null,
      ownerId,
      ownerName,
      ownerRole,
      contributors: [],
      archived: false,
      createdAt: now,
      updatedAt: now,
    };
    const versionRow = {
      id: makeId('wikiVer'),
      articleId,
      version: 1,
      title,
      summary,
      content,
      editorId: ownerId,
      editorName: ownerName,
      note: 'Initial article published',
      createdAt: now,
    };
    const notif = {
      id: makeId('notif'),
      scope: 'global',
      groupId: null,
      icon: 'menu_book',
      title: 'New Wiki Article',
      body: `${ownerName} published "${title}" in the Wiki.`,
      time: 'Just now',
      read: false,
    };

    const res = await applyLocalChange(
      (prev) => ({
        ...prev,
        wikiArticles: [article, ...(prev.wikiArticles || [])],
        wikiVersions: [versionRow, ...(prev.wikiVersions || [])],
        wikiAttachments: [...attachmentRecords, ...(prev.wikiAttachments || [])],
        notifications: [notif, ...(prev.notifications || [])],
      }),
      { immediate: true }
    );
    if (!res.ok) return { ok: false, error: res.error };
    showToast('Article published to Knowledge Garden!');
    return { ok: true, slug: cleanSlug };
  };

  const directEditWikiArticle = async ({ articleId, title, summary, content, note, actor }) => {
    const editorId = actor?.id || authUser?.id || 'user';
    const editorName = actor?.name || 'Member';

    if (supabaseWikiReady && authUser) {
      try {
        const current = (supabaseWikiData?.articles || []).find((a) => a.id === articleId);
        if (!current) return { ok: false, error: 'Article not found.' };
        if (current.ownerId !== authUser.id) {
          return { ok: false, error: 'Only the article owner can edit directly. Please send an edit request.' };
        }
        const nextVer = (current.version || 1) + 1;
        const { error: upErr } = await supabase
          .from('wiki_articles')
          .update({
            title,
            summary,
            content,
            version: nextVer,
            updated_at: new Date().toISOString(),
          })
          .eq('id', articleId);
        if (upErr) throw upErr;

        const { error: verErr } = await supabase.from('wiki_versions').insert({
          article_id: articleId,
          version: nextVer,
          title,
          summary,
          content,
          editor_id: authUser.id,
          editor_name: editorName,
          note: note || 'Direct edit',
        });
        if (verErr) throw verErr;

        await refreshSupabaseWiki();
        showToast(`Saved version ${nextVer}.`);
        return { ok: true, version: nextVer };
      } catch (err) {
        return { ok: false, error: friendlyWikiError(err) };
      }
    }

    const current = (latestDataRef.current.wikiArticles || []).find((a) => a.id === articleId);
    if (!current) return { ok: false, error: 'Article not found.' };
    if (current.ownerId !== editorId) {
      return { ok: false, error: 'Only the article owner can edit directly. Please send an edit request.' };
    }

    const nextVer = (current.version || 1) + 1;
    const now = new Date().toISOString();
    const versionRow = {
      id: makeId('wikiVer'),
      articleId,
      version: nextVer,
      title,
      summary,
      content,
      editorId,
      editorName,
      note: note || 'Direct edit',
      createdAt: now,
    };

    const notif = {
      id: makeId('notif'),
      scope: 'global',
      groupId: null,
      icon: 'edit',
      title: 'Wiki Article Edited',
      body: `${editorName} updated "${title}" (v${nextVer}).`,
      time: 'Just now',
      read: false,
    };

    await applyLocalChange(
      (prev) => ({
        ...prev,
        wikiArticles: (prev.wikiArticles || []).map((a) =>
          a.id === articleId
            ? { ...a, title, summary, content, version: nextVer, updatedAt: now }
            : a
        ),
        wikiVersions: [versionRow, ...(prev.wikiVersions || [])],
        notifications: [notif, ...(prev.notifications || [])],
      }),
      { immediate: true }
    );
    showToast(`Saved version ${nextVer}.`);
    return { ok: true, version: nextVer };
  };

  const toggleArchiveWikiArticle = async (articleId, archived, actor) => {
    const isAdmin = actor?.role?.toLowerCase() === 'admin';
    if (supabaseWikiReady && authUser) {
      try {
        const current = (supabaseWikiData?.articles || []).find((a) => a.id === articleId);
        if (!current || (!isAdmin && current.ownerId !== authUser.id)) {
          showToast('Only the owner or an Admin can archive this article.', 'info');
          return;
        }
        const { error } = await supabase
          .from('wiki_articles')
          .update({ archived, updated_at: new Date().toISOString() })
          .eq('id', articleId);
        if (error) throw error;
        await refreshSupabaseWiki();
        showToast(archived ? 'Article archived.' : 'Article restored.');
        return;
      } catch (err) {
        showToast(friendlyWikiError(err), 'info');
        return;
      }
    }

    const current = (latestDataRef.current.wikiArticles || []).find((a) => a.id === articleId);
    if (!current || (!isAdmin && current.ownerId !== actor?.id)) {
      showToast('Only the owner or an Admin can archive this article.', 'info');
      return;
    }

    await applyLocalChange(
      (prev) => ({
        ...prev,
        wikiArticles: (prev.wikiArticles || []).map((a) =>
          a.id === articleId ? { ...a, archived, updatedAt: new Date().toISOString() } : a
        ),
      }),
      { immediate: true }
    );
    showToast(archived ? 'Article archived.' : 'Article restored.');
  };

  const suggestWikiEdit = async ({
    articleId,
    baseVersion,
    proposedTitle,
    proposedContent,
    note,
    actor,
  }) => {
    const requesterId = actor?.id || authUser?.id || 'user';
    const requesterName = actor?.name || 'Member';
    const requesterRole = actor?.role || 'student';

    if (supabaseWikiReady && authUser) {
      try {
        const art = (supabaseWikiData?.articles || []).find((a) => a.id === articleId);
        const { error } = await supabase.from('wiki_edit_requests').insert({
          article_id: articleId,
          base_version: baseVersion,
          proposed_title: proposedTitle,
          proposed_content: proposedContent,
          note,
          requester_id: authUser.id,
          requester_name: requesterName,
          requester_role: requesterRole.toLowerCase(),
          status: 'pending',
        });
        if (error) throw error;
        if (art?.ownerId) {
          const notif = {
            id: makeId('notif'),
            scope: 'user',
            groupId: null,
            recipientId: art.ownerId,
            recipientName: art.ownerName,
            icon: 'edit_notifications',
            title: 'Wiki Suggestion Waiting',
            body: `${requesterName} suggested an edit to "${art.title}".`,
            time: 'Just now',
            read: false,
          };
          await applyLocalChange(
            (prev) => ({
              ...prev,
              notifications: [notif, ...(prev.notifications || [])],
            }),
            { immediate: true }
          );
        }
        await refreshSupabaseWiki();
        showToast(`Sent to ${art?.ownerName || 'owner'}. You'll see the answer in My suggestions.`);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: friendlyWikiError(err) };
      }
    }

    const target = (latestDataRef.current.wikiArticles || []).find((a) => a.id === articleId);
    if (!target || target.archived) {
      return { ok: false, error: 'Article is unavailable for suggestions.' };
    }
    const existingPending = (latestDataRef.current.wikiEditRequests || []).find(
      (r) =>
        r.articleId === articleId &&
        r.requesterId === requesterId &&
        r.status === 'pending'
    );
    if (existingPending) {
      return {
        ok: false,
        error:
          'You already have a pending suggestion on this article. Withdraw it first if you want to submit a new one.',
      };
    }

    const req = {
      id: makeId('wreq'),
      articleId,
      baseVersion,
      proposedTitle,
      proposedContent,
      note,
      requesterId,
      requesterName,
      requesterRole,
      status: 'pending',
      reviewerComment: '',
      createdAt: new Date().toISOString(),
      reviewedAt: null,
    };
    const notif = {
      id: makeId('notif'),
      scope: 'user',
      groupId: null,
      recipientId: target.ownerId,
      recipientName: target.ownerName,
      icon: 'edit_notifications',
      title: 'Wiki Suggestion Waiting',
      body: `${requesterName} suggested an edit to "${target.title}".`,
      time: 'Just now',
      read: false,
    };

    await applyLocalChange(
      (prev) => ({
        ...prev,
        wikiEditRequests: [req, ...(prev.wikiEditRequests || [])],
        notifications: [notif, ...(prev.notifications || [])],
      }),
      { immediate: true }
    );
    showToast(`Sent to ${target.ownerName}. You'll see the answer in My suggestions.`);
    return { ok: true };
  };

  const withdrawWikiEditSuggestion = async (requestId, actor) => {
    const localDocReq = (latestDataRef.current.wikiEditRequests || []).find(
      (r) => r.id === requestId && r.requestType === 'document'
    );
    if (localDocReq) {
      await applyLocalChange(
        (prev) => ({
          ...prev,
          wikiEditRequests: (prev.wikiEditRequests || []).map((r) =>
            r.id === requestId && r.requesterId === actor?.id
              ? { ...r, status: 'withdrawn', reviewedAt: new Date().toISOString() }
              : r
          ),
        }),
        { immediate: true }
      );
      showToast('Request withdrawn.', 'info');
      return;
    }

    if (supabaseWikiReady && authUser) {
      try {
        const { error } = await supabase
          .from('wiki_edit_requests')
          .update({ status: 'withdrawn', reviewed_at: new Date().toISOString() })
          .eq('id', requestId)
          .eq('requester_id', authUser.id);
        if (error) throw error;
        await refreshSupabaseWiki();
        showToast('Suggestion withdrawn.', 'info');
        return;
      } catch (err) {
        showToast(friendlyWikiError(err), 'info');
        return;
      }
    }

    await applyLocalChange(
      (prev) => ({
        ...prev,
        wikiEditRequests: (prev.wikiEditRequests || []).map((r) =>
          r.id === requestId && r.requesterId === actor?.id
            ? { ...r, status: 'withdrawn', reviewedAt: new Date().toISOString() }
            : r
        ),
      }),
      { immediate: true }
    );
    showToast('Suggestion withdrawn.', 'info');
  };

  const acceptWikiEditSuggestion = async (requestId, comment = '', actor) => {
    const isAdmin = actor?.role?.toLowerCase() === 'admin';
    const docReq = (latestDataRef.current.wikiEditRequests || []).find(
      (r) => r.id === requestId && r.requestType === 'document'
    );
    if (docReq) {
      const artList =
        supabaseWikiReady && supabaseWikiData?.articles
          ? supabaseWikiData.articles
          : latestDataRef.current.wikiArticles || [];
      const art = artList.find((a) => a.id === docReq.articleId);
      if (!art) return { ok: false, error: 'Article not found.' };
      const ownerMatch =
        art.ownerId === actor?.id || (supabaseWikiReady && authUser && art.ownerId === authUser.id);
      if (!ownerMatch) {
        const msg = 'Only the wiki creator can approve adding this document.';
        showToast(msg, 'info');
        return { ok: false, error: msg };
      }
      if (docReq.status !== 'pending') {
        return { ok: false, error: 'This request has already been reviewed.' };
      }

      const now = new Date().toISOString();
      const proposed = Array.isArray(docReq.proposedAttachments) ? docReq.proposedAttachments : [];
      if (supabaseWikiReady && authUser) {
        try {
          const filesToUpload = [];
          for (const rec of proposed) {
            if (!rec.dataUrl) continue;
            const res = await fetch(rec.dataUrl);
            const blob = await res.blob();
            filesToUpload.push(
              new File([blob], rec.fileName || 'document', {
                type: rec.mimeType || 'application/octet-stream',
              })
            );
          }
          if (filesToUpload.length > 0) {
            await uploadFilesToSupabaseWiki(art.id, filesToUpload, authUser.id);
            await refreshSupabaseWiki();
          }
        } catch (err) {
          const msg = friendlyWikiError(err);
          showToast(msg, 'info');
          return { ok: false, error: msg };
        }
      }

      const notif = {
        id: makeId('notif'),
        scope: 'global',
        groupId: null,
        icon: 'attach_file',
        title: 'Wiki Document Added',
        body: `${actor?.name || art.ownerName} approved and stored ${proposed
          .map((p) => p.fileName)
          .join(', ')} on "${art.title}".`,
        time: 'Just now',
        read: false,
      };
      await applyLocalChange(
        (prev) => ({
          ...prev,
          wikiAttachments:
            supabaseWikiReady && authUser
              ? prev.wikiAttachments
              : [...(prev.wikiAttachments || []), ...proposed],
          wikiEditRequests: (prev.wikiEditRequests || []).map((r) =>
            r.id === requestId
              ? {
                  ...r,
                  status: 'accepted',
                  reviewerComment: comment || '',
                  reviewedAt: now,
                }
              : r
          ),
          notifications: [notif, ...(prev.notifications || [])],
        }),
        { immediate: true }
      );
      showToast(`Document stored on "${art.title}", thanks ${docReq.requesterName}!`);
      return { ok: true };
    }

    if (supabaseWikiReady && authUser) {
      try {
        const req = (supabaseWikiData?.editRequests || []).find((r) => r.id === requestId);
        const { error } = await supabase.rpc('accept_edit_request', {
          request_id: requestId,
          reviewer_comment: comment || '',
        });
        if (error) throw error;
        await refreshSupabaseWiki();
        showToast(`Article updated, thanks ${req?.requesterName || 'contributor'}!`);
        return { ok: true };
      } catch (err) {
        const msg = friendlyWikiError(err);
        showToast(msg, 'info');
        return { ok: false, error: msg };
      }
    }

    const req = (latestDataRef.current.wikiEditRequests || []).find((r) => r.id === requestId);
    if (!req) return { ok: false, error: 'Suggestion not found.' };
    const art = (latestDataRef.current.wikiArticles || []).find((a) => a.id === req.articleId);
    if (!art) return { ok: false, error: 'Article not found.' };
    if (!isAdmin && art.ownerId !== actor?.id) {
      const msg = "You can't accept someone else's suggestion.";
      showToast(msg, 'info');
      return { ok: false, error: msg };
    }
    if (req.status !== 'pending') {
      return { ok: false, error: 'This suggestion has already been reviewed.' };
    }

    const nextVer = (art.version || 1) + 1;
    const now = new Date().toISOString();
    const existingContribs = Array.isArray(art.contributors) ? art.contributors : [];
    const hasContrib = existingContribs.some((c) => c.id === req.requesterId);
    const nextContribs = hasContrib
      ? existingContribs
      : [
          ...existingContribs,
          { id: req.requesterId, name: req.requesterName, role: req.requesterRole },
        ];
    const verRow = {
      id: makeId('wikiVer'),
      articleId: art.id,
      version: nextVer,
      title: req.proposedTitle,
      summary: art.summary,
      content: req.proposedContent,
      editorId: req.requesterId,
      editorName: req.requesterName,
      note: req.note,
      createdAt: now,
    };
    const notif = {
      id: makeId('notif'),
      scope: 'global',
      groupId: null,
      icon: 'check_circle',
      title: 'Wiki Suggestion Accepted',
      body: `${actor?.name || art.ownerName} accepted ${req.requesterName}'s improvement to "${req.proposedTitle}".`,
      time: 'Just now',
      read: false,
    };

    await applyLocalChange(
      (prev) => ({
        ...prev,
        wikiArticles: (prev.wikiArticles || []).map((a) =>
          a.id === art.id
            ? {
                ...a,
                title: req.proposedTitle,
                content: req.proposedContent,
                version: nextVer,
                contributors: nextContribs,
                updatedAt: now,
              }
            : a
        ),
        wikiVersions: [verRow, ...(prev.wikiVersions || [])],
        wikiEditRequests: (prev.wikiEditRequests || []).map((r) =>
          r.id === requestId
            ? {
                ...r,
                status: 'accepted',
                reviewerComment: comment || '',
                reviewedAt: now,
              }
            : r
        ),
        notifications: [notif, ...(prev.notifications || [])],
      }),
      { immediate: true }
    );
    showToast(`Article updated, thanks ${req.requesterName}!`);
    return { ok: true };
  };

  const declineWikiEditSuggestion = async (requestId, comment = '', actor) => {
    const isAdmin = actor?.role?.toLowerCase() === 'admin';
    const docReq = (latestDataRef.current.wikiEditRequests || []).find(
      (r) => r.id === requestId && r.requestType === 'document'
    );
    if (docReq) {
      const artList =
        supabaseWikiReady && supabaseWikiData?.articles
          ? supabaseWikiData.articles
          : latestDataRef.current.wikiArticles || [];
      const art = artList.find((a) => a.id === docReq.articleId);
      if (!art) return { ok: false, error: 'Article not found.' };
      const ownerMatch =
        art.ownerId === actor?.id || (supabaseWikiReady && authUser && art.ownerId === authUser.id);
      if (!ownerMatch) {
        const msg = 'Only the wiki creator can decline this document request.';
        showToast(msg, 'info');
        return { ok: false, error: msg };
      }
      const now = new Date().toISOString();
      const notif = {
        id: makeId('notif'),
        scope: 'user',
        groupId: null,
        recipientId: docReq.requesterId,
        recipientName: docReq.requesterName,
        icon: 'cancel',
        title: 'Wiki Document Request Declined',
        body: `${actor?.name || art.ownerName} declined adding "${(docReq.proposedAttachments || [])
          .map((p) => p.fileName)
          .join(', ')}" to "${art.title}".`,
        time: 'Just now',
        read: false,
      };
      await applyLocalChange(
        (prev) => ({
          ...prev,
          wikiEditRequests: (prev.wikiEditRequests || []).map((r) =>
            r.id === requestId
              ? {
                  ...r,
                  status: 'declined',
                  reviewerComment: comment || '',
                  reviewedAt: now,
                }
              : r
          ),
          notifications: [notif, ...(prev.notifications || [])],
        }),
        { immediate: true }
      );
      showToast('Document request declined.', 'info');
      return { ok: true };
    }

    if (supabaseWikiReady && authUser) {
      try {
        const { error } = await supabase.rpc('decline_edit_request', {
          request_id: requestId,
          reviewer_comment: comment || '',
        });
        if (error) throw error;
        await refreshSupabaseWiki();
        showToast('Suggestion declined.', 'info');
        return { ok: true };
      } catch (err) {
        const msg = friendlyWikiError(err);
        showToast(msg, 'info');
        return { ok: false, error: msg };
      }
    }

    const req = (latestDataRef.current.wikiEditRequests || []).find((r) => r.id === requestId);
    if (!req) return { ok: false, error: 'Suggestion not found.' };
    const art = (latestDataRef.current.wikiArticles || []).find((a) => a.id === req.articleId);
    if (!art) return { ok: false, error: 'Article not found.' };
    if (!isAdmin && art.ownerId !== actor?.id) {
      const msg = "You can't decline someone else's suggestion.";
      showToast(msg, 'info');
      return { ok: false, error: msg };
    }

    const now = new Date().toISOString();
    const notif = {
      id: makeId('notif'),
      scope: 'global',
      groupId: null,
      icon: 'cancel',
      title: 'Wiki Suggestion Declined',
      body: `${actor?.name || art.ownerName} declined ${req.requesterName}'s suggestion on "${art.title}".`,
      time: 'Just now',
      read: false,
    };

    await applyLocalChange(
      (prev) => ({
        ...prev,
        wikiEditRequests: (prev.wikiEditRequests || []).map((r) =>
          r.id === requestId
            ? {
                ...r,
                status: 'declined',
                reviewerComment: comment || '',
                reviewedAt: now,
              }
            : r
        ),
        notifications: [notif, ...(prev.notifications || [])],
      }),
      { immediate: true }
    );
    showToast('Suggestion declined.', 'info');
    return { ok: true };
  };

  const addWikiAttachments = async (articleId, files, actor) => {
    const actorId = supabaseWikiReady && authUser ? authUser.id : actor?.id || 'user';
    const art =
      supabaseWikiReady && supabaseWikiData?.articles
        ? supabaseWikiData.articles.find((a) => a.id === articleId)
        : (latestDataRef.current.wikiArticles || []).find((a) => a.id === articleId);
    if (!art || art.archived) {
      return { ok: false, error: 'Article is unavailable for documents.' };
    }

    const isCreator = art.ownerId === actorId;
    if (!isCreator) {
      const records = [];
      for (const file of files || []) {
        records.push(await fileToAttachmentRecord(articleId, file, actorId));
      }
      if (records.length === 0) {
        return { ok: false, error: 'Please select at least one document.' };
      }
      const requesterName = actor?.name || 'Member';
      const requesterRole = actor?.role || 'student';
      const fileNames = records.map((r) => r.fileName).join(', ');
      const docReq = {
        id: makeId('wreq'),
        requestType: 'document',
        articleId,
        baseVersion: art.version || 1,
        proposedTitle: art.title,
        proposedContent: art.content,
        proposedAttachments: records,
        note: `Request to attach document: ${fileNames}`,
        requesterId: actorId,
        requesterName,
        requesterRole,
        status: 'pending',
        reviewerComment: '',
        createdAt: new Date().toISOString(),
        reviewedAt: null,
      };
      const notif = {
        id: makeId('notif'),
        scope: 'user',
        groupId: null,
        recipientId: art.ownerId,
        recipientName: art.ownerName,
        icon: 'attach_file',
        title: 'Wiki Document Request',
        body: `${requesterName} requested to add "${fileNames}" to "${art.title}".`,
        time: 'Just now',
        read: false,
      };
      await applyLocalChange(
        (prev) => ({
          ...prev,
          wikiEditRequests: [docReq, ...(prev.wikiEditRequests || [])],
          notifications: [notif, ...(prev.notifications || [])],
        }),
        { immediate: true }
      );
      showToast(`Sent to ${art.ownerName}. Document will be stored once approved.`);
      return { ok: true, pendingApproval: true };
    }

    if (supabaseWikiReady && authUser) {
      try {
        await uploadFilesToSupabaseWiki(articleId, files, authUser.id);
        await refreshSupabaseWiki();
        showToast('Document(s) uploaded.');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: friendlyWikiError(err) };
      }
    }

    const records = [];
    for (const file of files || []) {
      records.push(await fileToAttachmentRecord(articleId, file, actorId));
    }
    await applyLocalChange(
      (prev) => ({
        ...prev,
        wikiAttachments: [...(prev.wikiAttachments || []), ...records],
      }),
      { immediate: true }
    );
    showToast('Document(s) attached.');
    return { ok: true };
  };

  const removeWikiAttachment = async (att, actor) => {
    const isAdmin = actor?.role?.toLowerCase() === 'admin';
    if (supabaseWikiReady && authUser) {
      try {
        const art = (supabaseWikiData?.articles || []).find((a) => a.id === att.articleId);
        if (!art || (!isAdmin && art.ownerId !== authUser.id)) {
          showToast('Only the owner or an Admin can remove attachments.', 'info');
          return;
        }
        if (att.storagePath) {
          await supabase.storage.from('wiki-files').remove([att.storagePath]);
        }
        await supabase.from('wiki_attachments').delete().eq('id', att.id);
        await refreshSupabaseWiki();
        showToast('Attachment removed.', 'info');
        return;
      } catch (err) {
        showToast(friendlyWikiError(err), 'info');
        return;
      }
    }

    const art = (latestDataRef.current.wikiArticles || []).find((a) => a.id === att.articleId);
    if (!art || (!isAdmin && art.ownerId !== actor?.id)) {
      showToast('Only the owner or an Admin can remove attachments.', 'info');
      return;
    }
    await applyLocalChange(
      (prev) => ({
        ...prev,
        wikiAttachments: (prev.wikiAttachments || []).filter((x) => x.id !== att.id),
      }),
      { immediate: true }
    );
    showToast('Attachment removed.', 'info');
  };

  const downloadWikiAttachment = async (att) => {
    try {
      const url = await getWikiAttachmentDownloadUrl(att);
      if (!url) {
        showToast('No downloadable file found for this attachment.', 'info');
        return;
      }
      const a = document.createElement('a');
      a.href = url;
      a.download = att.fileName || 'document';
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      showToast(friendlyWikiError(err, 'Could not generate download link.'), 'info');
    }
  };

  const value = {
    data: mergedData,
    authUser,
    profile,
    memberships,
    allProfiles,
    mustChangePassword: false,
    authRole,
    setAuthRole,
    currentStudent,
    studentGroups,
    pendingStudentGroups,
    rejectedStudentGroups,
    activeGroupId,
    activeGroup,
    studentPage,
    setStudentPage,
    studentHubTab,
    setStudentHubTab,
    redirectNotice,
    setRedirectNotice,
    leadGroupId,
    setLeadGroupId,
    leadGroup,
    leadPage,
    setLeadPage,
    leadMeetupsTab,
    setLeadMeetupsTab,
    adminPage,
    setAdminPage,
    adminHubTab,
    setAdminHubTab,
    toast,
    showToast,
    isSupabaseConfigured,
    supabaseSyncStatus,
    refreshFromSupabase: () => hydrateFromSupabase({ silent: false }),
    isOnline,
    canInstall: Boolean(deferredPrompt),
    promptInstall,
    registerStudent,
    signInWithCredentials,
    changeLeadPassword,
    signOut,
    selectGroup,
    clearGroupToOverview,
    markAllNotificationsRead,
    submitTaskEvidence,
    publishBuild,
    deleteBuild,
    rsvpMeetup,
    submitTalkRequest,
    toggleTalkVote,
    rateCompletedTalk,
    submitWikiProposal,
    saveJob,
    deleteJob,
    addSkill,
    renameSkill,
    createTask,
    reviewSubmission,
    scheduleMeetup,
    updateMeetup,
    cancelMeetup,
    createLeadTalk,
    reviewTalkRequest,
    reviewWikiProposal,
    addTeam,
    updateTeam,
    deleteTeam,
    approveMembership,
    rejectMembership,
    addStudentToTeam,
    transferStudent,
    removeStudentFromTeam,
    importStudentsFromExcel,
    addOrUpdateStudentUser,
    deleteStudentUser,
    updateAdminProfile,
    postGlobalWiki,
    requestWikiEdit,
    reviewGlobalWikiEditRequest,
    wikiRoute,
    navigateWiki,
    wikiLoading,
    createWikiArticle,
    directEditWikiArticle,
    toggleArchiveWikiArticle,
    suggestWikiEdit,
    withdrawWikiEditSuggestion,
    acceptWikiEditSuggestion,
    declineWikiEditSuggestion,
    addWikiAttachments,
    removeWikiAttachment,
    downloadWikiAttachment,
    acceptTalkUp,
    declineTalkUp,
    completeTalkUp,
    clearAllData,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
