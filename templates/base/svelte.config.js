import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

const dev = process.argv.includes('dev');

/** @type {import('@sveltejs/kit').Config} */
const config = {
  preprocess: vitePreprocess(),
  kit: {
    adapter: adapter({
      pages: 'build',
      assets: 'build',
      fallback: undefined,
      precompress: false,
      strict: true
    }),
    paths: {
      // For GitHub Pages: set BASE_PATH=/your-repo at build time.
      // For a root-domain deploy: leave BASE_PATH unset.
      base: dev ? '' : (process.env.BASE_PATH ?? '')
    },
    prerender: {
      handleHttpError: 'warn'
    }
  }
};

export default config;
