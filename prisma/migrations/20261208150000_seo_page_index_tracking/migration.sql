-- CreateTable
CREATE TABLE "SeoPageIndexStatus" (
    "url" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "verdict" TEXT,
    "coverageState" TEXT,
    "indexingState" TEXT,
    "pageFetchState" TEXT,
    "robotsTxtState" TEXT,
    "googleCanonical" TEXT,
    "lastCrawlTime" TIMESTAMP(3),
    "firstIndexedAt" TIMESTAMP(3),
    "error" TEXT,
    "inspectedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeoPageIndexStatus_pkey" PRIMARY KEY ("url")
);

-- CreateTable
CREATE TABLE "SeoIndexCoverageDaily" (
    "date" DATE NOT NULL,
    "totalUrls" INTEGER NOT NULL,
    "indexedUrls" INTEGER NOT NULL,
    "productUrls" INTEGER NOT NULL,
    "productIndexed" INTEGER NOT NULL,
    "syncedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeoIndexCoverageDaily_pkey" PRIMARY KEY ("date")
);

-- CreateTable
CREATE TABLE "SeoProductQueryDaily" (
    "id" BIGSERIAL NOT NULL,
    "date" DATE NOT NULL,
    "page" TEXT NOT NULL,
    "query" TEXT NOT NULL,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "position" DOUBLE PRECISION NOT NULL,
    "syncedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeoProductQueryDaily_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SeoPageIndexStatus_path_idx" ON "SeoPageIndexStatus"("path");

-- CreateIndex
CREATE INDEX "SeoProductQueryDaily_page_date_idx" ON "SeoProductQueryDaily"("page", "date");

-- CreateIndex
CREATE UNIQUE INDEX "SeoProductQueryDaily_date_page_query_key" ON "SeoProductQueryDaily"("date", "page", "query");
