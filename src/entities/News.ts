import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from "typeorm";
import { Tenant } from "./Tenant";
import { Source } from "./Source";

/**
 * Arşivlenen haber kaydı.
 *
 * Mükerrer kontrolü: aynı tenant içinde `urlHash` benzersizdir. URL'nin
 * kendisi yerine hash'i indexlenir; çünkü URL'ler çok uzun olabilir ve
 * Postgres B-tree index'i ~2.7KB ile sınırlıdır. urlHash deterministik
 * olduğundan upsert / ON CONFLICT için güvenilir bir anahtardır.
 */
@Entity({ name: "news" })
@Index(["tenantId", "urlHash"], { unique: true })
export class News {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @ManyToOne(() => Tenant, (tenant) => tenant.news, {
    onDelete: "CASCADE",
    nullable: false,
  })
  @JoinColumn({ name: "tenant_id" })
  tenant!: Tenant;

  @Index()
  @Column({ name: "tenant_id", type: "uuid" })
  tenantId!: string;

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

  /** SHA-256(normalized url) — mükerrer kontrolü ve unique index için. */
  @Column({ type: "varchar", length: 64 })
  urlHash!: string;

  @Index()
  @Column({ type: "timestamptz", nullable: true })
  publishedAt!: Date | null;

  /** Eşleşen anahtar kelime etiketleri (hangi keyword'lerle yakalandı). */
  @Column({ type: "text", array: true, default: () => "'{}'" })
  matchedKeywords!: string[];

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;
}
