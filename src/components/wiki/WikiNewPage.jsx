import React, { useMemo, useState } from 'react';
import {
  ALLOWED_ATTACHMENT_EXTS,
  EMOJI_CHOICES,
  MAX_ATTACHMENTS_PER_ARTICLE,
  formatFileSize,
  renderSafeMarkdownToHtml,
  slugify,
  validateAttachmentFiles,
} from '../../lib/wikiService';
import { MaterialIcon } from '../SharedUI';

export default function WikiNewPage({
  existingSlugs,
  userGroups,
  onCreateArticle,
  onNavigate,
}) {
  const [title, setTitle] = useState('');
  const [customSlug, setCustomSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [summary, setSummary] = useState('');
  const [category, setCategory] = useState('General');
  const [tagsInput, setTagsInput] = useState('');
  const [emoji, setEmoji] = useState('📝');
  const [originGroupId, setOriginGroupId] = useState('');
  const [content, setContent] = useState(
    '## Overview\n\nExplain the key idea clearly so anyone in any team can follow along.\n\n## Steps\n\n1. First step\n2. Second step\n'
  );
  const [editorTab, setEditorTab] = useState('write'); // 'write' | 'preview'
  const [files, setFiles] = useState([]);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const effectiveSlug = useMemo(() => {
    const raw = slugTouched ? customSlug : title;
    return slugify(raw);
  }, [slugTouched, customSlug, title]);

  const isSlugTaken = useMemo(() => {
    if (!effectiveSlug) return false;
    return (existingSlugs || []).includes(effectiveSlug);
  }, [effectiveSlug, existingSlugs]);

  const parsedTags = useMemo(
    () =>
      tagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 8),
    [tagsInput]
  );

  const previewHtml = useMemo(() => renderSafeMarkdownToHtml(content), [content]);

  const handleAddFiles = (incomingList) => {
    setError('');
    const res = validateAttachmentFiles(incomingList, files.length);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setFiles((prev) => [...prev, ...res.files]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    if (!title.trim() || !content.trim()) {
      setError('Please enter both a title and article content.');
      return;
    }
    if (!effectiveSlug) {
      setError('Please enter a valid URL slug.');
      return;
    }
    if (isSlugTaken) {
      setError('That URL slug is already in use. Please adjust the title or slug.');
      return;
    }

    setBusy(true);
    try {
      const res = await onCreateArticle({
        title: title.trim(),
        slug: effectiveSlug,
        summary: summary.trim() || content.trim().split('\n')[0].replace(/^#+\s*/, '').slice(0, 140),
        category: category.trim() || 'General',
        tags: parsedTags,
        emoji,
        originGroupId: originGroupId || null,
        content: content.trim(),
        files,
      });
      if (!res?.ok) {
        setError(res?.error || 'Could not publish article.');
        return;
      }
      onNavigate(`/wiki/${res.slug || effectiveSlug}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 animate-surface-enter bg-[#FAF8F5] rounded-3xl p-4 sm:p-7 border border-stone-200/80 max-w-4xl mx-auto">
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
            Start a new article
          </h1>
          <p className="text-sm text-stone-600 mt-0.5">
            Share a helpful guide with everyone across all cohorts.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="rounded-2xl bg-white border border-stone-200 p-5 sm:p-6 space-y-4 shadow-sm">
          {/* Emoji Picker + Title */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-stone-700">
              Cover Emoji & Title *
            </label>
            <div className="flex flex-wrap gap-1.5 pb-1">
              {EMOJI_CHOICES.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setEmoji(em)}
                  className={`h-9 w-9 rounded-xl text-lg flex items-center justify-center border transition ${
                    emoji === em
                      ? 'border-violet-500 bg-violet-50 ring-2 ring-violet-200'
                      : 'border-stone-200 bg-stone-50 hover:bg-stone-100'
                  }`}
                >
                  {em}
                </button>
              ))}
            </div>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., How to Debug Supabase RLS Policies"
              className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-base font-semibold text-stone-900 focus:outline-none focus:ring-2 focus:ring-violet-400"
            />
          </div>

          {/* Unique Slug Preview & Override */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">
                URL Slug *
              </label>
              <div className="flex items-center rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-mono">
                <span className="text-stone-400 mr-1">/wiki/</span>
                <input
                  type="text"
                  value={slugTouched ? customSlug : effectiveSlug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setCustomSlug(e.target.value);
                  }}
                  placeholder="article-slug"
                  className="bg-transparent flex-1 text-stone-800 focus:outline-none"
                />
              </div>
              {effectiveSlug && (
                <p
                  className={`text-[11px] mt-1 font-medium ${
                    isSlugTaken ? 'text-rose-600' : 'text-emerald-700'
                  }`}
                >
                  {isSlugTaken ? 'Slug already exists — choose another.' : 'Slug is unique and available.'}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">
                Team of origin (optional)
              </label>
              <select
                value={originGroupId}
                onChange={(e) => setOriginGroupId(e.target.value)}
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-stone-800"
              >
                <option value="">General (All teams)</option>
                {(userGroups || []).map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Summary */}
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">
              Short Summary
            </label>
            <input
              type="text"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="One-sentence summary shown on article cards"
              className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm"
            />
          </div>

          {/* Category + Tags */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">
                Category
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Engineering, Guidelines, Security, AI..."
                className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">
                Tags (comma-separated)
              </label>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="react, pwa, checklist"
                className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Markdown Editor with Live Preview */}
        <div className="rounded-2xl bg-white border border-stone-200 overflow-hidden shadow-sm">
          <div className="px-4 py-2.5 border-b border-stone-200 bg-stone-50 flex items-center justify-between">
            <span className="text-xs font-bold text-stone-700">
              Markdown Content *
            </span>
            <div className="inline-flex rounded-lg bg-stone-200/70 p-0.5 gap-1">
              <button
                type="button"
                onClick={() => setEditorTab('write')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition ${
                  editorTab === 'write'
                    ? 'bg-white text-violet-700 shadow-sm'
                    : 'text-stone-600'
                }`}
              >
                Write
              </button>
              <button
                type="button"
                onClick={() => setEditorTab('preview')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition ${
                  editorTab === 'preview'
                    ? 'bg-white text-violet-700 shadow-sm'
                    : 'text-stone-600'
                }`}
              >
                Preview
              </button>
            </div>
          </div>

          {editorTab === 'write' ? (
            <textarea
              rows={11}
              required
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write using Markdown headings (##), lists (- / 1.), code blocks, and links..."
              className="w-full p-4 text-sm font-mono text-stone-800 focus:outline-none leading-relaxed"
            />
          ) : (
            <div
              className="p-6 wiki-prose min-h-[260px]"
              dangerouslySetInnerHTML={{ __html: previewHtml }}
            />
          )}
        </div>

        {/* Optional Add Documents Drag & Drop */}
        <div className="rounded-2xl bg-white border border-stone-200 p-5 space-y-3 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-stone-900">
                Add documents (Optional)
              </h2>
              <p className="text-xs text-stone-500">
                Allowed: {ALLOWED_ATTACHMENT_EXTS.join(', ')} · Max 10 MB per file · Up to{' '}
                {MAX_ATTACHMENTS_PER_ARTICLE} files
              </p>
            </div>
            <span className="text-xs font-mono text-stone-500">
              {files.length}/{MAX_ATTACHMENTS_PER_ARTICLE}
            </span>
          </div>

          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              if (e.dataTransfer?.files?.length) {
                handleAddFiles(e.dataTransfer.files);
              }
            }}
            className={`cursor-pointer block rounded-2xl border-2 border-dashed p-6 text-center transition ${
              dragActive
                ? 'border-violet-500 bg-violet-50'
                : 'border-stone-300 bg-[#FAF8F5] hover:border-violet-400'
            }`}
          >
            <MaterialIcon name="cloud_upload" className="text-[28px] text-violet-600 mb-1" />
            <p className="text-sm font-semibold text-stone-800">
              Drag &amp; drop files here, or click to browse
            </p>
            <p className="text-xs text-stone-500 mt-0.5">
              Stored privately in Supabase Storage with signed download links
            </p>
            <input
              type="file"
              multiple
              accept=".pdf,.docx,.pptx,.png,.jpg,.jpeg,.webp,.txt"
              onChange={(e) => {
                if (e.target.files?.length) {
                  handleAddFiles(e.target.files);
                }
                e.target.value = '';
              }}
              className="hidden"
            />
          </label>

          {files.length > 0 && (
            <ul className="divide-y divide-stone-100 border border-stone-200 rounded-xl overflow-hidden">
              {files.map((file, idx) => (
                <li
                  key={`${file.name}-${idx}`}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs bg-white"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <MaterialIcon name="description" className="text-[17px] text-violet-600 shrink-0" />
                    <span className="font-semibold text-stone-800 truncate">{file.name}</span>
                    <span className="text-stone-400 font-mono shrink-0">
                      ({formatFileSize(file.size)})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-rose-600 font-semibold hover:underline shrink-0"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-semibold text-rose-800">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/wiki')}
            className="px-4 py-2.5 rounded-xl border border-stone-200 bg-white text-xs sm:text-sm font-semibold text-stone-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || isSlugTaken}
            className="px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs sm:text-sm font-semibold shadow-sm disabled:opacity-50"
          >
            {busy ? 'Publishing...' : 'Publish Article'}
          </button>
        </div>
      </form>
    </div>
  );
}
