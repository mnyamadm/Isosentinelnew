// Verification suite specification for ISOSENTINEL Firestore Security Rules.
// Run against Firebase Emulator Suite when @firebase/rules-unit-testing is configured.

export const DIRTY_DOZEN_CASES = [
  { name: 'Student self-assigning admin role on user create', path: 'users/stu1', payload: { uid: 'stu1', role: 'admin' }, expected: 'PERMISSION_DENIED' },
  { name: 'Student mutating role on user update', path: 'users/stu1', payload: { role: 'admin' }, expected: 'PERMISSION_DENIED' },
  { name: 'Spoofed owner email without email_verified=true', path: 'admins/spoof1', payload: { uid: 'spoof1', email: 'isosentinel@gmail.com' }, expected: 'PERMISSION_DENIED' },
  { name: 'Student reading plaintext answerKey subdocument', path: 'assessmentQuestions/q1/answerKey/secret', expected: 'PERMISSION_DENIED' },
  { name: 'Overwrite locked bootstrapConfig/adminSetup', path: 'bootstrapConfig/adminSetup', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-user read on studentProgress', path: 'studentProgress/other_user', expected: 'PERMISSION_DENIED' },
  { name: 'Anonymous list on contactMessages', path: 'contactMessages', expected: 'PERMISSION_DENIED' },
  { name: 'Oversized document ID (>128 chars)', path: `lessons/${'a'.repeat(140)}`, expected: 'PERMISSION_DENIED' },
  { name: 'Ghost field injection on contactMessages', path: 'contactMessages/msg1', payload: { id: 'msg1', name: 'X', email: 'x@y.com', subject: 'Hi', message: 'Hello world', status: 'unread', ghost: true }, expected: 'PERMISSION_DENIED' },
  { name: 'Student updating assessmentAttempt score', path: 'assessmentAttempts/att1', payload: { percentage: 100, passed: true }, expected: 'PERMISSION_DENIED' },
  { name: 'Anonymous list scraping on certificateVerifications', path: 'certificateVerifications', expected: 'PERMISSION_DENIED' },
  { name: 'Student creating certificate for another studentId', path: 'certificates/CERT-1', payload: { studentId: 'victim_uid' }, expected: 'PERMISSION_DENIED' },
] as const;
