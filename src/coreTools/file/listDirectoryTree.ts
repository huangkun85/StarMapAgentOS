import { NativeTool } from "../../types/tool.js";
import { z } from "zod";
import fs from "fs";
import path from "path";

const WORKSPACE_DIR = path.resolve(process.cwd(), "workspace");

/**
 * 轻量树状目录遍历工具
 * 默认只输出一层目录。若开启深度遍历，限制最大深度防止海量 node_modules 爆掉上下文。
 */
export const listDirectoryTreeTool: NativeTool = {
  id: "list_directory_tree",
  category: "perception",
  isDangerous: false,
  description: "轻量树状目录遍历。默认只输出 workspace 根目录下的一层结构。可开启 recursive 并限制 depth。",
  parameters: z.object({
    recursive: z.boolean().default(false).describe("是否递归遍历子目录"),
    depth: z.number().default(2).describe("递归遍历的最大深度（默认 2 层，防止 node_modules 爆上下文）"),
    subpath: z.string().default("").describe("相对于 workspace 的子路径，例如 'src' 或留空表示根目录"),
  }),
  execute: async ({ recursive, depth, subpath }) => {
      const targetDir = path.resolve(WORKSPACE_DIR, subpath || ".");

      if (!targetDir.startsWith(WORKSPACE_DIR)) {
        return "❌ [安全拦截]: 严禁访问工作区之外的系统文件。";
      }
      if (!fs.existsSync(targetDir)) {
        return `❌ [错误]: 目录 ${subpath || "workspace/"} 不存在。`;
      }

      const resultLines: string[] = [];
      const EXCLUDES = new Set(["node_modules", ".git", ".next", "dist", ".cache"]);

      function walk(dir: string, currentDepth: number, prefix: string = "") {
        if (currentDepth > depth) return;

        let entries: fs.Dirent[];
        try {
          entries = fs.readdirSync(dir, { withFileTypes: true });
        } catch {
          return;
        }

        // 排序：目录在前，文件在后，按名称字母序
        entries.sort((a, b) => {
          if (a.isDirectory() && !b.isDirectory()) return -1;
          if (!a.isDirectory() && b.isDirectory()) return 1;
          return a.name.localeCompare(b.name);
        });

        for (let i = 0; i < entries.length; i++) {
          const entry = entries[i];
          if (EXCLUDES.has(entry.name)) continue;

          const isLast = i === entries.length - 1;
          const connector = isLast ? "└── " : "├── ";
          const line = `${prefix}${connector}${entry.name}${entry.isDirectory() ? "/" : ""}`;
          resultLines.push(line);

          if (entry.isDirectory() && recursive && currentDepth < depth) {
            const nextPrefix = prefix + (isLast ? "    " : "│   ");
            walk(path.join(dir, entry.name), currentDepth + 1, nextPrefix);
          }
        }
      }

      const rootName = subpath || "workspace";
      resultLines.push(`${rootName}/`);
      walk(targetDir, 1);

      return resultLines.join("\n");
    },
};
