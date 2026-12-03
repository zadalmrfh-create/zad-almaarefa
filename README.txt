Zad Al-Maarefa - Privacy-first quieter GA4 fix

1. Extract the ZIP.
2. Copy BOTH apply_zad_analytics_quiet_fix.mjs and zad-ga4-consent.js into the PROJECT ROOT folder (beside index.html).
3. Open terminal in that folder and run: node apply_zad_analytics_quiet_fix.mjs
4. Review modified index.html and assets/zad-ga4-consent.js, then upload these TWO files to GitHub in their original locations.
5. Test the live site: the large consent banner should be gone; a small 'privacy and analytics' button appears at bottom.
6. Inspect GA4 Realtime / Tag Assistant. Until affirmative consent, analytics_storage stays denied; Google may receive cookieless pings but full user-level stats are not guaranteed.
7. Backups created as index.html.bak and assets/zad-ga4-consent.js.bak; do not upload .bak files.

IMPORTANT: This does not secretly set analytics_storage=granted. It starts privacy-limited cookieless measurement, preserves user control, and does not touch Firebase/auth/booking.
