"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Swal from "sweetalert2";
import type { AutoPublishSettingInput } from "../helper/auto-publish-setting-schema";
import { saveAutoPublishSetting } from "../server/save-auto-publish-setting.action";
import { autoPublishKeys } from "./query-key";

/** @description บันทึกค่าตั้งการทยอยเผยแพร่ @page /backoffice/seo/?section=draft @invalidates autoPublishKeys.overview */
export const useSaveAutoPublishSetting = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: AutoPublishSettingInput) => {
      const result = await saveAutoPublishSetting(input);
      if (result.status !== "ok") throw new Error(result.message);
      return result.data;
    },
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: autoPublishKeys.overview() });
      void Swal.fire({
        title: "บันทึกแล้ว",
        icon: "success",
        timer: 1500,
        timerProgressBar: true,
        showConfirmButton: false,
      });
    },
    onError: (error) => {
      void Swal.fire({ title: "บันทึกไม่สำเร็จ", text: error.message, icon: "error" });
    },
  });
};
