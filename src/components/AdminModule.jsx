import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { getLocalTodayIso, useApp } from '../context/AppContext';
import { getTeamTheme } from '../data/teamThemes';
import GlobalWikiSection from './GlobalWikiSection';
import { MaterialIcon, ModalWrapper } from './SharedUI';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export default function AdminModule() {
  const {
    data,
    profile,
    memberships,
    allProfiles,
    adminPage,
    setAdminPage,
    navigateWiki,
    adminHubTab,
    setAdminHubTab,
    addTeam,
    updateTeam,
    archiveTeam,
    approveMembership,
    rejectMembership,
    addStudentToTeam,
    transferStudent,
    removeStudentFromTeam,
    importStudentsFromExcel,
    addOrUpdateStudentUser,
    deleteStudentUser,
    updateAdminProfile,
    acceptTalkUp,
    declineTalkUp,
    signOut,
    clearAllData,
    showToast,
  } = useApp();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Students & Teams state
  const [teamSearch, setTeamSearch] = useState('');
  const [selectedTeamId, setSelectedTeamId] = useState(null);
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [editingTeam, setEditingTeam] = useState(null);
  const [teamForm, setTeamForm] = useState({
    name: '',
    leadName: '',
    leadDno: '',
    leadEmail: '',
    temporaryPassword: '',
    description: '',
  });
  const [teamBusy, setTeamBusy] = useState(false);
  const [teamError, setTeamError] = useState('');
  const [showTempPass, setShowTempPass] = useState(false);
  const [leadSearchActive, setLeadSearchActive] = useState(false);
  const [leadSearchQuery, setLeadSearchQuery] = useState('');
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [addStudentOpen, setAddStudentOpen] = useState(false);
  const [studentForm, setStudentForm] = useState({ dno: '', name: '', email: '', password: '' });
  const [transferTarget, setTransferTarget] = useState(null);
  const [transferDestId, setTransferDestId] = useState('');

  // User Management (CSV/Excel + Unique D.No) state
  const [userSearch, setUserSearch] = useState('');
  const [excelRows, setExcelRows] = useState([]);
  const [excelFileName, setExcelFileName] = useState('');
  const [manualUserOpen, setManualUserOpen] = useState(false);
  const [addStudentMode, setAddStudentMode] = useState('choose'); // 'choose' | 'manual' | 'csv'
  const [manualUserForm, setManualUserForm] = useState({
    dno: '',
    name: '',
    email: '',
    password: '',
  });
  const [manualUserError, setManualUserError] = useState('');
  const [deleteUserTarget, setDeleteUserTarget] = useState(null);

  // Admin Profile state
  const [adminProfForm, setAdminProfForm] = useState({
    name: profile?.full_name || data.adminConfig?.name || 'Program Admin',
    username: data.adminConfig?.username || 'admin',
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [adminProfError, setAdminProfError] = useState('');
  const [adminProfSuccess, setAdminProfSuccess] = useState('');
  const [adminProfBusy, setAdminProfBusy] = useState(false);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [profileStudent, setProfileStudent] = useState(null);

  // Hub state
  const [hubSearch, setHubSearch] = useState('');
  const [hubTalkFilter, setHubTalkFilter] = useState('All'); // 'All' | 'Pending' | 'Scheduled' | 'Completed' | 'Rejected'
  const [calYear, setCalYear] = useState(2026);
  const [calMonth, setCalMonth] = useState(11);
  const [selectedCalDate, setSelectedCalDate] = useState(null);
  const [declineTarget, setDeclineTarget] = useState(null);
  const [declineReason, setDeclineReason] = useState('');
  const [scheduleTarget, setScheduleTarget] = useState(null);
  const [scheduleError, setScheduleError] = useState('');
  const [scheduleForm, setScheduleForm] = useState({
    date: '',
    time: '06:00 PM',
    meetingLink: '',
  });
  const todayIso = getLocalTodayIso();

  const activeTeams = useMemo(
    () => data.teams.filter((t) => !t.archived),
    [data.teams]
  );

  const pendingTalkUps = useMemo(
    () => data.talks.filter((t) => t.status === 'Lead approved'),
    [data.talks]
  );

  const hubTalkUps = useMemo(
    () =>
      data.talks.filter((t) =>
        ['Pending', 'Lead approved', 'Scheduled', 'Completed', 'Rejected'].includes(t.status)
      ),
    [data.talks]
  );

  const upcomingMeetups = useMemo(
    () =>
      data.meetups
        .filter((m) => m.status === 'Scheduled')
        .sort((a, b) => a.date.localeCompare(b.date)),
    [data.meetups]
  );

  const filteredTeams = useMemo(() => {
    const q = teamSearch.trim().toLowerCase();
    if (!q) return activeTeams;
    return activeTeams.filter((t) => {
      const roster = data.students.filter((s) => s.groupIds.includes(t.id));
      return (
        t.name.toLowerCase().includes(q) ||
        t.leadName.toLowerCase().includes(q) ||
        roster.some((s) => s.name.toLowerCase().includes(q))
      );
    });
  }, [activeTeams, data.students, teamSearch]);

  const selectedTeam = activeTeams.find((t) => t.id === selectedTeamId) || null;

  const filteredTalkUps = useMemo(() => {
    const q = hubSearch.trim().toLowerCase();
    return hubTalkUps.filter((t) => {
      if (hubTalkFilter === 'Pending' && t.status !== 'Pending' && t.status !== 'Lead approved') {
        return false;
      }
      if (hubTalkFilter === 'Scheduled' && t.status !== 'Scheduled') return false;
      if (hubTalkFilter === 'Completed' && t.status !== 'Completed') return false;
      if (hubTalkFilter === 'Rejected' && t.status !== 'Rejected') return false;
      if (!q) return true;
      return (
        t.topic.toLowerCase().includes(q) ||
        t.requesterName.toLowerCase().includes(q) ||
        t.teamName.toLowerCase().includes(q)
      );
    });
  }, [hubTalkUps, hubTalkFilter, hubSearch]);

  const filteredMeetups = useMemo(() => {
    const q = hubSearch.trim().toLowerCase();
    return upcomingMeetups.filter((m) => {
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.teamName.toLowerCase().includes(q) ||
        m.leadName.toLowerCase().includes(q)
      );
    });
  }, [upcomingMeetups, hubSearch]);

  // Calendar event aggregation (TalkUps and Meetups)
  const calendarMap = useMemo(() => {
    const map = {};
    data.talks
      .filter((t) => t.status === 'Scheduled' || t.status === 'Completed')
      .forEach((t) => {
        const d = t.scheduledDate;
        if (!d) return;
        if (!map[d]) map[d] = { talks: [], meetups: [] };
        map[d].talks.push(t);
      });
    upcomingMeetups.forEach((m) => {
      if (!map[m.date]) map[m.date] = { talks: [], meetups: [] };
      map[m.date].meetups.push(m);
    });
    return map;
  }, [data.talks, upcomingMeetups]);

  const openAddTeam = () => {
    setEditingTeam(null);
    setShowTempPass(false);
    setLeadSearchActive(false);
    setLeadSearchQuery('');
    setTeamError('');
    setTeamForm({
      name: '',
      leadName: '',
      leadDno: '',
      leadEmail: '',
      temporaryPassword: '',
      description: '',
    });
    setTeamModalOpen(true);
  };

  const openEditTeam = (team) => {
    setEditingTeam(team);
    setShowTempPass(false);
    setLeadSearchActive(false);
    setLeadSearchQuery('');
    setTeamError('');
    setTeamForm({
      name: team.name,
      leadName: team.leadName,
      leadDno: team.leadDno || '',
      leadEmail: team.leadEmail || '',
      temporaryPassword: team.temporaryPassword || '',
      description: team.description,
    });
    setTeamModalOpen(true);
  };

  const handleExcelFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setExcelFileName(file.name);
    try {
      const buf = await file.arrayBuffer();
      const workbook = XLSX.read(buf, { type: 'array' });
      const firstSheet = workbook.SheetNames[0];
      const rows = XLSX.utils.sheet_to_json(workbook.Sheets[firstSheet], { defval: '' });

      const normalized = rows.map((row, idx) => {
        const lowerMap = {};
        Object.keys(row).forEach((k) => {
          lowerMap[k.trim().toLowerCase().replace(/[\s._-]+/g, '')] = row[k];
        });
        const dno = String(
          lowerMap.dno || lowerMap.regno || lowerMap.rollno || lowerMap.id || ''
        )
          .trim()
          .toUpperCase();
        const name = String(
          lowerMap.name || lowerMap.fullname || lowerMap.studentname || ''
        ).trim();
        const password = String(
          lowerMap.password || lowerMap.pass || lowerMap.pwd || ''
        ).trim();
        const email = String(lowerMap.email || lowerMap.mail || '').trim().toLowerCase();
        return {
          rowNum: idx + 2,
          dno,
          name,
          password,
          email,
          valid: Boolean(dno && name && password),
        };
      });

      setExcelRows(normalized);
      if (normalized.length === 0) {
        showToast('No rows found in the uploaded Excel file.', 'info');
      }
    } catch (err) {
      showToast(`Could not parse Excel file: ${err?.message || 'Invalid file'}`, 'info');
      setExcelRows([]);
    }
  };

  const downloadSampleExcel = () => {
    const sample = [
      { dno: '24UCS201', name: 'Meera Krishnan', password: 'pass123' },
      { dno: '24UCS202', name: 'Vikram Menon', password: 'pass456' },
    ];
    const ws = XLSX.utils.json_to_sheet(sample);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Students');
    XLSX.writeFile(wb, 'g2r2_students_template.xlsx');
  };

  const adminActor = {
    id: profile?.user_id || data.adminConfig?.id || 'admin-default',
    name: profile?.full_name || data.adminConfig?.name || 'Program Admin',
    email: profile?.email || data.adminConfig?.email || 'admin@g2r2.edu',
    role: 'Admin',
    groups: activeTeams,
  };

  const navContent = (
    <div className="flex flex-col h-full bg-white border-r border-admin-outline-variant">
      <div className="p-4 border-b border-admin-outline-variant flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="h-9 w-9 rounded-xl bg-purple-pink-gradient text-white flex items-center justify-center shadow-sm">
            <MaterialIcon name="school" className="text-[20px]" />
          </span>
          <div>
            <span className="font-admin-headline font-bold text-sm text-admin-ink block leading-none">
              G2R2 Folks
            </span>
            <span className="text-[11px] font-semibold text-admin-ink-variant">
              Admin Portal
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1 rounded-lg text-admin-ink-variant"
          aria-label="Close navigation"
        >
          <MaterialIcon name="close" />
        </button>
      </div>

      {/* Admin Navigation */}
      <div className="p-3 flex-1 space-y-1.5">
        <button
          type="button"
          onClick={() => {
            setAdminPage('teams');
            setSelectedTeamId(null);
            setMobileNavOpen(false);
          }}
          className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-semibold transition ${adminPage === 'teams'
            ? 'bg-admin-primary text-white shadow-sm'
            : 'text-admin-ink-variant hover:bg-admin-surface-low hover:text-admin-ink'
            }`}
        >
          <MaterialIcon name="groups" className="text-[19px]" />
          Students &amp; Teams
        </button>

        <button
          type="button"
          onClick={() => {
            setAdminPage('users');
            setMobileNavOpen(false);
          }}
          className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-semibold transition ${adminPage === 'users'
            ? 'bg-admin-primary text-white shadow-sm'
            : 'text-admin-ink-variant hover:bg-admin-surface-low hover:text-admin-ink'
            }`}
        >
          <MaterialIcon name="upload_file" className="text-[19px]" />
          User Management
        </button>

        <button
          type="button"
          onClick={() => {
            setAdminPage('hub');
            setMobileNavOpen(false);
          }}
          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-semibold transition ${adminPage === 'hub'
            ? 'bg-admin-primary text-white shadow-sm'
            : 'text-admin-ink-variant hover:bg-admin-surface-low hover:text-admin-ink'
            }`}
        >
          <span className="inline-flex items-center gap-2.5">
            <MaterialIcon name="hub" className="text-[19px]" />
            Hub
          </span>
          {pendingTalkUps.length > 0 && (
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${adminPage === 'hub'
                ? 'bg-white/20 text-white'
                : 'bg-admin-secondary text-white'
                }`}
            >
              {pendingTalkUps.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            navigateWiki('/wiki');
            setMobileNavOpen(false);
          }}
          className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-semibold transition ${adminPage === 'wiki'
            ? 'bg-admin-primary text-white shadow-sm'
            : 'text-admin-ink-variant hover:bg-admin-surface-low hover:text-admin-ink'
            }`}
        >
          <MaterialIcon name="menu_book" className="text-[19px]" />
          Wiki
        </button>

        <button
          type="button"
          onClick={() => {
            setAdminProfError('');
            setAdminProfSuccess('');
            setAdminProfForm({
              name: profile?.full_name || data.adminConfig?.name || 'Program Admin',
              username: data.adminConfig?.username || 'admin',
              currentPassword: '',
              newPassword: '',
              confirmPassword: '',
            });
            setAdminPage('profile');
            setMobileNavOpen(false);
          }}
          className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-semibold transition ${adminPage === 'profile'
            ? 'bg-admin-primary text-white shadow-sm'
            : 'text-admin-ink-variant hover:bg-admin-surface-low hover:text-admin-ink'
            }`}
        >
          <MaterialIcon name="manage_accounts" className="text-[19px]" />
          Profile
        </button>
      </div>

      <div className="p-3 border-t border-admin-outline-variant space-y-2.5">
        <div className="flex items-center gap-2.5 px-2 py-1.5">
          <div className="h-9 w-9 rounded-full bg-admin-inverse text-white text-xs font-bold flex items-center justify-center shrink-0">
            {profile?.initials || 'PA'}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-admin-ink truncate">
              {profile?.full_name || data.adminConfig?.name || 'Program Admin'}
            </p>
            <p className="text-[11px] font-admin-mono text-admin-ink-variant truncate">
              @{data.adminConfig?.username || 'admin'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            if (
              window.confirm(
                'Clear all workspace data for the entire cohort? This will reset teams, students, tasks, and submissions in the database.'
              )
            ) {
              clearAllData();
            }
          }}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-admin-outline-variant text-[11px] font-semibold text-admin-ink-variant hover:bg-admin-surface-low transition"
        >
          <MaterialIcon name="delete_sweep" className="text-[15px]" />
          Clear All Data
        </button>

        <button
          type="button"
          onClick={signOut}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-error hover:bg-error-container/50 transition"
        >
          <MaterialIcon name="logout" className="text-[16px]" />
          Sign out
        </button>
      </div>
    </div>
  );

  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const firstDayOffset = new Date(calYear, calMonth, 1).getDay();

  return (
    <div className="min-h-[100dvh] bg-admin-surface text-admin-ink flex">
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {navContent}
      </aside>

      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-admin-ink/40"
          onClick={() => setMobileNavOpen(false)}
        >
          <div className="w-64 h-full" onClick={(e) => e.stopPropagation()}>
            {navContent}
          </div>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="lg:hidden sticky top-0 z-20 bg-admin-surface/95 backdrop-blur border-b border-admin-outline-variant px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="p-1.5 rounded-lg border border-admin-outline-variant bg-white text-admin-ink"
              aria-label="Open menu"
            >
              <MaterialIcon name="menu" />
            </button>
            <span className="font-admin-headline font-bold text-sm text-admin-ink">
              G2R2 Folks Admin
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8 lg:pb-8 max-w-6xl w-full mx-auto space-y-6">
          {/* SCREEN B: STUDENTS & TEAMS */}
          {adminPage === 'teams' && (
            <div className="space-y-6 animate-surface-enter">
              {!selectedTeam ? (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h1 className="font-admin-headline text-2xl sm:text-3xl font-bold text-admin-ink">
                        Students &amp; Teams
                      </h1>
                      <p className="text-sm text-admin-ink-variant mt-1">
                        Create squads, assign team leads, and manage student rosters
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={openAddTeam}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-purple-pink-gradient text-white text-sm font-semibold hover:opacity-95 transition shadow-admin-card"
                    >
                      <MaterialIcon name="add" className="text-[18px]" />
                      Add New Team
                    </button>
                  </div>

                  <div className="relative max-w-md">
                    <MaterialIcon
                      name="search"
                      className="text-[18px] text-admin-outline absolute left-3 top-1/2 -translate-y-1/2"
                    />
                    <input
                      type="search"
                      value={teamSearch}
                      onChange={(e) => setTeamSearch(e.target.value)}
                      placeholder="Search teams, leaders, or students"
                      className="w-full rounded-lg border border-admin-outline-variant bg-white pl-9 pr-3 py-2 text-sm"
                    />
                  </div>

                  {filteredTeams.length === 0 ? (
                    <div className="rounded-2xl bg-white border border-admin-outline-variant p-10 text-center space-y-3 shadow-admin-card">
                      <div className="h-12 w-12 rounded-xl bg-admin-surface-low text-admin-navy mx-auto flex items-center justify-center">
                        <MaterialIcon name="groups" className="text-[26px]" />
                      </div>
                      <h2 className="font-admin-headline text-base font-bold text-admin-ink">
                        No teams yet
                      </h2>
                      <p className="text-xs text-admin-ink-variant max-w-sm mx-auto">
                        Create your first team and assign a Team Lead with a temporary
                        password to get started.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {filteredTeams.map((team) => {
                        const roster = data.students.filter((s) =>
                          s.groupIds.includes(team.id)
                        );
                        const theme = getTeamTheme(team);
                        return (
                          <div
                            key={team.id}
                            style={{
                              background: theme.cardBg,
                              borderColor: theme.cardBorder,
                            }}
                            className="rounded-2xl border p-5 shadow-admin-card flex flex-col justify-between gap-4 transition hover:shadow-md"
                          >
                            <div className="space-y-3">
                              <div>
                                <div className="flex items-center justify-between gap-2 mb-1.5">
                                  <span
                                    className="px-2.5 py-0.5 rounded-full text-[10px] font-admin-mono font-bold bg-white/80"
                                    style={{ color: theme.text }}
                                  >
                                    {team.teamCode || team.id}
                                  </span>
                                </div>
                                <h2
                                  className="font-admin-headline text-base font-bold"
                                  style={{ color: theme.dark }}
                                >
                                  {team.name}
                                </h2>
                                <p className="text-xs text-slate-700 mt-1 line-clamp-2">
                                  {team.description}
                                </p>
                              </div>

                              <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                                <div className="rounded-lg bg-white/65 px-2.5 py-1.5">
                                  <span className="text-slate-500 block text-[10px]">
                                    Team lead
                                  </span>
                                  <span className="font-semibold text-slate-900">
                                    {team.leadName}
                                  </span>
                                </div>
                                <div className="rounded-lg bg-white/65 px-2.5 py-1.5">
                                  <span className="text-slate-500 block text-[10px]">
                                    Students
                                  </span>
                                  <span className="font-semibold text-slate-900 tabular-nums">
                                    {roster.length} enrolled
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div
                              className="pt-3 border-t flex items-center justify-between gap-2 text-xs"
                              style={{ borderColor: theme.cardBorder }}
                            >
                              <button
                                type="button"
                                onClick={() => setSelectedTeamId(team.id)}
                                className="font-bold hover:underline"
                                style={{ color: theme.dark }}
                              >
                                View roster →
                              </button>
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => openEditTeam(team)}
                                  className="font-semibold text-slate-700 hover:text-slate-950"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setArchiveTarget(team)}
                                  className="font-semibold text-error hover:underline"
                                >
                                  Archive
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              ) : (
                /* TEAM DETAIL / ROSTER VIEW */
                (() => {
                  const roster = data.students.filter((s) =>
                    s.groupIds.includes(selectedTeam.id)
                  );
                  const tasksCount = data.tasks.filter(
                    (t) => t.groupId === selectedTeam.id
                  ).length;
                  const meetupsCount = data.meetups.filter(
                    (m) => m.groupId === selectedTeam.id
                  ).length;
                  const talkUpsCount = data.talks.filter(
                    (t) => t.groupId === selectedTeam.id
                  ).length;

                  return (
                    <div className="space-y-6 animate-surface-enter">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => setSelectedTeamId(null)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-admin-primary hover:underline"
                        >
                          ← All teams
                        </button>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditTeam(selectedTeam)}
                            className="px-3.5 py-2 rounded-lg border border-admin-outline-variant bg-white text-xs font-semibold text-admin-ink"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setStudentForm({ dno: '', name: '', email: '', password: '' });
                              setAddStudentOpen(true);
                            }}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-admin-primary text-white text-xs font-semibold hover:bg-admin-primary-container"
                          >
                            <MaterialIcon name="person_add" className="text-[16px]" />
                            Add student
                          </button>
                        </div>
                      </div>

                      {/* Team Summary Card */}
                      {(() => {
                        const teamTheme = getTeamTheme(selectedTeam);
                        return (
                          <div
                            style={{
                              background: teamTheme.cardBg,
                              borderColor: teamTheme.cardBorder,
                            }}
                            className="rounded-2xl border p-6 shadow-admin-card space-y-5"
                          >
                            <div className="flex flex-wrap items-start gap-4">
                              <div className="space-y-1 flex-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className="px-2.5 py-0.5 rounded-full text-[11px] font-admin-mono font-bold bg-white/80"
                                    style={{ color: teamTheme.text }}
                                  >
                                    ID: {selectedTeam.teamCode || selectedTeam.id}
                                  </span>
                                </div>
                                <h1 className="font-admin-headline text-xl sm:text-2xl font-bold text-admin-ink">
                                  {selectedTeam.name}
                                </h1>
                                <p className="text-sm text-admin-ink-variant">
                                  {selectedTeam.description}
                                </p>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-admin-outline-variant">
                              <div className="rounded-xl bg-admin-surface-low p-3">
                                <span className="text-[11px] text-admin-ink-variant block">
                                  Team lead
                                </span>
                                <span className="text-sm font-bold text-admin-ink">
                                  {selectedTeam.leadName}
                                </span>
                              </div>
                              <div className="rounded-xl bg-admin-surface-low p-3">
                                <span className="text-[11px] text-admin-ink-variant block">
                                  Assigned tasks
                                </span>
                                <span className="font-admin-mono text-lg font-bold text-admin-ink tabular-nums">
                                  {tasksCount}
                                </span>
                              </div>
                              <div className="rounded-xl bg-admin-surface-low p-3">
                                <span className="text-[11px] text-admin-ink-variant block">
                                  No. of meetups
                                </span>
                                <span className="font-admin-mono text-lg font-bold text-admin-ink tabular-nums">
                                  {meetupsCount}
                                </span>
                              </div>
                              <div className="rounded-xl bg-admin-surface-low p-3">
                                <span className="text-[11px] text-admin-ink-variant block">
                                  No. of TalkUps
                                </span>
                                <span className="font-admin-mono text-lg font-bold text-admin-ink tabular-nums">
                                  {talkUpsCount}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })()}

                      {/* Active Tasks (Due Date Not Completed) */}
                      {(() => {
                        const todayIso = new Date().toISOString().slice(0, 10);
                        const activeDueTasks = data.tasks.filter(
                          (t) =>
                            t.groupId === selectedTeam.id &&
                            (!t.dueDate || t.dueDate >= todayIso)
                        );
                        return (
                          <div className="rounded-2xl bg-white border border-admin-outline-variant p-5 shadow-admin-card space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <h2 className="font-admin-headline text-base font-bold text-admin-ink">
                                  Active Tasks (Due Date Open) ({activeDueTasks.length})
                                </h2>
                                <p className="text-xs text-admin-ink-variant">
                                  Tasks assigned to this team whose due date has not ended yet
                                </p>
                              </div>
                            </div>
                            {activeDueTasks.length === 0 ? (
                              <p className="text-xs text-admin-ink-variant">
                                No upcoming tasks with open due dates.
                              </p>
                            ) : (
                              <div className="divide-y divide-admin-outline-variant">
                                {activeDueTasks.map((t) => {
                                  const subs = data.submissions.filter(
                                    (s) =>
                                      s.taskId === t.id &&
                                      ['Completed', 'Approved', 'Submitted'].includes(s.status)
                                  );
                                  const pendingCnt = Math.max(0, roster.length - subs.length);
                                  return (
                                    <div
                                      key={t.id}
                                      className="py-3 flex flex-wrap items-center justify-between gap-3"
                                    >
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-admin-navy-container text-admin-on-navy">
                                            {t.type}
                                          </span>
                                          <span className="text-sm font-semibold text-admin-ink truncate">
                                            {t.title}
                                          </span>
                                        </div>
                                        <p className="text-xs text-admin-ink-variant mt-0.5 line-clamp-1">
                                          {t.instructions}
                                        </p>
                                      </div>
                                      <div className="flex items-center gap-2 text-xs shrink-0 tabular-nums">
                                        <span className="font-admin-mono text-admin-ink-variant">
                                          Due {t.dueDate}
                                        </span>
                                        <span className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-semibold text-[11px]">
                                          {subs.length} Done
                                        </span>
                                        <span className="px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container font-semibold text-[11px]">
                                          {pendingCnt} Pending
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {/* Pending Membership Requests */}
                      {(() => {
                        const pendingRequests = memberships.filter(
                          (m) =>
                            m.group_id === selectedTeam.id &&
                            m.membership_role === 'member' &&
                            m.status === 'pending'
                        );
                        if (pendingRequests.length === 0) return null;
                        return (
                          <div className="rounded-2xl bg-white border border-amber-300 p-5 shadow-admin-card space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <h2 className="font-admin-headline text-base font-bold text-admin-ink">
                                  Pending Membership Requests ({pendingRequests.length})
                                </h2>
                                <p className="text-xs text-admin-ink-variant">
                                  Only approved (active) memberships grant team access.
                                </p>
                              </div>
                            </div>
                            <div className="divide-y divide-admin-outline-variant">
                              {pendingRequests.map((req) => {
                                const prof = allProfiles.find(
                                  (p) => p.user_id === req.user_id
                                );
                                return (
                                  <div
                                    key={req.id}
                                    className="py-3 flex flex-wrap items-center justify-between gap-3"
                                  >
                                    <div className="min-w-0">
                                      <p className="text-sm font-semibold text-admin-ink truncate">
                                        {prof?.full_name || 'Student'}
                                      </p>
                                      <p className="text-xs text-admin-ink-variant font-admin-mono truncate">
                                        {prof?.dno || req.user_id}
                                      </p>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          rejectMembership(selectedTeam.id, req.user_id)
                                        }
                                        className="px-3 py-1.5 rounded-lg border border-error text-error text-xs font-semibold hover:bg-error-container/40"
                                      >
                                        Reject
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          approveMembership(selectedTeam.id, req.user_id)
                                        }
                                        className="px-3 py-1.5 rounded-lg bg-admin-primary text-white text-xs font-semibold hover:bg-admin-primary-container"
                                      >
                                        Approve
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}

                      {/* Student Roster Grid */}
                      <div className="space-y-3">
                        <div>
                          <h2 className="font-admin-headline text-lg font-bold text-admin-ink">
                            Student roster ({roster.length} students)
                          </h2>
                          <p className="text-xs text-admin-ink-variant">
                            Tap a student card to view details
                          </p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                          {roster.map((stu) => (
                            <div
                              key={stu.id}
                              onClick={() => setProfileStudent(stu)}
                              className="cursor-pointer rounded-2xl bg-white border border-admin-outline-variant p-4 shadow-admin-card hover:border-admin-primary/50 transition space-y-3"
                            >
                              <div className="flex items-center gap-3">
                                <span className="h-10 w-10 rounded-full bg-admin-navy text-white text-xs font-bold flex items-center justify-center shrink-0">
                                  {stu.initials}
                                </span>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <h3 className="text-sm font-bold text-admin-ink truncate">
                                      {stu.name}
                                    </h3>
                                  </div>
                                  <p className="text-xs text-admin-ink-variant truncate font-admin-mono">
                                    {stu.dno || 'NO-DNO'}
                                  </p>
                                </div>
                              </div>

                              <div
                                className="pt-2 border-t border-admin-outline-variant flex items-center justify-between text-xs"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() => setProfileStudent(stu)}
                                  className="font-semibold text-admin-primary hover:underline"
                                >
                                  View profile
                                </button>
                                <div className="flex items-center gap-3">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const other = activeTeams.find(
                                        (t) => t.id !== selectedTeam.id
                                      );
                                      setTransferTarget(stu);
                                      setTransferDestId(other?.id || '');
                                    }}
                                    className="font-semibold text-admin-ink-variant hover:text-admin-ink"
                                  >
                                    Transfer
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setRemoveTarget(stu)}
                                    className="font-semibold text-error hover:underline"
                                  >
                                    Remove
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })()
              )}
            </div>
          )}

          {/* SCREEN C: HUB */}
          {adminPage === 'hub' && (
            <div className="space-y-6 animate-surface-enter">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h1 className="font-admin-headline text-2xl sm:text-3xl font-bold text-admin-ink">
                    Hub
                  </h1>
                  <p className="text-sm text-admin-ink-variant mt-1">
                    Calendar overview, TalkUp approvals, and meetup notifications
                  </p>
                </div>

                <div className="relative w-full sm:w-72">
                  <MaterialIcon
                    name="search"
                    className="text-[18px] text-admin-outline absolute left-3 top-1/2 -translate-y-1/2"
                  />
                  <input
                    type="search"
                    value={hubSearch}
                    onChange={(e) => setHubSearch(e.target.value)}
                    placeholder="Search TalkUps or Meetups"
                    className="w-full rounded-lg border border-admin-outline-variant bg-white pl-9 pr-3 py-2 text-sm"
                  />
                </div>
              </div>

              {/* 3-Tab Segmented Control */}
              <div className="inline-flex flex-wrap max-w-full rounded-xl bg-admin-surface-low p-1 border border-admin-outline-variant gap-1">
                {[
                  { id: 'calendar', label: 'Calendar' },
                  { id: 'talkups', label: `TalkUps (${pendingTalkUps.length} pending)` },
                  { id: 'meetups', label: `Meetups (${upcomingMeetups.length} upcoming)` },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setAdminHubTab(tab.id)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${adminHubTab === tab.id
                      ? 'bg-admin-primary text-white shadow-sm'
                      : 'text-admin-ink-variant hover:text-admin-ink'
                      }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* TAB 1: CALENDAR */}
              {adminHubTab === 'calendar' && (
                <div className="space-y-5">
                  <div className="rounded-2xl bg-white border border-admin-outline-variant p-5 shadow-admin-card">
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-admin-outline-variant">
                      <div className="flex items-center gap-4">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-admin-ink">
                          <span className="h-2.5 w-2.5 rounded-sm bg-admin-primary" />
                          TalkUp
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-admin-ink">
                          <span className="h-2.5 w-2.5 rounded-sm bg-admin-secondary" />
                          Meetup
                        </span>
                      </div>

                      <div className="inline-flex items-center gap-1 rounded-lg border border-admin-outline-variant bg-admin-surface px-2 py-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (calMonth === 0) {
                              setCalMonth(11);
                              setCalYear((y) => y - 1);
                            } else setCalMonth((m) => m - 1);
                          }}
                          className="p-0.5 rounded hover:bg-admin-surface-low"
                        >
                          <MaterialIcon name="chevron_left" className="text-[18px]" />
                        </button>
                        <span className="text-xs font-semibold px-2 tabular-nums min-w-[110px] text-center">
                          {MONTH_NAMES[calMonth]} {calYear}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (calMonth === 11) {
                              setCalMonth(0);
                              setCalYear((y) => y + 1);
                            } else setCalMonth((m) => m + 1);
                          }}
                          className="p-0.5 rounded hover:bg-admin-surface-low"
                        >
                          <MaterialIcon name="chevron_right" className="text-[18px]" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-7 gap-1 text-center text-[10px] sm:text-[11px] font-semibold text-admin-outline uppercase mt-4 mb-1">
                      {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                        <div key={d} className="py-1">
                          <span className="sm:hidden">{d.slice(0, 1)}</span>
                          <span className="hidden sm:inline">{d}</span>
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                      {Array.from({ length: firstDayOffset }).map((_, idx) => (
                        <div key={`e-${idx}`} className="h-14 sm:h-20 rounded-lg bg-admin-surface/60" />
                      ))}
                      {Array.from({ length: daysInMonth }).map((_, idx) => {
                        const day = idx + 1;
                        const iso = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(
                          day
                        ).padStart(2, '0')}`;
                        const ev = calendarMap[iso];
                        const isSelected = selectedCalDate === iso;
                        return (
                          <button
                            key={iso}
                            type="button"
                            onClick={() => setSelectedCalDate(iso)}
                            className={`h-14 sm:h-20 rounded-lg border p-1 sm:p-1.5 text-left flex flex-col justify-between transition ${isSelected
                              ? 'border-admin-primary ring-2 ring-admin-primary/25 bg-admin-surface-low'
                              : 'border-admin-outline-variant bg-white hover:bg-admin-surface-low/60'
                              }`}
                          >
                            <span className="text-xs font-semibold tabular-nums">
                              {day}
                            </span>
                            <div className="space-y-0.5 w-full overflow-hidden">
                              {ev?.talks?.length > 0 && (
                                <>
                                  <span className="sm:hidden inline-block px-1 py-0.5 rounded text-[9px] font-semibold bg-admin-primary/10 text-admin-primary leading-none">
                                    {ev.talks.length}T
                                  </span>
                                  <span className="hidden sm:block truncate px-1.5 py-0.5 rounded text-[9px] font-semibold bg-admin-primary/10 text-admin-primary">
                                    {ev.talks.length} TalkUp{ev.talks.length > 1 ? 's' : ''}
                                  </span>
                                </>
                              )}
                              {ev?.meetups?.length > 0 && (
                                <span className="sm:hidden inline-block ml-0.5 px-1 py-0.5 rounded text-[9px] font-semibold bg-admin-secondary/10 text-admin-secondary leading-none">
                                  {ev.meetups.length}M
                                </span>
                              )}
                              {ev?.meetups?.slice(0, 1).map((m) => (
                                <span
                                  key={m.id}
                                  className="hidden sm:block truncate px-1.5 py-0.5 rounded text-[9px] font-semibold bg-admin-secondary/10 text-admin-secondary"
                                >
                                  {m.title}
                                </span>
                              ))}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Date Filtered Results */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-admin-headline text-base font-bold text-admin-ink">
                        {selectedCalDate
                          ? `Events on ${selectedCalDate}`
                          : 'Select a date above to filter TalkUps & Meetups'}
                      </h2>
                      {selectedCalDate && (
                        <button
                          type="button"
                          onClick={() => setSelectedCalDate(null)}
                          className="px-3 py-1 rounded-lg border border-admin-outline-variant bg-white text-xs font-semibold text-admin-primary"
                        >
                          Show all
                        </button>
                      )}
                    </div>

                    {selectedCalDate && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {(calendarMap[selectedCalDate]?.talks || []).map((t) => {
                          const teamObj = activeTeams.find(
                            (tm) => tm.id === t.groupId || tm.name === t.teamName
                          );
                          const theme = getTeamTheme(teamObj);
                          return (
                            <div
                              key={t.id}
                              style={{
                                background: theme.cardBg,
                                borderColor: theme.cardBorder,
                              }}
                              className="rounded-xl border p-4 space-y-2 shadow-admin-card"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white/85"
                                  style={{ color: theme.dark }}
                                >
                                  TalkUp · {t.status === 'Lead approved' ? 'Pending' : t.status}
                                </span>
                                <span
                                  className="text-xs font-admin-mono font-semibold"
                                  style={{ color: theme.text }}
                                >
                                  {t.teamName}
                                </span>
                              </div>
                              <h3 className="text-sm font-bold" style={{ color: theme.dark }}>
                                {t.topic}
                              </h3>
                              <p className="text-xs text-slate-700">{t.reason}</p>
                              {t.status === 'Lead approved' && (
                                <div className="flex gap-2 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setScheduleTarget(t);
                                      setScheduleForm({
                                        date: t.scheduledDate || '',
                                        time: t.scheduledTime || '06:00 PM',
                                        meetingLink: t.meetingLink || '',
                                      });
                                    }}
                                    style={{ backgroundColor: theme.primary, color: theme.onPrimary || '#FFFFFF' }}
                                    className="px-3 py-1.5 rounded-lg text-xs font-semibold hover:opacity-90"
                                  >
                                    Schedule
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDeclineTarget(t);
                                      setDeclineReason('');
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-white/85 border border-error text-error text-xs font-semibold"
                                  >
                                    Decline
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                        {(calendarMap[selectedCalDate]?.meetups || []).map((m) => {
                          const teamObj = activeTeams.find(
                            (tm) => tm.id === m.groupId || tm.name === m.teamName
                          );
                          const theme = getTeamTheme(teamObj);
                          return (
                            <div
                              key={m.id}
                              style={{
                                background: theme.cardBg,
                                borderColor: theme.cardBorder,
                              }}
                              className="rounded-xl border p-4 space-y-2 shadow-admin-card"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white/85"
                                  style={{ color: theme.dark }}
                                >
                                  Meetup · Upcoming
                                </span>
                                <span
                                  className="text-xs font-admin-mono font-semibold"
                                  style={{ color: theme.text }}
                                >
                                  {m.time}
                                </span>
                              </div>
                              <h3 className="text-sm font-bold" style={{ color: theme.dark }}>
                                {m.title}
                              </h3>
                              <p className="text-xs text-slate-700">
                                {m.teamName} · Lead: {m.leadName}
                              </p>
                            </div>
                          );
                        })}
                        {!calendarMap[selectedCalDate]?.talks?.length &&
                          !calendarMap[selectedCalDate]?.meetups?.length && (
                            <p className="text-xs text-admin-ink-variant">
                              No TalkUps or Meetups on {selectedCalDate}.
                            </p>
                          )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: TALKUPS */}
              {adminHubTab === 'talkups' && (
                <div className="space-y-4">
                  {/* Status Filter Pills */}
                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      { id: 'All', label: `All (${hubTalkUps.length})` },
                      {
                        id: 'Pending',
                        label: `Pending (${hubTalkUps.filter((t) => t.status === 'Pending' || t.status === 'Lead approved').length})`,
                      },
                      {
                        id: 'Scheduled',
                        label: `Scheduled (${hubTalkUps.filter((t) => t.status === 'Scheduled').length})`,
                      },
                      {
                        id: 'Completed',
                        label: `Completed (${hubTalkUps.filter((t) => t.status === 'Completed').length})`,
                      },
                      {
                        id: 'Rejected',
                        label: `Rejected (${hubTalkUps.filter((t) => t.status === 'Rejected').length})`,
                      },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setHubTalkFilter(f.id)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${hubTalkFilter === f.id
                            ? 'bg-admin-primary text-white shadow-sm'
                            : 'bg-white border border-admin-outline-variant text-admin-ink-variant hover:text-admin-ink'
                          }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  {filteredTalkUps.length === 0 ? (
                    <div className="rounded-2xl bg-white border border-admin-outline-variant p-8 text-center text-sm text-admin-ink-variant">
                      No {hubTalkFilter === 'All' ? '' : hubTalkFilter.toLowerCase()} TalkUps match right now.
                    </div>
                  ) : (
                    filteredTalkUps.map((t) => {
                      const teamObj = activeTeams.find(
                        (tm) => tm.id === t.groupId || tm.name === t.teamName
                      );
                      const theme = getTeamTheme(teamObj);
                      const statusLabel =
                        t.status === 'Lead approved'
                          ? 'Pending Approval'
                          : t.status === 'Pending'
                            ? 'Awaiting Lead'
                            : t.status;
                      const statusBadgeClass =
                        t.status === 'Completed'
                          ? 'bg-success-container text-on-success-container'
                          : t.status === 'Scheduled'
                            ? 'bg-white text-admin-ink border border-admin-outline-variant'
                            : t.status === 'Rejected'
                              ? 'bg-error-container text-on-error-container'
                              : 'bg-warning-container text-on-warning-container';
                      return (
                        <div
                          key={t.id}
                          style={{
                            background: theme.cardBg,
                            borderColor: theme.cardBorder,
                          }}
                          className="rounded-2xl border p-5 shadow-admin-card space-y-3"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <span
                                className="text-sm font-bold"
                                style={{ color: theme.dark }}
                              >
                                {t.requesterName}
                              </span>
                              <span
                                className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/85"
                                style={{ color: theme.text }}
                              >
                                {t.teamName}
                              </span>
                            </div>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${statusBadgeClass}`}
                            >
                              {statusLabel}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-end justify-between gap-3">
                            <div className="space-y-1 flex-1 min-w-0">
                              <h3
                                className="font-admin-headline text-base font-bold"
                                style={{ color: theme.dark }}
                              >
                                {t.topic}
                              </h3>
                              <p className="text-xs text-slate-700">{t.reason}</p>
                              <p className="text-[11px] font-admin-mono text-slate-600 tabular-nums">
                                Requested by {t.requesterName} · Speaker: {t.preferredSpeaker}
                                {(t.status === 'Scheduled' || t.status === 'Completed') &&
                                  t.scheduledDate
                                  ? ` · Date: ${t.scheduledDate}${t.scheduledTime ? ` (${t.scheduledTime})` : ''
                                  }`
                                  : ''}
                              </p>
                              {t.status === 'Rejected' && (t.adminDeclineReason || t.leadNote) && (
                                <p className="text-xs bg-white/80 rounded-lg px-2.5 py-1.5 text-on-error-container">
                                  <span className="font-semibold">Reason: </span>
                                  {t.adminDeclineReason || t.leadNote}
                                </p>
                              )}
                            </div>

                            {t.status === 'Lead approved' && (
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeclineTarget(t);
                                    setDeclineReason('');
                                  }}
                                  className="px-3.5 py-2 rounded-lg bg-white/85 border border-error text-error text-xs font-semibold hover:bg-error-container/40 transition"
                                >
                                  Decline
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setScheduleTarget(t);
                                    setScheduleError('');
                                    setScheduleForm({
                                      date:
                                        t.scheduledDate && t.scheduledDate >= todayIso
                                          ? t.scheduledDate
                                          : '',
                                      time: t.scheduledTime || '06:00 PM',
                                      meetingLink: t.meetingLink || '',
                                    });
                                  }}
                                  style={{ backgroundColor: theme.primary, color: theme.onPrimary || '#FFFFFF' }}
                                  className="px-4 py-2 rounded-lg text-xs font-semibold hover:opacity-90 transition"
                                >
                                  Schedule TalkUp
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* TAB 3: MEETUPS */}
              {adminHubTab === 'meetups' && (
                <div className="space-y-4">
                  <p className="text-xs font-semibold text-admin-ink-variant">
                    Upcoming meeting notifications — join if you want
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredMeetups.map((m) => {
                      const teamObj = activeTeams.find(
                        (tm) => tm.id === m.groupId || tm.name === m.teamName
                      );
                      const theme = getTeamTheme(teamObj);
                      return (
                        <div
                          key={m.id}
                          style={{
                            background: theme.cardBg,
                            borderColor: theme.cardBorder,
                          }}
                          className="rounded-2xl border p-5 shadow-admin-card flex flex-col justify-between gap-4"
                        >
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold"
                                style={{ backgroundColor: theme.primary, color: theme.onPrimary || '#FFFFFF' }}
                              >
                                Upcoming
                              </span>
                              <span
                                className="text-xs font-admin-mono font-semibold tabular-nums"
                                style={{ color: theme.dark }}
                              >
                                {m.date} · {m.time}
                              </span>
                            </div>
                            <h3
                              className="font-admin-headline text-base font-bold"
                              style={{ color: theme.dark }}
                            >
                              {m.title}
                            </h3>
                            <p className="text-xs text-slate-700">
                              {m.teamName} · Lead: {m.leadName}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-800">
                              <span className="px-2 py-0.5 rounded bg-white/80 font-semibold">
                                {m.format}
                              </span>
                              <span className="text-slate-700 truncate">
                                {m.meetingLink || m.location}
                              </span>
                            </div>
                          </div>

                          <div
                            className="pt-3 border-t flex items-center justify-between gap-2"
                            style={{ borderColor: theme.cardBorder }}
                          >
                            <span className="text-[11px] text-slate-600">
                              Optional to join
                            </span>
                            {m.meetingLink ? (
                              <a
                                href={m.meetingLink}
                                target="_blank"
                                rel="noreferrer"
                                style={{ backgroundColor: theme.primary, color: theme.onPrimary || '#FFFFFF' }}
                                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold hover:opacity-90"
                              >
                                Join meeting
                              </a>
                            ) : (
                              <span
                                className="text-xs font-semibold"
                                style={{ color: theme.dark }}
                              >
                                In-person ({m.location})
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SCREEN D: USER MANAGEMENT (CSV/EXCEL + UNIQUE D.NO) */}
          {adminPage === 'users' && (
            <div className="space-y-6 animate-surface-enter">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h1 className="font-admin-headline text-2xl sm:text-3xl font-bold text-admin-ink">
                    User Management
                  </h1>
                  <p className="text-sm text-admin-ink-variant mt-1">
                    Manage registered students and unique D.No accounts
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setManualUserError('');
                      setManualUserForm({ dno: '', name: '', email: '', password: '' });
                      setExcelRows([]);
                      setExcelFileName('');
                      setAddStudentMode('choose');
                      setManualUserOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-admin-primary text-white text-xs font-semibold hover:bg-admin-primary-container shadow-sm"
                  >
                    <MaterialIcon name="person_add" className="text-[16px]" />
                    Add Student
                  </button>
                </div>
              </div>

              {/* Student Directory (List View) */}
              <div className="rounded-2xl bg-white border border-admin-outline-variant p-5 shadow-admin-card space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-admin-headline text-base font-bold text-admin-ink">
                    Students ({data.students.length})
                  </h2>
                  <div className="relative w-full sm:w-72">
                    <MaterialIcon
                      name="search"
                      className="text-[18px] text-admin-outline absolute left-3 top-1/2 -translate-y-1/2"
                    />
                    <input
                      type="search"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search by D.No or name"
                      className="w-full rounded-lg border border-admin-outline-variant bg-admin-surface pl-9 pr-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-admin-outline-variant overflow-hidden">
                  <div className="hidden md:grid md:grid-cols-12 gap-3 px-4 py-2.5 bg-admin-surface-low text-[11px] font-bold uppercase tracking-wider text-admin-ink-variant border-b border-admin-outline-variant">
                    <div className="col-span-3">D.No</div>
                    <div className="col-span-4">Name</div>
                    <div className="col-span-3">Password</div>
                    <div className="col-span-2 text-right">Action</div>
                  </div>

                  <div className="divide-y divide-admin-outline-variant">
                    {data.students
                      .filter((s) => {
                        const q = userSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          (s.dno || '').toLowerCase().includes(q) ||
                          s.name.toLowerCase().includes(q)
                        );
                      })
                      .map((stu) => (
                        <div
                          key={stu.id}
                          className="px-4 py-3 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-3 items-center hover:bg-admin-surface/60 transition text-xs"
                        >
                          <div className="md:col-span-3 flex items-center justify-between md:block">
                            <span className="inline-block px-2 py-0.5 rounded bg-admin-navy-container text-admin-on-navy text-[11px] font-admin-mono font-bold">
                              {stu.dno || 'NO-DNO'}
                            </span>
                            <button
                              type="button"
                              onClick={() => setDeleteUserTarget(stu)}
                              className="md:hidden text-xs font-semibold text-error hover:underline"
                            >
                              Remove
                            </button>
                          </div>

                          <div className="md:col-span-4 font-semibold text-admin-ink truncate">
                            {stu.name}
                          </div>

                          <div className="md:col-span-3 font-admin-mono text-admin-ink-variant truncate">
                            <span className="md:hidden text-admin-outline mr-1">Password:</span>
                            {stu.password || 'student123'}
                          </div>

                          <div className="hidden md:block md:col-span-2 text-right">
                            <button
                              type="button"
                              onClick={() => setDeleteUserTarget(stu)}
                              className="text-xs font-semibold text-error hover:underline"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SCREEN E: GLOBAL WIKI */}
          {adminPage === 'wiki' && <GlobalWikiSection currentActor={adminActor} />}

          {/* SCREEN F: ADMIN PROFILE & PASSWORD */}
          {adminPage === 'profile' && (
            <div className="space-y-6 animate-surface-enter max-w-xl">
              <div>
                <h1 className="font-admin-headline text-2xl sm:text-3xl font-bold text-admin-ink">
                  Admin Profile
                </h1>
                <p className="text-sm text-admin-ink-variant mt-1">
                  Update your administrator details and change your login password
                </p>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (adminProfBusy) return;
                  setAdminProfError('');
                  setAdminProfSuccess('');
                  if (!adminProfForm.name.trim() || !adminProfForm.username.trim()) {
                    setAdminProfError('Name and Username are required.');
                    return;
                  }
                  if (adminProfForm.newPassword) {
                    if (!adminProfForm.currentPassword) {
                      setAdminProfError('Please enter your current password.');
                      return;
                    }
                    if (adminProfForm.newPassword.length < 6) {
                      setAdminProfError('New password must be at least 6 characters.');
                      return;
                    }
                    if (adminProfForm.newPassword !== adminProfForm.confirmPassword) {
                      setAdminProfError('New passwords do not match.');
                      return;
                    }
                  }
                  setAdminProfBusy(true);
                  try {
                    const res = await updateAdminProfile(adminProfForm);
                    if (!res?.ok) {
                      setAdminProfError(res?.error || 'Could not update profile.');
                      return;
                    }
                    setAdminProfForm((p) => ({
                      ...p,
                      currentPassword: '',
                      newPassword: '',
                      confirmPassword: '',
                    }));
                    setAdminProfSuccess('Admin profile saved.');
                  } finally {
                    setAdminProfBusy(false);
                  }
                }}
                className="rounded-2xl bg-white border border-admin-outline-variant p-6 shadow-admin-card space-y-4"
              >
                <div>
                  <label className="block text-xs font-semibold mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={adminProfForm.name}
                    onChange={(e) =>
                      setAdminProfForm((p) => ({ ...p, name: e.target.value }))
                    }
                    className="w-full rounded-lg border border-admin-outline-variant bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Admin Username *</label>
                  <input
                    type="text"
                    required
                    value={adminProfForm.username}
                    onChange={(e) =>
                      setAdminProfForm((p) => ({ ...p, username: e.target.value }))
                    }
                    className="w-full rounded-lg border border-admin-outline-variant bg-white px-3 py-2 text-sm"
                  />
                </div>

                <div className="pt-3 border-t border-admin-outline-variant space-y-3">
                  <h2 className="font-admin-headline text-sm font-bold text-admin-ink">
                    Change Password
                  </h2>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Current Password {adminProfForm.newPassword ? '*' : '(optional)'}
                    </label>
                    <input
                      type="password"
                      required={Boolean(adminProfForm.newPassword)}
                      value={adminProfForm.currentPassword}
                      onChange={(e) =>
                        setAdminProfForm((p) => ({ ...p, currentPassword: e.target.value }))
                      }
                      className="w-full rounded-lg border border-admin-outline-variant bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        New Password
                      </label>
                      <input
                        type="password"
                        minLength={6}
                        value={adminProfForm.newPassword}
                        onChange={(e) =>
                          setAdminProfForm((p) => ({ ...p, newPassword: e.target.value }))
                        }
                        placeholder="Min 6 characters"
                        className="w-full rounded-lg border border-admin-outline-variant bg-white px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Confirm New Password
                      </label>
                      <input
                        type="password"
                        minLength={6}
                        required={Boolean(adminProfForm.newPassword)}
                        value={adminProfForm.confirmPassword}
                        onChange={(e) =>
                          setAdminProfForm((p) => ({
                            ...p,
                            confirmPassword: e.target.value,
                          }))
                        }
                        className="w-full rounded-lg border border-admin-outline-variant bg-white px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                </div>

                {adminProfError && (
                  <div className="rounded-lg bg-error-container text-on-error-container px-3 py-2 text-xs font-medium">
                    {adminProfError}
                  </div>
                )}
                {adminProfSuccess && (
                  <div className="rounded-lg bg-success-container text-on-success-container px-3 py-2 text-xs font-semibold">
                    {adminProfSuccess}
                  </div>
                )}

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={adminProfBusy}
                    className="px-5 py-2.5 rounded-lg bg-admin-primary text-white text-xs font-semibold hover:bg-admin-primary-container disabled:opacity-60"
                  >
                    {adminProfBusy ? 'Saving...' : 'Save Profile'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </main>
      </div>

      {/* ADD / EDIT TEAM MODAL */}
      <ModalWrapper
        open={teamModalOpen}
        onClose={() => setTeamModalOpen(false)}
        title={editingTeam ? 'Edit Team' : 'Add New Team'}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (teamBusy) return;
            setTeamError('');
            setTeamBusy(true);
            try {
              const res = editingTeam
                ? await updateTeam(editingTeam.id, teamForm)
                : await addTeam(teamForm);
              if (res && !res.ok) {
                setTeamError(res.error || 'Could not save team.');
                return;
              }
              setTeamModalOpen(false);
            } finally {
              setTeamBusy(false);
            }
          }}
          className="space-y-3"
        >
          <div>
            <label className="block text-xs font-semibold mb-1">Team name</label>
            <input
              type="text"
              required
              value={teamForm.name}
              onChange={(e) => setTeamForm((p) => ({ ...p, name: e.target.value }))}
              className="w-full rounded-lg border border-admin-outline-variant bg-white px-3 py-2 text-sm"
            />
          </div>
          {(() => {
            const leadQueryRaw = leadSearchQuery.trim();
            const leadQueryLower = leadQueryRaw.toLowerCase();
            const leadQueryUpper = leadQueryRaw.toUpperCase();
            const leadRecommendations =
              leadSearchActive && leadQueryRaw
                ? data.students
                  .filter(
                    (s) =>
                      String(s.dno || '').toUpperCase().includes(leadQueryUpper) ||
                      String(s.name || '').toLowerCase().includes(leadQueryLower) ||
                      String(s.email || '').toLowerCase().includes(leadQueryLower)
                  )
                  .slice(0, 6)
                : [];

            return (
              <>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Lead D.No (optional — search student or enter D.No)
                  </label>
                  <input
                    type="text"
                    value={teamForm.leadDno}
                    onChange={(e) => {
                      const val = e.target.value;
                      setLeadSearchQuery(val);
                      setLeadSearchActive(true);
                      setTeamForm((p) => ({ ...p, leadDno: val }));
                    }}
                    placeholder="e.g., 24UCS101"
                    className="w-full rounded-lg border border-admin-outline-variant bg-white px-3 py-2 text-sm uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Team lead</label>
                  <input
                    type="text"
                    required
                    value={teamForm.leadName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setLeadSearchQuery(val);
                      setLeadSearchActive(true);
                      setTeamForm((p) => ({ ...p, leadName: val }));
                    }}
                    placeholder="Type student name or select below"
                    className="w-full rounded-lg border border-admin-outline-variant bg-white px-3 py-2 text-sm"
                  />
                  {leadRecommendations.length > 0 && (
                    <div className="mt-1.5 rounded-lg border border-admin-outline-variant bg-slate-50 p-1.5 space-y-1 max-h-44 overflow-y-auto">
                      <p className="px-2 pt-0.5 text-[10px] font-bold uppercase tracking-wider text-admin-ink-variant">
                        Recommended Students ({leadRecommendations.length})
                      </p>
                      {leadRecommendations.map((s) => {
                        const otherLeadTeam = activeTeams.find(
                          (t) =>
                            (!editingTeam || t.id !== editingTeam.id) &&
                            ((s.dno &&
                              t.leadDno &&
                              t.leadDno.toUpperCase() === s.dno.toUpperCase()) ||
                              (t.leadEmail &&
                                s.email &&
                                t.leadEmail.toLowerCase() === s.email.toLowerCase()))
                        );
                        const isLeadElsewhere = Boolean(otherLeadTeam);
                        return (
                          <button
                            key={s.id}
                            type="button"
                            disabled={isLeadElsewhere}
                            onClick={() => {
                              if (isLeadElsewhere) return;
                              setTeamForm((p) => ({
                                ...p,
                                leadDno: s.dno || '',
                                leadName: s.name || '',
                                leadEmail: s.email || '',
                              }));
                              setLeadSearchActive(false);
                            }}
                            className={`w-full text-left rounded-md border px-2.5 py-1.5 flex items-center justify-between gap-2 transition-colors ${isLeadElsewhere
                              ? 'bg-slate-100 border-slate-200 opacity-60 cursor-not-allowed'
                              : 'bg-white hover:bg-purple-50 border-slate-200 hover:border-purple-300'
                              }`}
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-admin-ink truncate">
                                <span className="font-mono text-admin-primary mr-1.5">
                                  {s.dno || 'NO-DNO'}
                                </span>
                                {s.name}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold ${isLeadElsewhere
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-purple-100 text-purple-700'
                                }`}
                            >
                              {isLeadElsewhere ? `Lead: ${otherLeadTeam.name}` : 'Select'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            );
          })()}
          <div>
            <label className="block text-xs font-semibold mb-1">
              Team Lead Password {editingTeam ? '(leave blank to keep current)' : '*'}
            </label>
            <div className="relative">
              <input
                type={showTempPass ? 'text' : 'password'}
                required={!editingTeam}
                minLength={6}
                value={teamForm.temporaryPassword}
                onChange={(e) =>
                  setTeamForm((p) => ({ ...p, temporaryPassword: e.target.value }))
                }
                placeholder="Admin-provided password for Team Lead"
                className="w-full rounded-lg border border-admin-outline-variant bg-white px-3 py-2 pr-10 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowTempPass((s) => !s)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-admin-ink-variant hover:text-admin-ink"
                aria-label="Toggle password visibility"
              >
                <MaterialIcon
                  name={showTempPass ? 'visibility_off' : 'visibility'}
                  className="text-[18px]"
                />
              </button>
            </div>
            <p className="text-[11px] text-admin-ink-variant mt-1">
              Only this Admin-provided password is valid for Team Lead sign-in.
            </p>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Description</label>
            <textarea
              rows={2}
              required
              value={teamForm.description}
              onChange={(e) =>
                setTeamForm((p) => ({ ...p, description: e.target.value }))
              }
              className="w-full rounded-lg border border-admin-outline-variant bg-white px-3 py-2 text-sm"
            />
          </div>
          {teamError && (
            <div className="rounded-lg bg-error-container text-on-error-container px-3 py-2 text-xs font-medium">
              {teamError}
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setTeamModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-admin-outline-variant text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={teamBusy}
              className="px-4 py-2 rounded-lg bg-admin-primary text-white text-xs font-semibold disabled:opacity-60"
            >
              {teamBusy
                ? 'Saving...'
                : editingTeam
                  ? 'Save Changes'
                  : 'Create Team'}
            </button>
          </div>
        </form>
      </ModalWrapper>

      {/* ARCHIVE TEAM MODAL */}
      <ModalWrapper
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        title="Archive Team"
        maxWidth="max-w-sm"
      >
        <p className="text-sm text-admin-ink-variant">
          Archive <strong>{archiveTarget?.name}</strong>? It will be hidden from active
          cohorts.
        </p>
        <div className="flex justify-end gap-2 mt-4">
          <button
            type="button"
            onClick={() => setArchiveTarget(null)}
            className="px-4 py-2 rounded-lg border border-admin-outline-variant text-xs font-semibold"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              archiveTeam(archiveTarget.id);
              setArchiveTarget(null);
            }}
            className="px-4 py-2 rounded-lg bg-error text-white text-xs font-semibold"
          >
            Archive Team
          </button>
        </div>
      </ModalWrapper>

      {/* ADD STUDENT MODAL */}
      <ModalWrapper
        open={addStudentOpen}
        onClose={() => setAddStudentOpen(false)}
        title="Add Student to Team"
        subtitle={selectedTeam?.name}
      >
        {(() => {
          const dnoQuery = studentForm.dno.trim().toUpperCase();
          const nameOrDnoLower = studentForm.dno.trim().toLowerCase();
          const exactDnoMatch = dnoQuery
            ? data.students.find(
              (s) => String(s.dno || '').trim().toUpperCase() === dnoQuery
            )
            : null;
          const dnoRecommendations = dnoQuery
            ? data.students
              .filter(
                (s) =>
                  String(s.dno || '').toUpperCase().includes(dnoQuery) ||
                  String(s.name || '').toLowerCase().includes(nameOrDnoLower)
              )
              .slice(0, 6)
            : [];
          const exactInSelectedTeam = Boolean(
            exactDnoMatch &&
            selectedTeam &&
            (exactDnoMatch.groupIds || []).includes(selectedTeam.id)
          );
          const isAlreadyAutoFilled =
            exactDnoMatch &&
            !exactInSelectedTeam &&
            studentForm.name === (exactDnoMatch.name || '') &&
            studentForm.email === (exactDnoMatch.email || '');

          return (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!selectedTeam || exactInSelectedTeam) return;
                addStudentToTeam(selectedTeam.id, studentForm);
                setAddStudentOpen(false);
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-xs font-semibold mb-1">Unique D.No *</label>
                <input
                  type="text"
                  required
                  value={studentForm.dno}
                  onChange={(e) => {
                    const nextDno = e.target.value;
                    const cleanNext = nextDno.trim().toUpperCase();
                    const matched = cleanNext
                      ? data.students.find(
                        (s) => String(s.dno || '').trim().toUpperCase() === cleanNext
                      )
                      : null;
                    const matchedInTeam = Boolean(
                      matched &&
                      selectedTeam &&
                      (matched.groupIds || []).includes(selectedTeam.id)
                    );
                    if (matched && !matchedInTeam) {
                      setStudentForm({
                        dno: matched.dno || nextDno,
                        name: matched.name || '',
                        email: matched.email || '',
                        password: '',
                      });
                    } else {
                      setStudentForm((p) => ({ ...p, dno: nextDno }));
                    }
                  }}
                  placeholder="Type D.No (e.g., 24UCS105)"
                  className="w-full rounded-lg border border-admin-outline-variant bg-white px-3 py-2 text-sm uppercase"
                />
                {!isAlreadyAutoFilled && dnoRecommendations.length > 0 && (
                  <div className="mt-1.5 rounded-lg border border-admin-outline-variant bg-slate-50 p-1.5 space-y-1 max-h-44 overflow-y-auto">
                    <p className="px-2 pt-0.5 text-[10px] font-bold uppercase tracking-wider text-admin-ink-variant">
                      Recommended Students ({dnoRecommendations.length})
                    </p>
                    {dnoRecommendations.map((s) => {
                      const inSelectedTeam =
                        selectedTeam && (s.groupIds || []).includes(selectedTeam.id);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          disabled={inSelectedTeam}
                          onClick={() => {
                            if (inSelectedTeam) return;
                            setStudentForm({
                              dno: s.dno || '',
                              name: s.name || '',
                              email: s.email || '',
                              password: '',
                            });
                          }}
                          className={`w-full text-left rounded-md border px-2.5 py-1.5 flex items-center justify-between gap-2 transition-colors ${inSelectedTeam
                            ? 'bg-slate-100 border-slate-200 opacity-60 cursor-not-allowed'
                            : 'bg-white hover:bg-purple-50 border-slate-200 hover:border-purple-300'
                            }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-admin-ink truncate">
                              <span className="font-mono text-admin-primary mr-1.5">
                                {s.dno || 'NO-DNO'}
                              </span>
                              {s.name}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold ${inSelectedTeam
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-purple-100 text-purple-700'
                              }`}
                          >
                            {inSelectedTeam ? 'In team' : 'Add'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Student full name *</label>
                <input
                  type="text"
                  required
                  value={studentForm.name}
                  onChange={(e) =>
                    setStudentForm((p) => ({ ...p, name: e.target.value }))
                  }
                  className="w-full rounded-lg border border-admin-outline-variant bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Password
                </label>
                <input
                  type="text"
                  value={studentForm.password}
                  onChange={(e) =>
                    setStudentForm((p) => ({ ...p, password: e.target.value }))
                  }
                  placeholder="Default: student123"
                  className="w-full rounded-lg border border-admin-outline-variant bg-white px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddStudentOpen(false)}
                  className="px-4 py-2 rounded-lg border border-admin-outline-variant text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={exactInSelectedTeam}
                  className="px-4 py-2 rounded-lg bg-admin-primary text-white text-xs font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Add Student
                </button>
              </div>
            </form>
          );
        })()}
      </ModalWrapper>

      {/* TRANSFER STUDENT MODAL */}
      <ModalWrapper
        open={Boolean(transferTarget)}
        onClose={() => setTransferTarget(null)}
        title="Transfer Student"
        subtitle={transferTarget?.name}
        maxWidth="max-w-sm"
      >
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Destination team</label>
            <select
              value={transferDestId}
              onChange={(e) => setTransferDestId(e.target.value)}
              className="w-full rounded-lg border border-admin-outline-variant bg-white px-3 py-2 text-sm"
            >
              {activeTeams
                .filter((t) => t.id !== selectedTeam?.id)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setTransferTarget(null)}
              className="px-4 py-2 rounded-lg border border-admin-outline-variant text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (transferTarget && selectedTeam && transferDestId) {
                  transferStudent(transferTarget.id, selectedTeam.id, transferDestId);
                }
                setTransferTarget(null);
              }}
              className="px-4 py-2 rounded-lg bg-admin-primary text-white text-xs font-semibold"
            >
              Transfer
            </button>
          </div>
        </div>
      </ModalWrapper>

      {/* REMOVE STUDENT MODAL */}
      <ModalWrapper
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        title="Remove Student"
        maxWidth="max-w-sm"
      >
        <p className="text-sm text-admin-ink-variant">
          Remove <strong>{removeTarget?.name}</strong> from{' '}
          <strong>{selectedTeam?.name}</strong>?
        </p>
        <div className="flex justify-end gap-2 mt-4">
          <button
            type="button"
            onClick={() => setRemoveTarget(null)}
            className="px-4 py-2 rounded-lg border border-admin-outline-variant text-xs font-semibold"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (removeTarget && selectedTeam) {
                removeStudentFromTeam(removeTarget.id, selectedTeam.id);
              }
              setRemoveTarget(null);
            }}
            className="px-4 py-2 rounded-lg bg-error text-white text-xs font-semibold"
          >
            Remove
          </button>
        </div>
      </ModalWrapper>

      {/* STUDENT PROFILE MODAL */}
      <ModalWrapper
        open={Boolean(profileStudent)}
        onClose={() => setProfileStudent(null)}
        title={profileStudent?.name || ''}
        subtitle={profileStudent?.dno ? `D.No: ${profileStudent.dno}` : ''}
        maxWidth="max-w-xl"
      >
        {profileStudent && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-admin-navy-container text-admin-on-navy">
                Student
              </span>
              {profileStudent.dno && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-admin-mono font-semibold bg-admin-surface-low text-admin-ink">
                  D.No: {profileStudent.dno}
                </span>
              )}
            </div>

            {(() => {
              const stuTalks = data.talks.filter(
                (t) => t.requesterId === profileStudent.id
              ).length;
              const stuWikis = (data.wikiPosts || []).filter(
                (w) => w.authorId === profileStudent.id
              ).length;
              const stuSubs = data.submissions.filter(
                (s) => s.studentId === profileStudent.id
              );
              const completedSubs = stuSubs.filter((s) =>
                ['Completed', 'Approved', 'Submitted'].includes(s.status)
              );

              return (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-admin-surface-low p-3">
                      <span className="font-admin-mono text-xl font-bold block tabular-nums">
                        {completedSubs.length}
                      </span>
                      <span className="text-xs text-admin-ink-variant">
                        Completed Tasks
                      </span>
                    </div>
                    <div className="rounded-xl bg-admin-surface-low p-3">
                      <span className="font-admin-mono text-xl font-bold block tabular-nums">
                        {stuTalks}
                      </span>
                      <span className="text-xs text-admin-ink-variant">
                        Talk Requests
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h4 className="font-admin-headline text-sm font-bold text-admin-ink">
                      Completed Tasks ({completedSubs.length})
                    </h4>
                    {completedSubs.length === 0 ? (
                      <p className="text-xs text-admin-ink-variant">
                        No completed tasks recorded yet.
                      </p>
                    ) : (
                      completedSubs.map((sub) => {
                        const taskObj = data.tasks.find((t) => t.id === sub.taskId);
                        return (
                          <div
                            key={sub.id}
                            className="rounded-xl border border-admin-outline-variant bg-admin-surface p-3 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div>
                              <p className="text-sm font-semibold text-admin-ink">
                                {taskObj?.title || 'Task'}
                              </p>
                              {sub.link && (
                                <a
                                  href={sub.link}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-xs text-admin-primary hover:underline block"
                                >
                                  {sub.link}
                                </a>
                              )}
                            </div>
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-success-container text-on-success-container">
                              Completed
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
      </ModalWrapper>

      {/* ADD STUDENT MODAL (CHOOSE MANUAL OR CSV UPLOAD) */}
      <ModalWrapper
        open={manualUserOpen}
        onClose={() => setManualUserOpen(false)}
        title="Add Student"
        subtitle={
          addStudentMode === 'choose'
            ? 'Choose how you want to add students'
            : addStudentMode === 'manual'
              ? 'Enter student details manually'
              : 'Import students from CSV or Excel'
        }
      >
        {addStudentMode === 'choose' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-1">
            <button
              type="button"
              onClick={() => setAddStudentMode('manual')}
              className="text-left rounded-xl border border-admin-outline-variant bg-white hover:border-admin-primary hover:bg-purple-50/60 p-4 transition space-y-2"
            >
              <span className="h-10 w-10 rounded-lg bg-purple-100 text-admin-primary flex items-center justify-center">
                <MaterialIcon name="person_add" className="text-[20px]" />
              </span>
              <div>
                <p className="text-sm font-bold text-admin-ink">Manually Add</p>
                <p className="text-xs text-admin-ink-variant mt-0.5">
                  Add one student with D.No, name &amp; password
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setAddStudentMode('csv')}
              className="text-left rounded-xl border border-admin-outline-variant bg-white hover:border-admin-primary hover:bg-purple-50/60 p-4 transition space-y-2"
            >
              <span className="h-10 w-10 rounded-lg bg-pink-100 text-pink-700 flex items-center justify-center">
                <MaterialIcon name="upload_file" className="text-[20px]" />
              </span>
              <div>
                <p className="text-sm font-bold text-admin-ink">Upload CSV / Excel</p>
                <p className="text-xs text-admin-ink-variant mt-0.5">
                  Import a batch via .csv, .xlsx, or .xls
                </p>
              </div>
            </button>
          </div>
        )}

        {addStudentMode !== 'choose' && (
          <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-admin-outline-variant">
            <div className="inline-flex rounded-lg bg-admin-surface-low p-1 gap-1">
              <button
                type="button"
                onClick={() => setAddStudentMode('manual')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition ${addStudentMode === 'manual'
                  ? 'bg-white text-admin-primary shadow-sm'
                  : 'text-admin-ink-variant hover:text-admin-ink'
                  }`}
              >
                Manually Add
              </button>
              <button
                type="button"
                onClick={() => setAddStudentMode('csv')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition ${addStudentMode === 'csv'
                  ? 'bg-white text-admin-primary shadow-sm'
                  : 'text-admin-ink-variant hover:text-admin-ink'
                  }`}
              >
                Upload CSV / Excel
              </button>
            </div>
            <button
              type="button"
              onClick={() => setAddStudentMode('choose')}
              className="text-xs font-semibold text-admin-ink-variant hover:text-admin-ink"
            >
              Back
            </button>
          </div>
        )}

        {addStudentMode === 'manual' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setManualUserError('');
              const res = await addOrUpdateStudentUser(manualUserForm);
              if (!res?.ok) {
                setManualUserError(res?.error || 'Could not save student.');
                return;
              }
              setManualUserOpen(false);
            }}
            className="space-y-3"
          >
            <div>
              <label className="block text-xs font-semibold mb-1">Unique D.No *</label>
              <input
                type="text"
                required
                value={manualUserForm.dno}
                onChange={(e) =>
                  setManualUserForm((p) => ({ ...p, dno: e.target.value }))
                }
                placeholder="e.g., 24UCS201"
                className="w-full rounded-lg border border-admin-outline-variant bg-white px-3 py-2 text-sm uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={manualUserForm.name}
                onChange={(e) =>
                  setManualUserForm((p) => ({ ...p, name: e.target.value }))
                }
                className="w-full rounded-lg border border-admin-outline-variant bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Password *</label>
              <input
                type="text"
                required
                value={manualUserForm.password}
                onChange={(e) =>
                  setManualUserForm((p) => ({ ...p, password: e.target.value }))
                }
                className="w-full rounded-lg border border-admin-outline-variant bg-white px-3 py-2 text-sm"
              />
            </div>
            {manualUserError && (
              <div className="rounded-lg bg-error-container text-on-error-container px-3 py-2 text-xs font-medium">
                {manualUserError}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setManualUserOpen(false)}
                className="px-4 py-2 rounded-lg border border-admin-outline-variant text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-admin-primary text-white text-xs font-semibold"
              >
                Save Student
              </button>
            </div>
          </form>
        )}

        {addStudentMode === 'csv' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-dashed border-admin-outline-variant bg-admin-surface/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-admin-ink">
                  Columns: <code className="font-admin-mono">dno</code>,{' '}
                  <code className="font-admin-mono">name</code>,{' '}
                  <code className="font-admin-mono">password</code>
                </p>
                <button
                  type="button"
                  onClick={downloadSampleExcel}
                  className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-admin-primary hover:underline"
                >
                  <MaterialIcon name="download" className="text-[14px]" />
                  Download sample template
                </button>
              </div>
              <label className="cursor-pointer inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-purple-pink-gradient text-white text-xs font-semibold hover:opacity-95 shrink-0">
                <MaterialIcon name="upload_file" className="text-[16px]" />
                Choose CSV / Excel
                <input
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  onChange={handleExcelFileChange}
                  className="hidden"
                />
              </label>
            </div>

            {excelRows.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-admin-ink truncate">
                    {excelFileName} ({excelRows.filter((r) => r.valid).length} valid of{' '}
                    {excelRows.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setExcelRows([]);
                      setExcelFileName('');
                    }}
                    className="text-admin-ink-variant hover:text-admin-ink font-semibold"
                  >
                    Clear
                  </button>
                </div>

                <div className="max-h-52 overflow-y-auto rounded-xl border border-admin-outline-variant divide-y divide-admin-outline-variant bg-white">
                  {excelRows.map((row, idx) => (
                    <div
                      key={`${row.dno}-${idx}`}
                      className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="px-2 py-0.5 rounded bg-admin-navy-container text-admin-on-navy font-admin-mono font-bold shrink-0">
                          {row.dno || 'NO-DNO'}
                        </span>
                        <span className="font-semibold text-admin-ink truncate">
                          {row.name || 'Missing name'}
                        </span>
                      </div>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold ${row.valid
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-error-container text-on-error-container'
                          }`}
                      >
                        {row.valid ? 'Ready' : 'Invalid'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setManualUserOpen(false)}
                className="px-4 py-2 rounded-lg border border-admin-outline-variant text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={excelRows.filter((r) => r.valid).length === 0}
                onClick={async () => {
                  await importStudentsFromExcel(excelRows);
                  setExcelRows([]);
                  setExcelFileName('');
                  setManualUserOpen(false);
                }}
                className="px-4 py-2 rounded-lg bg-admin-primary text-white text-xs font-semibold disabled:opacity-50"
              >
                Import Students
              </button>
            </div>
          </div>
        )}
      </ModalWrapper>

      {/* CONFIRM REMOVE STUDENT (USER MANAGEMENT) MODAL */}
      <ModalWrapper
        open={Boolean(deleteUserTarget)}
        onClose={() => setDeleteUserTarget(null)}
        title="Confirm Remove Student"
        subtitle={deleteUserTarget?.dno || ''}
        maxWidth="max-w-sm"
      >
        <p className="text-sm text-admin-ink-variant">
          Are you sure you want to remove <strong>{deleteUserTarget?.name}</strong> (
          <span className="font-admin-mono">{deleteUserTarget?.dno || 'NO-DNO'}</span>) from
          User Management? This will also remove them from all assigned teams.
        </p>
        <div className="flex justify-end gap-2 mt-4">
          <button
            type="button"
            onClick={() => setDeleteUserTarget(null)}
            className="px-4 py-2 rounded-lg border border-admin-outline-variant text-xs font-semibold"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (deleteUserTarget) {
                deleteStudentUser(deleteUserTarget.id);
              }
              setDeleteUserTarget(null);
            }}
            className="px-4 py-2 rounded-lg bg-error text-white text-xs font-semibold"
          >
            Remove Student
          </button>
        </div>
      </ModalWrapper>

      {/* SCHEDULE TALKUP MODAL (ADMIN ONLY SETS DATE) */}
      <ModalWrapper
        open={Boolean(scheduleTarget)}
        onClose={() => {
          setScheduleTarget(null);
          setScheduleError('');
        }}
        title="Schedule TalkUp"
        subtitle={scheduleTarget ? `${scheduleTarget.teamName} · ${scheduleTarget.topic}` : ''}
        maxWidth="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!scheduleTarget || !scheduleForm.date) return;
            if (scheduleForm.date < todayIso) {
              setScheduleError('Past dates are not allowed. Please select today or a future date.');
              return;
            }
            const ok = acceptTalkUp(scheduleTarget.id, scheduleForm);
            if (ok !== false) {
              setScheduleError('');
              setScheduleTarget(null);
            }
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Talk Date *</label>
              <input
                type="date"
                required
                min={todayIso}
                value={scheduleForm.date}
                onChange={(e) => {
                  setScheduleForm((p) => ({ ...p, date: e.target.value }));
                  if (scheduleError) setScheduleError('');
                }}
                className="w-full rounded-lg border border-admin-outline-variant bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Time *</label>
              <input
                type="text"
                required
                value={scheduleForm.time}
                onChange={(e) =>
                  setScheduleForm((p) => ({ ...p, time: e.target.value }))
                }
                placeholder="06:00 PM"
                className="w-full rounded-lg border border-admin-outline-variant bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Meeting Link (optional)</label>
            <input
              type="url"
              value={scheduleForm.meetingLink}
              onChange={(e) =>
                setScheduleForm((p) => ({ ...p, meetingLink: e.target.value }))
              }
              placeholder="https://meet.google.com/..."
              className="w-full rounded-lg border border-admin-outline-variant bg-white px-3 py-2 text-sm"
            />
          </div>
          {scheduleError && (
            <p className="text-xs font-semibold text-error">{scheduleError}</p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setScheduleTarget(null)}
              className="px-4 py-2 rounded-lg border border-admin-outline-variant text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-admin-primary text-white text-xs font-semibold"
            >
              Confirm &amp; Schedule
            </button>
          </div>
        </form>
      </ModalWrapper>

      {/* DECLINE TALKUP MODAL */}
      <ModalWrapper
        open={Boolean(declineTarget)}
        onClose={() => setDeclineTarget(null)}
        title="Decline TalkUp"
        subtitle={declineTarget?.topic}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!declineReason.trim()) return;
            declineTalkUp(declineTarget.id, declineReason.trim());
            setDeclineTarget(null);
          }}
          className="space-y-3"
        >
          <div>
            <label className="block text-xs font-semibold mb-1">
              Reason for declining (visible to student) *
            </label>
            <textarea
              rows={3}
              required
              value={declineReason}
              onChange={(e) => setDeclineReason(e.target.value)}
              placeholder="Explain why this TalkUp cannot be scheduled right now..."
              className="w-full rounded-lg border border-admin-outline-variant bg-white px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeclineTarget(null)}
              className="px-4 py-2 rounded-lg border border-admin-outline-variant text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-error text-white text-xs font-semibold"
            >
              Confirm Decline
            </button>
          </div>
        </form>
      </ModalWrapper>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-admin-outline-variant pb-safe"
      >
        <div className="grid grid-cols-5 max-w-lg mx-auto">
          <button
            type="button"
            onClick={() => {
              setAdminPage('teams');
              setSelectedTeamId(null);
            }}
            className={`flex flex-col items-center justify-center py-2 px-1 gap-0.5 text-[11px] font-semibold transition ${adminPage === 'teams' ? 'text-admin-primary' : 'text-admin-ink-variant'
              }`}
          >
            <MaterialIcon
              name="groups"
              filled={adminPage === 'teams'}
              className="text-[20px]"
            />
            <span>Teams</span>
          </button>

          <button
            type="button"
            onClick={() => setAdminPage('users')}
            className={`flex flex-col items-center justify-center py-2 px-1 gap-0.5 text-[11px] font-semibold transition ${adminPage === 'users' ? 'text-admin-primary' : 'text-admin-ink-variant'
              }`}
          >
            <MaterialIcon
              name="upload_file"
              filled={adminPage === 'users'}
              className="text-[20px]"
            />
            <span>Users</span>
          </button>

          <button
            type="button"
            onClick={() => setAdminPage('hub')}
            className={`relative flex flex-col items-center justify-center py-2 px-1 gap-0.5 text-[11px] font-semibold transition ${adminPage === 'hub' ? 'text-admin-primary' : 'text-admin-ink-variant'
              }`}
          >
            <MaterialIcon
              name="hub"
              filled={adminPage === 'hub'}
              className="text-[20px]"
            />
            <span>Hub</span>
            {pendingTalkUps.length > 0 && (
              <span className="absolute top-1.5 right-2 px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-admin-secondary text-white tabular-nums">
                {pendingTalkUps.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => navigateWiki('/wiki')}
            className={`flex flex-col items-center justify-center py-2 px-1 gap-0.5 text-[11px] font-semibold transition ${adminPage === 'wiki' ? 'text-admin-primary' : 'text-admin-ink-variant'
              }`}
          >
            <MaterialIcon
              name="menu_book"
              filled={adminPage === 'wiki'}
              className="text-[20px]"
            />
            <span>Wiki</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            className={`flex flex-col items-center justify-center py-2 px-1 gap-0.5 text-[11px] font-semibold ${adminPage === 'profile' ? 'text-admin-primary' : 'text-admin-ink-variant'
              }`}
          >
            <MaterialIcon name="menu" className="text-[20px]" />
            <span>Menu</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
