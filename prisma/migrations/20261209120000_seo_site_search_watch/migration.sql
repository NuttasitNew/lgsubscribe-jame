-- CreateTable
CREATE TABLE "SeoSiteQueryDaily" (
    "id" BIGSERIAL NOT NULL,
    "date" DATE NOT NULL,
    "page" TEXT NOT NULL,
    "query" TEXT NOT NULL,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "position" DOUBLE PRECISION NOT NULL,
    "syncedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeoSiteQueryDaily_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeoSitePageDaily" (
    "id" BIGSERIAL NOT NULL,
    "date" DATE NOT NULL,
    "page" TEXT NOT NULL,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "position" DOUBLE PRECISION NOT NULL,
    "syncedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeoSitePageDaily_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeoSiteSyncDay" (
    "date" DATE NOT NULL,
    "pageRows" INTEGER NOT NULL,
    "queryRows" INTEGER NOT NULL,
    "clicks" INTEGER NOT NULL,
    "impressions" INTEGER NOT NULL,
    "syncedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeoSiteSyncDay_pkey" PRIMARY KEY ("date")
);

-- CreateTable
CREATE TABLE "SeoPageWatchCheck" (
    "id" BIGSERIAL NOT NULL,
    "path" TEXT NOT NULL,
    "httpStatus" INTEGER NOT NULL,
    "title" TEXT,
    "description" TEXT,
    "canonical" TEXT,
    "jsonLdTypes" TEXT[],
    "problems" TEXT[],
    "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeoPageWatchCheck_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SeoSiteQueryDaily_page_date_idx" ON "SeoSiteQueryDaily"("page", "date");

-- CreateIndex
CREATE INDEX "SeoSiteQueryDaily_query_date_idx" ON "SeoSiteQueryDaily"("query", "date");

-- CreateIndex
CREATE UNIQUE INDEX "SeoSiteQueryDaily_date_page_query_key" ON "SeoSiteQueryDaily"("date", "page", "query");

-- CreateIndex
CREATE INDEX "SeoSitePageDaily_page_date_idx" ON "SeoSitePageDaily"("page", "date");

-- CreateIndex
CREATE UNIQUE INDEX "SeoSitePageDaily_date_page_key" ON "SeoSitePageDaily"("date", "page");

-- CreateIndex
CREATE INDEX "SeoPageWatchCheck_path_checkedAt_idx" ON "SeoPageWatchCheck"("path", "checkedAt");

