import type { Components } from 'react-markdown';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { safeExternalUrl } from './jobs.js';

export interface JobDescriptionProps {
  description: string | null;
  postingUrl: string | null;
}

const MARKDOWN_COMPONENTS: Components = {
  a({ href, children }) {
    const safeHref = safeExternalUrl(href);
    if (!safeHref) {
      return <span>{children}</span>;
    }
    return (
      <a href={safeHref} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  },
  table({ children }) {
    return (
      <div className="job-markdown__table-wrap">
        <table>{children}</table>
      </div>
    );
  },
};

export function JobDescription({ description, postingUrl }: JobDescriptionProps) {
  const content = description?.trim();
  if (!content) {
    return (
      <div className="job-markdown__empty">
        <p className="body dashboard__copy">No description was included with this listing.</p>
        {postingUrl && (
          <a className="callout job-markdown__fallback-link" href={postingUrl} target="_blank" rel="noopener noreferrer">
            Read the full listing on the employer’s site
          </a>
        )}
      </div>
    );
  }

  return (
    <div className="job-markdown">
      <Markdown remarkPlugins={[remarkGfm]} components={MARKDOWN_COMPONENTS}>
        {content}
      </Markdown>
    </div>
  );
}
