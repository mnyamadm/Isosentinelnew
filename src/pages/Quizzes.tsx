import React, { useState } from 'react';
import { Loader2, ArrowRight, Brain } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useContent } from '../context/ContentContext';
import { Assessment } from '../components/Assessment';

export const Quizzes = () => {
  const { assessments, lessons, isLoading } = useContent();
  const [activeAssessmentId, setActiveAssessmentId] = useState<string | null>(null);

  const publishedAssessments = assessments.filter((a) => a.status === 'published');
  const activeAssessment = publishedAssessments.find((a) => a.id === activeAssessmentId) || null;

  if (isLoading) {
    return (
      <div className="pt-32 pb-20 container mx-auto px-6 h-screen flex flex-col items-center justify-center">
        <Loader2 className="w-12 h-12 text-cyber-cyan animate-spin mb-4" />
        <p className="text-gray-500 uppercase tracking-widest font-mono">Syncing Lab Environments...</p>
      </div>
    );
  }

  return (
    <div className="pt-32 pb-20 container mx-auto px-6">
      <div className="max-w-4xl mx-auto text-center mb-16">
        <h1 className="text-4xl md:text-5xl font-bold mb-6">Cyber Practice Labs</h1>
        <p className="text-gray-400 text-lg">
          Validate your knowledge with server-graded quizzes and certification exams linked to academy modules.
        </p>
      </div>

      {activeAssessment && (
        <div className="max-w-4xl mx-auto mb-16">
          <div className="flex justify-end mb-2">
            <button
              onClick={() => setActiveAssessmentId(null)}
              className="text-xs font-mono text-gray-400 hover:text-cyber-cyan uppercase"
            >
              Close Active Lab ×
            </button>
          </div>
          <Assessment
            assessmentId={activeAssessment.id}
            topicTitle={activeAssessment.title}
            lessonId={activeAssessment.lessonId}
          />
        </div>
      )}

      {publishedAssessments.length === 0 ? (
        <div className="max-w-2xl mx-auto glass p-12 rounded-3xl border-white/10 text-center">
          <Brain className="w-12 h-12 text-gray-600 mx-auto mb-4" />
          <h3 className="text-xl font-bold text-white mb-2">No practice assessments published yet</h3>
          <p className="text-sm text-gray-400">
            Administrators can publish quizzes and exams inside the Admin Console &rarr; Quizzes &amp; Exams.
          </p>
        </div>
      ) : (
        <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6">
          {publishedAssessments.map((asm) => {
            const linkedLesson = lessons.find((l) => l.id === asm.lessonId);
            return (
              <div
                key={asm.id}
                className="glass p-8 rounded-3xl border-white/10 hover:border-cyber-cyan/30 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-6">
                    <div className="px-3 py-1 rounded bg-cyber-pink/20 text-cyber-pink text-[10px] font-bold uppercase tracking-widest border border-cyber-pink/30">
                      {asm.difficulty}
                    </div>
                    <div className="text-[10px] text-gray-400 font-mono">
                      Pass {asm.passingScore}% • {asm.duration} mins
                    </div>
                  </div>
                  <h3 className="text-xl font-bold mb-2 text-white">{asm.title}</h3>
                  <p className="text-sm text-gray-400 line-clamp-2 mb-6">
                    {asm.description || `Earn your official ISOSENTINEL credential by scoring ${asm.passingScore}% or above.`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/5">
                  <button
                    onClick={() => setActiveAssessmentId(asm.id)}
                    className="inline-flex items-center gap-2 text-cyber-cyan font-bold text-xs uppercase tracking-widest hover:gap-3 transition-all"
                  >
                    INITIALIZE LAB <ArrowRight className="w-4 h-4" />
                  </button>
                  {linkedLesson && (
                    <Link to={`/notes/${linkedLesson.id}`} className="text-xs text-gray-400 hover:text-white underline">
                      Study Lesson Notes
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
