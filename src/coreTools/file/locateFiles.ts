import { NativeTool } from "../../types/tool.js";
import { z } from "zod";
import fs from "fs";
import path from "path";

const WORKSPACE_DIR = path.resolve(process.cwd(), "workspace");

/**
 * 全工程文件检索工具
 * 相当于终端的 find . -name "*query*"
 */
export const locateFilesTool: NativeTool = {
  id: "locate_files",
  category: "perception",
  isDangerous: false,
  description: "在工作区内根据文件名关键词检索文件路径。支持大小写不敏感搜索，自动排除 node_modules。",
  parameters: z.object({
    query: z.string().describe("搜索关键词（文件名包含的字符串），例如: config, router, test"),
    file_extension: z.string().optional().describe("可选，按扩展名过滤，例如: .ts, .json, .js"),
    max_results: z.number().default(30).describe("最大返回结果数（默认 30，防爆上下文）"),
  }),
  execute: async ({ query, file_extension, max_results }) => {
      const results: string[] = [];
      const EXCLUDES = new Set(["node_modules", ".git", ".next", "dist", ".cache"]);

      function walk(dir: string) {
        if (results.length >= max_results) return;

        let entries: fs.Dirent[];
        try {
          entries = fs.readdirSync(dir, { withFileTypes: true });
        } catch {
          return;
        }

        for (const entry of entries) {
          if (EXCLUDES.has(entry.name)) continue;

          const fullPath = path.join(dir, entry.name);
          const relativePath = path.relative(WORKSPACE_DIR, fullPath).replace(/\\/g, "/");

          if (entry.isDirectory()) {
            walk(fullPath);
          } else if (entry.isFile()) {
            // 文件名包含查询关键词（大小写不敏感）
            const nameLower = entry.name.toLowerCase();
            const queryLower = query.toLowerCase();
            if (nameLower.includes(queryLower)) {
              // 如果指定了扩展名过滤
              if (file_extension && !entry.name.endsWith(file_extension)) continue;
              results.push(relativePath);
            }
          }
        }
      }

      walk(WORKSPACE_DIR);

      if (results.length === 0) {
        return `🔍 未找到文件名包含 "${query}"${file_extension ? ` (扩展名: ${file_extension})` : ""} 的文件。`;
      }

      const output = [
        `🔍 找到 ${results.length} 个匹配文件（显示前 ${Math.min(results.length, max_results)} 个）：`,
        "",
        ...results.slice(0, max_results).map((r, i) => `  ${i + 1}. ${r}`),
      ];

      if (results.length > max_results) {
        output.push(`  ... 以及另外 ${results.length - max_results} 个结果`);
      }

      return output.join("\n");
    },
};
