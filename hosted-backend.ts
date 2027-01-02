// Lets a fresh clone use the AI with no API keys: when VITE_API_URL is blank,
// `npm run dev` sends /api to the online backend, which keeps the keys.
// Set VITE_API_URL in .env to use your own backend instead. Builds are not affected.
import {loadEnv, type Plugin} from 'vite';

const BACKEND = 'https://hunarx-9329.eastasia.cloudapp.azure.com';
// Firebase Hosting publishes the website's public sign-in settings here.
const SIGN_IN = 'https://hunarx-96baa.web.app/__/firebase/init.json';

export function hostedBackend(): Plugin {
  return {
    name: 'hosted-backend',
    apply: 'serve',
    async config(_, {mode, isPreview}) {
      if (mode !== 'development' || isPreview) return;
      const env = loadEnv(mode, process.cwd(), 'VITE_');
      if (env.VITE_API_URL || env.VITE_USE_MOCKS === 'true') return;

      // The page calls its own address, so the browser's cross-site rules do not apply.
      const define: Record<string, string> = {'import.meta.env.VITE_API_URL': 'globalThis.location.origin'};
      try {
        const reply = await fetch(SIGN_IN, {signal: AbortSignal.timeout(10_000)});
        if (!reply.ok) throw new Error(`status ${reply.status}`);
        const app = await reply.json();
        define['import.meta.env.VITE_FIREBASE_API_KEY'] = JSON.stringify(app.apiKey);
        define['import.meta.env.VITE_FIREBASE_AUTH_DOMAIN'] = JSON.stringify(app.authDomain);
        define['import.meta.env.VITE_FIREBASE_PROJECT_ID'] = JSON.stringify(app.projectId);
        define['import.meta.env.VITE_FIREBASE_APP_ID'] = JSON.stringify(app.appId);
      } catch (error) {
        console.warn(`Sign-in is off: could not read ${SIGN_IN} (${error}). Check the internet and restart.`);
      }
      console.log(`Using the online backend, no API keys needed: ${BACKEND}`);
      return {define, server: {proxy: {'/api': {target: BACKEND, changeOrigin: true}}}};
    },
  };
}
