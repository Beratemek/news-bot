import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";
import { Tenant } from "./Tenant";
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
 * Bir tenant'a ait taranacak kaynak (RSS feed veya HTML sayfası).
 */
@Entity({ name: "sources" })
@Index(["tenant", "url"], { unique: true })
export class Source {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @ManyToOne(() => Tenant, (tenant) => tenant.sources, {
    onDelete: "CASCADE",
    nullable: false,
  })
  @JoinColumn({ name: "tenant_id" })
  tenant!: Tenant;

  @Index()
  @Column({ name: "tenant_id", type: "uuid" })
  tenantId!: string;

  @Column({ type: "varchar", length: 160 })
  name!: string;

  @Column({ type: "enum", enum: SourceType })
  type!: SourceType;

  @Column({ type: "text" })
  url!: string;

  @Column({ type: "boolean", default: true })
  isActive!: boolean;

  /**
   * Bu kaynağa özel anahtar kelimeler. Tenant.defaultKeywords ile
   * birleştirilir. Boş ise yalnızca tenant varsayılanları kullanılır.
   * Liste tamamen boşsa filtreleme yapılmaz (tüm haberler alınır).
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
