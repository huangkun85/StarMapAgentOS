import { allCoreTools } from "./coreTools/index.js";
import { NativeTool, ToolSpec } from "./types/tool.js";

export class ToolRegistry {
  private toolsMap = new Map<string, NativeTool>();

  constructor() {
    // 自动扫描集成内部核心工具
    for (const nativeTool of allCoreTools) {
      this.toolsMap.set(nativeTool.id, nativeTool);
    }
    console.log(`🤖 [工具链中心初始化]: 已成功内聚装配 ${this.toolsMap.size} 个原生精细工具。`);
    console.log(`   📋 工具清单: ${Array.from(this.toolsMap.keys()).join(", ")}`);
  }

  /**
   * 获取单个工具定义
   */
  public getTool(id: string): NativeTool | undefined {
    return this.toolsMap.get(id);
  }

  /**
   * 装配为供大模型 SDK 消耗的扁平工具字典（description + parameters + execute）
   */
  public assemble(options?: { excludeDangerous?: boolean; onlyCategories?: string[] }) {
    const outputTools: Record<string, ToolSpec> = {};

    for (const [id, toolInstance] of this.toolsMap.entries()) {
      if (options?.excludeDangerous && toolInstance.isDangerous) continue;
      if (options?.onlyCategories && !options.onlyCategories.includes(toolInstance.category)) continue;

      outputTools[id] = {
        description: toolInstance.description,
        parameters: toolInstance.parameters,
        execute: toolInstance.execute,
      };
    }

    console.log(`🔧 [工具装配]: 已装配 ${Object.keys(outputTools).length}/${this.toolsMap.size} 个工具（excludeDangerous=${options?.excludeDangerous}, onlyCategories=${options?.onlyCategories || "all"}）`);
    return outputTools;
  }
}
