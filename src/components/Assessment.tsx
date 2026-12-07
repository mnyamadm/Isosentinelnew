import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Brain,
  CheckCircle2,
  XCircle,
  ChevronRight,
  ChevronLeft,
  RefreshCcw,
  Trophy,
  Award,
  ArrowRight,
  Loader2,
  Eye,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/src/lib/utils';
import { getDeviceId, markQuizPassed, markCertificateEarned, useProgress, updateUserName } from '@/src/lib/progress';
import { useAuth } from '@/src/context/AuthContext';
import { apiRequest } from '@/src/services/lmsService';
import {
  Assessment as AssessmentType,
  AssessmentQuestionPublic,
  CertificateRecord,
  QuestionFeedback,
} from '@/src/types/lms';

interface AssessmentProps {
  assessmentId?: string;
  topicTitle: string;
  lessonId?: string;
}

export const Assessment = ({ assessmentId, topicTitle, lessonId }: AssessmentProps) => {
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const progress = useProgress();

  const [isActive, setIsActive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [assessment, setAssessment] = useState<AssessmentType | null>(null);
  const [questions, setQuestions] = useState<AssessmentQuestionPublic[]>([]);
  const [currentStep, setCurrentStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const [studentName, setStudentName] = useState(profile?.fullName || user?.displayName || progress.name || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState<number>(Date.now());

  const [result, setResult] = useState<{
    score: number;
    pointsPossible: number;
    percentage: number;
    passed: boolean;
    passingScore: number;
    attemptNumber: number;
    feedback: QuestionFeedback[];
    certificate: CertificateRecord | null;
  } | null>(null);
  const [showReview, setShowReview] = useState(false);

  useEffect(() => {
    setStudentName((prev) => prev || profile?.fullName || user?.displayName || progress.name || '');
  }, [profile, user, progress.name]);

  useEffect(() => {
    if (!assessmentId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    apiRequest<{ assessment: AssessmentType; questions: AssessmentQuestionPublic[] }>(
      `/api/assessments/${assessmentId}`,
      { requireAuthToken: Boolean(user) }
    )
      .then((res) => {
        setAssessment(res.assessment);
        setQuestions(res.questions || []);
      })
      .catch(() => {
        setQuestions([]);
      })
      .finally(() => setLoading(false));
  }, [assessmentId, user]);

  const handleSelectOption = (question: AssessmentQuestionPublic, val: string) => {
    if (question.questionType === 'multiple_select') {
      const prev = Array.isArray(answers[question.id]) ? (answers[question.id] as string[]) : [];
      const next = prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val];
      setAnswers({ ...answers, [question.id]: next });
    } else {
      setAnswers({ ...answers, [question.id]: val });
    }
  };

  const handleSubmit = async () => {
    if (!assessmentId) return;
    setSubmitting(true);
    setError(null);
    try {
      const cleanedName = studentName.trim() || profile?.fullName || user?.displayName || 'Security Learner';
      if (studentName.trim()) {
        await updateUserName(studentName.trim());
      }
      const timeTaken = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
      const graded = await apiRequest<{
        score: number;
        pointsPossible: number;
        percentage: number;
        passed: boolean;
        passingScore: number;
        attemptNumber: number;
        feedback: QuestionFeedback[];
        certificate: CertificateRecord | null;
      }>(`/api/assessments/${assessmentId}/submit`, {
        method: 'POST',
        requireAuthToken: Boolean(user),
        body: JSON.stringify({
          answers,
          timeTaken,
          visitorId: getDeviceId(),
          studentName: cleanedName,
        }),
      });
      setResult(graded);
      if (graded.passed) {
        if (lessonId) await markQuizPassed(lessonId);
        await markQuizPassed(assessmentId);
        if (graded.certificate) {
          await markCertificateEarned({
            id: graded.certificate.id,
            certificateId: graded.certificate.certificateId,
            topicTitle: graded.certificate.courseTitle,
            score: graded.certificate.score,
            dateIssued: graded.certificate.issueDate || new Date().toISOString(),
            userName: graded.certificate.studentName,
          });
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to grade assessment.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetQuiz = () => {
    setResult(null);
    setCurrentStep(0);
    setAnswers({});
    setShowReview(false);
    setStartedAt(Date.now());
  };

  if (loading) {
    return (
      <div className="mt-16 p-12 rounded-3xl glass border-white/10 text-center flex flex-col items-center justify-center">
        <Loader2 className="w-8 h-8 text-cyber-cyan animate-spin mb-4" />
        <p className="text-gray-500 font-mono text-xs uppercase tracking-widest">Loading Assessment...</p>
      </div>
    );
  }

  if (!assessmentId || questions.length === 0) return null;

  if (!isActive) {
    return (
      <div className="mt-16 p-10 rounded-3xl glass border-white/10 text-center relative overflow-hidden">
        <div className="inline-flex p-4 rounded-2xl bg-cyber-cyan/10 text-cyber-cyan mb-6">
          <Brain className="w-10 h-10" />
        </div>
        <h2 className="text-3xl font-bold mb-3">{assessment?.title || topicTitle} Assessment</h2>
        <p className="text-gray-400 max-w-xl mx-auto mb-8 text-sm">
          {questions.length} server-graded questions • Pass with{' '}
          <span className="text-cyber-cyan font-bold">{assessment?.passingScore || 70}%</span> or higher to earn a verified credential. No account required.
        </p>

        <button
          onClick={() => {
            setStartedAt(Date.now());
            setIsActive(true);
          }}
          className="px-10 py-4 bg-cyber-cyan text-cyber-bg font-black rounded-xl hover:shadow-[0_0_30px_rgba(0,242,255,0.4)] transition-all inline-flex items-center gap-2"
        >
          START ASSESSMENT <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    );
  }

  if (result) {
    return (
      <div className="mt-16 p-8 md:p-12 rounded-3xl glass border-white/10 text-center">
        <div
          className={cn(
            'inline-flex p-6 rounded-full mb-6 border',
            result.passed ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-red-500/10 text-red-400 border-red-500/20'
          )}
        >
          {result.passed ? <Trophy className="w-12 h-12" /> : <XCircle className="w-12 h-12" />}
        </div>

        <h2 className={cn('text-3xl font-black uppercase mb-2', result.passed ? 'text-emerald-400' : 'text-red-400')}>
          {result.passed ? 'Assessment Passed!' : 'Assessment Failed'}
        </h2>

        <div className="text-6xl font-black text-white font-mono mb-4">{result.percentage}%</div>
        <p className="text-xs font-mono text-gray-400 mb-6">
          Points: {result.score} / {result.pointsPossible} • Attempt #{result.attemptNumber} • Required: {result.passingScore}%
        </p>

        <div className="flex flex-wrap justify-center gap-3 mb-8">
          {!result.passed && (
            <button
              onClick={resetQuiz}
              className="px-6 py-3 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-white flex items-center gap-2"
            >
              <RefreshCcw className="w-4 h-4" /> Retry Assessment
            </button>
          )}
          <button
            onClick={() => setShowReview(!showReview)}
            className="px-6 py-3 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-white flex items-center gap-2"
          >
            <Eye className="w-4 h-4" /> {showReview ? 'Hide Feedback' : 'Review Answers'}
          </button>
          {result.certificate && (
            <button
              onClick={() => navigate(`/certificate/${result.certificate!.certificateId}`)}
              className="px-6 py-3 rounded-xl bg-cyber-cyan text-cyber-bg text-xs font-black flex items-center gap-2"
            >
              <Award className="w-4 h-4" /> View Official Certificate ({result.certificate.certificateId})
            </button>
          )}
        </div>

        {showReview && (
          <div className="max-w-2xl mx-auto space-y-3 text-left">
            {result.feedback.map((f, idx) => (
              <div
                key={f.questionId}
                className={cn(
                  'p-5 rounded-2xl border',
                  f.correct ? 'bg-emerald-500/5 border-emerald-500/20' : 'bg-red-500/5 border-red-500/20'
                )}
              >
                <div className="font-bold text-sm text-white mb-2">
                  {idx + 1}. {f.question}
                </div>
                <div className="text-xs text-gray-300">
                  Your Answer:{' '}
                  <span className={f.correct ? 'text-emerald-400' : 'text-red-400'}>
                    {Array.isArray(f.submittedAnswer) ? f.submittedAnswer.join(', ') : f.submittedAnswer || 'None'}
                  </span>
                </div>
                {!f.correct && (
                  <div className="text-xs text-emerald-400 mt-1 font-semibold">
                    Correct Answer: {f.correctAnswer}
                  </div>
                )}
                {f.explanation && <p className="text-xs text-gray-400 italic mt-2">{f.explanation}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  const currentQuestion = questions[currentStep];
  const currentAnswer = answers[currentQuestion.id];
  const hasAnsweredCurrent = Array.isArray(currentAnswer)
    ? currentAnswer.length > 0
    : typeof currentAnswer === 'string' && currentAnswer.trim().length > 0;

  return (
    <div className="mt-16 p-8 md:p-10 rounded-3xl glass border-white/10 no-print">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h3 className="text-lg font-bold text-white uppercase tracking-wider">{assessment?.title}</h3>
          <span className="text-xs font-mono text-gray-400">
            Question {currentStep + 1} of {questions.length} • {currentQuestion.questionType.replace('_', ' ')}
          </span>
        </div>
        <span className="text-xs font-mono text-cyber-cyan">{currentQuestion.points} pt(s)</span>
      </div>

      {error && <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">{error}</div>}

      <AnimatePresence mode="wait">
        <motion.div key={currentQuestion.id} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} className="space-y-6">
          <h4 className="text-xl font-bold text-white">{currentQuestion.question}</h4>

          {currentQuestion.questionType === 'short_answer' ? (
            <input
              type="text"
              value={typeof currentAnswer === 'string' ? currentAnswer : ''}
              onChange={(e) => setAnswers({ ...answers, [currentQuestion.id]: e.target.value })}
              placeholder="Type your exact answer..."
              className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-cyber-cyan"
            />
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {currentQuestion.options.map((option, idx) => {
                const selected = Array.isArray(currentAnswer)
                  ? currentAnswer.includes(option)
                  : currentAnswer === option;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectOption(currentQuestion, option)}
                    className={cn(
                      'p-4 rounded-xl text-left border transition flex items-center justify-between',
                      selected ? 'bg-cyber-cyan/10 border-cyber-cyan text-white' : 'bg-white/[0.02] border-white/10 text-gray-300 hover:border-white/30'
                    )}
                  >
                    <span className="text-sm">{option}</span>
                    {selected && <CheckCircle2 className="w-4 h-4 text-cyber-cyan" />}
                  </button>
                );
              })}
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {currentStep === questions.length - 1 && (
        <div className="mt-6 pt-4 border-t border-white/5">
          <label className="block text-[10px] font-mono uppercase tracking-widest text-gray-400 mb-1.5">
            Name on Certificate (if passed)
          </label>
          <input
            type="text"
            value={studentName}
            onChange={(e) => setStudentName(e.target.value)}
            placeholder="Full Legal Name"
            className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-cyber-cyan"
          />
        </div>
      )}

      <div className="flex items-center justify-between mt-8 pt-6 border-t border-white/5">
        <button
          type="button"
          disabled={currentStep === 0}
          onClick={() => setCurrentStep((s) => s - 1)}
          className="flex items-center gap-1 text-xs font-bold text-gray-400 hover:text-white disabled:opacity-30"
        >
          <ChevronLeft className="w-4 h-4" /> Previous
        </button>

        {currentStep === questions.length - 1 ? (
          <button
            type="button"
            disabled={submitting || !hasAnsweredCurrent}
            onClick={handleSubmit}
            className="px-7 py-3 rounded-xl bg-cyber-pink text-white text-xs font-black uppercase tracking-wider disabled:opacity-40 flex items-center gap-2"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            Submit for Grading
          </button>
        ) : (
          <button
            type="button"
            disabled={!hasAnsweredCurrent}
            onClick={() => setCurrentStep((s) => s + 1)}
            className="flex items-center gap-1 text-xs font-bold text-cyber-cyan disabled:opacity-30"
          >
            Next Question <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};
