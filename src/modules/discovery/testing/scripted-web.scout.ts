import { type Finding } from '../domain/finding';
import { type ScoutRequest, type ScoutResult, type WebScout } from '../domain/ports/web-scout';
import { type ScoutListener } from '../domain/scout-event';

/** Test double: returns fixed findings per city and records the requests. */
export class ScriptedWebScout implements WebScout {
  enabled = true;
  readonly requests: ScoutRequest[] = [];
  findings: Finding[] = [];
  failWith: Error | null = null;

  scout(request: ScoutRequest, onEvent: ScoutListener): Promise<ScoutResult> {
    this.requests.push(request);
    if (this.failWith !== null) return Promise.reject(this.failWith);
    onEvent({ type: 'search', query: `gym offers ${request.city}` });
    onEvent({ type: 'pages', pages: [{ title: 'Offers', url: 'https://example.com/offers' }] });
    return Promise.resolve({
      findings: this.findings.filter((finding) => finding.city === request.city),
      searches: 2,
    });
  }
}
