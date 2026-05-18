import { z } from "zod";

/**
 * 纯原生工具定义接口
 * - 不依赖任何 AI SDK（Vercel AI SDK / OpenAI SDK …一律不耦合）
 * - description + parameters 可直接用于构建 OpenAI/Anthropic 等任何平台工具定义
 * - execute 接收解析后的参数字典，返回纯文本结果
 */
export interface NativeTool {
  id: string;
  category: "file" | "edit" | "terminal" | "perception" | "memory";
  isDangerous: boolean;
  description: string;
  parameters: z.ZodObject<any>;
  execute: (args: Record<string, any>) => Promise<string>;
}

/**
 * assemble() 输出给大模型 SDK 消耗的扁平工具格式
 */
export interface ToolSpec {
  description: string;
  parameters: z.ZodObject<any>;
  execute: (args: Record<string, any>) => Promise<string>;
}
