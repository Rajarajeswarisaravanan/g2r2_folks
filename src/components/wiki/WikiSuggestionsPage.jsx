import React, { useMemo, useState } from 'react';
import { formatRelativeTime } from '../../lib/wikiService';
import { MaterialIcon } from '../SharedUI';
import WikiDiffViewer from './WikiDiffViewer';

export default function WikiSuggestionsPage({
  articles,
  editRequests,
  currentActor,
  onNavigate,
  onAcceptSuggestion,
  onDeclineSuggestion,
  onWithdrawSuggestion,
}) {
  const isAdmin = currentActor?.role?.toLowerCase() === 'admin';
  const [comments, setComments] = useState({});
  const [celebration, setCelebration] = useState('');
  const [expandedDiffId, setExpandedDiffId] = useState(null);
  const [actionError, setActionError] = useState('');

  const articlesById = useMemo(() => {
    const map = new Map();
    (articles || []).forEach((a) => map.set(a.id, a));
    return map;
  }, [articles]);

  // Inbox: pending suggestions on articles owned by current user
  const inboxRequests = useMemo(() => {
    return (editRequests || []).filter((req) => {
      if (req.status !== 'pending') return false;
      const art = articlesById.get(req.articleId);
      if (!art) return false;
      return art.ownerId === currentActor?.id;
    });
  }, [editRequests, articlesById, currentActor]);

  // My suggestions: all suggestions sent by current user
  const myRequests = useMemo(() => {
    return (editRequests || []).filter((req) => req.requesterId === currentActor?.id);
  }, [editRequests, currentActor]);

  const [activeTab, setActiveTab] = useState(
    inboxRequests.length > 0 ? 'inbox' : 'mine'
  );

  const handleAccept = async (req) => {
    setActionError('');
    const res = await onAcceptSuggestion(req.id, comments[req.id] || '');
    if (!res?.ok) {
      setActionError(res?.error || "You can't accept this suggestion.");
      return;
    }
    setCelebration(`Article updated, thanks ${req.requesterName}!`);
  };

  const handleDecline = async (req) => {
    setActionError('');
    const res = await onDeclineSuggestion(req.id, comments[req.id] || '');
    if (!res?.ok) {
      setActionError(res?.error || "You can't decline this suggestion.");
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6 animate-surface-enter bg-[#FAF8F5] rounded-2xl sm:rounded-3xl p-3.5 sm:p-7 border border-stone-200/80 max-w-full overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={() => onNavigate('/wiki')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-stone-600 hover:text-violet-700 mb-2"
          >
            <MaterialIcon name="arrow_back" className="text-[16px]" />
            Back to Wiki
          </button>
          <h1 className="font-headline text-2xl sm:text-3xl font-extrabold text-stone-900">
            Wiki Suggestions
          </h1>
          <p className="text-sm text-stone-600 mt-0.5">
            Review edits suggested for your articles or check on suggestions you sent.
          </p>
        </div>

        <div className="inline-flex w-full sm:w-auto rounded-xl bg-white border border-stone-200 p-1 gap-1 shadow-sm">
          <button
            type="button"
            onClick={() => setActiveTab('inbox')}
            className={`flex-1 sm:flex-none px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
              activeTab === 'inbox'
                ? 'bg-violet-600 text-white'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Inbox ({inboxRequests.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('mine')}
            className={`flex-1 sm:flex-none px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
              activeTab === 'mine'
                ? 'bg-violet-600 text-white'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            My suggestions ({myRequests.length})
          </button>
        </div>
      </div>

      {celebration && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 px-5 py-3.5 text-sm font-semibold text-emerald-900 flex items-center justify-between gap-2 animate-wiki-celebrate">
          <span>🎉 {celebration}</span>
          <button
            type="button"
            onClick={() => setCelebration('')}
            className="text-xs text-emerald-700 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {actionError && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
          {actionError}
        </div>
      )}

      {/* TAB 1: INBOX (Owner & Admin) */}
      {activeTab === 'inbox' && (
        <div className="space-y-4">
          {inboxRequests.length === 0 ? (
            <div className="rounded-3xl bg-white border border-stone-200 p-12 text-center space-y-2">
              <div className="text-4xl">🕊️</div>
              <p className="text-base font-bold text-stone-900">
                Your suggestion inbox is clear!
              </p>
              <p className="text-sm text-stone-500">
                When someone suggests an improvement to your articles, it will wait here.
              </p>
            </div>
          ) : (
            inboxRequests.map((req) => {
              const art = articlesById.get(req.articleId);
              if (!art) return null;
              const isStale = req.baseVersion < art.version;

              return (
                <div
                  key={req.id}
                  className="rounded-2xl bg-white border border-stone-200 p-5 sm:p-6 shadow-sm space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onNavigate(`/wiki/${art.slug}`)}
                          className="inline-flex items-center gap-1.5 text-sm font-bold text-violet-700 hover:underline"
                        >
                          <span>{art.emoji || '📝'}</span>
                          <span>{art.title}</span>
                        </button>
                        {req.requestType === 'document' && (
                          <span className="px-2 py-0.5 rounded-full bg-violet-100 text-violet-800 text-[11px] font-bold">
                            Document Request
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-stone-600">
                        {req.requestType === 'document' ? 'Requested by' : 'Suggested by'}{' '}
                        <strong>{req.requesterName}</strong> ·{' '}
                        {formatRelativeTime(req.createdAt)}
                        {req.requestType !== 'document' ? ` · base v${req.baseVersion}` : ''}
                      </p>
                      <p className="text-sm text-stone-800 bg-stone-50 rounded-xl px-3 py-2 border border-stone-200">
                        &ldquo;{req.note}&rdquo;
                      </p>
                    </div>
                  </div>

                  {req.requestType === 'document' ? (
                    <div className="rounded-xl bg-stone-50 border border-stone-200 p-3 space-y-1.5">
                      {(req.proposedAttachments || []).map((att, idx) => (
                        <div
                          key={att.id || idx}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="inline-flex items-center gap-2 font-semibold text-stone-800 min-w-0">
                            <MaterialIcon name="description" className="text-[16px] text-violet-700 shrink-0" />
                            <span className="truncate">{att.fileName}</span>
                          </span>
                          <span className="text-[11px] font-mono text-stone-500 shrink-0">
                            {Math.max(1, Math.round((att.fileSize || 1024) / 1024))} KB
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <>
                      {isStale && (
                        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2 text-xs font-medium text-amber-900">
                          ⚠️ This article changed since the suggestion was written (written against v{req.baseVersion}, article is now v{art.version}). Comparing against current text:
                        </div>
                      )}

                      {req.proposedTitle !== art.title && (
                        <div className="text-xs bg-violet-50 border border-violet-200 rounded-xl px-3.5 py-2 text-violet-900">
                          <strong>Proposed title:</strong> {req.proposedTitle}
                        </div>
                      )}

                      <WikiDiffViewer
                        oldText={art.content}
                        newText={req.proposedContent}
                        oldLabel={`Current (v${art.version})`}
                        newLabel={`Suggested by ${req.requesterName}`}
                      />
                    </>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-2 border-t border-stone-100">
                    <input
                      type="text"
                      value={comments[req.id] || ''}
                      onChange={(e) =>
                        setComments((p) => ({ ...p, [req.id]: e.target.value }))
                      }
                      placeholder="Optional comment for contributor..."
                      className="flex-1 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDecline(req)}
                        className="px-3.5 py-2 rounded-xl border border-rose-300 text-rose-700 text-xs font-semibold hover:bg-rose-50"
                      >
                        Decline
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAccept(req)}
                        className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                      >
                        {req.requestType === 'document' ? 'Accept & Store' : 'Accept'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: MY SUGGESTIONS (All users) */}
      {activeTab === 'mine' && (
        <div className="space-y-3">
          {myRequests.length === 0 ? (
            <div className="rounded-3xl bg-white border border-stone-200 p-12 text-center space-y-2">
              <div className="text-4xl">✍️</div>
              <p className="text-base font-bold text-stone-900">
                You haven&apos;t suggested any edits yet
              </p>
              <p className="text-sm text-stone-500">
                Spot something helpful to add while reading an article? Click &ldquo;Suggest an edit&rdquo;.
              </p>
            </div>
          ) : (
            myRequests.map((req) => {
              const art = articlesById.get(req.articleId);
              const badgeStyle =
                req.status === 'accepted'
                  ? 'bg-emerald-100 text-emerald-800'
                  : req.status === 'declined'
                  ? 'bg-rose-100 text-rose-800'
                  : req.status === 'withdrawn'
                  ? 'bg-stone-200 text-stone-700'
                  : 'bg-amber-100 text-amber-800';
              const isDiffOpen = expandedDiffId === req.id;

              return (
                <div
                  key={req.id}
                  className="rounded-2xl bg-white border border-stone-200 p-5 shadow-sm space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {art ? (
                          <button
                            type="button"
                            onClick={() => onNavigate(`/wiki/${art.slug}`)}
                            className="text-sm font-bold text-violet-700 hover:underline inline-flex items-center gap-1"
                          >
                            <span>{art.emoji || '📝'}</span>
                            <span>{art.title}</span>
                          </button>
                        ) : (
                          <span className="text-sm font-bold text-stone-800">
                            {req.proposedTitle}
                          </span>
                        )}
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold capitalize ${badgeStyle}`}
                        >
                          {req.status}
                        </span>
                      </div>

                      <p className="text-xs text-stone-600">
                        Your note: &ldquo;{req.note}&rdquo; ·{' '}
                        {formatRelativeTime(req.createdAt)}
                      </p>

                      {req.reviewerComment && (
                        <p className="text-xs text-stone-800 bg-stone-50 border border-stone-200 rounded-lg px-3 py-1.5 mt-1">
                          <strong>Owner comment:</strong> {req.reviewerComment}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {art && req.requestType !== 'document' && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedDiffId((cur) => (cur === req.id ? null : req.id))
                          }
                          className="px-3 py-1.5 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                        >
                          {isDiffOpen ? 'Hide diff' : 'View diff'}
                        </button>
                      )}
                      {req.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => onWithdrawSuggestion(req.id)}
                          className="px-3 py-1.5 rounded-xl border border-rose-300 text-rose-700 text-xs font-semibold hover:bg-rose-50"
                        >
                          Withdraw
                        </button>
                      )}
                    </div>
                  </div>

                  {isDiffOpen && art && (
                    <WikiDiffViewer
                      oldText={art.content}
                      newText={req.proposedContent}
                      oldLabel={`Current (v${art.version})`}
                      newLabel="Your Suggestion"
                    />
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
