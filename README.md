# 图书馆 · 学习工作台

把 PDF 放上书架，读到不懂的公式就框选提问。助手可以沿着教材的上下文讲解，也可以只追问回答中的某一步。你可以在页边记笔记，或打开桌面 Word 与教材并排书写。

**[下载 Windows 桌面安装包 · x64](https://github.com/Lee291413-Clover/open-math-shelf/releases/download/desktop-v1.0.0/StudyDesk-1.0.0-windows-x64.zip)**　·　[安装说明](desktop/docs/installation.pdf)　·　[使用说明](desktop/docs/usage.pdf)　·　[交给 AI 安装](desktop/docs/AI-SETUP.md)

## Windows 桌面版

1. 下载安装包，全部解压。双击 `安装学习工作台.exe`，点击「安装并打开」。桌面会出现快捷方式。
2. 书架初始为空。可通过「添加图书 → 关联 PDF」导入自己的教材，或先用随包的两页练习册试读。
3. 在「助手与笔记」里连接本机 Codex CLI 或 DeepSeek Harness。用自己的账号登录，按需启用 AI 功能。

![练习册第 2 页与一篇关联到该页的公式笔记](desktop/docs/reading.png)

| 阅读时想做的事 | 桌面版功能 |
| --- | --- |
| 跟上作者的推导 | 划选原句、框选图和公式，自动追溯前后文，核对引用书页，选中回答片段继续提问 |
| 读英文材料 | 翻译段落、查询语境中的词义，将释义存为生词笔记 |
| 管理长对话 | 按书和助手区分历史，支持自动压缩、手动压缩与清除当前上下文 |
| 留下自己的理解 | 用桌面 Word 与 MathType 书写，或使用支持 Markdown 和 LaTeX 的内置笔记，关联书页并导出 |

桌面版支持 Windows 10 / 11 x64。书库与进度保存在本机，清理浏览器不会清除桌面版的记录。普通翻页不发送书页。发问、翻译等在线操作会将相应内容交给所选服务并使用其额度。个人 Word 选区只有在你指定并发送后才会交给助手。安装器尚未做商业代码签名。

[桌面版源码、构建方法与数据位置](desktop/README.md)　·　[发布记录和 SHA-256 校验清单](https://github.com/Lee291413-Clover/open-math-shelf/releases/tag/desktop-v1.0.0)

## 单文件网页版

[下载单文件 HTML](https://github.com/Lee291413-Clover/open-math-shelf/releases/latest/download/OpenShelf.html)，保存后用新版 Chrome 或 Edge 打开。点击「添加图书」录入双语书名、选择多个分类或导入本地 PDF。点击封面阅读，点击书名管理笔记。

书架初始为空。PDF、进度与笔记保存在当前浏览器，移动文件、清理浏览器或换机前请导出完整备份。请仅导入可信文件，勿将个人备份提交到公开仓库。

### 从源码构建网页版

安装 Node.js 22.13+ 和 Python 3.10+，在仓库目录运行

```sh
npm install --ignore-scripts
python build.py
```

打开 dist/OpenShelf.html 即可离线使用。可编辑 categories.json 定制初始分类。

项目代码采用 MIT 许可。PDF.js 使用 Apache-2.0，fflate 使用 MIT，相关许可及字体声明随 HTML 内嵌资源分发。
