import { NativeTool } from "../../types/tool.js";
import { z } from "zod";
import { getMemoryStore } from "../../memory/MemoryStore.js";

/**
 * 搜索 JOURNAL 日志的工具
 *
 * Agent 在接到新任务时，可以先搜索 JOURNAL 了解之前做过什么，
 * 从而避免重复劳动或保持风格一致。
 */
export const searchMemoryTool: NativeTool = {
  id: "search_memory",
  category: "memory",
  isDangerous: false,
  description:
    "搜索历史记忆（JOURNAL 日志），了解当前任务之前是否做过、有什么背景。关键词匹配日志内容和标签。每次最多返回 20 条。",
  parameters: z.object({
    query: z.string().describe("搜索关键词，例如: '类型清理'、'bug修复'、'重构'"),
    limit: z.number().default(10).describe("最大返回条数（默认 10，最多 20）"),
  }),
  execute: async ({ query, limit }) => {
    const store = getMemoryStore();
    const results = await store.searchJournal(query, Math.min(limit || 10, 20));

    if (results.length === 0) {
      return `🔍 未找到与 "${query}" 相关的历史记录。`;
    }

    const lines = results.map((entry, i) => {
      const tags = entry.tags?.length ? ` [${entry.tags.join(", ")}]` : "";
      return `${i + 1}. ${entry.timestamp.substring(0, 19)}${tags}: ${entry.content}`;
    });

    return [
      `🔍 找到 ${results.length} 条相关记忆：`,
      "",
      ...lines,
      "",
      `💡 提示: 这些是历史记录。如果需要更新 FACT.md 来持久化关键知识，请使用 write_new_file。`,
    ].join("\n");
  },
};
