import type { MDXComponents } from 'mdx/types';

/**
 * Global MDX element styles for blog articles. Required by `@next/mdx` with the
 * App Router. Kept to plain, readable prose in the brand's text styles.
 */
const components: MDXComponents = {
  h2: ({ children }) => <h2 className="mt-8 text-2xl font-extrabold">{children}</h2>,
  h3: ({ children }) => <h3 className="mt-6 text-xl font-extrabold">{children}</h3>,
  p: ({ children }) => <p className="mt-3 text-[16px] leading-relaxed text-ink-2">{children}</p>,
  ul: ({ children }) => <ul className="mt-3 list-disc space-y-1 pl-5 text-[16px] text-ink-2">{children}</ul>,
  a: ({ href, children }) => (
    <a href={href as string} className="underline">
      {children}
    </a>
  ),
};

export function useMDXComponents(): MDXComponents {
  return components;
}
