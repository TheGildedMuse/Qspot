/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {useCallback, useEffect, useState} from 'react';
import {ErrorBoundary} from './components/ErrorBoundary';
import {OfflineIndicator} from './components/OfflineIndicator';
import {TopNav} from './components/TopNav';
import {AuthProvider} from './hooks/useAuth';
import {ClaimPage} from './pages/ClaimPage';
import {DashboardPage} from './pages/DashboardPage';
import {StorefrontPage} from './pages/StorefrontPage';

function getActiveBusinessIdFromPath(pathname: string): string {
  if (pathname.startsWith('/spot/')) {
    const slug = pathname.slice('/spot/'.length).split('/')[0]?.trim();
    if (slug) return slug;
  }
  return 'hearth-grain-roastery';
}

export default function App() {
  const [currentPath, setCurrentPath] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(window.location.pathname);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = useCallback((nextPath: string) => {
    if (typeof window !== 'undefined' && window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setCurrentPath(nextPath);
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, []);

  const activeBusinessId = getActiveBusinessIdFromPath(currentPath);

  let page = (
    <StorefrontPage businessId={activeBusinessId} onNavigate={navigate} />
  );

  if (currentPath.startsWith('/claim')) {
    page = <ClaimPage onNavigate={navigate} />;
  } else if (currentPath.startsWith('/dashboard')) {
    page = <DashboardPage onNavigate={navigate} />;
  }

  return (
    <ErrorBoundary>
      <AuthProvider>
        <div className="min-h-screen bg-[#FAF8F5] text-slate-900">
          <TopNav
            currentPath={currentPath}
            activeBusinessId={activeBusinessId}
            onNavigate={navigate}
          />
          {page}
          <OfflineIndicator />
        </div>
      </AuthProvider>
    </ErrorBoundary>
  );
}
