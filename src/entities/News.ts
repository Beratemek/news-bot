import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from "typeorm";
import { Source } from "./Source";

/**
 * Arşivlenen haber kaydı (TEK FİRMA).
 *
 * Mükerrer kontrolü: `urlHash` global olarak benzersizdir. URL'nin kendisi
 * yerine hash'i indexlenir (Postgres B-tree ~2.7KB sınırı). urlHash
 * deterministik olduğundan upsert / ON CONFLICT için güvenilir anahtardır.
 */
@Entity({ name: "news" })
export class News {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @ManyToOne(() => Source, (source) => source.news, {
    onDelete: "CASCADE",
    nullable: false,
  })
  @JoinColumn({ name: "source_id" })
  source!: Source;

  @Index()
  @Column({ name: "source_id", type: "uuid" })
  sourceId!: string;

  @Column({ type: "text" })
  title!: string;

  @Column({ type: "text", nullable: true })
  summary!: string | null;

  @Column({ type: "text" })
  url!: string;

  /**
   * Gerçek yayıncı adı (ör. "Bloomberg.com"). Google News gibi toplayıcı
   * feed'lerde başlıktaki " - Yayıncı" sonekinden çıkarılır; doğrudan yayıncı
   * feed'lerinde null'dır (o durumda Source.name yayıncıyı temsil eder).
   */
  @Column({ type: "text", nullable: true })
  publisher!: string | null;

  /** SHA-256(normalized url) — mükerrer kontrolü ve unique index için. */
  @Index({ unique: true })
  @Column({ type: "varchar", length: 64 })
  urlHash!: string;

  @Index()
  @Column({ type: "timestamptz", nullable: true })
  publishedAt!: Date | null;

  /**
   * HAYATİ KOLON. Haberi tanımlayan 5-10 anahtar kelime:
   *   [eşleşen küratörlü keyword'ler] ⊕ [haber metninden çıkarılan içerik kelimeleri].
   * get_news bu kolonu Postgres dizi-örtüşmesiyle (&&, GIN index) sorgu
   * kelimelerine eşler. GIN index `ensureSchema` ile manuel oluşturulur
   * (TypeORM @Index dizi kolonunda B-tree üretir; örtüşme için GIN gerekir).
   */
  @Column({ name: "matched_keywords", type: "text", array: true, default: () => "'{}'" })
  matchedKeywords!: string[];

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;
}
