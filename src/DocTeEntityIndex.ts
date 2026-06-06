/**
 * DocTeEntityIndex — Sprint 1 Core Plugin
 * =========================================
 * Plugin Transformer cho Quartz 5.
 *
 * Nhiệm vụ: Quét toàn bộ file trong vault, đọc frontmatter,
 * phân loại theo entity_type, gắn metadata vào vfile.data
 * để các component (Homepage, Discovery pages) dùng qua allFiles.
 *
 * Cài đặt trong quartz.config.yaml:
 *   plugins:
 *     - source: github:<your-username>/plugin-doc-te-entity-index
 *       enabled: true
 *
 * Hoặc import trực tiếp nếu dùng quartz.ts override.
 *
 * Author: Độc Tê Các / Tê Ngưu
 */

import { QuartzTransformerPlugin } from "@quartz-community/types"

// ─── Type Definitions ──────────────────────────────────────────────────────────

/**
 * 9 entity types của hệ thống Độc Tê Các.
 * Khớp với giá trị entity_type trong frontmatter Obsidian.
 */
export type DocTeEntityType =
  | "people"
  | "text"
  | "events"
  | "places"
  | "concepts"
  | "organizations"
  | "topics"
  | "traditions"
  | "media"

/**
 * Era slugs cho People và Events discovery pages.
 * era_0 → Thế kỷ 6 TCN – 1 TCN (Phật giáo Nguyên thủy)
 * era_1 → Thế kỷ 1 – 5     (Đại thừa khởi phát)
 * era_2 → Thế kỷ 6 – 14    (Thời kỳ Trung đại)
 * era_3 → Thế kỷ 15 – 19   (Thời kỳ Cận đại)
 * era_4 → Thế kỷ 20        (Thời kỳ Hiện đại)
 * era_5 → Thế kỷ 21        (Thời kỳ Đương đại)
 */
export type DocTeEra =
  | "era_0"
  | "era_1"
  | "era_2"
  | "era_3"
  | "era_4"
  | "era_5"

/**
 * Cấu hình một Era để hiển thị trên Discovery page.
 */
export interface EraConfig {
  id: DocTeEra
  /** Ví dụ: "Thế kỷ 6 TCN — Thế kỷ 1 TCN" */
  label: string
  /** Ví dụ: "Phật giáo Nguyên thủy" */
  subtitle: string
}

/**
 * Metadata tối thiểu của một entity node,
 * đã được chuẩn hoá từ frontmatter Obsidian.
 */
export interface DocTeEntityMeta {
  /** Slug đầy đủ, ví dụ: "people/thich-nhat-hanh" */
  slug: string
  /** entity_type trong frontmatter */
  entity_type: DocTeEntityType
  /** Tiêu đề (title trong frontmatter, fallback về slug) */
  title: string
  /** Đoạn mô tả ngắn (abstract trong frontmatter) */
  abstract?: string
  /**
   * URL ảnh thumbnail từ Cloudinary.
   * Frontmatter dạng: thumbnail: /people/thich-nhat-hanh/main
   * Plugin sẽ tự ghép base URL nếu cần.
   */
  thumbnail?: string
  /** Danh sách trường phái / tông phái */
  traditions?: string[]
  /** Era slug (dùng cho people và events) */
  era?: DocTeEra
  /** Hiển thị trên homepage (homepage_appear: true) */
  featured: boolean
  /** Thứ tự sắp xếp thủ công trong discovery page */
  sort_order?: number
  /** Năm sinh (people) */
  birth_year?: number
  /** Năm mất (people) */
  death_year?: number
  /** Năm bắt đầu (events, topics) */
  start_date?: string
  /** Năm kết thúc (events, topics) */
  end_date?: string
  /** Loại cụ thể trong entity (people_type, text_type, ...) */
  sub_type?: string
  /** Tác giả (text) */
  authors?: string[]
  /** Ngôn ngữ gốc (text) */
  origin_language?: string
  /** ISBN (text) */
  isbn?: string
  /** Topic đã hoàn thành (topics) */
  finish?: boolean
  /** Tags / topics liên quan */
  tags?: string[]
  /** Wikilinks đến các node liên quan */
  related_people?: string[]
  related_text?: string[]
  related_concepts?: string[]
}

/**
 * Toàn bộ index đã được nhóm theo entity_type.
 * Gắn vào vfile.data.docTeIndex để component đọc qua allFiles.
 */
export interface DocTeIndex {
  people: DocTeEntityMeta[]
  text: DocTeEntityMeta[]
  events: DocTeEntityMeta[]
  places: DocTeEntityMeta[]
  concepts: DocTeEntityMeta[]
  organizations: DocTeEntityMeta[]
  topics: DocTeEntityMeta[]
  traditions: DocTeEntityMeta[]
  media: DocTeEntityMeta[]
  /** Index nhanh theo slug */
  bySlug: Record<string, DocTeEntityMeta>
  /** Index nhanh theo entity_type + era */
  byEra: Record<DocTeEntityType, Record<DocTeEra, DocTeEntityMeta[]>>
  /** Index nhanh theo tradition */
  byTradition: Record<string, DocTeEntityMeta[]>
  /** Timestamp lúc build (để debug) */
  builtAt: string
}

// ─── Plugin Options ─────────────────────────────────────────────────────────────

export interface DocTeEntityIndexOptions {
  /**
   * Base URL Cloudinary của bạn.
   * Ví dụ: "https://res.cloudinary.com/your-cloud-name/image/upload"
   * Nếu thumbnail trong frontmatter đã là full URL, để trống.
   */
  cloudinaryBase?: string

  /**
   * Tên entity_type nào cần index.
   * Mặc định: tất cả 9 entities.
   */
  includeEntityTypes?: DocTeEntityType[]

  /**
   * Draft pages có index không? Mặc định: false (bỏ qua draft).
   */
  includeDrafts?: boolean
}

const defaultOptions: DocTeEntityIndexOptions = {
  cloudinaryBase: "",
  includeEntityTypes: [
    "people", "text", "events", "places",
    "concepts", "organizations", "topics", "traditions", "media",
  ],
  includeDrafts: false,
}

// ─── Era Configuration ──────────────────────────────────────────────────────────

/**
 * Cấu hình đầy đủ các era — export để component dùng lại.
 * Khớp với slug era_0 → era_5 trong frontmatter.
 */
export const ERA_CONFIG: EraConfig[] = [
  {
    id: "era_0",
    label: "Thế kỷ 6 TCN — Thế kỷ 1 TCN",
    subtitle: "Phật giáo Nguyên thủy",
  },
  {
    id: "era_1",
    label: "Thế kỷ 1 — Thế kỷ 5",
    subtitle: "Đại thừa khởi phát",
  },
  {
    id: "era_2",
    label: "Thế kỷ 6 — Thế kỷ 14",
    subtitle: "Thời kỳ Trung đại",
  },
  {
    id: "era_3",
    label: "Thế kỷ 15 — Thế kỷ 19",
    subtitle: "Thời kỳ Cận đại",
  },
  {
    id: "era_4",
    label: "Thế kỷ 20",
    subtitle: "Thời kỳ Hiện đại",
  },
  {
    id: "era_5",
    label: "Thế kỷ 21",
    subtitle: "Thời kỳ Đương đại",
  },
]

// ─── Helper Functions ────────────────────────────────────────────────────────────

/**
 * Chuẩn hoá thumbnail URL.
 * - Nếu đã là https:// → giữ nguyên
 * - Nếu là path tương đối + có cloudinaryBase → ghép lại
 * - Nếu không có gì → trả undefined
 */
function resolveThumbnail(
  raw: string | undefined,
  cloudinaryBase: string,
): string | undefined {
  if (!raw) return undefined
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw
  if (cloudinaryBase) {
    const base = cloudinaryBase.replace(/\/$/, "")
    const path = raw.startsWith("/") ? raw : `/${raw}`
    // Thêm .jpg extension nếu chưa có
    const withExt = /\.\w{2,4}$/.test(path) ? path : `${path}.jpg`
    return `${base}${withExt}`
  }
  return undefined
}

/**
 * Đảm bảo value là array string.
 * Frontmatter có thể là string đơn hoặc array.
 */
function toStringArray(val: unknown): string[] | undefined {
  if (!val) return undefined
  if (Array.isArray(val)) return val.map(String).filter(Boolean)
  if (typeof val === "string" && val.trim()) return [val.trim()]
  return undefined
}

/**
 * Validate era slug.
 */
function isValidEra(val: unknown): val is DocTeEra {
  return typeof val === "string" &&
    /^era_[0-5]$/.test(val)
}

/**
 * Validate entity type.
 */
function isValidEntityType(val: unknown): val is DocTeEntityType {
  const valid: DocTeEntityType[] = [
    "people", "text", "events", "places",
    "concepts", "organizations", "topics", "traditions", "media",
  ]
  return typeof val === "string" && valid.includes(val as DocTeEntityType)
}

/**
 * Parse một vfile thành DocTeEntityMeta.
 * Trả về null nếu không phải entity hợp lệ.
 */
function parseEntityMeta(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  fileData: any,
  opts: Required<DocTeEntityIndexOptions>,
): DocTeEntityMeta | null {
  const fm = fileData?.frontmatter
  if (!fm) return null

  // Chỉ index nếu có entity_type hợp lệ
  const entityType = fm.entity_type
  if (!isValidEntityType(entityType)) return null

  // Lọc theo includeEntityTypes
  if (!opts.includeEntityTypes.includes(entityType)) return null

  // Bỏ qua draft nếu không includeDrafts
  if (!opts.includeDrafts && fm.draft === true) return null

  const slug = fileData.slug ?? ""

  return {
    slug,
    entity_type: entityType,
    title: fm.title ?? slug,
    abstract: fm.abstract ?? fm.description ?? undefined,
    thumbnail: resolveThumbnail(fm.thumbnail, opts.cloudinaryBase ?? ""),
    traditions: toStringArray(fm.traditions),
    era: isValidEra(fm.era) ? fm.era : undefined,
    featured: fm.homepage_appear === true || fm.featured === true,
    sort_order: typeof fm.sort_order === "number" ? fm.sort_order : undefined,
    birth_year: typeof fm.birth_year === "number" ? fm.birth_year : undefined,
    death_year: typeof fm.death_year === "number" ? fm.death_year : undefined,
    start_date: fm.start_date ?? undefined,
    end_date: fm.end_date ?? undefined,
    sub_type: fm.people_type ?? fm.text_type ?? fm.event_type ??
              fm.concepts_type ?? fm.topic_type ?? undefined,
    authors: toStringArray(fm.authors),
    origin_language: fm.origin_language ?? undefined,
    isbn: fm.isbn ?? undefined,
    finish: fm.finish === true,
    tags: toStringArray(fm.tags),
    related_people: toStringArray(fm.related_people),
    related_text: toStringArray(fm.related_text),
    related_concepts: toStringArray(fm.related_concepts),
  }
}

/**
 * Tạo empty index.
 */
function createEmptyIndex(): DocTeIndex {
  const emptyByEra = {} as DocTeIndex["byEra"]
  const entityTypes: DocTeEntityType[] = [
    "people", "text", "events", "places",
    "concepts", "organizations", "topics", "traditions", "media",
  ]
  const eras: DocTeEra[] = ["era_0", "era_1", "era_2", "era_3", "era_4", "era_5"]
  for (const et of entityTypes) {
    emptyByEra[et] = {} as Record<DocTeEra, DocTeEntityMeta[]>
    for (const era of eras) {
      emptyByEra[et][era] = []
    }
  }

  return {
    people: [],
    text: [],
    events: [],
    places: [],
    concepts: [],
    organizations: [],
    topics: [],
    traditions: [],
    media: [],
    bySlug: {},
    byEra: emptyByEra,
    byTradition: {},
    builtAt: new Date().toISOString(),
  }
}

// ─── Plugin Export ───────────────────────────────────────────────────────────────

/**
 * DocTeEntityIndex — Quartz 5 Transformer Plugin
 *
 * Cách dùng trong quartz.ts override:
 * ```ts
 * import { DocTeEntityIndex } from "./.quartz/plugins"
 *
 * DocTeEntityIndex({
 *   cloudinaryBase: "https://res.cloudinary.com/your-cloud/image/upload",
 * })
 * ```
 *
 * Sau khi plugin chạy, mỗi vfile.data.docTeIndex sẽ chứa
 * toàn bộ index. Trong component, đọc qua:
 * ```tsx
 * const index = allFiles[0]?.docTeIndex  // index giống nhau trên mọi page
 * const people = index?.people ?? []
 * ```
 */
export const DocTeEntityIndex: QuartzTransformerPlugin<DocTeEntityIndexOptions> = (
  userOpts?: DocTeEntityIndexOptions,
) => {
  const opts: Required<DocTeEntityIndexOptions> = {
    ...defaultOptions,
    ...userOpts,
    includeEntityTypes:
      userOpts?.includeEntityTypes ?? defaultOptions.includeEntityTypes!,
  }

  return {
    name: "DocTeEntityIndex",

    /**
     * markdownPlugins: dùng remark để hook vào quá trình parse,
     * gắn docTeIndex vào vfile.data.
     *
     * NOTE: markdownPlugins chạy per-file, nhưng ta cần ALL files.
     * Quartz 5 inject allFiles vào component props — đây là cách
     * đúng đắn nhất. Plugin này dùng markdownPlugins để gắn
     * entity_meta vào từng file. Component sẽ dùng allFiles để
     * build index tổng hợp ở runtime render.
     *
     * Xem DocTeIndexBuilder component bên dưới.
     */
    markdownPlugins() {
      return [
        () => {
          return (_tree: unknown, file: { data: Record<string, unknown> }) => {
            // Parse entity meta từ file hiện tại
            const meta = parseEntityMeta(file.data, opts)
            if (meta) {
              // Gắn vào vfile.data để allFiles expose ra component
              file.data.docTeEntityMeta = meta
            }
          }
        },
      ]
    },
  }
}

// ─── Utility Functions (dùng trong Components) ──────────────────────────────────

/**
 * Build DocTeIndex từ allFiles trong component.
 * Gọi hàm này ở đầu mỗi component cần entity data.
 *
 * ```tsx
 * const index = buildDocTeIndex(allFiles)
 * const featured = index.people.filter(p => p.featured).slice(0, 3)
 * ```
 */
export function buildDocTeIndex(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  allFiles: any[],
): DocTeIndex {
  const index = createEmptyIndex()
  const eras: DocTeEra[] = ["era_0", "era_1", "era_2", "era_3", "era_4", "era_5"]

  for (const file of allFiles) {
    const meta: DocTeEntityMeta | undefined = file.docTeEntityMeta
    if (!meta) continue

    const entityType = meta.entity_type

    // Thêm vào array chính
    ;(index[entityType] as DocTeEntityMeta[]).push(meta)

    // Index theo slug
    index.bySlug[meta.slug] = meta

    // Index theo era
    if (meta.era && eras.includes(meta.era)) {
      index.byEra[entityType][meta.era].push(meta)
    }

    // Index theo tradition (một entity có thể thuộc nhiều tradition)
    if (meta.traditions) {
      for (const tradition of meta.traditions) {
        if (!index.byTradition[tradition]) {
          index.byTradition[tradition] = []
        }
        index.byTradition[tradition].push(meta)
      }
    }
  }

  // Sắp xếp: featured trước, rồi theo sort_order, rồi theo title
  const sortEntities = (arr: DocTeEntityMeta[]): DocTeEntityMeta[] =>
    arr.sort((a, b) => {
      if (a.featured && !b.featured) return -1
      if (!a.featured && b.featured) return 1
      if (a.sort_order !== undefined && b.sort_order !== undefined) {
        return a.sort_order - b.sort_order
      }
      if (a.sort_order !== undefined) return -1
      if (b.sort_order !== undefined) return 1
      return a.title.localeCompare(b.title, "vi")
    })

  // Áp dụng sort cho tất cả entity arrays
  const entityTypes: DocTeEntityType[] = [
    "people", "text", "events", "places",
    "concepts", "organizations", "topics", "traditions", "media",
  ]
  for (const et of entityTypes) {
    ;(index[et] as DocTeEntityMeta[]) = sortEntities(index[et] as DocTeEntityMeta[])
    for (const era of eras) {
      index.byEra[et][era] = sortEntities(index.byEra[et][era])
    }
  }

  // Sort byTradition
  for (const trad of Object.keys(index.byTradition)) {
    index.byTradition[trad] = sortEntities(index.byTradition[trad])
  }

  index.builtAt = new Date().toISOString()
  return index
}

/**
 * Lấy featured entities của một type, tối đa maxCount.
 * Dùng nhanh cho homepage blocks.
 */
export function getFeaturedEntities(
  index: DocTeIndex,
  entityType: DocTeEntityType,
  maxCount = 3,
): DocTeEntityMeta[] {
  const all = index[entityType] as DocTeEntityMeta[]
  const featured = all.filter((e) => e.featured)
  // Nếu không đủ featured, bổ sung từ đầu array
  if (featured.length >= maxCount) return featured.slice(0, maxCount)
  const remaining = all.filter((e) => !e.featured)
  return [...featured, ...remaining].slice(0, maxCount)
}

/**
 * Lấy entities theo era, tối đa maxCount mỗi era.
 * Dùng cho People/Events discovery page.
 */
export function getEntitiesByEra(
  index: DocTeIndex,
  entityType: DocTeEntityType,
): Array<{ config: EraConfig; entities: DocTeEntityMeta[] }> {
  return ERA_CONFIG.map((cfg) => ({
    config: cfg,
    entities: index.byEra[entityType][cfg.id] ?? [],
  }))
}

/**
 * Lấy entities nhóm theo tradition.
 * Dùng cho Text discovery page.
 */
export function getEntitiesByTradition(
  index: DocTeIndex,
  entityType: DocTeEntityType,
): Array<{ tradition: string; entities: DocTeEntityMeta[] }> {
  const result: Array<{ tradition: string; entities: DocTeEntityMeta[] }> = []
  const traditions = new Set<string>()

  const all = index[entityType] as DocTeEntityMeta[]
  for (const entity of all) {
    if (entity.traditions) {
      for (const t of entity.traditions) {
        traditions.add(t)
      }
    }
  }

  for (const tradition of Array.from(traditions).sort((a, b) =>
    a.localeCompare(b, "vi"),
  )) {
    const entities = (index.byTradition[tradition] ?? []).filter(
      (e) => e.entity_type === entityType,
    )
    if (entities.length > 0) {
      result.push({ tradition, entities })
    }
  }

  return result
}

// ─── Type Declaration for vfile ──────────────────────────────────────────────────

declare module "vfile" {
  interface DataMap {
    /** Entity metadata gắn bởi DocTeEntityIndex plugin */
    docTeEntityMeta: DocTeEntityMeta | undefined
  }
}
