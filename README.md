# Open Math Shelf · 离线数学图书馆

[下载单文件 HTML](https://github.com/Lee291413-Clover/open-math-shelf/releases/latest/download/OpenShelf.html)，保存后用新版 Chrome 或 Edge 打开。点击「添加图书」录入双语书名、选择多个分类或导入本地 PDF。点击封面阅读，点击书名管理笔记。

书架初始为空。PDF、进度与笔记保存在当前浏览器，移动文件、清理浏览器或换机前请导出完整备份。请仅导入可信文件，勿将个人备份提交到公开仓库。

## 从源码构建

安装 Node.js 22.13+ 和 Python 3.10+，在仓库目录运行

```sh
npm install --ignore-scripts
python build.py
```

打开 dist/OpenShelf.html 即可离线使用。可编辑 categories.json 定制初始分类。

项目代码采用 MIT 许可。PDF.js 使用 Apache-2.0，fflate 使用 MIT，相关许可及字体声明随 HTML 内嵌资源分发。
