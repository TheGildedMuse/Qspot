# Qspot Firestore Security Specification

## 1. Data Invariants
1. **User Isolation & PII Protection**: `/users/{uid}` contains owner email and billing identifiers; only `request.auth.uid == uid` may read or write it, and subscription fields cannot bypass verified consent.
2. **Write-Once Legal Consent**: `/consents/{consentId}` records are immutable once created (`allow update, delete: if false;`), require `request.auth.token.email_verified == true`, require all three boolean flags to equal `true`, require `policyVersion == "v1.0"`, and require `acceptedAt == request.time`.
3. **Storefront Ownership Gate**: Only the verified authenticated `ownerId` of `/businesses/{businessId}` may modify storefront details, add/remove staff, toggle `onShift`, or manage job listings.
4. **Bounded Public Interactions**: Walk-in visitors on `/spot/:businessId` may only increment `vibeCounts` by `+1` on `/businesses/{businessId}`, increment `kudosCount` by `+1` on `/staff/{staffId}`, post validated reviews on `/reviews/{reviewId}`, or submit applications to active jobs on `/jobs/{jobId}/applications/{applicationId}`.
5. **Applicant PII Confinement**: `/businesses/{businessId}/jobs/{jobId}/applications/{applicationId}` contains candidate contact details (`contact`, `applicantName`). Public reads (`get`, `list`) are strictly denied; only the parent business `ownerId` may read or update applicant status.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-User Profile Read/Write**: Signed-in user `uidA` attempting to read or overwrite `/users/uidB` -> `PERMISSION_DENIED`.
2. **Unverified Email Owner Write**: User with `email_verified: false` attempting to create `/consents/c1` or `/businesses/b1` -> `PERMISSION_DENIED`.
3. **Incomplete Consent Bypass**: Payload on `/consents/c1` with `employeePrivacyConfirmed: false` -> `PERMISSION_DENIED`.
4. **Consent Mutation/Deletion**: Owner attempting `update` or `delete` on `/consents/c1` -> `PERMISSION_DENIED`.
5. **Backdated Consent Timestamp**: Payload on `/consents/c1` with client-supplied `acceptedAt` != `request.time` -> `PERMISSION_DENIED`.
6. **Shadow Field Injection on Business**: Update to `/businesses/b1` including ghost key `isVerifiedAdmin: true` -> `PERMISSION_DENIED`.
7. **Owner Spoofing on Business Create**: User `uidA` creating `/businesses/b1` with `ownerId: "uidB"` -> `PERMISSION_DENIED`.
8. **Malicious Vibe Inflation**: Visitor updating `/businesses/b1` with `vibeCounts.greatMusic: 9999` or mutating `wifiPassword` alongside `vibeCounts` -> `PERMISSION_DENIED`.
9. **Staff Kudos Tampering**: Visitor updating `/businesses/b1/staff/s1` with `kudosCount: 500` or flipping `onShift: false` -> `PERMISSION_DENIED`.
10. **Applicant PII Scraping**: Unauthenticated visitor or non-owner user attempting `get` or `list` on `/businesses/b1/jobs/j1/applications` -> `PERMISSION_DENIED`.
11. **Application to Paused/Nonexistent Job**: Visitor attempting `create` on `/businesses/b1/jobs/pausedJob/applications/app1` where `isActive == false` -> `PERMISSION_DENIED`.
12. **ID Poisoning / Payload Exhaustion**: Creating a document with a 1500-char ID or 50KB `comment` field -> `PERMISSION_DENIED`.
