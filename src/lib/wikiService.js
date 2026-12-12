import { supabase, isSupabaseConfigured } from './supabase';

export const ALLOWED_ATTACHMENT_EXTS = ['pdf', 'docx', 'pptx', 'png', 'jpg', 'webp', 'txt'];
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const MAX_ATTACHMENTS_PER_ARTICLE = 5;

export const EMOJI_CHOICES = [
  '📝', '🚀', '🧠', '🔐', '☁️', '📚', '💡', '🛠️',
  '🎯', '🌱', '⚡', '🎨', '🧪', '🤝', '🔍', '📐',
];

export const TOPIC_TILE_PALETTE = [
  { bg: '#FFF1E6', border: '#FDBA74', text: '#9A3412', badge: '#FFEDD5' },
  { bg: '#F3E8FF', border: '#D8B4FE', text: '#6B21A8', badge: '#EDE9FE' },
  { bg: '#E6F9F0', border: '#86EFAC', text: '#166534', badge: '#DCFCE7' },
  { bg: '#E8F4FF', border: '#93C5FD', text: '#1E40AF', badge: '#DBEAFE' },
  { bg: '#FFE8F0', border: '#F9A8D4', text: '#9D174D', badge: '#FCE7F3' },
  { bg: '#FEF9C3', border: '#FDE047', text: '#854D0E', badge: '#FEF08A' },
];

export function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function getFileExtension(name) {
  const parts = String(name || '').toLowerCase().split('.');
  return parts.length > 1 ? parts.pop() : '';
}

export function validateAttachmentFiles(files, existingCount = 0) {
  const list = Array.from(files || []);
  if (existingCount + list.length > MAX_ATTACHMENTS_PER_ARTICLE) {
    return {
      ok: false,
      error: `Each article can have at most ${MAX_ATTACHMENTS_PER_ARTICLE} documents.`,
    };
  }
  for (const file of list) {
    const ext = getFileExtension(file.name);
    if (!ALLOWED_ATTACHMENT_EXTS.includes(ext)) {
      return {
        ok: false,
        error: `"${file.name}" is not supported. Allowed: ${ALLOWED_ATTACHMENT_EXTS.join(', ')}.`,
      };
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      return {
        ok: false,
        error: `"${file.name}" exceeds the 10 MB size limit.`,
      };
    }
  }
  return { ok: true, files: list };
}

export function formatFileSize(bytes) {
  const b = Number(bytes || 0);
  if (b < 1024) return `${b} B`;
  const kb = b / 1024;
  if (kb < 1024) return `${Math.max(1, Math.round(kb))} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function formatRelativeTime(dateInput) {
  if (!dateInput) return 'recently';
  const parsed = new Date(dateInput);
  if (Number.isNaN(parsed.getTime())) return String(dateInput);
  const diffMs = Date.now() - parsed.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 2) return 'just now';
  if (mins < 60) return `${mins} mins ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  const days = Math.floor(hours / 24);
  if (days === 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks} ${weeks === 1 ? 'week' : 'weeks'} ago`;
  return parsed.toISOString().slice(0, 10);
}

export function estimateReadingTime(markdown) {
  const words = String(markdown || '').trim().split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.ceil(words / 180))} min read`;
}

export function getInitialsFromName(name) {
  return (
    String(name || 'M')
      .trim()
      .split(/\s+/)
      .map((p) => p[0] || '')
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'M'
  );
}

export function friendlyWikiError(err, fallback = 'Something went wrong. Please try again.') {
  const msg = String(err?.message || err || '');
  const code = err?.code || '';
  if (
    code === '23505' ||
    msg.includes('idx_wiki_edit_requests_one_pending_per_user') ||
    msg.toLowerCase().includes('duplicate key')
  ) {
    if (msg.toLowerCase().includes('slug')) {
      return 'That article URL slug is already taken. Try adjusting the title or slug.';
    }
    return 'You already have a pending suggestion on this article. Withdraw it first if you want to submit a new one.';
  }
  if (msg.includes("accept someone else's suggestion")) {
    return "You can't accept someone else's suggestion.";
  }
  if (msg.includes("decline someone else's suggestion")) {
    return "You can't decline someone else's suggestion.";
  }
  if (msg.toLowerCase().includes('row-level security')) {
    return 'Only the article owner or an Admin can perform that action.';
  }
  return msg || fallback;
}

function escapeHtml(raw) {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInlineSafe(escapedLine) {
  let out = escapedLine;
  // Inline code first
  out = out.replace(/`([^`]+)`/g, '<code class="wiki-inline-code">$1</code>');
  // Bold + italic
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  // Safe links only (http://, https://, /wiki/)
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, rawHref) => {
    const href = rawHref.replace(/&amp;/g, '&').trim();
    if (/^(https?:\/\/|\/wiki\/)/i.test(href)) {
      const safeHref = escapeHtml(href);
      const isExternal = /^https?:\/\//i.test(href);
      return `<a href="${safeHref}" ${
        isExternal ? 'target="_blank" rel="noopener noreferrer"' : ''
      } class="wiki-link">${label}</a>`;
    }
    return label;
  });
  return out;
}

export function extractHeadings(markdown) {
  const lines = String(markdown || '').replace(/\r\n/g, '\n').split('\n');
  const seen = new Map();
  const headings = [];
  let inCode = false;

  lines.forEach((line) => {
    if (line.trim().startsWith('```')) {
      inCode = !inCode;
      return;
    }
    if (inCode) return;
    const match = line.match(/^(#{1,3})\s+(.+)$/);
    if (!match) return;
    const level = match[1].length;
    const rawText = match[2].replace(/\*\*|`|\[|\]/g, '').trim();
    const base = slugify(rawText) || 'section';
    const count = seen.get(base) || 0;
    seen.set(base, count + 1);
    const id = count === 0 ? base : `${base}-${count + 1}`;
    headings.push({ id, level, text: rawText });
  });

  return headings;
}

export function renderSafeMarkdownToHtml(markdown) {
  const escaped = escapeHtml(String(markdown || '').replace(/\r\n/g, '\n'));
  const lines = escaped.split('\n');
  const headingSeen = new Map();

  const html = [];
  let inCode = false;
  let codeLines = [];
  let listMode = null; // 'ul' | 'ol'
  let paraLines = [];

  const flushPara = () => {
    if (paraLines.length === 0) return;
    html.push(`<p>${paraLines.map(formatInlineSafe).join('<br />')}</p>`);
    paraLines = [];
  };

  const flushList = () => {
    if (!listMode) return;
    html.push(`</${listMode}>`);
    listMode = null;
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed.startsWith('```')) {
      flushPara();
      flushList();
      if (!inCode) {
        inCode = true;
        codeLines = [];
      } else {
        html.push(`<pre class="wiki-code-block"><code>${codeLines.join('\n')}</code></pre>`);
        inCode = false;
        codeLines = [];
      }
      continue;
    }

    if (inCode) {
      codeLines.push(line);
      continue;
    }

    if (!trimmed) {
      flushPara();
      flushList();
      continue;
    }

    if (/^---+$/.test(trimmed)) {
      flushPara();
      flushList();
      html.push('<hr />');
      continue;
    }

    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      flushPara();
      flushList();
      const level = headingMatch[1].length;
      const content = headingMatch[2].trim();
      const plain = content.replace(/\*\*|`/g, '').trim();
      const base = slugify(plain) || 'section';
      const count = headingSeen.get(base) || 0;
      headingSeen.set(base, count + 1);
      const id = count === 0 ? base : `${base}-${count + 1}`;
      html.push(`<h${level} id="${id}">${formatInlineSafe(content)}</h${level}>`);
      continue;
    }

    const quoteMatch = line.match(/^&gt;\s?(.*)$/);
    if (quoteMatch) {
      flushPara();
      flushList();
      html.push(`<blockquote>${formatInlineSafe(quoteMatch[1])}</blockquote>`);
      continue;
    }

    const ulMatch = line.match(/^[-*]\s+(.+)$/);
    if (ulMatch) {
      flushPara();
      if (listMode !== 'ul') {
        flushList();
        listMode = 'ul';
        html.push('<ul>');
      }
      html.push(`<li>${formatInlineSafe(ulMatch[1])}</li>`);
      continue;
    }

    const olMatch = line.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      flushPara();
      if (listMode !== 'ol') {
        flushList();
        listMode = 'ol';
        html.push('<ol>');
      }
      html.push(`<li>${formatInlineSafe(olMatch[1])}</li>`);
      continue;
    }

    flushList();
    paraLines.push(line);
  }

  flushPara();
  flushList();
  if (inCode && codeLines.length > 0) {
    html.push(`<pre class="wiki-code-block"><code>${codeLines.join('\n')}</code></pre>`);
  }

  return html.join('\n');
}

export function computeLineDiff(oldText, newText) {
  const a = String(oldText || '').replace(/\r\n/g, '\n').split('\n');
  const b = String(newText || '').replace(/\r\n/g, '\n').split('\n');

  // Guard huge docs from O(N*M) DP blowup
  if (a.length * b.length > 250000) {
    const out = [];
    const maxLen = Math.max(a.length, b.length);
    for (let i = 0; i < maxLen; i += 1) {
      if (a[i] === b[i]) {
        out.push({ type: 'equal', oldNum: i + 1, newNum: i + 1, text: a[i] });
      } else {
        if (i < a.length) out.push({ type: 'remove', oldNum: i + 1, newNum: null, text: a[i] });
        if (i < b.length) out.push({ type: 'add', oldNum: null, newNum: i + 1, text: b[i] });
      }
    }
    return out;
  }

  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const diff = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      diff.push({ type: 'equal', oldNum: i + 1, newNum: j + 1, text: a[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      diff.push({ type: 'remove', oldNum: i + 1, newNum: null, text: a[i] });
      i += 1;
    } else {
      diff.push({ type: 'add', oldNum: null, newNum: j + 1, text: b[j] });
      j += 1;
    }
  }
  while (i < m) {
    diff.push({ type: 'remove', oldNum: i + 1, newNum: null, text: a[i] });
    i += 1;
  }
  while (j < n) {
    diff.push({ type: 'add', oldNum: null, newNum: j + 1, text: b[j] });
    j += 1;
  }
  return diff;
}

export function buildSideBySideRows(diffLines) {
  const rows = [];
  let idx = 0;
  while (idx < diffLines.length) {
    const cur = diffLines[idx];
    if (cur.type === 'equal') {
      rows.push({ left: cur, right: cur });
      idx += 1;
      continue;
    }
    const removes = [];
    const adds = [];
    while (idx < diffLines.length && diffLines[idx].type !== 'equal') {
      if (diffLines[idx].type === 'remove') removes.push(diffLines[idx]);
      else adds.push(diffLines[idx]);
      idx += 1;
    }
    const pairLen = Math.max(removes.length, adds.length);
    for (let k = 0; k < pairLen; k += 1) {
      rows.push({
        left: removes[k] || null,
        right: adds[k] || null,
      });
    }
  }
  return rows;
}

export function buildInitialWikiGardenFromLegacy(legacyPosts = [], legacyReqs = []) {
  const articles = [];
  const versions = [];
  const attachments = [];

  (legacyPosts || []).forEach((p, idx) => {
    const slug = slugify(p.slug || p.title) || `article-${idx + 1}`;
    const emojis = ['🚀', '📝', '🧠', '💡', '🛠️', '🌱'];
    const rawContent = String(p.content || '');
    const enrichedContent = rawContent.includes('#')
      ? rawContent
      : `## Overview\n\n${rawContent}\n\n## Key Takeaways\n\n- Share concrete steps and links when contributing updates.\n- Request an edit if anything changes.`;
    const createdAt = p.createdAt ? `${p.createdAt}T09:00:00Z` : new Date().toISOString();
    const updatedAt = p.updatedAt ? `${p.updatedAt}T10:00:00Z` : createdAt;
    const contribList = Array.isArray(p.contributors) ? p.contributors : [];
    if (p.lastEditedBy && !contribList.some((c) => c.name === p.lastEditedBy)) {
      contribList.push({ id: `contrib-${slug}`, name: p.lastEditedBy, role: 'Member' });
    }

    const articleId = p.id || `art-${slug}`;
    articles.push({
      id: articleId,
      slug,
      title: p.title,
      summary: p.summary || rawContent.split('\n')[0]?.slice(0, 140) || 'Cohort guide and notes.',
      category: p.category || 'General',
      tags: Array.isArray(p.tags) && p.tags.length > 0 ? p.tags : [p.category || 'General', 'Guide'],
      emoji: p.emoji || emojis[idx % emojis.length],
      content: enrichedContent,
      version: Number(p.version || 1),
      originGroupId: p.originGroupId || null,
      ownerId: p.ownerId || p.authorId || 'lead',
      ownerName: p.ownerName || p.authorName || 'Member',
      ownerRole: p.ownerRole || p.authorRole || 'Team Lead',
      contributors: contribList,
      archived: Boolean(p.archived),
      createdAt,
      updatedAt,
    });

    versions.push({
      id: `ver-${articleId}-1`,
      articleId,
      version: 1,
      title: p.title,
      summary: p.summary || rawContent.split('\n')[0]?.slice(0, 140) || 'Cohort guide and notes.',
      content: enrichedContent,
      editorId: p.ownerId || p.authorId || 'lead',
      editorName: p.ownerName || p.authorName || 'Member',
      note: 'Initial article published',
      createdAt,
    });

    if (p.attachment) {
      attachments.push({
        id: p.attachment.id || `att-${articleId}-1`,
        articleId,
        fileName: p.attachment.name,
        fileSize: (p.attachment.sizeKb || 1) * 1024,
        mimeType: p.attachment.mimeType || 'application/octet-stream',
        storagePath: '',
        previewText: p.attachment.content || '',
        dataUrl: p.attachment.dataUrl || '',
        uploadedBy: p.ownerId || p.authorId || 'lead',
        createdAt,
      });
    }
  });

  const editRequests = (legacyReqs || []).map((r) => ({
    id: r.id,
    articleId: r.wikiId || r.articleId,
    baseVersion: r.baseVersion || 1,
    proposedTitle: r.proposedTitle,
    proposedContent: r.proposedContent,
    note: r.reason || r.note || 'Suggested correction',
    requesterId: r.requesterId,
    requesterName: r.requesterName,
    requesterRole: r.requesterRole || 'Student',
    status: r.status === 'rejected' ? 'declined' : r.status || 'pending',
    reviewerComment: r.reviewerComment || '',
    createdAt: r.createdAt ? `${r.createdAt}T11:00:00Z` : new Date().toISOString(),
    reviewedAt: r.reviewedAt || null,
  }));

  return { articles, versions, editRequests, attachments };
}

// ============================================================================
// Supabase Relational & Storage Operations (used when tables & session exist)
// ============================================================================

export async function isSupabaseWikiAvailable() {
  if (!isSupabaseConfigured || !supabase) return false;
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData?.session?.user) return false;
    const { error } = await supabase.from('wiki_articles').select('id').limit(1);
    return !error;
  } catch {
    return false;
  }
}

function mapDbArticle(row) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary || '',
    category: row.category || 'General',
    tags: Array.isArray(row.tags) ? row.tags : [],
    emoji: row.emoji || '📝',
    content: row.content || '',
    version: row.version || 1,
    originGroupId: row.origin_group_id || null,
    ownerId: row.owner_id,
    ownerName: row.owner_name || 'Member',
    ownerRole: row.owner_role || 'student',
    contributors: Array.isArray(row.contributors) ? row.contributors : [],
    archived: Boolean(row.archived),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapDbVersion(row) {
  return {
    id: row.id,
    articleId: row.article_id,
    version: row.version,
    title: row.title,
    summary: row.summary || '',
    content: row.content || '',
    editorId: row.editor_id,
    editorName: row.editor_name || 'Member',
    note: row.note || '',
    createdAt: row.created_at,
  };
}

function mapDbEditRequest(row) {
  return {
    id: row.id,
    articleId: row.article_id,
    baseVersion: row.base_version,
    proposedTitle: row.proposed_title,
    proposedContent: row.proposed_content,
    note: row.note || '',
    requesterId: row.requester_id,
    requesterName: row.requester_name || 'Member',
    requesterRole: row.requester_role || 'student',
    status: row.status,
    reviewerId: row.reviewer_id || null,
    reviewerComment: row.reviewer_comment || '',
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at || null,
  };
}

function mapDbAttachment(row) {
  return {
    id: row.id,
    articleId: row.article_id,
    fileName: row.file_name,
    fileSize: row.file_size,
    mimeType: row.mime_type || 'application/octet-stream',
    storagePath: row.storage_path,
    uploadedBy: row.uploaded_by,
    createdAt: row.created_at,
  };
}

export async function fetchAllSupabaseWiki() {
  const [artRes, verRes, reqRes, attRes] = await Promise.all([
    supabase.from('wiki_articles').select('*').order('updated_at', { ascending: false }),
    supabase.from('wiki_versions').select('*').order('version', { ascending: false }),
    supabase.from('wiki_edit_requests').select('*').order('created_at', { ascending: false }),
    supabase.from('wiki_attachments').select('*').order('created_at', { ascending: true }),
  ]);

  if (artRes.error) throw artRes.error;

  return {
    articles: (artRes.data || []).map(mapDbArticle),
    versions: (verRes.data || []).map(mapDbVersion),
    editRequests: (reqRes.data || []).map(mapDbEditRequest),
    attachments: (attRes.data || []).map(mapDbAttachment),
  };
}

export async function uploadFilesToSupabaseWiki(articleId, files, uploaderId) {
  const uploaded = [];
  for (const file of files) {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, '_');
    const storagePath = `${articleId}/${crypto.randomUUID()}-${safeName}`;
    const { error: upErr } = await supabase.storage
      .from('wiki-files')
      .upload(storagePath, file, { upsert: false, contentType: file.type || undefined });
    if (upErr) throw upErr;

    const { data: attRow, error: attErr } = await supabase
      .from('wiki_attachments')
      .insert({
        article_id: articleId,
        file_name: file.name,
        file_size: file.size,
        mime_type: file.type || 'application/octet-stream',
        storage_path: storagePath,
        uploaded_by: uploaderId,
      })
      .select()
      .single();
    if (attErr) throw attErr;
    uploaded.push(mapDbAttachment(attRow));
  }
  return uploaded;
}

export async function getWikiAttachmentDownloadUrl(att) {
  if (att.dataUrl) return att.dataUrl;
  if (!att.storagePath || !supabase) return null;
  const { data, error } = await supabase.storage
    .from('wiki-files')
    .createSignedUrl(att.storagePath, 300, { download: att.fileName });
  if (error) throw error;
  return data?.signedUrl || null;
}

export async function fileToAttachmentRecord(articleId, file, uploaderId) {
  const isTextLike =
    file.type?.startsWith('text/') || /\.(txt|csv|md|json)$/i.test(file.name || '');
  const previewText = isTextLike ? await file.text().catch(() => '') : '';
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve({
        id: `att-${crypto.randomUUID()}`,
        articleId,
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type || 'application/octet-stream',
        storagePath: `${articleId}/${crypto.randomUUID()}-${file.name}`,
        previewText,
        dataUrl: typeof reader.result === 'string' ? reader.result : '',
        uploadedBy: uploaderId,
        createdAt: new Date().toISOString(),
      });
    };
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });
}
