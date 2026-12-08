"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Swal from "sweetalert2";
import { findProductSearchOverview } from "../server/find-product-search.action";
import { syncProductSearchNow } from "../server/sync-product-search-now.action";

const productSearchKeys = {
  all: () => ["seo-product-search"] as const,
  overview: () => ["seo-product-search", "overview"] as const,
};

/** ภาพรวมหน้าสินค้าบน Google — ข้อมูลเปลี่ยนวันละครั้งจาก cron */
export const useProductSearchOverview = () =>
  useQuery({
    queryKey: productSearchKeys.overview(),
    queryFn: async () => {
      const result = await findProductSearchOverview();
      if (result.status !== "ok") throw new Error(result.message);
      return result.data;
    },
    staleTime: 5 * 60 * 1000,
  });

/** ตรวจ index + ดึงคำค้นทันที แล้วรีเฟรชตาราง */
export const useSyncProductSearchNow = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: syncProductSearchNow,
    onSuccess: async (result) => {
      void Swal.fire({
        title: result.status === "ok" ? "ตรวจเสร็จ" : "เกิดข้อผิดพลาด",
        text: result.message,
        icon: result.status === "ok" ? "success" : "error",
        timer: result.status === "ok" ? 3000 : 5000,
        showConfirmButton: false,
      });
      await queryClient.invalidateQueries({ queryKey: productSearchKeys.all() });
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
