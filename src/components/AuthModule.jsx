import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { DEMO_CREDENTIALS } from '../data/seedData';
import { MaterialIcon, PwaBar } from './SharedUI';

export default function AuthModule() {
  const {
    signInWithCredentials,
    canInstall,
    promptInstall,
  } = useApp();

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [demoOpen, setDemoOpen] = useState(true);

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

  const applyDemoCredential = (cred) => {
    setLoginEmail(cred.identifier);
    setLoginPassword(cred.password);
    setLoginError('');
  };

  return (
    <div className="min-h-[100dvh] w-full auth-3d-stage flex flex-col justify-between overflow-hidden relative pb-safe">
      {/* 3D Motion Thin Orange & Blue Background Lines */}
      <div className="auth-3d-grid" aria-hidden="true" />
      <div className="auth-3d-lines-layer" aria-hidden="true">
        <span className="auth-line auth-line-orange auth-line-1" />
        <span className="auth-line auth-line-blue auth-line-2" />
        <span className="auth-line auth-line-orange auth-line-3" />
        <span className="auth-line auth-line-blue auth-line-4" />
        <span className="auth-line auth-line-orange auth-line-5" />
      </div>

      {/* Top 2-color orange/blue accent bar */}
      <div className="h-1 w-full flex relative z-10 shrink-0">
        <div className="w-5/12 bg-brand-orange" />
        <div className="w-7/12 bg-brand-sky" />
      </div>

      {/* Centered Sign In Container (Desktop & Mobile) */}
      <main className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md space-y-4 animate-surface-enter">
          <div className="rounded-2xl bg-surface-bright/95 backdrop-blur-md border border-white/25 shadow-2xl p-6 sm:p-8 space-y-5">
            {/* Brand Header */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="h-10 w-10 rounded-xl bg-primary-container border border-brand-sky/30 flex items-center justify-center text-brand-sky shrink-0">
                  <MaterialIcon name="track_changes" className="text-[22px]" />
                </span>
                <div>
                  <span className="font-display text-lg font-bold tracking-tight text-primary block leading-none">
                    g2r2 folks
                  </span>
                  <span className="text-[11px] text-on-surface-variant font-medium">
                    SkillTrack Learning Platform
                  </span>
                </div>
              </div>
              <PwaBar canInstall={canInstall} onInstall={promptInstall} />
            </div>

            <div className="border-t border-outline-variant pt-4">
              <h1 className="font-headline text-2xl font-bold text-on-surface">
                Sign In
              </h1>
              <p className="text-xs text-on-surface-variant mt-1">
                Enter your Admin, Team Lead, or Student credentials to open your workspace.
              </p>
            </div>

            <form onSubmit={handleSignIn} className="space-y-4">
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
                <label className="block text-xs font-semibold text-on-surface mb-1">
                  Password
                </label>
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

            {/* Demo Credentials Panel */}
            <div className="pt-3 border-t border-outline-variant">
              <button
                type="button"
                onClick={() => setDemoOpen((o) => !o)}
                className="w-full flex items-center justify-between text-xs font-semibold text-primary hover:underline"
              >
                <span className="inline-flex items-center gap-1.5">
                  <MaterialIcon name="key" className="text-[16px] text-brand-orange" />
                  Demo Sign-In Credentials
                </span>
                <MaterialIcon
                  name={demoOpen ? 'expand_less' : 'expand_more'}
                  className="text-[18px]"
                />
              </button>

              {demoOpen && (
                <div className="mt-2.5 space-y-1.5 max-h-52 overflow-y-auto pr-0.5">
                  {DEMO_CREDENTIALS.map((cred) => (
                    <button
                      key={cred.identifier}
                      type="button"
                      onClick={() => applyDemoCredential(cred)}
                      className="w-full text-left rounded-lg border border-outline-variant bg-surface hover:bg-surface-container-low px-3 py-2 transition flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${cred.badgeClass}`}
                          >
                            {cred.role}
                          </span>
                          <span className="text-xs font-semibold text-on-surface truncate">
                            {cred.name}
                          </span>
                        </div>
                        <p className="text-[11px] font-mono text-on-surface-variant truncate mt-0.5">
                          {cred.identifier} · {cred.password}
                        </p>
                      </div>
                      <span className="text-[11px] font-semibold text-primary shrink-0">
                        Fill
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
