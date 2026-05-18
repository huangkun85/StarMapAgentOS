# 星图 AI-Coder — 工业级智能编码 Agent

[![TypeScript](https://img.shields.io/badge/TypeScript-5.4-blue)](https://www.typescriptlang.org/)
[![License](https://img.shields.io/badge/License-MIT-green)](LICENSE)

**星图 AI-Coder** 是一款面向企业级研发场景的**轻量级、有状态、可自省**的全栈 AI 编码 Agent。它不只是一个 LLM 包装器，而是一套完整的**工业级软件工程闭环系统**——从需求理解、代码生成、沙箱执行到自动 Debug，全链路自主驱动。

> 🚀 **零运行时依赖**：提供预编译的 `ai-coder.exe` 单文件分发，用户无需安装 Node.js、npm 或任何运行时，双击即运行。

---

## 目录

- [核心特性](#核心特性)
- [系统架构](#系统架构)
- [技术栈](#技术栈)
- [快速开始](#快速开始)
- [项目结构](#项目结构)
- [记忆系统](#记忆系统)
- [构建与分发](#构建与分发)
- [FAQ](#faq)

---

## 核心特性

### 1. 🧠 原生 DeepSeek Reasoning 支持
直接使用 **OpenAI SDK 官方接口**，废弃高层 SDK 的强抽象转译层。利用 OpenAI SDK 运行时**不裁剪非标字段**的特性，`reasoning_content`（思维链）在请求/响应中完整透传，零魔改、零黑盒。

### 2. 🔄 自研 ReAct 有限状态机
摆脱第三方 AI 框架的 `maxSteps` 黑盒限制，手写可控的 `while` 循环决策状态机。在工具执行结果喂回大模型之前，可插入人工确认（HITL）与安全审计钩子，实现 **100% 的可控性**。

### 3. 🛠️ 10 个原生精细工具
| 工具 | 类别 | 用途 |
|------|------|------|
| `list_directory_tree` | 感知 | 递归目录树遍历 |
| `view_file_outline` | 感知 | 提取文件结构大纲 |
| `locate_files` | 感知 | 按文件名模糊搜索 |
| `read_file_lines` | 文件 | 精准范围读取 |
| `search_grep` | 文件 | 跨文件关键词搜索 |
| `write_new_file` | 编辑 | 原子创建新文件 |
| `str_replace_editor` | 编辑 | 精准块替换 |
| `patch_diff_editor` | 编辑 | Unified Diff 批量修改 |
| `bash_sandboxed` | 终端 | 沙箱内命令执行 |
| `diagnose_build_errors` | 终端 | 编译错误结构化诊断 |

### 4. 🧩 分层记忆系统（Soul / Memory）
灵感来自持续学习型 Agent 架构，将 Agent 的"灵魂"与"记忆"分离为独立文件：
- **`SOUL.md`** — Agent 身份、人格、语气、行为边界（不随经验改变）
- **`USER.md`** — 用户画像（姓名、偏好、时区等）
- **`FACT.md`** — 持久项目知识（跨会话保持，Agent 可自更新）
- **`JOURNAL.jsonl`** — 事件日志（自动记录每次会话，支持搜索）

每次请求时，系统自动将上述记忆文件组装为增强版 System Prompt，实现跨会话上下文连贯。

### 5. 🛡️ 多重安全防御
- **高危命令拦截**：黑名单嗅探 `rm -rf /`、`mkfs`、路径穿越等
- **工作区沙箱**：所有文件操作限定在 `./workspace/` 内
- **Token 熔断**：`max_tokens` 硬拦截 + `reasoning_effort` 预算控制
- **执行超时**：30 秒硬超时保护，防止死循环

### 6. 📦 单文件 exe 分发
通过 `esbuild` + `@yao-pkg/pkg` 编译为独立的 `ai-coder.exe`（约 44MB），内置 Node.js 运行时。用户无需安装任何依赖，下载即用。

---

## 系统架构

```mermaid
graph LR
    User[用户] -->|POST /api/coder-agent| API[API 网关]
    API --> ReAct[ReAct FSM 循环]
    ReAct -->|system prompt + 记忆注入| LLM[LLM / DeepSeek]
    LLM -->|tool_calls| Exec[工具执行引擎]
    Exec --> Tools[(10 个原生工具)]
    Tools -->|结果回写| ReAct
    ReAct -->|完成| Response[返回用户]
    Memory[(data/ <br/>SOUL.md <br/>USER.md <br/>FACT.md <br/>JOURNAL.jsonl)] -.->|启动时加载| API
```

### 核心流程

```mermaid
sequenceDiagram
    participant U as 用户
    participant A as API 网关
    participant M as 记忆系统
    participant L as LLM
    participant T as 工具箱

    U->>A: POST /api/coder-agent { messages }
    A->>M: loadContext()
    M-->>A: MemoryContext (soul/user/facts/journal)
    A->>A: assemblePrompt(ctx) → 增强 system prompt
    loop ReAct 循环 (max 12 步)
        A->>L: chat.completions.create(messages + tools)
        L-->>A: response (content / tool_calls / reasoning_content)
        alt 有 tool_calls
            A->>T: execute(toolName, args)
            T-->>A: resultText
            A->>A: push result → messages history
        else 无 tool_calls
            A->>M: appendJournal(session)
            A-->>U: { content, reasoning_content }
        end
    end
```

---

## 技术栈

| 层次 | 技术 | 说明 |
|------|------|------|
| **框架** | Hono + @hono/node-server | 超轻量 Node.js HTTP 框架 |
| **AI SDK** | OpenAI SDK v6 | 原生透传 reasoning_content |
| **类型系统** | Zod + zod-to-json-schema | 运行时类型安全 + 动态 schema 降维 |
| **构建** | esbuild + @yao-pkg/pkg | 极速打包 + 编译为独立 exe |
| **运行时** | tsx (开发) / Node.js 20 (生产) | TypeScript 直接执行 |

---

## 快速开始

### 方式一：源码运行（开发）

```bash
# 1. 克隆仓库
git clone https://github.com/your-org/ai-coder.git
cd ai-coder

# 2. 安装依赖
pnpm install

# 3. 配置环境变量
cp .env.example .env
# 编辑 .env，填入你的 API Key 和模型配置

# 4. 启动开发服务
pnpm dev
```

### 方式二：exe 运行（生产）

```bash
# 1. 下载 ai-coder.exe（Release 页面）
# 2. 在同级目录创建 .env 文件
# 3. 双击 ai-coder.exe
```

### 环境配置

```env
# 服务端口
PORT=3000

# ===== 模型配置 =====
OPENAI_API_KEY=your_api_key_here
OPENAI_BASE_URL=https://api.deepseek.com/v1
OPENAI_MODEL_NAME=deepseek-v4-flash

# ===== 记忆系统 =====
MEMORY_STORE=file
MEMORY_CONTEXT_SIZE=10

# ===== Token 预算 =====
MAX_TOKENS=12000
REASONING_EFFORT=high
```

### API 接口

```bash
# 健康检查
curl http://localhost:3000/api/health

# 查看配置
curl http://localhost:3000/api/config

# 工具列表
curl http://localhost:3000/api/tools

# 调用 Agent
curl -X POST http://localhost:3000/api/coder-agent \
  -H "Content-Type: application/json" \
  -d '{"messages": [{"role": "user", "content": "写一个斐波那契数列函数"}]}'
```

---

## 项目结构

```
ai-coder/
├── src/
│   ├── index.ts                 # 服务入口 + ReAct 循环
│   ├── systemPrompt.ts          # 基础操作规范
│   ├── ToolRegistry.ts          # 工具注册中心
│   ├── types/
│   │   └── tool.ts              # NativeTool 接口定义
│   ├── memory/
│   │   ├── types.ts             # 记忆系统类型
│   │   ├── MemoryStore.ts       # 存储层工厂 + 单例
│   │   ├── FileMemoryStore.ts   # 文件系统实现
│   │   └── assemblePrompt.ts    # System Prompt 合成器
│   └── coreTools/
│       ├── file/                # 文件读写工具 (5)
│       ├── edit/                # 代码编辑工具 (3)
│       ├── terminal/            # 终端执行工具 (2)
│       └── memory/              # 记忆自省工具 (2)
├── data/
│   ├── SOUL.md                  # Agent 灵魂定义
│   ├── USER.md                  # 用户画像
│   ├── FACT.md                  # 项目事实
│   └── JOURNAL.jsonl            # 事件日志
├── dist/
│   ├── bundle.js                # esbuild 打包产物
│   └── ai-coder.exe             # 独立可执行文件
├── workspace/                   # 沙箱工作区
├── .env                         # 环境配置
└── package.json
```

---

## 记忆系统

### 灵魂 vs 记忆

| | 灵魂（SOUL.md） | 记忆（FACT.md / JOURNAL.jsonl） |
|---|---|---|
| **性质** | 规定性 — "你应当…" | 描述性 — "世界是…" |
| **变化频率** | 几乎不变 | 持续更新 |
| **来源** | 一次设定 | 从交互中学习 |
| **举例** | "你是 DeepSeek" | "项目路径是 D:\..." |

### 运行时流程

```
请求进入
  → FileMemoryStore.loadContext()
    → 读 SOUL.md (身份)
    → 读 USER.md (用户画像)
    → 读 FACT.md (项目知识)
    → 读 JOURNAL.jsonl (最近 N 条事件)
  → assemblePrompt() → 合成增强 System Prompt
  → 进入 ReAct 循环
请求结束
  → appendJournal({ timestamp, content, tags })
```

---

## 构建与分发

```bash
# 安装构建依赖
pnpm add -D esbuild @yao-pkg/pkg

# Step 1: 打包为单 JS 文件
npm run build
# → dist/bundle.js (约 270KB, minified)

# Step 2: 编译为独立 exe
npm run pkg
# → dist/ai-coder.exe (约 44MB, 内置 Node.js 20)

# Step 3: 分发
# 用户只需:
#   ai-coder.exe + .env + data/ 目录
# 无需安装 Node.js，双击即运行
```

---

## FAQ

**Q: 支持哪些大模型？**  
A: 任何兼容 OpenAI API 格式的模型。默认配置 DeepSeek（支持 reasoning_content 透传），也可切换为通义千问、GLM 等。

**Q: 如何保护敏感信息？**  
A: 所有代码和 API Key 只在本地运行，仅在发起 LLM 请求时将 prompt 发送到您配置的 API 端点。

**Q: 记忆文件可以版本控制吗？**  
A: 可以。`data/FACT.md` 和 `data/SOUL.md` 适合纳入 Git 仓库；`JOURNAL.jsonl` 建议添加到 `.gitignore`。

**Q: 为什么不使用 Vercel AI SDK？**  
A: Vercel AI SDK 的 provider 层会 stripping 非标字段（如 DeepSeek 的 `reasoning_content`）。直接使用 OpenAI SDK 能原生保留所有协议字段，无需 fetch 拦截或 hack。

---

## License

MIT
