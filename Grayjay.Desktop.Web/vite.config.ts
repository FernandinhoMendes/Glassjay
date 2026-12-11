import { defineConfig } from 'vite';
import solidPlugin from 'vite-plugin-solid';
import glassOriginal from './glass-original.mjs';
// import devtools from 'solid-devtools/vite';

export default defineConfig({
  base: '/web',
  plugins: [
    /* 
    Uncomment the following line to enable solid-devtools.
    For more info see https://github.com/thetarnav/solid-devtools/tree/main/packages/extension#readme
    */
    // devtools(),
    solidPlugin(),
  ],
  server: {
    port: 3000,
    hmr: {
      host: "localhost",
      port: 3000,
      protocol: "ws"
    }
  },
  // Glass build: the "Original" theme switches the glass restyles off (see glass-original.mjs).
  css: { postcss: { plugins: [glassOriginal()] } },
  build: {
    target: 'esnext',
  }
});
