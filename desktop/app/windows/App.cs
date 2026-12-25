using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("学习工作台")]
[assembly: AssemblyDescription("图书馆 · 本地阅读、讲解与笔记")]
[assembly: AssemblyProduct("图书馆学习工作台")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]

internal sealed partial class Desk : Form
{
    const string NameId = "Library.StudyDesk.Distribution";
    const string Title = "图书馆 · 学习工作台";
    readonly string folder = AppDomain.CurrentDomain.BaseDirectory;
    readonly WebView2 view = new WebView2();
    readonly Label loading = new Label();
    string library, entry;
    Process service;
    bool ready, closing, exit;
    FormWindowState lastState = FormWindowState.Maximized;
    double autoZoom = 1.0;
    RegisteredWaitHandle activation;

    [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
    static extern int SetCurrentProcessExplicitAppUserModelID(string id);
    [STAThread]
    public static void Main()
    {
        SetCurrentProcessExplicitAppUserModelID(NameId);
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        bool first;
        string id = NameId;
#if VERIFY
        id += ".Test";
#endif
        using (var single = new Mutex(true, @"Local\" + id, out first))
        using (var open = new EventWaitHandle(false, EventResetMode.AutoReset, @"Local\" + id + ".Open"))
        {
            if (!first) { open.Set(); return; }
            try { using (var desk = new Desk(open)) Application.Run(desk); }
            finally { single.ReleaseMutex(); }
        }
    }

    Desk(EventWaitHandle open)
    {
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        Text = "正在打开图书馆…";
        StartPosition = FormStartPosition.CenterScreen;
        Size = new Size(1240, 845);
        MinimumSize = new Size(720, 500);
        WindowState = FormWindowState.Maximized;
        BackColor = Color.FromArgb(255,254,250);
        loading.Font = new Font("Microsoft YaHei UI", 15);
        loading.Text = "正在打开图书馆…";
        loading.ForeColor = Color.FromArgb(22,87,73);
        loading.TextAlign = ContentAlignment.MiddleCenter;
        loading.Dock = view.Dock = DockStyle.Fill;
        view.DefaultBackgroundColor = BackColor;
        Controls.Add(view); Controls.Add(loading); loading.BringToFront();
        Shown += async (sender, e) => {
            activation = ThreadPool.RegisterWaitForSingleObject(open, (state, timeout) => {
                if (IsHandleCreated && !closing) BeginInvoke(new Action(() => {
                    if (WindowState == FormWindowState.Minimized) WindowState = lastState;
                    Show(); Activate(); BringToFront(); view.Focus();
                }));
            }, null, Timeout.Infinite, false);
            try { await StartDesk(); }
            catch (Exception ex) { Failed(ex); }
        };
        Resize += (s,e) => {
            if(WindowState != FormWindowState.Minimized) {
                if(FormBorderStyle != FormBorderStyle.None) lastState = WindowState;
                if(ready) FitWindow();
            }
        };
        FormClosing += BeforeClosing;
        FormClosed += (s,e) => {
            if(activation != null) activation.Unregister(null);
            exit = true;
            view.Dispose();
            if(service != null) {
                try { service.StandardInput.Close(); } catch { }
                try { service.WaitForExit(2200); } catch { }
                service.Dispose();
            }
        };
    }

    // Keep the answer pane usable even when scaled displays shrink the client area.
    void FitWindow()
    {
        if (view.CoreWebView2 == null || view.Height <= 0) return;
        if(Math.Abs(view.ZoomFactor-autoZoom) > 0.02) return;
        using (var g = view.CreateGraphics()) {
            double h = 96.0 * view.Height / g.DpiY;
            autoZoom = Math.Min(1.0, Math.Max(0.70, h / 670.0));
            view.ZoomFactor = autoZoom;
            MinimumSize = new Size((int)(Math.Min(600*g.DpiX/96, Screen.FromControl(this).WorkingArea.Width)),
                                   (int)(Math.Min(460*g.DpiY/96, Screen.FromControl(this).WorkingArea.Height)));
        }
    }
    async Task StartDesk()
    {
        library = Path.Combine(folder, "Library");
        entry = Path.Combine(library, "图书馆.html");
        if (!File.Exists(entry) || !File.Exists(Path.Combine(library, "工作台", "disk.js")))
            throw new FileNotFoundException("图书馆组件不完整。请使用原安装包修复程序。\n" + library);
        var settings = new ProcessStartInfo(Path.Combine(folder, "DeskService.exe"));
        settings.WorkingDirectory = library;
        settings.CreateNoWindow = true;
        settings.UseShellExecute = false;
        settings.RedirectStandardInput = settings.RedirectStandardOutput = true;
        settings.EnvironmentVariables["STUDY_LIBRARY"] = library;
        settings.EnvironmentVariables["STUDY_APP_HWND"] = Handle.ToInt64().ToString();
        settings.EnvironmentVariables.Remove("STUDY_TEST_HOME");
        settings.EnvironmentVariables.Remove("STUDY_TEST_MODE");
        var profile = Path.Combine(Environment.GetEnvironmentVariable("LOCALAPPDATA"), "StudyDesk", "WebView");
#if VERIFY
        ConfigureProbe(settings, ref profile);
#endif
        service = Process.Start(settings);
        var firstLine = service.StandardOutput.ReadLineAsync();
        if(await Task.WhenAny(firstLine,Task.Delay(25000))!=firstLine)
            throw new TimeoutException("本机服务未能及时启动。请重试。");
        string key = await firstLine;
        if(key == null || !Regex.IsMatch(key, @"^\d{2,5}\.[\w-]{30,60}$"))
            throw new IOException("本机服务未能启动。请检查程序和本机数据目录是否完整。");
        service.EnableRaisingEvents = true;
        service.Exited += (s,e) => {
            if(!exit && IsHandleCreated) BeginInvoke(new Action(() => {
                if(!exit) MessageBox.Show(this,"本机服务已退出，暂时不能保存新记录。请重新打开工作台。",Title,MessageBoxButtons.OK,MessageBoxIcon.Warning);
            }));
        };
        var environment = await CoreWebView2Environment.CreateAsync(null,profile,null);
        await view.EnsureCoreWebView2Async(environment);
        var core = view.CoreWebView2;
        FitWindow();
        core.Settings.AreDevToolsEnabled = false;
        core.Settings.AreBrowserAcceleratorKeysEnabled = false;
        core.Settings.IsStatusBarEnabled = false;
        core.Settings.IsPasswordAutosaveEnabled = false;
        core.Settings.IsGeneralAutofillEnabled = false;
        core.Settings.AreHostObjectsAllowed = false;
        core.Settings.IsWebMessageEnabled = false;
        core.NavigationStarting += (sender,e) => {
            Uri uri;
            if(!Uri.TryCreate(e.Uri, UriKind.Absolute, out uri) || !uri.IsFile || uri.IsUnc ||
               !String.Equals(uri.LocalPath,entry,StringComparison.OrdinalIgnoreCase)) {
                e.Cancel = true;
                if(e.IsUserInitiated) External(e.Uri);
            }
        };
        core.NewWindowRequested += (sender,e) => {
            e.Handled = true;
            if(e.IsUserInitiated) External(e.Uri);
        };
        core.ContainsFullScreenElementChanged += (s,e) => {
            if(core.ContainsFullScreenElement) {
                lastState=WindowState;
                FormBorderStyle=FormBorderStyle.None;
                WindowState=FormWindowState.Maximized;
            } else {
                FormBorderStyle=FormBorderStyle.Sizable;
                WindowState=lastState;
            }
        };
        core.NavigationCompleted += async (s,e) => {
            if (!e.IsSuccess) {
                if(!ready) Failed(new IOException("书架无法载入。请检查图书馆目录。\n" + e.WebErrorStatus));
                return;
            }
            ready = true;
            loading.Visible=false; view.Focus();
            for(int i=0;i<150 && !exit;i++) {
                string state = await view.ExecuteScriptAsync("!!document.getElementById('wbConnect') && window.DeskData?.desktop && db===DeskData");
                if(state=="true"){ Text=Title;break; }
                await Task.Delay(100);
            }
            if(exit)return;
            if(Text!=Title){Failed(new IOException("工作台没有成功载入本机资料。请检查书库文件或数据目录。"));return;}
#if VERIFY
            try { await Probe(); } catch (Exception err) { Failed(err); }
#else
            await Task.Yield();
#endif
        };
        await core.AddScriptToExecuteOnDocumentCreatedAsync(
            "if(window===window.top&&location.protocol==='file:')Object.defineProperty(window,'__libraryDesktop',{value:'"+key+"'});");
        core.Navigate(new Uri(entry).AbsoluteUri);
    }

    void External(string address)
    {
        Uri u;
        if(!Uri.TryCreate(address,UriKind.Absolute,out u))return;
        string target = null;
        if(u.Scheme=="https" || u.Scheme=="http") target=u.AbsoluteUri;
        else if(u.IsFile && !u.IsUnc && u.LocalPath.StartsWith(library+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase)
                && u.LocalPath.EndsWith(".pdf",StringComparison.OrdinalIgnoreCase) && File.Exists(u.LocalPath))
            target=u.LocalPath;
        if(target!=null) {
            try { Process.Start(new ProcessStartInfo(target){UseShellExecute=true}); }
            catch { MessageBox.Show(this,"没有找到能打开此文件或链接的默认应用。",Title); }
        }
    }

    async void BeforeClosing(object sender, FormClosingEventArgs args)
    {
        if(exit || !ready || args.CloseReason==CloseReason.WindowsShutDown) return;
        args.Cancel=true;
        if(closing)return;
        closing=true;
        try {
            string status=await view.ExecuteScriptAsync("window.Study ? 'pending' : 'ready'");
            if (status=="\"pending\"") {
                await view.ExecuteScriptAsync("window.__wbClose=null;Study.closing().then(x=>window.__wbClose=x,()=>window.__wbClose='saving')");
                for(int i=0;i<50;i++) {
                    status=await view.ExecuteScriptAsync("window.__wbClose");
                    if(status!="null")break;
                    await Task.Delay(60);
                }
                if(status!="\"ready\"") {
                    var message = status=="\"busy\"" ? "助手还在回答，确定停止并关闭？" : "资料还在保存。现在关闭可能丢失最后一次修改，确定关闭？";
                    if(MessageBox.Show(this,message,Title,MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)!=DialogResult.Yes)return;
                }
            }
        } catch { }
        finally { closing=false; }
        exit=true; BeginInvoke(new Action(Close));
    }

    void Failed(Exception ex)
    {
        if(exit || IsDisposed)return;
#if VERIFY
        ProbeError(ex);
#else
        string detail = ex is WebView2RuntimeNotFoundException ?
            "系统缺少 WebView2 运行时，请安装 Microsoft Edge WebView2 Runtime 后重试。" : ex.Message;
        MessageBox.Show(this,detail,Title,MessageBoxButtons.OK,MessageBoxIcon.Warning);
#endif
        exit=true;Close();
    }
}
