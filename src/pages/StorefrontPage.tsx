import React, {useEffect, useMemo, useState} from 'react';
import {
  addDoc,
  collection,
  doc,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Briefcase,
  Check,
  Clock,
  Coffee,
  Copy,
  ExternalLink,
  Heart,
  MapPin,
  MessageSquarePlus,
  Send,
  Star,
  UserCheck,
  Wifi,
  X,
} from 'lucide-react';
import {DEMO_STOREFRONTS, ensureDemoStorefrontSeeded} from '../data/demoStorefronts';
import {useAuth} from '../hooks/useAuth';
import {db, handleFirestoreError, OperationType} from '../lib/firebase';
import {
  LIMITS,
  VIBE_OPTIONS,
  type Business,
  type JobListing,
  type Review,
  type StaffMember,
  type VibeKey,
  type VibeTagLabel,
} from '../types/qspot';

interface StorefrontPageProps {
  businessId: string;
  onNavigate: (path: string) => void;
}

function formatRelativeTime(review: Review): string {
  const millis = review.createdAt?.toMillis?.() ?? review.createdAtMillis ?? Date.now();
  const diffMin = Math.max(1, Math.round((Date.now() - millis) / 60000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHrs = Math.round(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  const diffDays = Math.round(diffHrs / 24);
  return `${diffDays}d ago`;
}

export const StorefrontPage: React.FC<StorefrontPageProps> = ({businessId, onNavigate}) => {
  const {authReady} = useAuth();

  const demoFallback = useMemo(
    () => DEMO_STOREFRONTS.find((d) => d.business.businessId === businessId),
    [businessId]
  );

  const [business, setBusiness] = useState<Business | null>(demoFallback?.business ?? null);
  const [staff, setStaff] = useState<StaffMember[]>(demoFallback?.staff ?? []);
  const [jobs, setJobs] = useState<JobListing[]>(demoFallback?.jobs ?? []);
  const [reviews, setReviews] = useState<Review[]>(demoFallback?.reviews ?? []);
  const [loading, setLoading] = useState(!demoFallback);
  const [notFound, setNotFound] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);

  const [wifiCopied, setWifiCopied] = useState(false);
  const [tappedVibes, setTappedVibes] = useState<Record<string, boolean>>({});
  const [kudosSent, setKudosSent] = useState<Record<string, boolean>>({});
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Review modal state
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewAuthor, setReviewAuthor] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewVibe, setReviewVibe] = useState<VibeTagLabel>('Friendly Staff');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  // 60-Sec Quick Apply drawer state
  const [applyingJob, setApplyingJob] = useState<JobListing | null>(null);
  const [applicantName, setApplicantName] = useState('');
  const [applicantContact, setApplicantContact] = useState('');
  const [applicantAvailability, setApplicantAvailability] = useState('');
  const [applicantNote, setApplicantNote] = useState('');
  const [applySubmitting, setApplySubmitting] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  useEffect(() => {
    setImageFailed(false);
    setNotFound(false);
    if (demoFallback) {
      setBusiness(demoFallback.business);
      setStaff(demoFallback.staff);
      setJobs(demoFallback.jobs);
      setReviews(demoFallback.reviews);
      setLoading(false);
    } else {
      setBusiness(null);
      setStaff([]);
      setJobs([]);
      setReviews([]);
      setLoading(true);
    }
  }, [businessId, demoFallback]);

  useEffect(() => {
    if (!authReady) return;

    const bizRef = doc(db, 'businesses', businessId);
    const unsubBiz = onSnapshot(
      bizRef,
      (snap) => {
        if (snap.exists()) {
          setBusiness(snap.data() as Business);
          setNotFound(false);
          setLoading(false);
        } else if (demoFallback && !snap.metadata.fromCache) {
          void ensureDemoStorefrontSeeded(businessId).catch((err) => {
            console.warn('Demo seed skipped:', err);
          });
        } else if (!demoFallback) {
          setBusiness(null);
          setNotFound(true);
          setLoading(false);
        }
      },
      (err) => {
        console.error('Business listener error:', err);
        if (!demoFallback) {
          setLoading(false);
          handleFirestoreError(err, OperationType.GET, `businesses/${businessId}`);
        }
      }
    );

    const reviewsQuery = query(
      collection(db, 'businesses', businessId, 'reviews'),
      orderBy('createdAt', 'desc'),
      limit(25)
    );
    const unsubReviews = onSnapshot(
      reviewsQuery,
      (snap) => {
        if (!snap.empty || !demoFallback) {
          setReviews(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<Review, 'id'>),
            }))
          );
        }
      },
      (err) => {
        console.error('Reviews listener error:', err);
      }
    );

    const staffQuery = query(
      collection(db, 'businesses', businessId, 'staff'),
      where('onShift', '==', true),
      limit(25)
    );
    const unsubStaff = onSnapshot(
      staffQuery,
      (snap) => {
        if (!snap.empty || !demoFallback) {
          setStaff(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<StaffMember, 'id'>),
            }))
          );
        }
      },
      (err) => {
        console.error('Staff listener error:', err);
      }
    );

    const jobsQuery = query(
      collection(db, 'businesses', businessId, 'jobs'),
      where('isActive', '==', true),
      limit(20)
    );
    const unsubJobs = onSnapshot(
      jobsQuery,
      (snap) => {
        if (!snap.empty || !demoFallback) {
          setJobs(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<JobListing, 'id'>),
            }))
          );
        }
      },
      (err) => {
        console.error('Jobs listener error:', err);
      }
    );

    return () => {
      unsubBiz();
      unsubReviews();
      unsubStaff();
      unsubJobs();
    };
  }, [authReady, businessId, demoFallback]);

  const handleCopyWifi = async () => {
    if (!business?.wifiPassword) return;
    try {
      await navigator.clipboard.writeText(business.wifiPassword);
      setWifiCopied(true);
      showToast(`Wi-Fi password for ${business.wifiSsid} copied`);
      setTimeout(() => setWifiCopied(false), 2500);
    } catch {
      showToast(`Network: ${business.wifiSsid} · Password: ${business.wifiPassword}`);
    }
  };

  const handleVibeTap = async (vibeKey: VibeKey, label: VibeTagLabel) => {
    if (!business || tappedVibes[`${businessId}:${vibeKey}`]) return;

    setTappedVibes((prev) => ({...prev, [`${businessId}:${vibeKey}`]: true}));
    const nextVibes = {
      ...business.vibeCounts,
      [vibeKey]: business.vibeCounts[vibeKey] + 1,
    };
    setBusiness((prev) => (prev ? {...prev, vibeCounts: nextVibes} : prev));

    try {
      await updateDoc(doc(db, 'businesses', businessId), {
        vibeCounts: nextVibes,
        updatedAt: serverTimestamp(),
      });
      showToast(`Added "${label}" reaction`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `businesses/${businessId}`);
    }
  };

  const handleSendKudos = async (member: StaffMember) => {
    if (kudosSent[`${businessId}:${member.id}`]) return;
    setKudosSent((prev) => ({...prev, [`${businessId}:${member.id}`]: true}));
    setStaff((prev) =>
      prev.map((m) => (m.id === member.id ? {...m, kudosCount: m.kudosCount + 1} : m))
    );

    try {
      await updateDoc(doc(db, 'businesses', businessId, 'staff', member.id), {
        kudosCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      showToast(`Sent kudos to ${member.firstName}`);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `businesses/${businessId}/staff/${member.id}`
      );
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewError(null);
    const cleanName = reviewAuthor.trim();
    const cleanComment = reviewComment.trim();
    const cleanRating = Math.min(5, Math.max(1, Math.round(reviewRating)));

    if (cleanName.length < LIMITS.authorNameMin || cleanName.length > LIMITS.authorNameMax) {
      setReviewError(`Please enter your name (1–${LIMITS.authorNameMax} characters).`);
      return;
    }
    if (
      cleanComment.length < LIMITS.reviewCommentMin ||
      cleanComment.length > LIMITS.reviewCommentMax
    ) {
      setReviewError(
        `Please share a brief note (${LIMITS.reviewCommentMin}–${LIMITS.reviewCommentMax} characters).`
      );
      return;
    }

    setReviewSubmitting(true);
    try {
      await addDoc(collection(db, 'businesses', businessId, 'reviews'), {
        authorName: cleanName,
        rating: cleanRating,
        comment: cleanComment,
        vibeTag: reviewVibe,
        isVerifiedOnSite: true,
        createdAt: serverTimestamp(),
      });
      setShowReviewModal(false);
      setReviewAuthor('');
      setReviewComment('');
      setReviewRating(5);
      showToast('Thank you! Your on-site review is live.');
    } catch (err) {
      setReviewError('Could not publish review right now. Please try again.');
      handleFirestoreError(err, OperationType.CREATE, `businesses/${businessId}/reviews`);
    } finally {
      setReviewSubmitting(false);
    }
  };

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyingJob) return;
    setApplyError(null);

    const cleanName = applicantName.trim();
    const cleanContact = applicantContact.trim();
    const cleanAvail = applicantAvailability.trim();
    const cleanNote = applicantNote.trim().slice(0, LIMITS.noteMax);

    if (
      cleanName.length < LIMITS.applicantNameMin ||
      cleanName.length > LIMITS.applicantNameMax
    ) {
      setApplyError(`Enter your full name (${LIMITS.applicantNameMin}–${LIMITS.applicantNameMax} chars).`);
      return;
    }
    if (cleanContact.length < LIMITS.contactMin || cleanContact.length > LIMITS.contactMax) {
      setApplyError('Enter a valid phone number or email address.');
      return;
    }
    if (
      cleanAvail.length < LIMITS.availabilityMin ||
      cleanAvail.length > LIMITS.availabilityMax
    ) {
      setApplyError('Tell us your shift availability (e.g., Weekday mornings).');
      return;
    }

    setApplySubmitting(true);
    try {
      await addDoc(
        collection(db, 'businesses', businessId, 'jobs', applyingJob.id, 'applications'),
        {
          applicantName: cleanName,
          contact: cleanContact,
          availability: cleanAvail,
          note: cleanNote,
          jobTitle: applyingJob.title.slice(0, LIMITS.jobTitleMax),
          status: 'new',
          createdAt: serverTimestamp(),
        }
      );
      setApplyingJob(null);
      setApplicantName('');
      setApplicantContact('');
      setApplicantAvailability('');
      setApplicantNote('');
      showToast('Application sent directly to the hiring manager!');
    } catch (err) {
      setApplyError('Could not submit application right now. Please try again.');
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `businesses/${businessId}/jobs/${applyingJob.id}/applications`
      );
    } finally {
      setApplySubmitting(false);
    }
  };

  const averageRating = useMemo(() => {
    if (reviews.length === 0) return null;
    const total = reviews.reduce((acc, r) => acc + r.rating, 0);
    return (total / reviews.length).toFixed(1);
  }, [reviews]);

  const onShiftStaff = useMemo(() => staff.filter((s) => s.onShift), [staff]);
  const activeJobs = useMemo(() => jobs.filter((j) => j.isActive), [jobs]);

  if (loading) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="animate-pulse space-y-6">
          <div className="h-64 rounded-3xl bg-stone-200" />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="h-72 rounded-2xl bg-stone-200 lg:col-span-7" />
            <div className="h-72 rounded-2xl bg-stone-200 lg:col-span-5" />
          </div>
        </div>
      </main>
    );
  }

  if (notFound || !business) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Storefront not found
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            We couldn&apos;t find a live Qspot at <span className="font-mono">/spot/{businessId}</span>.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/spot/hearth-grain-roastery')}
              className="min-h-[44px] rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              Explore Demo Storefront
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/claim')}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              Claim Your Business
            </button>
          </div>
        </div>
      </main>
    );
  }

  const showStaffAndJobs = business.tier === 'growth' || business.tier === 'pro';

  return (
    <main className="mx-auto max-w-6xl px-4 py-5 pb-20 sm:px-6 lg:py-8">
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-lg"
        >
          <Check className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Hero Storefront Header */}
      <section className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-sm">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="relative aspect-[16/9] lg:aspect-auto lg:col-span-5 bg-stone-200">
            {business.coverImage && !imageFailed ? (
              <img
                src={business.coverImage}
                alt={business.name}
                referrerPolicy="no-referrer"
                onError={() => setImageFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full min-h-[220px] flex-col items-center justify-center bg-gradient-to-br from-stone-200 via-amber-50 to-stone-100 p-6 text-center">
                <Coffee className="h-10 w-10 text-amber-700" />
                <p className="mt-2 font-display text-sm font-semibold text-slate-700">
                  {business.name}
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-col justify-between p-5 sm:p-7 lg:col-span-7">
            <div>
              {/* Clean Unboxed Metadata Line */}
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-slate-500">
                <span>{business.category}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  {business.address}
                </span>
              </div>

              <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl text-balance">
                {business.name}
              </h1>
              {business.tagline && (
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600 sm:text-base">
                  {business.tagline}
                </p>
              )}

              {/* Live Pulse Bar */}
              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                    business.isOpen
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-slate-100 text-slate-700 border border-slate-200'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" />
                  <span>{business.isOpen ? 'Open Now' : 'Closed'}</span>
                </span>

                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900 tabular-nums">
                  <span>Wait: {business.waitTime}</span>
                </span>

                {business.wifiSsid && (
                  <button
                    type="button"
                    onClick={handleCopyWifi}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-slate-200 bg-stone-50 px-3 py-1 text-xs font-medium text-slate-800 hover:bg-stone-100 transition-colors cursor-pointer"
                  >
                    <Wifi className="h-3.5 w-3.5 text-emerald-700" />
                    <span>Wi-Fi: {business.wifiSsid}</span>
                    {wifiCopied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3 w-3 text-slate-400" />
                    )}
                  </button>
                )}
              </div>

              <p className="mt-3 text-xs text-slate-500">Hours: {business.hoursText}</p>
            </div>

            {/* Highlighted Daily Spotlight Special */}
            {business.dailySpecialTitle && (
              <div className="mt-5 rounded-2xl border border-amber-200/90 bg-amber-50/70 p-4">
                <p className="text-xs font-semibold text-amber-800">
                  Daily Spotlight Special
                </p>
                <p className="mt-1 font-display text-base font-bold text-slate-900">
                  {business.dailySpecialTitle}
                </p>
                {business.dailySpecialDescription && (
                  <p className="mt-1 text-xs sm:text-sm leading-relaxed text-slate-700">
                    {business.dailySpecialDescription}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Main Two-Column Hospitality Feed */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left Column: Who's Working + Local Job Board */}
        <div className="space-y-6 lg:col-span-7">
          {/* Who's Working (Live Staff Roster) */}
          <section className="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Who&apos;s Working Now
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Say hello, send live kudos, or leave a direct tip
                </p>
              </div>
              {showStaffAndJobs && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 tabular-nums">
                  <UserCheck className="h-3.5 w-3.5" />
                  {onShiftStaff.length} on shift
                </span>
              )}
            </div>

            {!showStaffAndJobs ? (
              <p className="mt-4 text-sm text-slate-500">
                This storefront uses Qspot Starter. Live team roster and local job openings unlock on Growth and Pro plans.
              </p>
            ) : onShiftStaff.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">
                No team members are currently checked in for this shift.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-slate-100">
                {onShiftStaff.map((member) => {
                  const alreadyKudos = Boolean(kudosSent[`${businessId}:${member.id}`]);
                  return (
                    <div
                      key={member.id}
                      className="flex flex-col gap-3 py-4 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-start gap-3.5">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-900 font-display text-sm font-bold text-white">
                          {member.initials}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-sm font-bold text-slate-900">
                              {member.firstName}
                            </span>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="text-xs font-medium text-slate-600">
                              {member.role}
                            </span>
                          </div>
                          {member.askMeAbout && (
                            <p className="mt-1 text-xs text-slate-600">
                              <span className="font-medium text-slate-800">Ask me about:</span>{' '}
                              {member.askMeAbout}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pl-14 sm:pl-0 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleSendKudos(member)}
                          disabled={alreadyKudos}
                          className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors tabular-nums cursor-pointer ${
                            alreadyKudos
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-slate-200 bg-stone-50 text-slate-800 hover:bg-amber-50 hover:border-amber-200'
                          }`}
                        >
                          <Heart
                            className={`h-3.5 w-3.5 ${
                              alreadyKudos ? 'fill-emerald-600 text-emerald-600' : 'text-amber-600'
                            }`}
                          />
                          <span>{alreadyKudos ? 'Kudos Sent' : 'Send Kudos'}</span>
                          <span className="text-slate-500">({member.kudosCount})</span>
                        </button>

                        {member.tipUrl && member.tipUrl.startsWith('https://') && (
                          <a
                            href={member.tipUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
                          >
                            <span>Tip</span>
                            <ExternalLink className="h-3 w-3 text-slate-400" />
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Local Job Board */}
          {showStaffAndJobs && (
            <section className="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Local Job Board
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Love the vibe here? Apply in 60 seconds with no resume upload required.
                  </p>
                </div>
                <Briefcase className="h-5 w-5 text-amber-600 shrink-0" />
              </div>

              {activeJobs.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">
                  No open positions right now. Check back soon!
                </p>
              ) : (
                <div className="mt-4 divide-y divide-slate-100">
                  {activeJobs.map((job) => (
                    <div
                      key={job.id}
                      className="flex flex-col gap-3 py-4 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <h3 className="font-display text-sm font-bold text-slate-900">
                          {job.title}
                        </h3>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600 tabular-nums">
                          <span className="font-semibold text-emerald-700">{job.payRange}</span>
                          <span aria-hidden="true">·</span>
                          <span>{job.schedule}</span>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                          {job.description}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setApplyError(null);
                          setApplyingJob(job);
                        }}
                        className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        60-Sec Quick Apply
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        {/* Right Column: Vibe Reactions + Live Verified Reviews */}
        <div className="space-y-6 lg:col-span-5">
          {/* Vibe Reactions */}
          <section className="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-6">
            <h2 className="font-display text-lg font-bold text-slate-900">
              How&apos;s the Vibe Today?
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Tap to share live feedback with walk-in visitors
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              {VIBE_OPTIONS.map(({key, label}) => {
                const isTapped = Boolean(tappedVibes[`${businessId}:${key}`]);
                const count = business.vibeCounts[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleVibeTap(key, label)}
                    disabled={isTapped}
                    className={`flex min-h-[48px] items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors cursor-pointer ${
                      isTapped
                        ? 'border-amber-300 bg-amber-50 text-amber-900'
                        : 'border-slate-200 bg-stone-50 text-slate-800 hover:bg-stone-100'
                    }`}
                  >
                    <span className="truncate pr-2">{label}</span>
                    <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Live Verified Reviews */}
          <section className="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Verified On-Site Reviews
                </h2>
                <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                  {averageRating ? (
                    <>
                      <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                      <span className="font-semibold text-slate-900">{averageRating}</span>
                      <span aria-hidden="true">·</span>
                      <span>{reviews.length} verified check-ins</span>
                    </>
                  ) : (
                    <span>Be the first visitor to check in today</span>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setReviewError(null);
                  setShowReviewModal(true);
                }}
                className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700 transition-colors whitespace-nowrap cursor-pointer"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
                <span>Post Review</span>
              </button>
            </div>

            {reviews.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">
                No reviews yet. Scan and post an on-site review to help neighbors discover this spot.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-slate-100">
                {reviews.map((rev) => (
                  <article key={rev.id} className="py-3.5 first:pt-1 last:pb-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 font-medium text-slate-900">
                        <span>{rev.authorName}</span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-slate-500">{rev.vibeTag}</span>
                      </div>
                      <span className="text-slate-400 tabular-nums">
                        {formatRelativeTime(rev)}
                      </span>
                    </div>

                    <div className="mt-1 flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          className={`h-3.5 w-3.5 ${
                            star <= rev.rating
                              ? 'fill-amber-500 text-amber-500'
                              : 'text-slate-200'
                          }`}
                        />
                      ))}
                    </div>

                    <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                      {rev.comment}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Post On-Site Review Modal */}
      {showReviewModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-200 sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Post On-Site Review
              </h3>
              <button
                type="button"
                onClick={() => setShowReviewModal(false)}
                aria-label="Close review modal"
                className="flex h-10 w-10 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitReview} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="review-author"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Your First Name or Handle
                </label>
                <input
                  id="review-author"
                  type="text"
                  required
                  maxLength={LIMITS.authorNameMax}
                  value={reviewAuthor}
                  onChange={(e) => setReviewAuthor(e.target.value)}
                  placeholder="e.g. Alex M."
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-700">Rating</span>
                <div className="mt-1.5 flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewRating(star)}
                      aria-label={`Rate ${star} stars`}
                      className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-stone-50 hover:bg-amber-50 cursor-pointer"
                    >
                      <Star
                        className={`h-5 w-5 ${
                          star <= reviewRating
                            ? 'fill-amber-500 text-amber-500'
                            : 'text-slate-300'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-700">
                  Best Vibe Highlight
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {VIBE_OPTIONS.map(({label}) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setReviewVibe(label)}
                      className={`min-h-[40px] rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        reviewVibe === label
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-stone-50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="review-comment"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Share Your Visit
                </label>
                <textarea
                  id="review-comment"
                  required
                  rows={3}
                  maxLength={LIMITS.reviewCommentMax}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="What stood out about the service, menu, or atmosphere?"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>

              {reviewError && <p className="text-xs font-medium text-red-600">{reviewError}</p>}

              <button
                type="submit"
                disabled={reviewSubmitting}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Send className="h-4 w-4" />
                <span>{reviewSubmitting ? 'Publishing...' : 'Submit Verified Review'}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 60-Sec Quick Apply Slide-Up Drawer */}
      {applyingJob && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-200 sm:hidden" />
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-amber-700">60-Sec Quick Apply</p>
                <h3 className="mt-0.5 font-display text-lg font-bold text-slate-900">
                  {applyingJob.title}
                </h3>
                <p className="text-xs text-slate-500">
                  {applyingJob.payRange} · {applyingJob.schedule}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setApplyingJob(null)}
                aria-label="Close application drawer"
                className="flex h-10 w-10 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitApplication} className="mt-4 space-y-3.5">
              <div>
                <label
                  htmlFor="apply-name"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Full Name
                </label>
                <input
                  id="apply-name"
                  type="text"
                  required
                  maxLength={LIMITS.applicantNameMax}
                  value={applicantName}
                  onChange={(e) => setApplicantName(e.target.value)}
                  placeholder="Jordan Rivera"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="apply-contact"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Phone or Email
                </label>
                <input
                  id="apply-contact"
                  type="text"
                  required
                  maxLength={LIMITS.contactMax}
                  value={applicantContact}
                  onChange={(e) => setApplicantContact(e.target.value)}
                  placeholder="(503) 555-0192 or jordan@email.com"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="apply-availability"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Shift Availability
                </label>
                <input
                  id="apply-availability"
                  type="text"
                  required
                  maxLength={LIMITS.availabilityMax}
                  value={applicantAvailability}
                  onChange={(e) => setApplicantAvailability(e.target.value)}
                  placeholder="e.g. Mornings & weekends, 20 hrs/wk"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="apply-note"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Short Note (optional)
                </label>
                <textarea
                  id="apply-note"
                  rows={2}
                  maxLength={LIMITS.noteMax}
                  value={applicantNote}
                  onChange={(e) => setApplicantNote(e.target.value)}
                  placeholder="Quick intro or relevant experience..."
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>

              {applyError && <p className="text-xs font-medium text-red-600">{applyError}</p>}

              <button
                type="submit"
                disabled={applySubmitting}
                className="inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {applySubmitting ? 'Sending Application...' : 'Send Quick Application'}
              </button>
            </form>
          </div>
        </div>
      )}
    </main>
  );
};
