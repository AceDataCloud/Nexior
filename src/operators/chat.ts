import axios, { AxiosResponse } from 'axios';
import {
  ApiError,
  BaseError,
  IChatConversation,
  IChatConversationAction,
  IChatConversationOptions,
  IChatConversationRequest,
  IChatConversationResponse,
  IChatConversationsResponse,
  IChatShareResponse
} from '@/models';
import { BASE_URL_API, BASE_URL_X402, ERROR_CODE_API_ERROR, ERROR_CODE_CONTENT_TOO_LARGE } from '@/constants';
import { currentSiteOrigin } from '@/utils';
import { requireAccountToken, requireServiceToken } from '@/utils/requestAuth';
import { isBrowserToolExecutionState, sanitizeBrowserOrigin } from '@/utils/browserToolExecution';
import { scenarioPaymentState, setPreferredPaymentMode } from '@/utils/x402/scenarioPayment';
import { activeWalletRail } from '@/utils/x402/evmWallet';
import {
  continuousPaymentActive,
  continuousPaymentHeaders,
  refreshContinuousPaymentAuthorization,
  selectContinuousPayment
} from '@/utils/x402/continuousPayment';

/**
 * Headers carrying the calling Site's bare host for per-site chat state.
 */
function siteHeaders(): Record<string, string> {
  const origin = currentSiteOrigin();
  return origin ? { 'x-site-origin': origin } : {};
}

function normalizeChatError(status: number, code?: string, message?: string): BaseError {
  if (status === 413 || code === 'request_entity_too_large') {
    return new BaseError(status || 413, ERROR_CODE_CONTENT_TOO_LARGE, '');
  }
  return new BaseError(status || 500, code || ERROR_CODE_API_ERROR, message || 'An error occurred');
}

async function postChat(data: IChatConversationRequest, options: IChatConversationOptions, continuous: boolean) {
  const token = continuous ? options.token : requireServiceToken(options.token);
  const response = await fetch(`${continuous ? BASE_URL_X402 : BASE_URL_API}/aichat2/conversations`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      ...(continuous ? continuousPaymentHeaders(options.token) : {}),
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      ...siteHeaders()
    },
    signal: options.signal,
    body: JSON.stringify(data)
  });
  if (!response.ok) {
    const text = await response.text();
    const error = text ? JSON.parse(text)?.error : undefined;
    throw normalizeChatError(response.status, error?.code, error?.message);
  }
  return response;
}

async function openChatStream(data: IChatConversationRequest, options: IChatConversationOptions) {
  const walletMode = scenarioPaymentState('chat').mode === 'wallet';
  if (!walletMode) return postChat(data, options, false);

  if (activeWalletRail() === 'solana') {
    if (!continuousPaymentActive()) {
      const accountToken = requireAccountToken();
      const authorization = await refreshContinuousPaymentAuthorization(accountToken).catch(() => undefined);
      selectContinuousPayment(authorization?.state === 'active');
    }
    if (activeWalletRail() === 'solana' && continuousPaymentActive()) {
      try {
        return await postChat(data, options, true);
      } catch (error) {
        // Only the gateway's explicit pre-stream authorization rejection is safe to retry.
        if (!(error instanceof BaseError && error.status === 402 && error.code === 'payment_authorization_required')) {
          throw error;
        }
      }
    }
  }

  const confirmed = !options.signal?.aborted && (await options.confirmSwitchToCredits?.());
  if (options.signal?.aborted) throw new DOMException('Stopped', 'AbortError');
  if (!confirmed) throw new BaseError(402, 'payment_authorization_required', '');
  setPreferredPaymentMode('credits');
  return postChat(data, options, false);
}

class ChatOperator {
  async chatConversation(
    data: IChatConversationRequest,
    options: IChatConversationOptions
  ): Promise<IChatConversationResponse> {
    return new Promise(async (resolve, reject) => {
      try {
        const response = await openChatStream(data, options);
        if (!response.body) throw new ApiError('ReadableStream not supported.');

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let finalAnswer = '';
        let id: string | undefined;
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
          if (done && buffer) buffer += '\n';

          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            const trimmedLine = line.trim();
            if (!trimmedLine) continue;

            if (trimmedLine.startsWith('data: ')) {
              const subValue = trimmedLine.substring(6).trim();
              if (subValue === '[DONE]') {
                resolve({ answer: finalAnswer, delta_answer: '' });
                return;
              }
              try {
                const json = JSON.parse(subValue);
                const browserState =
                  json.execution_state ??
                  json.browser_state ??
                  (json.execution === 'browser' || json.type === 'browser_execution' ? json.state : undefined);
                if (json.delta_answer) {
                  finalAnswer += json.delta_answer;
                }
                if (json.id) {
                  id = json.id;
                }
                if (json.type === 'error') {
                  const errorMessage =
                    typeof json.message === 'string' && json.message.trim() ? json.message.trim() : 'An error occurred';
                  const errorStatus = typeof json.status === 'number' ? json.status : 500;
                  const errorCode = typeof json.code === 'string' ? json.code : ERROR_CODE_API_ERROR;
                  await reader.cancel().catch(() => undefined);
                  reject(normalizeChatError(errorStatus, errorCode, errorMessage));
                  return;
                }
                if (options?.stream) {
                  options.stream({
                    answer: finalAnswer,
                    delta_answer: json.delta_answer || '',
                    id,
                    // Forward aichat2 event types for tool-calling UI
                    type: json.type,
                    message: json.message,
                    tool_id: json.tool_id,
                    tool_name: json.tool_name,
                    tool_display_name: json.tool_display_name,
                    execution: json.type === 'browser_execution' ? 'browser' : json.execution,
                    execution_state: isBrowserToolExecutionState(browserState) ? browserState : undefined,
                    execution_sequence:
                      typeof json.execution_sequence === 'number' ? json.execution_sequence : undefined,
                    browser_session_id:
                      typeof json.browser_session_id === 'string' ? json.browser_session_id : undefined,
                    browser_call_id: typeof json.browser_call_id === 'string' ? json.browser_call_id : undefined,
                    wire_contract_digest:
                      typeof json.wire_contract_digest === 'string' ? json.wire_contract_digest : undefined,
                    facade_catalog_digest:
                      typeof json.facade_catalog_digest === 'string' ? json.facade_catalog_digest : undefined,
                    origin: sanitizeBrowserOrigin(json.origin),
                    input: json.input,
                    // Streamed tool-call arguments text (`tool_progress`); without
                    // this the running tool block renders empty while the model
                    // writes a large tool call.
                    progress: json.progress,
                    output: json.output,
                    is_error: json.is_error,
                    duration_ms: json.duration_ms,
                    content: json.content,
                    artifact: json.artifact,
                    card: json.card,
                    citation: json.citation,
                    payload: json.payload
                  });
                }
              } catch (err) {
                console.error('JSON parse error:', err);
              }
            }
          }
          if (done) break;
        }
        reject(normalizeChatError(500, 'stream_interrupted', 'The response stream ended before completion.'));
      } catch (error) {
        console.error('Error:', error);
        reject(error);
      }
    });
  }

  async getConversations(
    filter: {
      ids?: string[];
      applicationId?: string;
      userId?: string;
      /**
       * Provider bucket to scope the side-panel list (`chatgpt`, `claude`,
       * `gemini`, `grok`, `kimi`, `glm`, `deepseek`). Strongly recommended
       * — without it the worker returns every conversation across every
       * scenario, which can be hundreds of rows.
       */
      modelGroup?: string;
      /** Filter by exact model name (rarely needed; modelGroup is usually enough). */
      model?: string;
      offset?: number;
      limit?: number;
    },
    options: IChatConversationOptions
  ): Promise<AxiosResponse<IChatConversationsResponse>> {
    return await axios.post(
      `/aichat2/conversations`,
      {
        action: IChatConversationAction.RETRIEVE_BATCH,
        ...(filter.ids ? { ids: filter.ids } : {}),
        ...(filter.applicationId ? { application_id: filter.applicationId } : {}),
        ...(filter.userId ? { user_id: filter.userId } : {}),
        ...(filter.modelGroup ? { model_group: filter.modelGroup } : {}),
        ...(filter.model ? { model: filter.model } : {}),
        ...(filter.offset !== undefined ? { offset: filter.offset } : {}),
        ...(filter.limit !== undefined ? { limit: filter.limit } : {})
      },
      {
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${options.token}`,
          'x-record-exempt': 'true'
        },
        baseURL: BASE_URL_API
      }
    );
  }

  /**
   * Lazy-load full message history for a single conversation.
   * Side panel deliberately fetches summaries only (no `messages`); call
   * this when the user clicks a row to actually open it.
   */
  async getConversation(id: string, options: IChatConversationOptions): Promise<AxiosResponse<IChatConversation>> {
    return await axios.post(
      `/aichat2/conversations`,
      {
        action: IChatConversationAction.RETRIEVE,
        id
      },
      {
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${options.token}`,
          'x-record-exempt': 'true'
        },
        baseURL: BASE_URL_API
      }
    );
  }

  async deleteConversation(id: string, options: IChatConversationOptions): Promise<AxiosResponse<IChatConversation>> {
    return await axios.post(
      `/aichat2/conversations`,
      {
        action: IChatConversationAction.DELETE,
        id: id
      },
      {
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${options.token}`,
          'x-record-exempt': 'true'
        },
        baseURL: BASE_URL_API
      }
    );
  }

  async updateConversation(
    payload: IChatConversation,
    options: IChatConversationOptions
  ): Promise<AxiosResponse<IChatConversation>> {
    return await axios.post(
      `/aichat2/conversations`,
      {
        action: IChatConversationAction.UPDATE,
        ...payload
      },
      {
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${options.token}`,
          'x-record-exempt': 'true'
        },
        baseURL: BASE_URL_API,
        signal: options.signal
      }
    );
  }

  /**
   * Create or refresh a public, read-only share of a conversation. The
   * worker freezes a snapshot and returns a stable `share_id` (reused on
   * subsequent calls so previously-copied links keep working). Build the
   * public URL as `${origin}/share/${share_id}`.
   */
  async shareConversation(id: string, options: IChatConversationOptions): Promise<AxiosResponse<IChatShareResponse>> {
    return await axios.post(
      `/aichat2/conversations`,
      {
        action: IChatConversationAction.SHARE,
        id
      },
      {
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${options.token}`,
          'x-record-exempt': 'true'
        },
        baseURL: BASE_URL_API
      }
    );
  }

  /** Revoke a conversation's public share (deletes the snapshot). */
  async unshareConversation(
    id: string,
    options: IChatConversationOptions
  ): Promise<AxiosResponse<{ id?: string; success?: boolean }>> {
    return await axios.post(
      `/aichat2/conversations`,
      {
        action: IChatConversationAction.UNSHARE,
        id
      },
      {
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${options.token}`,
          'x-record-exempt': 'true'
        },
        baseURL: BASE_URL_API
      }
    );
  }

  /**
   * ANONYMOUS read of a shared conversation snapshot. Deliberately uses
   * `fetch` with NO Authorization header so it works for logged-out
   * viewers — the `/aichat2/shared` path is public in PlatformGateway. The
   * response carries only the redacted snapshot (no owner identity).
   */
  async getSharedConversation(shareId: string): Promise<IChatConversation> {
    const response = await fetch(`${BASE_URL_API}/aichat2/shared`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...siteHeaders()
      },
      body: JSON.stringify({ share_id: shareId })
    });
    if (!response.ok) {
      const status = response.status;
      let code = ERROR_CODE_API_ERROR;
      let message = 'An error occurred';
      try {
        const json = await response.json();
        message = json?.message || json?.error?.message || message;
        code = json?.error || json?.error?.code || code;
      } catch {
        // Non-JSON error body — keep the defaults.
      }
      throw new BaseError(status, code, message);
    }
    return (await response.json()) as IChatConversation;
  }
}

export const chatOperator = new ChatOperator();
