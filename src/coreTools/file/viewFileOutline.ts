import { NativeTool } from "../../types/tool.js";
import { z } from "zod";
import fs from "fs";
import path from "path";

const WORKSPACE_DIR = path.resolve(process.cwd(), "workspace");

/**
 * 文件大纲提取工具
 * 利用正则仅提取并返回文件中的类名、函数名、接口定义及入参，不返回具体代码体。
 * 大模型在看长代码前，必先用它了解架构。
 */
export const viewFileOutlineTool: NativeTool = {
  id: "view_file_outline",
  category: "perception",
  isDangerous: false,
  description: "提取文件的结构大纲：类名、函数名、接口/类型定义及入参。不返回具体代码体，用于快速了解文件架构。",
  parameters: z.object({
    filename: z.string().describe("相对于工作区的文件路径，例如: src/index.ts"),
  }),
  execute: async ({ filename }) => {
      const filePath = path.resolve(WORKSPACE_DIR, filename);

      if (!filePath.startsWith(WORKSPACE_DIR)) {
        return "❌ [安全拦截]: 严禁访问工作区之外的系统文件。";
      }
      if (!fs.existsSync(filePath)) {
        return `❌ [错误]: 文件 ${filename} 不存在。`;
      }

      const content = fs.readFileSync(filePath, "utf-8");
      const lines = content.split(/\r?\n/);
      const outline: string[] = [];

      outline.push(`📄 文件: ${filename} (共 ${lines.length} 行)`);
      outline.push("");

      // 正则提取各种声明
      const patterns: { regex: RegExp; label: string }[] = [
        // 导出函数 / 箭头函数
        { regex: /^(export\s+)?(async\s+)?function\s+(\w+)\s*\(([^)]*)\)/gm, label: "函数" },
        // 箭头函数变量
        { regex: /^(export\s+)?(const|let|var)\s+(\w+)\s*=\s*(async\s*)?\(([^)]*)\)\s*=>/gm, label: "箭头函数" },
        // 类声明
        { regex: /^(export\s+)?(abstract\s+)?class\s+(\w+)(?:\s+extends\s+\w+)?(?:\s+implements\s+[\w,\s]+)?/gm, label: "类" },
        // 接口
        { regex: /^(export\s+)?interface\s+(\w+)(?:\s+extends\s+[\w,\s]+)?/gm, label: "接口" },
        // 类型别名
        { regex: /^(export\s+)?type\s+(\w+)\s*=/gm, label: "类型别名" },
        // 枚举
        { regex: /^(export\s+)?enum\s+(\w+)/gm, label: "枚举" },
        // 默认导出
        { regex: /^(export\s+)?default\s+(class|function)\s+(\w+)/gm, label: "默认导出" },
      ];

      for (const { regex, label } of patterns) {
        let match: RegExpExecArray | null;
        const patternResults: string[] = [];

        while ((match = regex.exec(content)) !== null) {
          // 获取行号
          const lineNum = getLineNumber(lines, match.index);
          const matchedText = match[0].trim();
          patternResults.push(`  [L${lineNum}] ${matchedText}`);
        }

        if (patternResults.length > 0) {
          outline.push(`🏷️ ${label}:`);
          outline.push(...patternResults);
          outline.push("");
        }
      }

      if (outline.length <= 2) {
        outline.push("⚠️ 未检测到明显的函数、类或接口定义（文件可能为空或纯数据）。");
      }

      return outline.join("\n");
    },
};

function getLineNumber(lines: string[], charIndex: number): number {
  let pos = 0;
  for (let i = 0; i < lines.length; i++) {
    pos += lines[i].length + 1; // +1 for newline
    if (pos > charIndex) return i + 1;
  }
  return lines.length;
}
