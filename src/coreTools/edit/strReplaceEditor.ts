import { NativeTool } from "../../types/tool.js";
import { z } from "zod";
import fs from "fs";
import path from "path";

const WORKSPACE_DIR = path.resolve(process.cwd(), "workspace");

export const strReplaceEditorTool: NativeTool = {
  id: "str_replace_editor",
  category: "edit",
  isDangerous: true,
  description: "块替换局部编辑器。专门用于修改已存在的文件。通过提供唯一的旧代码块将其替换为新代码块。old_str 必须与源码中的缩进、换行完全一致。",
  parameters: z.object({
    filename: z.string().describe("相对于工作区的文件路径"),
    old_str: z.string().describe("文件中原封不动的、需要被替换的旧代码块（必须完全匹配，包含缩进和换行）"),
    new_str: z.string().describe("准备替换进去的新代码块"),
  }),
  execute: async ({ filename, old_str, new_str }) => {
      const filePath = path.resolve(WORKSPACE_DIR, filename);

      if (!filePath.startsWith(WORKSPACE_DIR)) {
        return "❌ [安全拦截]: 严禁修改工作区之外的文件。";
      }
      if (!fs.existsSync(filePath)) {
        return `❌ [错误]: 文件 ${filename} 不存在，无法编辑。如需创建新文件请用 'write_new_file'。`;
      }

      const fileContent = fs.readFileSync(filePath, "utf-8");

      if (!fileContent.includes(old_str)) {
        return `❌ [编辑失败]: 在 ${filename} 中找不到完全匹配的 'old_str'。请注意核对空格、Tab缩进及换行符(LF/CRLF)。建议先调用 'read_file_lines' 查看最新源码段落后再重试。`;
      }

      // 检查唯一性：如果匹配超过一次，发出警告
      const occurrences = fileContent.split(old_str).length - 1;
      if (occurrences > 1) {
        return `❌ [编辑失败]: 在 ${filename} 中找到 ${occurrences} 处匹配（不唯一）。请提供更多上下文代码以确保 old_str 唯一匹配。`;
      }

      // 执行局部替换
      const updatedContent = fileContent.replace(old_str, new_str);
      fs.writeFileSync(filePath, updatedContent, "utf-8");

      const diffSize = new_str.length - old_str.length;
      return `✅ [成功]: 文件 ${filename} 已完成精准局部更新（变更 ${diffSize >= 0 ? "+" : ""}${diffSize} 字符）。`;
    },
};
