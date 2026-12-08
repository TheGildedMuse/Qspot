import React, {useEffect, useState} from 'react';
import {addDoc, collection, doc, getDoc, serverTimestamp, updateDoc} from 'firebase/firestore';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  CreditCard,
  FileSignature,
  LogOut,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import {TABLETOP_QR_CARD_IMAGE} from '../data/demoStorefronts';
import {useAuth} from '../hooks/useAuth';
import {db, handleFirestoreError, OperationType} from '../lib/firebase';
import {LIMITS, PRICING_TIERS, type ActiveTier, type ConsentRecord} from '../types/qspot';

interface ClaimPageProps {
  onNavigate: (path: string) => void;
}

export const ClaimPage: React.FC<ClaimPageProps> = ({onNavigate}) => {
  const {
    authReady,
    user,
    userProfile,
    refreshProfile,
    signInWithGoogle,
    signUpWithEmail,
    signInWithEmail,
    resendVerificationEmail,
    refreshEmailVerification,
    signOutUser,
  } = useAuth();

  // Step 1 Auth state
  const [authMode, setAuthMode] = useState<'signup' | 'signin'>('signup');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null);

  // Step 2 Consent state
  const [ownershipConfirmed, setOwnershipConfirmed] = useState(false);
  const [employeePrivacyConfirmed, setEmployeePrivacyConfirmed] = useState(false);
  const [termsAndBillingConfirmed, setTermsAndBillingConfirmed] = useState(false);
  const [signedName, setSignedName] = useState('');
  const [consentBusy, setConsentBusy] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);
  const [existingConsent, setExistingConsent] = useState<ConsentRecord | null>(null);

  // Step 3 Billing & Checkout state
  const [stripeConfigured, setStripeConfigured] = useState<boolean | null>(null);
  const [checkoutBusyTier, setCheckoutBusyTier] = useState<ActiveTier | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [stripeSetupNoticeTier, setStripeSetupNoticeTier] = useState<ActiveTier | null>(null);
  const [verifyingSession, setVerifyingSession] = useState(false);

  // Load Stripe status
  useEffect(() => {
    fetch('/api/billing/status')
      .then((res) => res.json())
      .then((data: {stripeConfigured?: boolean}) => {
        setStripeConfigured(Boolean(data.stripeConfigured));
      })
      .catch(() => {
        setStripeConfigured(false);
      });
  }, []);

  // Load existing consent document if linked on userProfile
  useEffect(() => {
    if (!authReady || !user?.emailVerified || !userProfile?.consentId) {
      setExistingConsent(null);
      return;
    }

    const consentId = userProfile.consentId;
    getDoc(doc(db, 'consents', consentId))
      .then((snap) => {
        if (snap.exists()) {
          setExistingConsent({id: snap.id, ...(snap.data() as ConsentRecord)});
        }
      })
      .catch((err) => {
        console.warn('Could not load existing consent:', err);
      });
  }, [authReady, user?.emailVerified, userProfile?.consentId]);

  // Handle Stripe Checkout return (?checkout=success&session_id=...)
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;

    const params = new URLSearchParams(window.location.search);
    const checkoutState = params.get('checkout');
    const sessionId = params.get('session_id');

    if (checkoutState === 'canceled') {
      setCheckoutError('Checkout was canceled. You can select a plan below whenever you are ready.');
      window.history.replaceState({}, '', '/claim');
      return;
    }

    if (checkoutState === 'success' && sessionId) {
      setVerifyingSession(true);
      (async () => {
        try {
          const token = await user.getIdToken();
          const resp = await fetch('/api/checkout/verify-session', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({sessionId}),
          });
          const data = (await resp.json()) as {
            verified?: boolean;
            tier?: ActiveTier;
            subscriptionStatus?: 'active';
            stripeCustomerId?: string;
            stripeSubscriptionId?: string;
            error?: string;
          };

          if (!resp.ok || !data.verified || !data.tier) {
            throw new Error(data.error || 'Could not confirm Stripe subscription.');
          }

          await updateDoc(doc(db, 'users', user.uid), {
            subscriptionTier: data.tier,
            subscriptionStatus: 'active',
            stripeCustomerId: data.stripeCustomerId || '',
            stripeSubscriptionId: data.stripeSubscriptionId || '',
            updatedAt: serverTimestamp(),
          });

          await refreshProfile();
          window.history.replaceState({}, '', '/dashboard');
          onNavigate('/dashboard');
        } catch (err) {
          setCheckoutError(
            err instanceof Error ? err.message : 'Unable to verify Stripe payment.'
          );
        } finally {
          setVerifyingSession(false);
        }
      })();
    }
  }, [authReady, user, refreshProfile, onNavigate]);

  const currentStep = !user || !user.emailVerified
    ? 1
    : !userProfile?.consentId
      ? 2
      : 3;

  const hasActiveSubscription =
    userProfile?.subscriptionStatus === 'active' ||
    userProfile?.subscriptionStatus === 'trialing';

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Google Sign-In did not complete.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setVerificationNotice(null);
    setAuthBusy(true);

    try {
      if (authMode === 'signup') {
        const cleanName = fullName.trim();
        if (cleanName.length < 2) {
          setAuthError('Please enter your full name.');
          setAuthBusy(false);
          return;
        }
        const signedUp = await signUpWithEmail(email, password, cleanName);
        if (!signedUp.emailVerified) {
          setVerificationNotice(
            `Verification link sent to ${signedUp.email}. Click the link in your inbox, then tap "I've verified my email".`
          );
        }
      } else {
        const signedIn = await signInWithEmail(email, password);
        if (!signedIn.emailVerified) {
          setVerificationNotice(
            `Your email (${signedIn.email}) still needs verification before setup.`
          );
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      if (msg.includes('auth/operation-not-allowed')) {
        setAuthError(
          'Email/Password sign-in is not yet enabled in Firebase Console -> Authentication -> Sign-in method. Use Google Sign-In below or enable Email/Password.'
        );
      } else {
        setAuthError(msg);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCheckVerification = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const verified = await refreshEmailVerification();
      if (!verified) {
        setAuthError('Email is not verified yet. Please click the verification link in your inbox.');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to refresh verification status.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSubmitConsent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.emailVerified) return;

    setConsentError(null);
    const cleanSignedName = signedName.trim();
    if (!ownershipConfirmed || !employeePrivacyConfirmed || !termsAndBillingConfirmed) {
      setConsentError('All three compliance confirmations are required before choosing a plan.');
      return;
    }
    if (
      cleanSignedName.length < LIMITS.signedNameMin ||
      cleanSignedName.length > LIMITS.signedNameMax
    ) {
      setConsentError(
        `Please type your full legal name (${LIMITS.signedNameMin}–${LIMITS.signedNameMax} characters) as your electronic signature.`
      );
      return;
    }

    setConsentBusy(true);
    try {
      const consentRef = await addDoc(collection(db, 'consents'), {
        uid: user.uid,
        signedName: cleanSignedName,
        ownershipConfirmed: true,
        employeePrivacyConfirmed: true,
        termsAndBillingConfirmed: true,
        policyVersion: 'v1.0',
        acceptedAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'users', user.uid), {
        consentId: consentRef.id,
        updatedAt: serverTimestamp(),
      });

      await refreshProfile();
    } catch (err) {
      setConsentError('Unable to record consent right now. Please try again.');
      handleFirestoreError(err, OperationType.WRITE, 'consents');
    } finally {
      setConsentBusy(false);
    }
  };

  const handleSelectPlan = async (tier: ActiveTier) => {
    if (!user || !userProfile?.consentId) return;
    setCheckoutError(null);
    setStripeSetupNoticeTier(null);
    setCheckoutBusyTier(tier);

    try {
      const token = await user.getIdToken();
      const resp = await fetch('/api/checkout/create-session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          tier,
          consentId: userProfile.consentId,
        }),
      });

      const data = (await resp.json()) as {
        url?: string;
        code?: string;
        error?: string;
      };

      if (resp.status === 503 && data.code === 'STRIPE_NOT_CONFIGURED') {
        setStripeSetupNoticeTier(tier);
        return;
      }

      if (!resp.ok || !data.url) {
        throw new Error(data.error || 'Could not initiate Stripe Checkout.');
      }

      window.location.assign(data.url);
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Checkout error occurred.');
    } finally {
      setCheckoutBusyTier(null);
    }
  };

  const handleStartPreviewTrial = async (tier: ActiveTier) => {
    if (!user || !userProfile?.consentId) return;
    setCheckoutBusyTier(tier);
    setCheckoutError(null);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        subscriptionTier: tier,
        subscriptionStatus: 'trialing',
        updatedAt: serverTimestamp(),
      });
      await refreshProfile();
      onNavigate('/dashboard');
    } catch (err) {
      setCheckoutError('Unable to activate preview trial.');
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    } finally {
      setCheckoutBusyTier(null);
    }
  };

  if (verifyingSession) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="font-display text-xl font-bold text-slate-900">
            Confirming your Stripe subscription...
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Syncing your plan and preparing your Qspot owner dashboard.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 pb-20 sm:px-6 lg:py-12">
      {/* Intro Hero Split */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-stretch">
        <div className="flex flex-col justify-center lg:col-span-7">
          <p className="text-xs font-semibold tracking-wide text-amber-700">
            FOR LOCAL BRICK-AND-MORTAR BUSINESSES
          </p>
          <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl text-balance">
            Turn every walk-in scan into a live hospitality hub.
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-600">
            Publish real-time wait times, daily specials, Wi-Fi tap-to-copy, verified on-site reviews, live shift rosters, and 60-second local hiring in minutes.
          </p>

          {/* 3-Step Onboarding Progress */}
          <ol className="mt-6 grid grid-cols-3 gap-3">
            {[
              {num: 1, title: 'Owner Account'},
              {num: 2, title: 'Setup Consent'},
              {num: 3, title: 'Choose Plan'},
            ].map((step) => {
              const done = currentStep > step.num || (step.num === 3 && hasActiveSubscription);
              const active = currentStep === step.num;
              return (
                <li
                  key={step.num}
                  className={`rounded-2xl border p-3.5 transition-colors ${
                    done
                      ? 'border-emerald-200 bg-emerald-50/70'
                      : active
                        ? 'border-slate-900 bg-white shadow-sm'
                        : 'border-slate-200 bg-stone-50 text-slate-400'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold tabular-nums">
                      0{step.num}
                    </span>
                    {done && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
                  </div>
                  <p className="mt-1 font-display text-xs sm:text-sm font-bold text-slate-900">
                    {step.title}
                  </p>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="hidden lg:block lg:col-span-5">
          <div className="h-full overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            <img
              src={TABLETOP_QR_CARD_IMAGE}
              alt="Qspot tabletop QR card on cafe counter"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Active Account Bar if signed in */}
      {user && (
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5">
          <div className="text-sm text-slate-700">
            Signed in as <strong className="text-slate-900">{user.email}</strong>
            {userProfile?.consentId && (
              <span className="ml-2 text-xs font-medium text-emerald-700">
                · Consent v1.0 verified
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            {hasActiveSubscription && (
              <button
                type="button"
                onClick={() => onNavigate('/dashboard')}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
              >
                <span>Open Dashboard</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={signOutUser}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}

      {/* STEP 1: Sign Up / Sign In */}
      {currentStep === 1 && (
        <section className="mt-8 mx-auto max-w-lg rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
          <h2 className="font-display text-xl font-bold text-slate-900">
            Step 1. Create or Sign In to Your Owner Account
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Verify your identity to claim your storefront and manage staff &amp; billing.
          </p>

          {user && !user.emailVerified ? (
            <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5">
              <div className="flex items-start gap-3">
                <Mail className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Verify your email to continue
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700">
                    {verificationNotice ||
                      `We sent a verification link to ${user.email}. Click that link, then continue below.`}
                  </p>
                </div>
              </div>

              {authError && (
                <p className="mt-3 text-xs font-medium text-red-700">{authError}</p>
              )}

              <div className="mt-4 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={handleCheckVerification}
                  disabled={authBusy}
                  className="min-h-[42px] rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  I&apos;ve verified my email
                </button>
                <button
                  type="button"
                  onClick={resendVerificationEmail}
                  disabled={authBusy}
                  className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Resend email
                </button>
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={authBusy}
                  className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Use Google Sign-In instead
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-6 space-y-5">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={authBusy}
                className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-900 hover:bg-stone-50 transition-colors cursor-pointer"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>

              <div className="relative flex items-center py-1">
                <div className="grow border-t border-slate-200" />
                <span className="mx-3 shrink text-xs font-medium text-slate-400">
                  or with email
                </span>
                <div className="grow border-t border-slate-200" />
              </div>

              <div className="grid grid-cols-2 gap-1 rounded-xl bg-stone-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('signup');
                    setAuthError(null);
                  }}
                  className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    authMode === 'signup'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Create Account
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('signin');
                    setAuthError(null);
                  }}
                  className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    authMode === 'signin'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Sign In
                </button>
              </div>

              <form onSubmit={handleEmailAuth} className="space-y-3.5">
                {authMode === 'signup' && (
                  <div>
                    <label
                      htmlFor="owner-fullname"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Your Full Name
                    </label>
                    <input
                      id="owner-fullname"
                      type="text"
                      required
                      maxLength={LIMITS.displayNameMax}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Samira Patel"
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="owner-email"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Business Email
                  </label>
                  <input
                    id="owner-email"
                    type="email"
                    required
                    maxLength={LIMITS.emailMax}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@yourshop.com"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="owner-password"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Password
                  </label>
                  <input
                    id="owner-password"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                  />
                </div>

                {authError && (
                  <p className="text-xs font-medium text-red-600 leading-relaxed">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="min-h-[48px] w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {authBusy
                    ? 'Processing...'
                    : authMode === 'signup'
                      ? 'Create Owner Account'
                      : 'Sign In'}
                </button>
              </form>
            </div>
          )}
        </section>
      )}

      {/* STEP 2: Mandatory Business Setup Consent Form */}
      {currentStep === 2 && (
        <section className="mt-8 mx-auto max-w-2xl rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
          <div className="flex items-start gap-3">
            <ShieldCheck className="h-6 w-6 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">
                Step 2. Mandatory Business Setup Consent Form
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Before choosing a subscription plan, confirm ownership authority, staff privacy consent, and billing terms. A write-once audit record (<span className="font-mono text-xs">v1.0</span>) will be saved to your account.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmitConsent} className="mt-6 space-y-4">
            <label className="flex items-start gap-3.5 rounded-2xl border border-slate-200 bg-stone-50/70 p-4 cursor-pointer hover:bg-stone-50">
              <input
                type="checkbox"
                checked={ownershipConfirmed}
                onChange={(e) => setOwnershipConfirmed(e.target.checked)}
                className="mt-1 h-5 w-5 rounded border-slate-300 text-slate-900 focus:ring-amber-600 shrink-0"
              />
              <div>
                <p className="font-display text-sm font-bold text-slate-900">
                  1. Business Ownership &amp; Authority
                </p>
                <p className="mt-1 text-xs sm:text-sm leading-relaxed text-slate-600">
                  I confirm that I am an authorized owner, partner, or general manager of the brick-and-mortar business I am registering on Qspot.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-3.5 rounded-2xl border border-slate-200 bg-stone-50/70 p-4 cursor-pointer hover:bg-stone-50">
              <input
                type="checkbox"
                checked={employeePrivacyConfirmed}
                onChange={(e) => setEmployeePrivacyConfirmed(e.target.checked)}
                className="mt-1 h-5 w-5 rounded border-slate-300 text-slate-900 focus:ring-amber-600 shrink-0"
              />
              <div>
                <p className="font-display text-sm font-bold text-slate-900">
                  2. Employee Privacy &amp; Shift Visibility Consent
                </p>
                <p className="mt-1 text-xs sm:text-sm leading-relaxed text-slate-600">
                  I confirm that I have obtained explicit consent from each participating staff member to display their first name, role, conversation prompt, tip link, and live shift status publicly on Qspot.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-3.5 rounded-2xl border border-slate-200 bg-stone-50/70 p-4 cursor-pointer hover:bg-stone-50">
              <input
                type="checkbox"
                checked={termsAndBillingConfirmed}
                onChange={(e) => setTermsAndBillingConfirmed(e.target.checked)}
                className="mt-1 h-5 w-5 rounded border-slate-300 text-slate-900 focus:ring-amber-600 shrink-0"
              />
              <div>
                <p className="font-display text-sm font-bold text-slate-900">
                  3. Terms of Service, Privacy &amp; Monthly Billing
                </p>
                <p className="mt-1 text-xs sm:text-sm leading-relaxed text-slate-600">
                  I agree to Qspot&apos;s Terms of Service and Privacy Policy, acknowledge the auto-renewing monthly subscription upon checkout, and commit to publishing accurate pay ranges and job schedules.
                </p>
              </div>
            </label>

            <div className="pt-2">
              <label
                htmlFor="electronic-signature"
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
              >
                <FileSignature className="h-4 w-4 text-amber-700" />
                <span>Electronic Signature (Type Your Full Legal Name)</span>
              </label>
              <input
                id="electronic-signature"
                type="text"
                required
                minLength={LIMITS.signedNameMin}
                maxLength={LIMITS.signedNameMax}
                value={signedName}
                onChange={(e) => setSignedName(e.target.value)}
                placeholder="Type your full legal name"
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 font-display text-sm font-medium text-slate-900 focus:border-amber-600 focus:outline-none"
              />
            </div>

            {consentError && (
              <p className="text-xs font-medium text-red-600">{consentError}</p>
            )}

            <button
              type="submit"
              disabled={consentBusy}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <span>
                {consentBusy
                  ? 'Recording Consent Audit...'
                  : 'Sign & Continue to Pricing'}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </section>
      )}

      {/* STEP 3: Tiered Monthly Pricing & Stripe Checkout */}
      {currentStep === 3 && (
        <section className="mt-8 space-y-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900">
                Step 3. Select Your Monthly Qspot Plan
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {existingConsent
                  ? `Signed by ${existingConsent.signedName} (${existingConsent.policyVersion}).`
                  : 'Your mandatory setup consent is verified.'}{' '}
                Cancel or upgrade anytime.
              </p>
            </div>
            {stripeConfigured === false && (
              <span className="text-xs font-medium text-amber-800">
                Stripe Secret Key not detected — Preview Trial available below
              </span>
            )}
          </div>

          {checkoutError && (
            <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {checkoutError}
            </div>
          )}

          {stripeSetupNoticeTier && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
              <h3 className="font-display text-base font-bold text-slate-900">
                Live Stripe Checkout Awaits Configuration
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-700">
                To charge cards via Stripe Checkout, add <span className="font-mono text-xs">STRIPE_SECRET_KEY</span> in Settings → Secrets. To continue exploring and building your storefront right now, activate a 14-day preview trial on the <strong>{PRICING_TIERS.find((p) => p.id === stripeSetupNoticeTier)?.name}</strong> plan.
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => handleStartPreviewTrial(stripeSetupNoticeTier)}
                  disabled={checkoutBusyTier !== null}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  <span>Start 14-Day Free Preview Trial</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setStripeSetupNoticeTier(null)}
                  className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3 items-stretch">
            {PRICING_TIERS.map((plan) => {
              const isCurrent =
                hasActiveSubscription && userProfile?.subscriptionTier === plan.id;
              return (
                <div
                  key={plan.id}
                  className={`flex flex-col justify-between rounded-3xl border p-6 sm:p-7 ${
                    plan.popular
                      ? 'border-amber-500 bg-white shadow-md'
                      : 'border-slate-200 bg-white shadow-sm'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-lg font-bold text-slate-900">
                        {plan.name}
                      </h3>
                      {plan.popular && (
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                          Most Popular
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{plan.audience}</p>

                    <div className="mt-5 flex items-baseline gap-1">
                      <span className="font-display text-4xl font-extrabold text-slate-900 tabular-nums">
                        ${plan.priceMonthly}
                      </span>
                      <span className="text-sm font-medium text-slate-500">/mo</span>
                    </div>

                    <ul className="mt-6 space-y-2.5 text-sm text-slate-700">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2.5">
                          <Check className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-7">
                    {isCurrent ? (
                      <button
                        type="button"
                        onClick={() => onNavigate('/dashboard')}
                        className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                      >
                        <span>Current Plan · Go to Dashboard</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSelectPlan(plan.id)}
                        disabled={checkoutBusyTier !== null}
                        className={`inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-colors cursor-pointer ${
                          plan.popular
                            ? 'bg-slate-900 text-white hover:bg-slate-800'
                            : 'border border-slate-300 bg-white text-slate-900 hover:bg-stone-50'
                        }`}
                      >
                        <CreditCard className="h-4 w-4" />
                        <span>
                          {checkoutBusyTier === plan.id
                            ? 'Connecting to Stripe...'
                            : `Choose ${plan.name}`}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </main>
  );
};
