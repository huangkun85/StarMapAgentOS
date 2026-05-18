import { NativeTool } from "../../types/tool.js";
import { z } from "zod";
import fs from "fs";
import path from "path";

const WORKSPACE_DIR = path.resolve(process.cwd(), "workspace");

/**
 * 关键词全局检索工具
 * 原生封装 grep 逻辑，跨文件搜索某个变量名、函数调用或特定字符串。
 */
export const searchGrepTool: NativeTool = {
  id: "search_grep",
  category: "file",
  isDangerous: false,
  description: "在工作区内跨文件搜索关键词（类似 grep）。支持按文件扩展名过滤，自动排除 node_modules。",
  parameters: z.object({
    pattern: z.string().describe("要搜索的关键词或正则表达式"),
    file_extension: z.string().optional().describe("可选，限定文件扩展名，例如: .ts, .js, .json"),
    max_results: z.number().default(30).describe("最大返回匹配行数（默认 30）"),
    context_lines: z.number().default(0).describe("可选，匹配行前后额外显示的上下文行数（默认 0）"),
  }),
  execute: async ({ pattern, file_extension, max_results, context_lines }) => {
      const results: string[] = [];
      let matchCount = 0;
      const EXCLUDES = new Set(["node_modules", ".git", ".next", "dist", ".cache"]);
      const searchRegex = new RegExp(pattern, "i");

      function walk(dir: string) {
        if (matchCount >= max_results) return;

        let entries: fs.Dirent[];
        try {
          entries = fs.readdirSync(dir, { withFileTypes: true });
        } catch {
          return;
        }

        for (const entry of entries) {
          if (EXCLUDES.has(entry.name)) continue;
          if (matchCount >= max_results) return;

          const fullPath = path.join(dir, entry.name);
          const relativePath = path.relative(WORKSPACE_DIR, fullPath).replace(/\\/g, "/");

          if (entry.isDirectory()) {
            walk(fullPath);
          } else if (entry.isFile()) {
            if (file_extension && !entry.name.endsWith(file_extension)) continue;

            // 仅处理文本文件
            const textExts = [".ts", ".js", ".tsx", ".jsx", ".json", ".md", ".html", ".css", ".scss", ".yaml", ".yml", ".toml", ".env", ".txt", ".vue", ".svelte"];
            const ext = path.extname(entry.name).toLowerCase();
            if (ext && !textExts.includes(ext)) continue;

            try {
              const content = fs.readFileSync(fullPath, "utf-8");
              const lines = content.split(/\r?\n/);

              for (let i = 0; i < lines.length; i++) {
                if (matchCount >= max_results) break;
                if (searchRegex.test(lines[i])) {
                  matchCount++;

                  if (context_lines > 0) {
                    const start = Math.max(0, i - context_lines);
                    const end = Math.min(lines.length - 1, i + context_lines);
                    results.push(`--- ${relativePath}:${i + 1} ---`);
                    for (let j = start; j <= end; j++) {
                      const prefix = j === i ? ">>" : "  ";
                      results.push(`  ${prefix} [L${j + 1}]: ${lines[j]}`);
                    }
                    results.push("");
                  } else {
                    results.push(`  ${relativePath}:${i + 1}:  ${lines[i].trim()}`);
                  }
                }
              }
            } catch {
              // 跳过二进制文件或无法读取的文件
            }
          }
        }
      }

      walk(WORKSPACE_DIR);

      if (results.length === 0) {
        return `🔍 未找到匹配 "${pattern}"${file_extension ? ` (${file_extension})` : ""} 的内容。`;
      }

      const output = [
        `🔍 找到 ${matchCount} 处匹配（显示前 ${results.length} 行）：`,
        "",
        ...results,
      ];

      if (matchCount >= max_results) {
        output.push(`  ... 结果已截断，仍有更多匹配（共 ${matchCount} 处）。`);
      }

      return output.join("\n");
    },
};
