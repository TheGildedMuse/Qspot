import React from 'react';
import {DEMO_STOREFRONTS} from '../data/demoStorefronts';
import {useAuth} from '../hooks/useAuth';
import {PWAInstallButton} from './PWAInstallButton';

interface TopNavProps {
  currentPath: string;
  activeBusinessId: string;
  onNavigate: (path: string) => void;
}

export const TopNav: React.FC<TopNavProps> = ({
  currentPath,
  activeBusinessId,
  onNavigate,
}) => {
  const {user, userProfile} = useAuth();
  const hasActiveSub =
    userProfile?.subscriptionStatus === 'active' ||
    userProfile?.subscriptionStatus === 'trialing';

  const shortNames: Record<string, string> = {
    'hearth-grain-roastery': 'Hearth & Grain',
    'osteria-sorella': 'Osteria Sorella',
    'kestrel-barber-co': 'Kestrel Barber',
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-[#FAF8F5]/90 backdrop-blur-md no-print">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="/spot/hearth-grain-roastery"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/spot/hearth-grain-roastery');
          }}
          className="font-display text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          Qspot
        </a>

        {/* Zone 2: Demo Storefront Switcher */}
        <nav
          aria-label="Demo storefronts"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
        >
          {DEMO_STOREFRONTS.map(({business}) => {
            const isSelected =
              (currentPath === '/' || currentPath.startsWith('/spot/')) &&
              activeBusinessId === business.businessId;
            return (
              <a
                key={business.businessId}
                href={`/spot/${business.businessId}`}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(`/spot/${business.businessId}`);
                }}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  isSelected
                    ? 'border-amber-600 text-slate-900 font-semibold'
                    : 'border-transparent hover:text-slate-900'
                }`}
              >
                {shortNames[business.businessId] || business.name}
              </a>
            );
          })}
        </nav>

        {/* Mobile Demo Switcher */}
        <div className="flex md:hidden items-center min-w-0">
          <label htmlFor="mobile-spot-switcher" className="sr-only">
            Switch demo storefront
          </label>
          <select
            id="mobile-spot-switcher"
            value={
              DEMO_STOREFRONTS.some((d) => d.business.businessId === activeBusinessId)
                ? activeBusinessId
                : 'hearth-grain-roastery'
            }
            onChange={(e) => onNavigate(`/spot/${e.target.value}`)}
            className="h-9 max-w-[148px] truncate rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-amber-600 focus:outline-none"
          >
            {DEMO_STOREFRONTS.map(({business}) => (
              <option key={business.businessId} value={business.businessId}>
                {shortNames[business.businessId] || business.name}
              </option>
            ))}
          </select>
        </div>

        {/* Zone 3: Primary Action */}
        <div className="flex items-center gap-2.5 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={() => onNavigate(user && hasActiveSub ? '/dashboard' : '/claim')}
            className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-slate-900 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {user && hasActiveSub ? 'Owner Dashboard' : 'For Business Owners'}
          </button>
        </div>
      </div>
    </header>
  );
};
