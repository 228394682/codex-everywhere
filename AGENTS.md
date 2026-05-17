# 仓库指南

## 项目结构与模块组织

本项目是一个 Node.js 20+ ESM 服务，用于在浏览器中访问由 `tmux` 承载的 Codex 会话。

- `src/server.js`：Express HTTP API、静态资源服务和 WebSocket 连接逻辑。
- `src/config.js`：环境变量配置、工作区白名单和路径校验。
- `src/tmux.js`：tmux 会话创建、查询、校验和终止工具。
- `public/`：浏览器端文件，包括 `index.html`、`app.js`、`styles.css` 和终端界面。
- `test/`：Node 内置测试，目前覆盖配置和 tmux 会话 ID 行为。

## 构建、测试与开发命令

- `npm install`：安装运行依赖。
- `npm start`：通过 `node src/server.js` 启动服务，默认访问 `http://127.0.0.1:3000`。
- `npm run check`：对服务端模块和 `public/app.js` 执行语法检查。
- `npm test`：运行 Node 内置测试套件。

本地运行还需要 `tmux` 在 `PATH` 中，并确保 `codex` 可用；也可以通过 `CODEX_WEB_CODEX_COMMAND` 指定命令。

## 编码风格与命名约定

使用现代 JavaScript 模块，并在相对导入中显式写出 `.js`。保持现有风格：两空格缩进、语句结尾分号、JavaScript 字符串使用单引号、默认优先使用 `const`。变量和函数使用 camelCase，类或构造函数使用 PascalCase，npm 包名使用 kebab-case。浏览器端代码应保持轻量，除非确有必要，不要引入构建工具。

## 测试指南

测试使用 `node:test` 和 `node:assert/strict`。测试文件放在 `test/` 下，并使用 `*.test.js` 命名，例如 `test/config.test.js`。新增逻辑时优先覆盖配置解析、安全边界、会话 ID 校验和 tmux 命令行为。提交前运行 `npm run check` 和 `npm test`。

## 提交与 Pull Request 规范

当前提交历史采用 Conventional Commit 风格，例如 `feat: initial project import`。继续使用简洁提交信息，如 `fix: reject invalid workspace roots` 或 `test: cover session id validation`。

Pull Request 应包含变更摘要、已运行的验证命令，以及必要的配置说明或手动冒烟测试记录。只有 UI 行为变化时才需要附截图或终端输出。若变更环境变量、API 路由或会话生命周期，请在说明中明确标出。

## 安全与配置提示

工作区访问通过 `CODEX_WEB_WORKSPACE_ROOTS` 白名单控制；修改路径逻辑时必须保留 realpath 校验。将会话 ID 和 WebSocket attach 参数视为不可信输入。不要提交本地 tmux socket 文件、密钥或机器专属 IDE 配置。
