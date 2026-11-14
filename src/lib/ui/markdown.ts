import { marked } from 'marked';

marked.setOptions({ gfm: true, breaks: true });

/** Render user-authored markdown (their own notes) to HTML. */
export function renderMarkdown(markdown: string): string {
	return marked.parse(markdown) as string;
}

/** Render markdown without wrapping it in a paragraph. */
export function renderInline(markdown: string): string {
	return marked.parseInline(markdown) as string;
}
