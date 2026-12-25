using System;
using System.IO;
using System.Text;
using System.Drawing;
using System.Collections.Generic;
using System.Windows.Forms;
using System.Diagnostics;
using System.Threading;
using System.Threading.Tasks;
using System.Reflection;
using System.Security.Cryptography;
using System.IO.Compression;
using Microsoft.Win32;

[assembly: AssemblyTitle("安装学习工作台")]
[assembly: AssemblyProduct("图书馆 · 学习工作台")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]

sealed class Problem: Exception {
    public int n;
    public Problem(int code,string msg):base(msg){n=code;}
}
static class Package {
    public const string App="学习工作台.exe", Name="学习工作台", Id="Library.StudyDesk.Distribution";
    public static readonly string Programs=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs");
    public static readonly string Desktop=Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
    public static readonly string Root=Path.Combine(Programs,"StudyDesk");
    public const string EdgeUrl="https://developer.microsoft.com/zh-cn/microsoft-edge/webview2/";
    public const string NetUrl="https://dotnet.microsoft.com/zh-cn/download/dotnet-framework/net48";
    public static bool Web(){
        string key=@"\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}";
        foreach(string h in new[]{@"HKEY_CURRENT_USER\Software",@"HKEY_LOCAL_MACHINE\SOFTWARE\WOW6432Node",@"HKEY_LOCAL_MACHINE\SOFTWARE"}){
            Version v;
            try{if(Version.TryParse(Convert.ToString(Registry.GetValue(h+key,"pv","")),out v)&&v.Major>0)return true;}catch{}
        }
        return false;
    }
    public static bool Net(){
        return Convert.ToInt32(Registry.GetValue(@"HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\NET Framework Setup\NDP\v4\Full","Release",0))>=528040;
    }
    public static void Check(){
        if(!Environment.Is64BitOperatingSystem||Environment.OSVersion.Version.Major<10)throw new Problem(10,"请使用 Windows 10 或 11 的 x64 系统。");
        if(!Net())throw new Problem(11,"需要 Microsoft .NET Framework 4.8 或更高版本。");
        if(!Web())throw new Problem(12,"需要 Microsoft Edge WebView2 Runtime。");
    }
    static Stream Resource(string name,string sha){
        var s=Assembly.GetExecutingAssembly().GetManifestResourceStream(name);
        if(s==null||Sum(s)!=sha)throw new Problem(14,"组件不完整，请重新获取安装包。");
        s.Position=0;return s;
    }
    static string Sum(Stream s){
        using(var h=SHA256.Create())return BitConverter.ToString(h.ComputeHash(s)).Replace("-","").ToLowerInvariant();
    }
    static Stream Payload(){return Resource("payload","@@ZIP@@");}
    static Stream Bootstrapper(){return Resource("webview","@@WEB@@");}
    public static void Bootstrap(){
        string d=Path.Combine(Path.GetTempPath(),"StudyDesk-WebView-"+Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(d);
        string f=Path.Combine(d,"MicrosoftEdgeWebview2Setup.exe");
        try{
            using(var s=Bootstrapper())using(var w=new FileStream(f,FileMode.CreateNew,FileAccess.ReadWrite,FileShare.None)){
                s.CopyTo(w);w.Position=0;
                if(Sum(w)!="@@WEB@@")throw new Problem(14,"WebView2 安装程序校验失败。");
            }
            using(var p=Process.Start(new ProcessStartInfo(f,"/install"){WorkingDirectory=d,UseShellExecute=true}))p.WaitForExit();
            if(!Web())throw new Problem(12,"WebView2 尚未就绪。请检查网络或从微软官网安装 Evergreen x64 运行时。");
        }finally{try{File.Delete(f);Directory.Delete(d,false);}catch{}}
    }
    static void CheckIdle(){
        Mutex m;
        if(Mutex.TryOpenExisting(@"Local\"+Id,out m)){
            m.Dispose();throw new Problem(13,"请保存笔记并退出学习工作台，再重试。");
        }
    }
    static bool IsOwn(string dir){
        string f=Path.Combine(dir,"StudyDesk.release");
        return File.Exists(f)&&File.ReadAllText(f,Encoding.UTF8)=="StudyDesk.Windows.x64\n1.0.0\n";
    }
    static Dictionary<string,string> Manifest(){
        var x=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
        using(var r=new StreamReader(Assembly.GetExecutingAssembly().GetManifestResourceStream("items"),Encoding.UTF8)){
            string line;
            while((line=r.ReadLine())!=null)x.Add(line.Substring(66),line.Substring(0,64));
        }
        if(!x.ContainsKey(App)||!x.ContainsKey("DeskService.exe")||!x.ContainsKey("Library/图书馆.html")||!x.ContainsKey("Library/工作台/disk.js"))
            throw new Problem(14,"安装清单不完整。");
        return x;
    }
    static string ToPath(string dir,string key){
        if(key.Contains(":")||key.Contains("..")||key.Contains("\\")||key.StartsWith("/"))throw new Problem(14,"安装清单含有异常路径。");
        string p=Path.GetFullPath(Path.Combine(dir,key.Replace('/','\\')));
        if(!p.StartsWith(Path.GetFullPath(dir)+"\\",StringComparison.OrdinalIgnoreCase))throw new Problem(14,"组件路径不正确。");
        return p;
    }
    public static void Files(string where,bool write){
        var list=Manifest();
        using(var s=Payload())using(var z=new ZipArchive(s,ZipArchiveMode.Read,false,Encoding.UTF8)){
            foreach(var e in z.Entries){
                string expected;
                if(!list.TryGetValue(e.FullName,out expected))throw new Problem(14,"安装组件与清单不符。");
                list.Remove(e.FullName);
                if(where==null){using(var input=e.Open())if(Sum(input)!=expected)throw new Problem(14,"组件校验失败。");continue;}
                string p=ToPath(where,e.FullName);
                if(write){
                    Directory.CreateDirectory(Path.GetDirectoryName(p));
                    using(var input=e.Open())using(var output=new FileStream(p,FileMode.CreateNew,FileAccess.Write,FileShare.None))input.CopyTo(output);
                }
                if(!File.Exists(p))throw new Problem(17,"组件文件不完整。");
                using(var f=File.OpenRead(p))if(Sum(f)!=expected)throw new Problem(17,"已安装的程序文件与本版本不同。");
            }
        }
        if(list.Count!=0)throw new Problem(14,"安装包有缺失文件。");
    }
    static bool SameLink(object obj, string p,string exe){
        try{
            dynamic w=obj;
            dynamic l=w.CreateShortcut(p);
            return String.Equals((string)l.TargetPath,exe,StringComparison.OrdinalIgnoreCase)&&String.IsNullOrEmpty((string)l.Arguments);
        }catch{return false;}
    }
    static string Choose(object w,string d,string exe){
        if(String.IsNullOrEmpty(d)||!Directory.Exists(d))throw new Problem(16,"无法访问桌面，请检查当前用户的桌面目录。");
        string free=null;
        foreach(string s in new[]{"学习工作台.lnk","学习工作台（桌面版）.lnk","图书馆学习工作台.lnk"}){
            string p=Path.Combine(d,s);
            if(File.Exists(p)){if(SameLink(w,p,exe))return p;}
            else if(free==null&&!Directory.Exists(p))free=p;
        }
        if(free==null)throw new Problem(16,"桌面已有同名快捷方式，未覆盖。请核对快捷方式。");
        return free;
    }
    static void MakeLink(object obj,string p,string exe){
        if(File.Exists(p)){
            if(SameLink(obj,p,exe))return;
            throw new Problem(16,"桌面快捷方式名称冲突。");
        }
        try{
            dynamic w=obj;
            dynamic l=w.CreateShortcut(p);
            l.TargetPath=exe;l.WorkingDirectory=Path.GetDirectoryName(exe);l.Description="学习工作台 · 阅读、提问、记笔记";
            l.IconLocation=exe+",0";l.Arguments="";l.WindowStyle=3;l.Save();
            if(!File.Exists(p)||!SameLink(obj,p,exe))throw new IOException();
        }catch{throw new Problem(16,"快捷方式创建失败。请确认桌面可写并允许创建快捷方式，再重试。");}
    }
    public static string Install(string programs,string desktop){
        Check();CheckIdle();
        string root=Path.Combine(programs,"StudyDesk"),exe=Path.Combine(root,App);
        object w;
        try{w=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell",true));}
        catch{throw new Problem(16,"无法使用系统快捷方式组件。请检查 Windows 脚本宿主。");}
        string link=Choose(w,desktop,exe);
        if(File.Exists(root))throw new Problem(15,"目标位置存在同名文件，未覆盖。");
        if(Directory.Exists(root)){
            if((File.GetAttributes(root)&FileAttributes.ReparsePoint)!=0||!IsOwn(root))
                throw new Problem(15,"安装目录已有其他内容，未覆盖。请先核对目录。\n"+root);
            try{Files(root,false);MakeLink(w,link,exe);return link;}
            catch(Problem e){if(e.n!=17)throw;}
        }
        Directory.CreateDirectory(programs);
        string uid=Guid.NewGuid().ToString("N").Substring(0,10);
        string tmp=Path.Combine(programs,"StudyDesk.new-"+uid),save=Path.Combine(programs,"StudyDesk.previous-"+uid);
        if(Directory.Exists(tmp)||Directory.Exists(save))throw new Problem(15,"暂存文件夹名称冲突，请重试。");
        Directory.CreateDirectory(tmp);
        Files(tmp,true);CheckIdle();
        bool had=Directory.Exists(root);
        if(had){
            if(!IsOwn(root))throw new Problem(15,"目录发生变化，未覆盖。");
            Directory.Move(root,save);
        }
        try{Directory.Move(tmp,root);}
        catch{if(had&&!Directory.Exists(root))Directory.Move(save,root);throw;}
        MakeLink(w,link,exe);
        return link;
    }
    [STAThread]
    public static int Main(string[] args){
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        bool first;
        using(var m=new Mutex(true,@"Local\"+Id+".Setup",out first)){
            if(!first){if(args.Length==0)MessageBox.Show("安装器已打开，请返回已有窗口。",Name);return 13;}
            try{
                if(args.Length==0){Application.Run(new Wizard());return 0;}
                if(args.Length!=1)return 2;
                if(args[0]=="--check"){Files(null,false);using(var b=Bootstrapper()){}Check();return 0;}
                if(args[0]=="--install"){Install(Programs,Desktop);return 0;}
                if(args[0]=="--verify"){Check();Files(Root,false);return 0;}
                return 2;
            }catch(Problem e){if(args.Length==0)MessageBox.Show(e.Message,Name);return e.n;}
            catch(Exception e){if(args.Length==0)MessageBox.Show(e.Message,Name);return 20;}
            finally{m.ReleaseMutex();}
        }
    }
}
