# FORME security and privacy

Owner: agent 9. Helpers: `src/server/security`. Tests: `tests/security`.

## What is protected
Body measurements and weight, photos (closet, imports), wardrobe and looks, account credentials, and the server's keys. FORME works without an account; then everything stays in the browser and none of the server parts below are used.

## Who might attack
A visitor without an account, a signed-in person reaching for someone else's data, another website open in the same browser, a hostile image or link, and a leaked database copy. Not covered: a compromised device or browser extension, and a dishonest operator of the server or of Supabase.

## Controls
| Risk | Control | Checked by |
|---|---|---|
| Reading or changing another person's data | Every query runs as the signed-in person's database role; row level security on every table; internal tables have no grants. Someone else's id answers 404, like a missing one | `database.test.ts`: every table with an owner, by direct SQL, as another person and as a visitor. `isolation.test.ts`: the API routes, with two accounts |
| Approving your own post, reading a moderator's tools | Status columns are not granted; moderation runs in a function that checks the role | `database.test.ts` |
| Script injection | React escapes text; CSP with a fresh nonce per page, no inline scripts, no eval in production | `helpers.test.ts`; real browser: 0 violations with 3D running |
| Another site acting for the visitor (CSRF) | Mutations need a matching Origin and `Sec-Fetch-Site: same-origin`; JSON content type required; SameSite cookies | `helpers.test.ts` |
| Framing, type sniffing, referrer leaks | `frame-ancestors 'none'`, `nosniff`, referrer reduced to the origin, API answers sandboxed | `helpers.test.ts` |
| Hostile files | First bytes decide the type (JPEG, PNG, WebP, AVIF); 4 MB, 40 megapixels, 10 s of decoding; redrawn as WebP, which removes EXIF, GPS and anything appended | `helpers.test.ts`: SVG, HTML, programs, wrong type, damaged file, 81 megapixel bomb, endless body |
| Links that reach internal services (SSRF) | https only, exact host list, public addresses only, the socket gets the checked address (no second lookup), each redirect checked again, limits on time and size | `helpers.test.ts`: 17 hostile links, 22 private addresses, redirects, rebinding |
| Our server used against other sites, or stopped by a hostile page | Pages people paste: every public name, never a marketplace; robots.txt per host; every host counted; 20 s for a whole lookup; pictures only through links we signed, for an hour, redrawn; page and robots.txt parsers run in linear time | `links.test.ts` (local hostile server: endless, slow, silent, compressed, truncated, `101`), `shop-routes.test.ts` |
| Stolen or guessed media links | Private storage; signed links for at most one hour; the signature covers path and expiry; constant-time comparison | `helpers.test.ts` |
| Password guessing, abuse, cost | Limits per address and per person in Postgres; only a keyed hash of the address is stored; a process-local count takes over if the database fails | `helpers.test.ts`, `database.test.ts` |
| A stranger spending the AI budget | 500 Claude requests a day for the whole site, on top of the limit per address; counted only after consent and input checks. Photos go to Anthropic only after the person ticks the box, and are not stored | code review |
| A mail link that signs a visitor into someone else's account | A confirmation link signs in once, and only in the browser that signed up. A reset link works once, for an hour, and does not replace another person's session | `accounts.test.ts`, as attacks through the real routes; hosted Supabase was not available |
| Two people, one browser | A tab remembers whose data it holds: the account, and an owner key that is new after every erase. It checks both before it stores or sends, and reloads when they differ; the server refuses a change made for somebody else | `tabs.test.ts`, `tests/unit/two-people.test.ts` |
| Learning who has an account | Sign up, reset and resend answer alike for every address, in words, limits and time | `accounts.test.ts` |
| Links typed by a person or imported | Only http and https are stored or opened; TikTok links are rebuilt on the server from the post number | code review |
| Leaks through errors and logs | Unknown errors answer with a reference number only; log text is masked (emails, tokens, keys, row values, home folders) | `helpers.test.ts` |
| Leaked database copy | Passwords with scrypt (local) or Supabase Auth; session and share tokens stored as hashes | code review |

## Content security policy
Set in `src/proxy.ts`, built in `src/server/security/headers.ts`. What is open, and why: `wasm-unsafe-eval` (mesh decoder and local vision models; it allows WebAssembly, not JavaScript eval), `style-src 'unsafe-inline'` (style attributes and the dialog's scroll lock), `blob:` and `data:` for textures and picked photos, Open-Meteo (weather, once turned on), huggingface.co and hf.co (model download, once agreed), and a frame for the official TikTok player. A nonce needs pages rendered per request, so the root layout waits for `connection()`.

## Setup for deployment
- `APP_SECRET` (at least 32 random characters) and `APP_ORIGIN` are required. `CRON_SECRET` protects the cron route.
- In Supabase, turn off the Data API. FORME talks to the database directly, and the Data API would bypass the app's rate limits. Row level security would still hold.
- Set `TRUST_PROXY=1` only behind a proxy of your own that overwrites `X-Forwarded-For`.

## Known limits
- Whoever has the mail address of a person can use up its limit (8 sign-ins in 15 minutes, 5 mails an hour) and so delay that person's own sign-in or reset.
- In the production build the policy blocks one `eval`: zod tries it once and works without it. Nothing else was blocked on `/` and `/body`.
- Requests to foreign sites are counted per host name, so subdomains each get their own limit.
- `next dev` listens on the whole network. `/api/auth/dev-mail` then answers a neighbour who types a local host name, and with it any local account can be opened. Start it with `next dev -H 127.0.0.1` unless another device has to reach it. A production build never answers there.
- Local accounts write reset links as readable files into the data folder, also with a production build that opted in to local accounts. The database with everything those accounts hold lies in the same folder, so this gives a reader nothing new; such an installation is for one trusted computer only.
- Hosted Supabase was not available, so its auth, storage and pooler paths are untested.
- After signing out on another device, a Supabase access token still works until it expires (one hour by default).
- `style-src 'unsafe-inline'` would let injected markup change how a page looks. Injected markup itself is prevented by React.
- Data in the browser is not encrypted. Anyone who can use the browser profile can read it.
- Moderation depends on people. Nothing checks images automatically.
