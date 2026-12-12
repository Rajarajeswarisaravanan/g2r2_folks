import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { getTeamTheme } from '../data/teamThemes';
import GlobalWikiSection from './GlobalWikiSection';
import { GroupCalendar, MaterialIcon, ModalWrapper } from './SharedUI';

export default function LeadModule() {
  const {
    data,
    profile,
    mustChangePassword,
    changeLeadPassword,
    leadGroupId,
    leadGroup,
    leadPage,
    setLeadPage,
    navigateWiki,
    leadMeetupsTab,
    setLeadMeetupsTab,
    saveJob,
    deleteJob,
    addSkill,
    renameSkill,
    createTask,
    scheduleMeetup,
    updateMeetup,
    cancelMeetup,
    createLeadTalk,
    reviewTalkRequest,
    markAllNotificationsRead,
    signOut,
    showToast,
  } = useApp();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [newLeadPass, setNewLeadPass] = useState('');
  const [confirmLeadPass, setConfirmLeadPass] = useState('');
  const [leadPassError, setLeadPassError] = useState('');
  const [leadPassBusy, setLeadPassBusy] = useState(false);

  // Jobs states
  const [jobSearch, setJobSearch] = useState('');
  const [jobModalOpen, setJobModalOpen] = useState(false);
  const [editingJobId, setEditingJobId] = useState(null);
  const [jobForm, setJobForm] = useState({
    title: '',
    company: '',
    location: '',
    type: 'Internship',
    link: '',
    description: '',
    skillsText: '',
  });
  const [confirmDeleteJobId, setConfirmDeleteJobId] = useState(null);

  // Skills states
  const [addSkillOpen, setAddSkillOpen] = useState(false);
  const [skillForm, setSkillForm] = useState({ name: '', category: '', description: '' });
  const [renamingSkillId, setRenamingSkillId] = useState(null);
  const [renameDraft, setRenameDraft] = useState('');

  // Tasks states
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [taskForm, setTaskForm] = useState({
    title: '',
    type: 'Task',
    dueDate: '2026-12-20',
    instructions: '',
    linkedSkills: [],
    requireEvidence: true,
  });

  // Meetups & Talks states
  const [newMeetupOpen, setNewMeetupOpen] = useState(false);
  const [meetupForm, setMeetupForm] = useState({
    title: '',
    location: '',
    date: '2026-12-16',
    time: '05:00 PM',
    meetingLink: '',
  });
  const [newTalkOpen, setNewTalkOpen] = useState(false);
  const [talkForm, setTalkForm] = useState({
    topic: '',
    preferredSpeaker: '',
    reason: '',
    proposedDate: '2026-12-19',
  });
  const [talkReviewDates, setTalkReviewDates] = useState({});
  const [talkReviewNotes, setTalkReviewNotes] = useState({});

  const leadTheme = getTeamTheme(leadGroup);
  const visibleNotifications = useMemo(
    () =>
      (data.notifications || []).filter(
        (n) =>
          n.scope === 'global' ||
          (!n.scope && !n.groupId) ||
          (n.groupId && n.groupId === leadGroupId)
      ),
    [data.notifications, leadGroupId]
  );
  const unreadNotifCount = visibleNotifications.filter((n) => !n.read).length;
  const leadActor = {
    id: profile?.user_id || leadGroup?.leadId || 'lead',
    name: profile?.full_name || leadGroup?.leadName || 'Team Lead',
    dno: leadGroup?.leadDno || '',
    role: 'Team Lead',
    groups: leadGroup ? [leadGroup] : [],
  };

  // Team Progress state
  const [selectedMemberId, setSelectedMemberId] = useState(null);

  const groupMembers = useMemo(
    () => data.students.filter((s) => s.groupIds.includes(leadGroupId)),
    [data.students, leadGroupId]
  );

  const groupSkills = useMemo(
    () => data.skills.filter((s) => s.groupId === leadGroupId),
    [data.skills, leadGroupId]
  );

  const groupJobs = useMemo(() => {
    const q = jobSearch.trim().toLowerCase();
    return data.jobs
      .filter((j) => j.groupId === leadGroupId)
      .filter((j) => {
        if (!q) return true;
        return (
          j.title.toLowerCase().includes(q) ||
          j.company.toLowerCase().includes(q) ||
          j.skills.some((s) => s.toLowerCase().includes(q))
        );
      });
  }, [data.jobs, leadGroupId, jobSearch]);

  const groupTasks = useMemo(
    () => data.tasks.filter((t) => t.groupId === leadGroupId),
    [data.tasks, leadGroupId]
  );

  const groupSubmissions = useMemo(
    () => data.submissions.filter((s) => s.groupId === leadGroupId),
    [data.submissions, leadGroupId]
  );

  const completedSubmissionsCount = groupSubmissions.filter((s) =>
    ['Completed', 'Approved', 'Submitted'].includes(s.status)
  ).length;
  const totalTaskSlots = groupTasks.length * groupMembers.length;
  const pendingTasksCount = Math.max(0, totalTaskSlots - completedSubmissionsCount);

  const groupTalks = useMemo(
    () => data.talks.filter((t) => t.groupId === leadGroupId),
    [data.talks, leadGroupId]
  );

  const pendingTalksCount = groupTalks.filter((t) => t.status === 'Pending').length;

  const groupMeetups = useMemo(
    () => data.meetups.filter((m) => m.groupId === leadGroupId),
    [data.meetups, leadGroupId]
  );

  const groupWikiProposals = useMemo(
    () => data.wikiProposals.filter((w) => w.groupId === leadGroupId),
    [data.wikiProposals, leadGroupId]
  );

  const pendingWikisCount = groupWikiProposals.filter(
    (w) => w.status === 'pending'
  ).length;

  const liveWiki = data.wikis[leadGroupId] || {
    revision: 'rev-1',
    guidelines: [],
  };

  const sortedTalks = useMemo(() => {
    const order = {
      Pending: 0,
      'Lead approved': 1,
      Scheduled: 1,
      Rejected: 2,
      Completed: 3,
    };
    return [...groupTalks].sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9));
  }, [groupTalks]);

  const sortedWikis = useMemo(() => {
    const order = { pending: 0, rejected: 1, approved: 2 };
    return [...groupWikiProposals].sort(
      (a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9)
    );
  }, [groupWikiProposals]);

  const inactiveMember = groupMembers.find((m) => (m.lastActiveDaysAgo || 0) >= 14);
  const selectedTask = groupTasks.find((t) => t.id === selectedTaskId) || null;
  const selectedMember = groupMembers.find((m) => m.id === selectedMemberId) || null;

  const openJobModal = (job = null) => {
    if (job) {
      setEditingJobId(job.id);
      setJobForm({
        title: job.title,
        company: job.company,
        location: job.location,
        type: job.type,
        link: job.link,
        description: job.description,
        skillsText: job.skills.join(', '),
      });
    } else {
      setEditingJobId(null);
      setJobForm({
        title: '',
        company: '',
        location: '',
        type: 'Internship',
        link: 'https://',
        description: '',
        skillsText: '',
      });
    }
    setJobModalOpen(true);
  };

  const navItems = [
    { id: 'dashboard', label: 'Lead Dashboard', icon: 'dashboard' },
    { id: 'jobs', label: 'Jobs', icon: 'work' },
    { id: 'skills', label: 'Skills Catalog', icon: 'auto_stories' },
    { id: 'tasks', label: 'Tasks', icon: 'assignment_turned_in' },
    { id: 'meetups', label: 'Meetups & Talks', icon: 'event_note' },
    { id: 'progress', label: 'Team Progress', icon: 'monitoring' },
    { id: 'wiki', label: 'Wiki', icon: 'menu_book' },
  ];

  const navContent = (
    <div
      className="flex flex-col h-full border-r"
      style={{
        background: leadTheme.sidebarBg,
        borderColor: leadTheme.border,
      }}
    >
      <div
        className="p-4 border-b flex items-center justify-between gap-2"
        style={{ borderColor: leadTheme.border }}
      >
        <div className="flex items-center gap-2.5">
          <span
            className="h-9 w-9 rounded-xl flex items-center justify-center shadow-sm"
            style={{ background: leadTheme.gradient, color: leadTheme.onPrimary || '#FFFFFF' }}
          >
            <MaterialIcon name="track_changes" className="text-[20px]" />
          </span>
          <div>
            <span className="font-display font-bold text-sm text-on-surface block">
              g2r2 folks
            </span>
            <span
              className="text-[10px] font-bold tracking-wider uppercase"
              style={{ color: leadTheme.dark }}
            >
              LEAD SPACE
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1 rounded-lg text-on-surface-variant"
          aria-label="Close navigation"
        >
          <MaterialIcon name="close" />
        </button>
      </div>

      <div className="p-3 flex-1 space-y-1">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              if (item.id === 'wiki') {
                navigateWiki('/wiki');
              } else {
                setLeadPage(item.id);
              }
              setSelectedTaskId(null);
              setMobileNavOpen(false);
            }}
            style={
              leadPage === item.id
                ? { background: leadTheme.gradient, color: leadTheme.onPrimary || '#FFFFFF' }
                : undefined
            }
            className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-semibold transition ${
              leadPage === item.id
                ? 'shadow-sm'
                : 'text-on-surface-variant hover:bg-white/70 hover:text-on-surface'
            }`}
          >
            <MaterialIcon name={item.icon} className="text-[19px]" />
            {item.label}
          </button>
        ))}

        <div
          className="pt-4 mt-4 border-t px-2"
          style={{ borderColor: leadTheme.border }}
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-outline block mb-1.5">
            MANAGED GROUP
          </span>
          <div
            className="rounded-lg border px-3 py-2 text-xs font-semibold"
            style={{
              background: leadTheme.cardBg,
              borderColor: leadTheme.cardBorder,
              color: leadTheme.text,
            }}
          >
            {leadGroup?.name}
          </div>
        </div>
      </div>

      <div
        className="p-3 border-t space-y-2.5"
        style={{ borderColor: leadTheme.border }}
      >
        <div className="flex items-center gap-2.5 px-2 py-1.5">
          <div
            className="h-9 w-9 rounded-full text-xs font-bold flex items-center justify-center shrink-0"
            style={{ background: leadTheme.gradient, color: leadTheme.onPrimary || '#FFFFFF' }}
          >
            {(leadGroup?.leadName || 'TL')
              .split(/\s+/)
              .map((p) => p[0] || '')
              .join('')
              .slice(0, 2)
              .toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-on-surface truncate">
              {profile?.full_name || leadGroup?.leadName || 'Team Lead'}
            </p>
            <p className="text-[11px] text-on-surface-variant truncate">
              Team Lead · {leadGroup?.name || 'Cohort'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={signOut}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-error hover:bg-error-container/50 transition"
        >
          <MaterialIcon name="logout" className="text-[16px]" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div
      className="min-h-[100dvh] flex transition-colors"
      style={{ backgroundColor: leadTheme.pageBg }}
    >
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {navContent}
      </aside>

      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-primary/40"
          onClick={() => setMobileNavOpen(false)}
        >
          <div className="w-64 h-full" onClick={(e) => e.stopPropagation()}>
            {navContent}
          </div>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header
          className="lg:hidden sticky top-0 z-20 backdrop-blur border-b px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3"
          style={{
            backgroundColor: leadTheme.soft,
            borderColor: leadTheme.border,
          }}
        >
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 rounded-lg border bg-white text-on-surface"
              style={{ borderColor: leadTheme.border }}
              aria-label="Open menu"
            >
              <MaterialIcon name="menu" />
            </button>
            <span
              className="lg:hidden font-display font-bold text-sm"
              style={{ color: leadTheme.dark }}
            >
              {leadGroup?.name || 'Lead Space'}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8 lg:pb-8 max-w-6xl w-full mx-auto space-y-6">
          {/* SCREEN 3A: LEAD DASHBOARD */}
          {leadPage === 'dashboard' && (
            <div className="space-y-6 animate-surface-enter">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h1 className="font-headline text-2xl sm:text-3xl font-bold text-on-surface">
                    Lead Dashboard
                  </h1>
                  <p className="text-sm text-on-surface-variant mt-1">
                    {leadGroup?.name} · A calm view of how your team is doing
                  </p>
                </div>
                <div className="flex items-center gap-2 relative">
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setNotifOpen((o) => !o)}
                      className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg bg-surface-bright border border-outline-variant text-xs font-semibold text-on-surface hover:bg-surface-container-low transition"
                    >
                      <MaterialIcon name="notifications" className="text-[18px]" />
                      <span className="hidden sm:inline">Notifications</span>
                      {unreadNotifCount > 0 && (
                        <span className="h-5 min-w-[20px] px-1.5 rounded-full bg-brand-orange text-white text-[11px] font-bold inline-flex items-center justify-center tabular-nums">
                          {unreadNotifCount}
                        </span>
                      )}
                    </button>

                    {notifOpen && (
                      <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl bg-surface-bright border border-outline-variant shadow-xl p-4 z-30">
                        <div className="flex items-center justify-between pb-2.5 border-b border-outline-variant">
                          <span className="font-headline text-sm font-semibold text-on-surface">
                            Notifications
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              markAllNotificationsRead(visibleNotifications.map((n) => n.id))
                            }
                            className="text-xs font-semibold text-primary hover:underline"
                          >
                            Mark all read
                          </button>
                        </div>
                        <div className="divide-y divide-outline-variant max-h-64 overflow-y-auto">
                          {visibleNotifications.length === 0 ? (
                            <p className="py-4 text-center text-xs text-on-surface-variant">
                              No notifications for your team or Global Wiki yet.
                            </p>
                          ) : (
                            visibleNotifications.map((n) => {
                              const isWikiGlobal = n.scope === 'global' || (!n.scope && !n.groupId);
                              return (
                                <div key={n.id} className={`py-2.5 flex gap-2.5 ${n.read ? 'opacity-65' : ''}`}>
                                  <span className="h-7 w-7 rounded-lg bg-accent-cyan-soft text-primary flex items-center justify-center shrink-0">
                                    <MaterialIcon name={n.icon || 'notifications'} className="text-[16px]" />
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <p className="text-xs font-semibold text-on-surface">{n.title}</p>
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                                          isWikiGlobal
                                            ? 'bg-purple-100 text-purple-800'
                                            : 'bg-slate-100 text-slate-700'
                                        }`}
                                      >
                                        {isWikiGlobal ? 'Global Wiki' : n.teamName || leadGroup?.name || 'Team'}
                                      </span>
                                    </div>
                                    <p className="text-xs text-on-surface-variant mt-0.5">{n.body}</p>
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setLeadPage('tasks');
                      setCreateTaskOpen(true);
                    }}
                    style={{ backgroundColor: leadTheme.primary, color: leadTheme.onPrimary || '#FFFFFF' }}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-sm font-semibold hover:opacity-90 transition"
                  >
                    <MaterialIcon name="add" className="text-[18px]" />
                    New Task
                  </button>
                </div>
              </div>

              {/* Greeting Card */}
              <div
                className="rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4"
                style={{
                  background: leadTheme.gradient,
                  color: leadTheme.onPrimary || '#FFFFFF',
                }}
              >
                <div className="space-y-1.5 max-w-xl">
                  <h2 className="font-headline text-xl font-bold">
                    Your team is making steady progress
                  </h2>
                  <p className="text-sm opacity-90">
                    {groupMembers.length} active members in {leadGroup?.name}. Take a look
                    at what needs a gentle check-in today.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLeadPage('progress')}
                  className="px-4 py-2.5 rounded-lg bg-white text-primary text-xs font-bold hover:bg-accent-cyan-soft transition shrink-0"
                >
                  View Team Progress →
                </button>
              </div>

              {/* Summary Cards */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div
                  className="lg:col-span-8 rounded-2xl border p-5 space-y-4 shadow-subtle"
                  style={{
                    background: leadTheme.cardBg,
                    borderColor: leadTheme.cardBorder,
                  }}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="h-9 w-9 rounded-xl flex items-center justify-center"
                      style={{ background: leadTheme.gradient, color: leadTheme.onPrimary || '#FFFFFF' }}
                    >
                      <MaterialIcon name="fact_check" />
                    </span>
                    <h3 className="font-headline text-base font-bold" style={{ color: leadTheme.dark }}>
                      Team Overview
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <button
                      type="button"
                      onClick={() => setLeadPage('tasks')}
                      className="text-left rounded-xl border border-outline-variant bg-surface p-4 hover:border-primary/40 transition"
                    >
                      <span className="font-mono text-2xl font-bold text-on-surface tabular-nums block">
                        {completedSubmissionsCount} / {totalTaskSlots}
                      </span>
                      <span className="text-xs font-semibold text-on-surface-variant">
                        Tasks Completed ({pendingTasksCount} Pending)
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setLeadMeetupsTab('talks');
                        setLeadPage('meetups');
                      }}
                      className="text-left rounded-xl border border-outline-variant bg-surface p-4 hover:border-primary/40 transition"
                    >
                      <span className="font-mono text-2xl font-bold text-on-surface tabular-nums block">
                        {pendingTalksCount}
                      </span>
                      <span className="text-xs font-semibold text-on-surface-variant">
                        {pendingTalksCount} Talk Requests
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setLeadPage('wiki')}
                      className="text-left rounded-xl border border-outline-variant bg-surface p-4 hover:border-primary/40 transition"
                    >
                      <span className="font-mono text-2xl font-bold text-on-surface tabular-nums block">
                        {(data.wikiPosts || []).length}
                      </span>
                      <span className="text-xs font-semibold text-on-surface-variant">
                        Global Wiki Posts
                      </span>
                    </button>
                  </div>
                </div>

                <div
                  className="lg:col-span-4 rounded-2xl border p-5 flex flex-col justify-between gap-4 shadow-subtle"
                  style={{
                    background: leadTheme.cardBg,
                    borderColor: leadTheme.cardBorder,
                  }}
                >
                  <div className="space-y-2">
                    <span
                      className="h-9 w-9 rounded-xl flex items-center justify-center"
                      style={{ background: leadTheme.gradient, color: leadTheme.onPrimary || '#FFFFFF' }}
                    >
                      <MaterialIcon name="auto_stories" />
                    </span>
                    <h3 className="font-headline text-base font-bold" style={{ color: leadTheme.dark }}>
                      Skills Catalog
                    </h3>
                    <p className="text-xs text-on-surface-variant tabular-nums">
                      {groupSkills.length} active skills in your group catalog
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLeadPage('skills')}
                    className="text-left text-xs font-bold hover:underline"
                    style={{ color: leadTheme.primary }}
                  >
                    Open Skills Catalog →
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* SCREEN 3B: JOBS */}
          {leadPage === 'jobs' && (
            <div className="space-y-6 animate-surface-enter">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h1 className="font-headline text-2xl sm:text-3xl font-bold text-on-surface">
                    Jobs &amp; Trending Roles
                  </h1>
                  <p className="text-sm text-on-surface-variant mt-1">
                    Active posts automatically feed the student &apos;Trending in your
                    field&apos; panel
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openJobModal()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-primary text-on-primary text-sm font-semibold"
                >
                  <MaterialIcon name="add" className="text-[18px]" />
                  Add Job Post
                </button>
              </div>

              <div className="relative max-w-md">
                <MaterialIcon
                  name="search"
                  className="text-[18px] text-outline absolute left-3 top-1/2 -translate-y-1/2"
                />
                <input
                  type="search"
                  value={jobSearch}
                  onChange={(e) => setJobSearch(e.target.value)}
                  placeholder="Search title, company, or skill..."
                  className="w-full rounded-lg border border-outline-variant bg-surface-bright pl-9 pr-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {groupJobs.map((job) => (
                  <div
                    key={job.id}
                    className="rounded-2xl bg-surface-bright border border-outline-variant p-5 shadow-subtle flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h2 className="font-headline text-base font-bold text-on-surface">
                            {job.title}
                          </h2>
                          <p className="text-xs text-on-surface-variant mt-0.5">
                            {job.company} · {job.location}
                          </p>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-surface-container-low text-on-surface-variant">
                          {job.type}
                        </span>
                      </div>
                      <p className="text-xs text-on-surface-variant leading-relaxed">
                        {job.description}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {job.skills.map((sk) => (
                          <span
                            key={sk}
                            className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-accent-cyan-soft text-primary"
                          >
                            {sk}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-outline-variant flex items-center justify-between gap-2">
                      <a
                        href={job.link}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-semibold text-primary hover:underline"
                      >
                        Apply link →
                      </a>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => openJobModal(job)}
                          className="text-xs font-semibold text-on-surface-variant hover:text-primary"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteJobId(job.id)}
                          className="text-xs font-semibold text-error hover:underline"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SCREEN 3C: SKILLS CATALOG */}
          {leadPage === 'skills' && (
            <div className="space-y-6 animate-surface-enter">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h1 className="font-headline text-2xl sm:text-3xl font-bold text-on-surface">
                    Skills Catalog
                  </h1>
                  <p className="text-sm text-on-surface-variant mt-1">
                    Manage skills tracked across your group
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAddSkillOpen((o) => !o)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-primary text-on-primary text-sm font-semibold"
                >
                  <MaterialIcon name="add" className="text-[18px]" />
                  Add Skill
                </button>
              </div>

              {addSkillOpen && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!skillForm.name.trim()) return;
                    addSkill(skillForm);
                    setSkillForm({ name: '', category: '', description: '' });
                    setAddSkillOpen(false);
                  }}
                  className="rounded-2xl bg-surface-bright border border-outline-variant p-5 space-y-3 animate-surface-enter"
                >
                  <h2 className="font-headline text-base font-bold text-on-surface">
                    Add New Skill
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      value={skillForm.name}
                      onChange={(e) =>
                        setSkillForm((p) => ({ ...p, name: e.target.value }))
                      }
                      placeholder="Skill name"
                      className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
                    />
                    <input
                      type="text"
                      value={skillForm.category}
                      onChange={(e) =>
                        setSkillForm((p) => ({ ...p, category: e.target.value }))
                      }
                      placeholder="Category (e.g., Frontend)"
                      className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
                    />
                  </div>
                  <input
                    type="text"
                    value={skillForm.description}
                    onChange={(e) =>
                      setSkillForm((p) => ({ ...p, description: e.target.value }))
                    }
                    placeholder="Short description"
                    className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setAddSkillOpen(false)}
                      className="px-3.5 py-1.5 rounded-lg border border-outline-variant text-xs font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold"
                    >
                      Save Skill
                    </button>
                  </div>
                </form>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {groupSkills.map((sk) => (
                  <div
                    key={sk.id}
                    className="rounded-2xl bg-surface-bright border border-outline-variant p-5 space-y-3 shadow-subtle"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-outline">
                          {sk.category}
                        </span>
                        {renamingSkillId === sk.id ? (
                          <div className="flex gap-2 mt-1">
                            <input
                              type="text"
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              className="rounded-lg border border-outline-variant bg-surface px-2.5 py-1 text-sm"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                renameSkill(sk.id, renameDraft);
                                setRenamingSkillId(null);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-primary text-on-primary text-xs font-semibold"
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          <h2 className="font-headline text-base font-bold text-on-surface mt-0.5">
                            {sk.name}
                          </h2>
                        )}
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-success-container text-on-success-container">
                        {sk.status}
                      </span>
                    </div>

                    <p className="text-xs text-on-surface-variant">{sk.description}</p>

                    <div className="pt-2 border-t border-outline-variant flex items-center justify-between gap-2">
                      <span className="text-[11px] text-outline truncate">
                        Recent updates: {sk.history?.[0] || 'Active'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingSkillId(sk.id);
                          setRenameDraft(sk.name);
                        }}
                        className="text-xs font-semibold text-primary hover:underline shrink-0"
                      >
                        Rename
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SCREEN 3D: TASKS & EVIDENCE */}
          {leadPage === 'tasks' && (
            <div className="space-y-6 animate-surface-enter">
              {!selectedTask ? (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h1 className="font-headline text-2xl sm:text-3xl font-bold text-on-surface">
                        Tasks
                      </h1>
                      <p className="text-sm text-on-surface-variant mt-1">
                        Click any task card to view member work
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCreateTaskOpen((o) => !o)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-primary text-on-primary text-sm font-semibold"
                    >
                      <MaterialIcon name="add_task" className="text-[18px]" />
                      Create Task / Test
                    </button>
                  </div>

                  {createTaskOpen && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!taskForm.title.trim()) return;
                        createTask(taskForm);
                        setTaskForm({
                          title: '',
                          type: 'Task',
                          dueDate: '2026-12-20',
                          instructions: '',
                          linkedSkills: [],
                          requireEvidence: true,
                        });
                        setCreateTaskOpen(false);
                      }}
                      className="rounded-2xl bg-surface-bright border border-outline-variant p-5 space-y-3.5 animate-surface-enter"
                    >
                      <h2 className="font-headline text-base font-bold text-on-surface">
                        New Task or Test
                      </h2>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input
                          type="text"
                          required
                          value={taskForm.title}
                          onChange={(e) =>
                            setTaskForm((p) => ({ ...p, title: e.target.value }))
                          }
                          placeholder="Title"
                          className="sm:col-span-1 rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
                        />
                        <select
                          value={taskForm.type}
                          onChange={(e) =>
                            setTaskForm((p) => ({ ...p, type: e.target.value }))
                          }
                          className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
                        >
                          <option value="Task">Task</option>
                          <option value="Test">Test</option>
                        </select>
                        <input
                          type="date"
                          required
                          value={taskForm.dueDate}
                          onChange={(e) =>
                            setTaskForm((p) => ({ ...p, dueDate: e.target.value }))
                          }
                          className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
                        />
                      </div>
                      <textarea
                        rows={3}
                        required
                        value={taskForm.instructions}
                        onChange={(e) =>
                          setTaskForm((p) => ({ ...p, instructions: e.target.value }))
                        }
                        placeholder="Instructions for members..."
                        className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
                      />
                      <div>
                        <span className="block text-xs font-semibold text-on-surface mb-1.5">
                          Linked Skills
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {groupSkills.map((sk) => {
                            const checked = taskForm.linkedSkills.includes(sk.name);
                            return (
                              <button
                                key={sk.id}
                                type="button"
                                onClick={() =>
                                  setTaskForm((p) => ({
                                    ...p,
                                    linkedSkills: checked
                                      ? p.linkedSkills.filter((x) => x !== sk.name)
                                      : [...p.linkedSkills, sk.name],
                                  }))
                                }
                                className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition ${
                                  checked
                                    ? 'bg-primary text-on-primary border-primary'
                                    : 'bg-surface border-outline-variant text-on-surface-variant'
                                }`}
                              >
                                {sk.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-on-surface">
                        <input
                          type="checkbox"
                          checked={taskForm.requireEvidence}
                          onChange={(e) =>
                            setTaskForm((p) => ({
                              ...p,
                              requireEvidence: e.target.checked,
                            }))
                          }
                        />
                        Require link or screenshot evidence
                      </label>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setCreateTaskOpen(false)}
                          className="px-3.5 py-2 rounded-lg border border-outline-variant text-xs font-semibold"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold"
                        >
                          Publish Task
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {groupTasks.map((task) => {
                      const subs = groupSubmissions.filter((s) => s.taskId === task.id);
                      const completedCount = subs.filter((s) =>
                        ['Completed', 'Approved', 'Submitted'].includes(s.status)
                      ).length;
                      const pendingCount = Math.max(0, groupMembers.length - completedCount);
                      return (
                        <button
                          key={task.id}
                          type="button"
                          onClick={() => setSelectedTaskId(task.id)}
                          className="text-left rounded-2xl bg-surface-bright border border-outline-variant p-5 shadow-subtle hover:border-primary/40 transition flex flex-col justify-between gap-4"
                        >
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                                  task.type === 'Test'
                                    ? 'bg-secondary-container text-on-secondary-container'
                                    : 'bg-accent-cyan-soft text-primary'
                                }`}
                              >
                                {task.type}
                              </span>
                              <span className="text-xs font-mono text-on-surface-variant tabular-nums">
                                Due {task.dueDate}
                              </span>
                            </div>
                            <h2 className="font-headline text-base font-bold text-on-surface">
                              {task.title}
                            </h2>
                            <p className="text-xs text-on-surface-variant line-clamp-2">
                              {task.instructions}
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {task.linkedSkills.map((sk) => (
                                <span
                                  key={sk}
                                  className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-surface-container-low text-on-surface-variant"
                                >
                                  {sk}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div className="pt-3 border-t border-outline-variant flex items-center justify-between text-xs">
                            <span className="text-on-surface-variant font-mono tabular-nums">
                              {completedCount} completed · {pendingCount} pending
                            </span>
                            <span className="font-semibold text-primary">
                              View progress →
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                /* TASK DETAIL VIEW */
                <div className="space-y-5 animate-surface-enter">
                  <button
                    type="button"
                    onClick={() => setSelectedTaskId(null)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    ← Back to Tasks
                  </button>

                  <div className="rounded-2xl bg-surface-bright border border-outline-variant p-5 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-accent-cyan-soft text-primary">
                        {selectedTask.type}
                      </span>
                      <span className="text-xs font-mono text-outline tabular-nums">
                        Due {selectedTask.dueDate}
                      </span>
                    </div>
                    <h1 className="font-headline text-xl font-bold text-on-surface">
                      {selectedTask.title}
                    </h1>
                    <p className="text-sm text-on-surface-variant">
                      {selectedTask.instructions}
                    </p>
                  </div>

                  {(() => {
                    const subs = groupSubmissions.filter(
                      (s) => s.taskId === selectedTask.id
                    );
                    const completedIds = new Set(subs.map((s) => s.studentId));
                    const pendingMembers = groupMembers.filter(
                      (m) => !completedIds.has(m.id)
                    );
                    return (
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h2 className="font-headline text-base font-bold text-on-surface tabular-nums">
                            Member Status
                          </h2>
                          <div className="flex items-center gap-2 text-xs font-semibold tabular-nums">
                            <span className="px-2.5 py-1 rounded-full bg-success-container text-on-success-container">
                              {subs.length} Completed
                            </span>
                            <span className="px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container">
                              {pendingMembers.length} Pending
                            </span>
                          </div>
                        </div>

                        {subs.length === 0 ? (
                          <div className="rounded-xl bg-surface-bright border border-outline-variant p-6 text-sm text-on-surface-variant">
                            No members have completed this task yet.
                          </div>
                        ) : (
                          subs.map((sub) => (
                            <div
                              key={sub.id}
                              className="rounded-2xl bg-surface-bright border border-outline-variant p-5 space-y-3 shadow-subtle"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5">
                                  <span className="h-9 w-9 rounded-full bg-primary text-white text-xs font-bold flex items-center justify-center">
                                    {sub.studentInitials}
                                  </span>
                                  <div>
                                    <p className="text-sm font-bold text-on-surface">
                                      {sub.studentName}{' '}
                                      <span className="font-mono text-xs text-outline font-normal">
                                        {sub.version}
                                      </span>
                                    </p>
                                    <p className="text-xs text-outline font-mono tabular-nums">
                                      Completed {sub.submittedAt}
                                    </p>
                                  </div>
                                </div>
                                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-success-container text-on-success-container">
                                  Completed
                                </span>
                              </div>

                              {sub.notes && (
                                <p className="text-xs text-on-surface-variant">{sub.notes}</p>
                              )}

                              <div className="flex flex-wrap items-center gap-2">
                                {sub.link && (
                                  <a
                                    href={sub.link}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-accent-cyan-soft text-primary text-xs font-semibold hover:underline"
                                  >
                                    <MaterialIcon name="link" className="text-[15px]" />
                                    {sub.link}
                                  </a>
                                )}
                                {sub.images?.map((img, i) => (
                                  <span
                                    key={i}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface-container-low text-xs text-on-surface font-mono"
                                  >
                                    <MaterialIcon name="image" className="text-[14px]" />
                                    {img.name} ({img.sizeKb} KB)
                                  </span>
                                ))}
                              </div>
                            </div>
                          ))
                        )}

                        {pendingMembers.length > 0 && (
                          <div className="rounded-2xl bg-surface-bright border border-outline-variant p-4 space-y-2">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                              Pending Members ({pendingMembers.length})
                            </h3>
                            <div className="flex flex-wrap gap-2">
                              {pendingMembers.map((m) => (
                                <span
                                  key={m.id}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-warning-container/60 text-on-warning-container text-xs font-semibold"
                                >
                                  {m.name}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          )}

          {/* SCREEN 3E: MEETUPS & TALKS */}
          {leadPage === 'meetups' && (
            <div className="space-y-6 animate-surface-enter">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h1 className="font-headline text-2xl sm:text-3xl font-bold text-on-surface">
                    Meetups &amp; Talks
                  </h1>
                  <p className="text-sm text-on-surface-variant mt-1">
                    Manage group meetups on the calendar and approve talk requests for Admin
                  </p>
                </div>

                {leadMeetupsTab === 'meetups' && (
                  <button
                    type="button"
                    onClick={() => setNewMeetupOpen((o) => !o)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-primary text-on-primary text-sm font-semibold"
                  >
                    <MaterialIcon name="add" className="text-[18px]" />
                    New Meetup
                  </button>
                )}
                {leadMeetupsTab === 'talks' && (
                  <button
                    type="button"
                    onClick={() => setNewTalkOpen((o) => !o)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-primary text-on-primary text-sm font-semibold"
                  >
                    <MaterialIcon name="add" className="text-[18px]" />
                    New Talk
                  </button>
                )}
              </div>

              {/* 2 Segmented Tabs */}
              <div className="inline-flex flex-wrap max-w-full rounded-xl bg-surface-container-low p-1 border border-outline-variant gap-1">
                {[
                  { id: 'meetups', label: 'Meetups' },
                  { id: 'talks', label: `Talk Requests (${pendingTalksCount})` },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setLeadMeetupsTab(t.id)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                      leadMeetupsTab === t.id
                        ? 'bg-primary text-on-primary shadow-sm'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {leadMeetupsTab === 'meetups' && (
                <div className="space-y-5">
                  {newMeetupOpen && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!meetupForm.title.trim()) return;
                        scheduleMeetup(meetupForm);
                        setMeetupForm({
                          title: '',
                          location: '',
                          date: '2026-12-16',
                          time: '05:00 PM',
                          meetingLink: '',
                        });
                        setNewMeetupOpen(false);
                      }}
                      className="rounded-2xl bg-surface-bright border border-outline-variant p-5 space-y-3 animate-surface-enter"
                    >
                      <h2 className="font-headline text-base font-bold text-on-surface">
                        Schedule Group Meetup
                      </h2>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          required
                          value={meetupForm.title}
                          onChange={(e) =>
                            setMeetupForm((p) => ({ ...p, title: e.target.value }))
                          }
                          placeholder="Title"
                          className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
                        />
                        <input
                          type="text"
                          required
                          value={meetupForm.location}
                          onChange={(e) =>
                            setMeetupForm((p) => ({ ...p, location: e.target.value }))
                          }
                          placeholder="Location (e.g., Google Meet Room A)"
                          className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
                        />
                        <input
                          type="date"
                          required
                          value={meetupForm.date}
                          onChange={(e) =>
                            setMeetupForm((p) => ({ ...p, date: e.target.value }))
                          }
                          className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
                        />
                        <input
                          type="text"
                          required
                          value={meetupForm.time}
                          onChange={(e) =>
                            setMeetupForm((p) => ({ ...p, time: e.target.value }))
                          }
                          placeholder="Time (e.g., 05:00 PM)"
                          className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
                        />
                      </div>
                      <input
                        type="url"
                        value={meetupForm.meetingLink}
                        onChange={(e) =>
                          setMeetupForm((p) => ({ ...p, meetingLink: e.target.value }))
                        }
                        placeholder="Optional Meeting Link (https://meet.google.com/...)"
                        className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setNewMeetupOpen(false)}
                          className="px-3.5 py-1.5 rounded-lg border border-outline-variant text-xs font-semibold"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="px-4 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold"
                        >
                          Schedule Meetup
                        </button>
                      </div>
                    </form>
                  )}

                  <GroupCalendar
                    meetups={groupMeetups}
                    talks={groupTalks}
                    isLead
                    onCopyLink={(url) => {
                      navigator.clipboard?.writeText(url).catch(() => {});
                      showToast('Meeting link copied.');
                    }}
                    onAddMeetupForDate={(dateStr) => {
                      setMeetupForm((p) => ({ ...p, date: dateStr }));
                      setNewMeetupOpen(true);
                    }}
                    onUpdateMeetup={updateMeetup}
                    onCancelMeetup={cancelMeetup}
                  />
                </div>
              )}

              {leadMeetupsTab === 'talks' && (
                <div className="space-y-4">
                  {newTalkOpen && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!talkForm.topic.trim()) return;
                        createLeadTalk(talkForm);
                        setTalkForm({
                          topic: '',
                          preferredSpeaker: '',
                          reason: '',
                          proposedDate: '2026-12-19',
                        });
                        setNewTalkOpen(false);
                      }}
                      className="rounded-2xl bg-surface-bright border border-outline-variant p-5 space-y-3 animate-surface-enter"
                    >
                      <h2 className="font-headline text-base font-bold text-on-surface">
                        Add New Talk
                      </h2>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input
                          type="text"
                          required
                          value={talkForm.topic}
                          onChange={(e) =>
                            setTalkForm((p) => ({ ...p, topic: e.target.value }))
                          }
                          placeholder="Talk topic"
                          className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
                        />
                        <input
                          type="text"
                          value={talkForm.preferredSpeaker}
                          onChange={(e) =>
                            setTalkForm((p) => ({
                              ...p,
                              preferredSpeaker: e.target.value,
                            }))
                          }
                          placeholder="Speaker"
                          className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
                        />
                        <input
                          type="date"
                          required
                          value={talkForm.proposedDate}
                          onChange={(e) =>
                            setTalkForm((p) => ({ ...p, proposedDate: e.target.value }))
                          }
                          className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
                        />
                      </div>
                      <textarea
                        rows={2}
                        required
                        value={talkForm.reason}
                        onChange={(e) =>
                          setTalkForm((p) => ({ ...p, reason: e.target.value }))
                        }
                        placeholder="Why this talk helps the cohort..."
                        className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setNewTalkOpen(false)}
                          className="px-3.5 py-1.5 rounded-lg border border-outline-variant text-xs font-semibold"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="px-4 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold"
                        >
                          Send to Admin
                        </button>
                      </div>
                    </form>
                  )}

                  {sortedTalks.map((t) => {
                    const isPending = t.status === 'Pending';
                    const talkDate = talkReviewDates[t.id] || t.proposedDate || '2026-12-17';
                    const talkNote = talkReviewNotes[t.id] ?? t.leadNote ?? '';
                    return (
                      <div
                        key={t.id}
                        className="rounded-2xl bg-surface-bright border border-outline-variant p-5 space-y-3 shadow-subtle"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                                t.status === 'Pending'
                                  ? 'bg-warning-container text-on-warning-container'
                                  : t.status === 'Scheduled' || t.status === 'Completed'
                                  ? 'bg-success-container text-on-success-container'
                                  : t.status === 'Lead approved'
                                  ? 'bg-accent-cyan-soft text-primary'
                                  : 'bg-error-container text-on-error-container'
                              }`}
                            >
                              {t.status}
                            </span>
                            <span className="text-xs font-mono text-outline tabular-nums">
                              {t.votes.length} votes
                            </span>
                          </div>
                          <span className="text-xs text-outline">
                            Requested by {t.requesterName} · Speaker: {t.preferredSpeaker}
                          </span>
                        </div>

                        <h3 className="font-headline text-base font-bold text-on-surface">
                          {t.topic}
                        </h3>
                        <p className="text-xs text-on-surface-variant">{t.reason}</p>

                        {isPending && (
                          <div className="pt-2 border-t border-outline-variant grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
                            <div className="md:col-span-3">
                              <label className="block text-[10px] font-semibold uppercase text-outline mb-0.5">
                                Talk Date *
                              </label>
                              <input
                                type="date"
                                required
                                value={talkDate}
                                onChange={(e) =>
                                  setTalkReviewDates((p) => ({
                                    ...p,
                                    [t.id]: e.target.value,
                                  }))
                                }
                                className="w-full rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-xs"
                              />
                            </div>
                            <div className="md:col-span-5">
                              <label className="block text-[10px] font-semibold uppercase text-outline mb-0.5">
                                Note for Admin
                              </label>
                              <input
                                type="text"
                                value={talkNote}
                                onChange={(e) =>
                                  setTalkReviewNotes((p) => ({
                                    ...p,
                                    [t.id]: e.target.value,
                                  }))
                                }
                                placeholder="Optional note for Admin..."
                                className="w-full rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-xs"
                              />
                            </div>
                            <div className="md:col-span-4 flex flex-wrap justify-end gap-2 md:pt-4">
                              <button
                                type="button"
                                onClick={() =>
                                  reviewTalkRequest(t.id, 'reject', talkDate, talkNote)
                                }
                                className="px-3 py-1.5 rounded-lg border border-error text-error text-xs font-semibold"
                              >
                                Reject
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  reviewTalkRequest(t.id, 'approve', talkDate, talkNote)
                                }
                                className="px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold"
                              >
                                Approve &amp; Send to Admin
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SCREEN 3F: TEAM PROGRESS */}
          {leadPage === 'progress' && (
            <div className="space-y-6 animate-surface-enter">
              <div>
                <h1 className="font-headline text-2xl sm:text-3xl font-bold text-on-surface">
                  Team Progress
                </h1>
                <p className="text-sm text-on-surface-variant mt-1">
                  Click any member to view their activity counts and submitted tasks with
                  links or evidence files
                </p>
              </div>

              {inactiveMember && (
                <div className="rounded-xl border border-amber-300 bg-warning-container px-4 py-3 flex items-center gap-2.5 text-xs font-medium text-on-warning-container">
                  <MaterialIcon name="lightbulb" className="text-[19px]" />
                  <span>
                    Gentle check-in idea: <strong>{inactiveMember.name}</strong>{' '}
                    hasn&apos;t submitted in 2+ weeks. Send a friendly note or invite them
                    to the next meetup.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {groupMembers.map((mem) => {
                  const talksCount = groupTalks.filter(
                    (t) => t.requesterId === mem.id
                  ).length;
                  const wikiCount = groupWikiProposals.filter(
                    (w) => w.authorId === mem.id
                  ).length;
                  const tasksCount = groupSubmissions.filter(
                    (s) => s.studentId === mem.id
                  ).length;
                  return (
                    <button
                      key={mem.id}
                      type="button"
                      onClick={() => setSelectedMemberId(mem.id)}
                      className={`text-left rounded-2xl bg-surface-bright border p-5 shadow-subtle transition space-y-4 ${
                        selectedMemberId === mem.id
                          ? 'border-primary ring-2 ring-primary/15'
                          : 'border-outline-variant hover:border-primary/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <span className="h-10 w-10 rounded-full bg-primary text-white text-xs font-bold flex items-center justify-center">
                            {mem.initials}
                          </span>
                          <div>
                            <h2 className="font-headline text-sm font-bold text-on-surface">
                              {mem.name}
                            </h2>
                            <p className="text-xs text-on-surface-variant">
                              {mem.college}
                            </p>
                          </div>
                        </div>
                        <span className="text-xs font-semibold text-primary">View →</span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-3 border-t border-outline-variant text-center">
                        <div className="rounded-lg bg-surface p-2">
                          <span className="font-mono text-base font-bold text-on-surface tabular-nums block">
                            {talksCount}
                          </span>
                          <span className="text-[11px] text-outline">Talks</span>
                        </div>
                        <div className="rounded-lg bg-surface p-2">
                          <span className="font-mono text-base font-bold text-on-surface tabular-nums block">
                            {wikiCount}
                          </span>
                          <span className="text-[11px] text-outline">Wiki</span>
                        </div>
                        <div className="rounded-lg bg-surface p-2">
                          <span className="font-mono text-base font-bold text-on-surface tabular-nums block">
                            {tasksCount}
                          </span>
                          <span className="text-[11px] text-outline">Tasks</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedMember && (
                <div className="rounded-2xl bg-surface-bright border border-outline-variant p-5 space-y-4 animate-surface-enter shadow-subtle">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="h-10 w-10 rounded-full bg-primary text-white text-xs font-bold flex items-center justify-center">
                        {selectedMember.initials}
                      </span>
                      <div>
                        <h3 className="font-headline text-base font-bold text-on-surface">
                          {selectedMember.name}
                        </h3>
                        <p className="text-xs text-on-surface-variant">
                          {selectedMember.college}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedMemberId(null)}
                      className="px-3 py-1 rounded-lg border border-outline-variant text-xs font-semibold"
                    >
                      Close
                    </button>
                  </div>

                  {(() => {
                    const memSubs = groupSubmissions.filter(
                      (s) => s.studentId === selectedMember.id
                    );
                    const memTalks = groupTalks.filter(
                      (t) => t.requesterId === selectedMember.id
                    ).length;
                    const memWikis = groupWikiProposals.filter(
                      (w) => w.authorId === selectedMember.id
                    ).length;

                    return (
                      <>
                        <div className="grid grid-cols-3 gap-3">
                          <div className="rounded-xl bg-surface p-3 border border-outline-variant">
                            <span className="font-mono text-xl font-bold text-on-surface tabular-nums block">
                              {memTalks}
                            </span>
                            <span className="text-xs text-on-surface-variant">
                              Talk Requests
                            </span>
                          </div>
                          <div className="rounded-xl bg-surface p-3 border border-outline-variant">
                            <span className="font-mono text-xl font-bold text-on-surface tabular-nums block">
                              {memWikis}
                            </span>
                            <span className="text-xs text-on-surface-variant">
                              Wiki Proposals
                            </span>
                          </div>
                          <div className="rounded-xl bg-surface p-3 border border-outline-variant">
                            <span className="font-mono text-xl font-bold text-on-surface tabular-nums block">
                              {memSubs.length}
                            </span>
                            <span className="text-xs text-on-surface-variant">
                              Tasks Submitted
                            </span>
                          </div>
                        </div>

                        <div className="space-y-2.5">
                          <h4 className="font-headline text-sm font-bold text-on-surface">
                            Submitted Tasks
                          </h4>
                          {memSubs.length === 0 ? (
                            <p className="text-xs text-on-surface-variant">
                              No task submissions yet.
                            </p>
                          ) : (
                            memSubs.map((sub) => {
                              const taskObj = groupTasks.find((t) => t.id === sub.taskId);
                              return (
                                <div
                                  key={sub.id}
                                  className="rounded-xl border border-outline-variant bg-surface p-3.5 flex flex-wrap items-center justify-between gap-2"
                                >
                                  <div>
                                    <p className="text-sm font-semibold text-on-surface">
                                      {taskObj?.title || 'Assigned Task'}
                                    </p>
                                    <div className="flex flex-wrap items-center gap-2 mt-1">
                                      {sub.link && (
                                        <a
                                          href={sub.link}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="text-xs font-semibold text-primary hover:underline"
                                        >
                                          {sub.link}
                                        </a>
                                      )}
                                      {sub.images?.map((img, i) => (
                                        <span
                                          key={i}
                                          className="text-[11px] font-mono text-outline"
                                        >
                                          {img.name} ({img.sizeKb} KB)
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-success-container text-on-success-container">
                                    {['Completed', 'Approved', 'Submitted'].includes(sub.status)
                                      ? 'Completed'
                                      : sub.status}
                                  </span>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </>
                    );
                  })()}
                </div>
              )}
            </div>
          )}

          {/* SCREEN 3G: GLOBAL WIKI */}
          {leadPage === 'wiki' && <GlobalWikiSection currentActor={leadActor} />}
        </main>
      </div>

      {/* ADD / EDIT JOB MODAL */}
      <ModalWrapper
        open={jobModalOpen}
        onClose={() => setJobModalOpen(false)}
        title={editingJobId ? 'Edit Job Post' : 'Add Job Post'}
        subtitle="Skill tags automatically sync with your group Skills Catalog"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveJob(jobForm, editingJobId);
            setJobModalOpen(false);
          }}
          className="space-y-3"
        >
          <div>
            <label className="block text-xs font-semibold mb-1">Role Title</label>
            <input
              type="text"
              required
              value={jobForm.title}
              onChange={(e) => setJobForm((p) => ({ ...p, title: e.target.value }))}
              className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Company</label>
              <input
                type="text"
                required
                value={jobForm.company}
                onChange={(e) => setJobForm((p) => ({ ...p, company: e.target.value }))}
                className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Location</label>
              <input
                type="text"
                required
                value={jobForm.location}
                onChange={(e) => setJobForm((p) => ({ ...p, location: e.target.value }))}
                className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Type</label>
              <select
                value={jobForm.type}
                onChange={(e) => setJobForm((p) => ({ ...p, type: e.target.value }))}
                className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
              >
                <option value="Internship">Internship</option>
                <option value="Full-time">Full-time</option>
                <option value="Fellowship">Fellowship</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Application Link (https://)
              </label>
              <input
                type="url"
                required
                value={jobForm.link}
                onChange={(e) => setJobForm((p) => ({ ...p, link: e.target.value }))}
                className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Short Description</label>
            <textarea
              rows={2}
              required
              value={jobForm.description}
              onChange={(e) =>
                setJobForm((p) => ({ ...p, description: e.target.value }))
              }
              className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">
              Skill Tags (comma-separated)
            </label>
            <input
              type="text"
              required
              value={jobForm.skillsText}
              onChange={(e) =>
                setJobForm((p) => ({ ...p, skillsText: e.target.value }))
              }
              placeholder="React & TypeScript, GraphQL, Docker"
              className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setJobModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-outline-variant text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold"
            >
              Save Job Post
            </button>
          </div>
        </form>
      </ModalWrapper>

      {/* CONFIRM DELETE JOB MODAL */}
      <ModalWrapper
        open={Boolean(confirmDeleteJobId)}
        onClose={() => setConfirmDeleteJobId(null)}
        title="Delete Job Post"
        maxWidth="max-w-sm"
      >
        <p className="text-sm text-on-surface-variant">
          This will permanently remove the job post from both Lead Jobs and the student
          Trending Roles panel.
        </p>
        <div className="flex justify-end gap-2 mt-4">
          <button
            type="button"
            onClick={() => setConfirmDeleteJobId(null)}
            className="px-4 py-2 rounded-lg border border-outline-variant text-xs font-semibold"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              deleteJob(confirmDeleteJobId);
              setConfirmDeleteJobId(null);
            }}
            className="px-4 py-2 rounded-lg bg-error text-white text-xs font-semibold"
          >
            Delete
          </button>
        </div>
      </ModalWrapper>

      {/* FIRST-LOGIN PASSWORD CHANGE GATE */}
      <ModalWrapper
        open={mustChangePassword}
        onClose={() => {}}
        title="Set Your New Password"
        subtitle="First login detected. Replace your temporary password to access your Team Lead dashboard."
        maxWidth="max-w-md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (leadPassBusy) return;
            setLeadPassError('');
            if (newLeadPass.length < 6) {
              setLeadPassError('New password must be at least 6 characters.');
              return;
            }
            if (newLeadPass !== confirmLeadPass) {
              setLeadPassError('Passwords do not match.');
              return;
            }
            setLeadPassBusy(true);
            try {
              const res = await changeLeadPassword(newLeadPass);
              if (!res?.ok) {
                setLeadPassError(res?.error || 'Could not update password.');
                return;
              }
              setNewLeadPass('');
              setConfirmLeadPass('');
            } finally {
              setLeadPassBusy(false);
            }
          }}
          className="space-y-3"
        >
          <div>
            <label className="block text-xs font-semibold mb-1">New Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={newLeadPass}
              onChange={(e) => setNewLeadPass(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Confirm New Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={confirmLeadPass}
              onChange={(e) => setConfirmLeadPass(e.target.value)}
              placeholder="Repeat new password"
              className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
            />
          </div>
          {leadPassError && (
            <div className="rounded-lg bg-error-container text-on-error-container px-3 py-2 text-xs font-medium">
              {leadPassError}
            </div>
          )}
          <div className="flex items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={signOut}
              className="text-xs font-semibold text-on-surface-variant hover:text-error"
            >
              Sign out
            </button>
            <button
              type="submit"
              disabled={leadPassBusy}
              className="px-4 py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold disabled:opacity-60"
            >
              {leadPassBusy ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </form>
      </ModalWrapper>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 backdrop-blur border-t pb-safe"
        style={{
          backgroundColor: leadTheme.soft,
          borderColor: leadTheme.border,
        }}
      >
        <div className="grid grid-cols-5 max-w-xl mx-auto">
          {[
            { id: 'dashboard', label: 'Home', icon: 'dashboard' },
            { id: 'tasks', label: 'Tasks', icon: 'assignment_turned_in' },
            { id: 'meetups', label: 'Meetups', icon: 'event_note' },
            { id: 'wiki', label: 'Wiki', icon: 'menu_book' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'wiki') {
                  navigateWiki('/wiki');
                } else {
                  setLeadPage(item.id);
                }
                setSelectedTaskId(null);
              }}
              style={leadPage === item.id ? { color: leadTheme.primary } : undefined}
              className={`flex flex-col items-center justify-center py-2 px-1 gap-0.5 text-[11px] font-semibold transition ${
                leadPage === item.id ? '' : 'text-on-surface-variant'
              }`}
            >
              <MaterialIcon
                name={item.icon}
                filled={leadPage === item.id}
                className="text-[20px]"
              />
              <span className="truncate max-w-full">{item.label}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            style={
              leadPage === 'jobs' || leadPage === 'skills' || leadPage === 'progress'
                ? { color: leadTheme.primary }
                : undefined
            }
            className={`flex flex-col items-center justify-center py-2 px-1 gap-0.5 text-[11px] font-semibold ${
              leadPage === 'jobs' || leadPage === 'skills' || leadPage === 'progress'
                ? ''
                : 'text-on-surface-variant'
            }`}
          >
            <MaterialIcon name="menu" className="text-[20px]" />
            <span>More</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
