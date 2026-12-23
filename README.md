# 对拍工坊（Stress Lab）

面向算法竞赛选手的本地 C++ 程序对拍工具。通过 DeepSeek 识别题目、生成数据与暴力程序，在本机编译运行并自动比较输出。

## 当前功能

### 正解对拍

- 输入题目、待测程序和可信正解程序。
- AI 生成随机数据及边界数据。
- 自动编译、运行并比较两个程序的输出。
- 检出 WA、TLE、RE 等问题，保存反例并支持复现。

### 无正解模式

- AI 静态预估时间、空间复杂度以及 TLE／MLE 风险。
- 自动生成独立的 C++ 暴力程序和适合暴力算法的小数据生成器。
- 使用暴力程序作为参照进行对拍，并保存复杂度报告和暴力思路。

### 题目识别

- 支持粘贴或截取题目图片，由多模态模型识别题面、样例、数据规模及资源限制。
- 识别不完整的内容可以手动补充。

## 环境要求

- Node.js 20 或更高版本
- 支持 C++17 的 `g++`
- DeepSeek API 密钥

Windows 下可通过 MSYS2 安装 GCC。程序会尝试自动检测编译器，也可以通过 `CXX` 环境变量指定其绝对路径。

## 启动

```bash
npm install
npm run dev
```

打开 `http://127.0.0.1:7100`，在设置中填写 DeepSeek API 密钥。

生产模式：

```bash
npm run build
npm run start
```

## 配置与隐私

也可以使用环境变量配置：

```bash
cp .env.example .env
```

```dotenv
DEEPSEEK_API_KEY=
DEEPSEEK_MODEL=deepseek-flash
CXX=
```

网页设置中的密钥保存在本机 `data/private/settings.json`。`.env`、`data/`、依赖、构建产物和本地测试记录均已加入 `.gitignore`，不应提交到版本库。

## 测试

启动本地服务后可运行：

```bash
npm run test:smoke
npm run test:brute
npm run test:browser
```

- `test:smoke`：正确程序、错误程序、反例复现和超时检测。
- `test:brute`：真实 AI 复杂度分析、暴力代码生成和小数据对拍。
- `test:browser`：桌面与窄屏交互、历史恢复及页面错误检查。

## 项目结构

```text
server/   Express 服务、DeepSeek 调用、编译运行与任务存储
shared/   前后端共享类型
src/      React 界面
scripts/  功能与浏览器回归脚本
```

## 当前限制

- 目前仅支持 C++，输出采用 Token 比较。
- 复杂度分析是 AI 静态预估，不构成正确性或性能保证。
- AI 生成的暴力程序也可能错误，输出一致不能证明待测程序正确。
- 尚未实施强制内存限制，也不是安全沙箱；请只运行自己信任的代码。
