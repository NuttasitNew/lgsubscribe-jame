-- CreateTable
CREATE TABLE "SeoAutoPublishSetting" (
    "id" TEXT NOT NULL,
    "autoPublishEnabled" BOOLEAN NOT NULL DEFAULT false,
    "articlesPerDay" INTEGER NOT NULL DEFAULT 2,
    "dailyDraftEnabled" BOOLEAN NOT NULL DEFAULT true,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "updatedBy" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "lastRunAt" TIMESTAMP(3),
    "lastRunResult" JSONB,

    CONSTRAINT "SeoAutoPublishSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeoAutoPublishSettingAudit" (
    "id" SERIAL NOT NULL,
    "autoPublishEnabled" BOOLEAN NOT NULL,
    "articlesPerDay" INTEGER NOT NULL,
    "dailyDraftEnabled" BOOLEAN NOT NULL,
    "changedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeoAutoPublishSettingAudit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SeoAutoPublishSettingAudit_createdAt_idx" ON "SeoAutoPublishSettingAudit"("createdAt");

-- Initial values: drip-publish 2 drafts per day, daily drafting off.
INSERT INTO "SeoAutoPublishSetting" ("id", "autoPublishEnabled", "articlesPerDay", "dailyDraftEnabled", "updatedBy", "updatedAt")
VALUES ('default', true, 2, false, 'ตั้งค่าเริ่มต้นตอนเปิดระบบ', CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "SeoAutoPublishSettingAudit" ("autoPublishEnabled", "articlesPerDay", "dailyDraftEnabled", "changedBy")
VALUES (true, 2, false, 'ตั้งค่าเริ่มต้นตอนเปิดระบบ');
