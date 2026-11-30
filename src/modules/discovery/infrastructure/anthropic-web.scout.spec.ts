import { type AppConfigService } from '../../../config/app-config.service';
import { type ScoutEvent } from '../domain/scout-event';
import { AnthropicWebScout } from './anthropic-web.scout';

const config = {
  get: (key: string) => (key === 'LLM_API_KEY' ? 'test-key' : 'claude-test'),
} as unknown as AppConfigService;

function sse(events: unknown[]): Response {
  const text = events.map((event) => `event: x\ndata: ${JSON.stringify(event)}\n\n`).join('');
  const bytes = new TextEncoder().encode(text);
  // Split mid-event to prove chunk reassembly.
  const cut = Math.floor(bytes.length / 2);
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes.slice(0, cut));
      controller.enqueue(bytes.slice(cut));
      controller.close();
    },
  });
  return new Response(body, { status: 200 });
}

const finding = {
  kind: 'PRICE',
  gymName: 'PureGym',
  gymNameAr: null,
  city: 'Riyadh',
  district: 'Al Rabwah',
  gender: 'MEN',
  website: null,
  months: 12,
  price: 1948,
  wasPrice: null,
  title: null,
  code: null,
  couponKind: null,
  couponValue: null,
  startsOn: null,
  endsOn: null,
  sourceUrl: 'https://www.argaam.com/x',
  evidence: 'PureGym 1,948',
  confidence: 'high',
};

describe('AnthropicWebScout', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('streams searches and pages live, then returns the recorded findings', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(
      sse([
        { type: 'message_start', message: {} },
        { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
        {
          type: 'content_block_delta',
          index: 0,
          delta: { type: 'text_delta', text: 'Looking for annual prices.' },
        },
        { type: 'content_block_stop', index: 0 },
        {
          type: 'content_block_start',
          index: 1,
          content_block: { type: 'server_tool_use', id: 's1', name: 'web_search', input: {} },
        },
        {
          type: 'content_block_delta',
          index: 1,
          delta: { type: 'input_json_delta', partial_json: '{"query":"أسعار ' },
        },
        {
          type: 'content_block_delta',
          index: 1,
          delta: { type: 'input_json_delta', partial_json: 'نوادي الرياض"}' },
        },
        { type: 'content_block_stop', index: 1 },
        {
          type: 'content_block_start',
          index: 2,
          content_block: {
            type: 'web_search_tool_result',
            tool_use_id: 's1',
            content: [
              { type: 'web_search_result', url: 'https://www.argaam.com/x', title: 'Gym prices' },
            ],
          },
        },
        { type: 'content_block_stop', index: 2 },
        {
          type: 'content_block_start',
          index: 3,
          content_block: { type: 'tool_use', id: 't1', name: 'record_findings', input: {} },
        },
        {
          type: 'content_block_delta',
          index: 3,
          delta: {
            type: 'input_json_delta',
            partial_json: JSON.stringify({ findings: [finding] }),
          },
        },
        { type: 'content_block_stop', index: 3 },
        {
          type: 'message_delta',
          delta: { stop_reason: 'tool_use' },
          usage: { server_tool_use: { web_search_requests: 1 } },
        },
        { type: 'message_stop' },
      ]),
    );
    const events: ScoutEvent[] = [];
    const result = await new AnthropicWebScout(config).scout(
      { city: 'Riyadh', today: '2026-11-20', knownGyms: [], maxSearches: 3 },
      (event) => events.push(event),
    );

    expect(events).toEqual([
      { type: 'note', text: 'Looking for annual prices.' },
      { type: 'search', query: 'أسعار نوادي الرياض' },
      { type: 'pages', pages: [{ title: 'Gym prices', url: 'https://www.argaam.com/x' }] },
    ]);
    expect(result.searches).toBe(1);
    expect(result.findings).toHaveLength(1);
    const body = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string) as {
      stream: boolean;
      tools: { type?: string }[];
    };
    expect(body.stream).toBe(true);
    expect(body.tools[0]?.type).toBe('web_search_20250305');
  });

  it('reports an API error clearly', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({ error: { type: 'authentication_error', message: 'invalid x-api-key' } }),
        {
          status: 401,
        },
      ),
    );
    await expect(
      new AnthropicWebScout(config).scout(
        { city: 'Riyadh', today: '2026-11-20', knownGyms: [], maxSearches: 3 },
        () => undefined,
      ),
    ).rejects.toThrow('LLM 401: invalid x-api-key');
  });
});
