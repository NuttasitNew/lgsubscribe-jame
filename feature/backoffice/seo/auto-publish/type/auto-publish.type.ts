export interface AutoPublishSettingValues {
  autoPublishEnabled: boolean;
  articlesPerDay: number;
  dailyDraftEnabled: boolean;
}

export interface AutoPublishSetting extends AutoPublishSettingValues {
  revision: number;
  updatedBy: string | null;
  updatedAt: string | null;
}

export interface AutoPublishRunResult {
  published: { seoArticleId: number; slug: string; title: string }[];
  skipped: number;
  quotaLeft: number;
  error?: string;
}

export interface AutoPublishQueueItem {
  seoArticleId: number;
  slug: string;
  title: string;
  createdAt: string;
  /** null = พร้อมเผยแพร่ ; ข้อความ = เหตุผลที่ระบบข้าม (ต้องมีคนแก้/กดเอง) */
  blockedReason: string | null;
}

export interface AutoPublishOverview {
  setting: AutoPublishSetting;
  publishedToday: number;
  queue: AutoPublishQueueItem[];
  lastRunAt: string | null;
  lastRunResult: AutoPublishRunResult | null;
  history: (AutoPublishSettingValues & { changedBy: string; createdAt: string })[];
}
