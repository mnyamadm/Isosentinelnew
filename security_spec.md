# ISOSENTINEL Security Specification & Payload TDD

## 1. Core Data Invariants
1. **Owner & Admin Bootstrap Lock:** Only `isosentinel@gmail.com` with `email_verified == true` may create `bootstrapConfig/adminSetup` once; subsequent creates/updates/deletes are permanently denied.
2. **Self-Privilege Escalation Prevention:** Authenticated students may create/update their own `users/{uid}` profile only with `role == 'student'` and `accountStatus == 'active'`, and may never modify `role`, `accountStatus`, or `adminNotes` during updates.
3. **Draft Content Isolation:** Unauthenticated visitors and students can read only `published` courses, lessons, videos, assessments, and `active` categories. Draft/archived items are readable only by active admins.
4. **Answer Key Confidentiality:** Plaintext answer keys in `assessmentQuestions/{qId}/answerKey/{secretId}` are readable/writable strictly by active admins.
5. **Student-Owned Telemetry & Certificates:** Students can create/list/read only their own `studentProgress/{uid}`, `assessmentAttempts`, and `certificates`; certificate `verificationStatus` revocation/restoration is admin-only.
6. **Public Verification Minimalism:** `certificateVerifications/{certificateId}` supports public single-document `get` lookup without exposing `student` email or private user profile records, and disallows collection-wide `list` scraping.

## 2. The "Dirty Dozen" Attack Payloads
1. Student setting `role: 'admin'` during `users/{uid}` creation.
2. Student adding `role: 'admin'` in `users/{uid}` update (`affectedKeys` violation).
3. Unverified email spoofing `email: 'isosentinel@gmail.com'` with `email_verified: false`.
4. Non-admin reading `assessmentQuestions/{qId}/answerKey/secret`.
5. Non-admin creating a second `bootstrapConfig/adminSetup` document.
6. Student reading another student's `studentProgress/{otherUid}`.
7. Unauthenticated user listing `users` or `contactMessages`.
8. Oversized ID poisoning (`150+` characters) on single-document `create`/`update`.
9. Injecting undeclared ghost field (`isVerified: true`) into `contactMessages`.
10. Modifying immutable `createdAt` or `studentId` on `assessmentAttempts`.
11. Unauthenticated listing of `certificateVerifications` to scrape student names.
12. Student revoking or forging another user's `certificates/{certId}`.
