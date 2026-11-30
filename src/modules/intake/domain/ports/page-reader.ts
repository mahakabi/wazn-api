/** Fetches a public web page and returns its readable text. */
export interface PageReader {
  /** Throws SourceUnreachableError for private addresses, failures and empty pages. */
  read(url: URL): Promise<string>;
}

export const PAGE_READER = Symbol('PAGE_READER');
