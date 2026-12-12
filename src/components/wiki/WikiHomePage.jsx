import React, { useMemo, useState } from 'react';
import {
  estimateReadingTime,
  formatRelativeTime,
} from '../../lib/wikiService';
import { MaterialIcon } from '../SharedUI';

export default function WikiHomePage({
  articles,
  loading,
  currentActor,
  pendingInboxCount,
  myPendingCount,
  onNavigate,
}) {
  const [search, setSearch] = useState('');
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

  const filteredArticles = useMemo(() => {
    const pool = showArchived ? archivedArticles : activeArticles;
    const q = search.trim().toLowerCase();
    const list = pool.filter((art) => {
      if (!q) return true;
      return (
        art.title.toLowerCase().includes(q) ||
        (art.summary || '').toLowerCase().includes(q) ||
        (art.tags || []).some((t) => String(t).toLowerCase().includes(q)) ||
        (art.ownerName || '').toLowerCase().includes(q)
      );
    });
    return [...list].sort(
      (a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0)
    );
  }, [activeArticles, archivedArticles, showArchived, search]);

  return (
    <div className="space-y-6 animate-surface-enter bg-[#FAF8F5] rounded-2xl sm:rounded-3xl p-3.5 sm:p-7 border border-stone-200/80 max-w-full overflow-hidden">
      {/* Top Friendly Hero Search & Actions */}
      <section className="space-y-4 sm:space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-100/80 text-violet-800 text-xs font-semibold">
              🌱 Shared Across All Teams
            </span>
            <h1 className="font-headline text-2xl sm:text-3xl font-extrabold text-stone-900 mt-2">
              Team Wiki
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => onNavigate('/wiki/suggestions')}
              className="flex-1 sm:flex-none justify-center inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-stone-200 text-stone-700 hover:border-violet-300 hover:text-violet-800 text-xs sm:text-sm font-semibold shadow-sm transition"
            >
              <MaterialIcon name="inbox" className="text-[18px]" />
              <span>Suggestions</span>
              {(pendingInboxCount > 0 || myPendingCount > 0) && (
                <span className="px-1.5 py-0.5 rounded-full bg-violet-600 text-white text-[10px] font-bold">
                  {pendingInboxCount || myPendingCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/wiki/new')}
              className="flex-1 sm:flex-none justify-center inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs sm:text-sm font-semibold shadow-sm transition"
            >
              <MaterialIcon name="edit_square" className="text-[18px]" />
              <span>Start an article</span>
            </button>
          </div>
        </div>

        {/* Big Friendly Search Bar */}
        <div className="relative">
          <MaterialIcon
            name="search"
            className="text-[20px] sm:text-[22px] text-stone-400 absolute left-3.5 sm:left-4 top-1/2 -translate-y-1/2"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="What do you want to learn today?"
            aria-label="What do you want to learn today?"
            className="w-full rounded-2xl border border-stone-200 bg-white pl-11 sm:pl-12 pr-4 py-3 sm:py-4 text-sm sm:text-base text-stone-800 placeholder:text-stone-400 shadow-sm focus:outline-none focus:ring-2 focus:ring-violet-400 focus:border-violet-400"
          />
        </div>

        {/* Pending Suggestions Banner for Owner / Admin */}
        {pendingInboxCount > 0 && (
          <button
            type="button"
            onClick={() => onNavigate('/wiki/suggestions')}
            className="w-full text-left rounded-2xl border border-amber-200 bg-amber-50/90 hover:bg-amber-100/70 px-3.5 sm:px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 transition"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="h-9 w-9 rounded-xl bg-amber-200/70 text-amber-900 flex items-center justify-center shrink-0 text-lg">
                💌
              </span>
              <div className="min-w-0">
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
            <span className="text-xs font-bold text-amber-900 inline-flex items-center gap-1 shrink-0">
              Open inbox →
            </span>
          </button>
        )}
      </section>

      {/* Owner/Admin Archived Toggle */}
      {archivedArticles.length > 0 && (
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-headline text-base sm:text-lg font-bold text-stone-800">
            {showArchived ? 'Archived articles' : `Articles (${filteredArticles.length})`}
          </h2>
          <button
            type="button"
            onClick={() => setShowArchived((s) => !s)}
            className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-white border border-stone-200 text-stone-600 hover:text-stone-900"
          >
            {showArchived
              ? '← Back to active articles'
              : `Archived (${archivedArticles.length})`}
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
      ) : filteredArticles.length === 0 ? (
        /* Illustrated Empty State */
        <div className="rounded-2xl sm:rounded-3xl bg-white border border-stone-200 p-8 sm:p-12 text-center space-y-3">
          <div className="mx-auto h-14 w-14 sm:h-16 sm:w-16 rounded-3xl bg-violet-50 text-3xl sm:text-4xl flex items-center justify-center">
            🌿
          </div>
          <h3 className="font-headline text-base sm:text-lg font-bold text-stone-900">
            No articles here yet. Be the first to write one!
          </h3>
          <p className="text-xs sm:text-sm text-stone-500 max-w-md mx-auto">
            {search
              ? 'Try clearing your search, or start a brand new guide for everyone.'
              : 'Share a project guide, debugging trick, or study note with the whole cohort.'}
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-2">
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="px-4 py-2 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700"
              >
                Clear search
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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
          {filteredArticles.map((art) => (
            <button
              key={art.id}
              type="button"
              onClick={() => onNavigate(`/wiki/${art.slug}`)}
              className="group text-left rounded-2xl bg-white border border-stone-200/90 hover:border-violet-300 p-4 sm:p-5 shadow-sm hover:shadow-md transition flex flex-col justify-between gap-3.5 sm:gap-4 focus:outline-none focus:ring-2 focus:ring-violet-400 min-w-0"
            >
              <div className="space-y-2.5 sm:space-y-3 min-w-0">
                <div className="flex items-start justify-between gap-3">
                  <span className="h-10 w-10 sm:h-11 sm:w-11 rounded-2xl bg-amber-50 border border-amber-100 text-xl sm:text-2xl flex items-center justify-center shrink-0">
                    {art.emoji || '📝'}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 justify-end">
                    {art.archived && (
                      <span className="px-2 py-0.5 rounded-full bg-stone-200 text-stone-700 text-[10px] font-semibold">
                        Archived
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 text-[10px] font-mono">
                      v{art.version || 1}
                    </span>
                  </div>
                </div>

                <div className="min-w-0">
                  <h3 className="font-headline text-sm sm:text-base font-bold text-stone-900 group-hover:text-violet-700 transition leading-snug line-clamp-2 break-words">
                    {art.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-stone-600 mt-1 line-clamp-2 leading-relaxed break-words">
                    {art.summary}
                  </p>
                </div>
              </div>

              <div className="pt-2.5 sm:pt-3 border-t border-stone-100 flex flex-wrap items-center justify-between gap-1.5 text-[11px] sm:text-xs text-stone-500">
                <span className="font-medium text-stone-700 truncate max-w-[140px]">
                  By {art.ownerName}
                </span>
                <span className="font-mono text-[10px] sm:text-[11px] truncate">
                  {formatRelativeTime(art.updatedAt)} · {estimateReadingTime(art.content)}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
