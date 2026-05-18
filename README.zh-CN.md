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
- [常见问题](#常见问题)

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

### 4. 🧩 分层记忆系统（灵魂 / 记忆）

灵感来自持续学习型 Agent 架构，将 Agent 的"灵魂"与"记忆"分离为独立文件：

| 文件 | 角色 | 变化频率 |
|------|------|----------|
| `data/SOUL.md` | **灵魂** — 身份、人格、语气、行为边界 | 几乎不变 |
| `data/USER.md` | **用户画像** — 姓名、偏好、时区 | 逐步积累 |
| `data/FACT.md` | **事实记忆** — 项目知识、架构决策 | 持续更新 |
| `data/JOURNAL.jsonl` | **事件日志** — 会话历史、里程碑 | 每次请求追加 |

每次请求时，系统自动将上述记忆文件组装为增强版 System Prompt，实现跨会话上下文连贯。

### 5. 🛡️ 四层安全防御

```
Layer 1: 高危命令拦截  → 黑名单嗅探 rm -rf /、mkfs 等
Layer 2: 工作区沙箱   → 所有文件操作限定在 ./workspace/ 内
Layer 3: Token 熔断   → max_tokens 硬拦截 + reasoning_effort 预算控制
Layer 4: 执行超时     → 30 秒硬超时保护，防止死循环
```

### 6. 📦 单文件 exe 分发

通过 `esbuild` + `@yao-pkg/pkg` 编译为独立的 `ai-coder.exe`（约 44MB），内置 Node.js 20 运行时。用户无需安装任何依赖，下载即用。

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

### 核心数据流

```mermaid
sequenceDiagram
    participant U as 用户
    participant A as API 网关
    participant M as 记忆系统
    participant L as 大模型
    participant T as 工具箱

    U->>A: POST /api/coder-agent { messages }
    A->>M: loadContext()
    M-->>A: MemoryContext (soul/user/facts/journal)
    A->>A: assemblePrompt(ctx) → 增强 system prompt

    loop ReAct 循环 (最多 12 步)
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

| 层次 | 技术 | 选择理由 |
|------|------|----------|
| **HTTP 框架** | Hono + @hono/node-server | 超轻量，零依赖，TypeScript 原生 |
| **AI 接口** | OpenAI SDK v6 | 原生保留 reasoning_content，无字段过滤 |
| **类型系统** | Zod + zod-to-json-schema | 运行时类型安全 + 动态降维为 JSON Schema |
| **构建** | esbuild | 极速打包（260ms），tree-shaking |
| **编译** | @yao-pkg/pkg | Node.js 源码 → 独立 .exe（约 44MB） |
| **开发** | tsx | TypeScript 直接执行，零配置 |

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
# → http://localhost:3000
```

### 方式二：exe 运行（生产）

```bash
# 1. 从 Release 页面下载 ai-coder.exe
# 2. 在同级目录创建 .env 文件（参考下方）
# 3. 创建 data/ 目录
# 4. 双击 ai-coder.exe
# → 服务自动启动在 http://localhost:3000
```

### 环境配置

```env
# 服务端口
PORT=3000

# ===== 模型配置 =====
# OpenAI 兼容 API（DeepSeek / 通义千问 / GLM 等）
OPENAI_API_KEY=your_api_key_here
OPENAI_BASE_URL=https://api.deepseek.com/v1
OPENAI_MODEL_NAME=deepseek-v4-flash

# ===== 记忆系统 =====
# 存储后端: file | sqlite
MEMORY_STORE=file
# 每次加载最近几条 JOURNAL 注入上下文
MEMORY_CONTEXT_SIZE=10

# ===== Token 预算 =====
MAX_TOKENS=12000
REASONING_EFFORT=high
```

### API 接口

```bash
# 健康检查
curl http://localhost:3000/api/health
# → { "status": "ok", "tools_loaded": 12, "model": "deepseek-v4-flash" }

# 查看配置
curl http://localhost:3000/api/config

# 工具列表
curl http://localhost:3000/api/tools

# 调用 Agent
curl -X POST http://localhost:3000/api/coder-agent \
  -H "Content-Type: application/json" \
  -d '{"messages": [{"role": "user", "content": "写一个斐波那契数列函数"}]}'
# → { "content": "...", "reasoning_content": "..." }
```

---

## 项目结构

```
ai-coder/
├── src/
│   ├── index.ts                 # 服务入口 + ReAct 循环
│   ├── systemPrompt.ts          # 基础操作规范
│   ├── ToolRegistry.ts          # 工具注册中心
│   │
│   ├── types/
│   │   └── tool.ts              # NativeTool 接口定义
│   │
│   ├── memory/                  # === 记忆系统 ===
│   │   ├── types.ts             # 类型定义
│   │   ├── MemoryStore.ts       # 存储层工厂 + 单例
│   │   ├── FileMemoryStore.ts   # 文件系统实现
│   │   └── assemblePrompt.ts    # System Prompt 合成器
│   │
│   └── coreTools/               # === 工具箱 ===
│       ├── file/                # 文件读写 (5个工具)
│       │   ├── listDirectoryTree.ts
│       │   ├── viewFileOutline.ts
│       │   ├── locateFiles.ts
│       │   ├── readFileLines.ts
│       │   └── searchGrep.ts
│       ├── edit/                # 代码编辑 (3个工具)
│       │   ├── writeNewFile.ts
│       │   ├── strReplaceEditor.ts
│       │   └── patchDiffEditor.ts
│       ├── terminal/            # 终端执行 (2个工具)
│       │   ├── bashSandboxed.ts
│       │   └── diagnoseBuildErrors.ts
│       └── memory/              # 记忆自省 (2个工具)
│           ├── searchMemory.ts
│           └── appendJournal.ts
│
├── data/                        # === 记忆数据 ===
│   ├── SOUL.md                  # Agent 灵魂定义
│   ├── USER.md                  # 用户画像
│   ├── FACT.md                  # 项目事实
│   └── JOURNAL.jsonl            # 事件日志
│
├── dist/                        # === 构建产物 ===
│   ├── bundle.js                # esbuild 打包 (270KB)
│   └── ai-coder.exe             # 独立可执行文件 (44MB)
│
├── workspace/                   # 沙箱工作区（Agent 读写目录）
│
├── .env                         # 环境配置
├── README.md                    # 英文文档
├── README.zh-CN.md              # 中文文档
└── package.json
```

---

## 记忆系统

### 灵魂 vs 记忆

| | 灵魂（SOUL.md） | 记忆（FACT.md / JOURNAL.jsonl） |
|---|---|---|
| **性质** | 规定性 — "你应当怎样做" | 描述性 — "世界是怎样的" |
| **变化频率** | 月/年级别 | 每次交互持续更新 |
| **来源** | 开发者一次设定 | Agent 从对话中学习 |
| **错误后果** | Agent 人格扭曲 | Agent 给出错误事实 |
| **类比** | 人的性格底色 | 人的人生经历 |

### 运行时数据流

```
请求进入
  → FileMemoryStore.loadContext()
    → 读 data/SOUL.md           ← 灵魂（身份/语气/原则/边界）
    → 读 data/USER.md           ← 用户画像（姓名/偏好/时区）
    → 读 data/FACT.md           ← 项目事实（架构决策/技术栈）
    → 读 data/JOURNAL.jsonl     ← 最近 N 条事件摘要
  → assemblePrompt(ctx, basePrompt)
    → 合成增强 System Prompt:
        <soul>...</soul>
        <user>...</user>
        <facts>...</facts>
        <journal>...</journal>
        ——操作规范—— (basePrompt)
  → 进入 ReAct 循环
请求结束
  → appendJournal({ timestamp, content, tags })
  → 写入 JOURNAL.jsonl
```

### Agent 自省工具

Agent 在运行中可以主动查询和记录记忆：

```bash
# 搜索历史记忆
# → "之前是否做过类似的类型清理任务？"
search_memory(query="类型清理")

# 主动记录里程碑
# → "完成了用户登录模块，3个API端点"
append_journal(content="完成了登录模块", tags=["feature", "api"])
```

---

## 构建与分发

### 构建命令

```bash
# 安装构建依赖（如未安装）
pnpm add -D esbuild @yao-pkg/pkg

# Step 1: esbuild 打包为单 JS 文件（压缩）
npm run build
# → dist/bundle.js (约 270KB)

# Step 2: 编译为独立 exe
npm run pkg
# → dist/ai-coder.exe (约 44MB，内置 Node.js 20)

# 一步完成
npm run pkg
```

### 分发目录结构

分发给用户时，只需以下文件：

```
ai-coder.exe          ← 双击运行（无需 Node.js）
.env                  ← 配置 API Key / 模型
data/
├── SOUL.md           ← Agent 灵魂（可自定义）
├── USER.md           ← 用户画像（自动填充）
├── FACT.md           ← 项目知识（自动更新）
└── JOURNAL.jsonl     ← 事件日志（自动记录）
```

### 安全保护

```
源码 (.ts)    → 开发时可见
bundle.js     → esbuild 压缩，变量名缩短，逻辑模糊
ai-coder.exe  → pkg 编译，不经解包不可读
```

---

## 设计决策

### 为什么不用 Vercel AI SDK？

Vercel AI SDK 的 provider 层（`convertToOpenAIChatMessages`）会 stripping 非标字段。DeepSeek 的 `reasoning_content` 是 OpenAI 协议之外的私有扩展，在 Vercel 的抽象层中必然被过滤。

**选择 OpenAI SDK 的理由：**
- 它是"薄 HTTP 客户端"，不对消息体做任何字段过滤
- `(msg as any).reasoning_content` 运行时直接读取，零 hack
- 切换其他兼容模型只需改 `.env` 中的 `baseURL` 和 `modelName`

### 为什么自己写 ReAct 循环？

`generateText({ maxSteps })` 虽然方便，但它是黑盒：
- 无法在工具执行前后插入钩子（审计、HITL）
- `reasoning_content` 在多层抽象中丢失
- 循环次数不可动态调整

手写 `while` 循环给予 100% 的控制权，每步都可观测、可干预。

---

## 常见问题

**Q: 支持哪些大模型？**  
A: 任何兼容 OpenAI Chat Completion API 格式的模型。默认配置 DeepSeek（充分利用 reasoning_content），也可切换为通义千问、GLM、OpenAI 等。

**Q: API Key 安全吗？**  
A: 代码完全本地运行。只有在发起 LLM 请求时，会将 prompt 发送到您 `.env` 中配置的 `OPENAI_BASE_URL`。不会向任何第三方上传代码或数据。

**Q: 记忆文件可以纳入版本控制吗？**  
A: `SOUL.md` 和 `FACT.md` 适合纳入 Git 仓库（团队共享 Agent 人格和项目知识）。`USER.md` 和 `JOURNAL.jsonl` 建议添加到 `.gitignore`（包含用户隐私）。

**Q: 如何扩展更多工具？**  
A: 在 `src/coreTools/` 下新建文件，实现 `NativeTool` 接口（`id` / `description` / `parameters` / `execute`），然后在 `coreTools/index.ts` 中注册即可。无需修改任何框架代码。

**Q: 为什么不直接用 Claude Code / Cursor？**  
A: 星图 AI-Coder 定位为**可编程的 Agent 后端服务**——暴露的是 REST API，可以嵌入到任何 CI/CD 流水线、Slack Bot、Web 应用中，而非一个交互式终端工具。

---

## License

MIT

---

**星图 AI-Coder** — 让编码 Agent 拥有灵魂和记忆。
