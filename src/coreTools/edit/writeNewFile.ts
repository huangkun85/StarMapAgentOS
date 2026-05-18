import { NativeTool } from "../../types/tool.js";
import { z } from "zod";
import fs from "fs";
import path from "path";

const WORKSPACE_DIR = path.resolve(process.cwd(), "workspace");

export const writeNewFileTool: NativeTool = {
  id: "write_new_file",
  category: "edit",
  isDangerous: true,
  description: "仅用于在工作区内全新创建一个文件。如果文件已存在，则此工具会报错拒绝，修改已有文件必须使用 str_replace_editor 或 patch_diff_editor。",
  parameters: z.object({
    filename: z.string().describe("准备创建的文件名或相对路径，例如: user.ts。注意：路径分隔统一使用正斜杠 /"),
    content: z.string().describe("新文件的完整代码内容"),
  }),
  execute: async ({ filename, content }) => {
      const filePath = path.resolve(WORKSPACE_DIR, filename);

      if (!filePath.startsWith(WORKSPACE_DIR)) {
        return "❌ [安全拦截]: 严禁写入工作区之外的目录。";
      }
      if (fs.existsSync(filePath)) {
        return `❌ [拒绝写入]: 文件 ${filename} 已经存在！如果要修改该文件，请改用 'str_replace_editor' 工具进行精准局部更新。`;
      }

      // 自动创建不存在的父级目录
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, content, "utf-8");
      return `✅ [成功]: 文件 ${filename} 已成功全新创建（${content.length} 字符）。`;
    },
};
