import fs from "fs";
import path from "path";
import { MemoryStore, MemoryContext, MemoryEntry } from "./types.js";

/**
 * 文件系统版 MemoryStore 实现
 *
 * 文件结构（默认目录: ./data/）：
 *   data/
 *     SOUL.md         ← Agent 灵魂定义
 *     USER.md          ← 用户画像
 *     FACT.md          ← 项目事实
 *     JOURNAL.jsonl    ← 事件日志（每行一个 JSON）
 *
 * 可通 .env 配置路径:
 *   MEMORY_DATA_DIR=./data
 */
export class FileMemoryStore implements MemoryStore {
  private dataDir: string;
  /** 从 JOURNAL 加载最近几条注入 <journal> 区块 */
  private contextSize: number;

  constructor() {
    const configured = process.env.MEMORY_DATA_DIR;
    this.dataDir = configured
      ? path.resolve(configured)
      : path.resolve(process.cwd(), "data");

    this.contextSize = Math.max(1, parseInt(process.env.MEMORY_CONTEXT_SIZE || "10", 10));

    // 确保目录存在
    fs.mkdirSync(this.dataDir, { recursive: true });
  }

  // ====================== 读取 ======================

  async loadContext(): Promise<MemoryContext> {
    return {
      soul: this.readFile("SOUL.md"),
      userProfile: this.readFile("USER.md"),
      facts: this.readFile("FACT.md"),
      journal: this.loadRecentJournal(this.contextSize),
    };
  }

  // ====================== JOURNAL 操作 ======================

  async appendJournal(entry: MemoryEntry): Promise<void> {
    const line = JSON.stringify(entry) + "\n";
    fs.appendFileSync(this.journalPath(), line, "utf-8");
  }

  async searchJournal(query: string, limit = 20): Promise<MemoryEntry[]> {
    const results: MemoryEntry[] = [];
    const q = query.toLowerCase();

    const lines = this.readJournalLines();
    // 从后向前搜索（最近的最相关）
    for (let i = lines.length - 1; i >= 0; i--) {
      if (results.length >= limit) break;
      const entry = this.parseLine(lines[i]);
      if (entry && this.matches(entry, q)) {
        results.push(entry);
      }
    }

    return results;
  }

  // ====================== 写入记忆文件 ======================

  async updateFacts(newContent: string): Promise<void> {
    this.writeFile("FACT.md", newContent);
  }

  async updateUserProfile(newContent: string): Promise<void> {
    this.writeFile("USER.md", newContent);
  }

  // ====================== 内部工具 ======================

  private filePath(name: string): string {
    return path.join(this.dataDir, name);
  }

  private journalPath(): string {
    return this.filePath("JOURNAL.jsonl");
  }

  private readFile(name: string): string {
    const fp = this.filePath(name);
    try {
      return fs.readFileSync(fp, "utf-8");
    } catch {
      // 文件不存在时返回空字符串（首次启动自动创建）
      fs.writeFileSync(fp, "", "utf-8");
      return "";
    }
  }

  private writeFile(name: string, content: string): void {
    fs.writeFileSync(this.filePath(name), content, "utf-8");
  }

  private readJournalLines(): string[] {
    try {
      const raw = fs.readFileSync(this.journalPath(), "utf-8");
      return raw.split(/\r?\n/).filter(Boolean);
    } catch {
      return [];
    }
  }

  private loadRecentJournal(count: number): string {
    const lines = this.readJournalLines();
    const recent = lines.slice(-count);

    if (recent.length === 0) return "";

    return recent
      .map((line, i) => {
        const entry = this.parseLine(line);
        if (!entry) return null;
        const tags = entry.tags?.length ? ` [${entry.tags.join(", ")}]` : "";
        return `  ${entry.timestamp.substring(0, 19)} ${tags}: ${entry.content.substring(0, 120)}`;
      })
      .filter(Boolean)
      .join("\n");
  }

  private parseLine(line: string): MemoryEntry | null {
    try {
      return JSON.parse(line) as MemoryEntry;
    } catch {
      return null;
    }
  }

  private matches(entry: MemoryEntry, queryLower: string): boolean {
    if (entry.content.toLowerCase().includes(queryLower)) return true;
    if (entry.tags?.some((t) => t.toLowerCase().includes(queryLower))) return true;
    return false;
  }
}
