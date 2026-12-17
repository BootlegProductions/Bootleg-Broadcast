# Optional “watching now” counter

This is a Cloudflare Worker with one SQLite-backed Durable Object. It is separate from the GitHub Pages site and can be deployed on the Workers Free plan. Keep that plan (no automatic billing); if the free quota is reached the site hides the count rather than affecting playback. Check the [current Cloudflare pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) before enabling it.

1. Sign in to the account that will own the Worker and enable its free workers.dev address. Use a supported Node version and Wrangler. From this folder run `npx wrangler deploy`; review the account and keep it on Free.
2. Test the endpoint. Send a browser POST with a fresh UUID v4 string as its plain-text body from the Broadcast origin above. Expect HTTP 200 and an integer `viewers`. A foreign origin must get HTTP 403. An opaque/default URL or a GET must not create a session.
3. Set `presenceEndpoint` in `hosting-config.js` to the deployed HTTPS URL plus `/watching-now`, then verify the actual live page with two different facing tabs/devices, TV playing. Use a tab on each device so both are visible. Confirm paused/backgrounded clients disappear from the next count after ~2 minutes. Confirm a network error hides the badge and doesn't stop the TV.
4. To disable instantly for new page loads remove `presenceEndpoint`. Disable the Worker too if rollback is permanent.

## Counting and data

One tab is one session, not necessarily one person. The homepage only sends a random ID in memory, never a username, programme, IP address or lasting tracking cookie. It sends while visible and playing, starts a fresh ID on reload and refreshes once each minute. Paused, closed or hidden clients age out after about two minutes; short buffering may count as watching. Embedded TVs do not participate. The public badge is shown on the remote during playback; it is hidden rather than guessing at a count during an outage. Hourly and daily audience metrics are separate.

The Worker edge uses the connection IP for rate limiting and the backend stores only each ephemeral random ID and its expiry; it deletes stale rows after expiry. No Worker observability/analytics logs are enabled in this config. Cloudflare still necessarily sees connection data as network operator. Keep the disclosure in the TV help if enabling this feature. A signed-in watcher account is not required. The site origin check prevents untrusted web pages from sending accepted sessions, but a hand-crafted spoofed request can still attempt to inflate the counter. Edge limiting and bounded session storage mitigate abuse; do not use it for billing or capacity decisions.
