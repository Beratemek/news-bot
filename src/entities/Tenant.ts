import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";
import { Source } from "./Source";
import { News } from "./News";

/**
 * Müşteri / Tenant. Örn: "Demo Madencilik", "Demo Mermer".
 * Her tenant'ın kendi kaynakları ve haberleri vardır.
 */
@Entity({ name: "tenants" })
export class Tenant {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Index({ unique: true })
  @Column({ type: "varchar", length: 120 })
  name!: string;

  /** URL/dosya isimlerinde kullanılabilecek benzersiz kısa kod. */
  @Index({ unique: true })
  @Column({ type: "varchar", length: 60 })
  slug!: string;

  @Column({ type: "boolean", default: true })
  isActive!: boolean;

  /**
   * Firma hakkında serbest metin. Kullanıcı firmayı uzunca tanımlar;
   * AI Danışman önerilerini bu metne göre üretir.
   */
  @Column({ type: "text", nullable: true })
  about!: string | null;

  /**
   * Tenant geneli varsayılan anahtar kelimeler. Source seviyesindeki
   * keyword'ler ile birleştirilerek filtreleme yapılır.
   */
  @Column({ type: "text", array: true, default: () => "'{}'" })
  defaultKeywords!: string[];

  @OneToMany(() => Source, (source) => source.tenant)
  sources!: Source[];

  @OneToMany(() => News, (news) => news.tenant)
  news!: News[];

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz" })
  updatedAt!: Date;
}
