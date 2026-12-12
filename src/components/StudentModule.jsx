import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { getTeamTheme } from '../data/teamThemes';
import GlobalWikiSection from './GlobalWikiSection';
import { GroupCalendar, MaterialIcon, ModalWrapper, PwaBar } from './SharedUI';

function GroupSwitcherChip({ groups, activeGroup, onSelectGroup, onAllGroups }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-accent-cyan-soft text-primary border border-brand-sky/40 text-xs font-semibold hover:bg-brand-sky/20 transition"
      >
        <MaterialIcon name={activeGroup?.icon || 'layers'} className="text-[15px]" />
        <span>{activeGroup?.name}</span>
        <MaterialIcon name="expand_more" className="text-[16px]" />
      </button>
      {open && (
        <div
          className="absolute left-0 mt-1.5 w-60 rounded-xl bg-surface-bright border border-outline-variant shadow-lg py-1.5 z-30"
          onMouseLeave={() => setOpen(false)}
        >
          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => {
                onSelectGroup(g.id);
                setOpen(false);
              }}
              className={`w-full text-left px-3.5 py-2 text-xs font-semibold flex items-center justify-between hover:bg-surface-container-low ${
                g.id === activeGroup?.id ? 'text-primary bg-accent-cyan-soft/50' : 'text-on-surface'
              }`}
            >
              <span className="truncate">{g.name}</span>
              {g.id === activeGroup?.id && (
                <MaterialIcon name="check" className="text-[15px] text-primary" />
              )}
            </button>
          ))}
          <div className="my-1 border-t border-outline-variant" />
          <button
            type="button"
            onClick={() => {
              onAllGroups();
              setOpen(false);
            }}
            className="w-full text-left px-3.5 py-2 text-xs font-semibold text-on-surface-variant hover:bg-surface-container-low flex items-center gap-1.5"
          >
            <MaterialIcon name="grid_view" className="text-[15px]" />
            All groups
          </button>
        </div>
      )}
    </div>
  );
}

export default function StudentModule() {
  const {
    data,
    profile,
    currentStudent,
    studentGroups,
    pendingStudentGroups,
    rejectedStudentGroups,
    activeGroupId,
    activeGroup,
    studentPage,
    setStudentPage,
    navigateWiki,
    studentHubTab,
    setStudentHubTab,
    redirectNotice,
    setRedirectNotice,
    selectGroup,
    clearGroupToOverview,
    markAllNotificationsRead,
    submitTaskEvidence,
    publishBuild,
    deleteBuild,
    submitTalkRequest,
    toggleTalkVote,
    signOut,
    showToast,
    isOnline,
    canInstall,
    promptInstall,
  } = useApp();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  // My Tasks state
  const [expandedSection, setExpandedSection] = useState(null); // 'tasks' | 'my-builds' | 'team-builds' | null
  const [taskFilter, setTaskFilter] = useState('All'); // 'All' | 'New Task' | 'Completed'
  const [selectedTask, setSelectedTask] = useState(null);
  const [showcaseOpen, setShowcaseOpen] = useState(false);

  // Task submission form
  const [evLink, setEvLink] = useState('');
  const [evNotes, setEvNotes] = useState('');
  const [evImages, setEvImages] = useState([]);
  const [evError, setEvError] = useState('');

  // Showcase form
  const [buildTitle, setBuildTitle] = useState('');
  const [buildLink, setBuildLink] = useState('');
  const [buildTech, setBuildTech] = useState('');

  // Group Hub states
  const [talkTopic, setTalkTopic] = useState('');
  const [talkSpeaker, setTalkSpeaker] = useState('');
  const [talkReason, setTalkReason] = useState('');

  // Jobs states
  const [jobSearch, setJobSearch] = useState('');
  const [jobTypeFilter, setJobTypeFilter] = useState('All');

  const activeTheme = getTeamTheme(activeGroup);
  const studentActor = {
    id: currentStudent?.id || 'student',
    name: currentStudent?.name || 'Student',
    dno: currentStudent?.dno || '',
    role: 'Student',
    groups: studentGroups,
  };

  const studentGroupIdSet = useMemo(
    () => new Set(currentStudent?.groupIds || []),
    [currentStudent]
  );

  const myNotifIds = useMemo(
    () => new Set([currentStudent?.id, profile?.user_id].filter(Boolean)),
    [currentStudent?.id, profile?.user_id]
  );

  const visibleNotifications = useMemo(
    () =>
      (data.notifications || []).filter((n) => {
        if (n.scope === 'user') {
          return (
            (n.recipientId && myNotifIds.has(n.recipientId)) ||
            (!n.recipientId && n.recipientName === currentStudent?.name)
          );
        }
        return (
          n.scope === 'global' ||
          (!n.scope && !n.groupId) ||
          (n.groupId && studentGroupIdSet.has(n.groupId))
        );
      }),
    [data.notifications, studentGroupIdSet, myNotifIds, currentStudent?.name]
  );

  const unreadCount = visibleNotifications.filter((n) => !n.read).length;

  const hasAccessToActiveGroup = useMemo(() => {
    if (!activeGroupId) return false;
    return currentStudent?.groupIds?.includes(activeGroupId);
  }, [activeGroupId, currentStudent]);

  // Derived data for active group
  const groupTasks = useMemo(() => {
    if (!activeGroupId) return [];
    return data.tasks
      .filter((t) => t.groupId === activeGroupId)
      .map((task) => {
        const sub = data.submissions.find(
          (s) => s.taskId === task.id && s.studentId === currentStudent?.id
        );
        const isCompleted = ['Completed', 'Approved', 'Submitted'].includes(sub?.status);
        return {
          ...task,
          submission: sub || null,
          studentStatus: isCompleted ? 'Completed' : 'New Task',
        };
      })
      .sort((a, b) => {
        if (a.studentStatus !== b.studentStatus) {
          return a.studentStatus === 'New Task' ? -1 : 1;
        }
        return a.dueDate.localeCompare(b.dueDate);
      });
  }, [data.tasks, data.submissions, activeGroupId, currentStudent]);

  const filteredTasks = useMemo(() => {
    if (taskFilter === 'All') return groupTasks;
    return groupTasks.filter((t) => t.studentStatus === taskFilter);
  }, [groupTasks, taskFilter]);

  const myBuilds = useMemo(
    () =>
      data.builds.filter(
        (b) => b.groupId === activeGroupId && b.studentId === currentStudent?.id
      ),
    [data.builds, activeGroupId, currentStudent]
  );

  const teamBuilds = useMemo(
    () =>
      data.builds.filter(
        (b) => b.groupId === activeGroupId && b.studentId !== currentStudent?.id
      ),
    [data.builds, activeGroupId, currentStudent]
  );

  const teamPublishedProjects = useMemo(() => {
    if (!activeGroupId) return [];
    const subItems = (data.submissions || [])
      .filter(
        (s) =>
          s.groupId === activeGroupId &&
          s.studentId !== currentStudent?.id &&
          ['Completed', 'Approved', 'Submitted'].includes(s.status)
      )
      .map((s) => {
        const taskObj = data.tasks.find((t) => t.id === s.taskId);
        return {
          id: `sub-${s.id}`,
          memberName: s.studentName || 'Teammate',
          memberInitials: s.studentInitials || 'TM',
          title: taskObj?.title || 'Team Project',
          typeLabel: taskObj?.type || 'Task Submission',
          date: s.submittedAt || '',
          evidenceLink: s.link || '',
          evidenceFiles: Array.isArray(s.images) ? s.images : [],
          evidenceNotes: s.notes || '',
        };
      });

    const buildItems = teamBuilds.map((b) => ({
      id: `bld-${b.id}`,
      memberName: b.studentName || 'Teammate',
      memberInitials: (b.studentName || 'T')
        .split(/\s+/)
        .map((p) => p[0] || '')
        .join('')
        .slice(0, 2)
        .toUpperCase(),
      title: b.title,
      typeLabel: b.techStack || 'Showcase Build',
      date: b.date || '',
      evidenceLink: b.link || '',
      evidenceFiles: [],
      evidenceNotes: '',
    }));

    return [...subItems, ...buildItems];
  }, [data.submissions, data.tasks, teamBuilds, activeGroupId, currentStudent]);

  const groupJobs = useMemo(
    () =>
      activeGroupId
        ? data.jobs.filter((j) => j.groupId === activeGroupId)
        : data.jobs.filter((j) => studentGroupIdSet.has(j.groupId)),
    [data.jobs, activeGroupId, studentGroupIdSet]
  );

  const filteredJobs = useMemo(() => {
    const q = jobSearch.trim().toLowerCase();
    return groupJobs.filter((job) => {
      if (jobTypeFilter !== 'All' && job.type !== jobTypeFilter) return false;
      if (!q) return true;
      return (
        job.title.toLowerCase().includes(q) ||
        job.company.toLowerCase().includes(q) ||
        (job.location || '').toLowerCase().includes(q) ||
        (job.skills || []).some((sk) => sk.toLowerCase().includes(q))
      );
    });
  }, [groupJobs, jobSearch, jobTypeFilter]);

  const groupMeetups = useMemo(
    () => data.meetups.filter((m) => m.groupId === activeGroupId),
    [data.meetups, activeGroupId]
  );

  const groupTalks = useMemo(
    () => data.talks.filter((t) => t.groupId === activeGroupId),
    [data.talks, activeGroupId]
  );

  const activeTalkRequests = useMemo(
    () => [...groupTalks].sort((a, b) => b.votes.length - a.votes.length),
    [groupTalks]
  );

  const liveWiki = data.wikis[activeGroupId] || {
    revision: 'rev-1',
    updatedBy: activeGroup?.leadName || 'Team Lead',
    updatedAt: '2026-12-01',
    guidelines: ['Keep evidence reproducible and cite your sources.'],
  };

  const groupWikiProposals = useMemo(
    () => data.wikiProposals.filter((w) => w.groupId === activeGroupId),
    [data.wikiProposals, activeGroupId]
  );

  const handleImageUpload = (e) => {
    const files = Array.from(e.target.files || []).slice(0, 5 - evImages.length);
    const items = files.map((file) => ({
      name: file.name,
      sizeKb: Math.max(1, Math.round(file.size / 1024)),
      type: file.type || '',
      previewUrl: file.type?.startsWith('image/') ? URL.createObjectURL(file) : '',
    }));
    setEvImages((prev) => [...prev, ...items].slice(0, 5));
    setEvError('');
    e.target.value = '';
  };

  const openTaskModal = (task) => {
    setSelectedTask(task);
    setEvLink(task.submission?.link || '');
    setEvNotes(task.submission?.notes || '');
    setEvImages(task.submission?.images || []);
    setEvError('');
  };

  const handleSubmitEvidence = (e) => {
    e.preventDefault();
    if (!selectedTask) return;
    const cleanLink = evLink.trim();
    if (!cleanLink && evImages.length === 0) {
      const msg = 'Please provide either a project link or upload at least one document/file.';
      setEvError(msg);
      showToast(msg, 'info');
      return;
    }
    setEvError('');
    submitTaskEvidence({
      taskId: selectedTask.id,
      link: cleanLink,
      images: evImages,
      notes: evNotes,
    });
    setSelectedTask(null);
  };

  const handlePublishBuild = (e) => {
    e.preventDefault();
    if (!buildTitle.trim()) return;
    publishBuild({ title: buildTitle, link: buildLink, techStack: buildTech });
    setBuildTitle('');
    setBuildLink('');
    setBuildTech('');
    setShowcaseOpen(false);
  };

  const copyMeetingLink = (url) => {
    navigator.clipboard?.writeText(url).catch(() => {});
    showToast('Meeting link copied to clipboard.');
  };

  const navContent = (
    <div
      className="flex flex-col h-full border-r transition-colors"
      style={
        activeGroup
          ? { background: activeTheme.sidebarBg, borderColor: activeTheme.border }
          : { backgroundColor: '#FFFFFF', borderColor: '#E9DDFB' }
      }
    >
      <div
        className="p-4 border-b flex items-center justify-between gap-2"
        style={activeGroup ? { borderColor: activeTheme.border } : { borderColor: '#E9DDFB' }}
      >
        <div className="flex items-center gap-2.5">
          <span
            className="h-9 w-9 rounded-xl flex items-center justify-center shadow-sm"
            style={{
              background: activeGroup
                ? activeTheme.gradient
                : 'linear-gradient(135deg, #6D28D9 0%, #DB2777 100%)',
              color: activeGroup ? activeTheme.onPrimary || '#FFFFFF' : '#FFFFFF',
            }}
          >
            <MaterialIcon name="track_changes" className="text-[20px]" />
          </span>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-display font-bold text-sm text-on-surface">
                g2r2 folks
              </span>
              <span
                className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                style={
                  activeGroup
                    ? { backgroundColor: activeTheme.soft, color: activeTheme.text }
                    : undefined
                }
              >
                Student
              </span>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1 rounded-lg text-on-surface-variant hover:bg-surface-container-low"
          aria-label="Close navigation"
        >
          <MaterialIcon name="close" />
        </button>
      </div>

      <div className="p-3 flex-1 space-y-1.5">
        {activeGroup && (
          <div
            className="px-3 py-2 mb-2 rounded-lg border"
            style={{
              background: activeTheme.cardBg,
              borderColor: activeTheme.cardBorder,
            }}
          >
            <span
              className="text-[10px] uppercase tracking-wider font-semibold block"
              style={{ color: activeTheme.dark }}
            >
              Active Group
            </span>
            <span
              className="text-xs font-semibold truncate block"
              style={{ color: activeTheme.text }}
            >
              Active: {activeGroup.name}
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            clearGroupToOverview(false);
            setMobileNavOpen(false);
          }}
          style={
            studentPage === 'overview' && activeGroup
              ? { backgroundColor: activeTheme.primary, color: activeTheme.onPrimary || '#FFFFFF' }
              : undefined
          }
          className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-semibold transition ${
            studentPage === 'overview'
              ? activeGroup
                ? 'shadow-sm'
                : 'bg-primary text-on-primary shadow-sm'
              : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
          }`}
        >
          <MaterialIcon name="dashboard" className="text-[19px]" />
          Overview
        </button>

        {!activeGroup ? (
          <p className="px-3 py-2 text-xs text-outline">
            Select a group to enable workspace menu
          </p>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                setStudentPage('tasks');
                setMobileNavOpen(false);
              }}
              style={
                studentPage === 'tasks'
                  ? { backgroundColor: activeTheme.primary, color: activeTheme.onPrimary || '#FFFFFF' }
                  : undefined
              }
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-semibold transition ${
                studentPage === 'tasks'
                  ? 'shadow-sm'
                  : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
              }`}
            >
              <MaterialIcon name="task_alt" className="text-[19px]" />
              My Tasks
            </button>

            <button
              type="button"
              onClick={() => {
                setStudentPage('hub');
                setMobileNavOpen(false);
              }}
              style={
                studentPage === 'hub'
                  ? { backgroundColor: activeTheme.primary, color: activeTheme.onPrimary || '#FFFFFF' }
                  : undefined
              }
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-semibold transition ${
                studentPage === 'hub'
                  ? 'shadow-sm'
                  : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
              }`}
            >
              <MaterialIcon name="forum" className="text-[19px]" />
              Group Hub
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => {
            setStudentPage('jobs');
            setMobileNavOpen(false);
          }}
          style={
            studentPage === 'jobs' && activeGroup
              ? { backgroundColor: activeTheme.primary, color: activeTheme.onPrimary || '#FFFFFF' }
              : undefined
          }
          className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-semibold transition ${
            studentPage === 'jobs'
              ? activeGroup
                ? 'shadow-sm'
                : 'bg-primary text-on-primary shadow-sm'
              : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
          }`}
        >
          <MaterialIcon name="work" className="text-[19px]" />
          Jobs
        </button>

        <button
          type="button"
          onClick={() => {
            navigateWiki('/wiki');
            setMobileNavOpen(false);
          }}
          style={
            studentPage === 'wiki' && activeGroup
              ? { backgroundColor: activeTheme.primary, color: activeTheme.onPrimary || '#FFFFFF' }
              : undefined
          }
          className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-semibold transition ${
            studentPage === 'wiki'
              ? activeGroup
                ? 'shadow-sm'
                : 'bg-primary text-on-primary shadow-sm'
              : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
          }`}
        >
          <MaterialIcon name="menu_book" className="text-[19px]" />
          Wiki
        </button>
      </div>

      <div className="p-3 border-t border-outline-variant space-y-2.5">
        <div className="flex items-center gap-2.5 px-2 py-1.5">
          <div
            className="h-9 w-9 rounded-full text-xs font-bold flex items-center justify-center shrink-0"
            style={{
              backgroundColor: activeGroup ? activeTheme.primary : '#0B193C',
              color: activeGroup ? activeTheme.onPrimary || '#FFFFFF' : '#FFFFFF',
            }}
          >
            {currentStudent?.initials}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-on-surface truncate">
              {currentStudent?.name}
            </p>
            <p className="text-[11px] text-on-surface-variant truncate">
              {currentStudent?.college}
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
      style={{ backgroundColor: activeGroup ? activeTheme.pageBg : '#FAF7FF' }}
    >
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {navContent}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-primary/40 backdrop-blur-[1px]"
          onClick={() => setMobileNavOpen(false)}
        >
          <div
            className="w-64 h-full"
            onClick={(e) => e.stopPropagation()}
          >
            {navContent}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Mobile / Status Bar */}
        <header
          style={
            activeGroup
              ? { backgroundColor: activeTheme.soft, borderColor: activeTheme.border }
              : undefined
          }
          className={`sticky top-0 z-20 backdrop-blur border-b px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 ${
            activeGroup ? '' : 'bg-surface/95 border-outline-variant'
          } ${canInstall ? '' : 'lg:hidden'}`}
        >
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 rounded-lg border bg-white text-on-surface"
              style={activeGroup ? { borderColor: activeTheme.border } : undefined}
              aria-label="Open menu"
            >
              <MaterialIcon name="menu" />
            </button>
            <span
              className="lg:hidden font-display font-bold text-sm"
              style={{ color: activeGroup ? activeTheme.dark : '#6D28D9' }}
            >
              {activeGroup ? activeGroup.name : 'g2r2 folks'}
            </span>
          </div>
          <PwaBar isOnline={isOnline} canInstall={canInstall} onInstall={promptInstall} />
        </header>

        <main className="flex-1 p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8 lg:pb-8 max-w-6xl w-full mx-auto space-y-6">
          {/* SCREEN 2A: OVERVIEW (MY GROUPS) */}
          {studentPage === 'overview' && (
            <div className="space-y-6 animate-surface-enter">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h1 className="font-headline text-2xl sm:text-3xl font-bold text-on-surface">
                    My Groups
                  </h1>
                  <p className="text-sm text-on-surface-variant mt-1">
                    Select a group to open its workspace, progress, and hub
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 relative">
                  {/* Notifications Bell */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setNotifOpen((o) => !o)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-bright border border-outline-variant text-xs font-semibold text-on-surface hover:bg-surface-container-low transition"
                    >
                      <MaterialIcon name="notifications" className="text-[18px]" />
                      <span className="hidden sm:inline">Notifications</span>
                      {unreadCount > 0 && (
                        <span className="h-5 min-w-[20px] px-1.5 rounded-full bg-brand-orange text-white text-[11px] font-bold inline-flex items-center justify-center tabular-nums">
                          {unreadCount}
                        </span>
                      )}
                    </button>

                    {notifOpen && (
                      <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl bg-surface-bright border border-outline-variant shadow-xl p-4 z-30">
                        <div className="flex items-center justify-between pb-2.5 border-b border-outline-variant">
                          <span className="font-headline text-sm font-semibold text-on-surface">
                            Recent Updates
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
                              No notifications for your teams or Global Wiki yet.
                            </p>
                          ) : (
                            visibleNotifications.map((n) => {
                              const isWikiGlobal = n.scope === 'global' || (!n.scope && !n.groupId);
                              return (
                                <div
                                  key={n.id}
                                  className={`py-2.5 flex gap-2.5 ${n.read ? 'opacity-65' : ''}`}
                                >
                                  <span className="h-7 w-7 rounded-lg bg-accent-cyan-soft text-primary flex items-center justify-center shrink-0">
                                    <MaterialIcon name={n.icon} className="text-[16px]" />
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-xs font-semibold text-on-surface">
                                        {n.title}
                                      </span>
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                                          isWikiGlobal
                                            ? 'bg-purple-100 text-purple-800'
                                            : 'bg-slate-100 text-slate-700'
                                        }`}
                                      >
                                        {isWikiGlobal ? 'Global Wiki' : n.teamName || 'Team'}
                                      </span>
                                      <span className="text-[10px] text-outline ml-auto">
                                        {n.time}
                                      </span>
                                    </div>
                                    <p className="text-xs text-on-surface-variant mt-0.5">
                                      {n.body}
                                    </p>
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {redirectNotice && (
                <div className="rounded-xl border border-amber-300 bg-warning-container px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-on-warning-container">
                    <MaterialIcon name="info" className="text-[18px]" />
                    Pick a group to continue
                  </div>
                  <button
                    type="button"
                    onClick={() => setRedirectNotice(false)}
                    className="text-xs font-semibold text-on-warning-container underline"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {studentGroups.length === 0 ? (
                <div className="rounded-2xl bg-surface-bright border border-outline-variant p-10 text-center max-w-lg mx-auto my-8">
                  <div className="h-14 w-14 rounded-2xl bg-surface-container-low text-outline mx-auto flex items-center justify-center mb-4">
                    <MaterialIcon name="group_add" className="text-[30px]" />
                  </div>
                  <h2 className="font-headline text-lg font-bold text-on-surface">
                    {pendingStudentGroups.length > 0
                      ? 'Membership approval pending'
                      : "You're not in any group yet"}
                  </h2>
                  <p className="text-sm text-on-surface-variant mt-2">
                    {pendingStudentGroups.length > 0
                      ? 'Your team membership request is waiting for Admin approval. Team access unlocks once approved.'
                      : 'Ask your Team Lead or Admin for an invite link or group code to join a cohort.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {studentGroups.map((group) => {
                    const memberCount = data.students.filter((s) =>
                      s.groupIds.includes(group.id)
                    ).length;
                    const nextMeetup = data.meetups
                      .filter((m) => m.groupId === group.id && m.status === 'Scheduled')
                      .sort((a, b) => a.date.localeCompare(b.date))[0];
                    const pendingTalks = data.talks.filter(
                      (t) => t.groupId === group.id && t.status === 'Pending'
                    ).length;

                    const theme = getTeamTheme(group);
                    return (
                      <button
                        key={group.id}
                        type="button"
                        onClick={() => selectGroup(group.id, 'tasks')}
                        style={{
                          background: theme.cardBg,
                          borderColor: theme.cardBorder,
                        }}
                        className="text-left rounded-2xl border p-5 shadow-subtle hover:shadow-md transition group flex flex-col justify-between gap-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3">
                            <span
                              className="h-11 w-11 rounded-xl text-white flex items-center justify-center shrink-0 shadow-sm"
                              style={{ background: theme.gradient }}
                            >
                              <MaterialIcon name={group.icon} className="text-[22px]" />
                            </span>
                            <div>
                              <h2
                                className="font-headline text-lg font-bold"
                                style={{ color: theme.dark }}
                              >
                                {group.name}
                              </h2>
                              <div className="flex flex-wrap items-center gap-2 mt-1">
                                <span className="text-xs text-slate-700 tabular-nums font-medium">
                                  {memberCount} members
                                </span>
                                <span
                                  className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/80"
                                  style={{ color: theme.text }}
                                >
                                  {theme.name}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div
                          className="pt-3 border-t flex flex-wrap items-center justify-between gap-2 text-xs"
                          style={{ borderColor: theme.cardBorder }}
                        >
                          <span className="text-slate-700 font-medium tabular-nums">
                            {nextMeetup
                              ? `Next meetup: Dec ${nextMeetup.date.slice(8)} · ${nextMeetup.time}`
                              : 'No upcoming meetups'}
                          </span>
                          <div className="flex items-center gap-2">
                            {pendingTalks > 0 ? (
                              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white/80 text-slate-900 tabular-nums">
                                {pendingTalks} new talk requests
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white/80 text-emerald-800">
                                All caught up
                              </span>
                            )}
                            <span
                              className="font-bold group-hover:translate-x-0.5 transition"
                              style={{ color: theme.primary }}
                            >
                              Open →
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {(pendingStudentGroups.length > 0 || rejectedStudentGroups.length > 0) && (
                <div className="rounded-2xl bg-surface-bright border border-outline-variant p-5 space-y-3">
                  <h3 className="font-headline text-sm font-bold text-on-surface">
                    Team Membership Status
                  </h3>
                  <div className="space-y-2">
                    {pendingStudentGroups.map((g) => (
                      <div
                        key={`pending-${g.id}`}
                        className="flex items-center justify-between gap-2 rounded-xl bg-surface px-3.5 py-2.5 border border-outline-variant"
                      >
                        <span className="text-xs font-semibold text-on-surface">{g.name}</span>
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-warning-container text-on-warning-container">
                          Pending Approval
                        </span>
                      </div>
                    ))}
                    {rejectedStudentGroups.map((g) => (
                      <div
                        key={`rejected-${g.id}`}
                        className="flex items-center justify-between gap-2 rounded-xl bg-surface px-3.5 py-2.5 border border-outline-variant"
                      >
                        <span className="text-xs font-semibold text-on-surface">{g.name}</span>
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-error-container text-on-error-container">
                          Rejected
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* UNAUTHORIZED GROUP GUARD */}
          {(studentPage === 'tasks' || studentPage === 'hub') &&
            (!activeGroup || !hasAccessToActiveGroup) && (
            <div className="rounded-2xl bg-surface-bright border border-outline-variant p-10 text-center max-w-md mx-auto my-8">
              <div className="h-14 w-14 rounded-2xl bg-error-container text-on-error-container mx-auto flex items-center justify-center mb-4">
                <MaterialIcon name="lock" className="text-[28px]" />
              </div>
              <h2 className="font-headline text-lg font-bold text-on-surface">
                You don&apos;t have access to this group
              </h2>
              <p className="text-sm text-on-surface-variant mt-1.5">
                Select one of your enrolled groups to continue.
              </p>
              <button
                type="button"
                onClick={() => clearGroupToOverview(true)}
                className="mt-5 px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-semibold"
              >
                Back to My Groups
              </button>
            </div>
          )}

          {/* SCREEN 2B: TEAM WORKSPACE (MY TASKS) */}
          {studentPage === 'tasks' && activeGroup && hasAccessToActiveGroup && (
            <div className="space-y-6 animate-surface-enter">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="font-headline text-2xl sm:text-3xl font-bold text-on-surface">
                      My Tasks
                    </h1>
                    <GroupSwitcherChip
                      groups={studentGroups}
                      activeGroup={activeGroup}
                      onSelectGroup={(id) => selectGroup(id, 'tasks')}
                      onAllGroups={() => clearGroupToOverview(false)}
                    />
                  </div>
                  <p className="text-sm text-on-surface-variant">
                    Assigned tasks, evidence submissions, and team builds
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowcaseOpen(true)}
                  style={{ backgroundColor: activeTheme.primary, color: activeTheme.onPrimary || '#FFFFFF' }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-sm font-semibold hover:opacity-90 transition shadow-subtle"
                >
                  <MaterialIcon name="rocket_launch" className="text-[18px]" />
                  Showcase
                </button>
              </div>

              {/* 3 Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedSection((s) => (s === 'tasks' ? null : 'tasks'))
                    }
                    style={{
                      background: activeTheme.cardBg,
                      borderColor:
                        expandedSection === 'tasks'
                          ? activeTheme.primary
                          : activeTheme.cardBorder,
                    }}
                    className="text-left rounded-2xl border p-5 shadow-subtle transition hover:shadow-md"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="h-10 w-10 rounded-xl flex items-center justify-center"
                        style={{
                          background: activeTheme.gradient,
                          color: activeTheme.onPrimary || '#FFFFFF',
                        }}
                      >
                        <MaterialIcon name="assignment" />
                      </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-surface-container-low text-on-surface-variant tabular-nums">
                      {groupTasks.filter((t) => t.type === 'Task').length} Tasks ·{' '}
                      {groupTasks.filter((t) => t.type === 'Test').length} Test
                    </span>
                  </div>
                  <div className="mt-4">
                    <span className="font-mono text-2xl font-bold text-on-surface tabular-nums">
                      {groupTasks.length}
                    </span>
                    <h3 className="font-headline text-base font-semibold text-on-surface mt-0.5">
                      Assigned Tasks &amp; Tests
                    </h3>
                    <p className="text-xs text-on-surface-variant mt-1">
                      Lead-assigned briefs &amp; evidence
                    </p>
                  </div>
                  <div className="mt-3 text-xs font-semibold text-primary">
                    {expandedSection === 'tasks' ? 'Hide list ↑' : 'View list →'}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setExpandedSection((s) => (s === 'my-builds' ? null : 'my-builds'))
                  }
                  style={{
                    background: activeTheme.cardBg,
                    borderColor:
                      expandedSection === 'my-builds'
                        ? activeTheme.primary
                        : activeTheme.cardBorder,
                  }}
                  className="text-left rounded-2xl border p-5 shadow-subtle transition hover:shadow-md"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="h-10 w-10 rounded-xl flex items-center justify-center"
                      style={{
                        background: activeTheme.gradient,
                        color: activeTheme.onPrimary || '#FFFFFF',
                      }}
                    >
                      <MaterialIcon name="rocket_launch" />
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/80 text-slate-900">
                      My Builds
                    </span>
                  </div>
                  <div className="mt-4">
                    <span className="font-mono text-2xl font-bold text-on-surface tabular-nums">
                      {myBuilds.length}
                    </span>
                    <h3 className="font-headline text-base font-semibold text-on-surface mt-0.5">
                      Your Recent Updates
                    </h3>
                    <p className="text-xs text-on-surface-variant mt-1">
                      Independent builds you showcased
                    </p>
                  </div>
                  <div className="mt-3 text-xs font-bold" style={{ color: activeTheme.dark }}>
                    {expandedSection === 'my-builds' ? 'Hide list ↑' : 'View list →'}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setExpandedSection((s) => (s === 'team-builds' ? null : 'team-builds'))
                  }
                  style={{
                    background: activeTheme.cardBg,
                    borderColor:
                      expandedSection === 'team-builds'
                        ? activeTheme.primary
                        : activeTheme.cardBorder,
                  }}
                  className="text-left rounded-2xl border p-5 shadow-subtle transition hover:shadow-md"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="h-10 w-10 rounded-xl flex items-center justify-center"
                      style={{
                        background: activeTheme.gradient,
                        color: activeTheme.onPrimary || '#FFFFFF',
                      }}
                    >
                      <MaterialIcon name="groups" />
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/80 text-slate-900">
                      Teammates
                    </span>
                  </div>
                  <div className="mt-4">
                    <span className="font-mono text-2xl font-bold text-on-surface tabular-nums">
                      {teamPublishedProjects.length}
                    </span>
                    <h3 className="font-headline text-base font-semibold text-on-surface mt-0.5">
                      Team Published Projects
                    </h3>
                    <p className="text-xs text-on-surface-variant mt-1">
                      Projects shared by your team
                    </p>
                  </div>
                  <div className="mt-3 text-xs font-bold" style={{ color: activeTheme.dark }}>
                    {expandedSection === 'team-builds' ? 'Hide list ↑' : 'View list →'}
                  </div>
                </button>
              </div>

              {/* Expanded Section: Assigned Tasks & Tests */}
              {expandedSection === 'tasks' && (
                <section className="rounded-2xl bg-surface-bright border border-outline-variant p-5 space-y-4 animate-surface-enter">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-headline text-lg font-bold text-on-surface">
                        Assigned Tasks &amp; Tests
                      </h2>
                      <div className="inline-flex rounded-lg bg-surface-container-low p-1 border border-outline-variant">
                        {['All', 'New Task', 'Completed'].map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => setTaskFilter(f)}
                            className={`px-2.5 py-1 rounded-md text-xs font-semibold transition ${
                              taskFilter === f
                                ? 'bg-primary text-on-primary'
                                : 'text-on-surface-variant hover:text-on-surface'
                            }`}
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setExpandedSection(null)}
                      className="h-8 w-8 rounded-full bg-error-container text-on-error-container inline-flex items-center justify-center"
                      aria-label="Close list"
                    >
                      <MaterialIcon name="close" className="text-[17px]" />
                    </button>
                  </div>

                  <div className="space-y-3">
                    {filteredTasks.map((task) => {
                      const isDone = task.studentStatus === 'Completed';
                      return (
                        <button
                          key={task.id}
                          type="button"
                          onClick={() => openTaskModal(task)}
                          className="w-full text-left rounded-xl border border-outline-variant bg-surface p-4 hover:border-primary/40 transition flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="space-y-1.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                  task.type === 'Test'
                                    ? 'bg-secondary-container text-on-secondary-container'
                                    : 'bg-accent-cyan-soft text-primary'
                                }`}
                              >
                                {task.type}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                  isDone
                                    ? 'bg-success-container text-on-success-container'
                                    : 'bg-warning-container text-on-warning-container'
                                }`}
                              >
                                {task.studentStatus}
                              </span>
                            </div>
                            <h3 className="font-headline text-sm font-bold text-on-surface">
                              {task.title}
                            </h3>
                            <div className="flex flex-wrap gap-1.5">
                              {task.linkedSkills.map((sk) => (
                                <span
                                  key={sk}
                                  className="px-2 py-0.5 rounded bg-surface-container-low text-[11px] text-on-surface-variant"
                                >
                                  {sk}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <span className="text-xs font-mono text-on-surface-variant block tabular-nums">
                              Due {task.dueDate}
                            </span>
                            <span className="text-xs font-semibold text-primary mt-1 inline-block">
                              {isDone ? 'View details →' : 'Submit evidence →'}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Expanded Section: Your Recent Updates */}
              {expandedSection === 'my-builds' && (
                <section className="rounded-2xl bg-surface-bright border border-outline-variant p-5 space-y-3 animate-surface-enter">
                  <div className="flex items-center justify-between">
                    <h2 className="font-headline text-lg font-bold text-on-surface">
                      Your Recent Updates
                    </h2>
                    <button
                      type="button"
                      onClick={() => setExpandedSection(null)}
                      className="h-8 w-8 rounded-full bg-error-container text-on-error-container inline-flex items-center justify-center"
                      aria-label="Close list"
                    >
                      <MaterialIcon name="close" className="text-[17px]" />
                    </button>
                  </div>
                  {myBuilds.length === 0 ? (
                    <p className="text-sm text-on-surface-variant">
                      No builds showcased yet. Click &quot;Showcase&quot; to share your first build.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {myBuilds.map((b) => (
                        <div
                          key={b.id}
                          className="rounded-xl border border-outline-variant bg-surface p-4 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div>
                            <h3 className="font-headline text-sm font-bold text-on-surface">
                              {b.title}
                            </h3>
                            <p className="text-xs text-on-surface-variant mt-0.5 tabular-nums">
                              {b.techStack} · {b.date}
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            {b.link && (
                              <a
                                href={b.link}
                                target="_blank"
                                rel="noreferrer"
                                className="text-xs font-semibold text-primary hover:underline"
                              >
                                Link ↗
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => deleteBuild(b.id)}
                              className="text-xs font-semibold text-error hover:underline"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* Expanded Section: Team Published Projects (List View) */}
              {expandedSection === 'team-builds' && (
                <section className="rounded-2xl bg-surface-bright border border-outline-variant p-5 space-y-3 animate-surface-enter">
                  <div className="flex items-center justify-between">
                    <h2 className="font-headline text-lg font-bold text-on-surface">
                      Team Published Projects ({teamPublishedProjects.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setExpandedSection(null)}
                      className="h-8 w-8 rounded-full bg-error-container text-on-error-container inline-flex items-center justify-center"
                      aria-label="Close list"
                    >
                      <MaterialIcon name="close" className="text-[17px]" />
                    </button>
                  </div>
                  {teamPublishedProjects.length === 0 ? (
                    <p className="text-sm text-on-surface-variant">
                      No projects published by teammates yet.
                    </p>
                  ) : (
                    <div className="rounded-xl border border-outline-variant overflow-hidden">
                      <div className="hidden md:grid md:grid-cols-12 gap-3 px-4 py-2.5 bg-surface-container-low text-[11px] font-bold uppercase tracking-wider text-on-surface-variant border-b border-outline-variant">
                        <div className="col-span-3">Team Member</div>
                        <div className="col-span-4">Project Title</div>
                        <div className="col-span-5">Project Evidence</div>
                      </div>
                      <div className="divide-y divide-outline-variant">
                        {teamPublishedProjects.map((item) => {
                          const hasEvidence =
                            Boolean(item.evidenceLink) ||
                            item.evidenceFiles.length > 0 ||
                            Boolean(item.evidenceNotes);
                          return (
                            <div
                              key={item.id}
                              className="px-4 py-3.5 grid grid-cols-1 md:grid-cols-12 gap-2.5 md:gap-3 items-start bg-surface hover:bg-surface-bright transition text-xs"
                            >
                              <div className="md:col-span-3 flex items-center gap-2.5 min-w-0">
                                <span
                                  className="h-7 w-7 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0"
                                  style={{
                                    background: activeTheme.gradient,
                                    color: activeTheme.onPrimary || '#FFFFFF',
                                  }}
                                >
                                  {item.memberInitials}
                                </span>
                                <div className="min-w-0">
                                  <p className="font-semibold text-on-surface truncate">
                                    {item.memberName}
                                  </p>
                                  {item.date && (
                                    <p className="text-[11px] font-mono text-outline">
                                      {item.date}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="md:col-span-4 min-w-0">
                                <p className="font-headline text-sm font-bold text-on-surface break-words">
                                  {item.title}
                                </p>
                                <p className="text-[11px] text-on-surface-variant mt-0.5 truncate">
                                  {item.typeLabel}
                                </p>
                              </div>

                              <div className="md:col-span-5 space-y-1.5 min-w-0">
                                {!hasEvidence ? (
                                  <span className="text-[11px] text-outline italic">
                                    No evidence attached
                                  </span>
                                ) : (
                                  <>
                                    {item.evidenceLink && (
                                      <a
                                        href={item.evidenceLink}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1 font-semibold text-primary hover:underline break-all"
                                      >
                                        <span>{item.evidenceLink}</span>
                                        <span className="shrink-0">↗</span>
                                      </a>
                                    )}
                                    {item.evidenceFiles.length > 0 && (
                                      <div className="flex flex-wrap gap-1.5">
                                        {item.evidenceFiles.map((f, idx) => (
                                          <span
                                            key={idx}
                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface-container-low border border-outline-variant text-[11px] font-mono text-on-surface"
                                          >
                                            <MaterialIcon name="attach_file" className="text-[13px]" />
                                            {f.name} ({f.sizeKb} KB)
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                    {item.evidenceNotes && (
                                      <p className="text-xs text-on-surface-variant">
                                        {item.evidenceNotes}
                                      </p>
                                    )}
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </section>
              )}
            </div>
          )}

          {/* SCREEN 2C: GROUP HUB */}
          {studentPage === 'hub' && activeGroup && hasAccessToActiveGroup && (
            <div className="space-y-6 animate-surface-enter">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="font-headline text-2xl sm:text-3xl font-bold text-on-surface">
                      Group Hub
                    </h1>
                    <GroupSwitcherChip
                      groups={studentGroups}
                      activeGroup={activeGroup}
                      onSelectGroup={(id) => selectGroup(id, 'hub')}
                      onAllGroups={() => clearGroupToOverview(false)}
                    />
                  </div>
                  <p className="text-sm text-on-surface-variant">
                    Group meetups &amp; talk requests
                  </p>
                </div>

                {/* 2 Tabs */}
                <div className="inline-flex flex-wrap max-w-full rounded-xl bg-surface-container-low p-1 border border-outline-variant gap-1">
                  {[
                    { id: 'meetups', label: 'Meetups', icon: 'calendar_month' },
                    { id: 'talks', label: 'TalkUps', icon: 'campaign' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStudentHubTab(tab.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                        studentHubTab === tab.id
                          ? 'bg-primary text-on-primary shadow-sm'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      <MaterialIcon name={tab.icon} className="text-[16px]" />
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* TAB 1: MEETUPS (Meetup-only Calendar) */}
              {studentHubTab === 'meetups' && (
                <div className="space-y-6">
                  <GroupCalendar
                    meetups={groupMeetups}
                    talks={[]}
                    showTalks={false}
                    onCopyLink={copyMeetingLink}
                  />
                </div>
              )}

              {/* TAB 2: TALKUPS (Only TalkUp Requests, Voting & Scheduled TalkUps) */}
              {studentHubTab === 'talks' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!talkTopic.trim() || !talkReason.trim()) return;
                      submitTalkRequest({
                        topic: talkTopic,
                        preferredSpeaker: talkSpeaker,
                        reason: talkReason,
                      });
                      setTalkTopic('');
                      setTalkSpeaker('');
                      setTalkReason('');
                    }}
                    className="lg:col-span-5 rounded-2xl bg-surface-bright border border-outline-variant p-5 space-y-3.5 h-fit"
                  >
                    <h2 className="font-headline text-base font-bold text-on-surface">
                      Request a TalkUp
                    </h2>
                    <div>
                      <label className="block text-xs font-semibold text-on-surface mb-1">
                        Topic
                      </label>
                      <input
                        type="text"
                        required
                        value={talkTopic}
                        onChange={(e) => setTalkTopic(e.target.value)}
                        placeholder="e.g., WebSockets & Conflict Resolution"
                        className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-on-surface mb-1">
                        Preferred Speaker (optional)
                      </label>
                      <input
                        type="text"
                        value={talkSpeaker}
                        onChange={(e) => setTalkSpeaker(e.target.value)}
                        placeholder="Team Lead, peer, or guest"
                        className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-on-surface mb-1">
                        Why this talk matters
                      </label>
                      <textarea
                        rows={3}
                        required
                        value={talkReason}
                        onChange={(e) => setTalkReason(e.target.value)}
                        placeholder="How will this help the group's current builds?"
                        className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full rounded-lg bg-primary text-on-primary py-2.5 text-sm font-semibold hover:bg-primary-container transition"
                    >
                      Submit Talk Request
                    </button>
                  </form>

                  <div className="lg:col-span-7 space-y-4">
                    <h2 className="font-headline text-base font-bold text-on-surface">
                      Team TalkUps
                    </h2>
                    {activeTalkRequests.length === 0 ? (
                      <div className="rounded-xl bg-surface-bright border border-outline-variant p-6 text-center text-xs text-on-surface-variant">
                        No talk requests in your team yet. Submit the first topic!
                      </div>
                    ) : (
                      activeTalkRequests.map((t) => {
                        const voted = t.votes.includes(currentStudent?.id);
                        const statusStyle =
                          t.status === 'Scheduled' || t.status === 'Completed'
                            ? 'bg-success-container text-on-success-container'
                            : t.status === 'Lead approved'
                            ? 'bg-accent-cyan-soft text-primary'
                            : t.status === 'Rejected'
                            ? 'bg-error-container text-on-error-container'
                            : 'bg-warning-container text-on-warning-container';
                        return (
                          <div
                            key={t.id}
                            className="rounded-xl bg-surface-bright border border-outline-variant p-4 flex gap-3.5"
                          >
                            <button
                              type="button"
                              onClick={() => toggleTalkVote(t.id)}
                              className={`h-14 w-12 rounded-xl border flex flex-col items-center justify-center shrink-0 transition ${
                                voted
                                  ? 'bg-primary text-on-primary border-primary'
                                  : 'bg-surface border-outline-variant text-on-surface-variant hover:border-primary/50'
                              }`}
                            >
                              <MaterialIcon name="arrow_upward" className="text-[17px]" />
                              <span className="text-xs font-bold font-mono tabular-nums">
                                {t.votes.length}
                              </span>
                            </button>

                            <div className="flex-1 min-w-0 space-y-1.5">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <h3 className="font-headline text-sm font-bold text-on-surface">
                                    {t.topic}
                                  </h3>
                                  {(t.status === 'Scheduled' || t.status === 'Completed') &&
                                    t.scheduledDate && (
                                      <span className="text-xs font-mono text-on-surface-variant tabular-nums block mt-0.5">
                                        {t.scheduledDate}
                                        {t.scheduledTime ? ` · ${t.scheduledTime}` : ''}
                                      </span>
                                    )}
                                </div>
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${statusStyle}`}
                                >
                                  {t.status}
                                </span>
                              </div>
                              <p className="text-xs text-on-surface-variant">{t.reason}</p>
                              <p className="text-[11px] text-outline">
                                Requested by {t.requesterName} · Speaker: {t.preferredSpeaker}
                              </p>
                              {t.leadNote && (
                                <p className="text-xs bg-surface-container-low rounded-lg px-2.5 py-1.5 text-on-surface">
                                  <span className="font-semibold">Lead note: </span>
                                  {t.leadNote}
                                </p>
                              )}
                              {t.adminDeclineReason && (
                                <p className="text-xs bg-error-container/60 rounded-lg px-2.5 py-1.5 text-on-error-container">
                                  <span className="font-semibold">Admin feedback: </span>
                                  {t.adminDeclineReason}
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SCREEN 2D: JOBS (SEPARATE PAGE IN SIDE MENU) */}
          {studentPage === 'jobs' && (
            <div className="space-y-6 animate-surface-enter">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="font-headline text-2xl sm:text-3xl font-bold text-on-surface">
                      Jobs &amp; Opportunities
                    </h1>
                    {activeGroup && (
                      <GroupSwitcherChip
                        groups={studentGroups}
                        activeGroup={activeGroup}
                        onSelectGroup={(id) => selectGroup(id, 'jobs')}
                        onAllGroups={() => clearGroupToOverview(false)}
                      />
                    )}
                  </div>
                  <p className="text-sm text-on-surface-variant">
                    {activeGroup
                      ? `Curated roles for ${activeGroup.name}`
                      : 'Curated roles across your teams'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <div className="relative flex-1 sm:w-64">
                    <MaterialIcon
                      name="search"
                      className="text-[18px] text-outline absolute left-3 top-1/2 -translate-y-1/2"
                    />
                    <input
                      type="search"
                      value={jobSearch}
                      onChange={(e) => setJobSearch(e.target.value)}
                      placeholder="Search roles, companies, skills"
                      className="w-full rounded-lg border border-outline-variant bg-surface-bright pl-9 pr-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {['All', 'Internship', 'Full-time', 'Contract'].map((tp) => (
                  <button
                    key={tp}
                    type="button"
                    onClick={() => setJobTypeFilter(tp)}
                    style={
                      jobTypeFilter === tp && activeGroup
                        ? {
                            backgroundColor: activeTheme.primary,
                            color: activeTheme.onPrimary || '#FFFFFF',
                          }
                        : undefined
                    }
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                      jobTypeFilter === tp
                        ? activeGroup
                          ? 'shadow-sm'
                          : 'bg-primary text-on-primary shadow-sm'
                        : 'bg-surface-bright border border-outline-variant text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {tp}
                  </button>
                ))}
              </div>

              {filteredJobs.length === 0 ? (
                <div className="rounded-2xl bg-surface-bright border border-outline-variant p-10 text-center space-y-2">
                  <MaterialIcon name="work_outline" className="text-[32px] text-outline" />
                  <p className="text-sm font-semibold text-on-surface">
                    No matching job postings right now
                  </p>
                  <p className="text-xs text-on-surface-variant">
                    Check back soon when your Team Lead adds roles for your track.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredJobs.map((job) => {
                    const jobTeam = studentGroups.find((g) => g.id === job.groupId);
                    const theme = getTeamTheme(jobTeam || activeGroup);
                    return (
                      <div
                        key={job.id}
                        style={{
                          background: theme.cardBg,
                          borderColor: theme.cardBorder,
                        }}
                        className="rounded-2xl border p-5 shadow-subtle flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className="text-xs font-bold"
                              style={{ color: theme.dark }}
                            >
                              {job.company}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/85 text-slate-800">
                              {job.type}
                            </span>
                          </div>
                          <h2
                            className="font-headline text-base font-bold"
                            style={{ color: theme.dark }}
                          >
                            {job.title}
                          </h2>
                          {job.location && (
                            <p className="text-xs text-slate-700 inline-flex items-center gap-1">
                              <MaterialIcon name="location_on" className="text-[14px]" />
                              {job.location}
                            </p>
                          )}
                          {job.description && (
                            <p className="text-xs text-slate-700 leading-relaxed">
                              {job.description}
                            </p>
                          )}
                          {(job.skills || []).length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {job.skills.map((sk) => (
                                <span
                                  key={sk}
                                  className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/85 text-slate-800"
                                >
                                  {sk}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div
                          className="pt-3 border-t flex items-center justify-between gap-2"
                          style={{ borderColor: theme.cardBorder }}
                        >
                          <span className="text-[11px] font-semibold text-slate-600 truncate">
                            {jobTeam?.name || activeGroup?.name || ''}
                          </span>
                          {job.link && (
                            <a
                              href={job.link}
                              target="_blank"
                              rel="noreferrer"
                              style={{
                                backgroundColor: theme.primary,
                                color: theme.onPrimary || '#FFFFFF',
                              }}
                              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold hover:opacity-90 shrink-0"
                            >
                              Apply ↗
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SCREEN 2E: GLOBAL WIKI */}
          {studentPage === 'wiki' && <GlobalWikiSection currentActor={studentActor} />}
        </main>
      </div>

      {/* TASK DETAIL MODAL */}
      <ModalWrapper
        open={Boolean(selectedTask)}
        onClose={() => setSelectedTask(null)}
        title={selectedTask?.title || ''}
        subtitle={selectedTask ? `Due ${selectedTask.dueDate}` : ''}
        maxWidth="max-w-xl"
      >
        {selectedTask && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-accent-cyan-soft text-primary">
                {selectedTask.type}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  selectedTask.studentStatus === 'Completed'
                    ? 'bg-success-container text-on-success-container'
                    : 'bg-warning-container text-on-warning-container'
                }`}
              >
                {selectedTask.studentStatus}
              </span>
            </div>

            <div className="rounded-xl border border-outline-variant bg-surface p-4 space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-outline">
                Project Brief from Team Lead
              </h4>
              <p className="text-sm text-on-surface">{selectedTask.instructions}</p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {selectedTask.linkedSkills.map((sk) => (
                  <span
                    key={sk}
                    className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-accent-cyan-soft text-primary"
                  >
                    {sk}
                  </span>
                ))}
              </div>
              {selectedTask.referenceLinks?.length > 0 && (
                <div className="pt-1">
                  {selectedTask.referenceLinks.map((url) => (
                    <a
                      key={url}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-semibold text-primary hover:underline block truncate"
                    >
                      Reference: {url}
                    </a>
                  ))}
                </div>
              )}
            </div>

            {selectedTask.studentStatus === 'Completed' ? (
              <div className="rounded-xl bg-success-container text-on-success-container p-4 text-xs font-semibold space-y-1.5">
                <p>Completed — Your project submission has been recorded.</p>
                {selectedTask.submission?.link && (
                  <p className="font-normal break-all">
                    Submitted link: {selectedTask.submission.link}
                  </p>
                )}
                {selectedTask.submission?.images?.length > 0 && (
                  <p className="font-normal">
                    Submitted files:{' '}
                    {selectedTask.submission.images
                      .map((f) => `${f.name} (${f.sizeKb} KB)`)
                      .join(', ')}
                  </p>
                )}
              </div>
            ) : (
              <form onSubmit={handleSubmitEvidence} className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-1">
                  <h4 className="font-headline text-sm font-bold text-on-surface">
                    Submit Project Evidence
                  </h4>
                  <span className="text-[11px] text-on-surface-variant">
                    Provide a link or upload a document/file
                  </span>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1">
                    Project / GitHub / Live Demo Link (optional if file attached)
                  </label>
                  <input
                    type="url"
                    value={evLink}
                    onChange={(e) => {
                      setEvLink(e.target.value);
                      if (evError) setEvError('');
                    }}
                    placeholder="https://github.com/..."
                    className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1">
                    Evidence Document or Image (PDF, DOCX, PPTX, TXT, ZIP, PNG, JPG, WEBP — up to 5)
                  </label>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.zip,.csv,image/png,image/jpeg,image/webp"
                    multiple
                    onChange={handleImageUpload}
                    className="block w-full text-xs text-on-surface-variant file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-accent-cyan-soft file:text-primary"
                  />
                  {evImages.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-2">
                      {evImages.map((img, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-[11px] flex items-center gap-2"
                        >
                          {img.previewUrl ? (
                            <img
                              src={img.previewUrl}
                              alt={img.name}
                              className="h-7 w-7 rounded object-cover"
                            />
                          ) : (
                            <MaterialIcon name="description" className="text-[16px] text-primary" />
                          )}
                          <span className="truncate max-w-[120px]">{img.name}</span>
                          <span className="text-outline font-mono">{img.sizeKb}KB</span>
                          <button
                            type="button"
                            onClick={() =>
                              setEvImages((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label={`Remove ${img.name}`}
                            className="text-outline hover:text-error"
                          >
                            <MaterialIcon name="close" className="text-[14px]" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                {evError && (
                  <p className="text-xs font-semibold text-error">{evError}</p>
                )}
                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1">
                    Notes (optional)
                  </label>
                  <textarea
                    rows={2}
                    value={evNotes}
                    onChange={(e) => setEvNotes(e.target.value)}
                    placeholder="What did you build or verify?"
                    className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-lg bg-primary text-on-primary py-2.5 text-sm font-semibold hover:bg-primary-container transition"
                >
                  Submit Evidence
                </button>
              </form>
            )}
          </div>
        )}
      </ModalWrapper>

      {/* SHOWCASE YOUR BUILD MODAL */}
      <ModalWrapper
        open={showcaseOpen}
        onClose={() => setShowcaseOpen(false)}
        title="Showcase Your Build"
        subtitle="Share an independent project with your cohort"
      >
        <form onSubmit={handlePublishBuild} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-on-surface mb-1">
              Title With Description
            </label>
            <input
              type="text"
              required
              value={buildTitle}
              onChange={(e) => setBuildTitle(e.target.value)}
              placeholder="e.g., Offline Flashcards PWA with IndexedDB Sync"
              className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-on-surface mb-1">
              GitHub Link / Live Demo Link
            </label>
            <input
              type="url"
              required
              value={buildLink}
              onChange={(e) => setBuildLink(e.target.value)}
              placeholder="https://github.com/..."
              className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-on-surface mb-1">
              Technologies Used
            </label>
            <input
              type="text"
              required
              value={buildTech}
              onChange={(e) => setBuildTech(e.target.value)}
              placeholder="React · Tailwind · Service Workers"
              className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowcaseOpen(false)}
              className="px-4 py-2 rounded-lg border border-outline-variant text-xs font-semibold text-on-surface-variant"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold"
            >
              Publish
            </button>
          </div>
        </form>
      </ModalWrapper>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        style={
          activeGroup
            ? { backgroundColor: activeTheme.soft, borderColor: activeTheme.border }
            : undefined
        }
        className={`lg:hidden fixed bottom-0 inset-x-0 z-30 backdrop-blur border-t pb-safe ${
          activeGroup ? '' : 'bg-surface-bright/95 border-outline-variant'
        }`}
      >
        <div
          className={`grid ${
            activeGroup ? 'grid-cols-6' : 'grid-cols-4'
          } max-w-lg mx-auto`}
        >
          <button
            type="button"
            onClick={() => clearGroupToOverview(false)}
            style={
              studentPage === 'overview' && activeGroup
                ? { color: activeTheme.primary }
                : undefined
            }
            className={`flex flex-col items-center justify-center py-2 px-1 gap-0.5 text-[11px] font-semibold transition ${
              studentPage === 'overview'
                ? activeGroup
                  ? ''
                  : 'text-primary'
                : 'text-on-surface-variant'
            }`}
          >
            <MaterialIcon
              name="dashboard"
              filled={studentPage === 'overview'}
              className="text-[20px]"
            />
            <span>Overview</span>
          </button>

          {activeGroup && (
            <>
              <button
                type="button"
                onClick={() => setStudentPage('tasks')}
                style={
                  studentPage === 'tasks' ? { color: activeTheme.primary } : undefined
                }
                className={`flex flex-col items-center justify-center py-2 px-1 gap-0.5 text-[11px] font-semibold transition ${
                  studentPage === 'tasks' ? '' : 'text-on-surface-variant'
                }`}
              >
                <MaterialIcon
                  name="task_alt"
                  filled={studentPage === 'tasks'}
                  className="text-[20px]"
                />
                <span>Tasks</span>
              </button>

              <button
                type="button"
                onClick={() => setStudentPage('hub')}
                style={
                  studentPage === 'hub' ? { color: activeTheme.primary } : undefined
                }
                className={`flex flex-col items-center justify-center py-2 px-1 gap-0.5 text-[11px] font-semibold transition ${
                  studentPage === 'hub' ? '' : 'text-on-surface-variant'
                }`}
              >
                <MaterialIcon
                  name="forum"
                  filled={studentPage === 'hub'}
                  className="text-[20px]"
                />
                <span>Hub</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setStudentPage('jobs')}
            style={
              studentPage === 'jobs' && activeGroup
                ? { color: activeTheme.primary }
                : undefined
            }
            className={`flex flex-col items-center justify-center py-2 px-1 gap-0.5 text-[11px] font-semibold transition ${
              studentPage === 'jobs'
                ? activeGroup
                  ? ''
                  : 'text-primary'
                : 'text-on-surface-variant'
            }`}
          >
            <MaterialIcon
              name="work"
              filled={studentPage === 'jobs'}
              className="text-[20px]"
            />
            <span>Jobs</span>
          </button>

          <button
            type="button"
            onClick={() => navigateWiki('/wiki')}
            style={
              studentPage === 'wiki' && activeGroup
                ? { color: activeTheme.primary }
                : undefined
            }
            className={`flex flex-col items-center justify-center py-2 px-1 gap-0.5 text-[11px] font-semibold transition ${
              studentPage === 'wiki'
                ? activeGroup
                  ? ''
                  : 'text-primary'
                : 'text-on-surface-variant'
            }`}
          >
            <MaterialIcon
              name="menu_book"
              filled={studentPage === 'wiki'}
              className="text-[20px]"
            />
            <span>Wiki</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            className="flex flex-col items-center justify-center py-2 px-1 gap-0.5 text-[11px] font-semibold text-on-surface-variant"
          >
            <MaterialIcon name="menu" className="text-[20px]" />
            <span>Menu</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
