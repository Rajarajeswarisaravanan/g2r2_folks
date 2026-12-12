import React, { useMemo, useState } from 'react';
import {
  TOPIC_TILE_PALETTE,
  estimateReadingTime,
  formatRelativeTime,
  getInitialsFromName,
} from '../../lib/wikiService';
import { MaterialIcon } from '../SharedUI';

const TOPIC_EMOJIS = {
  Engineering: '🛠️',
  Guidelines: '📋',
  General: '🌱',
  AI: '🧠',
  Cloud: '☁️',
  Security: '🔐',
  Frontend: '🎨',
  Backend: '⚡',
};

export default function WikiHomePage({
  articles,
  loading,
  currentActor,
  pendingInboxCount,
  myPendingCount,
  onNavigate,
}) {
  const [search, setSearch] = useState('');
  const [selectedTopic, setSelectedTopic] = useState(null);
  const [showArchived, setShowArchived] = useState(false);

  const isAdmin = currentActor?.role?.toLowerCase() === 'admin';

  // Active articles visible to everyone; archived visible only to owner/admin
  const activeArticles = useMemo(
    () => (articles || []).filter((a) => !a.archived),
    [articles]
  );

  const archivedArticles = useMemo(
    () =>
      (articles || []).filter(
        (a) => a.archived && (isAdmin || a.ownerId === currentActor?.id)
      ),
    [articles, isAdmin, currentActor]
  );

  const topics = useMemo(() => {
    const counts = new Map();
    activeArticles.forEach((art) => {
      const cat = (art.category || 'General').trim();
      if (cat) {
        if (!counts.has(cat)) {
          counts.set(cat, {
            name: cat,
            emoji: TOPIC_EMOJIS[cat] || art.emoji || '📚',
            count: 0,
          });
        }
        counts.get(cat).count += 1;
      }
      (art.tags || []).forEach((tag) => {
        const clean = String(tag || '').trim();
        if (!clean || clean === cat) return;
        if (!counts.has(clean)) {
          counts.set(clean, {
            name: clean,
            emoji: TOPIC_EMOJIS[clean] || '🏷️',
            count: 0,
          });
        }
        counts.get(clean).count += 1;
      });
    });
    return Array.from(counts.values()).slice(0, 8);
  }, [activeArticles]);

  const filtered = useMemo(() => {
    const pool = showArchived ? archivedArticles : activeArticles;
    const q = search.trim().toLowerCase();
    return pool.filter((art) => {
      if (selectedTopic) {
        const matchesCat =
          (art.category || '').toLowerCase() === selectedTopic.toLowerCase();
        const matchesTag = (art.tags || []).some(
          (t) => String(t).toLowerCase() === selectedTopic.toLowerCase()
        );
        if (!matchesCat && !matchesTag) return false;
      }
      if (!q) return true;
      return (
        art.title.toLowerCase().includes(q) ||
        (art.summary || '').toLowerCase().includes(q) ||
        (art.tags || []).some((t) => String(t).toLowerCase().includes(q)) ||
        (art.category || '').toLowerCase().includes(q)
      );
    });
  }, [activeArticles, archivedArticles, showArchived, search, selectedTopic]);

  const recentlyUpdated = useMemo(
    () =>
      [...filtered].sort(
        (a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0)
      ),
    [filtered]
  );

  const newArticles = useMemo(
    () =>
      [...filtered].sort(
        (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
      ),
    [filtered]
  );

  // People who keep this wiki alive (owners + accepted contributors, no ranking/points)
  const contributors = useMemo(() => {
    const map = new Map();
    activeArticles.forEach((art) => {
      if (art.ownerName && !map.has(art.ownerId || art.ownerName)) {
        map.set(art.ownerId || art.ownerName, {
          id: art.ownerId || art.ownerName,
          name: art.ownerName,
          initials: getInitialsFromName(art.ownerName),
        });
      }
      (art.contributors || []).forEach((c) => {
        const key = c.id || c.name;
        if (c.name && !map.has(key)) {
          map.set(key, {
            id: key,
            name: c.name,
            initials: getInitialsFromName(c.name),
          });
        }
      });
    });
    return Array.from(map.values()).slice(0, 14);
  }, [activeArticles]);

  const renderCard = (art) => (
    <button
      key={art.id}
      type="button"
      onClick={() => onNavigate(`/wiki/${art.slug}`)}
      className="group text-left rounded-2xl bg-white border border-stone-200/90 hover:border-violet-300 p-5 shadow-sm hover:shadow-md transition flex flex-col justify-between gap-4 focus:outline-none focus:ring-2 focus:ring-violet-400"
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <span className="h-11 w-11 rounded-2xl bg-amber-50 border border-amber-100 text-2xl flex items-center justify-center shrink-0">
            {art.emoji || '📝'}
          </span>
          <div className="flex flex-wrap items-center gap-1.5 justify-end">
            {art.archived && (
              <span className="px-2 py-0.5 rounded-full bg-stone-200 text-stone-700 text-[10px] font-semibold">
                Archived
              </span>
            )}
            <span className="px-2.5 py-0.5 rounded-full bg-violet-50 text-violet-700 text-[11px] font-semibold">
              {art.category || 'General'}
            </span>
          </div>
        </div>

        <div>
          <h3 className="font-headline text-base font-bold text-stone-900 group-hover:text-violet-700 transition leading-snug line-clamp-2">
            {art.title}
          </h3>
          <p className="text-sm text-stone-600 mt-1.5 line-clamp-2 leading-relaxed">
            {art.summary}
          </p>
        </div>
      </div>

      <div className="pt-3 border-t border-stone-100 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
        <span className="font-medium text-stone-700 truncate">
          By {art.ownerName}
        </span>
        <span className="font-mono text-[11px]">
          Updated {formatRelativeTime(art.updatedAt)} · {estimateReadingTime(art.content)}
        </span>
      </div>
    </button>
  );

  return (
    <div className="space-y-8 animate-surface-enter bg-[#FAF8F5] rounded-3xl p-4 sm:p-7 border border-stone-200/80">
      {/* Top Friendly Hero Search & Actions */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-100/80 text-violet-800 text-xs font-semibold">
              🌱 Knowledge Garden · Shared Across All Teams
            </span>
            <h1 className="font-headline text-2xl sm:text-3xl font-extrabold text-stone-900 mt-2">
              Team Wiki
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('/wiki/suggestions')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-stone-200 text-stone-700 hover:border-violet-300 hover:text-violet-800 text-xs sm:text-sm font-semibold shadow-sm transition"
            >
              <MaterialIcon name="inbox" className="text-[18px]" />
              Suggestions
              {(pendingInboxCount > 0 || myPendingCount > 0) && (
                <span className="px-1.5 py-0.5 rounded-full bg-violet-600 text-white text-[10px] font-bold">
                  {pendingInboxCount || myPendingCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/wiki/new')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs sm:text-sm font-semibold shadow-sm transition"
            >
              <MaterialIcon name="edit_square" className="text-[18px]" />
              Start an article
            </button>
          </div>
        </div>

        {/* Big Friendly Search Bar */}
        <div className="relative">
          <MaterialIcon
            name="search"
            className="text-[22px] text-stone-400 absolute left-4 top-1/2 -translate-y-1/2"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="What do you want to learn today?"
            aria-label="What do you want to learn today?"
            className="w-full rounded-2xl border border-stone-200 bg-white pl-12 pr-4 py-3.5 sm:py-4 text-base text-stone-800 placeholder:text-stone-400 shadow-sm focus:outline-none focus:ring-2 focus:ring-violet-400 focus:border-violet-400"
          />
        </div>

        {/* Pending Suggestions Banner for Owner / Admin */}
        {pendingInboxCount > 0 && (
          <button
            type="button"
            onClick={() => onNavigate('/wiki/suggestions')}
            className="w-full text-left rounded-2xl border border-amber-200 bg-amber-50/90 hover:bg-amber-100/70 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 transition"
          >
            <div className="flex items-center gap-3">
              <span className="h-9 w-9 rounded-xl bg-amber-200/70 text-amber-900 flex items-center justify-center shrink-0 text-lg">
                💌
              </span>
              <div>
                <p className="text-sm font-bold text-amber-950">
                  {pendingInboxCount}{' '}
                  {pendingInboxCount === 1
                    ? 'suggestion is waiting for you'
                    : 'suggestions are waiting for you'}
                </p>
                <p className="text-xs text-amber-800">
                  Review proposed edits and thank contributors with one click.
                </p>
              </div>
            </div>
            <span className="text-xs font-bold text-amber-900 inline-flex items-center gap-1">
              Open inbox →
            </span>
          </button>
        )}
      </section>

      {/* Browse by Topic */}
      {topics.length > 0 && !showArchived && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-lg font-bold text-stone-800">
              Browse by topic
            </h2>
            {selectedTopic && (
              <button
                type="button"
                onClick={() => setSelectedTopic(null)}
                className="text-xs font-semibold text-violet-700 hover:underline"
              >
                Show all topics
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {topics.map((topic, idx) => {
              const palette = TOPIC_TILE_PALETTE[idx % TOPIC_TILE_PALETTE.length];
              const isActive = selectedTopic === topic.name;
              return (
                <button
                  key={topic.name}
                  type="button"
                  onClick={() =>
                    setSelectedTopic((cur) => (cur === topic.name ? null : topic.name))
                  }
                  style={{
                    backgroundColor: palette.bg,
                    borderColor: isActive ? '#7C3AED' : palette.border,
                    color: palette.text,
                  }}
                  className={`rounded-2xl border p-3.5 text-left transition hover:-translate-y-0.5 shadow-sm flex items-center justify-between gap-2 ${
                    isActive ? 'ring-2 ring-violet-400' : ''
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-xl shrink-0">{topic.emoji}</span>
                    <span className="text-sm font-bold truncate">{topic.name}</span>
                  </div>
                  <span
                    style={{ backgroundColor: palette.badge }}
                    className="px-2 py-0.5 rounded-full text-xs font-bold shrink-0"
                  >
                    {topic.count}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Owner/Admin Archived Toggle */}
      {archivedArticles.length > 0 && (
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={() => setShowArchived((s) => !s)}
            className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-white border border-stone-200 text-stone-600 hover:text-stone-900"
          >
            {showArchived
              ? '← Back to active articles'
              : `View archived (${archivedArticles.length})`}
          </button>
        </div>
      )}

      {/* Loading Skeletons */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="rounded-2xl bg-white border border-stone-200 p-5 space-y-4 animate-pulse"
            >
              <div className="h-11 w-11 rounded-2xl bg-stone-200" />
              <div className="space-y-2">
                <div className="h-4 bg-stone-200 rounded w-3/4" />
                <div className="h-3 bg-stone-100 rounded w-full" />
                <div className="h-3 bg-stone-100 rounded w-2/3" />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        /* Illustrated Empty State */
        <div className="rounded-3xl bg-white border border-stone-200 p-12 text-center space-y-3">
          <div className="mx-auto h-16 w-16 rounded-3xl bg-violet-50 text-4xl flex items-center justify-center">
            🌿
          </div>
          <h3 className="font-headline text-lg font-bold text-stone-900">
            No articles here yet. Be the first to write one!
          </h3>
          <p className="text-sm text-stone-500 max-w-md mx-auto">
            {search || selectedTopic
              ? 'Try clearing your search or topic filter, or start a brand new guide for everyone.'
              : 'Share a project guide, debugging trick, or study note with the whole cohort.'}
          </p>
          <div className="pt-2 flex justify-center gap-2">
            {(search || selectedTopic) && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSelectedTopic(null);
                }}
                className="px-4 py-2 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700"
              >
                Clear filters
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('/wiki/new')}
              className="px-4 py-2 rounded-xl bg-violet-600 text-white text-xs font-semibold hover:bg-violet-700"
            >
              Start an article
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Recently Updated */}
          <section className="space-y-3">
            <h2 className="font-headline text-lg font-bold text-stone-800">
              {showArchived ? 'Archived articles' : 'Recently updated'}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {recentlyUpdated.map(renderCard)}
            </div>
          </section>

          {/* New Articles */}
          {!showArchived && newArticles.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-headline text-lg font-bold text-stone-800">
                New articles
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {newArticles.slice(0, 6).map(renderCard)}
              </div>
            </section>
          )}
        </div>
      )}

      {/* People who keep this wiki alive (No ranking, no points) */}
      {contributors.length > 0 && (
        <section className="rounded-2xl bg-white border border-stone-200/80 p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-headline text-sm font-bold text-stone-800">
              People who keep this wiki alive
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Authors and contributors who shared articles or accepted improvements
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {contributors.map((person) => (
              <div
                key={person.id}
                title={person.name}
                className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-[#FAF8F5] border border-stone-200 text-xs font-medium text-stone-700"
              >
                <span className="h-6 w-6 rounded-full bg-violet-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {person.initials}
                </span>
                <span>{person.name}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
