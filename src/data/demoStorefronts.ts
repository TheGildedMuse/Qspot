import {
  collection,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {db, handleFirestoreError, OperationType} from '../lib/firebase';
import type {Business, JobListing, Review, StaffMember} from '../types/qspot';

export const TABLETOP_QR_CARD_IMAGE =
  '/src/assets/images/qspot_tabletop_qr_card_1796593614505.jpg';

export interface DemoStorefrontBundle {
  business: Business;
  staff: StaffMember[];
  jobs: JobListing[];
  reviews: Review[];
}

export const DEMO_STOREFRONTS: DemoStorefrontBundle[] = [
  {
    business: {
      businessId: 'hearth-grain-roastery',
      ownerId: 'demo-showcase-owner',
      name: 'Hearth & Grain Roastery',
      tagline: 'Single-origin micro-lots and naturally leavened morning pastry.',
      category: 'Coffee Roastery',
      address: '418 Alder Street, Portland, OR',
      hoursText: 'Daily 7:00 AM – 5:00 PM',
      isOpen: true,
      waitTime: '5–10 min',
      wifiSsid: 'HearthGuest',
      wifiPassword: 'SingleOrigin2026',
      dailySpecialTitle: 'Cardamom Honey Cortado + Warm Kouign-Amann',
      dailySpecialDescription:
        'Pulled with our washed Ethiopian Guji roast and paired with caramelized flaky pastry fresh from the deck oven until noon.',
      coverImage: '/src/assets/images/storefront_coffee_roastery_1796593615419.jpg',
      tier: 'growth',
      vibeCounts: {
        greatMusic: 42,
        fastService: 38,
        cozyVibes: 64,
        friendlyStaff: 57,
      },
      isDemo: true,
    },
    staff: [
      {
        id: 'demo-s1',
        firstName: 'Maya',
        initials: 'ML',
        role: 'Head Barista & Roaster',
        askMeAbout: 'Washed vs. honey-processed pour-overs',
        tipUrl: 'https://venmo.com',
        onShift: true,
        kudosCount: 29,
      },
      {
        id: 'demo-s2',
        firstName: 'Jonas',
        initials: 'JK',
        role: 'Morning Pastry Lead',
        askMeAbout: 'Our 36-hour laminated sourdough croissants',
        tipUrl: 'https://cash.app',
        onShift: true,
        kudosCount: 21,
      },
      {
        id: 'demo-s3',
        firstName: 'Elena',
        initials: 'ER',
        role: 'Afternoon Shift Barista',
        askMeAbout: 'Matcha tonics and decaf espresso blends',
        tipUrl: 'https://venmo.com',
        onShift: false,
        kudosCount: 14,
      },
    ],
    jobs: [
      {
        id: 'demo-j1',
        title: 'Part-Time Morning Barista',
        payRange: '$20–$24/hr + tips',
        schedule: 'Thu–Mon · 6:30 AM – 12:30 PM',
        description:
          'Dial in espresso, craft milk drinks with precision, and welcome neighborhood regulars at the counter.',
        isActive: true,
      },
      {
        id: 'demo-j2',
        title: 'Assistant Baker',
        payRange: '$21–$25/hr + tips',
        schedule: 'Wed–Sun · 5:00 AM – 11:00 AM',
        description:
          'Shape naturally leavened loaves, bake morning viennoiserie, and keep our pastry deck stocked.',
        isActive: true,
      },
    ],
    reviews: [
      {
        id: 'demo-r1',
        authorName: 'Claire H.',
        rating: 5,
        comment:
          'Scanned the counter card while waiting and tried the cardamom cortado. Best flaky pastry crust in the neighborhood.',
        vibeTag: 'Cozy Vibes',
        isVerifiedOnSite: true,
        createdAtMillis: Date.now() - 1000 * 60 * 42,
      },
      {
        id: 'demo-r2',
        authorName: 'Devon T.',
        rating: 5,
        comment:
          'Maya recommended the Guji pour-over and it was super bright and clean. Wi-Fi connected in one tap.',
        vibeTag: 'Friendly Staff',
        isVerifiedOnSite: true,
        createdAtMillis: Date.now() - 1000 * 60 * 145,
      },
    ],
  },
  {
    business: {
      businessId: 'osteria-sorella',
      ownerId: 'demo-showcase-owner',
      name: 'Osteria Sorella',
      tagline: 'Wood-fired seasonal plates, handmade pasta, and low-intervention wines.',
      category: 'Neighborhood Bistro',
      address: '912 Mercer Ave, Seattle, WA',
      hoursText: 'Tue–Sun 4:30 PM – 10:30 PM',
      isOpen: true,
      waitTime: '15–20 min',
      wifiSsid: 'SorellaTable',
      wifiPassword: 'CacioEPepe88',
      dailySpecialTitle: 'Chanterelle Tagliatelle & Sangiovese Glass Pour',
      dailySpecialDescription:
        'Hand-cut egg yolk pasta tossed with roasted wild chanterelles, thyme butter, and aged Parmigiano.',
      coverImage: '/src/assets/images/storefront_bistro_interior_1796593614332.jpg',
      tier: 'pro',
      vibeCounts: {
        greatMusic: 31,
        fastService: 24,
        cozyVibes: 73,
        friendlyStaff: 52,
      },
      isDemo: true,
    },
    staff: [
      {
        id: 'demo-s1',
        firstName: 'Marco',
        initials: 'MB',
        role: 'Beverage Director',
        askMeAbout: 'Skin-contact Italian whites & amaro flights',
        tipUrl: 'https://venmo.com',
        onShift: true,
        kudosCount: 34,
      },
      {
        id: 'demo-s2',
        firstName: 'Sofia',
        initials: 'SL',
        role: 'Floor Captain',
        askMeAbout: 'Patio seating availability & chef tasting plates',
        tipUrl: 'https://cash.app',
        onShift: true,
        kudosCount: 27,
      },
    ],
    jobs: [
      {
        id: 'demo-j1',
        title: 'Evening Server & Wine Host',
        payRange: '$22–$32/hr incl. tips',
        schedule: 'Wed–Sun · 4:00 PM – 10:30 PM',
        description:
          'Guide guests through seasonal pasta specials and natural wine pairings in an intimate 40-seat dining room.',
        isActive: true,
      },
      {
        id: 'demo-j2',
        title: 'Pasta Line Cook',
        payRange: '$24–$28/hr + kitchen share',
        schedule: 'Tue–Sat · 2:00 PM – 10:00 PM',
        description:
          'Execute fresh pasta dishes on a tight, supportive dinner line using local farm produce.',
        isActive: true,
      },
    ],
    reviews: [
      {
        id: 'demo-r1',
        authorName: 'Nadia P.',
        rating: 5,
        comment:
          'Warm candlelight, killer vinyl playlist, and Marco poured us a crisp Etna Bianco while we waited for our table.',
        vibeTag: 'Great Music',
        isVerifiedOnSite: true,
        createdAtMillis: Date.now() - 1000 * 60 * 80,
      },
    ],
  },
  {
    business: {
      businessId: 'kestrel-barber-co',
      ownerId: 'demo-showcase-owner',
      name: 'Kestrel Barber & Co.',
      tagline: 'Precision scissor cuts, hot towel shaves, and unhurried craft.',
      category: 'Craft Barbershop',
      address: '204 Hawthorne Blvd, Austin, TX',
      hoursText: 'Tue–Sat 9:00 AM – 7:00 PM',
      isOpen: true,
      waitTime: 'No wait',
      wifiSsid: 'KestrelLounge',
      wifiPassword: 'CedarAndBergamot',
      dailySpecialTitle: 'Complimentary Eucalyptus Hot Towel Finish',
      dailySpecialDescription:
        'Included with every walk-in haircut and beard trim today plus cold-brew tonic on arrival.',
      coverImage: '/src/assets/images/storefront_craft_barber_1796593615223.jpg',
      tier: 'growth',
      vibeCounts: {
        greatMusic: 49,
        fastService: 45,
        cozyVibes: 39,
        friendlyStaff: 61,
      },
      isDemo: true,
    },
    staff: [
      {
        id: 'demo-s1',
        firstName: 'Theo',
        initials: 'TR',
        role: 'Master Barber',
        askMeAbout: 'Textured crops & classic taper fades',
        tipUrl: 'https://venmo.com',
        onShift: true,
        kudosCount: 41,
      },
      {
        id: 'demo-s2',
        firstName: 'Camila',
        initials: 'CV',
        role: 'Senior Stylist',
        askMeAbout: 'Medium-length scissor shaping & matte pomades',
        tipUrl: 'https://cash.app',
        onShift: true,
        kudosCount: 33,
      },
    ],
    jobs: [
      {
        id: 'demo-j1',
        title: 'Licensed Barber (Chair Rental or Commission)',
        payRange: '$30–$45/hr equivalent',
        schedule: 'Flexible Tue–Sat shifts',
        description:
          'Bring your craft to a sunlit 5-chair shop with steady walk-in foot traffic and clean tool care.',
        isActive: true,
      },
    ],
    reviews: [
      {
        id: 'demo-r1',
        authorName: 'Owen R.',
        rating: 5,
        comment:
          'Walked right in after seeing "No wait" on the window QR code. Theo nailed the taper in 30 minutes.',
        vibeTag: 'Fast Service',
        isVerifiedOnSite: true,
        createdAtMillis: Date.now() - 1000 * 60 * 110,
      },
    ],
  },
];

const seededIdsInSession = new Set<string>();

export async function ensureDemoStorefrontSeeded(businessId: string): Promise<void> {
  const bundle = DEMO_STOREFRONTS.find((b) => b.business.businessId === businessId);
  if (!bundle || seededIdsInSession.has(businessId)) return;
  seededIdsInSession.add(businessId);

  const bizRef = doc(db, 'businesses', businessId);
  try {
    const existing = await getDoc(bizRef);
    if (existing.exists()) {
      return;
    }

    await setDoc(bizRef, {
      ...bundle.business,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const batch = writeBatch(db);

    for (const member of bundle.staff) {
      const staffRef = doc(collection(db, 'businesses', businessId, 'staff'), member.id);
      batch.set(staffRef, {
        firstName: member.firstName,
        initials: member.initials,
        role: member.role,
        askMeAbout: member.askMeAbout,
        tipUrl: member.tipUrl,
        onShift: member.onShift,
        kudosCount: member.kudosCount,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const job of bundle.jobs) {
      const jobRef = doc(collection(db, 'businesses', businessId, 'jobs'), job.id);
      batch.set(jobRef, {
        title: job.title,
        payRange: job.payRange,
        schedule: job.schedule,
        description: job.description,
        isActive: job.isActive,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const review of bundle.reviews) {
      const revRef = doc(collection(db, 'businesses', businessId, 'reviews'), review.id);
      batch.set(revRef, {
        authorName: review.authorName,
        rating: review.rating,
        comment: review.comment,
        vibeTag: review.vibeTag,
        isVerifiedOnSite: true,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('client is offline') || msg.includes('unavailable')) {
      seededIdsInSession.delete(businessId);
      console.warn(`Demo storefront sync deferred while offline (${businessId}).`);
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, `businesses/${businessId}`);
  }
}
