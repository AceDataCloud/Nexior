# Studio token exchange

Only the signed-in server response `config.features['api-token-exchange'] === true` enables exchange. The existing credential and API-key flow stays available when false or omitted. No client preview overrides it.

Use metadata-only application listings. Select the holder’s eligible site credential first, then an eligible credential without a host. A first-time owner can request a keyless credential through the existing credentials endpoint with `exchange_only: true`. A grantee cannot create one. The Auth exchange uses the current login and `{credential_id}`. Wallet identity and each realtime handshake request their own audience. An exchange failure never creates a permanent key or retries a paid submission.

The opaque selection in Vuex is useful only within the current page. API tokens remain in memory. Switching accounts or signing out clears the exchange cache. Keep trusted HTTPS site origins registered on Platform, Auth and Gateway. Register `app://bundle` explicitly for Electron. The renderer renews the scheduler's API token in memory. When local tasks are tracked, closing the window keeps the renderer hidden. Quitting ends the in-memory session. Restart and sign in again if the tray reports signed out. No new end-session endpoint, persistent login copy or device credential is used.

Scheduled tasks use the same authenticated API calls. Existing tasks can be moved to credential-ID execution with explicit confirmation on the task details page. For user-funded Poivelle confirmation, the worker receives `exchange_only: true` and the original confirmation fields. Roll out server support for these paths before enabling the flag.
