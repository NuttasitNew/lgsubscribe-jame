"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Swal from "sweetalert2";
import { findSearchOpportunityOverview } from "../server/find-search-opportunity.action";
import { syncSiteSearchNow } from "../server/sync-site-search-now.action";

const searchOpportunityKeys = {
  all: () => ["seo-search-opportunity"] as const,
  overview: () => ["seo-search-opportunity", "overview"] as const,
};

/** โอกาสจาก Google + ติดตามผลการแก้ — ข้อมูลเปลี่ยนวันละครั้งจาก cron */
export const useSearchOpportunityOverview = () =>
  useQuery({
    queryKey: searchOpportunityKeys.overview(),
    queryFn: async () => {
      const result = await findSearchOpportunityOverview();
      if (result.status !== "ok") throw new Error(result.message);
      return result.data;
    },
    staleTime: 5 * 60 * 1000,
  });

/** ดึง Search Console ทั้งเว็บทันที แล้วรีเฟรชตาราง */
export const useSyncSiteSearchNow = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: syncSiteSearchNow,
    onSuccess: async (result) => {
      void Swal.fire({
        title: result.status === "ok" ? "ดึงข้อมูลเสร็จ" : "เกิดข้อผิดพลาด",
        text: result.message,
        icon: result.status === "ok" ? "success" : "error",
        timer: result.status === "ok" ? 3000 : 5000,
        showConfirmButton: false,
      });
      await queryClient.invalidateQueries({ queryKey: searchOpportunityKeys.all() });
    },
    onError: (error) =>
      Swal.fire({
        title: "เกิดข้อผิดพลาด",
        text: error instanceof Error ? error.message : "ไม่สามารถดำเนินการได้",
        icon: "error",
        timer: 4000,
        showConfirmButton: false,
      }),
  });
};
