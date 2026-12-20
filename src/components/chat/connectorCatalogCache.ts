/**
 * In-process cache for AuthBackend's connector catalog (
 * `GET /api/v1/connectors/<id>/`, legacy alias
 * `GET /api/v1/connections/catalog/<id>/`). The consent card renders
 * the upstream brand (logo, localized name, permission descriptions)
 * instead of the opaque catalog identifier the worker emits — see
 * `IConsentRequestEntry.catalog_id`.
 *
 * Why module-level instead of a Vuex module:
 * - The cache is read-only side data and never round-trips back to a
 *   persistence layer. A full Vuex module would add 5+ files and force
 *   wiring into `store/common/{models,state}.ts`; an in-memory `Map` is
 *   sufficient because the data is small (one row per catalog id) and
 *   non-sensitive.
 * - Surviving across consent-card remounts is enough — once the user
 *   reloads the chat tab the catalog will be refetched, which is fine
 *   because the upstream payload rarely changes.
 *
 * Auth: Nexior's `Authorization: Bearer <access_token>` is an AuthBackend
 * JWT (minted by `POST /sso/v1/token`), so the same token works against
 * `auth.acedata.cloud` directly. We reuse the existing `httpClient`
 * instance from `@/operators/common` which already injects the bearer
 * token, fingerprint, x-user-id and accept-language headers — the only
 * override is `baseURL`, which points at AuthBackend instead of
 * PlatformBackend for this single endpoint.
 */
import { httpClient } from '@/operators/common';
import { getBaseUrlAuth } from '@/utils/baseUrl';
import { getConnectorSiteOrigin } from '@/utils/authHandoff';
import type { AxiosResponse } from 'axios';
import {
  connectionOperator,
  type IConnectorCatalogItem,
  type IConnectorConnectionMethod
} from '@/operators/connection';

/** Localized permission entry on a catalog row — mirrors AuthBackend's
 *  `IConnectorPermission` (server-side translated via Accept-Language). */
export interface IConnectorPermission {
  id: string;
  label: string;
  desc: string;
}

/** Subset of AuthBackend's `IConnectorCatalogItem` fields the consent card
 *  needs — there's no benefit to mirroring the entire schema. Adding more
 *  fields later is safe because the AuthBackend payload is a superset. */
export interface IConnectorCatalogSummary {
  id: string;
  identifier: string;
  name: string;
  short_description: string;
  icon_url: string;
  publisher: string;
  publisher_logo_url: string;
  permissions: IConnectorPermission[];
  connection_methods?: IConnectorConnectionMethod[];
  recommended_method_id?: string;
  auth_mode: string;
  /** `true` when the catalog row is in a state where the install endpoint
   *  will provision a connection (currently always `true` for visible
   *  rows, but the field is honored so a feature-flagged row doesn't
   *  break the flow). When `false` the card falls back to emitting the
   *  legacy `authorize` event so the AuthFrontend deep-link install page
   *  can render whatever non-self-serve copy it wants. */
  installable: boolean;
}

/** Response shape of AuthBackend's
 *  `POST /api/v1/connectors/<id>/install/` (legacy alias
 *  `POST /api/v1/connections/catalog/<id>/install/`). See
 *  `app.services.connector_catalog.install_for_user`. */
export interface IConnectorCatalogInstallResponse {
  type: 'redirect' | 'form' | 'active';
  /** Present iff `type === 'redirect'` — the upstream provider's OAuth
   *  authorize URL the browser should navigate to. */
  authorization_url?: string;
  handoff_token?: string;
  /** Present iff `type === 'form'` — credential schema the AuthFrontend
   *  BYOC dialog renders. The consent card does NOT handle this case
   *  inline; the parent emits the legacy `authorize` event and the user
   *  finishes BYOC on the AuthFrontend install page. */
  schema?: unknown;
}

/** Subset of AuthBackend's `IConnection` fields the consent card needs
 *  to detect which entries are now actively connected for the calling
 *  user. The full schema (profile, scopes, expires_at, …) is ignored —
 *  this is purely a presence + status check keyed on the connector
 *  identifier. */
export interface IUserConnectionSummary {
  id: string;
  /** Connector identifier (e.g. `acedatacloud/google-drive`).
   *  Empty string for legacy / non-connector installs — those rows can't
   *  match a consent entry's `connector` field so they're effectively
   *  ignored. */
  connector_identifier?: string;
  /** Backend ships both lowercase and uppercase variants — see
   *  AuthFrontend `ConnectionStatus`. Callers should compare
   *  case-insensitively. */
  status: string;
}

/** Fetch the calling user's connections from AuthBackend. Used by the
 *  consent card to refresh entry statuses after an OAuth round-trip —
 *  the worker-supplied `entry.status` is frozen at the moment the
 *  pending tool_use was emitted, so a successful install needs a live
 *  re-read to flip the card from "Authorize" to "Connected" + show
 *  the "Continue" CTA.
 *
 *  Throws on network / HTTP errors so the caller can decide whether
 *  to fall back to the stale status or surface a toast. */
export async function listMyConnections(): Promise<IUserConnectionSummary[]> {
  const response: AxiosResponse<IUserConnectionSummary[]> = await httpClient.get(`/connections/`, {
    baseURL: `${getBaseUrlAuth()}/api/v1`
  });
  return Array.isArray(response.data) ? response.data : [];
}

const cache = new Map<string, IConnectorCatalogSummary>();
const inFlight = new Map<string, Promise<IConnectorCatalogSummary | undefined>>();

/**
 * Fetch one catalog row by id, caching the result in-process. Concurrent
 * calls for the same id de-dupe to a single AuthBackend round-trip. On
 * error the cache stays empty so the next render-cycle retries
 * automatically.
 */
export async function getCatalogItem(catalogId: string): Promise<IConnectorCatalogSummary | undefined> {
  if (!catalogId) return undefined;
  const cached = cache.get(catalogId);
  if (cached) return cached;
  const existing = inFlight.get(catalogId);
  if (existing) return existing;
  const task = (async () => {
    try {
      const response: AxiosResponse<IConnectorCatalogSummary> = await httpClient.get(`/connectors/${catalogId}/`, {
        baseURL: `${getBaseUrlAuth()}/api/v1`
      });
      const item = response.data;
      cache.set(catalogId, item);
      return item;
    } catch (error) {
      // Logged but not surfaced — the card falls back to the slug.
      console.warn('connector catalog fetch failed', catalogId, error);
      return undefined;
    }
  })().finally(() => {
    inFlight.delete(catalogId);
  });
  inFlight.set(catalogId, task);
  return task;
}

/** Test / cleanup helper. */
export function clearConnectorCatalogCache(): void {
  cache.clear();
  inFlight.clear();
  clearComposerConnectorsCache();
}

export type IComposerConnector = Pick<IConnectorCatalogItem, 'id' | 'identifier' | 'name' | 'icon_url' | 'installed'>;

// User-scoped: caching the icon list module-level would otherwise leak one
// account's connectors into the next on a logout / account switch where the
// SPA stays alive (native/desktop auth popup). The cache is keyed on the
// user id and dropped the moment it changes.
let composerCache: IComposerConnector[] | null = null;
let composerCacheUserId: string | null = null;
let composerInFlight: Promise<IComposerConnector[]> | null = null;
// Monotonic fetch id — only the most recently started fetch may write the
// cache / clear the in-flight marker, so a slow earlier request can't clobber
// a newer `force` refresh (or a post-account-switch reload).
let composerGeneration = 0;

/** Drop any cached composer connector state. */
export function clearComposerConnectorsCache(): void {
  composerCache = null;
  composerCacheUserId = null;
  composerInFlight = null;
  composerGeneration++;
}

const PRIORITY_SUGGESTIONS = new Set(['google/gmail', 'microsoft/outlook']);

async function fetchComposerConnectors(): Promise<IComposerConnector[]> {
  const { data } = await connectionOperator.listCatalog({ sort: 'popular', limit: 200 });
  if (!Array.isArray(data?.items)) return [];
  const hasInstalled = data.items.some((item) => item?.installed);
  const items = data.items.filter(
    (item) =>
      item?.icon_url && item.identifier && (hasInstalled ? item.installed : item.is_featured && item.installable)
  );
  if (!hasInstalled && items.length) {
    // A custom connection or one outside this catalog page can still be active.
    const { data: connections } = await connectionOperator.list();
    if (!Array.isArray(connections) || connections.some((c) => c.status.toLowerCase() === 'active')) return [];
    items.sort(
      (a, b) => Number(PRIORITY_SUGGESTIONS.has(b.identifier)) - Number(PRIORITY_SUGGESTIONS.has(a.identifier))
    );
  }
  return items.map(({ id, identifier, name, icon_url, installed }) => ({ id, identifier, name, icon_url, installed }));
}

/** Show active connectors, or eligible suggestions for a signed-in user with no active connections. */
export async function listComposerConnectors(
  userId: string | null | undefined,
  force = false
): Promise<IComposerConnector[]> {
  const uid = userId ?? null;
  if (uid !== composerCacheUserId) {
    // Login / logout / account switch — discard the previous user's data and
    // invalidate any in-flight fetch so it can't write the new user's cache.
    composerCacheUserId = uid;
    composerCache = null;
    composerInFlight = null;
    composerGeneration++;
  }
  if (!uid) return [];
  if (!force && composerCache) return composerCache;
  // Coalesce concurrent callers — but only when NOT forcing. A `force` caller
  // (e.g. returning from the connections manager) must start a fresh request
  // rather than reuse an in-flight fetch that began before the change.
  if (!force && composerInFlight) return composerInFlight;
  const generation = ++composerGeneration;
  const task = (async () => {
    try {
      const list = await fetchComposerConnectors();
      // Cache only if this is still the most recent fetch for the same user —
      // so a slower earlier request can't clobber a newer `force` refresh.
      if (composerCacheUserId === uid && composerGeneration === generation) {
        composerCache = list;
      }
      return list;
    } catch (error) {
      console.warn('composer connectors fetch failed', error);
      return composerCacheUserId === uid ? (composerCache ?? []) : [];
    }
  })();
  composerInFlight = task;
  void task.finally(() => {
    if (composerGeneration === generation) {
      composerInFlight = null;
    }
  });
  return task;
}

/**
 * Provision (or kick off OAuth for) a connection for the calling user.
 * Mirrors AuthFrontend's `connectionOperator.installFromCatalog` — same
 * AuthBackend endpoint, same response shape.
 *
 * Throws on network / HTTP errors so the caller can fall back to the
 * worker-supplied `entry.install_url` deep-link (which AuthFrontend then
 * handles, including BYOC credential forms).
 */
export async function installFromCatalog(
  catalogId: string,
  payload: { scopes?: string[]; return_url: string; site_origin?: string }
): Promise<IConnectorCatalogInstallResponse> {
  const siteOrigin = getConnectorSiteOrigin();
  const response: AxiosResponse<IConnectorCatalogInstallResponse> = await httpClient.post(
    `/connectors/${catalogId}/install/`,
    { ...payload, ...(siteOrigin ? { site_origin: siteOrigin } : {}) },
    { baseURL: `${getBaseUrlAuth()}/api/v1` }
  );
  return response.data;
}
