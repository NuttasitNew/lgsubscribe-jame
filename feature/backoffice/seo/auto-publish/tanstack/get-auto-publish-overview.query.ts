"use client";
import { useQuery } from "@tanstack/react-query";
import { getAutoPublishOverview } from "../server/get-auto-publish-overview.action";
import { autoPublishKeys } from "./query-key";

/** @description ค่าตั้ง + คิวการทยอยเผยแพร่ @page /backoffice/seo/?section=draft */
export const useAutoPublishOverview = () =>
  useQuery({
    queryKey: autoPublishKeys.overview(),
    queryFn: async () => {
      const result = await getAutoPublishOverview();
      if (result.status !== "ok") throw new Error(result.message);
      return result.data;
    },
    staleTime: 30_000,
  });
