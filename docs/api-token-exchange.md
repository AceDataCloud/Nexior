# Studio credential selection

Use the existing server rollout `api-key-once`. No separate Studio exchange flag is required.
A credential marked `token_once: true` must exchange even after the holder leaves the rollout. A digest-backed key cannot be read back. A null token by itself does not authorize exchange. Ordinary unprotected selections keep using the saved key.

On application selection each service picks a credential held by the signed-in user for the current origin, then a personal credential without a host. Only the owner can create one on first use. The original creation response may contain both `token_once` and a plaintext key. For a protected selection take the ID and ignore the key.

Exchange the login bearer and `{credential_id}` at `POST /api/v1/auth/exchange/` during selection. Store the returned JWT in the service's in-memory `credential.token` on a separate credential object. Leave the application list untouched. Services selecting the same credential can reuse a valid JWT. A different credential needs its own token. Switching one service cannot replace the others' selections. On renewal, compare selections by user, application and credential IDs so the page keeps its drafts and in-flight results.

Expired JWTs renew before ordinary API use. Never retry a paid request automatically. Clear the cache on account changes. Cached configuration cannot opt in, and the new bearer never enters local storage, examples, external requests or offline tasks. Legacy offline keys remain available with protection off.

Realtime, x402 and scheduled execution still require their original key. Verify those paths separately before expanding one-time visibility. Deploy the compatible Auth and Gateway first, and keep verification available for protected credentials after rollback.
