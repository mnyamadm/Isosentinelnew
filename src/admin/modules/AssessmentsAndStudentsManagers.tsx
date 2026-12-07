import React, { useState } from 'react';
import { Award, Ban, CheckCircle, Edit, HelpCircle, Plus, Search, ShieldCheck, Trash2, TrendingUp, Users } from 'lucide-react';
import {
  Assessment,
  AssessmentAttempt,
  AssessmentQuestionAdmin,
  CertificateRecord,
  DifficultyLevel,
  PublishStatus,
  QuestionType,
  StudentProgressRecord,
  UserProfile,
} from '../../types/lms';
import {
  apiRequest,
  deleteAssessment,
  saveAssessmentWithQuestions,
  updateCertificateStatus,
  updateStudentAccount,
} from '../../services/lmsService';
import { useContent } from '../../context/ContentContext';
import { cn } from '../../lib/utils';

export const AssessmentsManager = () => {
  const { assessments, rawLessons, courses } = useContent();
  const [editing, setEditing] = useState<Partial<Assessment> | null>(null);
  const [questions, setQuestions] = useState<Array<Partial<AssessmentQuestionAdmin>>>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const openNew = () => {
    setEditing({
      title: '',
      description: '',
      courseId: '',
      lessonId: '',
      difficulty: 'Intermediate',
      duration: 20,
      passingScore: 70,
      maximumAttempts: 5,
      status: 'draft',
    });
    setQuestions([
      {
        question: '',
        questionType: 'multiple_choice',
        options: ['Option A', 'Option B', 'Option C', 'Option D'],
        correctAnswer: 'Option A',
        explanation: '',
        points: 1,
        difficulty: 'Intermediate',
      },
    ]);
  };

  const openEdit = async (item: Assessment) => {
    setLoadingDetail(true);
    setMsg(null);
    try {
      const detail = await apiRequest<{ assessment: Assessment; questions: AssessmentQuestionAdmin[] }>(
        `/api/assessments/${item.id}`
      );
      setEditing(detail.assessment);
      setQuestions(detail.questions || []);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Unable to load assessment details.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.title?.trim()) return;
    setSaving(true);
    setMsg(null);
    try {
      await saveAssessmentWithQuestions(editing, questions);
      setEditing(null);
      setMsg('Assessment & sealed answer key saved securely.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Failed to save assessment.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-white uppercase flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-cyber-cyan" /> Assessments &amp; Quizzes
          </h2>
          <p className="text-xs text-gray-400">
            Supports MCQ, True/False, Multiple Select (pipe `|` separated), and Short Answer with server-sealed answer keys.
          </p>
        </div>
        <button onClick={openNew} className="px-4 py-2 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-black flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> Create Assessment
        </button>
      </div>

      {msg && <div className="p-3 rounded-xl bg-cyber-cyan/10 border border-cyber-cyan/30 text-xs text-cyber-cyan">{msg}</div>}
      {loadingDetail && <div className="text-xs font-mono text-gray-400">Unsealing assessment questions...</div>}

      {editing && (
        <form onSubmit={handleSave} className="glass border border-cyber-cyan/30 rounded-2xl p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              required
              placeholder="Assessment Title"
              value={editing.title || ''}
              onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyber-cyan"
            />
            <select
              value={editing.lessonId || ''}
              onChange={(e) => setEditing({ ...editing, lessonId: e.target.value })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
            >
              <option value="">Link to Lesson (Optional)</option>
              {rawLessons.map((l) => (
                <option key={l.id} value={l.id} className="bg-cyber-bg">{l.title}</option>
              ))}
            </select>
            <select
              value={editing.status || 'draft'}
              onChange={(e) => setEditing({ ...editing, status: e.target.value as PublishStatus })}
              className="bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
            >
              <option value="draft" className="bg-cyber-bg">Draft</option>
              <option value="published" className="bg-cyber-bg">Published</option>
            </select>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <select
              value={editing.courseId || ''}
              onChange={(e) => setEditing({ ...editing, courseId: e.target.value })}
              className="bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none"
            >
              <option value="">Any Course</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id} className="bg-cyber-bg">{c.title}</option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              value={editing.duration ?? 20}
              onChange={(e) => setEditing({ ...editing, duration: Number(e.target.value) })}
              placeholder="Minutes"
              className="bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none"
              title="Duration (Minutes)"
            />
            <input
              type="number"
              min={1}
              max={100}
              value={editing.passingScore ?? 70}
              onChange={(e) => setEditing({ ...editing, passingScore: Number(e.target.value) })}
              placeholder="Pass %"
              className="bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none"
              title="Passing Score %"
            />
            <input
              type="number"
              min={1}
              value={editing.maximumAttempts ?? 5}
              onChange={(e) => setEditing({ ...editing, maximumAttempts: Number(e.target.value) })}
              placeholder="Max Attempts"
              className="bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none"
              title="Maximum Attempts"
            />
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-widest text-cyber-cyan">
                Questions ({questions.length})
              </h4>
              <button
                type="button"
                onClick={() =>
                  setQuestions((prev) => [
                    ...prev,
                    {
                      question: '',
                      questionType: 'multiple_choice',
                      options: ['Choice 1', 'Choice 2', 'Choice 3', 'Choice 4'],
                      correctAnswer: 'Choice 1',
                      explanation: '',
                      points: 1,
                      difficulty: (editing.difficulty as DifficultyLevel) || 'Intermediate',
                    },
                  ])
                }
                className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs font-bold text-white hover:border-cyber-cyan/40"
              >
                + Add Question
              </button>
            </div>

            {questions.map((q, idx) => (
              <div key={idx} className="p-4 rounded-xl bg-black/30 border border-white/10 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-cyber-cyan">Question #{idx + 1}</span>
                  <div className="flex items-center gap-2">
                    <select
                      value={q.questionType || 'multiple_choice'}
                      onChange={(e) => {
                        const next = [...questions];
                        const nextType = e.target.value as QuestionType;
                        next[idx] = {
                          ...next[idx],
                          questionType: nextType,
                          options: nextType === 'true_false' ? ['True', 'False'] : next[idx].options || ['A', 'B', 'C', 'D'],
                          correctAnswer: nextType === 'true_false' ? 'True' : next[idx].correctAnswer || '',
                        };
                        setQuestions(next);
                      }}
                      className="bg-black/50 border border-white/10 rounded-lg px-2 py-1 text-xs text-white"
                    >
                      <option value="multiple_choice" className="bg-cyber-bg">Multiple Choice</option>
                      <option value="true_false" className="bg-cyber-bg">True / False</option>
                      <option value="multiple_select" className="bg-cyber-bg">Multiple Select (pipe |)</option>
                      <option value="short_answer" className="bg-cyber-bg">Short Answer</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={q.points ?? 1}
                      onChange={(e) => {
                        const next = [...questions];
                        next[idx] = { ...next[idx], points: Number(e.target.value) };
                        setQuestions(next);
                      }}
                      className="w-16 bg-black/50 border border-white/10 rounded-lg px-2 py-1 text-xs text-white"
                      title="Points"
                    />
                    <button
                      type="button"
                      onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1 text-gray-500 hover:text-red-400"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <input
                  required
                  placeholder="Enter question prompt..."
                  value={q.question || ''}
                  onChange={(e) => {
                    const next = [...questions];
                    next[idx] = { ...next[idx], question: e.target.value };
                    setQuestions(next);
                  }}
                  className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-xs text-white outline-none"
                />

                {q.questionType !== 'short_answer' && (
                  <input
                    placeholder="Options separated by commas (e.g., Option A, Option B, Option C, Option D)"
                    value={(q.options || []).join(', ')}
                    onChange={(e) => {
                      const next = [...questions];
                      next[idx] = { ...next[idx], options: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) };
                      setQuestions(next);
                    }}
                    className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-xs text-gray-300 outline-none"
                  />
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <input
                    required
                    placeholder={
                      q.questionType === 'multiple_select'
                        ? 'Correct options separated by | (e.g., Option A|Option C)'
                        : q.questionType === 'short_answer'
                        ? 'Accepted answers separated by | (case-insensitive)'
                        : 'Exact correct option text'
                    }
                    value={q.correctAnswer || ''}
                    onChange={(e) => {
                      const next = [...questions];
                      next[idx] = { ...next[idx], correctAnswer: e.target.value };
                      setQuestions(next);
                    }}
                    className="bg-emerald-950/30 border border-emerald-500/30 rounded-lg px-3 py-2 text-xs text-emerald-200 outline-none"
                  />
                  <input
                    placeholder="Explanation shown after submission"
                    value={q.explanation || ''}
                    onChange={(e) => {
                      const next = [...questions];
                      next[idx] = { ...next[idx], explanation: e.target.value };
                      setQuestions(next);
                    }}
                    className="bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-xs text-gray-300 outline-none"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 text-xs text-gray-400">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-black">
              {saving ? 'Saving...' : 'Save Assessment'}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {assessments.map((a) => (
          <div key={a.id} className="glass border border-white/10 rounded-2xl p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className={cn('text-[10px] font-mono uppercase px-2 py-0.5 rounded', a.status === 'published' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-yellow-500/15 text-yellow-300')}>
                  {a.status}
                </span>
                <span className="text-[10px] font-mono text-gray-400">Pass {a.passingScore}% • {a.duration}m</span>
              </div>
              <h4 className="text-base font-bold text-white">{a.title}</h4>
              <p className="text-xs text-gray-400 mt-1 line-clamp-2">{a.description}</p>
            </div>
            <div className="flex items-center justify-end gap-2 mt-4 pt-3 border-t border-white/5">
              <button onClick={() => openEdit(a)} className="p-2 rounded-lg bg-white/5 hover:text-cyber-cyan">
                <Edit className="w-4 h-4" />
              </button>
              <button onClick={() => deleteAssessment(a.id)} className="p-2 rounded-lg bg-white/5 hover:text-red-400">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const StudentsManager = ({
  students,
  onReload,
}: {
  students: UserProfile[];
  onReload: () => Promise<void>;
}) => {
  const [search, setSearch] = useState('');
  const filtered = students.filter(
    (s) => s.fullName?.toLowerCase().includes(search.toLowerCase()) || s.email?.toLowerCase().includes(search.toLowerCase())
  );

  const toggleStatus = async (student: UserProfile) => {
    const next = student.accountStatus === 'active' ? 'suspended' : 'active';
    await updateStudentAccount(student.uid, { accountStatus: next });
    await onReload();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-black text-white uppercase flex items-center gap-2">
          <Users className="w-5 h-5 text-cyber-cyan" /> Registered Students ({students.length})
        </h2>
        <p className="text-xs text-gray-400">Inspect enrolled learners and suspend or reactivate accounts.</p>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-gray-500 absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search student by name or email..."
          className="w-full glass border border-white/10 rounded-xl pl-10 pr-4 py-3 text-sm text-white outline-none focus:border-cyber-cyan"
        />
      </div>

      <div className="space-y-3">
        {filtered.map((s) => (
          <div key={s.uid} className="glass border border-white/10 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-white">{s.fullName}</span>
                <span className={cn('text-[10px] font-mono uppercase px-2 py-0.5 rounded', s.accountStatus === 'active' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300')}>
                  {s.accountStatus}
                </span>
                <span className="text-[10px] font-mono text-cyber-cyan">{s.role}</span>
              </div>
              <p className="text-xs text-gray-400 font-mono">{s.email}</p>
            </div>
            {s.role === 'student' && (
              <button
                onClick={() => toggleStatus(s)}
                className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs font-bold hover:border-cyber-cyan/40 flex items-center gap-1"
              >
                {s.accountStatus === 'active' ? <Ban className="w-3.5 h-3.5 text-red-400" /> : <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />}
                {s.accountStatus === 'active' ? 'Suspend' : 'Activate'}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export const StudentProgressView = ({
  attempts,
}: {
  attempts: AssessmentAttempt[];
}) => {
  const passedCount = attempts.filter((a) => a.passed).length;
  const avgScore =
    attempts.length > 0
      ? Math.round(attempts.reduce((acc, item) => acc + (item.percentage || 0), 0) / attempts.length)
      : 0;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-black text-white uppercase flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-cyber-cyan" /> Public Assessment Attempts &amp; Telemetry
        </h2>
        <p className="text-xs text-gray-400">
          Server-graded quiz submissions from public visitors and administrators ({attempts.length} total attempts).
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass border border-white/10 rounded-2xl p-5">
          <div className="text-2xl font-black font-mono text-cyber-cyan">{attempts.length}</div>
          <div className="text-[11px] font-mono uppercase text-gray-400 mt-1">Total Attempts</div>
        </div>
        <div className="glass border border-white/10 rounded-2xl p-5">
          <div className="text-2xl font-black font-mono text-emerald-400">{passedCount}</div>
          <div className="text-[11px] font-mono uppercase text-gray-400 mt-1">Passing Submissions</div>
        </div>
        <div className="glass border border-white/10 rounded-2xl p-5">
          <div className="text-2xl font-black font-mono text-white">{avgScore}%</div>
          <div className="text-[11px] font-mono uppercase text-gray-400 mt-1">Average Score</div>
        </div>
      </div>

      {attempts.length === 0 ? (
        <div className="glass border border-white/10 rounded-2xl p-10 text-center text-xs text-gray-500">
          No assessment attempts recorded yet.
        </div>
      ) : (
        <div className="space-y-3">
          {attempts.slice(0, 50).map((att) => (
            <div
              key={att.id}
              className="glass border border-white/10 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      'text-[10px] font-mono uppercase px-2 py-0.5 rounded',
                      att.passed ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300'
                    )}
                  >
                    {att.passed ? 'Passed' : 'Failed'}
                  </span>
                  <span className="text-sm font-bold text-white">{att.assessmentTitle || att.assessmentId}</span>
                </div>
                <div className="text-xs font-mono text-gray-400 mt-1">
                  Visitor: {att.studentId} • Attempt #{att.attemptNumber} • Time: {att.timeTaken || 0}s
                </div>
              </div>
              <div className="text-right">
                <div className="text-lg font-black font-mono text-cyber-cyan">{att.percentage}%</div>
                <div className="text-[10px] font-mono text-gray-500">
                  {att.submittedAt ? new Date(att.submittedAt).toLocaleString() : ''}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const CertificatesManager = ({
  certificates,
  onReload,
}: {
  certificates: CertificateRecord[];
  onReload: () => Promise<void>;
}) => {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-black text-white uppercase flex items-center gap-2">
          <Award className="w-5 h-5 text-cyber-cyan" /> Certificates Registry ({certificates.length})
        </h2>
        <p className="text-xs text-gray-400">Verify or revoke cryptographically issued academy credentials.</p>
      </div>

      {certificates.length === 0 ? (
        <div className="glass border border-white/10 rounded-2xl p-10 text-center text-xs text-gray-500">
          No certificates have been issued yet.
        </div>
      ) : (
        <div className="space-y-3">
          {certificates.map((cert) => (
            <div key={cert.certificateId} className="glass border border-white/10 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono text-cyber-cyan">{cert.certificateId}</span>
                  <span className={cn('text-[10px] font-mono uppercase px-2 py-0.5 rounded', cert.verificationStatus === 'verified' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300')}>
                    {cert.verificationStatus}
                  </span>
                </div>
                <div className="text-sm font-bold text-white mt-1">{cert.studentName} — {cert.courseTitle}</div>
                <div className="text-xs text-gray-400">Score: {cert.score}%</div>
              </div>
              <button
                onClick={async () => {
                  await updateCertificateStatus(
                    cert.certificateId,
                    cert.verificationStatus === 'verified' ? 'revoked' : 'verified'
                  );
                  await onReload();
                }}
                className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs font-bold hover:border-cyber-cyan/40 flex items-center gap-1"
              >
                <ShieldCheck className="w-4 h-4 text-cyber-cyan" />
                {cert.verificationStatus === 'verified' ? 'Revoke' : 'Re-verify'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
