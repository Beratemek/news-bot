import { Column, Entity, PrimaryColumn, UpdateDateColumn } from "typeorm";

/**
 * Panelden düzenlenebilen firma/haber ayarları (TEK SATIR / singleton).
 * Spec'teki `news_settings`'in karşılığı (tablo adı bu projede korunarak
 * `company_settings`). Firma adı `.env`'ten gelir; `about`, global anahtar
 * kelimeler ve çekme limiti buradan yönetilir. İlk açılışta `.env`
 * (COMPANY_ABOUT / COMPANY_KEYWORDS) değerleriyle tohumlanır.
 */
@Entity({ name: "company_settings" })
export class CompanySetting {
  /** Sabit anahtar — tablo her zaman tek satır tutar ("company"). */
  @PrimaryColumn({ type: "varchar", length: 32 })
  id!: string;

  @Column({ type: "text", nullable: true })
  about!: string | null;

  /** Global küratörlü anahtar kelimeler — çekim filtresinin temeli. */
  @Column({ name: "default_keywords", type: "text", array: true, default: () => "'{}'" })
  defaultKeywords!: string[];

  /** Bir tarama turunda DB'ye yazılacak haber sayısı (clamp 5-100). */
  @Column({ name: "fetch_limit", type: "int", default: 20 })
  fetchLimit!: number;

  @UpdateDateColumn({ type: "timestamptz" })
  updatedAt!: Date;
}
