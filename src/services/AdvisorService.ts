import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { logger } from "../utils/logger";

/**
 * AI Danışman: bir sektör/firma tanımı alır, taranması verimli haber
 * kaynaklarını ve en iyi sektörel anahtar kelimeleri önerir.
 * Anthropic (Claude) ile yapılandırılmış (structured output) çalışır.
 */

// Danışman çıktısının şeması. Claude bunu doldurmak zorunda.
const SuggestionSchema = z.object({
  summary: z.string().describe("Sektör analizinin 1-2 cümlelik Türkçe özeti."),
  sources: z
    .array(
      z.object({
        name: z.string().describe('Kaynağın adı, örn: "Hürriyet Ekonomi".'),
        url: z.string().describe("Kaynağın URL'i. Mümkünse RSS feed adresi."),
        type: z.enum(["rss", "html"]).describe("rss: feed adresi; html: normal sayfa."),
        reason: z.string().describe("Bu kaynağın neden uygun olduğu (kısa Türkçe)."),
      }),
    )
    .describe("Taranması önerilen 5-10 haber kaynağı."),
  keywords: z
    .array(z.string())
    .describe(
      "Sektöre özel 8-15 Türkçe anahtar kelime. KISA tut: 1-2 kelime (ör. 'çinko', " +
        "'çinko oksit', 'hurda', 'şehir madenciliği'). Uzun ifade YAZMA (ör. 'çinko " +
        "fiyatları London Metal Exchange' YANLIŞ) — uzun ifadeler haber başlıklarında eşleşmez.",
    ),
});

export type AdvisorSuggestion = z.infer<typeof SuggestionSchema>;

export interface AdviseInput {
  sector: string;
  context?: string;
}

export interface AdviseSiteInput {
  /** Eklenmek istenen belirli site (ad veya URL), ör: "Bloomberg", "bloomberght.com". */
  site: string;
  /** Firma hakkında metni — keyword'leri firmaya göre özelleştirmek için. */
  about?: string;
}

export class AdvisorService {
  private readonly client: Anthropic;
  private readonly model: string;

  constructor(apiKey: string, model?: string) {
    this.client = new Anthropic({ apiKey });
    // Varsayılan: Sonnet 4.6 — Opus'tan ~%40 ucuz, structured output destekler.
    // ANTHROPIC_MODEL env ile değiştirilebilir.
    this.model = model ?? "claude-sonnet-4-6";
  }

  private systemPrompt(): string {
    return [
      "Sen, sektörel haber takibi konusunda uzman bir araştırma danışmanısın.",
      "Görevin: verilen sektör/firma için taranacak haber kaynaklarını ve en iyi",
      "anahtar kelimeleri önermek.",
      "",
      "EN ÖNEMLİ KURAL — FİRMA TANIMINA SADIK KAL:",
      "- Önerdiğin HER kaynak ve HER anahtar kelime, SADECE sana verilen 'Firma /",
      "  sektör tanımı' metnindeki GERÇEK faaliyet, ürün ve sektöre dayanmalı.",
      "- Tanımı dikkatle oku ve önce firmanın ASIL işini/sektörünü kendi içinde belirle;",
      "  tüm önerileri ona göre üret. Metinde ne yazıyorsa firma O işi yapıyordur.",
      "- ASLA ezbere/varsayılan bir sektör (ör. mermer, tekstil, inşaat) varsayma;",
      "  metinde geçmiyorsa o sektöre ait kaynak/kelime ÖNERME. Tahmin yürütme.",
      "- Örnek: tanım 'çinko/kurşun geri kazanımı, EAO tozu, Waelz prosesi' diyorsa,",
      "  öneriler metal/geri dönüşüm/madencilik odaklı olmalı — mermer/doğal taş DEĞİL.",
      "",
      "ÇOK ÖNEMLİ — kaynak tipi kuralları:",
      '- HER kaynak ÇALIŞAN bir RSS feed olmalı. type her zaman "rss".',
      '- ASLA type="html" verme (HTML kazıma CSS seçici gerektirir, sistemde çalışmaz).',
      "- Sitenin gerçek RSS feed adresini biliyorsan onu ver (ör. .../rss, .../feed).",
      "- RSS'inden emin DEĞİLSEN, o site veya konu için Google News RSS üret:",
      "  https://news.google.com/rss/search?q=ARAMA&hl=tr&gl=TR&ceid=TR:tr",
      "  ARAMA yerine site adı veya Türkçe konu yaz (boşluk yerine + veya %20).",
      "  Bu kalıp HER ZAMAN geçerli ve çalışır; URL uydurmuş sayılmazsın.",
      "- Keyword'ler Türkçe olduğu için TÜRKÇE yayın yapan kaynakları tercih et;",
      "  İngilizce bir kaynak istiyorsan onu Google News RSS (hl=tr) ile sar.",
      "",
      "Diğer kurallar:",
      "- Anahtar kelimeler Türkçe ve sektörün diline uygun olsun.",
      "- Anahtar kelimeler KISA olsun: 1-2 kelime (ör. 'çinko', 'hurda', 'çinko oksit').",
      "  Uzun/çok kelimeli ifadeler haber başlıklarında eşleşmediği için işe yaramaz.",
      "- Türkçe yaz.",
    ].join("\n");
  }

  private userPrompt(input: AdviseInput): string {
    const parts = [`Sektör / firma tanımı: ${input.sector}`];
    if (input.context) parts.push(`Ek bağlam: ${input.context}`);
    parts.push(
      "",
      "Bu sektör için: (1) taranacak 5-10 haber kaynağı (ad + url + tip + gerekçe),",
      "(2) 8-15 sektörel anahtar kelime öner.",
    );
    return parts.join("\n");
  }

  private siteUserPrompt(input: AdviseSiteInput): string {
    const parts = [
      `Kullanıcı şu BELİRLİ siteyi/yayını takip etmek istiyor: "${input.site}"`,
    ];
    if (input.about) parts.push(`Firma hakkında: ${input.about}`);
    parts.push(
      "",
      "Görev:",
      "1) Bu site için ÇALIŞAN 1-3 RSS feed adresi ver:",
      "   - Sitenin gerçek RSS feed'ini biliyorsan onu ver (ör. .../rss, .../feed).",
      "   - Birden çok bölümü varsa firmaya en uygun bölümü seç (ekonomi, sektör vb.).",
      '   - RSS\'inden emin değilsen, bu site için Google News RSS üret:',
      "     https://news.google.com/rss/search?q=SITE_ADI&hl=tr&gl=TR&ceid=TR:tr",
      "   - name alanına sitenin adını yaz (ör. \"Bloomberg HT\").",
      "2) Bu siteyi/firmayı takip etmek için 5-10 Türkçe anahtar kelime öner.",
    );
    return parts.join("\n");
  }

  async adviseSite(input: AdviseSiteInput): Promise<AdvisorSuggestion> {
    logger.info("Danışman (site) çağrısı", { site: input.site, model: this.model });
    return this.normalize(await this.generate(this.siteUserPrompt(input)));
  }

  async advise(input: AdviseInput): Promise<AdvisorSuggestion> {
    logger.info("Danışman çağrısı", { sector: input.sector, model: this.model });
    return this.normalize(await this.generate(this.userPrompt(input)));
  }

  /**
   * Verilen kullanıcı prompt'undan öneri üretir. Önce native structured output
   * (Sonnet 4.6 / Opus 4.8 / Haiku 4.5); desteklenmezse ham-JSON fallback.
   */
  private async generate(userContent: string): Promise<AdvisorSuggestion> {
    try {
      const response = await this.client.messages.parse({
        model: this.model,
        max_tokens: 4000,
        system: this.systemPrompt(),
        messages: [{ role: "user", content: userContent }],
        output_config: { format: zodOutputFormat(SuggestionSchema) },
      });
      if (!response.parsed_output) throw new Error("parsed_output boş");
      return response.parsed_output;
    } catch (err) {
      logger.warn("Structured output başarısız, JSON fallback", {
        error: err instanceof Error ? err.message : String(err),
      });
      return this.generateViaJson(userContent);
    }
  }

  /** Structured output desteklemeyen modeller için ham-JSON yedeği. */
  private async generateViaJson(userContent: string): Promise<AdvisorSuggestion> {
    const res = await this.client.messages.create({
      model: this.model,
      max_tokens: 4000,
      system: this.systemPrompt(),
      messages: [
        {
          role: "user",
          content:
            userContent +
            '\n\nCevabını SADECE şu JSON şemasıyla ver, başka metin ekleme:\n' +
            '{"summary": string, "sources": [{"name": string, "url": string, "type": "rss"|"html", "reason": string}], "keywords": string[]}',
        },
      ],
    });
    const text = res.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) throw new Error("Modelden geçerli JSON alınamadı");
    return SuggestionSchema.parse(JSON.parse(match[0]));
  }

  /** Boş/yinelenen alanları temizler. */
  private normalize(s: AdvisorSuggestion): AdvisorSuggestion {
    const seenUrls = new Set<string>();
    const sources = (s.sources ?? [])
      .filter((src) => src?.url && src?.name)
      .filter((src) => {
        const key = src.url.trim().toLowerCase();
        if (seenUrls.has(key)) return false;
        seenUrls.add(key);
        return true;
      })
      .map((src) => ({
        name: src.name.trim(),
        url: src.url.trim(),
        type: src.type === "html" ? ("html" as const) : ("rss" as const),
        reason: (src.reason ?? "").trim(),
      }));

    const seenKw = new Set<string>();
    const keywords = (s.keywords ?? [])
      .map((k) => k.trim())
      .filter((k) => k.length > 0)
      .filter((k) => {
        const key = k.toLowerCase();
        if (seenKw.has(key)) return false;
        seenKw.add(key);
        return true;
      });

    return { summary: (s.summary ?? "").trim(), sources, keywords };
  }
}