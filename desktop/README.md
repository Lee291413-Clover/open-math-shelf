# 学习工作台 · Windows 桌面版

[下载完整安装包](https://github.com/Lee291413-Clover/open-math-shelf/releases/download/desktop-v1.0.0/StudyDesk-1.0.0-windows-x64.zip) · [安装说明](docs/installation.pdf) · [使用说明](docs/usage.pdf) · [交给本机 AI 安装](docs/AI-SETUP.md) · [两页练习册](docs/exercise.pdf)

本目录对应桌面版 1.0.0。初次安装后书架为空，可以导入自己的 PDF。桌面窗口由 C#、WinForms 和 WebView2 提供，配套的 Python 服务负责本地存储、助手连接、文档联动与导出。程序启动和关闭时会管理这个仅监听本机回环地址的服务。

## 安装和配置

1. 将 Releases 中的 `StudyDesk-1.0.0-windows-x64.zip` 全部解压，双击 `安装学习工作台.exe`，点击「安装并打开」。需要 Windows 10 / 11 x64、.NET Framework 4.8 及 WebView2 运行时。安装程序未做商业代码签名，请从本仓库 Releases 获取文件，保留系统安全防护。
2. 点「添加图书 → 关联 PDF」，选包内 `04-体验用书.pdf`。用第 1 页做封面，填书名、勾选至少一个分类，点「加入书架」。翻到第 2 页，试着在「AI 笔记」里新建空白笔记。离线也能记录进度和写笔记。
3. 需要在线讲解或翻译时，在「助手与笔记」选本机 Codex CLI 或 DeepSeek Harness，使用本人的账号登录。完成后刷新连接。AI 额度由所选服务提供。需要 Word 联动和导出 PDF 时，请安装桌面 Microsoft Word。MathType 使用本人已配置的 Word 加载项。
4. 也可以把解压目录中的 `03-交给AI安装与验收.md` 交给能操作本机的 AI。安装器的 `--check` 检查运行环境与包内组件，`--install` 安装到当前用户目录，`--verify` 核验安装结果。详细返回码和验收流程见 [AI 安装说明](docs/AI-SETUP.md)。

## 数据与隐私

- 安装目录为 `%LOCALAPPDATA%\Programs\StudyDesk`。用户数据在 `%LOCALAPPDATA%\StudyDesk\Data`，显示缓存位于 `%LOCALAPPDATA%\StudyDesk\WebView`。浏览器版与桌面版的书架分别保存。
- 书架和离线阅读无需登录。发问时，所选在线助手会收到本次问题、相关教材页或选区等必要内容。请先确认资料适合交给该服务。客户端的登录和用量由用户管理。
- 个人 Word 文档保存在用户指定的位置。用户预览并发送指定选区后，助手才会收到该选区。应用修改需要手动确认。不要将登录材料、个人资料、数据库或导出的备份提交到仓库。
- 换机前退出程序，备份整个 Data 目录和另存的 DOCX、Obsidian 笔记。书架完整备份与「助手与笔记」中的问答备份各自保存不同内容。恢复书架会替换当前书架数据。

## 从源码构建

在 Windows x64 上准备含 Tcl/Tk 的 Python 3.13 x64、Node.js 22.13 或更高版本、.NET Framework 4.8 与 WebView2 Evergreen 运行时。使用普通用户权限，在仓库根目录执行以下 PowerShell 命令。构建目录建议使用较短的本地路径。

```powershell
npm.cmd ci --ignore-scripts --omit=optional --no-audit --no-fund
py -3.13 -m venv .venv
$python = Join-Path $PWD '.venv\Scripts\python.exe'
& $python -m pip install -r .\desktop\requirements.txt
& $python -B .\desktop\build.py
```

输出文件为 `dist\StudyDesk-1.0.0-windows-x64.zip`。脚本在全新的临时目录里构建，使用空书目和仓库中的学科分类。它会生成本次构建的安装器哈希、更新包内 AI 指南，并执行安装器自检。生成文件可能因编译时间、依赖版本等因素与已发布二进制文件的 SHA-256 不同。请用该次构建的清单核对。

构建会从 NuGet 和微软官方渠道获取指定版本的 WebView2 SDK 及安装引导程序。两者都要通过 SHA-256 校验。已有相应的微软原始文件时，可以通过以下可选参数指定缓存路径。

```powershell
& $python -B .\desktop\build.py --sdk .\Microsoft.Web.WebView2.1.0.4443.33.nupkg --bootstrapper .\MicrosoftEdgeWebview2Setup.exe
```

如果微软更新了引导程序，旧的固定校验值可能不再匹配。应先核对微软发布来源和签名，再评审并更新构建脚本中的校验值。请勿跳过校验。

## 代码结构

| 目录 | 用途 |
| --- | --- |
| `app/windows` | C# 桌面窗口、WebView2 集成、应用图标、本机服务入口和打包代码 |
| `app` | SQLite 数据层、Codex 与 DSH 连接、Windows OCR、Word 和 Obsidian 联动 |
| `shelf` | 桌面版书架与 PDF 阅读器。界面工具、书目编辑器、基础样式和分类与仓库根目录共享 |
| `workbench` | 页内问答、上下文、翻译查词、笔记和本地资源 |
| `installer` | 安装界面、组件检查、桌面快捷方式和安装逻辑 |
| `docs` | 面向读者的说明、练习册和示例截图 |

## 许可

项目自有代码沿用仓库的 [MIT 许可](../LICENSE)。第三方软件和资源保留其原有许可。PDF.js、fflate 许可随阅读组件提供，KaTeX、DOMPurify、markdown-it 的声明位于 [workbench/vendor](workbench/vendor)。Windows 运行组件及其许可随安装包提供。Codex、DSH、Microsoft Word 和 MathType 由用户单独安装。
