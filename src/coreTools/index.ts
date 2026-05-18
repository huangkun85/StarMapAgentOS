import { readFileLinesTool } from "./file/readFileLines.js";
import { listDirectoryTreeTool } from "./file/listDirectoryTree.js";
import { viewFileOutlineTool } from "./file/viewFileOutline.js";
import { locateFilesTool } from "./file/locateFiles.js";
import { searchGrepTool } from "./file/searchGrep.js";
import { writeNewFileTool } from "./edit/writeNewFile.js";
import { strReplaceEditorTool } from "./edit/strReplaceEditor.js";
import { patchDiffEditorTool } from "./edit/patchDiffEditor.js";
import { bashSandboxedTool } from "./terminal/bashSandboxed.js";
import { diagnoseBuildErrorsTool } from "./terminal/diagnoseBuildErrors.js";
import { searchMemoryTool } from "./memory/searchMemory.js";
import { appendJournalTool } from "./memory/appendJournal.js";

export const allCoreTools = [
  // 目录与感知类
  listDirectoryTreeTool,
  viewFileOutlineTool,
  locateFilesTool,

  // 精细化阅读类
  readFileLinesTool,
  searchGrepTool,

  // 精准局部编辑类
  writeNewFileTool,
  strReplaceEditorTool,
  patchDiffEditorTool,

  // 环境执行与反思诊断类
  bashSandboxedTool,
  diagnoseBuildErrorsTool,

  // 记忆自省类
  searchMemoryTool,
  appendJournalTool,
];
