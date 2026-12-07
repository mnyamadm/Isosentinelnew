import React, { createContext, useContext, useState, ReactNode, useEffect, useRef } from 'react';
import { NoteTopic, TopicCategory } from '../data/mockData';
import {
  AppSettings,
  Assessment,
  Category,
  Course,
  Lesson,
  VideoItem,
} from '../types/lms';
import {
  DEFAULT_SITE_SETTINGS,
  deleteCategorySafe,
  deleteLessonRecord,
  notifyContentUpdated,
  saveCategory,
  saveLesson,
  subscribeAssessments,
  subscribeCategories,
  subscribeCourses,
  subscribeLessons,
  subscribePublicSettings,
  subscribeVideos,
} from '../services/lmsService';
import { reconcileProgressWithValidIds } from '../lib/progress';
import { useAuth } from './AuthContext';

interface ContentContextType {
  topics: TopicCategory[];
  lessons: NoteTopic[];
  categories: Category[];
  courses: Course[];
  rawLessons: Lesson[];
  videos: VideoItem[];
  assessments: Assessment[];
  siteSettings: AppSettings;
  addTopic: (topic: TopicCategory) => Promise<void>;
  updateTopic: (topic: TopicCategory) => Promise<void>;
  updateLesson: (lesson: NoteTopic) => Promise<void>;
  addLesson: (lesson: NoteTopic) => Promise<void>;
  deleteLesson: (lessonId: string) => Promise<void>;
  deleteTopic: (topicId: string) => Promise<void>;
  refreshContent: () => void;
  isLoading: boolean;
  error: string | null;
}

const ContentContext = createContext<ContentContextType | undefined>(undefined);

function mapCategoryToTopicCategory(cat: Category): TopicCategory {
  return {
    id: cat.id,
    title: cat.name,
    description: cat.description || '',
    icon: cat.icon || 'Shield',
    color: cat.color || 'cyber-cyan',
  };
}

function mapLessonToNoteTopic(lesson: Lesson): NoteTopic {
  return {
    id: lesson.id,
    categoryId: lesson.categoryId,
    title: lesson.title,
    description: lesson.description || lesson.subtitle || '',
    content: lesson.sanitizedContentHTML || '',
    icon: lesson.icon || 'Terminal',
    tags: lesson.tags || [],
    lastUpdated: lesson.updatedAt || lesson.publishedAt || lesson.createdAt,
  };
}

export const ContentProvider = ({ children }: { children: ReactNode }) => {
  const { isAdmin } = useAuth();
  const [categories, setCategories] = useState<Category[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [rawLessons, setRawLessons] = useState<Lesson[]>([]);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [siteSettings, setSiteSettings] = useState<AppSettings>(DEFAULT_SITE_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const hasLoadedLessonsRef = useRef(false);
  const hasLoadedAssessmentsRef = useRef(false);
  const latestLessonsRef = useRef<Lesson[]>([]);
  const latestAssessmentsRef = useRef<Assessment[]>([]);

  useEffect(() => {
    setIsLoading(true);
    setError(null);
    hasLoadedLessonsRef.current = false;
    hasLoadedAssessmentsRef.current = false;

    const runAuthoritativeReconciliation = () => {
      if (!hasLoadedLessonsRef.current) return;
      const validLessonIds = latestLessonsRef.current.map((l) => l.id);
      const validQuizIds = hasLoadedAssessmentsRef.current
        ? [...validLessonIds, ...latestAssessmentsRef.current.map((a) => a.id)]
        : undefined;
      reconcileProgressWithValidIds(validLessonIds, validQuizIds);
    };

    const unsubs = [
      subscribePublicSettings((s) => setSiteSettings(s)),
      subscribeCategories(
        isAdmin,
        (items) => {
          setCategories(items);
          setIsLoading(false);
        },
        (err) => {
          setError(err.message);
          setIsLoading(false);
        }
      ),
      subscribeCourses(isAdmin, setCourses),
      subscribeLessons(
        isAdmin,
        (items) => {
          hasLoadedLessonsRef.current = true;
          latestLessonsRef.current = items;
          setRawLessons(items);
          setError(null);
          setIsLoading(false);
          runAuthoritativeReconciliation();
        },
        (err) => {
          // Do not clear rawLessons or reconcile local progress when lesson API fails
          setError(err.message);
          setIsLoading(false);
        }
      ),
      subscribeVideos(isAdmin, setVideos),
      subscribeAssessments(
        isAdmin,
        (items) => {
          hasLoadedAssessmentsRef.current = true;
          latestAssessmentsRef.current = items;
          setAssessments(items);
          runAuthoritativeReconciliation();
        },
        () => {
          // Preserve existing assessments/progress on transient assessment API error
        }
      ),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [isAdmin]);

  const topics = categories
    .filter((c) => c.status === 'active')
    .map(mapCategoryToTopicCategory);

  const lessons = rawLessons
    .filter((l) => l.status === 'published')
    .map(mapLessonToNoteTopic);

  const addTopic = async (topic: TopicCategory) => {
    await saveCategory(
      {
        id: topic.id,
        name: topic.title,
        description: topic.description,
        icon: topic.icon,
        color: topic.color,
        status: 'active',
      },
      true
    );
  };

  const updateTopic = async (topic: TopicCategory) => {
    await saveCategory(
      {
        id: topic.id,
        name: topic.title,
        description: topic.description,
        icon: topic.icon,
        color: topic.color,
      },
      false
    );
  };

  const addLesson = async (lesson: NoteTopic) => {
    await saveLesson(
      {
        id: lesson.id,
        categoryId: lesson.categoryId,
        title: lesson.title,
        description: lesson.description,
        sanitizedContentHTML: lesson.content,
        icon: lesson.icon,
        tags: lesson.tags || [],
        status: 'published',
      },
      true
    );
  };

  const updateLesson = async (lesson: NoteTopic) => {
    await saveLesson(
      {
        id: lesson.id,
        categoryId: lesson.categoryId,
        title: lesson.title,
        description: lesson.description,
        sanitizedContentHTML: lesson.content,
        icon: lesson.icon,
        tags: lesson.tags || [],
      },
      false
    );
  };

  const deleteLesson = async (lessonId: string) => {
    await deleteLessonRecord(lessonId);
  };

  const deleteTopic = async (topicId: string) => {
    await deleteCategorySafe(topicId);
  };

  const refreshContent = () => {
    notifyContentUpdated();
  };

  return (
    <ContentContext.Provider
      value={{
        topics,
        lessons,
        categories,
        courses,
        rawLessons,
        videos,
        assessments,
        siteSettings,
        addTopic,
        updateTopic,
        addLesson,
        updateLesson,
        deleteLesson,
        deleteTopic,
        refreshContent,
        isLoading,
        error,
      }}
    >
      {children}
    </ContentContext.Provider>
  );
};

export const useContent = () => {
  const context = useContext(ContentContext);
  if (context === undefined) {
    throw new Error('useContent must be used within a ContentProvider');
  }
  return context;
};
