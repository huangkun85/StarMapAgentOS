import { NativeTool } from "../../types/tool.js";
import { z } from "zod";
import { getMemoryStore } from "../../memory/MemoryStore.js";

/**
 * 追加 JOURNAL 日志的工具
 *
 * Agent 可以在完成一个重要节点后主动记录，让后续会话知道自己做过什么。
 * 例如: "完成了用户模块的 3 个 API" → 下次启动会被注入 <journal> 区块
 */
export const appendJournalTool: NativeTool = {
  id: "append_journal",
  category: "memory",
  isDangerous: false,
  description:
    "记录一条事件到 JOURNAL 日志。每当你完成了一个重要里程碑（创建/修改了关键文件、修复了 bug、做出了架构决策），请主动记录。下次启动时，最近 10 条日志会自动注入到 system prompt 帮你保持上下文连贯。",
  parameters: z.object({
    content: z.string().describe("事件描述，80 字以内，简洁清晰。例如: '完成了登录模块，3 个 API 端点'"),
    tags: z
      .array(z.string())
      .optional()
      .default([])
      .describe("可选标签，例如: ['feature', 'api'] 或 ['bugfix', 'refactor']"),
  }),
  execute: async ({ content, tags }) => {
    const store = getMemoryStore();
    await store.appendJournal({
      timestamp: new Date().toISOString(),
      content,
      tags,
    });
    return `✅ 已记录到 JOURNAL: ${content}`;
  },
};
