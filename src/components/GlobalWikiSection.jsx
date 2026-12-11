import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { MaterialIcon, ModalWrapper } from './SharedUI';

export default function GlobalWikiSection({ currentActor }) {
  const {
    data,
    postGlobalWiki,
    requestWikiEdit,
    reviewGlobalWikiEditRequest,
    showToast,
  } = useApp();

  const [search, setSearch] = useState('');
  const [selectedPostId, setSelectedPostId] = useState(null);
  const [postModalOpen, setPostModalOpen] = useState(false);
  const [wikiTitle, setWikiTitle] = useState('');
  const [wikiCategory, setWikiCategory] = useState('General');
  const [wikiContent, setWikiContent] = useState('');
  const [wikiDoc, setWikiDoc] = useState(null);

  const [editReqOpen, setEditReqOpen] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editReason, setEditReason] = useState('');

  const posts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = data.wikiPosts || [];
    if (!q) return list;
    return list.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.content.toLowerCase().includes(q) ||
        p.authorName.toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q)
    );
  }, [data.wikiPosts, search]);

  const selectedPost = useMemo(
    () => (data.wikiPosts || []).find((p) => p.id === selectedPostId) || null,
    [data.wikiPosts, selectedPostId]
  );

  const isPostAuthor = (post) => {
    if (!post || !currentActor) return false;
    if (post.authorId && currentActor.id && post.authorId === currentActor.id) return true;
    if (
      post.authorEmail &&
      currentActor.email &&
      post.authorEmail.toLowerCase() === currentActor.email.toLowerCase()
    ) {
      return true;
    }
    return false;
  };

  // Requests sent to the current poster awaiting their approval
  const incomingRequests = useMemo(() => {
    const postsMap = new Map((data.wikiPosts || []).map((p) => [p.id, p]));
    return (data.wikiEditRequests || []).filter((req) => {
      if (req.status !== 'pending') return false;
      const post = postsMap.get(req.wikiId);
      return post && isPostAuthor(post);
    });
  }, [data.wikiEditRequests, data.wikiPosts, currentActor]);

  const mySentRequests = useMemo(() => {
    if (!currentActor) return [];
    return (data.wikiEditRequests || []).filter(
      (req) =>
        req.requesterId === currentActor.id ||
        (req.requesterEmail &&
          currentActor.email &&
          req.requesterEmail.toLowerCase() === currentActor.email.toLowerCase())
    );
  }, [data.wikiEditRequests, currentActor]);

  const handleDocumentUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) {
      setWikiDoc(null);
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      showToast('Document must be under 2 MB.', 'info');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setWikiDoc({
        name: file.name,
        sizeKb: Math.max(1, Math.round(file.size / 1024)),
        mimeType: file.type || 'application/octet-stream',
        dataUrl: typeof reader.result === 'string' ? reader.result : '',
      });
    };
    reader.readAsDataURL(file);
  };

  const handlePostSubmit = (e) => {
    e.preventDefault();
    if (!wikiTitle.trim() || !wikiContent.trim()) return;
    postGlobalWiki({
      title: wikiTitle.trim(),
      category: wikiCategory.trim() || 'General',
      content: wikiContent.trim(),
      attachment: wikiDoc,
      actor: currentActor,
    });
    setWikiTitle('');
    setWikiCategory('General');
    setWikiContent('');
    setWikiDoc(null);
    setPostModalOpen(false);
  };

  const openEditRequestForm = (post) => {
    setEditTitle(post.title);
    setEditContent(post.content);
    setEditReason('');
    setEditReqOpen(true);
  };

  const handleEditRequestSubmit = (e) => {
    e.preventDefault();
    if (!selectedPost || !editTitle.trim() || !editContent.trim()) return;
    requestWikiEdit({
      wikiId: selectedPost.id,
      proposedTitle: editTitle.trim(),
      proposedContent: editContent.trim(),
      reason: editReason.trim(),
      actor: currentActor,
    });
    setEditReqOpen(false);
  };

  return (
    <div className="space-y-6 animate-surface-enter">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-headline text-2xl sm:text-3xl font-bold text-on-surface">
            Global Wiki
          </h1>
          <p className="text-sm text-on-surface-variant mt-1">
            Shared knowledge base across all teams, leads, and admins. Click any card to view full details.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setPostModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-primary text-on-primary text-sm font-semibold hover:bg-primary-container transition"
        >
          <MaterialIcon name="post_add" className="text-[18px]" />
          Post Wiki
        </button>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <MaterialIcon
          name="search"
          className="text-[18px] text-outline absolute left-3 top-1/2 -translate-y-1/2"
        />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search wiki titles, topics, or authors"
          className="w-full rounded-lg border border-outline-variant bg-surface-bright pl-9 pr-3 py-2 text-sm"
        />
      </div>

      {/* Incoming Edit Requests for the Original Poster */}
      {incomingRequests.length > 0 && (
        <section className="rounded-2xl bg-surface-bright border border-amber-300 p-5 space-y-3 shadow-subtle">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="h-8 w-8 rounded-lg bg-warning-container text-on-warning-container flex items-center justify-center">
                <MaterialIcon name="edit_notifications" className="text-[18px]" />
              </span>
              <div>
                <h2 className="font-headline text-base font-bold text-on-surface">
                  Edit Requests for Your Wikis ({incomingRequests.length})
                </h2>
                <p className="text-xs text-on-surface-variant">
                  Review proposed corrections from other members and accept or reject.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {incomingRequests.map((req) => {
              const targetPost = (data.wikiPosts || []).find((p) => p.id === req.wikiId);
              return (
                <div
                  key={req.id}
                  className="rounded-xl border border-outline-variant bg-surface p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-primary">
                        Wiki: {targetPost?.title || req.proposedTitle}
                      </p>
                      <p className="text-xs text-on-surface-variant mt-0.5">
                        Requested by <strong>{req.requesterName}</strong> ({req.requesterRole}) ·{' '}
                        {req.createdAt}
                      </p>
                      {req.reason && (
                        <p className="text-xs text-on-surface mt-1 italic">
                          &ldquo;{req.reason}&rdquo;
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          reviewGlobalWikiEditRequest(req.id, 'rejected', currentActor)
                        }
                        className="px-3 py-1.5 rounded-lg border border-error text-error text-xs font-semibold hover:bg-error-container/40"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          reviewGlobalWikiEditRequest(req.id, 'accepted', currentActor)
                        }
                        className="px-3.5 py-1.5 rounded-lg bg-success text-white text-xs font-semibold hover:opacity-90"
                      >
                        Accept Correction
                      </button>
                    </div>
                  </div>

                  <div className="rounded-lg border border-brand-sky/40 bg-accent-cyan-soft/40 p-3 space-y-1">
                    <span className="text-[11px] font-bold uppercase text-primary block">
                      Proposed Update — {req.proposedTitle}
                    </span>
                    <p className="text-xs text-on-surface whitespace-pre-line">
                      {req.proposedContent}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Wiki Title Cards Grid */}
      {posts.length === 0 ? (
        <div className="rounded-2xl bg-surface-bright border border-outline-variant p-10 text-center space-y-2">
          <MaterialIcon name="menu_book" className="text-[32px] text-outline" />
          <p className="text-sm font-semibold text-on-surface">No wiki posts yet</p>
          <p className="text-xs text-on-surface-variant">
            Click &ldquo;Post Wiki&rdquo; to share a guide, checklist, or reference note with everyone.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {posts.map((post) => {
            const pendingCount = (data.wikiEditRequests || []).filter(
              (r) => r.wikiId === post.id && r.status === 'pending'
            ).length;
            return (
              <button
                key={post.id}
                type="button"
                onClick={() => {
                  setSelectedPostId(post.id);
                  setEditReqOpen(false);
                }}
                className="text-left rounded-2xl bg-surface-bright border border-outline-variant p-5 shadow-subtle hover:border-primary/50 hover:shadow-md transition flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-accent-cyan-soft text-primary">
                      {post.category || 'General'}
                    </span>
                    {post.attachment && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-surface-container-low text-on-surface-variant">
                        <MaterialIcon name="attach_file" className="text-[13px]" />
                        Document
                      </span>
                    )}
                  </div>

                  <h2 className="font-headline text-base font-bold text-on-surface line-clamp-2">
                    {post.title}
                  </h2>

                  <p className="text-xs text-on-surface-variant line-clamp-2">
                    {post.content}
                  </p>
                </div>

                <div className="pt-3 border-t border-outline-variant flex items-center justify-between gap-2 text-xs">
                  <span className="text-on-surface-variant truncate">
                    By <strong className="text-on-surface">{post.authorName}</strong>
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {pendingCount > 0 && isPostAuthor(post) && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-warning-container text-on-warning-container">
                        {pendingCount} req
                      </span>
                    )}
                    <span className="font-semibold text-primary">Read →</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* My Submitted Edit Requests Status */}
      {mySentRequests.length > 0 && (
        <section className="rounded-2xl bg-surface-bright border border-outline-variant p-5 space-y-2.5">
          <h3 className="font-headline text-sm font-bold text-on-surface">
            Your Sent Wiki Edit Requests
          </h3>
          <div className="space-y-2">
            {mySentRequests.slice(0, 5).map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface px-3.5 py-2.5 border border-outline-variant text-xs"
              >
                <span className="font-semibold text-on-surface truncate">
                  {req.proposedTitle}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase ${
                    req.status === 'accepted'
                      ? 'bg-success-container text-on-success-container'
                      : req.status === 'rejected'
                      ? 'bg-error-container text-on-error-container'
                      : 'bg-warning-container text-on-warning-container'
                  }`}
                >
                  {req.status}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* POST WIKI MODAL */}
      <ModalWrapper
        open={postModalOpen}
        onClose={() => setPostModalOpen(false)}
        title="Post New Wiki"
        subtitle="Visible to all teams, leads, and admins"
      >
        <form onSubmit={handlePostSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-on-surface mb-1">
              Wiki Title *
            </label>
            <input
              type="text"
              required
              value={wikiTitle}
              onChange={(e) => setWikiTitle(e.target.value)}
              placeholder="e.g., Git Branching & PR Checklist"
              className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-on-surface mb-1">
              Category
            </label>
            <input
              type="text"
              value={wikiCategory}
              onChange={(e) => setWikiCategory(e.target.value)}
              placeholder="General, Engineering, Guidelines..."
              className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-on-surface mb-1">
              Details / Content *
            </label>
            <textarea
              rows={5}
              required
              value={wikiContent}
              onChange={(e) => setWikiContent(e.target.value)}
              placeholder="Write clear steps, guidelines, or notes..."
              className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-on-surface mb-1">
              Attach Document (Optional — PDF, DOCX, TXT, Image)
            </label>
            <input
              type="file"
              onChange={handleDocumentUpload}
              className="block w-full text-xs text-on-surface-variant file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-accent-cyan-soft file:text-primary"
            />
            {wikiDoc && (
              <div className="mt-2 inline-flex items-center gap-2 rounded-lg border border-outline-variant bg-surface px-2.5 py-1 text-xs">
                <MaterialIcon name="description" className="text-[15px] text-primary" />
                <span>{wikiDoc.name}</span>
                <span className="text-outline font-mono">({wikiDoc.sizeKb} KB)</span>
                <button
                  type="button"
                  onClick={() => setWikiDoc(null)}
                  className="text-error font-semibold ml-1"
                >
                  ×
                </button>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPostModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-outline-variant text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold"
            >
              Publish Wiki
            </button>
          </div>
        </form>
      </ModalWrapper>

      {/* WIKI DETAIL & EDIT REQUEST MODAL */}
      <ModalWrapper
        open={Boolean(selectedPost)}
        onClose={() => {
          setSelectedPostId(null);
          setEditReqOpen(false);
        }}
        title={selectedPost?.title || ''}
        subtitle={
          selectedPost
            ? `${selectedPost.category || 'General'} · Posted by ${selectedPost.authorName} (${
                selectedPost.authorRole || 'Member'
              }) · Updated ${selectedPost.updatedAt || selectedPost.createdAt}`
            : ''
        }
        maxWidth="max-w-2xl"
      >
        {selectedPost && (
          <div className="space-y-4">
            {!editReqOpen ? (
              <>
                <div className="rounded-xl border border-outline-variant bg-surface p-4 text-sm text-on-surface whitespace-pre-line leading-relaxed">
                  {selectedPost.content}
                </div>

                {selectedPost.lastEditedBy && (
                  <p className="text-[11px] text-on-surface-variant">
                    Last edited via accepted correction by{' '}
                    <strong>{selectedPost.lastEditedBy}</strong>
                  </p>
                )}

                {selectedPost.attachment && (
                  <div className="rounded-xl border border-outline-variant bg-surface p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <MaterialIcon name="description" className="text-[20px] text-primary" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-on-surface truncate">
                          {selectedPost.attachment.name}
                        </p>
                        <p className="text-[11px] text-outline font-mono">
                          {selectedPost.attachment.sizeKb} KB
                        </p>
                      </div>
                    </div>
                    {selectedPost.attachment.dataUrl && (
                      <a
                        href={selectedPost.attachment.dataUrl}
                        download={selectedPost.attachment.name}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-accent-cyan-soft text-primary text-xs font-semibold hover:opacity-90"
                      >
                        <MaterialIcon name="download" className="text-[15px]" />
                        Download
                      </a>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-outline-variant">
                  <span className="text-xs text-on-surface-variant">
                    {isPostAuthor(selectedPost)
                      ? 'You posted this wiki. Incoming edit requests appear above.'
                      : `Want to suggest a correction? Your request will go to ${selectedPost.authorName}.`}
                  </span>
                  {!isPostAuthor(selectedPost) && (
                    <button
                      type="button"
                      onClick={() => openEditRequestForm(selectedPost)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold hover:bg-primary-container"
                    >
                      <MaterialIcon name="edit_note" className="text-[16px]" />
                      Request Edit
                    </button>
                  )}
                </div>
              </>
            ) : (
              <form onSubmit={handleEditRequestSubmit} className="space-y-3">
                <p className="text-xs text-on-surface-variant">
                  This edit request will be sent to <strong>{selectedPost.authorName}</strong>.
                  Once accepted, the wiki updates and notifications are sent.
                </p>
                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1">
                    Proposed Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1">
                    Proposed Content *
                  </label>
                  <textarea
                    rows={5}
                    required
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-on-surface mb-1">
                    Reason / Summary of Correction
                  </label>
                  <input
                    type="text"
                    value={editReason}
                    onChange={(e) => setEditReason(e.target.value)}
                    placeholder="e.g., Added updated environment variable name"
                    className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditReqOpen(false)}
                    className="px-4 py-2 rounded-lg border border-outline-variant text-xs font-semibold"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold"
                  >
                    Send Edit Request
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </ModalWrapper>
    </div>
  );
}
