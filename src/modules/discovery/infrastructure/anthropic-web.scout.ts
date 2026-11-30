import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../../../config/app-config.service';
import { parseFindings } from '../domain/finding';
import { type ScoutRequest, type ScoutResult, type WebScout } from '../domain/ports/web-scout';
import { type ScoutListener } from '../domain/scout-event';
import { FINDINGS_SCHEMA, RECORD_TOOL, SCOUT_SYSTEM, scoutPrompt } from './scout-prompt';

const ENDPOINT = 'https://api.anthropic.com/v1/messages';
const API_VERSION = '2023-06-01';
const TIMEOUT_MS = 180_000;
const MAX_TOKENS = 8000;
/** pause_turn continuations + one final "record now" request. */
const MAX_ROUNDS = 5;

interface Block {
  type: string;
  name?: string;
  input?: unknown;
  text?: string;
  citations?: unknown[] | null;
  content?: unknown;
  [key: string]: unknown;
}

interface MessagesResponse {
  readonly content: Block[];
  readonly stop_reason?: string;
  readonly usage?: { readonly server_tool_use?: { readonly web_search_requests?: number } };
}

interface StreamEvent {
  type: string;
  index?: number;
  content_block?: Block;
  delta?: {
    type?: string;
    text?: string;
    partial_json?: string;
    citation?: unknown;
    stop_reason?: string;
  };
  usage?: MessagesResponse['usage'];
  error?: { type?: string; message?: string };
}

/** Pages a web search returned, from a web_search_tool_result block. */
function pagesOf(block: Block): { title: string; url: string }[] {
  if (!Array.isArray(block.content)) return [];
  return (block.content as { type?: string; url?: string; title?: string }[])
    .filter((item) => item.type === 'web_search_result' && typeof item.url === 'string')
    .map((item) => ({ title: item.title ?? item.url ?? '', url: item.url ?? '' }));
}

/**
 * Claude with Anthropic's server-side web search: it searches and reads pages itself, then
 * reports what it found through a tool call (JSON), which Wazn validates.
 */
@Injectable()
export class AnthropicWebScout implements WebScout {
  private readonly logger = new Logger(AnthropicWebScout.name);
  private readonly apiKey: string;
  private readonly model: string;

  constructor(config: AppConfigService) {
    this.apiKey = config.get('LLM_API_KEY');
    this.model = config.get('LLM_MODEL');
  }

  get enabled(): boolean {
    return this.apiKey !== '';
  }

  async scout(request: ScoutRequest, onEvent: ScoutListener): Promise<ScoutResult> {
    const messages: { role: 'user' | 'assistant'; content: unknown }[] = [
      { role: 'user', content: scoutPrompt(request) },
    ];
    let searches = 0;

    for (let round = 0; round < MAX_ROUNDS; round += 1) {
      const lastRound = round === MAX_ROUNDS - 1;
      const response = await this.stream(onEvent, {
        model: this.model,
        max_tokens: MAX_TOKENS,
        system: SCOUT_SYSTEM.replaceAll('{city}', request.city),
        tools: [
          {
            type: 'web_search_20250305',
            name: 'web_search',
            max_uses: request.maxSearches,
            user_location: { type: 'approximate', country: 'SA', city: request.city },
          },
          {
            name: RECORD_TOOL,
            description: 'Record every price, offer and code found, with its source page',
            input_schema: FINDINGS_SCHEMA,
          },
        ],
        ...(lastRound ? { tool_choice: { type: 'tool', name: RECORD_TOOL } } : {}),
        messages,
      });
      searches += response.usage?.server_tool_use?.web_search_requests ?? 0;

      const record = response.content.find(
        (block) => block.type === 'tool_use' && block.name === RECORD_TOOL,
      );
      if (record !== undefined) return { findings: parseFindings(record.input), searches };

      // Paused long turn: send it back as-is so Claude continues. Otherwise ask it to record.
      messages.push({ role: 'assistant', content: response.content });
      if (response.stop_reason !== 'pause_turn') {
        messages.push({ role: 'user', content: `Now call ${RECORD_TOOL} with what you found.` });
      }
    }
    return { findings: [], searches };
  }

  /**
   * Streams the answer so the admin page can show each search and page as it happens, and
   * rebuilds the full content (needed to continue a paused turn).
   */
  private async stream(
    onEvent: ScoutListener,
    body: Record<string, unknown>,
  ): Promise<MessagesResponse> {
    const response = await fetch(ENDPOINT, {
      method: 'POST',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        'content-type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': API_VERSION,
      },
      body: JSON.stringify({ ...body, stream: true }),
    });
    if (!response.ok || response.body === null) {
      const detail = (await response.json().catch(() => null)) as {
        error?: { type?: string; message?: string };
      } | null;
      this.logger.warn(`Scout LLM answered ${response.status} ${detail?.error?.type ?? ''}`);
      throw new Error(`LLM ${response.status}: ${detail?.error?.message ?? 'request failed'}`);
    }

    const blocks: (Block | undefined)[] = [];
    const json: string[] = [];
    let stopReason: string | undefined;
    let usage: MessagesResponse['usage'];

    const handle = (event: StreamEvent): void => {
      const index = event.index ?? 0;
      switch (event.type) {
        case 'content_block_start': {
          const block = { ...(event.content_block ?? { type: 'unknown' }) };
          if (block.type === 'text') block.text = block.text ?? '';
          blocks[index] = block;
          json[index] = '';
          if (block.type === 'web_search_tool_result') {
            const pages = pagesOf(block);
            if (pages.length > 0) onEvent({ type: 'pages', pages });
          }
          break;
        }
        case 'content_block_delta': {
          const block = blocks[index];
          if (block === undefined) break;
          if (event.delta?.type === 'text_delta')
            block.text = `${block.text ?? ''}${event.delta.text ?? ''}`;
          if (event.delta?.type === 'input_json_delta')
            json[index] = `${json[index] ?? ''}${event.delta.partial_json ?? ''}`;
          if (event.delta?.type === 'citations_delta')
            block.citations = [...(block.citations ?? []), event.delta.citation];
          break;
        }
        case 'content_block_stop': {
          const block = blocks[index];
          if (block === undefined) break;
          if (block.type === 'server_tool_use' || block.type === 'tool_use') {
            const raw = json[index] ?? '';
            block.input = raw === '' ? (block.input ?? {}) : (JSON.parse(raw) as unknown);
            const query = (block.input as { query?: unknown }).query;
            if (block.type === 'server_tool_use' && typeof query === 'string') {
              onEvent({ type: 'search', query });
            }
          }
          if (block.type === 'text' && (block.text ?? '').trim() !== '') {
            onEvent({ type: 'note', text: block.text ?? '' });
          }
          break;
        }
        case 'message_delta':
          stopReason = event.delta?.stop_reason ?? stopReason;
          usage = event.usage ?? usage;
          break;
        case 'error':
          throw new Error(`LLM stream: ${event.error?.message ?? event.error?.type ?? 'error'}`);
        default:
          break;
      }
    };

    const reader: ReadableStreamDefaultReader<Uint8Array> = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let split = buffer.indexOf('\n\n');
      while (split !== -1) {
        const chunk = buffer.slice(0, split);
        buffer = buffer.slice(split + 2);
        const data = chunk
          .split('\n')
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trim())
          .join('');
        if (data !== '') handle(JSON.parse(data) as StreamEvent);
        split = buffer.indexOf('\n\n');
      }
    }
    return {
      content: blocks.filter((block): block is Block => block !== undefined),
      stop_reason: stopReason,
      usage,
    };
  }
}
