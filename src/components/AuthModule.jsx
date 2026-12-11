import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { MaterialIcon, PwaBar, SupabaseStatusBadge } from './SharedUI';

export default function AuthModule() {
  const {
    data,
    registerStudent,
    signInWithCredentials,
    supabaseSyncStatus,
    isOnline,
    canInstall,
    promptInstall,
  } = useApp();

  const activeTeams = useMemo(
    () => data.teams.filter((t) => !t.archived),
    [data.teams]
  );

  const [mode, setMode] = useState('signin'); // 'signin' | 'signup'

  // Unified Sign In state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);

  // Create Student Account state
  const [fullName, setFullName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showSignupPass, setShowSignupPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [primaryTeam, setPrimaryTeam] = useState('');
  const [secondaryTeam, setSecondaryTeam] = useState('none');
  const [signupError, setSignupError] = useState('');
  const [signupSuccess, setSignupSuccess] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const effectivePrimary = activeTeams.some((t) => t.id === primaryTeam)
    ? primaryTeam
    : activeTeams[0]?.id || '';
  const effectiveSecondary =
    secondaryTeam !== 'none' &&
    secondaryTeam !== effectivePrimary &&
    activeTeams.some((t) => t.id === secondaryTeam)
      ? secondaryTeam
      : 'none';

  const selectedCount = !effectivePrimary
    ? 0
    : effectiveSecondary !== 'none'
    ? 2
    : 1;

  const handlePrimaryChange = (val) => {
    setPrimaryTeam(val);
    if (secondaryTeam === val) {
      setSecondaryTeam('none');
    }
  };

  const handleSignIn = async (e) => {
    e.preventDefault();
    if (authBusy) return;
    setLoginError('');
    setAuthBusy(true);
    try {
      const result = await signInWithCredentials(loginEmail, loginPassword);
      if (!result.ok) {
        setLoginError(result.error);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    if (authBusy) return;
    setSignupError('');
    setSignupSuccess('');
    if (!fullName.trim()) {
      setSignupError('Please enter your full name.');
      return;
    }
    if (password.length < 4) {
      setSignupError('Please enter a password of at least 4 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setSignupError('Passwords do not match.');
      return;
    }
    if (effectivePrimary && effectiveSecondary === effectivePrimary) {
      setSignupError('Secondary team cannot be the same as Primary team.');
      return;
    }

    setAuthBusy(true);
    try {
      const result = await registerStudent({
        fullName,
        email: signupEmail,
        password,
        primaryTeamId: effectivePrimary || null,
        secondaryTeamId: effectiveSecondary,
      });
      if (!result?.ok) {
        setSignupError(result?.error || 'Could not create account.');
        return;
      }
      setSignupSuccess('Account created and synced! Redirecting...');
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface flex flex-col">
      {/* Top 2-color orange/navy accent bar */}
      <div className="h-1.5 w-full flex">
        <div className="w-5/12 bg-brand-orange" />
        <div className="w-7/12 bg-primary" />
      </div>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12">
        {/* Left 5-col Navy Hero Panel */}
        <aside className="lg:col-span-5 bg-primary-container text-white hero-stripes p-6 sm:p-10 flex flex-col justify-between relative overflow-hidden">
          <div className="relative z-10 space-y-8">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="h-10 w-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-brand-sky">
                  <MaterialIcon name="track_changes" className="text-[24px]" />
                </span>
                <div>
                  <span className="font-display text-xl font-bold tracking-tight block leading-none">
                    g2r2 folks
                  </span>
                  <span className="text-[11px] text-brand-sky/90 font-medium">
                    SkillTrack Learning Platform
                  </span>
                </div>
              </div>
              <PwaBar isOnline={isOnline} canInstall={canInstall} onInstall={promptInstall} />
            </div>

            <div className="space-y-3 pt-2 lg:pt-8">
              <h1 className="font-display text-3xl sm:text-4xl font-bold leading-tight tracking-tight">
                Track real skills, not fixed syllabi.
              </h1>
              <p className="text-sm sm:text-base text-slate-200/90 max-w-md leading-relaxed">
                Join up to two self-directed skill teams, ship practical evidence-backed
                builds, and collaborate through peer meetups and talks.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3 max-w-md">
              <div className="rounded-xl bg-white/10 border border-white/15 p-4 backdrop-blur-sm">
                <div className="flex items-center gap-2 text-brand-sky font-headline font-semibold text-sm">
                  <MaterialIcon name="groups" className="text-[18px]" />
                  Skill Teams
                </div>
                <p className="text-xs text-slate-200 mt-1">
                  Organize cohorts into focused teams with dedicated leads
                </p>
              </div>
              <div className="rounded-xl bg-white/10 border border-white/15 p-4 backdrop-blur-sm">
                <div className="flex items-center gap-2 text-brand-orange font-headline font-semibold text-sm">
                  <MaterialIcon name="rocket_launch" className="text-[18px]" />
                  Self-Directed
                </div>
                <p className="text-xs text-slate-200 mt-1">
                  No compulsory deadlines. Log repos, demos, and achievements
                </p>
              </div>
            </div>
          </div>

          <div className="relative z-10 mt-8 pt-5 border-t border-white/15 flex items-center justify-between text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <MaterialIcon name="offline_pin" className="text-[16px] text-brand-sky" />
              Offline-friendly progress viewing enabled
            </span>
            <span className="font-mono">v2.4</span>
          </div>
        </aside>

        {/* Right 7-col Form Panel */}
        <main className="lg:col-span-7 flex items-center justify-center p-5 sm:p-10 bg-surface">
          <div className="w-full max-w-lg space-y-4">
            {mode === 'signin' ? (
              <>
                <div className="rounded-2xl bg-surface-bright border border-outline-variant shadow-subtle p-6 sm:p-8 animate-surface-enter">
                  {!forgotOpen ? (
                    <form onSubmit={handleSignIn} className="space-y-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h2 className="font-headline text-2xl font-bold text-on-surface">
                            Sign In
                          </h2>
                          <p className="text-xs text-on-surface-variant mt-1">
                            Enter your credentials to access your workspace.
                          </p>
                        </div>
                        <SupabaseStatusBadge status={supabaseSyncStatus} />
                      </div>

                      {supabaseSyncStatus === 'disabled' && (
                        <div className="rounded-lg bg-warning-container text-on-warning-container border border-amber-300 px-3 py-2 text-xs">
                          Database sync is inactive (Local Only). Set{' '}
                          <code className="font-mono">VITE_SUPABASE_URL</code> and{' '}
                          <code className="font-mono">VITE_SUPABASE_PUBLISHABLE_KEY</code>{' '}
                          and redeploy so accounts and teams sync across devices.
                        </div>
                      )}

                      {supabaseSyncStatus === 'error' && (
                        <div className="rounded-lg bg-error-container text-on-error-container px-3 py-2 text-xs">
                          Could not reach Supabase database. Verify{' '}
                          <code className="font-mono">supabase/schema.sql</code> was run
                          and your API key is valid.
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1">
                          Username or Email
                        </label>
                        <input
                          type="text"
                          required
                          value={loginEmail}
                          onChange={(e) => {
                            setLoginEmail(e.target.value);
                            setLoginError('');
                          }}
                          placeholder="admin or name@g2r2.edu"
                          className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-xs font-semibold text-on-surface">
                            Password
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setForgotOpen(true);
                              setResetSent(false);
                              setResetEmail(loginEmail);
                            }}
                            className="text-xs font-semibold text-primary hover:underline"
                          >
                            Forgot password?
                          </button>
                        </div>
                        <div className="relative">
                          <input
                            type={showLoginPass ? 'text' : 'password'}
                            required
                            value={loginPassword}
                            onChange={(e) => {
                              setLoginPassword(e.target.value);
                              setLoginError('');
                            }}
                            placeholder="Enter your password"
                            className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2.5 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                          />
                          <button
                            type="button"
                            onClick={() => setShowLoginPass((s) => !s)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface"
                            aria-label="Toggle password visibility"
                          >
                            <MaterialIcon
                              name={showLoginPass ? 'visibility_off' : 'visibility'}
                              className="text-[18px]"
                            />
                          </button>
                        </div>
                      </div>

                      {loginError && (
                        <div className="rounded-lg bg-error-container text-on-error-container px-3 py-2 text-xs font-medium">
                          {loginError}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={authBusy}
                        className="w-full rounded-lg bg-primary text-on-primary py-2.5 px-4 text-sm font-semibold hover:bg-primary-container transition disabled:opacity-60"
                      >
                        {authBusy ? 'Signing in...' : 'Sign In'}
                      </button>
                    </form>
                  ) : (
                    <div className="space-y-3">
                      <h3 className="font-headline text-lg font-bold text-on-surface">
                        Reset Password
                      </h3>
                      <p className="text-xs text-on-surface-variant">
                        Enter your account email to receive a reset link.
                      </p>
                      <input
                        type="email"
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                        placeholder="name@g2r2.edu"
                        className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
                      />
                      {resetSent && (
                        <p className="text-xs font-semibold text-success">
                          Reset instructions sent to {resetEmail || 'your email'}.
                        </p>
                      )}
                      <div className="flex items-center justify-between pt-1">
                        <button
                          type="button"
                          onClick={() => setForgotOpen(false)}
                          className="text-xs font-semibold text-on-surface-variant hover:text-on-surface"
                        >
                          ← Back to Sign In
                        </button>
                        <button
                          type="button"
                          onClick={() => setResetSent(true)}
                          className="px-3.5 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold"
                        >
                          Send Reset Link
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Sign Up Option Below Sign In Box */}
                <div className="rounded-xl bg-surface-bright border border-outline-variant px-5 py-3.5 flex items-center justify-between gap-3">
                  <span className="text-xs sm:text-sm text-on-surface-variant">
                    New to g2r2 folks?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signup');
                      setSignupError('');
                      setSignupSuccess('');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-secondary-container text-on-secondary-container text-xs font-bold hover:opacity-90 transition"
                  >
                    <MaterialIcon name="person_add" className="text-[16px]" />
                    Sign up
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="rounded-2xl bg-surface-bright border border-outline-variant shadow-subtle p-6 sm:p-8 animate-surface-enter">
                  <form onSubmit={handleSignup} className="space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="font-headline text-xl font-bold text-on-surface">
                          Create Student Account
                        </h2>
                        <p className="text-xs text-on-surface-variant mt-1">
                          Select one mandatory primary team and an optional secondary team.
                        </p>
                      </div>
                      <SupabaseStatusBadge status={supabaseSyncStatus} />
                    </div>

                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-on-surface mb-1">
                            Full Name
                          </label>
                          <input
                            type="text"
                            required
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            placeholder="e.g., Full Name"
                            className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-on-surface mb-1">
                            Email
                          </label>
                          <input
                            type="email"
                            required
                            value={signupEmail}
                            onChange={(e) => setSignupEmail(e.target.value)}
                            placeholder="you@g2r2.edu"
                            className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-on-surface mb-1">
                            Password
                          </label>
                          <div className="relative">
                            <input
                              type={showSignupPass ? 'text' : 'password'}
                              required
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="Create password"
                              className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                            />
                            <button
                              type="button"
                              onClick={() => setShowSignupPass((s) => !s)}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface"
                              aria-label="Toggle password visibility"
                            >
                              <MaterialIcon
                                name={showSignupPass ? 'visibility_off' : 'visibility'}
                                className="text-[18px]"
                              />
                            </button>
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-on-surface mb-1">
                            Confirm Password
                          </label>
                          <div className="relative">
                            <input
                              type={showConfirmPass ? 'text' : 'password'}
                              required
                              value={confirmPassword}
                              onChange={(e) => setConfirmPassword(e.target.value)}
                              placeholder="Repeat password"
                              className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                            />
                            <button
                              type="button"
                              onClick={() => setShowConfirmPass((s) => !s)}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface"
                              aria-label="Toggle confirm password visibility"
                            >
                              <MaterialIcon
                                name={showConfirmPass ? 'visibility_off' : 'visibility'}
                                className="text-[18px]"
                              />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Team Selection Rules Box */}
                    <div className="rounded-xl border border-outline-variant bg-surface-container-low p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-on-surface inline-flex items-center gap-1.5">
                          <MaterialIcon name="rule" className="text-[16px] text-secondary" />
                          Team Selection Rules
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-accent-cyan-soft text-primary tabular-nums">
                          {selectedCount} / 2 teams selected
                        </span>
                      </div>

                      {activeTeams.length === 0 ? (
                        <p className="text-xs text-on-surface-variant">
                          No teams have been created yet. You can create your account now
                          and an administrator can assign you to a team.
                        </p>
                      ) : (
                        <>
                          <div>
                            <label className="block text-xs font-semibold text-on-surface mb-1">
                              Primary Team (Mandatory)
                            </label>
                            <select
                              value={effectivePrimary}
                              onChange={(e) => handlePrimaryChange(e.target.value)}
                              className="w-full rounded-lg border border-outline-variant bg-surface-bright px-3 py-2 text-sm"
                            >
                              {activeTeams.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.name}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-on-surface mb-1">
                              Secondary Team (Optional)
                            </label>
                            <select
                              value={effectiveSecondary}
                              onChange={(e) => setSecondaryTeam(e.target.value)}
                              className="w-full rounded-lg border border-outline-variant bg-surface-bright px-3 py-2 text-sm"
                            >
                              <option value="none">None (1 team only)</option>
                              {activeTeams.map((t) => (
                                <option
                                  key={t.id}
                                  value={t.id}
                                  disabled={t.id === effectivePrimary}
                                >
                                  {t.name}{' '}
                                  {t.id === effectivePrimary ? '(Selected as Primary)' : ''}
                                </option>
                              ))}
                            </select>
                          </div>
                        </>
                      )}
                    </div>

                    {signupError && (
                      <div className="rounded-lg bg-error-container text-on-error-container px-3 py-2 text-xs font-medium">
                        {signupError}
                      </div>
                    )}

                    {signupSuccess && (
                      <div className="rounded-lg bg-success-container text-on-success-container px-3 py-2.5 text-xs font-semibold">
                        {signupSuccess}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={authBusy}
                      className="w-full rounded-lg bg-primary text-on-primary py-2.5 px-4 text-sm font-semibold hover:bg-primary-container transition flex items-center justify-center gap-2 disabled:opacity-60"
                    >
                      <MaterialIcon name="how_to_reg" className="text-[18px]" />
                      {authBusy ? 'Saving account...' : 'Create Student Account'}
                    </button>
                  </form>
                </div>

                <div className="rounded-xl bg-surface-bright border border-outline-variant px-5 py-3.5 flex items-center justify-between gap-3">
                  <span className="text-xs sm:text-sm text-on-surface-variant">
                    Already have an account?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signin');
                      setLoginError('');
                    }}
                    className="text-xs font-bold text-primary hover:underline"
                  >
                    Back to Sign In
                  </button>
                </div>
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
