import { Source, SourceType } from "../entities/Source";
import { BaseFetcher, FetcherOptions } from "./BaseFetcher";
import { RssFetcher } from "./RssFetcher";
import { HtmlFetcher } from "./HtmlFetcher";

/**
 * Source.type değerine göre uygun fetcher örneğini üretir.
 * Yeni bir kaynak tipi (örn. JSON API) eklemek için yalnızca burası ve
 * SourceType enum'ı genişletilir — çağıran kod değişmez (Open/Closed).
 */
export class FetcherFactory {
  static create(source: Source, options: FetcherOptions): BaseFetcher {
    switch (source.type) {
      case SourceType.RSS:
        return new RssFetcher(source, options);
      case SourceType.HTML:
        return new HtmlFetcher(source, options);
      default:
        // Enum dışı bir değer DB'ye sızarsa erken ve net hata verelim.
        throw new Error(`Desteklenmeyen kaynak tipi: ${String(source.type)}`);
    }
  }
}
