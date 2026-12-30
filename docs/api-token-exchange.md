# Studio API token exchange

The signed-in Platform configuration enables this only when `config.features['api-token-exchange'] === true`. Missing or false keeps the existing API key flow. URL previews do not opt in. Cached configuration cannot enable exchange. Legacy key snapshots survive offline startup until the server explicitly opts the account in. Short-lived API tokens and temporary references never enter these snapshots.

Studio uses the existing application list. Select a personal Token held by the current user for this exact origin, then one without a host. Exclude expired, tagged, managed and delegated credentials. Only an owner without a matching personal credential can call the ordinary `POST /api/v1/credentials/` with `application_id` and `host`. The response may contain a key. Studio keeps only its ID and never retries creation after exchange denial.

Studio sends its existing login bearer and `{credential_id}` to Auth at `POST /api/v1/auth/exchange/`. Ordinary API calls, chat streaming and polling use a short-lived API JWT. Studio caches it in memory, renews before expiry and clears references when login changes. It never retries the original paid request.

Realtime, wallet and scheduled execution still require a readable original API key. No API JWT goes to the desktop scheduler, an offline worker, or a code example. Poivelle retains its independent credential flow. Verify these separate flows before increasing one-time key rollout. Disabling exchange cannot recover protected key material.
