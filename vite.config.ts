import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	worker: {
		// Automerge's WASM loader uses top-level await, which the default IIFE
		// worker bundle cannot represent.
		format: 'es'
	},
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},

			// Fully client-side app: pages are prerendered shells, and index.html is the
			// SPA fallback for dynamic routes (all data lives in localStorage).
			prerender: {
				// Dynamic routes (/gen/[gen], …) only exist client-side, so there is
				// nothing to crawl at build time — the fallback page serves them.
				handleUnseenRoutes: 'ignore'
			},
			adapter: adapter({ fallback: 'index.html' })
		})
	]
});
