Zad Al-Maarefa | Microsoft Store readiness patch

1) Extract package and copy offline.html, sw.js, prepare_microsoft_store.mjs to the ROOT of the EXISTING zad-almaarefa project, alongside index.html.
2) In that directory run: node prepare_microsoft_store.mjs
3) Upload only changed/new files to repository zadalmrfh-create/zad-almaarefa:
   - sw.js
   - offline.html
   - index.html (only if modified)
4) Do NOT upload .bak backup files.
5) Do NOT force push. Fetch/Pull and resolve conflicts first, or update the three files through GitHub web UI.
6) Open https://www.pwabuilder.com/ and scan https://zadalmrfh-create.github.io/zad-almaarefa/ after GitHub Pages deployment.
7) This pack is a technical improvement, NOT a Store submission and does not include a privacy policy or Microsoft-signed package.

NOTES: Does NOT cache private pages, requests, accounts or payment data. The offline page displays only when page navigation fails due to connectivity. Lessons remain online-only.
