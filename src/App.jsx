import React, { Suspense, lazy } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import AuthModule from './components/AuthModule';
import { ToastBanner } from './components/SharedUI';

const StudentModule = lazy(() => import('./components/StudentModule'));
const LeadModule = lazy(() => import('./components/LeadModule'));
const AdminModule = lazy(() => import('./components/AdminModule'));

function PortalFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#FAF8F5] text-sm font-semibold text-stone-600">
      Loading workspace...
    </div>
  );
}

function AppRouter() {
  const { authRole, toast } = useApp();

  return (
    <Suspense fallback={<PortalFallback />}>
      {!authRole && <AuthModule />}
      {authRole === 'student' && <StudentModule />}
      {authRole === 'lead' && <LeadModule />}
      {authRole === 'admin' && <AdminModule />}
      <ToastBanner toast={toast} />
    </Suspense>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppRouter />
    </AppProvider>
  );
}
