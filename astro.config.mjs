// @ts-check
import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
	site: 'https://snd-07.github.io',
	build: {
		// /repros.html のように出力して、旧サイトと同じURLを保つ
		format: 'file',
	},
});
