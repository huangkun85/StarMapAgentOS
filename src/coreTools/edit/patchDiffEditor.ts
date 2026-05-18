import { NativeTool } from "../../types/tool.js";
import { z } from "zod";
import fs from "fs";
import path from "path";

const WORKSPACE_DIR = path.resolve(process.cwd(), "workspace");

/**
 * 标准 Diff 应用器
 * 接收标准的 Unified Diff 补丁（类似 Git Diff 的 @@ -10,4 +10,6 @@ 格式）。
 * 当需要在一声令下同时修改文件的多处或多行代码时，此工具比字符串替换更强大。
 */
export const patchDiffEditorTool: NativeTool = {
  id: "patch_diff_editor",
  category: "edit",
  isDangerous: true,
  description: "标准 Unified Diff 应用器。接收类似 git diff 格式的补丁（@@ -line,count +line,count @@），可一次性修改文件的多个位置。比 str_replace_editor 更适合批量修改。",
  parameters: z.object({
    filename: z.string().describe("相对于工作区的文件路径"),
    diff_patch: z.string().describe("标准的 Unified Diff 格式补丁内容。格式示例：\\n@@ -10,4 +10,6 @@\\n 代码上下文\\n-被删除的行\\n+被添加的行\\n 代码上下文"),
  }),
  execute: async ({ filename, diff_patch }) => {
      const filePath = path.resolve(WORKSPACE_DIR, filename);

      if (!filePath.startsWith(WORKSPACE_DIR)) {
        return "❌ [安全拦截]: 严禁修改工作区之外的文件。";
      }
      if (!fs.existsSync(filePath)) {
        return `❌ [错误]: 文件 ${filename} 不存在，无法编辑。如需创建新文件请用 'write_new_file'。`;
      }

      const fileContent = fs.readFileSync(filePath, "utf-8");
      const lines = fileContent.split(/\r?\n/);

      // 解析 Unified Diff 格式
      const hunks = parseUnifiedDiff(diff_patch);
      if (hunks.length === 0) {
        return `❌ [解析失败]: 无法从提供的 diff_patch 中解析出有效的 hunk（需要 @@ ... @@ 格式）。请检查 diff 格式是否正确。\n\n期望格式示例：\n@@ -10,4 +10,6 @@\n 上下文行\n-被删除的行\n+被添加的行\n 上下文行`;
      }

      // 从后向前应用修改，避免行号偏移
      const sortedHunks = [...hunks].sort((a, b) => b.oldStart - a.oldStart);

      // 验证每一段 hunk 的上下文是否匹配
      for (const hunk of sortedHunks) {
        const ctxStart = hunk.oldStart - 1; // 转 0-based
        for (let i = 0; i < hunk.contextLines.length; i++) {
          const ctx = hunk.contextLines[i];
          const lineIndex = ctxStart + i;
          if (lineIndex >= lines.length) {
            return `❌ [上下文不匹配]: 第 ${hunk.oldStart + i} 行超出文件范围（共 ${lines.length} 行）。`;
          }
          // 上下文行必须精确匹配
          if (ctx.startsWith(" ")) {
            const expected = ctx.substring(1);
            if (lines[lineIndex] !== expected) {
              return `❌ [上下文不匹配]: 第 ${hunk.oldStart + i} 行与预期不符。\n  期望: ${expected}\n  实际: ${lines[lineIndex]}\n请检查文件状态或重新生成 diff。`;
            }
          }
        }

        // 删除的行必须精确匹配
        for (let i = 0; i < hunk.removeLines.length; i++) {
          const expected = hunk.removeLines[i].substring(1);
          const lineIndex = ctxStart + hunk.contextLines.length + i;
          if (lines[lineIndex] !== expected) {
            return `❌ [删除行不匹配]: 第 ${lineIndex + 1} 行与预期不符。\n  期望删除: ${expected}\n  实际: ${lines[lineIndex]}`;
          }
        }
      }

      // 从后向前应用所有 hunk 的修改
      let updatedLines = [...lines];
      for (const hunk of sortedHunks) {
        const applyResult = applyHunk(updatedLines, hunk);
        if (!applyResult.success) {
          return `❌ [应用失败]: ${applyResult.error}`;
        }
        updatedLines = applyResult.lines!;
      }

      fs.writeFileSync(filePath, updatedLines.join("\n"), "utf-8");

      const totalChanges = hunks.reduce((sum, h) => sum + h.newCount - h.oldCount, 0);
      return `✅ [成功]: 文件 ${filename} 已通过 Unified Diff 成功更新（${hunks.length} 个 hunk，净变更 ${totalChanges >= 0 ? "+" : ""}${totalChanges} 行）。`;
    },
};

// ========== Unified Diff 解析与应用引擎 ==========

interface DiffHunk {
  oldStart: number;
  oldCount: number;
  newStart: number;
  newCount: number;
  contextLines: string[];    // 以空格开头的行
  removeLines: string[];     // 以 - 开头的行
  addLines: string[];        // 以 + 开头的行
}

function parseUnifiedDiff(diff: string): DiffHunk[] {
  const hunks: DiffHunk[] = [];
  const diffLines = diff.split(/\r?\n/);
  let currentHunk: DiffHunk | null = null;

  for (const line of diffLines) {
    // 解析 hunk 头: @@ -oldStart,oldCount +newStart,newCount @@
    const hunkMatch = line.match(/^@@\s+-(\d+)(?:,(\d+))?\s+\+(\d+)(?:,(\d+))?\s+@@/);
    if (hunkMatch) {
      if (currentHunk) hunks.push(currentHunk);
      currentHunk = {
        oldStart: parseInt(hunkMatch[1]),
        oldCount: parseInt(hunkMatch[2] || "1"),
        newStart: parseInt(hunkMatch[3]),
        newCount: parseInt(hunkMatch[4] || "1"),
        contextLines: [],
        removeLines: [],
        addLines: [],
      };
      continue;
    }

    if (currentHunk) {
      if (line.startsWith("+")) {
        currentHunk.addLines.push(line);
      } else if (line.startsWith("-")) {
        currentHunk.removeLines.push(line);
      } else if (line.startsWith(" ") || line === "") {
        // 空行作为上下文处理
        currentHunk.contextLines.push(line);
      }
    }
  }

  if (currentHunk) hunks.push(currentHunk);
  return hunks;
}

function applyHunk(
  lines: string[],
  hunk: DiffHunk
): { success: true; lines: string[] } | { success: false; error: string } {
  const ctxStart = hunk.oldStart - 1; // 0-based

  // 构建新的行序列：上下文 + 新增行 + 剩余行
  const beforeLines = lines.slice(0, ctxStart);
  const afterLines = lines.slice(ctxStart + hunk.oldCount);
  const newMiddle: string[] = [];

  // 添加上下文行
  for (let i = 0; i < hunk.contextLines.length; i++) {
    newMiddle.push(hunk.contextLines[i].substring(1)); // 去掉前导空格
  }

  // 添加新增行
  for (const add of hunk.addLines) {
    newMiddle.push(add.substring(1)); // 去掉前导 +
  }

  return {
    success: true,
    lines: [...beforeLines, ...newMiddle, ...afterLines],
  };
}
