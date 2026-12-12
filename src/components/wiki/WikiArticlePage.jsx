import React, { useMemo, useState } from 'react';
import {
  ALLOWED_ATTACHMENT_EXTS,
  MAX_ATTACHMENTS_PER_ARTICLE,
  estimateReadingTime,
  extractHeadings,
  formatFileSize,
  formatRelativeTime,
  getInitialsFromName,
  renderSafeMarkdownToHtml,
  validateAttachmentFiles,
} from '../../lib/wikiService';
import { MaterialIcon, ModalWrapper } from '../SharedUI';
import WikiDiffViewer from './WikiDiffViewer';

export default function WikiArticlePage({
  article,
  versions,
  attachments,
  articleRequests,
  teams,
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
  const [activeTab, setActiveTab] = useState('article'); // 'article' | 'history' | 'suggestions'
  const [mobileTocOpen, setMobileTocOpen] = useState(false);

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

  // History viewer state
  const [selectedVersionNum, setSelectedVersionNum] = useState(null);

  // Suggestions review comments & celebration state
  const [reviewComments, setReviewComments] = useState({});
  const [celebrateMsg, setCelebrateMsg] = useState('');

  // Attachment busy/error
  const [attBusy, setAttBusy] = useState(false);
  const [attError, setAttError] = useState('');

  const isAdmin = currentActor?.role?.toLowerCase() === 'admin';
  const isOwner = Boolean(article && currentActor && article.ownerId === currentActor.id);
  const canManage = isOwner || isAdmin;

  const headings = useMemo(
    () => extractHeadings(article?.content || ''),
    [article?.content]
  );
  const renderedHtml = useMemo(
    () => renderSafeMarkdownToHtml(article?.content || ''),
    [article?.content]
  );

  const originTeam = useMemo(
    () => (teams || []).find((t) => t.id === article?.originGroupId) || null,
    [teams, article?.originGroupId]
  );

  const sortedVersions = useMemo(
    () =>
      [...(versions || [])].sort((a, b) => (b.version || 0) - (a.version || 0)),
    [versions]
  );

  const activeVersion = useMemo(() => {
    if (sortedVersions.length === 0) return null;
    if (selectedVersionNum != null) {
      return sortedVersions.find((v) => v.version === selectedVersionNum) || sortedVersions[0];
    }
    return sortedVersions[0];
  }, [sortedVersions, selectedVersionNum]);

  const previousVersionForActive = useMemo(() => {
    if (!activeVersion) return null;
    return sortedVersions.find((v) => v.version === activeVersion.version - 1) || null;
  }, [sortedVersions, activeVersion]);

  const myPendingRequest = useMemo(
    () =>
      (articleRequests || []).find(
        (r) => r.requesterId === currentActor?.id && r.status === 'pending'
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

  const handleAttachmentUpload = async (e) => {
    const fileList = e.target.files;
    if (!fileList?.length) return;
    setAttError('');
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
      }
    } finally {
      setAttBusy(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6 animate-surface-enter bg-[#FAF8F5] rounded-3xl p-4 sm:p-7 border border-stone-200/80">
      {/* Top Breadcrumb + Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-stone-600">
          <button
            type="button"
            onClick={() => onNavigate('/wiki')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-stone-200 font-semibold text-stone-700 hover:text-violet-700"
          >
            <MaterialIcon name="arrow_back" className="text-[15px]" />
            Wiki
          </button>
          <span>/</span>
          <span className="font-semibold text-violet-700">
            {article.category || 'General'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isOwner && !article.archived && (
            myPendingRequest ? (
              <div className="inline-flex items-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs">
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
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold shadow-sm transition"
              >
                <MaterialIcon name="edit_note" className="text-[17px]" />
                Suggest an edit
              </button>
            )
          )}

          {canManage && (
            <>
              <button
                type="button"
                onClick={openDirectEdit}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold shadow-sm transition"
              >
                <MaterialIcon name="edit" className="text-[16px]" />
                Edit
              </button>
              <button
                type="button"
                onClick={() => onToggleArchive(article.id, !article.archived)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-stone-200 text-stone-700 hover:border-stone-400 text-xs font-semibold transition"
              >
                <MaterialIcon name={article.archived ? 'unarchive' : 'archive'} className="text-[16px]" />
                {article.archived ? 'Restore' : 'Archive'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Article Header */}
      <header className="rounded-3xl bg-white border border-stone-200 p-6 sm:p-8 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-3xl">{article.emoji || '📝'}</span>
          {article.archived && (
            <span className="px-2.5 py-0.5 rounded-full bg-stone-200 text-stone-800 text-xs font-semibold">
              Archived
            </span>
          )}
          <span className="px-2.5 py-0.5 rounded-full bg-violet-50 text-violet-700 text-xs font-semibold">
            {article.category || 'General'}
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-stone-100 text-stone-600 text-xs font-mono">
            v{article.version} · {estimateReadingTime(article.content)}
          </span>
        </div>

        <h1 className="font-headline text-2xl sm:text-4xl font-extrabold text-stone-900 leading-tight">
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

        {/* Tabs: Article | History | Suggestions (Owner & Admin only) */}
        <div className="pt-3 border-t border-stone-100 flex flex-wrap gap-2">
          {[
            { id: 'article', label: 'Article', show: true },
            { id: 'history', label: `History (${sortedVersions.length})`, show: true },
            {
              id: 'suggestions',
              label: `Suggestions (${pendingInboxForArticle.length})`,
              show: canManage,
            },
          ]
            .filter((t) => t.show)
            .map((tab) => (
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
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Mobile Collapsible TOC */}
          {headings.length > 0 && (
            <div className="lg:hidden rounded-2xl bg-white border border-stone-200 p-4 shadow-sm">
              <button
                type="button"
                onClick={() => setMobileTocOpen((o) => !o)}
                className="w-full flex items-center justify-between text-xs font-bold uppercase tracking-wider text-stone-700"
              >
                <span>On this page ({headings.length})</span>
                <MaterialIcon name={mobileTocOpen ? 'expand_less' : 'expand_more'} />
              </button>
              {mobileTocOpen && (
                <ul className="mt-3 space-y-1.5 text-sm border-t border-stone-100 pt-2.5">
                  {headings.map((h) => (
                    <li
                      key={h.id}
                      style={{ paddingLeft: `${(h.level - 1) * 12}px` }}
                    >
                      <a
                        href={`#${h.id}`}
                        onClick={() => setMobileTocOpen(false)}
                        className="text-stone-600 hover:text-violet-700 block py-0.5"
                      >
                        {h.text}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Main Reading Column (max ~720px, 17-18px, 1.7 line-height) */}
          <div className="lg:col-span-8 rounded-3xl bg-white border border-stone-200 p-6 sm:p-9 shadow-sm">
            <div
              className="wiki-prose mx-auto"
              dangerouslySetInnerHTML={{ __html: renderedHtml }}
            />
          </div>

          {/* Right Rail: Sticky "On this page", "At a glance", and "Attachments" */}
          <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-6">
            {headings.length > 0 && (
              <div className="hidden lg:block rounded-2xl bg-white border border-stone-200 p-5 shadow-sm space-y-2.5">
                <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500">
                  On this page
                </h2>
                <ul className="space-y-1.5 text-sm">
                  {headings.map((h) => (
                    <li
                      key={h.id}
                      style={{ paddingLeft: `${(h.level - 1) * 12}px` }}
                    >
                      <a
                        href={`#${h.id}`}
                        className="text-stone-600 hover:text-violet-700 transition block py-0.5"
                      >
                        {h.text}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* At a glance card */}
            <div className="rounded-2xl bg-white border border-stone-200 p-5 shadow-sm space-y-3 text-xs">
              <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500">
                At a glance
              </h2>
              <dl className="space-y-2.5">
                <div className="flex justify-between gap-2">
                  <dt className="text-stone-500">Owner</dt>
                  <dd className="font-semibold text-stone-900 text-right">
                    {article.ownerName}
                  </dd>
                </div>
                {originTeam && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-stone-500">Team of origin</dt>
                    <dd className="font-semibold text-violet-700 text-right">
                      {originTeam.name}
                    </dd>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <dt className="text-stone-500">Version</dt>
                  <dd className="font-mono font-semibold text-stone-900">
                    v{article.version}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-stone-500">Last updated</dt>
                  <dd className="text-stone-700">
                    {formatRelativeTime(article.updatedAt)}
                  </dd>
                </div>
              </dl>

              {(article.tags || []).length > 0 && (
                <div className="pt-2 border-t border-stone-100">
                  <span className="text-stone-500 block mb-1.5">Tags</span>
                  <div className="flex flex-wrap gap-1.5">
                    {article.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 font-medium text-[11px]"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {(article.contributors || []).length > 0 && (
                <div className="pt-2 border-t border-stone-100">
                  <span className="text-stone-500 block mb-1.5">Contributors</span>
                  <div className="flex flex-wrap gap-1.5">
                    {article.contributors.map((c, idx) => (
                      <span
                        key={`${c.id || c.name}-${idx}`}
                        className="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-0.5 rounded-full bg-violet-50 text-violet-800 font-medium text-[11px]"
                      >
                        <span className="h-4 w-4 rounded-full bg-violet-600 text-white text-[9px] font-bold flex items-center justify-center">
                          {getInitialsFromName(c.name)}
                        </span>
                        {c.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Attachments card */}
            <div className="rounded-2xl bg-white border border-stone-200 p-5 shadow-sm space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500">
                  Attachments ({(attachments || []).length})
                </h2>
                {canManage && (attachments || []).length < MAX_ATTACHMENTS_PER_ARTICLE && (
                  <label className="cursor-pointer text-violet-700 font-semibold hover:underline">
                    {attBusy ? 'Uploading...' : '+ Add file'}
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

              {attError && (
                <p className="text-[11px] font-medium text-rose-700 bg-rose-50 rounded-lg px-2.5 py-1.5">
                  {attError}
                </p>
              )}

              {(!attachments || attachments.length === 0) ? (
                <p className="text-stone-500">No documents attached yet.</p>
              ) : (
                <ul className="space-y-2">
                  {attachments.map((att) => (
                    <li
                      key={att.id}
                      className="rounded-xl border border-stone-200 bg-[#FAF8F5] p-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-stone-800 truncate">
                          {att.fileName}
                        </p>
                        <p className="text-[11px] text-stone-500 font-mono">
                          {formatFileSize(att.fileSize)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onDownloadAttachment(att)}
                          className="px-2.5 py-1 rounded-lg bg-violet-600 text-white font-semibold hover:bg-violet-700"
                        >
                          Download
                        </button>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => onRemoveAttachment(att)}
                            className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                            aria-label={`Remove ${att.fileName}`}
                          >
                            <MaterialIcon name="delete" className="text-[16px]" />
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {canManage && (
                <p className="text-[11px] text-stone-400">
                  {ALLOWED_ATTACHMENT_EXTS.join(', ')} · Max 10 MB · Up to {MAX_ATTACHMENTS_PER_ARTICLE} files
                </p>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* TAB 2: HISTORY TAB (Immutable versions + diff) */}
      {activeTab === 'history' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-4 rounded-2xl bg-white border border-stone-200 overflow-hidden shadow-sm">
            <div className="px-4 py-3 border-b border-stone-200 bg-stone-50">
              <h2 className="text-xs font-bold uppercase tracking-wider text-stone-600">
                Version History (Immutable)
              </h2>
            </div>
            <div className="divide-y divide-stone-100 max-h-[520px] overflow-y-auto">
              {sortedVersions.map((ver) => {
                const isSelected = activeVersion?.version === ver.version;
                return (
                  <button
                    key={ver.id}
                    type="button"
                    onClick={() => setSelectedVersionNum(ver.version)}
                    className={`w-full text-left px-4 py-3 transition border-l-4 ${
                      isSelected
                        ? 'bg-violet-50 border-l-violet-600'
                        : 'bg-white hover:bg-stone-50 border-l-transparent'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-stone-100 font-mono text-xs font-bold text-stone-800">
                        v{ver.version}
                      </span>
                      <span className="text-[11px] text-stone-500">
                        {formatRelativeTime(ver.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-stone-800 mt-1.5">
                      Edited by {ver.editorName}
                    </p>
                    <p className="text-xs text-stone-500 mt-0.5 line-clamp-2">
                      {ver.note || 'Snapshot'}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-8 space-y-5">
            {activeVersion && (
              <>
                <div className="rounded-2xl bg-white border border-stone-200 p-5 shadow-sm space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-headline text-base font-bold text-stone-900">
                        Diff: v{activeVersion.version}
                        {previousVersionForActive
                          ? ` vs v${previousVersionForActive.version}`
                          : ' (Initial version)'}
                      </h3>
                      <p className="text-xs text-stone-500">
                        {activeVersion.editorName} · {activeVersion.note}
                      </p>
                    </div>
                  </div>
                  <WikiDiffViewer
                    oldText={previousVersionForActive?.content || ''}
                    newText={activeVersion.content}
                    oldLabel={
                      previousVersionForActive ? `v${previousVersionForActive.version}` : 'Empty'
                    }
                    newLabel={`v${activeVersion.version}`}
                  />
                </div>

                <div className="rounded-2xl bg-white border border-stone-200 p-6 shadow-sm space-y-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-stone-500 block">
                    Read-only snapshot · v{activeVersion.version}
                  </span>
                  <h4 className="font-headline text-xl font-bold text-stone-900">
                    {activeVersion.title}
                  </h4>
                  <div
                    className="wiki-prose"
                    dangerouslySetInnerHTML={{
                      __html: renderSafeMarkdownToHtml(activeVersion.content),
                    }}
                  />
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SUGGESTIONS TAB (Owner & Admin Only) */}
      {activeTab === 'suggestions' && canManage && (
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
                      <p className="text-sm font-bold text-stone-900">
                        Suggested by {req.requesterName}{' '}
                        <span className="text-xs font-normal text-stone-500">
                          · {formatRelativeTime(req.createdAt)} · base v{req.baseVersion}
                        </span>
                      </p>
                      <p className="text-xs text-stone-700 mt-1 italic">
                        &ldquo;{req.note}&rdquo;
                      </p>
                    </div>
                  </div>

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
                        Accept &amp; Publish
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
        subtitle={`Creates version ${article.version + 1} in article history`}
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
              Edit Note (saved to History)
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
                  { id: 'diff', label: 'What changed' },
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
            {sugViewMode === 'diff' && (
              <div className="p-3 bg-stone-50">
                <WikiDiffViewer
                  oldText={article.content}
                  newText={sugContent}
                  oldLabel={`Current (v${article.version})`}
                  newLabel="Your Suggestion"
                />
              </div>
            )}
          </div>

          {/* Live side-by-side summary when editing */}
          {sugViewMode !== 'diff' && sugContent !== article.content && (
            <div className="space-y-1">
              <span className="text-[11px] font-bold text-stone-500">
                Live preview of what changed:
              </span>
              <WikiDiffViewer
                oldText={article.content}
                newText={sugContent}
                oldLabel="Current"
                newLabel="Your edit"
              />
            </div>
          )}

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
    </div>
  );
}
