/**
 * Qspot Security Rules Verification Spec
 * Maps each Dirty Dozen adversarial vector to the enforcing Firestore rule gate.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expectedOutcome: 'PERMISSION_DENIED';
  enforcedByRuleGate: string;
}

export const DIRTY_DOZEN_SECURITY_TESTS: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Cross-user /users/{uid} access',
    collectionPath: '/users/victim-uid',
    operation: 'get',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRuleGate: 'isOwner(uid) checks request.auth.uid == uid',
  },
  {
    id: 2,
    name: 'Unverified email consent creation',
    collectionPath: '/consents/c1',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRuleGate: 'isVerified() mandates request.auth.token.email_verified == true',
  },
  {
    id: 3,
    name: 'Consent with false checkbox flag',
    collectionPath: '/consents/c1',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRuleGate: 'isValidConsent() mandates all three flags == true',
  },
  {
    id: 4,
    name: 'Consent document tampering or deletion',
    collectionPath: '/consents/c1',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRuleGate: 'allow update, delete: if false; (write-once audit)',
  },
  {
    id: 5,
    name: 'Backdated consent acceptedAt timestamp',
    collectionPath: '/consents/c1',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRuleGate: 'incoming().acceptedAt == request.time',
  },
  {
    id: 6,
    name: 'Shadow ghost field injection on business update',
    collectionPath: '/businesses/b1',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRuleGate: 'isValidBusiness() enforces keys().hasOnly(...) and affectedKeys().hasOnly(...)',
  },
  {
    id: 7,
    name: 'Owner UID spoofing on business creation',
    collectionPath: '/businesses/b1',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRuleGate: 'incoming().ownerId == request.auth.uid',
  },
  {
    id: 8,
    name: 'Bulk vibe count inflation or paired field tampering',
    collectionPath: '/businesses/b1',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRuleGate: 'isValidVibeIncrement() limits each vibe delta to 0 or +1 with affectedKeys().hasOnly(["vibeCounts", "updatedAt"])',
  },
  {
    id: 9,
    name: 'Arbitrary staff kudos jump or unauthorized onShift toggle',
    collectionPath: '/businesses/b1/staff/s1',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRuleGate: 'Public branch restricts affectedKeys to ["kudosCount", "updatedAt"] and delta == +1',
  },
  {
    id: 10,
    name: 'Applicant PII scraping by non-owner',
    collectionPath: '/businesses/b1/jobs/j1/applications',
    operation: 'list',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRuleGate: 'isBusinessOwner(businessId) required for get, list, update, delete on applications',
  },
  {
    id: 11,
    name: 'Application submitted to inactive/paused job',
    collectionPath: '/businesses/b1/jobs/pausedJob/applications/a1',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRuleGate: 'get(/databases/$(database)/documents/businesses/$(businessId)/jobs/$(jobId)).data.isActive == true',
  },
  {
    id: 12,
    name: 'Oversized ID poisoning or comment exhaustion',
    collectionPath: '/businesses/b1/reviews/' + 'x'.repeat(300),
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRuleGate: 'isValidId(reviewId) caps ID at 128 chars and isValidReview() caps strings',
  },
];
