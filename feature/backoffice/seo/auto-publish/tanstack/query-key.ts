import { seoArticleKeys } from "../../seo-article/tanstack/query-key";

/**
 * @description Query keys ของการทยอยเผยแพร่บทความ SEO
 * @why อยู่ใต้ seoArticleKeys.overview() — กดเผยแพร่/ปัดตก/ลบบทความ (ซึ่ง invalidate overview) จะรีเฟรชคิวไปด้วย
 */
export const autoPublishKeys = { overview: () => [...seoArticleKeys.overview(), "auto-publish"] as const };
