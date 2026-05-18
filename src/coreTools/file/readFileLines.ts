import { NativeTool } from "../../types/tool.js";
import { z } from "zod";
import fs from "fs";
import path from "path";

const WORKSPACE_DIR = path.resolve(process.cwd(), "workspace");

export const readFileLinesTool: NativeTool = {
  id: "read_file_lines",
  category: "file",
  isDangerous: false,
  description: "精准读取指定文件某几行的内容。避免全文读取爆 Token。行号从 1 开始计数。",
  parameters: z.object({
    filename: z.string().describe("相对于工作区的文件路径，例如: src/index.ts"),
    start_line: z.number().describe("起始行号 (从 1 开始)"),
    end_line: z.number().describe("结束行号"),
  }),
  execute: async ({ filename, start_line, end_line }) => {
      const filePath = path.resolve(WORKSPACE_DIR, filename);

      // 安全拦截：防止路径穿越逃逸出沙箱
      if (!filePath.startsWith(WORKSPACE_DIR)) {
        return "❌ [安全拦截]: 严禁访问工作区之外的系统文件。";
      }
      if (!fs.existsSync(filePath)) {
        return `❌ [错误]: 文件 ${filename} 不存在。`;
      }

      const fileContent = fs.readFileSync(filePath, "utf-8");
      const lines = fileContent.split(/\r?\n/);

      if (start_line > lines.length || start_line < 1) {
        return `❌ [错误]: 起始行号 ${start_line} 超出文件实际行数范围 (1-${lines.length})。`;
      }

      const safeEnd = Math.min(end_line, lines.length);
      const slicedLines = lines.slice(start_line - 1, safeEnd);
      return slicedLines
        .map((line, index) => `[Line ${start_line + index}]: ${line}`)
        .join("\n");
    },
};
