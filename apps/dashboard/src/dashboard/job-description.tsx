import type { Components } from 'react-markdown';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { safeExternalUrl } from './jobs.js';

export interface JobDescriptionProps {
  description: string | null;
  postingUrl: string | null;
}

const MARKDOWN =
  'max-w-[68ch] type-body text-label leading-[1.65] [overflow-wrap:anywhere] [&>*:first-child]:mt-0 [&>*:last-child]:mb-0 [&_h1]:text-(length:--type-title-2) [&_h1]:leading-(--type-title-2--line-height) [&_h2]:text-(length:--type-title-3) [&_h2]:leading-(--type-title-3--line-height) [&_:is(h3,h4,h5,h6)]:text-(length:--type-body) [&_:is(h3,h4,h5,h6)]:leading-(--type-body--line-height) [&_:is(h1,h2,h3,h4,h5,h6)]:mt-6 [&_:is(h1,h2,h3,h4,h5,h6)]:mb-2 [&_:is(h1,h2,h3,h4,h5,h6)]:text-label [&_:is(h1,h2,h3,h4,h5,h6)]:font-semibold [&_:is(h1,h2,h3,h4,h5,h6)]:text-balance [&_:is(h1,h2,h3,h4,h5,h6)]:tracking-[-0.01em] [&_p]:m-0 [&_p]:mb-3 [&_:is(ul,ol)]:m-0 [&_:is(ul,ol)]:mb-4 [&_:is(ul,ol)]:pl-5 [&_ul]:list-disc [&_ol]:list-decimal [&_:is(ul,ol)_ul]:[list-style-type:circle] [&_:is(ul,ol)_:is(ul,ol)_ul]:[list-style-type:square] [&_li]:mb-1 [&_li>p]:mb-1 [&_img]:inline [&_img]:align-baseline [&_input[type=checkbox]]:m-0.75 [&_input[type=checkbox]]:ml-1 [&_a]:text-link [&_a]:underline [&_a]:underline-offset-2 [&_a:hover]:opacity-85 [&_strong]:text-label [&_strong]:font-semibold [&_blockquote]:my-4 [&_blockquote]:px-4 [&_blockquote]:py-3 [&_blockquote]:rounded-sm [&_blockquote]:border [&_blockquote]:border-separator [&_blockquote]:bg-surface-sunken [&_blockquote]:text-label-secondary [&_code]:px-1 [&_code]:py-0.25 [&_code]:rounded-xs [&_code]:bg-surface-sunken [&_code]:font-mono [&_code]:text-[0.78125rem] [&_pre]:my-4 [&_pre]:px-4 [&_pre]:py-3 [&_pre]:rounded-sm [&_pre]:border [&_pre]:border-separator [&_pre]:bg-surface-sunken [&_pre]:overflow-x-auto [&_pre>code]:p-0 [&_pre>code]:bg-transparent [&_hr]:my-5 [&_hr]:border-t [&_hr]:border-separator [&_table]:w-full [&_table]:border-collapse [&_table]:text-(length:--type-callout) [&_table]:tabular-nums [&_:is(th,td)]:px-3 [&_:is(th,td)]:py-2 [&_:is(th,td)]:border-b [&_:is(th,td)]:border-separator [&_:is(th,td)]:text-left [&_th]:bg-surface-sunken [&_th]:text-label [&_th]:font-semibold';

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
      <div className="my-4 overflow-x-auto">
        <table>{children}</table>
      </div>
    );
  },
};

export function JobDescription({ description, postingUrl }: JobDescriptionProps) {
  const content = description?.trim();
  if (!content) {
    return (
      <div className="grid gap-2">
        <p className="m-0 type-body text-label-secondary">No description was included with this listing.</p>
        {postingUrl && (
          <a className="w-fit type-callout text-link underline underline-offset-2" href={postingUrl} target="_blank" rel="noopener noreferrer">
            Read the full listing on the employer’s site
          </a>
        )}
      </div>
    );
  }

  return (
    <div className={MARKDOWN}>
      <Markdown remarkPlugins={[remarkGfm]} components={MARKDOWN_COMPONENTS}>
        {content}
      </Markdown>
    </div>
  );
}
