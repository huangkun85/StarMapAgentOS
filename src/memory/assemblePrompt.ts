import { MemoryContext } from "./types.js";

/**
 * 将记忆上下文 + 基础操作规范 → 合成完整的 system prompt
 *
 * 输出格式:
 *
 *   <soul>
 *   ...身份/语气/边界...
 *   </soul>
 *
 *   <user>
 *   ...用户画像...
 *   </user>
 *
 *   <facts>
 *   ...项目知识...
 *   </facts>
 *
 *   <journal>
 *   ...最近事件...
 *   </journal>
 *
 *   ——以下是你必须遵守的操作规范——
 *   ...basePrompt（工具使用规则、工作流程）...
 */
export function assemblePrompt(
  ctx: MemoryContext,
  basePrompt: string
): string {
  const blocks: string[] = [];

  // 1. 灵魂区块
  if (ctx.soul.trim()) {
    blocks.push(`<soul>\n${ctx.soul.trim()}\n</soul>`);
  }

  // 2. 用户画像区块
  if (ctx.userProfile.trim()) {
    blocks.push(`<user>\n${ctx.userProfile.trim()}\n</user>`);
  }

  // 3. 事实知识区块
  if (ctx.facts.trim()) {
    blocks.push(`<facts>\n${ctx.facts.trim()}\n</facts>`);
  }

  // 4. 最近事件区块
  if (ctx.journal.trim()) {
    blocks.push(`<journal>\n${ctx.journal.trim()}\n</journal>`);
  }

  // 5. 基础操作规范
  blocks.push("——以下是你必须遵守的操作规范——");
  blocks.push(basePrompt.trim());

  return blocks.join("\n\n");
}
