using System;
using System.IO;
using System.Windows.Forms;
using System.Drawing;
using System.Diagnostics;
using System.Threading.Tasks;
sealed class Wizard : Form {
    readonly Color ink=Color.FromArgb(21,62,54), green=Color.FromArgb(21,96,77), sub=Color.FromArgb(68,96,89);
    Button main,back;
    Label headline,hint,detail;
    bool running;
    public Wizard(){
        Text="安装学习工作台";
        AutoScaleMode=AutoScaleMode.None;
        StartPosition=FormStartPosition.CenterScreen;
        FormBorderStyle=FormBorderStyle.FixedDialog;
        Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        MaximizeBox=false;
        using(var g=CreateGraphics()){density=Math.Max(1.0f,Math.Min(g.DpiX/96f,(Screen.FromControl(this).WorkingArea.Height-68)/458f));}
        ClientSize=SizeAt(600,458);
        BackColor=Color.FromArgb(253,253,250);
        Panel top=new Panel{Location=At(0,0),Size=SizeAt(600,125),BackColor=ink};
        Controls.Add(top);
        top.Controls.Add(new PictureBox{Location=At(35,30),Size=SizeAt(64,64),Image=new Icon(Icon,96,96).ToBitmap(),SizeMode=PictureBoxSizeMode.StretchImage});
        Add(top,"学习工作台",117,21,405,52,23,true,Color.White);
        Add(top,"图书馆     /     WINDOWS   x64      ·      1.0.0",120,73,455,30,10,false,Color.FromArgb(193,225,209));
        headline=Add(this,"给当前用户安装学习工作台",34,150,540,36,15,true,ink);
        Add(this,"阅读与笔记可以离线使用。需要 AI 时，再连接自己的 Codex 或 DSH。",35,195,539,26,10,false,sub);
        Add(this,"安装后会创建桌面快捷方式，个人资料保存在单独的数据目录。",35,221,539,26,10,false,sub);
        Add(this,"安装位置",35,262,94,25,10,true,ink);
        Add(this,@"%LOCALAPPDATA%\Programs\StudyDesk",122,262,445,25,10,false,sub);
        var line=new Panel{BackColor=Color.FromArgb(233,243,235),Location=At(35,301),Size=SizeAt(530,65)};
        Controls.Add(line);
        hint=Add(line,"",12,7,508,25,10,true,green);
        detail=Add(line,"",12,34,508,24,9,false,sub);
        back=ButtonAt("取消",268,104,false);
        main=ButtonAt("安装并打开",385,180,true);
        back.Click+=(a,b)=>Close();
        main.Click+=async(a,b)=>await Run();
        FormClosing+=(a,b)=>{if(running)b.Cancel=true;};
        Activated+=(a,b)=>{if(!running)RefreshInfo();};
        AcceptButton=main;CancelButton=back;RefreshInfo();
    }
    float density=1;
    int Px(int n){return (int)Math.Round(n*density);}
    Point At(int x,int y){return new Point(Px(x),Px(y));}
    Size SizeAt(int x,int y){return new Size(Px(x),Px(y));}
    Font UseFont(float size,bool bold){return new Font("Microsoft YaHei UI",size*density*4/3,bold?FontStyle.Bold:FontStyle.Regular,GraphicsUnit.Pixel);}
    Label Add(Control parent,string text,int x,int y,int width,int h,float sz,bool bold,Color color){
        var l=new Label{Text=text,Location=At(x,y),Size=SizeAt(width,h),ForeColor=color,Font=UseFont(sz,bold),AutoEllipsis=true};
        parent.Controls.Add(l);return l;
    }
    Button ButtonAt(string t,int x,int w,bool primary){
        var b=new Button{Text=t,Location=At(x,387),Size=SizeAt(w,43),Font=UseFont(10.5f,true),BackColor=primary?green:BackColor,ForeColor=primary?Color.White:ink,FlatStyle=FlatStyle.Flat,Cursor=Cursors.Hand};
        b.FlatAppearance.BorderSize=primary?0:1;b.FlatAppearance.BorderColor=Color.FromArgb(201,218,208);Controls.Add(b);return b;
    }
    void RefreshInfo(){
        bool installed=File.Exists(Path.Combine(Package.Root,"StudyDesk.release"));
        if(installed)headline.Text="学习工作台已安装";
        if(!Package.Net()){
            hint.Text="需要 .NET Framework 4.8 或更高版本";
            detail.Text="请安装微软官方运行时，完成后返回此窗口。";main.Text="打开微软下载页";
        }else if(!Package.Web()){
            hint.Text="需要 Microsoft Edge WebView2 Runtime";
            detail.Text="点击右下方按钮后，微软安装程序将联网补装此组件。";main.Text="补装 WebView2";
        }else{
            hint.Text="运行环境已就绪";
            detail.Text=installed?"修复会保留个人书架、问答和笔记。":"首次打开书架为空。无需另外安装 Python。";
            main.Text=installed?"修复并打开":"安装并打开";
        }
    }
    async Task Run(){
        if(running)return;
        running=true;main.Enabled=back.Enabled=false;UseWaitCursor=true;
        try{
            if(!Package.Net()){Process.Start(Package.NetUrl);return;}
            if(!Package.Web()){
                hint.Text="正在等待微软安装程序完成…";detail.Text="请按微软窗口的提示操作，完成后再点击「安装并打开」。";
                await Task.Run((Action)Package.Bootstrap);return;
            }
            hint.Text="正在校验并安装…";detail.Text="完成后会自动打开图书馆。";
            await Task.Run(()=>Package.Install(Package.Programs,Package.Desktop));
            Process.Start(new ProcessStartInfo(Path.Combine(Package.Root,Package.App)){WorkingDirectory=Package.Root,UseShellExecute=true});
            running=false;Close();
        }catch(Exception e){
            var v=e as Problem;
            if(v!=null&&v.n==12){
                if(MessageBox.Show(this,e.Message+"\n打开微软官方网站？",Text,MessageBoxButtons.YesNo,MessageBoxIcon.Information)==DialogResult.Yes)Process.Start(Package.EdgeUrl);
            }else MessageBox.Show(this,e.Message+"\n\n请保留现有数据，按安装说明排查。",Text,MessageBoxButtons.OK,MessageBoxIcon.Warning);
        }finally{
            running=false;if(!IsDisposed){UseWaitCursor=false;main.Enabled=back.Enabled=true;RefreshInfo();}
        }
    }
}
