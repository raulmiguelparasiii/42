# Atlas Comments deployment

Off by default. Do not enable until deployment, security checks and legal responsibilities have been assessed.

1. Create a D1 database in the Cloudflare account (e.g. structure-discussion).
2. Add the D1 binding COMMENTS_DB to wrangler.jsonc using its real database UUID. Do not invent a UUID.
3. Apply comments/schema.sql to the remote database: wrangler d1 execute structure-discussion --remote --file=comments/schema.sql
4. Set COMMENTS_RATE_SECRET using wrangler secret put COMMENTS_RATE_SECRET (a long random secret; never commit it). Configure Cloudflare edge rate limiting for /api/comments/*, especially post and edit. Avoid logging request bodies/Authorization. The API limits writes to three/minute/identity and twelve/minute/short-lived network bucket. No permanent IP addresses are attached to posts; Cloudflare may separately process network information.
5. To enable: UPDATE settings SET value='1' WHERE key='enabled'; To disable: UPDATE settings SET value='0' WHERE key='enabled'; Run in D1 console or via wrangler d1 execute. Every API request checks this switch; stored comments are untouched.
6. Export database backups independently. There is no expiration mechanism. Storage/usage limits are finite.

A browser-held 256-bit secret authenticates authors; a derived public 96-bit identifier is displayed compactly as a full 16-character URL-safe encoding. Clearing local storage or using a different device creates a new identity. The nickname persists locally and each published message preserves its historical nickname. No routine editorial moderation. The disclaimer is not a legal immunity or a guarantee of anonymity from infrastructure operators.

Participation Distribution groups by shared anonymous ID, normalized matching text, or matching sets of at least six distinctive words within a case-sensitive tag. Connected matches form clusters. It does not establish coordination, bots, or real human diversity. The bar is 4px; large distributions show the largest 200 groups and a remainder control. Review high-volume performance before a major release.

Comments are online-only. Both service workers bypass the live API; the Atlas and paper remain offline-capable. Permalinks use /atlas/?comment=ID.

The automated checks use a local SQLite-backed D1-shaped adapter and browser tests against a local static server, not the production Cloudflare database. Mobile software-keyboard behavior and production rate limiting still require real-device/deployment verification.

A contributor may withdraw their most recent ever-published comment only if nobody has ever replied to it. The atomic server check retains a minimal nonpublic ordering/reply record even after withdrawal, while deleting its text, corrections and tags and recomputing affected participation groups. Backups may still contain earlier versions. Do not use the initial schema as an in-place migration on an already provisioned database; this branch has not been deployed. Comments are never included in the PWA download; only the user's draft and anonymous identity persist locally. Offline status has its own message, distinct from a legal shutdown.
