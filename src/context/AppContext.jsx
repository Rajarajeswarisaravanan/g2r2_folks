import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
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
  INITIAL_WIKI_PROPOSALS,
} from '../data/seedData';

const STORAGE_KEY = 'g2r2_folks_pwa_state_v4';
const SUPABASE_STATE_ID = 'default_cohort';

function getInitials(name) {
  const parts = String(name || 'U')
    .trim()
    .split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || 'GF';
}

function buildDefaultState() {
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
    notifications: INITIAL_NOTIFICATIONS,
    registrationLogs: [],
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
    return parsed;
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
      return localStorage.getItem('g2r2_student_id') || null;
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
  const [studentPage, setStudentPage] = useState('overview');
  const [studentHubTab, setStudentHubTab] = useState('meetups');
  const [redirectNotice, setRedirectNotice] = useState(false);

  const [leadGroupId, setLeadGroupId] = useState(null);
  const [leadPage, setLeadPage] = useState('dashboard');
  const [leadMeetupsTab, setLeadMeetupsTab] = useState('meetups');

  const [adminPage, setAdminPage] = useState('teams');
  const [adminHubTab, setAdminHubTab] = useState('calendar');

  const [toast, setToast] = useState(null);
  const [supabaseSyncStatus, setSupabaseSyncStatus] = useState(
    isSupabaseConfigured ? 'syncing' : 'disabled'
  );
  const hasLoadedRemoteRef = useRef(false);
  const skipNextRemoteSyncRef = useRef(false);
  const latestDataRef = useRef(data);
  latestDataRef.current = data;

  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [deferredPrompt, setDeferredPrompt] = useState(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore quota errors
    }
  }, [data]);

  // Initial load + Realtime subscription from Supabase
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return undefined;

    let cancelled = false;

    async function hydrateFromSupabase() {
      setSupabaseSyncStatus('syncing');
      const { data: row, error } = await supabase
        .from('app_state')
        .select('data')
        .eq('id', SUPABASE_STATE_ID)
        .maybeSingle();

      if (cancelled) return;

      if (error) {
        console.error('Supabase initial fetch failed:', error.message);
        setSupabaseSyncStatus('error');
        hasLoadedRemoteRef.current = true;
        return;
      }

      if (row?.data && Array.isArray(row.data.teams)) {
        skipNextRemoteSyncRef.current = true;
        setData(row.data);
        setSupabaseSyncStatus('synced');
      } else {
        // Seed Supabase with current local state if no remote row exists yet
        const { error: seedError } = await supabase.from('app_state').upsert({
          id: SUPABASE_STATE_ID,
          data: latestDataRef.current,
          updated_at: new Date().toISOString(),
        });
        setSupabaseSyncStatus(seedError ? 'error' : 'synced');
      }

      hasLoadedRemoteRef.current = true;
    }

    hydrateFromSupabase();

    const channel = supabase
      .channel('app_state_sync')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'app_state',
          filter: `id=eq.${SUPABASE_STATE_ID}`,
        },
        (payload) => {
          const next = payload.new?.data;
          if (next && Array.isArray(next.teams)) {
            skipNextRemoteSyncRef.current = true;
            setData(next);
            setSupabaseSyncStatus('synced');
          }
        }
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, []);

  // Debounced sync to Supabase whenever local data changes
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !hasLoadedRemoteRef.current) return undefined;

    if (skipNextRemoteSyncRef.current) {
      skipNextRemoteSyncRef.current = false;
      return undefined;
    }

    setSupabaseSyncStatus('syncing');
    const timer = window.setTimeout(async () => {
      const { error } = await supabase.from('app_state').upsert({
        id: SUPABASE_STATE_ID,
        data,
        updated_at: new Date().toISOString(),
      });
      if (error) {
        console.error('Supabase sync failed:', error.message);
        setSupabaseSyncStatus('error');
      } else {
        setSupabaseSyncStatus('synced');
      }
    }, 300);

    return () => window.clearTimeout(timer);
  }, [data]);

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
      localStorage.setItem('g2r2_student_id', currentStudentId);
    } catch {
      // ignore
    }
  }, [currentStudentId]);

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

  const currentStudent = useMemo(
    () => data.students.find((s) => s.id === currentStudentId) || null,
    [data.students, currentStudentId]
  );

  const studentGroups = useMemo(() => {
    const ids = currentStudent?.groupIds || [];
    return data.teams.filter((t) => !t.archived && ids.includes(t.id));
  }, [data.teams, currentStudent]);

  const activeGroup = useMemo(
    () => data.teams.find((t) => t.id === activeGroupId && !t.archived) || null,
    [data.teams, activeGroupId]
  );

  const leadGroup = useMemo(
    () => data.teams.find((t) => t.id === leadGroupId && !t.archived) || null,
    [data.teams, leadGroupId]
  );

  // Auth Actions
  const registerStudent = ({ fullName, email, password, primaryTeamId, secondaryTeamId }) => {
    const id = `stu-${Date.now()}`;
    const groupIds = [];
    if (primaryTeamId) groupIds.push(primaryTeamId);
    if (secondaryTeamId && secondaryTeamId !== 'none' && secondaryTeamId !== primaryTeamId) {
      groupIds.push(secondaryTeamId);
    }
    const cleanSlug = fullName.toLowerCase().replace(/[^a-z0-9]+/g, '.') || 'student';
    const studentEmail = String(email || '').trim().toLowerCase() || `${cleanSlug}@g2r2.edu`;
    const newStudent = {
      id,
      name: fullName.trim(),
      initials: getInitials(fullName),
      email: studentEmail,
      password: password || '',
      college: 'Member',
      groupIds,
      lastActiveDaysAgo: 0,
    };

    setData((prev) => ({
      ...prev,
      students: [newStudent, ...prev.students],
      registrationLogs: [
        {
          id: `reg-${Date.now()}`,
          name: newStudent.name,
          teams: groupIds,
          createdAt: new Date().toISOString(),
        },
        ...prev.registrationLogs,
      ],
    }));
    setCurrentStudentId(id);
    setAuthRole('student');
    if (groupIds.length === 1) {
      setActiveGroupId(groupIds[0]);
      setStudentPage('tasks');
    } else {
      setActiveGroupId(null);
      setStudentPage('overview');
    }
    showToast('Account created and logged in Admin Registration Logs.');
  };

  const signInWithCredentials = (identifierInput, passwordInput) => {
    const ident = String(identifierInput || '').trim().toLowerCase();
    const pass = String(passwordInput || '');
    if (!ident || !pass) {
      return { ok: false, error: 'Please enter your email and password.' };
    }

    // 1. Check Admin accounts
    const adminMatch = ADMIN_ACCOUNTS.find(
      (a) =>
        (a.username?.toLowerCase() === ident || a.email?.toLowerCase() === ident) &&
        a.password === pass
    );
    if (adminMatch) {
      setAuthRole('admin');
      setAdminPage('teams');
      showToast(`Signed in as ${adminMatch.name}.`);
      return { ok: true, role: 'admin' };
    }

    // 2. Check Team Leads (including newly created teams with temporaryPassword)
    const leadMatch = data.teams.find(
      (t) =>
        !t.archived &&
        (t.leadEmail?.toLowerCase() === ident ||
          t.leadName?.trim().toLowerCase() === ident) &&
        t.temporaryPassword === pass
    );
    if (leadMatch) {
      setAuthRole('lead');
      setLeadGroupId(leadMatch.id);
      setLeadPage('dashboard');
      showToast(`Signed in to ${leadMatch.name}.`);
      return { ok: true, role: 'lead' };
    }

    // 3. Check Students
    const studentMatch = data.students.find(
      (s) => s.email.toLowerCase() === ident && s.password === pass
    );
    if (studentMatch) {
      setCurrentStudentId(studentMatch.id);
      setAuthRole('student');
      if (studentMatch.groupIds.length === 1) {
        setActiveGroupId(studentMatch.groupIds[0]);
        setStudentPage('tasks');
      } else {
        setActiveGroupId(null);
        setStudentPage('overview');
      }
      showToast(`Welcome back, ${studentMatch.name}.`);
      return { ok: true, role: 'student' };
    }

    return { ok: false, error: 'Invalid credentials. Check your email and password.' };
  };

  const signOut = () => {
    setAuthRole(null);
    setActiveGroupId(null);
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

  const markAllNotificationsRead = () => {
    setData((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  };

  const submitTaskEvidence = ({ taskId, link, images, notes }) => {
    if (!activeGroupId || !currentStudent) return;
    setData((prev) => {
      const existing = prev.submissions.find(
        (s) => s.taskId === taskId && s.studentId === currentStudent.id
      );
      const nextVer = existing ? `v${parseInt(existing.version.replace('v', ''), 10) + 1}` : 'v1';
      const newSub = {
        id: existing ? existing.id : `sub-${Date.now()}`,
        taskId,
        groupId: activeGroupId,
        studentId: currentStudent.id,
        studentName: currentStudent.name,
        studentInitials: currentStudent.initials,
        version: nextVer,
        status: 'Submitted',
        link,
        images,
        notes,
        leadNote: '',
        submittedAt: '2026-12-10',
      };
      const nextSubs = existing
        ? prev.submissions.map((s) => (s.id === existing.id ? newSub : s))
        : [newSub, ...prev.submissions];
      return { ...prev, submissions: nextSubs };
    });
    showToast('Evidence submitted for Team Lead review.');
  };

  const publishBuild = ({ title, link, techStack }) => {
    if (!activeGroupId || !currentStudent) return;
    const item = {
      id: `build-${Date.now()}`,
      groupId: activeGroupId,
      studentId: currentStudent.id,
      studentName: currentStudent.name,
      title,
      link,
      techStack,
      date: '2026-12-10',
    };
    setData((prev) => ({ ...prev, builds: [item, ...prev.builds] }));
    showToast('Build published to team showcase.');
  };

  const deleteBuild = (buildId) => {
    setData((prev) => ({
      ...prev,
      builds: prev.builds.filter((b) => b.id !== buildId),
    }));
    showToast('Build removed from your showcase.', 'info');
  };

  const rsvpMeetup = (meetupId, status) => {
    if (!currentStudent) return;
    setData((prev) => ({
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
      id: `talk-${Date.now()}`,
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
      requestedAt: '2026-12-10 · Just now',
      ratings: {},
    };
    setData((prev) => ({ ...prev, talks: [newTalk, ...prev.talks] }));
    showToast('Talk request submitted to your Team Lead.');
  };

  const toggleTalkVote = (talkId) => {
    if (!currentStudent) return;
    setData((prev) => ({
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
    setData((prev) => ({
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
      id: `wp-${Date.now()}`,
      groupId: activeGroupId,
      authorId: currentStudent.id,
      authorName: currentStudent.name,
      baseRevision: currentWiki.revision,
      summary,
      proposedGuidelines,
      status: 'pending',
      leadNote: '',
      createdAt: '2026-12-10',
    };
    setData((prev) => ({
      ...prev,
      wikiProposals: [proposal, ...prev.wikiProposals],
    }));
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
        id: `sk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        groupId,
        name: clean,
        category: 'Synced from Jobs',
        description: `Automatically synced from job role tags in ${groupId}.`,
        status: 'Active',
        history: ['Synced from Jobs module on Dec 10'],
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
      id: editingId || `job-${Date.now()}`,
      groupId: leadGroupId,
      title: jobInput.title,
      company: jobInput.company,
      location: jobInput.location,
      type: jobInput.type,
      link: jobInput.link,
      description: jobInput.description,
      skills: normalizedTags,
    };
    setData((prev) => ({
      ...prev,
      jobs: editingId
        ? prev.jobs.map((j) => (j.id === editingId ? payload : j))
        : [payload, ...prev.jobs],
      skills: syncSkillsFromTags(prev.skills, leadGroupId, normalizedTags),
    }));
    showToast(editingId ? 'Job post updated & skills synced.' : 'Job post added & skills synced.');
  };

  const deleteJob = (jobId) => {
    setData((prev) => ({ ...prev, jobs: prev.jobs.filter((j) => j.id !== jobId) }));
    showToast('Job post deleted.', 'info');
  };

  const addSkill = ({ name, category, description }) => {
    const item = {
      id: `sk-${Date.now()}`,
      groupId: leadGroupId,
      name: name.trim(),
      category: category.trim() || 'Core',
      description: description.trim(),
      status: 'Active',
      history: ['Added to group catalog on Dec 10'],
    };
    setData((prev) => ({ ...prev, skills: [item, ...prev.skills] }));
    showToast(`Skill "${item.name}" added.`);
  };

  const renameSkill = (skillId, newName) => {
    if (!newName.trim()) return;
    setData((prev) => ({
      ...prev,
      skills: prev.skills.map((s) =>
        s.id === skillId
          ? {
              ...s,
              name: newName.trim(),
              history: [`Renamed from "${s.name}" on Dec 10`, ...(s.history || [])],
            }
          : s
      ),
    }));
    showToast('Skill renamed.');
  };

  const createTask = (taskInput) => {
    const item = {
      id: `task-${Date.now()}`,
      groupId: leadGroupId,
      title: taskInput.title,
      type: taskInput.type,
      dueDate: taskInput.dueDate,
      instructions: taskInput.instructions,
      linkedSkills: taskInput.linkedSkills,
      referenceLinks: [],
      requireEvidence: taskInput.requireEvidence,
      createdBy: leadGroup?.leadName || 'Team Lead',
      createdAt: '2026-12-10',
    };
    setData((prev) => ({ ...prev, tasks: [item, ...prev.tasks] }));
    showToast(`${taskInput.type} published to team workspace.`);
  };

  const reviewSubmission = (submissionId, status, leadNote) => {
    setData((prev) => ({
      ...prev,
      submissions: prev.submissions.map((s) =>
        s.id === submissionId ? { ...s, status, leadNote } : s
      ),
    }));
    showToast(`Submission marked as ${status}.`);
  };

  const scheduleMeetup = ({ title, location, date, time, meetingLink }) => {
    const format = meetingLink ? 'Online' : 'In-person';
    const item = {
      id: `meet-${Date.now()}`,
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
      linkEnabled: Boolean(meetingLink),
      status: 'Scheduled',
      notes: '',
      rsvps: {},
      attendance: {},
    };
    setData((prev) => ({ ...prev, meetups: [item, ...prev.meetups] }));
    showToast('Meetup scheduled on calendar.');
  };

  const updateMeetup = (meetupId, patch) => {
    setData((prev) => ({
      ...prev,
      meetups: prev.meetups.map((m) => (m.id === meetupId ? { ...m, ...patch } : m)),
    }));
    showToast('Meetup updated.');
  };

  const cancelMeetup = (meetupId) => {
    setData((prev) => ({
      ...prev,
      meetups: prev.meetups.filter((m) => m.id !== meetupId),
    }));
    showToast('Meetup cancelled.', 'info');
  };

  const createLeadTalk = ({ topic, preferredSpeaker, reason, proposedDate }) => {
    const item = {
      id: `talk-${Date.now()}`,
      groupId: leadGroupId,
      teamName: leadGroup?.name || 'Team',
      requesterId: 'lead',
      requesterName: `${leadGroup?.leadName || 'Team Lead'} (Lead)`,
      topic,
      preferredSpeaker: preferredSpeaker || leadGroup?.leadName || 'Team Lead',
      reason,
      status: 'Lead approved',
      votes: [],
      proposedDate,
      scheduledDate: proposedDate,
      scheduledTime: '06:00 PM',
      leadNote: 'Proposed by Team Lead for Admin confirmation.',
      adminDeclineReason: '',
      requestedAt: '2026-12-10 · Just now',
      ratings: {},
    };
    setData((prev) => ({ ...prev, talks: [item, ...prev.talks] }));
    showToast('Talk sent to Admin Hub for final confirmation.');
  };

  const reviewTalkRequest = (talkId, decision, proposedDate, leadNote) => {
    setData((prev) => ({
      ...prev,
      talks: prev.talks.map((t) => {
        if (t.id !== talkId) return t;
        if (decision === 'approve') {
          return {
            ...t,
            status: 'Lead approved',
            proposedDate,
            scheduledDate: proposedDate,
            scheduledTime: t.scheduledTime || '06:00 PM',
            leadNote,
          };
        }
        return { ...t, status: 'Rejected', leadNote };
      }),
    }));
    showToast(
      decision === 'approve'
        ? 'Approved and forwarded to Admin Hub TalkUps.'
        : 'Talk request rejected.',
      decision === 'approve' ? 'success' : 'info'
    );
  };

  const reviewWikiProposal = (proposalId, decision, leadNote) => {
    setData((prev) => {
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
            updatedAt: '2026-12-10',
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
    });
    showToast(
      decision === 'approved' ? 'Wiki proposal published as live revision.' : 'Wiki proposal rejected.',
      decision === 'approved' ? 'success' : 'info'
    );
  };

  // Admin Actions
  const addTeam = ({ name, leadName, temporaryPassword, description }) => {
    const id = `team-${Date.now()}`;
    const leadEmail = toLeadEmail(leadName);
    const item = {
      id,
      name,
      leadId: `lead-${Date.now()}`,
      leadName,
      leadEmail,
      temporaryPassword: temporaryPassword || 'lead123',
      description,
      icon: 'groups',
      progress: 0,
      archived: false,
    };
    setData((prev) => ({ ...prev, teams: [item, ...prev.teams] }));
    showToast(`Team "${name}" created. Lead login: ${leadEmail}`);
  };

  const updateTeam = (teamId, patch) => {
    setData((prev) => ({
      ...prev,
      teams: prev.teams.map((t) => {
        if (t.id !== teamId) return t;
        const nextLeadName = patch.leadName ?? t.leadName;
        return {
          ...t,
          ...patch,
          leadEmail: patch.leadName ? toLeadEmail(nextLeadName) : t.leadEmail,
          temporaryPassword: patch.temporaryPassword
            ? patch.temporaryPassword
            : t.temporaryPassword,
        };
      }),
    }));
    showToast('Team details updated.');
  };

  const archiveTeam = (teamId) => {
    setData((prev) => ({
      ...prev,
      teams: prev.teams.map((t) => (t.id === teamId ? { ...t, archived: true } : t)),
    }));
    showToast('Team archived.', 'info');
  };

  const addStudentToTeam = (teamId, { name, email, password }) => {
    setData((prev) => {
      const existing = prev.students.find(
        (s) => s.email.toLowerCase() === email.trim().toLowerCase()
      );
      if (existing) {
        return {
          ...prev,
          students: prev.students.map((s) =>
            s.id === existing.id && !s.groupIds.includes(teamId)
              ? { ...s, groupIds: [...s.groupIds, teamId] }
              : s
          ),
        };
      }
      const newStu = {
        id: `stu-${Date.now()}`,
        name: name.trim(),
        initials: getInitials(name),
        email: email.trim(),
        password: password?.trim() || 'student123',
        college: 'Cohort 2026',
        groupIds: [teamId],
        lastActiveDaysAgo: 0,
      };
      return { ...prev, students: [newStu, ...prev.students] };
    });
    showToast(`Added ${name} to team roster.`);
  };

  const transferStudent = (studentId, fromTeamId, toTeamId) => {
    setData((prev) => ({
      ...prev,
      students: prev.students.map((s) => {
        if (s.id !== studentId) return s;
        const filtered = s.groupIds.filter((id) => id !== fromTeamId);
        return {
          ...s,
          groupIds: filtered.includes(toTeamId) ? filtered : [...filtered, toTeamId],
        };
      }),
    }));
    showToast('Student transferred to destination team.');
  };

  const removeStudentFromTeam = (studentId, teamId) => {
    setData((prev) => ({
      ...prev,
      students: prev.students.map((s) =>
        s.id === studentId
          ? { ...s, groupIds: s.groupIds.filter((id) => id !== teamId) }
          : s
      ),
    }));
    showToast('Student removed from team.', 'info');
  };

  const acceptTalkUp = (talkId) => {
    setData((prev) => ({
      ...prev,
      talks: prev.talks.map((t) =>
        t.id === talkId
          ? {
              ...t,
              status: 'Scheduled',
              scheduledDate: t.scheduledDate || t.proposedDate || '2026-12-13',
              scheduledTime: t.scheduledTime || '06:00 PM',
              meetingLink: t.meetingLink || 'https://meet.google.com/g2r2-talkup-live',
            }
          : t
      ),
    }));
    showToast('TalkUp accepted and added to cohort calendar.');
  };

  const declineTalkUp = (talkId, reason) => {
    setData((prev) => ({
      ...prev,
      talks: prev.talks.map((t) =>
        t.id === talkId
          ? { ...t, status: 'Rejected', adminDeclineReason: reason }
          : t
      ),
    }));
    showToast('TalkUp declined with feedback sent to student.', 'info');
  };

  const clearAllData = () => {
    const fresh = buildDefaultState();
    setData(fresh);
    setCurrentStudentId(null);
    setActiveGroupId(null);
    setLeadGroupId(null);
    showToast('All workspace data cleared.', 'info');
  };

  const value = {
    data,
    authRole,
    setAuthRole,
    currentStudent,
    studentGroups,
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
    isOnline,
    canInstall: Boolean(deferredPrompt),
    promptInstall,
    registerStudent,
    signInWithCredentials,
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
    archiveTeam,
    addStudentToTeam,
    transferStudent,
    removeStudentFromTeam,
    acceptTalkUp,
    declineTalkUp,
    clearAllData,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
