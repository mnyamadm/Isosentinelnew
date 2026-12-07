import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Play, Search, X, Video as VideoIcon } from 'lucide-react';
import { useContent } from '@/src/context/ContentContext';
import { getTrustedVideoEmbedUrl, VideoItem } from '@/src/types/lms';

export const Videos = () => {
  const { videos, categories } = useContent();
  const [activeCategory, setActiveCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [playingVideo, setPlayingVideo] = useState<VideoItem | null>(null);

  const publishedVideos = useMemo(() => videos.filter((v) => v.status === 'published'), [videos]);

  const filterTabs = useMemo(() => {
    const names = Array.from(
      new Set(
        publishedVideos
          .map((v) => categories.find((c) => c.id === v.categoryId)?.name || v.categoryId || 'General')
          .filter(Boolean)
      )
    );
    return ['All', ...names];
  }, [publishedVideos, categories]);

  const filteredVideos = useMemo(() => {
    return publishedVideos.filter((v) => {
      const catName = categories.find((c) => c.id === v.categoryId)?.name || v.categoryId || 'General';
      const matchesCat = activeCategory === 'All' || catName === activeCategory;
      const matchesSearch =
        v.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        v.description.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCat && matchesSearch;
    });
  }, [publishedVideos, categories, activeCategory, searchQuery]);

  const embedInfo = playingVideo ? getTrustedVideoEmbedUrl(playingVideo.videoUrl) : null;

  return (
    <div className="pt-32 pb-20 container mx-auto px-6">
      <div className="max-w-4xl mb-16">
        <h1 className="text-4xl md:text-5xl font-bold mb-6">Video Tutorials</h1>
        <p className="text-gray-400 text-lg">
          Practical demonstrations and walk-throughs of modern security vulnerabilities and defensive engineering.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-6 mb-12">
        <div className="relative flex-grow">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 w-5 h-5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search tutorials..."
            className="w-full glass border-white/10 rounded-xl py-3 pl-12 pr-6 text-white outline-none focus:border-cyber-cyan/50"
          />
        </div>
        <div className="flex gap-2 p-1 glass rounded-xl overflow-x-auto border-white/10">
          {filterTabs.map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                activeCategory === cat ? 'bg-cyber-cyan text-cyber-bg glow-cyan' : 'text-gray-400 hover:text-white'
              }`}
            >
              {cat.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {filteredVideos.length === 0 ? (
        <div className="glass border border-white/10 rounded-3xl p-16 text-center">
          <VideoIcon className="w-12 h-12 text-gray-600 mx-auto mb-4" />
          <h3 className="text-xl font-bold text-white mb-2">No tutorial videos published yet</h3>
          <p className="text-sm text-gray-400">Add and publish MP4 or embedded training videos inside the Admin Console.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
          {filteredVideos.map((video, i) => {
            const catName = categories.find((c) => c.id === video.categoryId)?.name || 'Security Lab';
            return (
              <motion.div
                key={video.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                onClick={() => setPlayingVideo(video)}
                className="cursor-pointer group glass border-white/10 rounded-2xl overflow-hidden hover:border-cyber-cyan/50 transition-all"
              >
                <div className="relative aspect-video overflow-hidden bg-black/60 flex items-center justify-center">
                  {video.thumbnailUrl ? (
                    <img
                      src={video.thumbnailUrl}
                      className="w-full h-full object-cover transition-transform group-hover:scale-110"
                      alt={video.title}
                    />
                  ) : (
                    <VideoIcon className="w-12 h-12 text-cyber-cyan/40" />
                  )}
                  <div className="absolute inset-0 bg-black/40 group-hover:bg-black/20 transition-all flex items-center justify-center">
                    <div className="w-12 h-12 rounded-full bg-cyber-cyan flex items-center justify-center text-cyber-bg glow-cyan group-hover:scale-110 transition-transform">
                      <Play className="w-6 h-6 ml-0.5" />
                    </div>
                  </div>
                  <div className="absolute bottom-3 right-3 px-2 py-1 bg-black/80 rounded text-[10px] font-bold text-white tracking-widest">
                    {video.duration}
                  </div>
                </div>

                <div className="p-6">
                  <div className="flex items-center gap-2 mb-3">
                    <span className="text-[10px] font-bold text-cyber-cyan border border-cyber-cyan/30 px-2 py-0.5 rounded uppercase tracking-wider">
                      {catName}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold mb-2 group-hover:text-cyber-cyan transition-colors line-clamp-1">{video.title}</h3>
                  <p className="text-gray-400 text-sm line-clamp-2">{video.description}</p>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Video Player Modal */}
      {playingVideo && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-4xl glass border border-white/10 rounded-3xl overflow-hidden">
            <div className="p-4 border-b border-white/10 flex items-center justify-between">
              <h3 className="text-sm md:text-base font-bold text-white truncate">{playingVideo.title}</h3>
              <button onClick={() => setPlayingVideo(null)} className="p-1.5 rounded-lg bg-white/5 hover:text-white text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="aspect-video bg-black">
              {embedInfo?.type === 'iframe' ? (
                <iframe
                  src={embedInfo.src}
                  title={playingVideo.title}
                  className="w-full h-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : embedInfo?.type === 'video' ? (
                <video src={embedInfo.src} controls autoPlay className="w-full h-full" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-sm text-red-400">
                  Unsupported or unsafe video URL.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
