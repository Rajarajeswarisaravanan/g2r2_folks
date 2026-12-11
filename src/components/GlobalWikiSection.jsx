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
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedPostId, setSelectedPostId] = useState(null);
  const [mobileReaderOpen, setMobileReaderOpen] = useState(false);

  const [postModalOpen, setPostModalOpen] = useState(false);
  const [wikiTitle, setWikiTitle] = useState('');
  const [wikiCategory, setWikiCategory] = useState('General');
  const [wikiContent, setWikiContent] = useState('');
  const [wikiDoc, setWikiDoc] = useState(null);

  const [editReqOpen, setEditReqOpen] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editReason, setEditReason] = useState('');

  const allPosts = data.wikiPosts || [];

  const categories = useMemo(() => {
    const counts = new Map();
    allPosts.forEach((p) => {
      const cat = (p.category || 'General').trim() || 'General';
      counts.set(cat, (counts.get(cat) || 0) + 1);
    });
    return [{ name: 'All', count: allPosts.length }, ...Array.from(counts.entries()).map(([name, count]) => ({ name, count }))];
  }, [allPosts]);

  const posts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allPosts.filter((p) => {
      const cat = (p.category || 'General').trim() || 'General';
      if (selectedCategory !== 'All' && cat !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.content.toLowerCase().includes(q) ||
        p.authorName.toLowerCase().includes(q) ||
        cat.toLowerCase().includes(q)
      );
    });
  }, [allPosts, search, selectedCategory]);

  const activePost = useMemo(() => {
    if (selectedPostId) {
      const exact = posts.find((p) => p.id === selectedPostId) || allPosts.find((p) => p.id === selectedPostId);
      if (exact) return exact;
    }
    return posts[0] || null;
  }, [posts, allPosts, selectedPostId]);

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
    const postsMap = new Map(allPosts.map((p) => [p.id, p]));
    return (data.wikiEditRequests || []).filter((req) => {
      if (req.status !== 'pending') return false;
      const post = postsMap.get(req.wikiId);
      return post && isPostAuthor(post);
    });
  }, [data.wikiEditRequests, allPosts, currentActor]);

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

  const estimateReadMinutes = (text) => {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.ceil(words / 180));
  };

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
    setSelectedCategory('All');
    setSelectedPostId(null);
  };

  const openEditRequestForm = (post) => {
    setSelectedPostId(post.id);
    setEditTitle(post.title);
    setEditContent(post.content);
    setEditReason('');
    setEditReqOpen(true);
  };

  const handleEditRequestSubmit = (e) => {
    e.preventDefault();
    if (!activePost || !editTitle.trim() || !editContent.trim()) return;
    requestWikiEdit({
      wikiId: activePost.id,
      proposedTitle: editTitle.trim(),
      proposedContent: editContent.trim(),
      reason: editReason.trim(),
      actor: currentActor,
    });
    setEditReqOpen(false);
  };

  const handleSelectArticle = (postId) => {
    setSelectedPostId(postId);
    setMobileReaderOpen(true);
  };

  return (
    <div className="space-y-5 animate-surface-enter">
      {/* Knowledge Base Header & Controls */}
      <section className="rounded-2xl bg-surface-bright border border-outline-variant p-5 shadow-subtle space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-purple-600 to-pink-500 text-white flex items-center justify-center shrink-0 shadow-sm">
              <MaterialIcon name="menu_book" className="text-[22px]" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-headline text-xl sm:text-2xl font-bold text-on-surface">
                  Knowledge Wiki
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-purple-100 text-purple-800">
                  Shared Across All Teams
                </span>
              </div>
              <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
                Browse shared guides and documentation directly in the reader, post new articles, or request author-approved corrections.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setPostModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary text-on-primary text-xs sm:text-sm font-semibold hover:bg-primary-container transition shadow-sm"
          >
            <MaterialIcon name="post_add" className="text-[18px]" />
            Post Wiki
          </button>
        </div>

        {/* Search + Category Tabs */}
        <div className="flex flex-col md:flex-row md:items-center gap-3 pt-1 border-t border-outline-variant/60">
          <div className="relative md:w-80 shrink-0">
            <MaterialIcon
              name="search"
              className="text-[18px] text-outline absolute left-3 top-1/2 -translate-y-1/2"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search articles, topics, or authors..."
              className="w-full rounded-xl border border-outline-variant bg-surface pl-9 pr-3 py-2 text-xs sm:text-sm focus:outline-none focus:border-primary"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {categories.map((cat) => {
              const active = selectedCategory === cat.name;
              return (
                <button
                  key={cat.name}
                  type="button"
                  onClick={() => setSelectedCategory(cat.name)}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-primary text-on-primary shadow-sm'
                      : 'bg-surface border border-outline-variant text-on-surface-variant hover:text-on-surface hover:border-primary/40'
                  }`}
                >
                  {cat.name} ({cat.count})
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Incoming Edit Requests for the Original Poster */}
      {incomingRequests.length > 0 && (
        <section className="rounded-2xl bg-amber-50/70 border border-amber-300 p-4 sm:p-5 space-y-3 shadow-subtle">
          <div className="flex items-center gap-2.5">
            <span className="h-8 w-8 rounded-lg bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
              <MaterialIcon name="edit_notifications" className="text-[18px]" />
            </span>
            <div>
              <h2 className="font-headline text-sm sm:text-base font-bold text-on-surface">
                Pending Edit Requests for Your Wikis ({incomingRequests.length})
              </h2>
              <p className="text-xs text-on-surface-variant">
                Accepting updates the live article and notifies members globally.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {incomingRequests.map((req) => {
              const targetPost = allPosts.find((p) => p.id === req.wikiId);
              return (
                <div
                  key={req.id}
                  className="rounded-xl border border-amber-200 bg-white p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-primary">
                        Article: {targetPost?.title || req.proposedTitle}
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

                  <div className="rounded-lg border border-purple-200 bg-purple-50/60 p-3 space-y-1">
                    <span className="text-[11px] font-bold uppercase text-primary block">
                      Proposed Revision — {req.proposedTitle}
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

      {/* Split Master-Detail Wiki Layout */}
      {posts.length === 0 ? (
        <div className="rounded-2xl bg-surface-bright border border-outline-variant p-12 text-center space-y-2">
          <MaterialIcon name="menu_book" className="text-[36px] text-outline" />
          <p className="text-sm font-semibold text-on-surface">
            No matching wiki articles
          </p>
          <p className="text-xs text-on-surface-variant">
            Try clearing your search filter or click &ldquo;Post Wiki&rdquo; to publish a new guide.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Article Index */}
          <aside
            className={`lg:col-span-4 rounded-2xl bg-surface-bright border border-outline-variant overflow-hidden shadow-subtle ${
              mobileReaderOpen ? 'hidden lg:block' : 'block'
            }`}
          >
            <div className="px-4 py-3 border-b border-outline-variant bg-surface flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                Article Index ({posts.length})
              </span>
              <span className="text-[11px] text-on-surface-variant">
                Select to read
              </span>
            </div>

            <div className="divide-y divide-outline-variant/60 max-h-[620px] overflow-y-auto">
              {posts.map((post) => {
                const isSelected = activePost?.id === post.id;
                const pendingCount = (data.wikiEditRequests || []).filter(
                  (r) => r.wikiId === post.id && r.status === 'pending'
                ).length;

                return (
                  <button
                    key={post.id}
                    type="button"
                    onClick={() => handleSelectArticle(post.id)}
                    className={`w-full text-left px-4 py-3.5 transition-colors flex flex-col gap-1.5 border-l-4 ${
                      isSelected
                        ? 'bg-purple-50/90 border-l-primary'
                        : 'bg-surface-bright hover:bg-surface border-l-transparent'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-accent-cyan-soft text-primary">
                        {post.category || 'General'}
                      </span>
                      <div className="flex items-center gap-1.5 text-[11px] text-outline font-mono">
                        {post.attachment && (
                          <MaterialIcon name="attach_file" className="text-[14px] text-primary" />
                        )}
                        {pendingCount > 0 && (
                          <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 font-sans font-semibold text-[10px]">
                            {pendingCount} edit
                          </span>
                        )}
                        <span>{post.updatedAt || post.createdAt}</span>
                      </div>
                    </div>

                    <h3
                      className={`font-headline text-sm font-bold leading-snug line-clamp-2 ${
                        isSelected ? 'text-primary' : 'text-on-surface'
                      }`}
                    >
                      {post.title}
                    </h3>

                    <p className="text-xs text-on-surface-variant line-clamp-2">
                      {post.content}
                    </p>

                    <div className="flex items-center justify-between text-[11px] text-on-surface-variant pt-0.5">
                      <span>By {post.authorName}</span>
                      <span className="text-primary font-semibold lg:hidden">Read →</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Right Editorial Wiki Reader */}
          {activePost && (
            <article
              className={`lg:col-span-8 rounded-2xl bg-surface-bright border border-outline-variant shadow-subtle overflow-hidden ${
                mobileReaderOpen ? 'block' : 'hidden lg:block'
              }`}
            >
              {/* Top Reader Accent & Breadcrumb Bar */}
              <div className="px-5 py-3 bg-gradient-to-r from-purple-600/10 via-fuchsia-500/10 to-pink-500/10 border-b border-outline-variant flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-on-surface-variant">
                  <button
                    type="button"
                    onClick={() => setMobileReaderOpen(false)}
                    className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-outline-variant text-on-surface font-semibold"
                  >
                    <MaterialIcon name="arrow_back" className="text-[15px]" />
                    Articles
                  </button>
                  <span className="hidden sm:inline font-semibold text-primary">Global Wiki</span>
                  <span className="hidden sm:inline">/</span>
                  <span className="px-2 py-0.5 rounded-full bg-white/80 border border-outline-variant text-[11px] font-semibold text-on-surface">
                    {activePost.category || 'General'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-on-surface-variant font-mono">
                    {estimateReadMinutes(activePost.content)} min read
                  </span>
                  {isPostAuthor(activePost) ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-semibold">
                      <MaterialIcon name="verified" className="text-[14px]" />
                      You posted this
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openEditRequestForm(activePost)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold hover:bg-primary-container transition"
                    >
                      <MaterialIcon name="edit_note" className="text-[16px]" />
                      Request Edit
                    </button>
                  )}
                </div>
              </div>

              {/* Document Body */}
              <div className="p-5 sm:p-7 space-y-5">
                <header className="space-y-3 border-b border-outline-variant/70 pb-4">
                  <h2 className="font-headline text-2xl sm:text-3xl font-bold text-on-surface leading-tight">
                    {activePost.title}
                  </h2>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-on-surface-variant">
                    <span className="inline-flex items-center gap-1.5 font-medium text-on-surface">
                      <MaterialIcon name="person" className="text-[16px] text-primary" />
                      {activePost.authorName}
                      <span className="px-2 py-0.5 rounded-full bg-surface border border-outline-variant text-[10px] font-semibold">
                        {activePost.authorRole}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono">
                      <MaterialIcon name="calendar_today" className="text-[14px]" />
                      Updated {activePost.updatedAt || activePost.createdAt}
                    </span>
                    {activePost.lastEditedBy && (
                      <span className="text-emerald-700 font-medium">
                        · {activePost.lastEditedBy}
                      </span>
                    )}
                  </div>
                </header>

                {/* Article Content */}
                <div className="rounded-xl bg-surface/60 border border-outline-variant/60 p-4 sm:p-5">
                  <div className="prose prose-sm max-w-none text-on-surface whitespace-pre-line leading-relaxed text-sm sm:text-[15px]">
                    {activePost.content}
                  </div>
                </div>

                {/* Attachment */}
                {activePost.attachment && (
                  <div className="rounded-xl border border-purple-200 bg-purple-50/60 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="h-10 w-10 rounded-xl bg-white border border-purple-200 text-primary flex items-center justify-center shrink-0">
                        <MaterialIcon name="description" className="text-[20px]" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-on-surface truncate">
                          {activePost.attachment.name}
                        </p>
                        <p className="text-[11px] text-on-surface-variant font-mono">
                          Attached Document · {activePost.attachment.sizeKb} KB
                        </p>
                      </div>
                    </div>
                    {activePost.attachment.dataUrl && (
                      <a
                        href={activePost.attachment.dataUrl}
                        download={activePost.attachment.name}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold hover:bg-primary-container"
                      >
                        <MaterialIcon name="download" className="text-[16px]" />
                        Download Attachment
                      </a>
                    )}
                  </div>
                )}

                {/* Reader Footer Callout */}
                <footer className="pt-2 border-t border-outline-variant/60 flex flex-wrap items-center justify-between gap-3 text-xs text-on-surface-variant">
                  <span>
                    Wiki articles are global and shared equally across every team.
                  </span>
                  {!isPostAuthor(activePost) && (
                    <button
                      type="button"
                      onClick={() => openEditRequestForm(activePost)}
                      className="inline-flex items-center gap-1 text-primary font-semibold hover:underline"
                    >
                      <MaterialIcon name="edit_note" className="text-[16px]" />
                      Suggest a correction to {activePost.authorName}
                    </button>
                  )}
                </footer>
              </div>
            </article>
          )}
        </div>
      )}

      {/* My Sent Edit Requests */}
      {mySentRequests.length > 0 && (
        <section className="rounded-2xl bg-surface-bright border border-outline-variant p-4 space-y-2.5 shadow-subtle">
          <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
            Your Submitted Edit Requests ({mySentRequests.length})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {mySentRequests.slice(0, 6).map((req) => (
              <div
                key={req.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-surface px-3.5 py-2.5 border border-outline-variant text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-on-surface truncate">
                    {req.proposedTitle}
                  </p>
                  <p className="text-[11px] text-on-surface-variant truncate">
                    Sent to {req.authorName} · {req.createdAt}
                  </p>
                </div>
                <span
                  className={`shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase ${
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
        title="Post New Wiki Article"
        subtitle="Published globally for all teams, leads, and admins"
      >
        <form onSubmit={handlePostSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-on-surface mb-1">
              Article Title *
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
              Topic / Category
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
              Article Content *
            </label>
            <textarea
              rows={6}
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
                  className="text-error hover:underline font-semibold"
                >
                  Remove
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

      {/* REQUEST EDIT MODAL */}
      <ModalWrapper
        open={editReqOpen}
        onClose={() => setEditReqOpen(false)}
        title="Request Wiki Correction"
        subtitle={activePost ? `Approval will be sent to ${activePost.authorName}` : ''}
      >
        <form onSubmit={handleEditRequestSubmit} className="space-y-3">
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
              rows={6}
              required
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-on-surface mb-1">
              Reason for Correction (Optional)
            </label>
            <input
              type="text"
              value={editReason}
              onChange={(e) => setEditReason(e.target.value)}
              placeholder="e.g., Updated outdated command or added missing step"
              className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditReqOpen(false)}
              className="px-4 py-2 rounded-lg border border-outline-variant text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold"
            >
              Send Edit Request
            </button>
          </div>
        </form>
      </ModalWrapper>
    </div>
  );
}
