# Services that need your own keys
FORME works without any of them: guests keep everything in the browser, and `npm run dev` offers accounts on this computer. A missing key is shown as "not connected", never faked. Put values in `.env.local` (this computer) or the host's settings (Vercel). Steps in full: `.env.example`.

## Ready in the code, waits for keys
| Variables | Unlocks | What you do |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `DATABASE_URL` (all four or none), with `APP_ORIGIN` and `APP_SECRET` | Accounts, and the rack, looks and pictures on every device, on the hosted site | Create a Supabase project, copy the four values, `supabase link`, `supabase db push`, set the site address and mail templates, make yourself a moderator |
| `CRON_SECRET` | Daily clean-up on Vercel: expired imports, deleted pictures, stuck jobs | Any long random text |
| `ANTHROPIC_API_KEY` | Reading outfit photos and the AI stylist with Claude. Without it: local rules and manual choice. Costs money per request | Make a key at Anthropic and set a spending limit |

The access rules are tested on a local Postgres (PGlite) with the same migrations. The hosted Supabase project itself has never been tried, because there is none. Try sign-up, the mail link and one picture there before inviting anyone.

## No variables yet: a connection has to be written first
Inventing names here would suggest that a key is enough. It is not: each needs an adapter written from the provider's own documentation, and one real call.

| Service | What it would add | Today | What you do |
|---|---|---|---|
| Try-on service (FASHN or Google) | AI pictures of an outfit | Clothes on the 3D mannequin, no AI pictures from a service | Choose one, read its price and photo terms, open an account |
| Shopee, Lazada, TikTok Shop | Name, price, variants and pictures from a product link | The link is recognised and kept; you add a screenshot or type the rest | Apply to the shop's affiliate or partner programme; its documentation opens after approval |

TikTok video links for outfit ideas already work without a key, through TikTok's public preview.

## Rules
- Only names that begin with `NEXT_PUBLIC_` may reach the browser. Never put a secret key in one, in a chat or in git.
- GitHub Pages has no server, so accounts and everything on this page need a host such as Vercel.
