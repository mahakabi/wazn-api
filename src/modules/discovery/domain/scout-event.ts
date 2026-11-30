import { type DiscoveryKind } from './review';

/** What the engine is doing right now, shown live on the admin page while a search runs. */
export type ScoutEvent =
  | { readonly type: 'city'; readonly city: string }
  | { readonly type: 'note'; readonly text: string }
  | { readonly type: 'search'; readonly query: string }
  | {
      readonly type: 'pages';
      readonly pages: readonly { readonly title: string; readonly url: string }[];
    }
  | {
      readonly type: 'found';
      readonly kind: DiscoveryKind;
      readonly gymName: string;
      readonly detail: string;
    }
  | { readonly type: 'skipped'; readonly count: number }
  | { readonly type: 'error'; readonly text: string }
  | {
      readonly type: 'done';
      readonly searches: number;
      readonly found: number;
      readonly added: number;
    };

export type LoggedEvent = ScoutEvent & { readonly at: string };

export type ScoutListener = (event: ScoutEvent) => void;

const MAX_NOTE = 160;
const MAX_PAGES = 8;

/** Keeps events small: one short sentence, a few pages. */
export function trimEvent(event: ScoutEvent): ScoutEvent {
  if (event.type === 'note') {
    const text = event.text.replace(/\s+/g, ' ').trim();
    return {
      type: 'note',
      text: text.length > MAX_NOTE ? `${text.slice(0, MAX_NOTE - 1)}…` : text,
    };
  }
  if (event.type === 'pages') {
    return {
      type: 'pages',
      pages: event.pages.slice(0, MAX_PAGES).map((page) => ({
        title: page.title.slice(0, 120),
        url: page.url.slice(0, 500),
      })),
    };
  }
  return event;
}
