import React, { useMemo } from 'react';
import { useApp } from '../context/AppContext';
import WikiArticlePage from './wiki/WikiArticlePage';
import WikiHomePage from './wiki/WikiHomePage';
import WikiNewPage from './wiki/WikiNewPage';
import WikiSuggestionsPage from './wiki/WikiSuggestionsPage';

export default function GlobalWikiSection({ currentActor }) {
  const {
    data,
    wikiRoute,
    navigateWiki,
    wikiLoading,
    createWikiArticle,
    directEditWikiArticle,
    toggleArchiveWikiArticle,
    suggestWikiEdit,
    withdrawWikiEditSuggestion,
    acceptWikiEditSuggestion,
    declineWikiEditSuggestion,
    addWikiAttachments,
    removeWikiAttachment,
    downloadWikiAttachment,
  } = useApp();

  const articles = data.wikiArticles || [];
  const versions = data.wikiVersions || [];
  const editRequests = data.wikiEditRequests || [];
  const attachments = data.wikiAttachments || [];

  const isAdmin = currentActor?.role?.toLowerCase() === 'admin';

  const articlesById = useMemo(() => {
    const map = new Map();
    articles.forEach((a) => map.set(a.id, a));
    return map;
  }, [articles]);

  const pendingInboxCount = useMemo(
    () =>
      editRequests.filter((r) => {
        if (r.status !== 'pending') return false;
        const art = articlesById.get(r.articleId);
        if (!art) return false;
        return isAdmin || art.ownerId === currentActor?.id;
      }).length,
    [editRequests, articlesById, isAdmin, currentActor]
  );

  const myPendingCount = useMemo(
    () =>
      editRequests.filter(
        (r) => r.status === 'pending' && r.requesterId === currentActor?.id
      ).length,
    [editRequests, currentActor]
  );

  const cleanRoute = String(wikiRoute || '/wiki').replace(/\/+$/, '') || '/wiki';

  if (cleanRoute === '/wiki/new') {
    return (
      <WikiNewPage
        existingSlugs={articles.map((a) => a.slug)}
        userGroups={currentActor?.groups || []}
        onCreateArticle={(payload) =>
          createWikiArticle({ ...payload, actor: currentActor })
        }
        onNavigate={navigateWiki}
      />
    );
  }

  if (cleanRoute === '/wiki/suggestions') {
    return (
      <WikiSuggestionsPage
        articles={articles}
        editRequests={editRequests}
        currentActor={currentActor}
        onNavigate={navigateWiki}
        onAcceptSuggestion={(reqId, comment) =>
          acceptWikiEditSuggestion(reqId, comment, currentActor)
        }
        onDeclineSuggestion={(reqId, comment) =>
          declineWikiEditSuggestion(reqId, comment, currentActor)
        }
        onWithdrawSuggestion={(reqId) =>
          withdrawWikiEditSuggestion(reqId, currentActor)
        }
      />
    );
  }

  if (cleanRoute.startsWith('/wiki/') && cleanRoute !== '/wiki') {
    const slug = decodeURIComponent(cleanRoute.slice('/wiki/'.length));
    const article = articles.find((a) => a.slug === slug) || null;
    const articleVersions = article
      ? versions.filter((v) => v.articleId === article.id)
      : [];
    const articleAttachments = article
      ? attachments.filter((att) => att.articleId === article.id)
      : [];
    const articleRequests = article
      ? editRequests.filter((r) => r.articleId === article.id)
      : [];

    return (
      <WikiArticlePage
        article={article}
        versions={articleVersions}
        attachments={articleAttachments}
        articleRequests={articleRequests}
        teams={data.teams || []}
        currentActor={currentActor}
        onNavigate={navigateWiki}
        onDirectEdit={(payload) =>
          directEditWikiArticle({ ...payload, actor: currentActor })
        }
        onToggleArchive={(articleId, archived) =>
          toggleArchiveWikiArticle(articleId, archived, currentActor)
        }
        onSuggestEdit={(payload) =>
          suggestWikiEdit({ ...payload, actor: currentActor })
        }
        onWithdrawSuggestion={(reqId) =>
          withdrawWikiEditSuggestion(reqId, currentActor)
        }
        onAcceptSuggestion={(reqId, comment) =>
          acceptWikiEditSuggestion(reqId, comment, currentActor)
        }
        onDeclineSuggestion={(reqId, comment) =>
          declineWikiEditSuggestion(reqId, comment, currentActor)
        }
        onAddAttachments={(articleId, files) =>
          addWikiAttachments(articleId, files, currentActor)
        }
        onRemoveAttachment={(att) => removeWikiAttachment(att, currentActor)}
        onDownloadAttachment={downloadWikiAttachment}
      />
    );
  }

  return (
    <WikiHomePage
      articles={articles}
      loading={wikiLoading}
      currentActor={currentActor}
      pendingInboxCount={pendingInboxCount}
      myPendingCount={myPendingCount}
      onNavigate={navigateWiki}
    />
  );
}
