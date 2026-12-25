# 学习工作台 1.0.0｜Windows x64 安装与验收

> 可以直接对有本机操作能力的 AI 说
>
> 请按这份说明，用我当前的 Windows 账户安装学习工作台，先完成离线功能，再按我的选择配置 Codex 或 DSH。用压缩包里的练习册验收。我自己完成登录，未经我同意不要启用付费服务、发送私人资料或修改现有文档。最后告诉我安装在哪里、从哪启动、实测结果和还缺什么。

如果你是协助安装的 AI，请先确认你在收件人的 Windows 电脑上操作。只收到本文、没有本机访问能力时，明确说明无法代装，引导用户双击同目录的安装程序。不要把安装包或用户书库转发到其他服务。

## 1　确认文件和范围

- 目标是安装已编译的桌面版。用随包安装器，不需要克隆仓库、启动网页服务、安装 Python、配置开发环境或安装浏览器扩展。
- 安装使用当前用户权限。先把 ZIP 全部解压到可写的本地文件夹。安装包另含安装说明、使用说明、校验清单和两页原创练习册。
- 本次版本的安装器未做商业代码签名。请先向发送方确认来源。随包哈希仅用于发现文件损坏，不能单独证明发布者身份。系统策略阻止运行时停止该步骤，保留防护并请管理员核准。不要通过解除锁定、关闭防护或更改策略规避警告。
- 不读取私人 PDF、Word、聊天记录、旧书库、浏览器资料或登录文件。不要索取密码、令牌、验证码、API 密钥，也不要要求用户粘贴完整环境变量、配置或登录命令输出。安装选用官方渠道，任何付款、订阅、账号切换或对外发起测试提问都必须先获得相应授权。
- 如果目标机已有同一版本或已有数据，保留它们。涉及修复时先退出程序、确认已完成备份。不要恢复备份、删除数据库、迁入旧书库或覆盖用户文档。若没有许可向已有库添加测试记录，跳过试读并说明原因。

## 2　检查安装器

在解压出的文件夹中开启普通权限的 Windows PowerShell。以下各段在同一会话依次执行。若当前目录不对，请先用 `Set-Location -LiteralPath` 指向实际解压文件夹。不要假定用户的盘符、用户名或桌面位置。

```powershell
$ErrorActionPreference = 'Stop'
$folder = (Get-Location).Path
$setup = Join-Path $folder '安装学习工作台.exe'
$lesson = Join-Path $folder '04-体验用书.pdf'
$appDir = Join-Path $env:LOCALAPPDATA 'Programs\StudyDesk'
$app = Join-Path $appDir '学习工作台.exe'
$data = Join-Path $env:LOCALAPPDATA 'StudyDesk\Data'
$desktop = [Environment]::GetFolderPath('DesktopDirectory')
if (-not [Environment]::Is64BitOperatingSystem) { throw '需要 Windows x64' }
if (-not (Test-Path -LiteralPath $setup -PathType Leaf)) { throw '请核对解压文件夹' }
$expected = 'E99F8C778D54B59A43BD2A8662C01E88B27621E69BB20E5E91126FCC4ACB626F'
if ((Get-FileHash -LiteralPath $setup -Algorithm SHA256).Hash -ne $expected) {
    throw '安装器与这版说明不匹配。请从可信发送方重新获取同一版本。'
}
function Invoke-StudyDeskSetup([string]$Action) {
    $p = Start-Process -FilePath $setup -ArgumentList $Action -WorkingDirectory $folder -WindowStyle Hidden -Wait -PassThru
    if ($p.ExitCode -ne 0) { throw ("学习工作台安装器返回码 " + $p.ExitCode) }
}
Invoke-StudyDeskSetup '--check'
```

`--check` 校验安装器内置组件与运行条件，不会安装软件。遇到错误先按下表处理，再从这段重新检查。若安装器在进入检查前就无法运行，先核对 Windows 10 / 11 x64 与 .NET Framework 4.8。

| 返回码 | 处理方式 |
| --- | --- |
| 0 | 此命令通过。检查通过后才安装。 |
| 2 / 10 | 核对参数与 Windows x64 环境，macOS、Linux 及 32 位 Windows 不适用。 |
| 11 | 用微软 [.NET Framework 4.8](https://dotnet.microsoft.com/zh-cn/download/dotnet-framework/net48) 官方运行时或更高版本。仅按系统要求重启。 |
| 12 | 双击安装器点「补装 WebView2」，等微软安装结束。也可从 [WebView2 官网](https://developer.microsoft.com/zh-cn/microsoft-edge/webview2/) 选择 Evergreen 独立安装程序 x64。系统已装则跳过。图形安装和命令行安装任选一种，避免同时启动。 |
| 13 | 有另一个安装器或工作台正在运行。请用户保存并正常退出，不要强制终止。 |
| 14 | 安装包内部校验失败，重新获取压缩包。不要手工拼装。 |
| 15 / 16 | 目标目录冲突或桌面快捷方式无法创建。核对路径和权限，保留既有文件。快捷方式失败时先查看程序是否已经安装。 |
| 17 | 已安装文件与本版不一致，确认版本与备份后再用安装器修复。 |
| 20 / 其他错误 | 检查磁盘可用空间、解压目录、系统提示及写入权限。双击安装器查看具体提示，不改用户的安全配置。 |

图形界面路线为双击「安装学习工作台.exe」→「安装并打开」。已完成图形安装时直接跳到下一节的 `--verify`。如果存在非本版本安装目录，先核对所属软件，禁止直接删除或覆盖。

## 3　为当前用户安装与验证

```powershell
if (-not (Test-Path -LiteralPath $appDir)) {
    Invoke-StudyDeskSetup '--install'
} elseif (-not (Test-Path -LiteralPath (Join-Path $appDir 'StudyDesk.release') -PathType Leaf)) {
    throw '同名目录已有其他内容，未覆盖。请核对安装位置。'
}
Invoke-StudyDeskSetup '--verify'
$ws = New-Object -ComObject WScript.Shell
$links = foreach ($name in @('学习工作台.lnk','学习工作台（桌面版）.lnk','图书馆学习工作台.lnk')) {
    $link = Join-Path $desktop $name
    if (Test-Path -LiteralPath $link -PathType Leaf) {
        $shortcut = $ws.CreateShortcut($link)
        if ($shortcut.TargetPath -eq $app -and -not $shortcut.Arguments) { $name }
    }
}
if (-not $links) { throw '请先退出工作台，再运行同版本安装器修复快捷方式。' }
Write-Output $links
Start-Process -FilePath $app -WorkingDirectory $appDir
```

最后一行打开用户需要操作的桌面窗口。`--install` 只安装及创建入口，不自动登录。`--verify` 比较程序文件和安装清单，不验证用户账号。若已确认原软件属于本版本且获准修复，保存并退出工作台，再执行 `Invoke-StudyDeskSetup '--install'`，重新验证。缺少运行组件时不跳过检查。重复运行同一版本会复用匹配的程序，修复损坏文件时旧程序可能保存在相邻的 `StudyDesk.previous-…` 目录，勿自动删除。

## 4　按本人选择接入助手

基础阅读可离线使用。先问清收件人想用哪个助手，若已指定则直接按选择操作。已有客户端优先，未授权安装附加软件时只完成离线安装。工作台不会自动切换到其他服务。此版支持以下两种登录。

### A　Codex 与 ChatGPT

1. 检查当前 Windows 用户能否使用 Codex CLI。先查看 `Get-Command codex.exe,codex.cmd -ErrorAction SilentlyContinue`。找到可执行文件时，可在本机运行 `codex.exe --version`、`codex.exe login status`，npm 安装可将命令名改为 `codex.cmd`。仅向用户报告是否已用 ChatGPT 登录，不转发原始输出。
2. 若缺失，按 [OpenAI 官方 CLI 指南](https://developers.openai.com/codex/cli/) 配置原生 Windows 版本。选用 npm 方式时需已安装 [Node.js 官方 LTS](https://nodejs.org/)。征得同意后只安装所需组件。已有可用版本时无需升级。

```powershell
npm.cmd --version
npm.cmd install -g @openai/codex
codex.cmd --version
```

3. 关闭并重开工作台，在左侧「助手与笔记」选 Codex →「登录」。让本人在官方页面完成 [ChatGPT 登录](https://developers.openai.com/codex/auth/)，返回后点「刷新连接」→「使用」。若账号已登录，避免反复启动登录。不要改写原有客户端配置。只有 API 密钥、网页版或仅 WSL 内的 CLI 不足以完成本版本机连接。
4. 若识别不到，检查当前 Windows 用户的 PATH 是否有 `codex.exe`，或 `codex.cmd` 所在目录下的官方 npm 包是否带有原生 Windows 可执行文件。必要时关闭安装前已打开的终端，用新终端或桌面快捷方式重开工作台。没有权限时不要擅改系统 PATH。

### B　DSH 与 DeepSeek Harness

1. 优先使用 [DeepSeek Harness 官方客户端](https://www.deepseek.com/harness/)。可检查 `%LOCALAPPDATA%\Programs\DeepSeek Harness\DeepSeek Harness.exe` 和 `resources\app.asar` 是否存在，或 PATH 是否能解析 `dsh.exe`。只核对安装文件，不检查账户目录。
2. 如未安装，在用户同意下按官方页面安装 Windows 桌面版。让本人完成登录。工作台内点「助手与笔记」→ DSH →「打开登录」或「刷新连接」→「使用」。仅命令行版需要在客户端自行完成登录。
3. 显示「已安装」只表示检测到客户端。回答成功后才登记为可用。DSH 主要接收原文或本机 Windows OCR 识别的文字。复杂公式识别有误时，先手动校对或征得同意后改用 Codex。

### 可选组件

- 个人 DOCX 编辑、并排排版及 PDF 导出需要已经激活的桌面 Microsoft Word。用户想保留 MathType 时，只核对其 Word 中现有加载项。没有 Word 时可先用 AI 笔记、Markdown 和普通 DOCX 导出。Office 的公式转换组件决定能否生成可编辑公式。
- Obsidian 只在用户要求时配置。让本人选定库内目录，仅同步指定测试笔记。无需扫描或导入整个库。

## 5　验收一次真实学习流程

只用 `04-体验用书.pdf`。没有图形操作能力时，请让用户按下述关键步骤确认，结果标成「用户确认」或「待验证」，不要推测成功。

1. **桌面与书架**　从桌面快捷方式进入。第一次新装可看到「全部图书 0 本」。旧用户应保留原记录。左上角三横线展开导航，左侧有「助手与笔记」和「书库管理」。
2. **导入与保存**　点「添加图书」→「关联 PDF」，选体验册，用第 1 页封面，点「使用这份 PDF」。填书名「差值为什么不变？」，分类选「数学物理」，点「加入书架」。点封面，翻至第 2 页，等「已自动保存」。
3. **离线笔记**　点「AI 笔记」→「空白笔记」，标题「配对操作」，正文写 `\[(A-1)-(B-1)=A-B\]`。点预览。退出并重开，确认书、封面和第 2 页仍在，笔记页码链接可以回跳。可导出一份全新的测试 DOCX。测试记录留给用户自行决定是否保留。
4. **在线提问**　仅在用户授权使用服务及额度后发送。点「问 AI」并选「自动追溯」，问“按第 1 页的定义，为什么第 2 页两排同时各减一，差值不变？”检查是否收到回答并查看「原书依据」。预期差值从 5−2=3 变为 4−1=3，总数从 7 变为 5。若没有引用第 1 页，手动点「＋」加入并说明差异。划选回答的一步追问，核对上下文。测通一个助手不代表另一个也测通。
5. **翻译和生词**　获准再次调用助手后，划选第 2 页含 invariant 的句子，翻译，选 invariant 查释义，保存为生词笔记。标题为英文，正文只含本次中文释义。
6. **Word**　仅在本人要求时，用「Word → 新建 DOCX」新建测试文件并排打开，手动写一句并保存。不要读取或修改原有文档。任何选区讲解、替换或外发都要用户当次明确指定。不安装未获授权的插件。

## 6　位置、备份和交付

程序在 `%LOCALAPPDATA%\Programs\StudyDesk`，数据在 `%LOCALAPPDATA%\StudyDesk\Data`，独立显示缓存位于 `%LOCALAPPDATA%\StudyDesk\WebView`。恢复完整书库会替换当前书架。不要以删除数据库、清空缓存、重置助手或覆盖备份作为常规排障手段。完整迁移前先退出工作台，备份整个 Data 和另存的 DOCX、Obsidian 文件。只有程序在 Programs 中，勿移动或删除数据目录。

给用户一段简短回报。逐项注明「已实测」「待本人登录」「未授权」「未安装」「未验证」或失败原因。

- 工作台版本、实际桌面入口、程序文件核验结果
- 体验册导入、进度恢复、公式预览、笔记回跳
- 使用的助手、登录是否完成、是否真的收到回答
- 翻译查词、Word 和导出各自的实测范围
- 还剩哪一步需要本人操作，个人数据保存位置

不要在报告中贴登录内容、私人文件清单、截图中的账户信息或本地服务会话地址。
