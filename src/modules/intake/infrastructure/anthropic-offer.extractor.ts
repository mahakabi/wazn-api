import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../../../config/app-config.service';
import { type Extraction, parseExtraction } from '../domain/extraction';
import { AiExtractionFailedError, AiNotConfiguredError } from '../domain/intake.errors';
import { type ExtractionRequest, type OfferExtractor } from '../domain/ports/offer-extractor';
import { FINDINGS_SCHEMA, SYSTEM_PROMPT, TOOL_NAME, userPrompt } from './extraction-prompt';

const ENDPOINT = 'https://api.anthropic.com/v1/messages';
const API_VERSION = '2023-06-01';
const TIMEOUT_MS = 60_000;
const MAX_TOKENS = 2048;

interface ContentBlock {
  readonly type: string;
  readonly name?: string;
  readonly input?: unknown;
}

/** Claude via the Messages API, forced to answer through one tool so the output is JSON. */
@Injectable()
export class AnthropicOfferExtractor implements OfferExtractor {
  private readonly logger = new Logger(AnthropicOfferExtractor.name);
  private readonly apiKey: string;
  private readonly model: string;

  constructor(config: AppConfigService) {
    this.apiKey = config.get('LLM_API_KEY');
    this.model = config.get('LLM_MODEL');
  }

  get enabled(): boolean {
    return this.apiKey !== '';
  }

  async extract(request: ExtractionRequest): Promise<Extraction> {
    if (!this.enabled) throw new AiNotConfiguredError();

    const content: unknown[] = [];
    if (request.image !== null) {
      content.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: request.image.type,
          data: Buffer.from(request.image.bytes).toString('base64'),
        },
      });
    }
    content.push({ type: 'text', text: userPrompt(request) });

    let response: Response;
    try {
      response = await fetch(ENDPOINT, {
        method: 'POST',
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          'content-type': 'application/json',
          'x-api-key': this.apiKey,
          'anthropic-version': API_VERSION,
        },
        body: JSON.stringify({
          model: this.model,
          max_tokens: MAX_TOKENS,
          system: SYSTEM_PROMPT,
          tools: [
            {
              name: TOOL_NAME,
              description: 'Record the offers and discount codes found in the source',
              input_schema: FINDINGS_SCHEMA,
            },
          ],
          tool_choice: { type: 'tool', name: TOOL_NAME },
          messages: [{ role: 'user', content }],
        }),
      });
    } catch (error) {
      this.logger.warn(`LLM request failed: ${String(error)}`);
      throw new AiExtractionFailedError();
    }

    if (!response.ok) {
      // Body may echo the request; log status and the API's error type only.
      const detail = (await response.json().catch(() => null)) as {
        error?: { type?: string };
      } | null;
      this.logger.warn(`LLM answered ${response.status} ${detail?.error?.type ?? ''}`);
      throw new AiExtractionFailedError();
    }

    const body = (await response.json().catch(() => null)) as {
      content?: ContentBlock[];
    } | null;
    const call = body?.content?.find(
      (block) => block.type === 'tool_use' && block.name === TOOL_NAME,
    );
    if (call === undefined) throw new AiExtractionFailedError();
    return parseExtraction(call.input);
  }
}
