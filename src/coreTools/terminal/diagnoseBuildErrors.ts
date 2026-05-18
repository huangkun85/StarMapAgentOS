import { NativeTool } from "../../types/tool.js";
import { z } from "zod";
import { exec } from "child_process";
import path from "path";

const WORKSPACE_DIR = path.resolve(process.cwd(), "workspace");

/**
 * 编译与语法检查工具
 * 运行 tsc --noEmit、npm run lint 等静态检查，对返回的 stderr 进行结构化清洗。
 */
export const diagnoseBuildErrorsTool: NativeTool = {
  id: "diagnose_build_errors",
  category: "terminal",
  isDangerous: false,
  description: "运行编译或语法检查命令（如 tsc --noEmit、npm run lint），自动结构化清洗输出结果，提取行号和错误信息。",
  parameters: z.object({
    build_command: z.string().describe("编译/检查命令，例如: npx tsc --noEmit 或 npm run lint"),
    timeout_ms: z.number().default(60000).describe("可选超时时间（毫秒，默认 60000）"),
  }),
  execute: async ({ build_command, timeout_ms }) => {
      return new Promise((resolve) => {
        exec(build_command, { cwd: WORKSPACE_DIR, timeout: timeout_ms }, (error, stdout, stderr) => {
          const combinedOutput = stdout + "\n" + stderr;
          const outputLines = combinedOutput.split(/\r?\n/);

          // 结构化清洗：提取带有行号的文件错误信息
          // 匹配常见格式: 文件名(行,列): error TSXXXX: 消息
          // 或者: 文件名:行:列 - error ...
          const structuredErrors: string[] = [];
          const rawLines: string[] = [];
          let errorCount = 0;
          let warningCount = 0;

          // 常见编译错误的行号格式正则
          const errorPatterns = [
            /^(.+)\((\d+),(\d+)\):\s+(error|warning)\s+(\w+\d+)\s*:\s*(.+)$/i,  // TS 风格
            /^(.+):(\d+):(\d+):\s+(error|warning)\s*:\s*(.+)$/i,                 // 通用风格
            /^(.+):(\d+):\s+(error|warning)\s*:\s*(.+)$/i,                       // 简化风格
            /^(error|warning)\s+(\w+\d+)\s*:\s*(.+)$/i,                          // 无文件风格
          ];

          for (const line of outputLines) {
            if (!line.trim()) continue;

            rawLines.push(line);

            let matched = false;
            for (const pattern of errorPatterns) {
              const m = line.match(pattern);
              if (m) {
                const severity = (m[1]?.toLowerCase() === "error" || m[4]?.toLowerCase() === "error")
                  ? "error"
                  : "warning";
                if (severity === "error") errorCount++;
                else warningCount++;

                structuredErrors.push(`  [${severity.toUpperCase()}] ${line.trim()}`);
                matched = true;
                break;
              }
            }

            // 如果没匹配到已知模式，但看起来像是编译错误（包含 "error"）
            if (!matched && (line.toLowerCase().includes("error") || line.toLowerCase().includes("warning"))) {
              const severity = line.toLowerCase().includes("error") ? "error" : "warning";
              if (severity === "error") errorCount++;
              else warningCount++;
              structuredErrors.push(`  [${severity.toUpperCase()}][未解析] ${line.trim()}`);
            }
          }

          // 构建摘要
          const summary: string[] = [];
          summary.push(`📊 诊断摘要 (${build_command})`);
          summary.push(`  ${errorCount} 个错误, ${warningCount} 个警告`);
          summary.push("");

          if (structuredErrors.length > 0) {
            summary.push(`📋 问题列表（${structuredErrors.length} 条）：`);
            summary.push(...structuredErrors);
          } else {
            const exitCode = error?.code ?? 0;
            if (exitCode === 0) {
              summary.push("✅ 编译/检查通过，无错误无警告。");
            } else {
              summary.push("⚠️ 检查完成但无法解析具体错误信息。原始输出：");
              summary.push("");
              summary.push(...rawLines.slice(0, 30));
              if (rawLines.length > 30) {
                summary.push(`  ...（剩余 ${rawLines.length - 30} 行已截断）`);
              }
            }
          }

          if (error) {
            summary.push("");
            summary.push(`ℹ️ 进程退出码: ${error.code}`);
          }

          resolve(summary.join("\n"));
        });
      });
    },
};
