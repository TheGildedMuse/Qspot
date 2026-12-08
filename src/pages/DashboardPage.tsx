import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ArrowRight,
  Briefcase,
  Check,
  ExternalLink,
  Inbox,
  Lock,
  LogOut,
  Plus,
  QrCode,
  Store,
  Trash2,
  Users,
} from 'lucide-react';
import {QRCodeCard} from '../components/QRCodeCard';
import {useAuth} from '../hooks/useAuth';
import {db, handleFirestoreError, OperationType} from '../lib/firebase';
import {
  LIMITS,
  WAIT_TIME_OPTIONS,
  type ActiveTier,
  type ApplicationStatus,
  type Business,
  type JobApplication,
  type JobListing,
  type StaffMember,
  type WaitTimeOption,
} from '../types/qspot';

interface DashboardPageProps {
  onNavigate: (path: string) => void;
}

type DashboardTab = 'storefront' | 'team' | 'jobs' | 'qr';

function slugifyBusinessName(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base || 'my-local-spot';
}

function makeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const DashboardPage: React.FC<DashboardPageProps> = ({onNavigate}) => {
  const {authReady, user, userProfile, profileLoading, signOutUser} = useAuth();

  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [selectedBusinessId, setSelectedBusinessId] = useState<string | null>(null);
  const [loadingBusinesses, setLoadingBusinesses] = useState(true);
  const [activeTab, setActiveTab] = useState<DashboardTab>('storefront');
  const [toast, setToast] = useState<string | null>(null);

  // Create new location form
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newBizName, setNewBizName] = useState('');
  const [newBizCategory, setNewBizCategory] = useState('Neighborhood Cafe');
  const [newBizAddress, setNewBizAddress] = useState('');
  const [newBizTagline, setNewBizTagline] = useState('');
  const [creatingBiz, setCreatingBiz] = useState(false);
  const [createBizError, setCreateBizError] = useState<string | null>(null);

  // Storefront Editor state
  const [editName, setEditName] = useState('');
  const [editTagline, setEditTagline] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editHours, setEditHours] = useState('');
  const [editIsOpen, setEditIsOpen] = useState(true);
  const [editWaitTime, setEditWaitTime] = useState<WaitTimeOption>('No wait');
  const [editWifiSsid, setEditWifiSsid] = useState('');
  const [editWifiPass, setEditWifiPass] = useState('');
  const [editSpecialTitle, setEditSpecialTitle] = useState('');
  const [editSpecialDesc, setEditSpecialDesc] = useState('');
  const [savingStorefront, setSavingStorefront] = useState(false);

  // Team & Shift Manager state
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffRole, setNewStaffRole] = useState('');
  const [newStaffAskMe, setNewStaffAskMe] = useState('');
  const [newStaffTipUrl, setNewStaffTipUrl] = useState('');
  const [addingStaff, setAddingStaff] = useState(false);
  const [staffError, setStaffError] = useState<string | null>(null);

  // Job Board & Applicant Inbox state
  const [jobsList, setJobsList] = useState<JobListing[]>([]);
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [newJobTitle, setNewJobTitle] = useState('');
  const [newJobPay, setNewJobPay] = useState('');
  const [newJobSchedule, setNewJobSchedule] = useState('');
  const [newJobDesc, setNewJobDesc] = useState('');
  const [addingJob, setAddingJob] = useState(false);
  const [jobError, setJobError] = useState<string | null>(null);

  const showNotice = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  const hasActiveSubscription =
    userProfile?.subscriptionStatus === 'active' ||
    userProfile?.subscriptionStatus === 'trialing';

  const ownerTier: ActiveTier =
    userProfile?.subscriptionTier === 'starter' ||
    userProfile?.subscriptionTier === 'growth' ||
    userProfile?.subscriptionTier === 'pro'
      ? userProfile.subscriptionTier
      : 'starter';

  // Load owner's businesses
  useEffect(() => {
    if (!authReady || !user || !hasActiveSubscription) {
      setLoadingBusinesses(false);
      return;
    }

    const q = query(
      collection(db, 'businesses'),
      where('ownerId', '==', user.uid),
      limit(20)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Business);
        setBusinesses(list);
        setLoadingBusinesses(false);
        if (list.length > 0) {
          setSelectedBusinessId((prev) =>
            prev && list.some((b) => b.businessId === prev) ? prev : list[0].businessId
          );
        }
      },
      (err) => {
        setLoadingBusinesses(false);
        handleFirestoreError(err, OperationType.LIST, 'businesses');
      }
    );

    return unsub;
  }, [authReady, user, hasActiveSubscription]);

  const currentBusiness = useMemo(
    () => businesses.find((b) => b.businessId === selectedBusinessId) ?? null,
    [businesses, selectedBusinessId]
  );

  // Sync Storefront Editor fields when selected business changes
  useEffect(() => {
    if (!currentBusiness) return;
    setEditName(currentBusiness.name);
    setEditTagline(currentBusiness.tagline);
    setEditCategory(currentBusiness.category);
    setEditAddress(currentBusiness.address);
    setEditHours(currentBusiness.hoursText);
    setEditIsOpen(currentBusiness.isOpen);
    setEditWaitTime(currentBusiness.waitTime);
    setEditWifiSsid(currentBusiness.wifiSsid);
    setEditWifiPass(currentBusiness.wifiPassword);
    setEditSpecialTitle(currentBusiness.dailySpecialTitle);
    setEditSpecialDesc(currentBusiness.dailySpecialDescription);
  }, [currentBusiness]);

  // Keep business.tier synced if owner upgraded plan
  useEffect(() => {
    if (!currentBusiness || !user || !hasActiveSubscription) return;
    if (currentBusiness.tier !== ownerTier) {
      updateDoc(doc(db, 'businesses', currentBusiness.businessId), {
        tier: ownerTier,
        updatedAt: serverTimestamp(),
      }).catch((err) => {
        console.warn('Tier sync note:', err);
      });
    }
  }, [currentBusiness, ownerTier, user, hasActiveSubscription]);

  // Load Staff & Jobs for selected business
  useEffect(() => {
    if (!authReady || !user || !currentBusiness) {
      setStaffList([]);
      setJobsList([]);
      setApplications([]);
      return;
    }

    const bizId = currentBusiness.businessId;

    const unsubStaff = onSnapshot(
      query(collection(db, 'businesses', bizId, 'staff'), limit(50)),
      (snap) => {
        setStaffList(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<StaffMember, 'id'>),
          }))
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `businesses/${bizId}/staff`);
      }
    );

    const unsubJobs = onSnapshot(
      query(collection(db, 'businesses', bizId, 'jobs'), limit(50)),
      (snap) => {
        setJobsList(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<JobListing, 'id'>),
          }))
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `businesses/${bizId}/jobs`);
      }
    );

    return () => {
      unsubStaff();
      unsubJobs();
    };
  }, [authReady, user, currentBusiness]);

  // Load Applicant Inbox across owner's jobs
  const loadApplications = useCallback(async () => {
    if (!currentBusiness || jobsList.length === 0) {
      setApplications([]);
      return;
    }

    const bizId = currentBusiness.businessId;
    try {
      const allApps: JobApplication[] = [];
      for (const job of jobsList) {
        const snap = await getDocs(
          query(
            collection(db, 'businesses', bizId, 'jobs', job.id, 'applications'),
            orderBy('createdAt', 'desc'),
            limit(25)
          )
        );
        for (const appDoc of snap.docs) {
          allApps.push({
            id: appDoc.id,
            jobId: job.id,
            ...(appDoc.data() as Omit<JobApplication, 'id' | 'jobId'>),
          });
        }
      }
      allApps.sort(
        (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
      );
      setApplications(allApps);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.LIST,
        `businesses/${bizId}/jobs/applications`
      );
    }
  }, [currentBusiness, jobsList]);

  useEffect(() => {
    void loadApplications();
  }, [loadApplications]);

  const handleCreateBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !hasActiveSubscription) return;
    setCreateBizError(null);

    if (businesses.length >= 1 && ownerTier !== 'pro') {
      setCreateBizError('Multi-location storefronts require the Multi-Spot Pro ($99/mo) plan.');
      return;
    }

    const cleanName = newBizName.trim();
    if (cleanName.length < LIMITS.businessNameMin || cleanName.length > LIMITS.businessNameMax) {
      setCreateBizError(`Business name must be ${LIMITS.businessNameMin}–${LIMITS.businessNameMax} characters.`);
      return;
    }

    setCreatingBiz(true);
    try {
      const slug = `${slugifyBusinessName(cleanName)}-${Math.random().toString(36).slice(2, 6)}`;
      const newBiz: Business = {
        businessId: slug,
        ownerId: user.uid,
        name: cleanName,
        tagline:
          newBizTagline.trim().slice(0, LIMITS.taglineMax) ||
          'Fresh local hospitality, live wait times, and daily specials.',
        category:
          newBizCategory.trim().slice(0, LIMITS.categoryMax) || 'Local Spot',
        address:
          newBizAddress.trim().slice(0, LIMITS.addressMax) || 'Main Street',
        hoursText: 'Daily 8:00 AM – 6:00 PM',
        isOpen: true,
        waitTime: 'No wait',
        wifiSsid: `${cleanName.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12) || 'Guest'}WiFi`,
        wifiPassword: 'WelcomeGuest',
        dailySpecialTitle: "Today's Chef & House Spotlight",
        dailySpecialDescription: 'Ask our team at the counter about today’s seasonal feature.',
        coverImage: '/src/assets/images/storefront_coffee_roastery_1796593615419.jpg',
        tier: ownerTier,
        vibeCounts: {
          greatMusic: 0,
          fastService: 0,
          cozyVibes: 0,
          friendlyStaff: 0,
        },
        isDemo: false,
      };

      await setDoc(doc(db, 'businesses', slug), {
        ...newBiz,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setSelectedBusinessId(slug);
      setShowCreateForm(false);
      setNewBizName('');
      setNewBizAddress('');
      setNewBizTagline('');
      showNotice(`${cleanName} is now live!`);
    } catch (err) {
      setCreateBizError('Could not create storefront. Verify your setup consent and subscription.');
      handleFirestoreError(err, OperationType.CREATE, 'businesses');
    } finally {
      setCreatingBiz(false);
    }
  };

  const handleSaveStorefront = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentBusiness) return;
    setSavingStorefront(true);
    try {
      await updateDoc(doc(db, 'businesses', currentBusiness.businessId), {
        name: editName.trim().slice(0, LIMITS.businessNameMax) || currentBusiness.name,
        tagline: editTagline.trim().slice(0, LIMITS.taglineMax),
        category: editCategory.trim().slice(0, LIMITS.categoryMax) || currentBusiness.category,
        address: editAddress.trim().slice(0, LIMITS.addressMax),
        hoursText: editHours.trim().slice(0, LIMITS.hoursMax),
        isOpen: editIsOpen,
        waitTime: editWaitTime,
        wifiSsid: editWifiSsid.trim().slice(0, LIMITS.wifiMax),
        wifiPassword: editWifiPass.trim().slice(0, LIMITS.wifiMax),
        dailySpecialTitle: editSpecialTitle.trim().slice(0, LIMITS.specialTitleMax),
        dailySpecialDescription: editSpecialDesc.trim().slice(0, LIMITS.specialDescMax),
        tier: ownerTier,
        updatedAt: serverTimestamp(),
      });
      showNotice('Storefront pulse & details updated live');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `businesses/${currentBusiness.businessId}`);
    } finally {
      setSavingStorefront(false);
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentBusiness) return;
    setStaffError(null);

    if (ownerTier === 'starter') {
      setStaffError('Upgrade to Growth Spot ($49/mo) to unlock the live staff roster.');
      return;
    }
    if (ownerTier === 'growth' && staffList.length >= 15) {
      setStaffError('Growth Spot supports up to 15 staff members. Upgrade to Multi-Spot Pro for unlimited staff.');
      return;
    }

    const cleanFirst = newStaffName.trim();
    const cleanRole = newStaffRole.trim();
    const cleanTip = newStaffTipUrl.trim();

    if (cleanFirst.length < 1 || cleanRole.length < 2) {
      setStaffError('Please enter both first name and role.');
      return;
    }
    if (cleanTip && !cleanTip.startsWith('https://')) {
      setStaffError('Tip link must start with https:// (or leave blank).');
      return;
    }

    setAddingStaff(true);
    try {
      await addDoc(collection(db, 'businesses', currentBusiness.businessId, 'staff'), {
        firstName: cleanFirst.slice(0, LIMITS.staffFirstNameMax),
        initials: makeInitials(cleanFirst),
        role: cleanRole.slice(0, LIMITS.staffRoleMax),
        askMeAbout: newStaffAskMe.trim().slice(0, LIMITS.askMeAboutMax),
        tipUrl: cleanTip.slice(0, LIMITS.tipUrlMax),
        onShift: true,
        kudosCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNewStaffName('');
      setNewStaffRole('');
      setNewStaffAskMe('');
      setNewStaffTipUrl('');
      showNotice(`${cleanFirst} added to team roster`);
    } catch (err) {
      setStaffError('Could not add team member.');
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `businesses/${currentBusiness.businessId}/staff`
      );
    } finally {
      setAddingStaff(false);
    }
  };

  const handleToggleOnShift = async (member: StaffMember) => {
    if (!currentBusiness) return;
    try {
      await updateDoc(
        doc(db, 'businesses', currentBusiness.businessId, 'staff', member.id),
        {
          onShift: !member.onShift,
          updatedAt: serverTimestamp(),
        }
      );
      showNotice(
        `${member.firstName} is now ${!member.onShift ? 'on shift' : 'off shift'}`
      );
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `businesses/${currentBusiness.businessId}/staff/${member.id}`
      );
    }
  };

  const handleRemoveStaff = async (member: StaffMember) => {
    if (!currentBusiness) return;
    try {
      await deleteDoc(
        doc(db, 'businesses', currentBusiness.businessId, 'staff', member.id)
      );
      showNotice(`Removed ${member.firstName}`);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `businesses/${currentBusiness.businessId}/staff/${member.id}`
      );
    }
  };

  const activeJobCount = useMemo(
    () => jobsList.filter((j) => j.isActive).length,
    [jobsList]
  );

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentBusiness) return;
    setJobError(null);

    if (ownerTier === 'starter') {
      setJobError('Upgrade to Growth Spot ($49/mo) to publish local job openings.');
      return;
    }
    if (ownerTier === 'growth' && activeJobCount >= 3) {
      setJobError(
        'Growth Spot allows up to 3 active job postings. Pause an open listing or upgrade to Multi-Spot Pro.'
      );
      return;
    }

    const cleanTitle = newJobTitle.trim();
    const cleanPay = newJobPay.trim();
    const cleanSched = newJobSchedule.trim();
    const cleanDesc = newJobDesc.trim();

    if (
      cleanTitle.length < LIMITS.jobTitleMin ||
      cleanPay.length < LIMITS.payRangeMin ||
      cleanSched.length < LIMITS.scheduleMin ||
      cleanDesc.length < LIMITS.jobDescMin
    ) {
      setJobError('Please complete job title, pay range, schedule, and short description.');
      return;
    }

    setAddingJob(true);
    try {
      await addDoc(collection(db, 'businesses', currentBusiness.businessId, 'jobs'), {
        title: cleanTitle.slice(0, LIMITS.jobTitleMax),
        payRange: cleanPay.slice(0, LIMITS.payRangeMax),
        schedule: cleanSched.slice(0, LIMITS.scheduleMax),
        description: cleanDesc.slice(0, LIMITS.jobDescMax),
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNewJobTitle('');
      setNewJobPay('');
      setNewJobSchedule('');
      setNewJobDesc('');
      showNotice('Job opening published to storefront');
    } catch (err) {
      setJobError('Unable to publish job opening.');
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `businesses/${currentBusiness.businessId}/jobs`
      );
    } finally {
      setAddingJob(false);
    }
  };

  const handleToggleJobActive = async (job: JobListing) => {
    if (!currentBusiness) return;
    setJobError(null);
    if (!job.isActive && ownerTier === 'growth' && activeJobCount >= 3) {
      setJobError('Growth Spot allows up to 3 active jobs at once. Pause another job first.');
      return;
    }
    try {
      await updateDoc(doc(db, 'businesses', currentBusiness.businessId, 'jobs', job.id), {
        isActive: !job.isActive,
        updatedAt: serverTimestamp(),
      });
      showNotice(job.isActive ? 'Job listing paused' : 'Job listing resumed');
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `businesses/${currentBusiness.businessId}/jobs/${job.id}`
      );
    }
  };

  const handleDeleteJob = async (job: JobListing) => {
    if (!currentBusiness) return;
    try {
      await deleteDoc(doc(db, 'businesses', currentBusiness.businessId, 'jobs', job.id));
      showNotice('Job listing deleted');
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `businesses/${currentBusiness.businessId}/jobs/${job.id}`
      );
    }
  };

  const handleUpdateApplicationStatus = async (
    appItem: JobApplication,
    nextStatus: ApplicationStatus
  ) => {
    if (!currentBusiness) return;
    try {
      await updateDoc(
        doc(
          db,
          'businesses',
          currentBusiness.businessId,
          'jobs',
          appItem.jobId,
          'applications',
          appItem.id
        ),
        {status: nextStatus}
      );
      setApplications((prev) =>
        prev.map((a) => (a.id === appItem.id ? {...a, status: nextStatus} : a))
      );
      showNotice(`Marked ${appItem.applicantName} as ${nextStatus}`);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `businesses/${currentBusiness.businessId}/jobs/${appItem.jobId}/applications/${appItem.id}`
      );
    }
  };

  if (!authReady || profileLoading || loadingBusinesses) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="animate-pulse space-y-6">
          <div className="h-16 rounded-2xl bg-stone-200" />
          <div className="h-96 rounded-3xl bg-stone-200" />
        </div>
      </main>
    );
  }

  // Protected Route Gate
  if (!user || !user.emailVerified || !hasActiveSubscription) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold text-slate-900">
            Owner Subscription Required
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Complete your business owner sign-in, mandatory setup consent, and subscription plan selection to access the Qspot Dashboard.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/claim')}
            className="mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
          >
            <span>Continue Owner Setup</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </main>
    );
  }

  // First-time Business Setup when owner has 0 storefronts
  if (businesses.length === 0 || showCreateForm) {
    return (
      <main className="mx-auto max-w-xl px-4 py-10 sm:px-6">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-amber-700">
                {ownerTier.toUpperCase()} PLAN · {userProfile?.subscriptionStatus.toUpperCase()}
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
                {businesses.length === 0 ? 'Launch Your First Qspot' : 'Add New Location'}
              </h1>
            </div>
            {businesses.length > 0 && (
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>

          <form onSubmit={handleCreateBusiness} className="mt-6 space-y-4">
            <div>
              <label htmlFor="new-biz-name" className="block text-xs font-semibold text-slate-700">
                Business Name
              </label>
              <input
                id="new-biz-name"
                type="text"
                required
                maxLength={LIMITS.businessNameMax}
                value={newBizName}
                onChange={(e) => setNewBizName(e.target.value)}
                placeholder="Cedar & Bloom Bakery"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="new-biz-cat" className="block text-xs font-semibold text-slate-700">
                  Category
                </label>
                <input
                  id="new-biz-cat"
                  type="text"
                  required
                  maxLength={LIMITS.categoryMax}
                  value={newBizCategory}
                  onChange={(e) => setNewBizCategory(e.target.value)}
                  placeholder="Coffee Roastery"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="new-biz-addr" className="block text-xs font-semibold text-slate-700">
                  Street Address
                </label>
                <input
                  id="new-biz-addr"
                  type="text"
                  required
                  maxLength={LIMITS.addressMax}
                  value={newBizAddress}
                  onChange={(e) => setNewBizAddress(e.target.value)}
                  placeholder="240 Elm St, Portland"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="new-biz-tag" className="block text-xs font-semibold text-slate-700">
                Short Tagline
              </label>
              <input
                id="new-biz-tag"
                type="text"
                maxLength={LIMITS.taglineMax}
                value={newBizTagline}
                onChange={(e) => setNewBizTagline(e.target.value)}
                placeholder="Sourdough pastries & single-origin espresso"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
              />
            </div>

            {createBizError && (
              <p className="text-xs font-medium text-red-600">{createBizError}</p>
            )}

            <button
              type="submit"
              disabled={creatingBiz}
              className="min-h-[48px] w-full rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              {creatingBiz ? 'Creating Storefront...' : 'Create Live Storefront'}
            </button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 pb-20 sm:px-6 lg:py-8">
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-lg no-print"
        >
          <Check className="h-4 w-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      {/* Owner Header Bar */}
      <div className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between no-print">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-emerald-700">
              {ownerTier === 'pro'
                ? 'Multi-Spot Pro'
                : ownerTier === 'growth'
                  ? 'Growth Spot'
                  : 'Starter Spot'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{userProfile?.subscriptionStatus === 'trialing' ? '14-Day Preview Trial' : 'Active Subscription'}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{user.email}</span>
          </div>
          <h1 className="mt-1 font-display text-xl font-bold text-slate-900 sm:text-2xl truncate">
            {currentBusiness?.name || 'Owner Dashboard'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {businesses.length > 1 && (
            <select
              aria-label="Select business location"
              value={selectedBusinessId || ''}
              onChange={(e) => setSelectedBusinessId(e.target.value)}
              className="h-10 rounded-xl border border-slate-200 bg-stone-50 px-3 text-xs font-semibold text-slate-800"
            >
              {businesses.map((b) => (
                <option key={b.businessId} value={b.businessId}>
                  {b.name}
                </option>
              ))}
            </select>
          )}

          {ownerTier === 'pro' && (
            <button
              type="button"
              onClick={() => setShowCreateForm(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Location</span>
            </button>
          )}

          {currentBusiness && (
            <button
              type="button"
              onClick={() => onNavigate(`/spot/${currentBusiness.businessId}`)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
            >
              <span>Live View</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={signOutUser}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Dashboard Tab Navigation */}
      <nav
        aria-label="Dashboard sections"
        className="mt-5 flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 no-print"
      >
        {[
          {id: 'storefront' as const, label: 'Storefront Editor', icon: Store},
          {id: 'team' as const, label: 'Team & Shifts', icon: Users},
          {id: 'jobs' as const, label: 'Jobs & Applicants', icon: Briefcase},
          {id: 'qr' as const, label: 'QR Code Card', icon: QrCode},
        ].map(({id, label, icon: Icon}) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-stone-50 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
              {id === 'jobs' && applications.filter((a) => a.status === 'new').length > 0 && (
                <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                  {applications.filter((a) => a.status === 'new').length}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* TAB 1: Storefront Editor */}
      {activeTab === 'storefront' && currentBusiness && (
        <form
          onSubmit={handleSaveStorefront}
          className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12"
        >
          <div className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 lg:col-span-7">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Storefront Identity &amp; Wi-Fi
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Business Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.businessNameMax}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Category</label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.categoryMax}
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Tagline</label>
              <input
                type="text"
                maxLength={LIMITS.taglineMax}
                value={editTagline}
                onChange={(e) => setEditTagline(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Address</label>
                <input
                  type="text"
                  maxLength={LIMITS.addressMax}
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Operating Hours
                </label>
                <input
                  type="text"
                  maxLength={LIMITS.hoursMax}
                  value={editHours}
                  onChange={(e) => setEditHours(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Guest Wi-Fi Network (SSID)
                </label>
                <input
                  type="text"
                  maxLength={LIMITS.wifiMax}
                  value={editWifiSsid}
                  onChange={(e) => setEditWifiSsid(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Guest Wi-Fi Password
                </label>
                <input
                  type="text"
                  maxLength={LIMITS.wifiMax}
                  value={editWifiPass}
                  onChange={(e) => setEditWifiPass(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono"
                />
              </div>
            </div>
          </div>

          <div className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 lg:col-span-5">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Live Wait Time &amp; Daily Special
            </h2>

            <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-stone-50 p-4">
              <div>
                <p className="font-display text-sm font-bold text-slate-900">
                  Storefront Status
                </p>
                <p className="text-xs text-slate-500">
                  {editIsOpen ? 'Showing Open Now to walk-ins' : 'Showing Closed'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditIsOpen((v) => !v)}
                className={`min-h-[38px] rounded-xl px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  editIsOpen
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-200 text-slate-800'
                }`}
              >
                {editIsOpen ? 'Open' : 'Closed'}
              </button>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700">
                Live Wait Time Selector
              </span>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {WAIT_TIME_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setEditWaitTime(opt)}
                    className={`min-h-[40px] rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      editWaitTime === opt
                        ? 'border-amber-600 bg-amber-50 text-amber-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-stone-50'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Daily Spotlight Special Title
              </label>
              <input
                type="text"
                maxLength={LIMITS.specialTitleMax}
                value={editSpecialTitle}
                onChange={(e) => setEditSpecialTitle(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Daily Special Description
              </label>
              <textarea
                rows={3}
                maxLength={LIMITS.specialDescMax}
                value={editSpecialDesc}
                onChange={(e) => setEditSpecialDesc(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={savingStorefront}
              className="min-h-[48px] w-full rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {savingStorefront ? 'Saving Changes...' : 'Save Storefront Updates'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 2: Team & Shift Manager */}
      {activeTab === 'team' && currentBusiness && (
        <section className="mt-6">
          {ownerTier === 'starter' ? (
            <div className="rounded-3xl border border-amber-200 bg-amber-50/70 p-8 text-center">
              <h2 className="font-display text-xl font-bold text-slate-900">
                Unlock Live Team Roster &amp; Kudos on Growth Spot
              </h2>
              <p className="mx-auto mt-2 max-w-lg text-sm text-slate-600">
                Your Starter Spot plan includes your QR storefront, wait times, specials, and reviews. Upgrade to Growth Spot ($49/mo) to showcase up to 15 staff with live shift switches, kudos, and tip links.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/claim')}
                className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                <span>Upgrade Plan</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
              <div className="rounded-3xl border border-slate-200 bg-white p-6 lg:col-span-7">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      Team &amp; Shift Switches
                    </h2>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {ownerTier === 'growth'
                        ? `${staffList.length} / 15 staff profiles used`
                        : `${staffList.length} staff profiles (Unlimited on Pro)`}
                    </p>
                  </div>
                </div>

                {staffList.length === 0 ? (
                  <p className="mt-4 text-sm text-slate-500">
                    Add your team members on the right so guests can see who&apos;s working and send kudos.
                  </p>
                ) : (
                  <div className="mt-4 divide-y divide-slate-100">
                    {staffList.map((member) => (
                      <div
                        key={member.id}
                        className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
                            {member.initials}
                          </div>
                          <div className="min-w-0">
                            <p className="font-display text-sm font-bold text-slate-900 truncate">
                              {member.firstName} · {member.role}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {member.askMeAbout || 'No prompt'} · {member.kudosCount} kudos
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleOnShift(member)}
                            className={`min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                              member.onShift
                                ? 'bg-emerald-700 text-white'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            {member.onShift ? 'On Shift' : 'Off Shift'}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleRemoveStaff(member)}
                            aria-label={`Remove ${member.firstName}`}
                            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-400 hover:text-red-600 hover:border-red-200 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <form
                onSubmit={handleAddStaff}
                className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 lg:col-span-5"
              >
                <h3 className="font-display text-base font-bold text-slate-900">
                  Add Staff Profile
                </h3>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    First Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={LIMITS.staffFirstNameMax}
                    value={newStaffName}
                    onChange={(e) => setNewStaffName(e.target.value)}
                    placeholder="Maya"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Role</label>
                  <input
                    type="text"
                    required
                    maxLength={LIMITS.staffRoleMax}
                    value={newStaffRole}
                    onChange={(e) => setNewStaffRole(e.target.value)}
                    placeholder="Head Barista"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    &ldquo;Ask me about...&rdquo; Prompt
                  </label>
                  <input
                    type="text"
                    maxLength={LIMITS.askMeAboutMax}
                    value={newStaffAskMe}
                    onChange={(e) => setNewStaffAskMe(e.target.value)}
                    placeholder="Single-origin pour-overs"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    External Tip Link (optional HTTPS URL)
                  </label>
                  <input
                    type="url"
                    maxLength={LIMITS.tipUrlMax}
                    value={newStaffTipUrl}
                    onChange={(e) => setNewStaffTipUrl(e.target.value)}
                    placeholder="https://venmo.com/..."
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>

                {staffError && <p className="text-xs font-medium text-red-600">{staffError}</p>}

                <button
                  type="submit"
                  disabled={addingStaff}
                  className="min-h-[46px] w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  {addingStaff ? 'Adding...' : 'Add to Live Roster'}
                </button>
              </form>
            </div>
          )}
        </section>
      )}

      {/* TAB 3: Job Board & Applicant Inbox */}
      {activeTab === 'jobs' && currentBusiness && (
        <section className="mt-6">
          {ownerTier === 'starter' ? (
            <div className="rounded-3xl border border-amber-200 bg-amber-50/70 p-8 text-center">
              <h2 className="font-display text-xl font-bold text-slate-900">
                Hire Walk-In Regulars with Local Job Board
              </h2>
              <p className="mx-auto mt-2 max-w-lg text-sm text-slate-600">
                Upgrade to Growth Spot ($49/mo) for up to 3 active job postings with 60-Sec Quick Apply, or Multi-Spot Pro ($99/mo) for unlimited openings.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/claim')}
                className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                <span>Upgrade Plan</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
              {/* Left: Postings + Form */}
              <div className="space-y-6 lg:col-span-6">
                <form
                  onSubmit={handleCreateJob}
                  className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Publish Job Opening
                    </h2>
                    <span className="text-xs font-semibold text-slate-500 tabular-nums">
                      {ownerTier === 'growth'
                        ? `${activeJobCount} / 3 active`
                        : `${activeJobCount} active (Unlimited)`}
                    </span>
                  </div>

                  <input
                    type="text"
                    required
                    maxLength={LIMITS.jobTitleMax}
                    value={newJobTitle}
                    onChange={(e) => setNewJobTitle(e.target.value)}
                    placeholder="Role Title (e.g. Weekend Barista)"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      type="text"
                      required
                      maxLength={LIMITS.payRangeMax}
                      value={newJobPay}
                      onChange={(e) => setNewJobPay(e.target.value)}
                      placeholder="Pay (e.g. $20–$24/hr + tips)"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                    />
                    <input
                      type="text"
                      required
                      maxLength={LIMITS.scheduleMax}
                      value={newJobSchedule}
                      onChange={(e) => setNewJobSchedule(e.target.value)}
                      placeholder="Schedule (e.g. Sat–Sun mornings)"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  <textarea
                    required
                    rows={2}
                    maxLength={LIMITS.jobDescMax}
                    value={newJobDesc}
                    onChange={(e) => setNewJobDesc(e.target.value)}
                    placeholder="Brief overview of shifts and responsibilities..."
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />

                  {jobError && <p className="text-xs font-medium text-red-600">{jobError}</p>}

                  <button
                    type="submit"
                    disabled={addingJob}
                    className="min-h-[46px] w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                  >
                    {addingJob ? 'Publishing...' : 'Publish Job Listing'}
                  </button>
                </form>

                <div className="rounded-3xl border border-slate-200 bg-white p-6">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Your Job Listings
                  </h3>
                  {jobsList.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500">No job postings created yet.</p>
                  ) : (
                    <div className="mt-3 divide-y divide-slate-100">
                      {jobsList.map((job) => (
                        <div
                          key={job.id}
                          className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <p className="font-display text-sm font-bold text-slate-900">
                              {job.title}
                            </p>
                            <p className="text-xs text-slate-500 tabular-nums">
                              {job.payRange} · {job.schedule}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleToggleJobActive(job)}
                              className={`min-h-[36px] rounded-xl px-3 py-1 text-xs font-semibold cursor-pointer ${
                                job.isActive
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {job.isActive ? 'Active' : 'Paused'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteJob(job)}
                              aria-label={`Delete ${job.title}`}
                              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Applicant Inbox */}
              <div className="rounded-3xl border border-slate-200 bg-white p-6 lg:col-span-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Inbox className="h-5 w-5 text-amber-600" />
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Quick Apply Applicant Inbox
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => loadApplications()}
                    className="text-xs font-semibold text-amber-700 hover:text-amber-800 cursor-pointer"
                  >
                    Refresh
                  </button>
                </div>

                {applications.length === 0 ? (
                  <p className="mt-4 text-sm text-slate-500">
                    No walk-in applications received yet. Candidates who tap &ldquo;60-Sec Quick Apply&rdquo; on your QR storefront will appear here.
                  </p>
                ) : (
                  <div className="mt-4 divide-y divide-slate-100">
                    {applications.map((item) => (
                      <div key={item.id} className="py-4 first:pt-1 last:pb-1">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-display text-sm font-bold text-slate-900">
                              {item.applicantName}
                            </p>
                            <p className="text-xs font-medium text-amber-800">
                              Applied for: {item.jobTitle}
                            </p>
                          </div>
                          <select
                            aria-label={`Status for ${item.applicantName}`}
                            value={item.status}
                            onChange={(e) =>
                              handleUpdateApplicationStatus(
                                item,
                                e.target.value as ApplicationStatus
                              )
                            }
                            className="h-8 rounded-lg border border-slate-200 bg-stone-50 px-2 text-xs font-semibold text-slate-800"
                          >
                            <option value="new">New</option>
                            <option value="reviewed">Reviewed</option>
                            <option value="contacted">Contacted</option>
                            <option value="archived">Archived</option>
                          </select>
                        </div>

                        <p className="mt-2 text-xs text-slate-700">
                          <strong>Contact:</strong> {item.contact} ·{' '}
                          <strong>Availability:</strong> {item.availability}
                        </p>
                        {item.note && (
                          <p className="mt-1.5 rounded-xl bg-stone-50 p-2.5 text-xs text-slate-600">
                            {item.note}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 4: QR Code Card Generator */}
      {activeTab === 'qr' && currentBusiness && (
        <section className="mt-6">
          <QRCodeCard
            businessId={currentBusiness.businessId}
            businessName={currentBusiness.name}
            category={currentBusiness.category}
            tagline={currentBusiness.tagline}
            onOpenStorefront={() => onNavigate(`/spot/${currentBusiness.businessId}`)}
          />
        </section>
      )}
    </main>
  );
};
