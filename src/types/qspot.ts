import type {Timestamp} from 'firebase/firestore';

export type SubscriptionTier = 'none' | 'starter' | 'growth' | 'pro';
export type ActiveTier = 'starter' | 'growth' | 'pro';
export type SubscriptionStatus = 'inactive' | 'trialing' | 'active' | 'past_due' | 'canceled';
export type WaitTimeOption = 'No wait' | '5–10 min' | '15–20 min' | '25+ min' | 'Closed';
export type VibeKey = 'greatMusic' | 'fastService' | 'cozyVibes' | 'friendlyStaff';
export type VibeTagLabel = 'Great Music' | 'Fast Service' | 'Cozy Vibes' | 'Friendly Staff';
export type ApplicationStatus = 'new' | 'reviewed' | 'contacted' | 'archived';

export const WAIT_TIME_OPTIONS: WaitTimeOption[] = [
  'No wait',
  '5–10 min',
  '15–20 min',
  '25+ min',
  'Closed',
];

export const VIBE_OPTIONS: {key: VibeKey; label: VibeTagLabel}[] = [
  {key: 'greatMusic', label: 'Great Music'},
  {key: 'fastService', label: 'Fast Service'},
  {key: 'cozyVibes', label: 'Cozy Vibes'},
  {key: 'friendlyStaff', label: 'Friendly Staff'},
];

export const LIMITS = {
  idPattern: /^[a-zA-Z0-9_-]+$/,
  uidMax: 128,
  emailMax: 200,
  displayNameMax: 100,
  signedNameMin: 2,
  signedNameMax: 120,
  businessNameMin: 2,
  businessNameMax: 100,
  taglineMax: 160,
  categoryMin: 2,
  categoryMax: 60,
  addressMax: 200,
  hoursMax: 160,
  wifiMax: 64,
  specialTitleMax: 100,
  specialDescMax: 240,
  authorNameMin: 1,
  authorNameMax: 60,
  reviewCommentMin: 3,
  reviewCommentMax: 500,
  staffFirstNameMin: 1,
  staffFirstNameMax: 50,
  staffInitialsMax: 4,
  staffRoleMin: 2,
  staffRoleMax: 60,
  askMeAboutMax: 140,
  tipUrlMax: 300,
  jobTitleMin: 2,
  jobTitleMax: 80,
  payRangeMin: 2,
  payRangeMax: 50,
  scheduleMin: 2,
  scheduleMax: 80,
  jobDescMin: 5,
  jobDescMax: 400,
  applicantNameMin: 2,
  applicantNameMax: 80,
  contactMin: 4,
  contactMax: 140,
  availabilityMin: 2,
  availabilityMax: 100,
  noteMax: 400,
} as const;

export interface PricingTierInfo {
  id: ActiveTier;
  name: string;
  priceMonthly: number;
  audience: string;
  popular?: boolean;
  staffLimit: number | null;
  jobLimit: number | null;
  multiLocation: boolean;
  features: string[];
}

export const PRICING_TIERS: PricingTierInfo[] = [
  {
    id: 'starter',
    name: 'Starter Spot',
    priceMonthly: 19,
    audience: 'For solo cafes, bakeries & boutiques',
    staffLimit: 0,
    jobLimit: 0,
    multiLocation: false,
    features: [
      'Custom Qspot printable QR card',
      'Live storefront details & Wi-Fi tap-to-copy',
      'Real-time wait time selector & daily specials',
      'Verified on-site reviews & vibe reactions',
    ],
  },
  {
    id: 'growth',
    name: 'Growth Spot',
    priceMonthly: 49,
    audience: 'For active neighborhood hospitality teams',
    popular: true,
    staffLimit: 15,
    jobLimit: 3,
    multiLocation: false,
    features: [
      'Everything in Starter Spot',
      'Live "Who\'s Working" staff roster (up to 15 staff)',
      'Instant Kudos counter & external tip links',
      'Up to 3 active job listings with 60-Sec Quick Apply',
    ],
  },
  {
    id: 'pro',
    name: 'Multi-Spot Pro',
    priceMonthly: 99,
    audience: 'For growing groups & multi-location operators',
    staffLimit: null,
    jobLimit: null,
    multiLocation: true,
    features: [
      'Everything in Growth Spot',
      'Unlimited staff profiles & live shift toggles',
      'Unlimited active job postings & applicant inbox',
      'Multi-location storefront switcher & management',
    ],
  },
];

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  subscriptionTier: SubscriptionTier;
  subscriptionStatus: SubscriptionStatus;
  consentId?: string;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ConsentRecord {
  id?: string;
  uid: string;
  signedName: string;
  ownershipConfirmed: boolean;
  employeePrivacyConfirmed: boolean;
  termsAndBillingConfirmed: boolean;
  policyVersion: 'v1.0';
  acceptedAt?: Timestamp;
}

export interface VibeCounts {
  greatMusic: number;
  fastService: number;
  cozyVibes: number;
  friendlyStaff: number;
}

export interface Business {
  businessId: string;
  ownerId: string;
  name: string;
  tagline: string;
  category: string;
  address: string;
  hoursText: string;
  isOpen: boolean;
  waitTime: WaitTimeOption;
  wifiSsid: string;
  wifiPassword: string;
  dailySpecialTitle: string;
  dailySpecialDescription: string;
  coverImage: string;
  tier: ActiveTier;
  vibeCounts: VibeCounts;
  isDemo: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Review {
  id: string;
  authorName: string;
  rating: number;
  comment: string;
  vibeTag: VibeTagLabel;
  isVerifiedOnSite: boolean;
  createdAt?: Timestamp;
  createdAtMillis?: number;
}

export interface StaffMember {
  id: string;
  firstName: string;
  initials: string;
  role: string;
  askMeAbout: string;
  tipUrl: string;
  onShift: boolean;
  kudosCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface JobListing {
  id: string;
  title: string;
  payRange: string;
  schedule: string;
  description: string;
  isActive: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface JobApplication {
  id: string;
  jobId: string;
  applicantName: string;
  contact: string;
  availability: string;
  note: string;
  jobTitle: string;
  status: ApplicationStatus;
  createdAt?: Timestamp;
  createdAtMillis?: number;
}
