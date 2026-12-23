/**
 * The two ways to reach a model, both with the user's own key, straight from their
 * browser. Keys are passed in per session and are never stored or logged here.
 */
export interface ModelRequest {
  system: string;
  prompt: string;
  /** JSON Schema the reply must follow. */
  schema: Record<string, unknown>;
  signal?: AbortSignal;
}

/** Returns the parsed reply. Callers treat it as untrusted. */
export type Provider = (request: ModelRequest) => Promise<unknown>;

export type ProviderConfig =
  | { kind: 'anthropic'; apiKey: string; model: string }
  | { kind: 'openai-compatible'; apiKey: string; model: string; baseUrl: string };

export const DEFAULT_ANTHROPIC_MODEL = 'claude-opus-5-6';

/** Starting points for the settings form. Every field stays editable. */
export const presets = [
  { id: 'anthropic', name: 'Claude (Anthropic)', kind: 'anthropic', model: DEFAULT_ANTHROPIC_MODEL, baseUrl: '' },
  { id: 'groq', name: 'Groq', kind: 'openai-compatible', model: 'openai/gpt-oss-120b', baseUrl: 'https://api.groq.com/openai/v1' },
  { id: 'local', name: 'A model on this computer', kind: 'openai-compatible', model: '', baseUrl: 'http://localhost:11434/v1' },
  { id: 'other', name: 'Another OpenAI-compatible service', kind: 'openai-compatible', model: '', baseUrl: '' },
] as const;

export class ProviderError extends Error {}

const parse = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    throw new ProviderError('The model did not return usable JSON. Try again.');
  }
};

function anthropic(config: Extract<ProviderConfig, { kind: 'anthropic' }>): Provider {
  return async ({ system, prompt, schema, signal }) => {
    const { default: Anthropic } = await import('@anthropic-ai/sdk');
    // The key belongs to the person using this browser, which is what this option is for.
    const client = new Anthropic({ apiKey: config.apiKey, dangerouslyAllowBrowser: true });
    try {
      const stream = client.beta.messages.stream(
        {
          model: config.model,
          max_tokens: 32000,
          system,
          messages: [{ role: 'user', content: prompt }],
          output_config: { effort: 'medium', format: { type: 'json_schema', schema } },
          // A request declined by the safety classifiers is retried on another Claude model.
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
        },
        { ...(signal && { signal }) },
      );
      const message = await stream.finalMessage();
      if (message.stop_reason === 'refusal') throw new ProviderError('Claude declined this request.');
      if (message.stop_reason === 'max_tokens') throw new ProviderError('The reply was too long and was cut off. Ask for something smaller.');
      if (message.stop_reason !== 'end_turn') throw new ProviderError(`Claude did not finish the reply (${message.stop_reason}). Try again.`);
      return parse(message.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join(''));
    } catch (error) {
      if (error instanceof ProviderError || signal?.aborted) throw error;
      if (error instanceof Anthropic.AuthenticationError) throw new ProviderError('Anthropic did not accept that API key.');
      if (error instanceof Anthropic.PermissionDeniedError) throw new ProviderError('That API key is not allowed to use this model.');
      if (error instanceof Anthropic.NotFoundError) throw new ProviderError(`Anthropic has no model called ${config.model}.`);
      if (error instanceof Anthropic.RateLimitError) throw new ProviderError('Rate limited by Anthropic. Wait a moment and try again.');
      if (error instanceof Anthropic.APIConnectionError) throw new ProviderError('Could not reach Anthropic.');
      if (error instanceof Anthropic.APIError) throw new ProviderError(`Anthropic returned an error (${error.status}): ${error.message.slice(0, 300)}`);
      throw new ProviderError('The model did not return usable JSON. Try again.');
    }
  };
}

/** HTTPS anywhere; plain HTTP only to this machine, so a key never crosses a network unencrypted. */
export function endpoint(baseUrl: string): string {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new ProviderError('The endpoint must be a full address, such as https://example.com/v1.');
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) throw new ProviderError('Use an https address. Plain http is allowed only for a model on this machine.');
  if (url.username || url.password || url.search) throw new ProviderError('Put the key in the key field, not in the address.');
  return `${url.href.replace(/\/$/, '')}/chat/completions`;
}

function openaiCompatible(config: Extract<ProviderConfig, { kind: 'openai-compatible' }>, fetcher: typeof fetch): Provider {
  return async ({ system, prompt, schema, signal }) => {
    const url = endpoint(config.baseUrl);
    let response: Response;
    try {
      response = await fetcher(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(config.apiKey && { authorization: `Bearer ${config.apiKey}` }) },
        body: JSON.stringify({ model: config.model, messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }], response_format: { type: 'json_schema', json_schema: { name: 'proposal', strict: true, schema } } }),
        ...(signal && { signal }),
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new ProviderError('Could not reach that endpoint. It may also refuse requests from a browser (CORS).');
    }
    if (response.status === 401) throw new ProviderError('The endpoint did not accept that API key.');
    if (response.status === 429) throw new ProviderError('Rate limited. Wait a moment and try again.');
    if (response.status === 400) throw new ProviderError('The endpoint rejected the request (400). The model may not support structured replies.');
    if (!response.ok) throw new ProviderError(`The endpoint returned an error (${response.status}).`);
    const body = (await response.json().catch(() => undefined)) as { choices?: { message?: { content?: string }; finish_reason?: string }[] } | undefined;
    const choice = body?.choices?.[0];
    if (choice?.finish_reason === 'length') throw new ProviderError('The reply was too long and was cut off.');
    if (!choice?.message?.content) throw new ProviderError('The endpoint returned no reply.');
    return parse(choice.message.content);
  };
}

export const createProvider = (config: ProviderConfig, fetcher: typeof fetch = (...args) => fetch(...args)): Provider =>
  config.kind === 'anthropic' ? anthropic(config) : openaiCompatible(config, fetcher);
