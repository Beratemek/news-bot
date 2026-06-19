import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";
import { News } from "./News";

export enum SourceType {
  RSS = "rss",
  HTML = "html",
}

/**
 * HTML scraping için CSS seçici konfigürasyonu.
 * `list` her bir haber kartını seçer; alt seçiciler kartın içinden okunur.
 */
export interface HtmlSelectors {
  /** Her haber öğesini saran konteyner seçicisi. Örn: ".news-list .item" */
  list: string;
  /** Başlık seçicisi (kart içinden). Örn: "h3 a" */
  title: string;
  /** Link seçicisi. Belirtilmezse `title` öğesindeki <a> kullanılır. */
  link?: string;
  /** Özet/açıklama seçicisi. Opsiyonel. */
  summary?: string;
  /** Yayın tarihi seçicisi. Opsiyonel. */
  date?: string;
  /** Tarih `datetime`/`content` attribute'undaysa attribute adı. */
  dateAttr?: string;
}

/**
 * Taranacak kaynak (RSS feed veya HTML sayfası). Multi-tenant kaldırıldı:
 * tüm kaynaklar tek firmaya aittir; firma bilgisi `.env`'ten gelir.
 */
@Entity({ name: "sources" })
export class Source {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "varchar", length: 160 })
  name!: string;

  @Column({ type: "enum", enum: SourceType })
  type!: SourceType;

  @Index({ unique: true })
  @Column({ type: "text" })
  url!: string;

  @Column({ type: "boolean", default: true })
  isActive!: boolean;

  /**
   * Bu kaynağa özel anahtar kelimeler. Firma geneli varsayılan kelimeler
   * (COMPANY_KEYWORDS) ile birleştirilerek çekim sırasında filtreleme yapılır.
   * Liste (ve firma varsayılanları) tamamen boşsa filtreleme yapılmaz —
   * kaynaktan gelen tüm haberler alınır.
   */
  @Column({ type: "text", array: true, default: () => "'{}'" })
  keywords!: string[];

  /** type=HTML ise zorunlu CSS seçici konfigürasyonu (JSONB). */
  @Column({ type: "jsonb", nullable: true })
  htmlSelectors!: HtmlSelectors | null;

  /** Son başarılı tarama zamanı (gözlemlenebilirlik için). */
  @Column({ type: "timestamptz", nullable: true })
  lastFetchedAt!: Date | null;

  /** Ardışık hata sayısı. Eşik aşılırsa kaynak otomatik pasifleştirilebilir. */
  @Column({ type: "int", default: 0 })
  errorCount!: number;

  @Column({ type: "text", nullable: true })
  lastError!: string | null;

  @OneToMany(() => News, (news) => news.source)
  news!: News[];

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz" })
  updatedAt!: Date;
}
