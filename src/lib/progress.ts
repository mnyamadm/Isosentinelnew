import { useState, useEffect } from 'react';

export interface CertificateData {
  id: string;
  certificateId: string;
  topicTitle: string;
  score: number;
  dateIssued: string;
  userName: string;
}

export interface UserProgressStat {
  completedNotes: string[];
  passedQuizzes: string[];
  certificatesEarned: CertificateData[];
  name?: string;
}

const STORAGE_KEY = 'cyber_sentinel_progress_v2';
const DEVICE_ID_KEY = 'cyber_sentinel_device_id';

export const getDeviceId = () => {
  let id = localStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    id = 'visitor_' + Math.random().toString(36).substring(2, 11);
    localStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id;
};

const normalizeUniqueStringArray = (val: unknown): string[] => {
  if (!Array.isArray(val)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of val) {
    if (typeof item === 'string' && item && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
};

const getRawProgress = (): UserProgressStat => {
  const data = localStorage.getItem(STORAGE_KEY);
  if (!data) {
    const initial: UserProgressStat = {
      completedNotes: [],
      passedQuizzes: [],
      certificatesEarned: [],
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
    return initial;
  }
  try {
    const parsed = JSON.parse(data) as Partial<UserProgressStat>;
    return {
      completedNotes: normalizeUniqueStringArray(parsed?.completedNotes),
      passedQuizzes: normalizeUniqueStringArray(parsed?.passedQuizzes),
      certificatesEarned: Array.isArray(parsed?.certificatesEarned) ? parsed.certificatesEarned : [],
      ...(typeof parsed?.name === 'string' ? { name: parsed.name } : {}),
    };
  } catch {
    return { completedNotes: [], passedQuizzes: [], certificatesEarned: [] };
  }
};

const arraysEqual = (a: string[], b: string[]): boolean => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
};

const saveLocalProgress = (progress: UserProgressStat) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  window.dispatchEvent(new Event('storage-update'));
};

export const getProgress = async (): Promise<UserProgressStat> => {
  return getRawProgress();
};

export const markNoteComplete = async (noteId: string) => {
  if (!noteId) return;
  const p = getRawProgress();
  if (!p.completedNotes.includes(noteId)) {
    p.completedNotes.push(noteId);
    saveLocalProgress(p);
  }
};

export const markQuizPassed = async (noteId: string) => {
  if (!noteId) return;
  const p = getRawProgress();
  if (!p.passedQuizzes.includes(noteId)) {
    p.passedQuizzes.push(noteId);
    saveLocalProgress(p);
  }
};

export const removeLessonFromProgress = (lessonId: string, associatedAssessmentIds: string[] = []): boolean => {
  if (!lessonId) return false;
  const p = getRawProgress();
  const removeQuizSet = new Set([lessonId, ...associatedAssessmentIds.filter(Boolean)]);
  const nextCompleted = p.completedNotes.filter((id) => id !== lessonId);
  const nextQuizzes = p.passedQuizzes.filter((id) => !removeQuizSet.has(id));

  const changed = !arraysEqual(p.completedNotes, nextCompleted) || !arraysEqual(p.passedQuizzes, nextQuizzes);
  saveLocalProgress({
    ...p,
    completedNotes: nextCompleted,
    passedQuizzes: nextQuizzes,
  });
  return changed;
};

export const reconcileProgressWithValidIds = (
  validLessonIds: Iterable<string>,
  validQuizIds?: Iterable<string>
): boolean => {
  const p = getRawProgress();
  const validLessonSet = new Set(validLessonIds);
  const nextCompleted = p.completedNotes.filter((id) => validLessonSet.has(id));

  let nextQuizzes = p.passedQuizzes;
  if (validQuizIds !== undefined) {
    const validQuizSet = new Set(validQuizIds);
    nextQuizzes = p.passedQuizzes.filter((id) => validQuizSet.has(id));
  }

  const changed = !arraysEqual(p.completedNotes, nextCompleted) || !arraysEqual(p.passedQuizzes, nextQuizzes);
  if (changed) {
    saveLocalProgress({
      ...p,
      completedNotes: nextCompleted,
      passedQuizzes: nextQuizzes,
    });
  }
  return changed;
};

export const countValidCompletedNotes = (
  completedNotes: string[],
  validLessons: ReadonlyArray<{ id: string }>
): number => {
  const validSet = new Set(validLessons.map((l) => l.id));
  const matched = new Set<string>();
  for (const id of completedNotes) {
    if (validSet.has(id)) matched.add(id);
  }
  return matched.size;
};

export const countValidPassedQuizzes = (
  passedQuizzes: string[],
  validLessons: ReadonlyArray<{ id: string }>,
  validAssessments: ReadonlyArray<{ id: string }>
): number => {
  const validSet = new Set<string>();
  for (const l of validLessons) validSet.add(l.id);
  for (const a of validAssessments) validSet.add(a.id);
  const matched = new Set<string>();
  for (const id of passedQuizzes) {
    if (validSet.has(id)) matched.add(id);
  }
  return matched.size;
};

export const markCertificateEarned = async (certData: CertificateData) => {
  const p = getRawProgress();
  if (!p.certificatesEarned.find((c) => c.certificateId === certData.certificateId)) {
    p.certificatesEarned.push(certData);
    saveLocalProgress(p);
  }
};

export const updateUserName = async (name: string) => {
  const p = getRawProgress();
  p.name = name;
  saveLocalProgress(p);
};

export const useProgress = () => {
  const [progress, setProgress] = useState<UserProgressStat>(getRawProgress());

  useEffect(() => {
    const handleUpdate = () => {
      setProgress(getRawProgress());
    };
    window.addEventListener('storage-update', handleUpdate);
    window.addEventListener('storage', handleUpdate);

    return () => {
      window.removeEventListener('storage-update', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, []);

  return { ...progress, userId: getDeviceId() };
};
