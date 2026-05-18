/**
 * 记忆系统核心类型定义
 *
 * 分层抽象：
 * - MemoryEntry     → 单条记忆事件（JOURNAL 的每一行）
 * - MemoryContext   → 从存储层一次性加载的会话记忆快照
 * - MemoryStore     → 存储层接口（可切换文件 / SQLite / Redis 实现）
 */

export interface MemoryEntry {
  timestamp: string;
  content: string;
  tags?: string[];
  sessionId?: string;
}

/**
 * assemblePrompt() 需要的数据快照
 * 每个字段对应一个记忆区块，注入到 system prompt 中
 */
export interface MemoryContext {
  /** SOUL.md — Agent 身份、人格、语气、边界 */
  soul: string;
  /** USER.md — 用户画像（姓名、偏好、时区等） */
  userProfile: string;
  /** FACT.md — 项目事实与持久知识（跨会话保持） */
  facts: string;
  /** JOURNAL.jsonl — 最近 N 条事件摘要文本 */
  journal: string;
}

/**
 * 存储层统一接口
 *
 * 当前默认实现：FileMemoryStore（读/写 .md / .jsonl 文件）
 * 可选实现：SQLiteMemoryStore（better-sqlite3）、RedisMemoryStore（ioredis）
 * 通过 .env MEMORY_STORE=file|sqlite 切换
 */
export interface MemoryStore {
  /** 加载全部记忆上下文（一次性读入内存） */
  loadContext(): Promise<MemoryContext>;

  /** 追加一条事件到 JOURNAL */
  appendJournal(entry: MemoryEntry): Promise<void>;

  /** 全文搜索 JOURNAL（关键词匹配 content + tags） */
  searchJournal(query: string, limit?: number): Promise<MemoryEntry[]>;

  /** 覆写 FACT.md（Agent 运行时学习到新事实后自更新） */
  updateFacts(newContent: string): Promise<void>;

  /** 覆写 USER.md（Agent 了解到新用户偏好后自更新） */
  updateUserProfile(newContent: string): Promise<void>;
}
