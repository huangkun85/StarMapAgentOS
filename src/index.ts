import { serve } from "@hono/node-server";
import { Hono } from "hono";
import OpenAI from "openai";
import { zodToJsonSchema } from "zod-to-json-schema";
import { ToolRegistry } from "./ToolRegistry.js";
import { CODER_SYSTEM_PROMPT } from "./systemPrompt.js";
import { getMemoryStore } from "./memory/MemoryStore.js";
import { assemblePrompt } from "./memory/assemblePrompt.js";
import * as dotenv from "dotenv";

dotenv.config();

const app = new Hono();
const registry = new ToolRegistry();

// ====================== 模型配置层 ======================

const CONFIG = {
  apiKey: process.env.OPENAI_API_KEY || "",
  baseURL: (process.env.OPENAI_BASE_URL || "https://api.deepseek.com/v1").replace(/\/+$/, ""),
  modelName: process.env.OPENAI_MODEL_NAME || "deepseek-v4-flash",
  maxTokens: parseInt(process.env.MAX_TOKENS || "12000", 10),
  reasoningEffort: (process.env.REASONING_EFFORT || "high") as "low" | "medium" | "high",
};

// 1. 初始化标准 OpenAI SDK 实例（底层完全兼容 DeepSeek）
const openai = new OpenAI({
  apiKey: CONFIG.apiKey,
  baseURL: CONFIG.baseURL,
});

// ====================== 工具适配层 ======================

/**
 * 将 ToolRegistry 中的 Zod schema 工具定义转为 OpenAI 标准 tools 格式
 * - description / parameters 直接从 CoreTool 提取
 * - parameters 经 zodToJsonSchema 转为标准 JSON Schema
 */
function buildOpenAITools(): OpenAI.Chat.ChatCompletionTool[] {
  const tools = registry.assemble();

  return Object.entries(tools).map(([name, t]: [string, any]) => {
    // 转换 Zod schema → JSON Schema，并清洗非标字段
    let parameters: Record<string, any> = { type: "object", properties: {} };
    if (t.parameters) {
      try {
        const raw = zodToJsonSchema(t.parameters);
        if (raw && typeof raw === "object") {
          const { $schema, $defs, definitions, additionalProperties, ...clean } = raw as any;
          parameters = clean;
        }
      } catch {
        // fallback 到空 schema
      }
    }

    return {
      type: "function" as const,
      function: {
        name,
        description: t.description || "",
        parameters,
      },
    };
  });
}

// ====================== Agent ReAct 循环 ======================

/**
 * 基于 OpenAI SDK 的手动 ReAct 自驱循环
 *
 * 与 Vercel AI SDK generateText({ maxSteps }) 的区别：
 * - 消息历史使用原生 OpenAI 格式（role/content/tool_calls/reasoning_content）
 * - reasoning_content 不经任何中间件过滤，运行时完美透传
 * - 循环次数、Token 预算完全可控
 */
async function agentLoop(
  messages: OpenAI.Chat.ChatCompletionMessageParam[],
  maxSteps = 12
): Promise<{ content: string; reasoning: string | null }> {
  // ========== 1. 加载记忆上下文 → 增强 system prompt ==========
  const memoryStore = getMemoryStore();
  const memCtx = await memoryStore.loadContext();
  const enhancedPrompt = assemblePrompt(memCtx, CODER_SYSTEM_PROMPT);

  // 构建完整历史：增强后的系统提示词 + 用户消息
  const localMessages: OpenAI.Chat.ChatCompletionMessageParam[] = [
    { role: "system", content: enhancedPrompt },
    ...messages,
  ];

  // 预构建工具定义（整个循环复用同一份）
  const openAiTools = buildOpenAITools();

  let finalReasoning: string | null = null;

  for (let step = 0; step < maxSteps; step++) {
    console.log(`\n\x1b[90m--- 🔄 [ReAct 第 ${step + 1}/${maxSteps} 步] ---\x1b[0m`);

    // 呼叫大模型
    // 用 as any 透传 reasoning_effort — OpenAI SDK 运行时不做字段过滤
    // 兼容 DeepSeek thinking 模型的私有协议扩展
    const response = await (openai.chat.completions.create as any)({
      model: CONFIG.modelName,
      messages: localMessages,
      tools: openAiTools.length > 0 ? openAiTools : undefined,
      max_tokens: CONFIG.maxTokens,
      reasoning_effort: CONFIG.reasoningEffort,
    });

    const choice = response.choices?.[0];
    if (!choice?.message) {
      throw new Error(`LLM 返回异常: ${JSON.stringify(response)}`);
    }

    const msg = choice.message;

    // 【核心】OpenAI SDK 运行时保留所有非标字段
    // reasoning_content 直接从响应对象读取，无需任何 fetch 拦截
    const reasoningContent = (msg as any).reasoning_content;
    if (reasoningContent) {
      finalReasoning = reasoningContent;
      console.log(`\x1b[36m🧠 [深度思考]:\x1b[0m ${reasoningContent.substring(0, 300)}`);
    }

    if (msg.content) {
      console.log(`\x1b[32m📝 [回应]:\x1b[0m ${msg.content.substring(0, 200)}`);
    }

    // 将大模型本轮回答（含 tool_calls / reasoning_content）追加到历史
    localMessages.push(msg);

    // 检查大模型是否调用了工具
    if (!msg.tool_calls || msg.tool_calls.length === 0) {
      // 无工具调用 → 得出最终结论，退出循环
      console.log(`\x1b[32m🎯 任务完成，退出 ReAct 循环\x1b[0m`);

      // 自动记录本次请求到 JOURNAL
      const userMsg = messages.find((m) => m.role === "user");
      if (userMsg?.content) {
        const summary = typeof userMsg.content === "string"
          ? userMsg.content.substring(0, 120)
          : "多模态请求";
        memoryStore.appendJournal({
          timestamp: new Date().toISOString(),
          content: summary,
          tags: ["session"],
        }).catch(() => {});
      }

      return { content: msg.content || "", reasoning: finalReasoning };
    }

    // 遍历执行每个工具调用
    for (const toolCall of msg.tool_calls) {
      if (toolCall.type !== "function") continue;
      const toolName = toolCall.function.name;
      const toolArgs = JSON.parse(toolCall.function.arguments);

      console.log(`\x1b[33m🛠️  执行工具 -> [${toolName}]\x1b[0m`);

      // 从注册中心获取工具并执行
      const tools = registry.assemble();
      const targetTool = tools[toolName];

      let resultText: string;
      if (targetTool) {
        try {
          resultText = await targetTool.execute(toolArgs);
        } catch (err: any) {
          resultText = `❌ [工具执行异常]: ${err.message}`;
        }
      } else {
        resultText = `❌ [未找到工具]: 注册中心不存在 ${toolName}`;
      }

      console.log(`\x1b[90m👁️  结果: ${resultText.length} 字符\x1b[0m`);

      // 将工具结果追加到对话历史
      localMessages.push({
        role: "tool",
        tool_call_id: toolCall.id,
        content: resultText,
      });
    }

    // 继续下一轮 ReAct 循环
  }

  // 超过最大步数熔断
  memoryStore.appendJournal({
    timestamp: new Date().toISOString(),
    content: "⚠️ 熔断: 执行步数超过限制",
    tags: ["session", "meltdown"],
  }).catch(() => {});

  return {
    content: "⚠️ [熔断]: 执行步数超过限制，任务未完成。",
    reasoning: finalReasoning,
  };
}

// ====================== 路由注册 ======================

app.get("/api/health", (c) => {
  return c.json({
    status: "ok",
    version: "2.0.0",
    provider: "openai",
    model: CONFIG.modelName,
    tools_loaded: (registry as any).toolsMap?.size || 0,
  });
});

app.get("/api/config", (c) => {
  return c.json({
    provider: "openai",
    model: CONFIG.modelName,
    baseURL: CONFIG.baseURL,
    maxTokens: CONFIG.maxTokens,
    reasoningEffort: CONFIG.reasoningEffort,
  });
});

app.get("/api/tools", (c) => {
  const toolsMap = (registry as any).toolsMap as Map<string, any>;
  const toolList = Array.from(toolsMap?.entries() || []).map(([id, t]) => ({
    id,
    category: t.category,
    isDangerous: t.isDangerous,
  }));
  return c.json({ tools: toolList, count: toolList.length });
});

app.post("/api/coder-agent", async (c) => {
  try {
    const { messages } = await c.req.json();

    if (!messages || !Array.isArray(messages)) {
      return c.json({ error: "请求格式错误: messages 数组为必填项。" }, 400);
    }

    console.log("\n" + "=".repeat(55));
    console.log(`📥 Agent 启动`);
    console.log(`📡 驱动: OpenAI SDK  |  模型: ${CONFIG.modelName}`);
    console.log(`🛡️  max_tokens: ${CONFIG.maxTokens}  |  reasoning_effort: ${CONFIG.reasoningEffort}`);
    console.log("=".repeat(55) + "\n");

    const result = await agentLoop(messages, 12);

    console.log("\n\x1b[32m✅ Agent 执行完毕\x1b[0m\n");

    return c.json({
      role: "assistant",
      content: result.content,
      reasoning_content: result.reasoning,
    });
  } catch (err: any) {
    console.error("\n💥 Agent 崩溃:", err.message, "\n");
    return c.json({ error: err.message || "Internal Server Error" }, 500);
  }
});

// ====================== 启动服务 ======================

const port = parseInt(process.env.PORT || "3000");
serve({ fetch: app.fetch, port }, (info) => {
  // 启动时写入一条 JOURNAL 记录
  getMemoryStore().appendJournal({
    timestamp: new Date().toISOString(),
    content: "🚀 服务启动",
    tags: ["system", "startup"],
  }).catch(() => {});

  const storeType = process.env.MEMORY_STORE || "file";
  console.log(`\n🚀 AI-Coder (OpenAI SDK)   http://localhost:${info.port}`);
  console.log(`📡 模型: ${CONFIG.modelName}`);
  console.log(`🛡️  max_tokens=${CONFIG.maxTokens}  reasoning_effort=${CONFIG.reasoningEffort}`);
  console.log(`📂 工作区: ./workspace/`);
  console.log(`🧠 记忆存储: ${storeType}  (data/)`);
  console.log(`   📋 GET /api/health`);
  console.log(`   ⚙️  GET /api/config`);
  console.log(`   🛠️  GET /api/tools`);
  console.log(`   🤖 POST /api/coder-agent\n`);
});
