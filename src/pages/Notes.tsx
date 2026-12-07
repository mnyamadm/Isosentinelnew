import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Network,
  Terminal,
  Shield,
  Lock,
  Search,
  ArrowRight,
  FileQuestion,
  BookOpen,
  CheckCircle,
  Scale,
  Cpu,
  Layout,
  Globe,
  FileText,
  HelpCircle,
  Loader2,
  Layers,
  Video,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { cn } from '@/src/lib/utils';
import { UserProgress } from '@/src/components/UserProgress';
import { useProgress } from '@/src/lib/progress';
import { useContent } from '@/src/context/ContentContext';
import { searchTopics } from '@/src/services/lmsService';
import { Lesson } from '@/src/types/lms';

const ICONS = {
  BookOpen: BookOpen,
  Video: Video,
  HelpCircle: HelpCircle,
  Network: Network,
  Terminal: Terminal,
  Shield: Shield,
  Lock: Lock,
  Scale: Scale,
  Cpu: Cpu,
  Layout: Layout,
  Globe: Globe,
  FileText: FileText,
};

export const Notes = () => {
  const location = useLocation();
  const initialCat = (location.state as { category?: string } | null)?.category || null;
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(initialCat);
  const [serverHits, setServerHits] = useState<Lesson[] | null>(null);
  const [searching, setSearching] = useState(false);

  const progress = useProgress();
  const { topics, rawLessons, isLoading } = useContent();

  const publishedTopics = useMemo(
    () => rawLessons.filter((l) => l.status === 'published'),
    [rawLessons]
  );

  const lessonsCount = useMemo(() => {
    const counts: Record<string, number> = {};
    topics.forEach((cat) => {
      counts[cat.id] = publishedTopics.filter((note) => note.categoryId === cat.id).length;
    });
    return counts;
  }, [topics, publishedTopics]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setServerHits(null);
      setSearching(false);
      return;
    }
    let active = true;
    setSearching(true);
    const timer = window.setTimeout(() => {
      searchTopics({
        scope: 'published',
        q,
        categoryId: selectedCategory || undefined,
        limit: 50,
      })
        .then((res) => {
          if (active) setServerHits(res.items);
        })
        .catch(() => {
          if (active) setServerHits(null);
        })
        .finally(() => {
          if (active) setSearching(false);
        });
    }, 220);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [searchQuery, selectedCategory]);

  const filteredNotes = useMemo(() => {
    if (searchQuery.trim() && serverHits) {
      return serverHits;
    }
    const q = searchQuery.trim().toLowerCase();
    return publishedTopics.filter(
      (note) =>
        (!selectedCategory || note.categoryId === selectedCategory) &&
        (!q ||
          note.title.toLowerCase().includes(q) ||
          (note.description || '').toLowerCase().includes(q) ||
          (note.subtitle || '').toLowerCase().includes(q) ||
          note.tags?.some((t) => t.toLowerCase().includes(q)))
    );
  }, [selectedCategory, searchQuery, publishedTopics, serverHits]);

  if (isLoading) {
    return (
      <div className="pt-32 pb-20 container mx-auto px-6 h-[70vh] flex flex-col items-center justify-center">
        <Loader2 className="w-10 h-10 text-cyber-cyan animate-spin mb-4" />
        <p className="text-xs font-mono uppercase tracking-widest text-gray-500">Syncing Academy Curriculum...</p>
      </div>
    );
  }

  return (
    <div className="pt-32 pb-20 container mx-auto px-6">
      <div className="max-w-4xl mb-16">
        <motion.h1
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          className="text-4xl md:text-5xl font-bold mb-6"
        >
          Learning Portal
        </motion.h1>
        <p className="text-gray-400 text-lg">
          Dive deep into curated cybersecurity topics and structured subtopics. From networking fundamentals to incident response, explore open-access notes and labs.
        </p>
      </div>

      <UserProgress />

      <div className="flex flex-col md:flex-row gap-4 mb-12">
        <div className="relative flex-grow group">
          <Search
            className={cn(
              'absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 transition-colors',
              searchQuery ? 'text-cyber-cyan' : 'text-gray-500'
            )}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search topics, subtopics, keywords, or tags..."
            className="w-full glass border-white/10 rounded-2xl py-4 pl-12 pr-10 text-white focus:border-cyber-cyan/50 focus:outline-none focus:ring-1 focus:ring-cyber-cyan/30 transition-all placeholder:text-gray-600"
          />
          {searching && <Loader2 className="w-4 h-4 text-cyber-cyan animate-spin absolute right-4 top-1/2 -translate-y-1/2" />}
        </div>
        {selectedCategory && (
          <button
            onClick={() => setSelectedCategory(null)}
            className="px-6 py-4 rounded-2xl bg-white/5 border border-white/10 text-gray-400 hover:text-white transition-all text-sm font-bold uppercase tracking-widest"
          >
            Clear Filter
          </button>
        )}
      </div>

      {/* Categories View */}
      {!selectedCategory && !searchQuery && topics.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-20">
          {topics.map((cat, i) => {
            const Icon = (ICONS as Record<string, typeof Shield>)[cat.icon] || Shield;
            const count = lessonsCount[cat.id] || 0;
            return (
              <motion.div
                key={cat.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                whileHover={{ y: -5, scale: 1.02 }}
                onClick={() => setSelectedCategory(cat.id)}
                className="cursor-pointer p-8 rounded-2xl glass border-white/10 flex flex-col items-center text-center gap-4 hover:border-cyber-cyan/50 transition-all group relative overflow-hidden"
              >
                <div className={cn('p-4 rounded-2xl bg-white/5 transition-all group-hover:scale-110', cat.color === 'cyber-cyan' ? 'text-cyber-cyan glow-cyan' : 'text-cyber-pink glow-pink')}>
                  <Icon className="w-8 h-8" />
                </div>
                <h3 className="text-xl font-bold group-hover:text-white transition-colors">{cat.title}</h3>
                <p className="text-gray-500 text-sm leading-relaxed">{cat.description}</p>
                <div className="mt-4 flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/5 border border-white/10">
                  <BookOpen className="w-3 h-3 text-cyber-cyan" />
                  <span className="text-xs font-black text-white">{count} Topics</span>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Published Topics List View */}
      <h2 className="text-2xl font-bold mb-8 flex items-center gap-4">
        {selectedCategory ? topics.find((c) => c.id === selectedCategory)?.title : 'Published Topics'}
        <div className="h-[1px] flex-grow bg-white/5" />
      </h2>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <AnimatePresence mode="popLayout">
          {filteredNotes.length > 0 ? (
            filteredNotes.map((topic) => {
              const Icon = (ICONS as Record<string, typeof Shield>)[topic.icon] || Shield;
              const isCompleted = progress.completedNotes.includes(topic.id);
              const isQuizPassed = progress.passedQuizzes.includes(topic.id);
              const subCount = topic.subtopicCount || 0;

              return (
                <motion.div
                  key={topic.id}
                  layout
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.2 }}
                  whileHover={{ y: -5 }}
                  className="rounded-2xl glass border-white/10 flex flex-col items-start overflow-hidden hover:border-cyber-cyan/50 transition-all group relative"
                >
                  {topic.coverImage && (
                    <div className="w-full h-40 overflow-hidden border-b border-white/10 bg-black/40">
                      <img src={topic.coverImage} alt={topic.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                    </div>
                  )}

                  <div className="p-7 flex flex-col flex-1 w-full gap-3.5 relative">
                    {isCompleted && (
                      <div className="flex flex-wrap gap-2">
                        {isQuizPassed && (
                          <span className="text-emerald-400 text-[10px] font-bold flex items-center gap-1">
                            <CheckCircle className="w-3 h-3" /> VERIFIED
                          </span>
                        )}
                        <span className="text-cyber-cyan text-[10px] font-bold">COMPLETED</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2">
                      <div className="p-2.5 rounded-xl bg-cyber-cyan/10 text-cyber-cyan">
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-mono text-gray-400">
                        {topic.difficulty || 'Beginner'} · {topic.estimatedDuration || '15 min'}
                      </span>
                    </div>

                    <h3 className="text-xl font-bold group-hover:text-cyber-cyan transition-colors">{topic.title}</h3>
                    <p className="text-gray-400 text-sm leading-relaxed flex-grow">
                      {topic.description || topic.subtitle || 'Structured cybersecurity study module.'}
                    </p>

                    <div className="text-xs font-mono text-gray-500 flex items-center gap-2">
                      <Layers className="w-3.5 h-3.5 text-cyber-cyan" />
                      <span>{subCount} {subCount === 1 ? 'subtopic' : 'subtopics'}</span>
                      {topic.tags && topic.tags.length > 0 && (
                        <>
                          <span>·</span>
                          <span className="truncate">{topic.tags.slice(0, 2).map((t) => `#${t}`).join(' ')}</span>
                        </>
                      )}
                    </div>

                    <Link
                      to={`/notes/${topic.slug || topic.id}`}
                      className="inline-flex items-center gap-2 text-cyber-cyan font-bold text-xs uppercase tracking-widest group-hover:gap-3.5 transition-all pt-2"
                    >
                      {isCompleted ? 'Review Module' : 'Start Learning'} <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                </motion.div>
              );
            })
          ) : (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="col-span-1 md:col-span-2 lg:col-span-3 py-20 text-center"
            >
              <div className="inline-flex p-6 rounded-3xl bg-white/[0.02] border border-white/5 mb-6">
                <FileQuestion className="w-12 h-12 text-gray-600" />
              </div>
              <h3 className="text-2xl font-bold text-white mb-2">No published topics found</h3>
              <p className="text-gray-400 max-w-md mx-auto">
                Publish cybersecurity topics from the Admin Console &rarr; Topic Studio to make them appear here.
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
