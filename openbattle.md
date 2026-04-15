# OpenBattle 需求规格说明书 (PRD)

## 1. 项目定位
OpenBattle 是一款基于 Node.js 开发的开源 CLI 工具。它允许用户同时连接多个主流大模型（如 Claude, GPT, DeepSeek），通过多轮辩论、交叉质询、同行评议（Peer Review）机制，针对复杂问题自动博弈迭代，最终输出共识结论或最优解。

当前已接入的 Provider（含 OpenAI 兼容网关模式）：
* OpenAI
* Anthropic
* DeepSeek
* ByteDance Ark（方舟）
* Alibaba
* Zhipu
* Kimi
* MiniMax
* Gemini

---

## 2. 核心架构与配置

### 2.1 架构分层
* 配置层：模型密钥、对战规则、全局参数管理。
* 调度层：消息路由、并发控制、轮次管理。
* 交互层：CLI 命令、用户输入、实时输出渲染。

### 2.2 配置文件规范
* 路径：~/.config/openbattle/openbattle.json
* 权限：文件权限默认为 600，确保密钥安全。
* 结构示例：
{
  "version": "1.0.0",
  "active_models": ["claude-3-5", "gpt-4o"],
  "models": [
    {
      "id": "claude-3-5",
      "provider": "anthropic",
      "api_key": "sk-...",
      "enabled": true
    }
  ],
  "battle_settings": {
    "max_rounds": 5,
    "peer_review": true
  }
}

### 2.3 CLI 命令设计

| 命令 | 功能描述 |
| :--- | :--- |
| openbattle | 启动主对战交互界面 |
| openbattle connect | 交互式配置：选择厂商 -> 勾选模型（Space）-> 输入 API Key |
| openbattle config | 使用系统默认编辑器打开配置文件 |
| openbattle models | 管理 active 模型（Space 勾选，Enter 保存） |
| openbattle export | 导出当前对战完整日志（Markdown/JSON） |

说明：`openbattle list` 已移除。

**对战内快捷指令：**
* /stop：停止对战，并生成最终总结结论。
* /save：手动保存当前博弈日志。
* /info：查看当前轮次、模型状态。

---

## 3. 核心功能需求

### 3.1 多轮博弈流程 (Multi-turn Battle)
当前支持两种模式：
1. Relay（默认）
   - Round 1：第一个激活模型先起草（draft）。
   - Round 2~N：后续模型按激活顺序轮流改写（improve），并由下一个模型评审打分（review）。
   - 停止条件：达到质量阈值（默认 9.0）且分数增量小于稳定阈值（默认 0.3），或达到最大 relay 轮次。
   - 默认最大 relay 轮次 = 当前激活模型数；可通过参数手动覆盖。
2. Classic
   - 保留历史多轮交互逻辑（按 `max_rounds` 执行），支持 `/stop`、`/save`、`/info` 用户干预。

输出特性（Relay）：
* 实时进度：round 开始、actor 完成、review 完成。
* 每轮结果会展示：回答正文、评分、分数增量、评审意见。
* 最终输出：最终答案（final answer）+ 模型表现榜单（贡献分/评审分/总分）。

### 3.2 同行评议评分系统 (Peer-Ranking)
Relay 评分规则：
* 评审维度与权重：
    * correctness 40%
    * completeness 25%
    * actionability 20%
    * clarity 15%
* 每轮记录：总分 + delta（相对上一轮提升）。
* 停止策略：`total >= quality_threshold` 且 `delta < stabilization_delta`。
* 容错：若 reviewer 未返回合法 JSON，使用启发式 fallback 评分，保证流程可继续。

---

## 4. 关键技术细节

### 4.1 消息分发调度器 (Dispatcher)
调度器核心伪代码逻辑：
- 1. 过滤掉当前模型自己的回答。
- 2. 拼接其他专家观点并脱敏处理。
- 3. 构建下一轮质询上下文（包含 User 问题、他人观点、系统对战指令）。

### 4.2 异常处理机制
* API 超时：relay 单次模型调用支持超时保护（`--model-timeout-ms`，默认 120000ms）。
* 状态隔离：单个模型挂掉不影响整体对战流程。
* 配置文件路径默认：`~/.config/openbattle/openbattle.json`（可通过 `--config` 覆盖）。

### 4.3 Battle 参数（当前）
* `--mode relay|classic`：选择对战模式（默认 relay）。
* `--quality-threshold <number>`：relay 质量阈值（默认 9）。
* `--stabilization-delta <number>`：relay 收敛阈值（默认 0.3）。
* `--max-relay-rounds <number>`：relay 最大轮次（默认按激活模型数）。
* `--model-timeout-ms <number>`：单次模型调用超时（默认 120000）。

---

## 5. 非功能需求
* 安全性：API Key 仅本地存储。
* 可用性：CLI 界面支持流式输出渲染与颜色高亮。
* 可扩展性：支持通过 Adapter 快速接入新的模型厂商。

---

## 6. 版本规划
* v1.0.x：基础对战、`/connect`、配置管理、`/models` active 管理、日志导出。
* v1.1.x：增强多轮质询策略与更细粒度上下文路由。
* v1.2.x：完善同行评议体系与增强版身份脱敏引擎。
