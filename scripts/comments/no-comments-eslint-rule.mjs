const DIRECTIVE =
  /^(\/\/|\/\*)\s*(eslint-|eslint\s|@ts-|oxlint-|prettier-ignore|biome-ignore|istanbul\s|c8\s|v8\s|webpack[A-Z]|@vite-ignore|#__PURE__|@__PURE__|#__NO_SIDE_EFFECTS__|@refresh|global\s|@vitest-environment|@jest-environment|turbopack|webpackIgnore|#\s*sourceMappingURL|@license|@preserve)/;

/**
 * @why ported from hmp-frontend scripts/comments (no baseline: every file starts at zero)
 * @see ~/.claude/CLAUDE.md คอมเมนต์ — JSDoc tag @why/@usedBy/@invariant/@see
 */
export const isAllowedComment = (text) =>
  text.startsWith("/**") || text.startsWith("///") || text.startsWith("#!") || DIRECTIVE.test(text);

export const noCommentsRule = {
  meta: {
    type: "suggestion",
    docs: { description: "ห้ามคอมเมนต์ในโค้ด ยกเว้น JSDoc และ directive" },
    schema: [],
    messages: {
      banned:
        "ห้ามคอมเมนต์ `//` หรือ `/* */` — ถ้าเป็นเหตุผล/กติกา/สิ่งที่ห้ามพัง ย้ายเข้า JSDoc ของฟังก์ชันที่ export เป็น @why/@invariant/@usedBy/@see ; ถ้าแค่เล่าว่าโค้ดทำอะไรให้ลบ",
    },
  },
  create(context) {
    return {
      Program() {
        for (const c of context.sourceCode.getAllComments()) {
          const text = c.type === "Line" ? `//${c.value}` : `/*${c.value}*/`;
          if (c.type === "Shebang" || isAllowedComment(text)) continue;
          context.report({ loc: c.loc, messageId: "banned" });
        }
      },
    };
  },
};

export const localCommentsPlugin = { rules: { "no-comments": noCommentsRule } };
