# Mandhi Space player shops

## Deployment

Deploy this commit to the existing Render Node service using `npm ci` and `npm start`. Keep the existing `SUPABASE_URL` and `SUPABASE_SECRET_KEY` settings. Open `/shops`, or choose **Player shops** in the main game. No additional SQL migration, phone app, or desktop installation is required.

Run exactly one active game-server process. The existing game uses an in-memory account cache, and this update uses its serialized write queue. Do not enable multiple replicas or Node cluster workers. For a rolling deployment, stop/drain the previous process before the new process accepts writes. A future multi-instance deployment requires database-owned account mutations for every account operation, not just shop payments.

Local development can use the existing local account file. Render must use Supabase for durable saves.

## Player flow

1. Sign in with the existing game account, or continue with the same browser's guest account.
2. Choose **Open my shop**. Each account owns one shop, with a permanent plot number. Districts contain up to 40 shops. Shops are not stacked on existing plots.
3. **Edit shop and menu** changes the name and 1–30 dishes with whole-coin prices. Only the authenticated owner can save changes. An old editor cannot overwrite a newer menu.
4. **Copy invitation** shares a visitor link, never the private claim token. A visitor can enter the dining room, select quantities, pay and receive a meal. The owner receives the same number of virtual coins.
5. **View dining room** shows the 3D interior; drag to look around. **Menu** returns to ordering. This district is a separate shop browsing/ordering scene; the existing cities retain their multiplayer walking, voice and group restaurant flows. Shared avatar movement and group split-bill dining inside player shops are not implemented by this update.

All prices are calculated on the server from the current menu. The server checks balances, menu revisions, quantities and ownership. A purchase updates both accounts in one database statement, records both histories, and uses a monotonically increasing buyer purchase sequence plus request ID to prevent repeat charges. An uncertain save triggers a reload before the next write. The browser retains its pending purchase until the outcome can be checked. No real money is collected.

## Instagram claim bridge

Ordinary players can open their own shop without Instagram. A private Instagram claim link can bind one Instagram-scoped user ID to one game account/shop. The signed token lasts seven days; forwarding it allows its recipient to claim it, so send it only in the intended user's DM. Claiming an already-owned shop never transfers ownership. The link does not prove that someone follows the page.

For an authorized messaging service, set two separate random server secrets of at least 32 characters in Render:

- `SHOP_CLAIM_SECRET`: signs claim links; rotating it invalidates outstanding links.
- `SHOP_CLAIM_ADMIN_TOKEN`: authorizes the server-to-server claim-link endpoint.

The automation sends `POST /api/shop-claims` with `Authorization: Bearer <SHOP_CLAIM_ADMIN_TOKEN>` and JSON `{"instagramUserId":"<numeric scoped ID from the authenticated message event>"}`. The response contains a relative `path`; prefix it with the configured public game origin and DM it to that same person. Never put either secret in browser code, GitHub, or a shared invitation.

The Instagram signature parser/router included in this repository remains **unmounted**. Live Instagram delivery, Meta app authorization, messaging permissions, webhook subscription and a durable delivery queue still need to be connected. This update does not claim to send DMs or detect new followers. Do not mount the draft router with a non-durable handler. Instagram account passwords are not used by this integration.

## Verification

- `npm test`: account storage, existing multiplayer/regression checks, webhook parser, claims, ownership, concurrent purchases, persistence failures, and restart recovery.
- `npm run test:shops-browser`: real desktop owner editing and mobile visitor purchasing with Microsoft Edge installed. For an installed Chrome browser, set `BROWSER_CHANNEL=chrome`. This starts an isolated local server with temporary test accounts, never production data.
- Optional: set `SHOP_SCREENSHOT_DIR` to an existing local directory to save desktop/mobile verification screenshots.

The test suite simulates Supabase's HTTP storage interface, including writes that commit but return an error. It does not replace a production smoke test after deployment.
