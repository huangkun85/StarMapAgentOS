import { NativeTool } from "../../types/tool.js";
import { z } from "zod";
import { exec } from "child_process";
import path from "path";

const WORKSPACE_DIR = path.resolve(process.cwd(), "workspace");

export const bashSandboxedTool: NativeTool = {
  id: "bash_sandboxed",
  category: "terminal",
  isDangerous: true,
  description: "在工作区沙箱内执行本地终端命令（如: npx tsx filename.ts, npm test），用于运行和验证你的代码。拥有 30 秒硬超时保护。",
  parameters: z.object({
    command: z.string().describe("准备执行的 shell 命令。工作目录固定在 workspace 内。"),
    timeout_ms: z.number().default(30000).describe("可选超时时间（毫秒，默认 30000 即 30 秒）"),
  }),
  execute: async ({ command, timeout_ms }) => {
      // 安全拦截高危命令
      const dangerousKeywords = [
        "rm -rf /",
        "mkfs",
        "shutdown",
        "pkill",
        "mv /",
        "dd if=",
        ":(){ :|:& };:",  // fork 炸弹
        "> /dev/sda",
        "chmod 777 /",
      ];
      if (dangerousKeywords.some(keyword => command.toLowerCase().includes(keyword.toLowerCase()))) {
        return "❌ [安全拦截]: 检测到高风险系统敏感指令，已被拒绝执行。";
      }

      // 拦截路径穿越尝试
      if (command.includes("../") || command.includes("..\\")) {
        return "❌ [安全拦截]: 检测到路径穿越尝试 (../)，已被拒绝执行。请在 workspace 目录内操作。";
      }

      return new Promise((resolve) => {
        // 限制执行环境在 workspace 内，并设定超时防止死循环卡死
        exec(command, { cwd: WORKSPACE_DIR, timeout: timeout_ms }, (error, stdout, stderr) => {
          let output = "";
          if (stdout) output += `[STDOUT]:\n${stdout}\n`;
          if (stderr) output += `[STDERR]:\n${stderr}\n`;
          if (error) {
            if (error.killed) {
              output += `❌ [超时异常]: 命令执行由于超过 ${timeout_ms / 1000} 秒上限被系统强行终止。可能存在死循环或执行时间过长。`;
            } else if (error.code === 127) {
              output += `❌ [命令未找到]: 命令 '${command.split(" ")[0]}' 未安装或不在 PATH 中。`;
            } else {
              output += `❌ [执行失败]: 进程退出码为 ${error.code}，错误信息: ${error.message}`;
            }
          }

          const trimmed = output.trim();
          return resolve(trimmed || "✅ 命令执行完成，控制台无任何输出（exit code 0）。");
        });
      });
    },
};
