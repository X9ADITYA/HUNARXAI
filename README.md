<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/fcd71dc9-5f68-46c4-871d-924a8046ac74

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## Frontend foundation

- The existing experience is available at `/student`; the foundation registers the planned student, employer, and reviewer paths without replacing the existing screens.
- Unimplemented feature routes intentionally show placeholders until their prompt is completed.
- Set `VITE_USE_MOCKS=true` to select mock mode. Until the shared OpenAPI contract is available, mock API calls return an explicit `MOCK_NOT_CONFIGURED` error rather than fabricated data.
- Set `VITE_API_URL` before using the real API client. All network requests go through `src/api/client.ts`.
- Run `npm run test` for focused foundation tests and `npm run build` for the production build.
- Run `npm run gen:api` after adding `../contracts/openapi.yaml`; generation reports a clear blocker while that contract is absent.
- The PWA service worker precaches built application assets only. It has no API runtime cache.
