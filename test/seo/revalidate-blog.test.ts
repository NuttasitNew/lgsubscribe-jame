import { beforeEach, describe, expect, it, vi } from "vitest";

const { revalidatePath } = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("@/lib/seo/prisma", () => ({ default: {} }));

import { revalidateBlog } from "@/feature/backoffice/seo/seo-article/server/public-blog-article.helper";

describe("revalidateBlog", () => {
  beforeEach(() => revalidatePath.mockClear());

  it("refreshes the blog index and the article page", () => {
    revalidateBlog("some-article");
    expect(revalidatePath).toHaveBeenCalledWith("/blog/");
    expect(revalidatePath).toHaveBeenCalledWith("/blog/some-article/");
  });
});
