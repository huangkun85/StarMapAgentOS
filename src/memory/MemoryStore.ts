import { FileMemoryStore } from "./FileMemoryStore.js";
import { MemoryStore } from "./types.js";

// ====================== 存储层工厂 ======================

/**
 * 根据环境变量 MEMORY_STORE 创建对应的 MemoryStore 实例
 *
 * 当前支持:
 *   "file"   — FileMemoryStore（默认，零依赖）
 *   "sqlite" — SQLiteMemoryStore（需安装 better-sqlite3）
 *
 * 用法:
 *   MEMORY_STORE=file     （默认）
 *   MEMORY_STORE=sqlite   （生产环境，需装依赖）
 */
export function createMemoryStore(): MemoryStore {
  const type = (process.env.MEMORY_STORE || "file").toLowerCase();

  switch (type) {
    case "sqlite":
      // SQLite 实现作为可选升级，动态 require 避免强依赖
      try {
        const { SQLiteMemoryStore } = require("./SQLiteMemoryStore.js");
        return new SQLiteMemoryStore();
      } catch (err: any) {
        console.warn(`⚠️  SQLite 存储不可用（${err.message}），回退到文件存储。`);
        console.warn(`   请执行: npm install better-sqlite3`);
        return new FileMemoryStore();
      }

    case "file":
    default:
      return new FileMemoryStore();
  }
}

/**
 * 模块级单例 —— 整个进程生命周期只创建一个 MemoryStore
 * 工具函数和 agentLoop 共享同一实例
 */
let _store: MemoryStore | null = null;

export function getMemoryStore(): MemoryStore {
  if (!_store) {
    _store = createMemoryStore();
  }
  return _store;
}
