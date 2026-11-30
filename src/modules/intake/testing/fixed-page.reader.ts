import { type PageReader } from '../domain/ports/page-reader';

export class FixedPageReader implements PageReader {
  readonly urls: string[] = [];

  constructor(public text = 'Gym page text') {}

  read(url: URL): Promise<string> {
    this.urls.push(url.toString());
    return Promise.resolve(this.text);
  }
}
