import React, { useMemo, useState } from 'react';
import {
  MAX_ATTACHMENTS_PER_ARTICLE,
  formatFileSize,
  formatRelativeTime,
  getWikiAttachmentDownloadUrl,
  renderSafeMarkdownToHtml,
  validateAttachmentFiles,
} from '../../lib/wikiService';
import { MaterialIcon, ModalWrapper } from '../SharedUI';
import WikiDiffViewer from './WikiDiffViewer';

export default function WikiArticlePage({
  article,
  attachments,
  articleRequests,
  currentActor,
  onNavigate,
  onDirectEdit,
  onToggleArchive,
  onSuggestEdit,
  onWithdrawSuggestion,
  onAcceptSuggestion,
  onDeclineSuggestion,
  onAddAttachments,
  onRemoveAttachment,
  onDownloadAttachment,
}) {
  const [activeTab, setActiveTab] = useState('article'); // 'article' | 'suggestions'

  // Direct Edit state (owner & admin)
  const [directEditOpen, setDirectEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editSummary, setEditSummary] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editPreviewMode, setEditPreviewMode] = useState('write');
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState('');

  // Suggest Edit state (non-owner)
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [sugTitle, setSugTitle] = useState('');
  const [sugContent, setSugContent] = useState('');
  const [sugNote, setSugNote] = useState('');
  const [sugViewMode, setSugViewMode] = useState('write'); // 'write' | 'preview' | 'diff'
  const [sugError, setSugError] = useState('');
  const [sugBusy, setSugBusy] = useState(false);

  // Suggestions review comments & celebration state
  const [reviewComments, setReviewComments] = useState({});
  const [celebrateMsg, setCelebrateMsg] = useState('');

  // Attachment busy/error/viewer
  const [attBusy, setAttBusy] = useState(false);
  const [attError, setAttError] = useState('');
  const [attNotice, setAttNotice] = useState('');
  const [viewedAttachment, setViewedAttachment] = useState(null);
  const [viewerLoading, setViewerLoading] = useState(false);

  const isAdmin = currentActor?.role?.toLowerCase() === 'admin';
  const isOwner = Boolean(article && currentActor && article.ownerId === currentActor.id);
  const canManage = isOwner || isAdmin;

  const renderedHtml = useMemo(
    () => renderSafeMarkdownToHtml(article?.content || ''),
    [article?.content]
  );

  const myPendingRequest = useMemo(
    () =>
      (articleRequests || []).find(
        (r) =>
          r.requesterId === currentActor?.id &&
          r.status === 'pending' &&
          r.requestType !== 'document'
      ) || null,
    [articleRequests, currentActor]
  );

  const pendingInboxForArticle = useMemo(
    () => (articleRequests || []).filter((r) => r.status === 'pending'),
    [articleRequests]
  );

  if (!article) {
    return (
      <div className="rounded-3xl bg-[#FAF8F5] border border-stone-200 p-10 text-center space-y-3">
        <div className="text-4xl">🔍</div>
        <h2 className="font-headline text-xl font-bold text-stone-900">
          Article not found
        </h2>
        <p className="text-sm text-stone-600">
          This article may have been archived or moved.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/wiki')}
          className="px-4 py-2 rounded-xl bg-violet-600 text-white text-xs font-semibold"
        >
          Back to Wiki
        </button>
      </div>
    );
  }

  if (article.archived && !canManage) {
    return (
      <div className="rounded-3xl bg-[#FAF8F5] border border-stone-200 p-10 text-center space-y-3">
        <div className="text-4xl">📦</div>
        <h2 className="font-headline text-xl font-bold text-stone-900">
          This article has been archived
        </h2>
        <p className="text-sm text-stone-600">
          Only the article owner or an Admin can view archived articles.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/wiki')}
          className="px-4 py-2 rounded-xl bg-violet-600 text-white text-xs font-semibold"
        >
          Back to Wiki
        </button>
      </div>
    );
  }

  const openDirectEdit = () => {
    setEditTitle(article.title);
    setEditSummary(article.summary || '');
    setEditContent(article.content);
    setEditNote('');
    setEditPreviewMode('write');
    setEditError('');
    setDirectEditOpen(true);
  };

  const handleDirectEditSubmit = async (e) => {
    e.preventDefault();
    if (editBusy) return;
    setEditError('');
    if (!editTitle.trim() || !editContent.trim()) {
      setEditError('Title and content are required.');
      return;
    }
    setEditBusy(true);
    try {
      const res = await onDirectEdit({
        articleId: article.id,
        title: editTitle.trim(),
        summary: editSummary.trim(),
        content: editContent.trim(),
        note: editNote.trim() || 'Direct update',
      });
      if (!res?.ok) {
        setEditError(res?.error || 'Could not save edit.');
        return;
      }
      setDirectEditOpen(false);
    } finally {
      setEditBusy(false);
    }
  };

  const openSuggestEdit = () => {
    setSugTitle(article.title);
    setSugContent(article.content);
    setSugNote('');
    setSugViewMode('write');
    setSugError('');
    setSuggestOpen(true);
  };

  const handleSuggestSubmit = async (e) => {
    e.preventDefault();
    if (sugBusy) return;
    setSugError('');
    if (!sugNote.trim()) {
      setSugError('Please answer: "What did you change and why?"');
      return;
    }
    if (!sugTitle.trim() || !sugContent.trim()) {
      setSugError('Title and content cannot be empty.');
      return;
    }
    setSugBusy(true);
    try {
      const res = await onSuggestEdit({
        articleId: article.id,
        baseVersion: article.version,
        proposedTitle: sugTitle.trim(),
        proposedContent: sugContent.trim(),
        note: sugNote.trim(),
      });
      if (!res?.ok) {
        setSugError(res?.error || 'Could not send suggestion.');
        return;
      }
      setSuggestOpen(false);
    } finally {
      setSugBusy(false);
    }
  };

  const openAttachmentViewer = async (att) => {
    setViewerLoading(true);
    let url = att.dataUrl || '';
    let textContent = att.previewText || '';
    try {
      if (!url && att.storagePath) {
        url = (await getWikiAttachmentDownloadUrl(att)) || '';
      }
      if (!textContent && url && (att.mimeType?.startsWith('text/') || /\.(txt|csv|md|json)$/i.test(att.fileName || ''))) {
        if (url.startsWith('data:text/')) {
          const commaIdx = url.indexOf(',');
          if (commaIdx !== -1) {
            const header = url.slice(0, commaIdx);
            const raw = url.slice(commaIdx + 1);
            textContent = header.includes(';base64') ? atob(raw) : decodeURIComponent(raw);
          }
        } else if (url.startsWith('http')) {
          const res = await fetch(url);
          if (res.ok) textContent = await res.text();
        }
      }
    } catch {
      // fall back to basic file details
    } finally {
      setViewerLoading(false);
      setViewedAttachment({ ...att, resolvedUrl: url, resolvedText: textContent });
    }
  };

  const handleAttachmentUpload = async (e) => {
    const fileList = e.target.files;
    if (!fileList?.length) return;
    setAttError('');
    setAttNotice('');
    const check = validateAttachmentFiles(fileList, (attachments || []).length);
    if (!check.ok) {
      setAttError(check.error);
      e.target.value = '';
      return;
    }
    setAttBusy(true);
    try {
      const res = await onAddAttachments(article.id, check.files);
      if (!res?.ok) {
        setAttError(res?.error || 'Could not upload document.');
      } else if (res?.pendingApproval) {
        setAttNotice(
          `Request sent to ${article.ownerName}. The document will appear here once approved.`
        );
      }
    } finally {
      setAttBusy(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6 animate-surface-enter bg-[#FAF8F5] rounded-2xl sm:rounded-3xl p-3.5 sm:p-7 border border-stone-200/80 max-w-full overflow-hidden">
      {/* Top Breadcrumb + Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex items-center gap-2 text-xs text-stone-600">
          <button
            type="button"
            onClick={() => onNavigate('/wiki')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-stone-200 font-semibold text-stone-700 hover:text-violet-700"
          >
            <MaterialIcon name="arrow_back" className="text-[15px]" />
            Back to Wiki
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {!isOwner && !article.archived && (
            myPendingRequest ? (
              <div className="inline-flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs max-w-full">
                <span className="font-semibold text-amber-900">
                  Your suggestion is pending
                </span>
                <button
                  type="button"
                  onClick={() => onWithdrawSuggestion(myPendingRequest.id)}
                  className="font-bold text-rose-700 hover:underline"
                >
                  Withdraw
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={openSuggestEdit}
                className="flex-1 sm:flex-none justify-center inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold shadow-sm transition"
              >
                <MaterialIcon name="edit_note" className="text-[17px]" />
                Suggest an edit
              </button>
            )
          )}

          {isOwner && (
            <button
              type="button"
              onClick={openDirectEdit}
              className="flex-1 sm:flex-none justify-center inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold shadow-sm transition"
            >
              <MaterialIcon name="edit" className="text-[16px]" />
              Edit
            </button>
          )}

          {canManage && (
            <button
              type="button"
              onClick={() => onToggleArchive(article.id, !article.archived)}
              className="flex-1 sm:flex-none justify-center inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-stone-200 text-stone-700 hover:border-stone-400 text-xs font-semibold transition"
            >
              <MaterialIcon name={article.archived ? 'unarchive' : 'archive'} className="text-[16px]" />
              {article.archived ? 'Restore' : 'Archive'}
            </button>
          )}
        </div>
      </div>

      {/* Article Header */}
      <header className="rounded-2xl sm:rounded-3xl bg-white border border-stone-200 p-4 sm:p-8 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-2xl sm:text-3xl">{article.emoji || '📝'}</span>
          {article.archived && (
            <span className="px-2.5 py-0.5 rounded-full bg-stone-200 text-stone-800 text-xs font-semibold">
              Archived
            </span>
          )}
          <span className="px-2.5 py-0.5 rounded-full bg-stone-100 text-stone-600 text-xs font-medium">
            {isOwner ? 'By You' : `By ${article.ownerName}`}
          </span>
        </div>

        <h1 className="font-headline text-xl sm:text-4xl font-extrabold text-stone-900 leading-tight break-words">
          {article.title}
        </h1>

        <p className="text-sm text-stone-600">
          Know something we don&apos;t?{' '}
          {!isOwner && !article.archived ? (
            <button
              type="button"
              onClick={() => {
                if (myPendingRequest) {
                  onNavigate('/wiki/suggestions');
                } else {
                  openSuggestEdit();
                }
              }}
              className="font-semibold text-violet-700 hover:underline"
            >
              {myPendingRequest ? 'View your pending suggestion.' : 'Suggest an edit.'}
            </button>
          ) : (
            <span className="text-stone-500">Teammates can suggest improvements anytime.</span>
          )}
        </p>

        {/* Tabs: Article | Suggestions (Owner only) */}
        {isOwner && (
          <div className="pt-3 border-t border-stone-100 flex flex-wrap gap-2">
            {[
              { id: 'article', label: 'Article' },
              { id: 'suggestions', label: `Suggestions (${pendingInboxForArticle.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
                  activeTab === tab.id
                    ? 'bg-violet-600 text-white shadow-sm'
                    : 'bg-stone-100 text-stone-600 hover:text-stone-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
      </header>

      {celebrateMsg && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900 flex items-center justify-between gap-2 animate-wiki-celebrate">
          <span>🎉 {celebrateMsg}</span>
          <button
            type="button"
            onClick={() => setCelebrateMsg('')}
            className="text-xs text-emerald-700 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1: ARTICLE READING LAYOUT */}
      {activeTab === 'article' && (
        <div className="min-w-0 rounded-2xl sm:rounded-3xl bg-white border border-stone-200 p-4 sm:p-9 shadow-sm">
          <div
            className="wiki-prose mx-auto"
            dangerouslySetInnerHTML={{ __html: renderedHtml }}
          />

          {/* Documents section at the end of the wiki detail box container */}
          <div className="mt-8 pt-6 border-t border-stone-100 max-w-[720px] mx-auto space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MaterialIcon name="attach_file" className="text-[17px] text-stone-500" />
                <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
                  Documents ({(attachments || []).length})
                </span>
              </div>
              {!article.archived && (attachments || []).length < MAX_ATTACHMENTS_PER_ARTICLE && (
                <label className="cursor-pointer inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-violet-50 text-violet-700 font-semibold hover:bg-violet-100 transition">
                  <MaterialIcon name="upload_file" className="text-[15px]" />
                  <span>{attBusy ? 'Sending...' : '+ Add document'}</span>
                  <input
                    type="file"
                    multiple
                    disabled={attBusy}
                    accept=".pdf,.docx,.pptx,.png,.jpg,.jpeg,.webp,.txt"
                    onChange={handleAttachmentUpload}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            {!isOwner && !article.archived && (
              <p className="text-[11px] text-stone-400">
                Adding a document sends a notification to {article.ownerName} for approval before storing.
              </p>
            )}

            {attError && (
              <p className="text-[11px] font-medium text-rose-700 bg-rose-50 rounded-lg px-2.5 py-1.5">
                {attError}
              </p>
            )}
            {attNotice && (
              <p className="text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                {attNotice}
              </p>
            )}

            {(!attachments || attachments.length === 0) ? (
              <p className="text-stone-400">No documents attached yet.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {attachments.map((att) => (
                  <button
                    key={att.id}
                    type="button"
                    onClick={() => openAttachmentViewer(att)}
                    className="w-full sm:w-auto inline-flex items-center justify-between sm:justify-start gap-2 px-3 py-2 rounded-xl border border-stone-200 bg-[#FAF8F5] hover:border-violet-300 hover:bg-violet-50/60 text-left transition max-w-full min-w-0"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <MaterialIcon name="description" className="text-[17px] text-violet-700 shrink-0" />
                      <span className="font-semibold text-stone-800 truncate">
                        {att.fileName}
                      </span>
                    </span>
                    <span className="text-[11px] text-stone-500 font-mono shrink-0">
                      {formatFileSize(att.fileSize)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: SUGGESTIONS TAB (Owner Only) */}
      {activeTab === 'suggestions' && isOwner && (
        <div className="space-y-4">
          {pendingInboxForArticle.length === 0 ? (
            <div className="rounded-2xl bg-white border border-stone-200 p-10 text-center space-y-2">
              <div className="text-3xl">✨</div>
              <p className="text-sm font-bold text-stone-800">
                No pending edit suggestions for this article
              </p>
              <p className="text-xs text-stone-500">
                When teammates suggest improvements, they&apos;ll appear right here.
              </p>
            </div>
          ) : (
            pendingInboxForArticle.map((req) => {
              const isStale = req.baseVersion < article.version;
              return (
                <div
                  key={req.id}
                  className="rounded-2xl bg-white border border-stone-200 p-5 shadow-sm space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        {req.requestType === 'document' && (
                          <span className="px-2 py-0.5 rounded-full bg-violet-100 text-violet-800 text-[11px] font-bold">
                            Document Request
                          </span>
                        )}
                        <p className="text-sm font-bold text-stone-900">
                          {req.requestType === 'document' ? 'Requested by' : 'Suggested by'}{' '}
                          {req.requesterName}{' '}
                          <span className="text-xs font-normal text-stone-500">
                            · {formatRelativeTime(req.createdAt)}
                            {req.requestType !== 'document' ? ` · base v${req.baseVersion}` : ''}
                          </span>
                        </p>
                      </div>
                      <p className="text-xs text-stone-700 mt-1 italic">
                        &ldquo;{req.note}&rdquo;
                      </p>
                    </div>
                  </div>

                  {req.requestType === 'document' ? (
                    <div className="space-y-2 rounded-xl bg-stone-50 border border-stone-200 p-3">
                      {(req.proposedAttachments || []).map((att, idx) => (
                        <div
                          key={att.id || idx}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <button
                            type="button"
                            onClick={() => openAttachmentViewer({ ...att, isPendingPreview: true })}
                            className="inline-flex items-center gap-2 font-semibold text-violet-700 hover:underline min-w-0"
                          >
                            <MaterialIcon name="description" className="text-[16px] shrink-0" />
                            <span className="truncate">{att.fileName}</span>
                          </button>
                          <span className="text-[11px] font-mono text-stone-500 shrink-0">
                            {formatFileSize(att.fileSize)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <>
                      {isStale && (
                        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2 text-xs font-medium text-amber-900">
                          ⚠️ This article changed since the suggestion was written (base v{req.baseVersion}, current v{article.version}). Diff below compares against the current text.
                        </div>
                      )}

                      {req.proposedTitle !== article.title && (
                        <div className="text-xs bg-stone-50 border border-stone-200 rounded-xl px-3.5 py-2">
                          <span className="font-semibold text-stone-500">Proposed title: </span>
                          <span className="font-bold text-stone-900">{req.proposedTitle}</span>
                        </div>
                      )}

                      <WikiDiffViewer
                        oldText={article.content}
                        newText={req.proposedContent}
                        oldLabel={`Current (v${article.version})`}
                        newLabel={`Suggested by ${req.requesterName}`}
                      />
                    </>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-2 border-t border-stone-100">
                    <input
                      type="text"
                      value={reviewComments[req.id] || ''}
                      onChange={(e) =>
                        setReviewComments((p) => ({ ...p, [req.id]: e.target.value }))
                      }
                      placeholder="Optional comment for the contributor..."
                      className="flex-1 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onDeclineSuggestion(req.id, reviewComments[req.id] || '')
                        }
                        className="px-3.5 py-2 rounded-xl border border-rose-300 text-rose-700 text-xs font-semibold hover:bg-rose-50"
                      >
                        Decline
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await onAcceptSuggestion(
                            req.id,
                            reviewComments[req.id] || ''
                          );
                          if (res?.ok) {
                            setCelebrateMsg(`Article updated, thanks ${req.requesterName}!`);
                            setActiveTab('article');
                          }
                        }}
                        className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                      >
                        {req.requestType === 'document' ? 'Accept & Store' : 'Accept & Publish'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* DIRECT EDIT MODAL (Owner & Admin) */}
      <ModalWrapper
        open={directEditOpen}
        onClose={() => setDirectEditOpen(false)}
        title="Edit Article"
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleDirectEditSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">Title *</label>
            <input
              type="text"
              required
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm font-semibold"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">Summary</label>
            <input
              type="text"
              value={editSummary}
              onChange={(e) => setEditSummary(e.target.value)}
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="rounded-xl border border-stone-200 overflow-hidden">
            <div className="px-3 py-2 bg-stone-50 border-b border-stone-200 flex items-center justify-between text-xs">
              <span className="font-bold text-stone-700">Markdown Content *</span>
              <div className="inline-flex gap-1">
                {['write', 'preview'].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setEditPreviewMode(m)}
                    className={`px-2.5 py-1 rounded font-semibold capitalize ${
                      editPreviewMode === m ? 'bg-violet-600 text-white' : 'text-stone-600'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
            {editPreviewMode === 'write' ? (
              <textarea
                rows={10}
                required
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                className="w-full p-3 text-sm font-mono focus:outline-none"
              />
            ) : (
              <div
                className="p-4 wiki-prose max-h-80 overflow-y-auto"
                dangerouslySetInnerHTML={{
                  __html: renderSafeMarkdownToHtml(editContent),
                }}
              />
            )}
          </div>
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">
              Edit Note (optional)
            </label>
            <input
              type="text"
              value={editNote}
              onChange={(e) => setEditNote(e.target.value)}
              placeholder="e.g., Added troubleshooting steps"
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
          </div>
          {editError && (
            <p className="text-xs font-semibold text-rose-700 bg-rose-50 rounded-lg px-3 py-2">
              {editError}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setDirectEditOpen(false)}
              className="px-4 py-2 rounded-xl border border-stone-200 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={editBusy}
              className="px-4 py-2 rounded-xl bg-violet-600 text-white text-xs font-semibold disabled:opacity-50"
            >
              {editBusy ? 'Saving...' : `Save v${article.version + 1}`}
            </button>
          </div>
        </form>
      </ModalWrapper>

      {/* SUGGEST AN EDIT MODAL */}
      <ModalWrapper
        open={suggestOpen}
        onClose={() => setSuggestOpen(false)}
        title="Suggest an edit"
        subtitle={`Sent to ${article.ownerName} (based on v${article.version})`}
        maxWidth="max-w-4xl"
      >
        <form onSubmit={handleSuggestSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">
              Article Title *
            </label>
            <input
              type="text"
              required
              value={sugTitle}
              onChange={(e) => setSugTitle(e.target.value)}
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm font-semibold"
            />
          </div>

          <div className="rounded-xl border border-stone-200 overflow-hidden">
            <div className="px-3 py-2 bg-stone-50 border-b border-stone-200 flex items-center justify-between text-xs">
              <span className="font-bold text-stone-700">Proposed Content *</span>
              <div className="inline-flex gap-1">
                {[
                  { id: 'write', label: 'Write' },
                  { id: 'preview', label: 'Preview' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSugViewMode(t.id)}
                    className={`px-2.5 py-1 rounded font-semibold ${
                      sugViewMode === t.id ? 'bg-violet-600 text-white' : 'text-stone-600'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {sugViewMode === 'write' && (
              <textarea
                rows={10}
                required
                value={sugContent}
                onChange={(e) => setSugContent(e.target.value)}
                className="w-full p-3 text-sm font-mono focus:outline-none"
              />
            )}
            {sugViewMode === 'preview' && (
              <div
                className="p-4 wiki-prose max-h-80 overflow-y-auto"
                dangerouslySetInnerHTML={{
                  __html: renderSafeMarkdownToHtml(sugContent),
                }}
              />
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">
              What did you change and why? *
            </label>
            <input
              type="text"
              required
              value={sugNote}
              onChange={(e) => setSugNote(e.target.value)}
              placeholder="Explain what improved or was corrected..."
              className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
          </div>

          {sugError && (
            <p className="text-xs font-semibold text-rose-700 bg-rose-50 rounded-lg px-3 py-2">
              {sugError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSuggestOpen(false)}
              className="px-4 py-2 rounded-xl border border-stone-200 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sugBusy}
              className="px-4 py-2 rounded-xl bg-violet-600 text-white text-xs font-semibold disabled:opacity-50"
            >
              {sugBusy ? 'Sending...' : 'Send Suggestion'}
            </button>
          </div>
        </form>
      </ModalWrapper>

      {/* DOCUMENT DISPLAY & DOWNLOAD MODAL */}
      <ModalWrapper
        open={Boolean(viewedAttachment)}
        onClose={() => setViewedAttachment(null)}
        title={viewedAttachment?.fileName || 'Document'}
        subtitle={
          viewedAttachment
            ? `${formatFileSize(viewedAttachment.fileSize)} · ${
                viewedAttachment.mimeType || 'Document'
              }`
            : ''
        }
        maxWidth="max-w-2xl"
      >
        {viewedAttachment && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-200">
              <span className="text-xs text-stone-500">
                Document preview
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onDownloadAttachment(viewedAttachment)}
                  aria-label="Download document"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold shadow-sm transition"
                >
                  <MaterialIcon name="download" className="text-[18px]" />
                  <span>Download</span>
                </button>
                {isOwner && !viewedAttachment.isPendingPreview && (
                  <button
                    type="button"
                    onClick={() => {
                      onRemoveAttachment(viewedAttachment);
                      setViewedAttachment(null);
                    }}
                    aria-label={`Remove ${viewedAttachment.fileName}`}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold"
                  >
                    <MaterialIcon name="delete" className="text-[16px]" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
            </div>

            {viewerLoading ? (
              <div className="py-10 text-center text-xs text-stone-500">
                Loading document preview...
              </div>
            ) : viewedAttachment.mimeType?.startsWith('image/') && viewedAttachment.resolvedUrl ? (
              <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 flex justify-center">
                <img
                  src={viewedAttachment.resolvedUrl}
                  alt={viewedAttachment.fileName}
                  className="max-h-[420px] rounded-lg object-contain"
                />
              </div>
            ) : viewedAttachment.mimeType === 'application/pdf' && viewedAttachment.resolvedUrl ? (
              <iframe
                title={viewedAttachment.fileName}
                src={viewedAttachment.resolvedUrl}
                className="w-full h-[420px] rounded-xl border border-stone-200 bg-white"
              />
            ) : viewedAttachment.resolvedText ? (
              <pre className="rounded-xl bg-stone-50 border border-stone-200 p-4 text-xs sm:text-sm font-mono text-stone-800 whitespace-pre-wrap max-h-96 overflow-y-auto">
                {viewedAttachment.resolvedText}
              </pre>
            ) : (
              <div className="rounded-xl border border-stone-200 bg-stone-50 p-6 text-center space-y-2">
                <MaterialIcon name="description" className="text-[36px] text-violet-600" />
                <p className="text-sm font-semibold text-stone-800">
                  {viewedAttachment.fileName}
                </p>
                <p className="text-xs text-stone-500">
                  Inline preview is unavailable for this format. Click the download icon above to save or open it.
                </p>
              </div>
            )}
          </div>
        )}
      </ModalWrapper>
    </div>
  );
}
