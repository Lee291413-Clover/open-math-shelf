// Build the Windows application icon from the shelf's three-book SVG geometry.
using System.IO;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Collections.Generic;
class IconBuilder
{
    public static void Main(string[] args) {
        var sizes = new int[]{16,20,24,32,40,48,64,96,128,256};
        var data = new List<byte[]>();
        foreach(int size in sizes)
        using(var bmp = new Bitmap(size,size))
        using(var g = Graphics.FromImage(bmp))
        using(var shape = new GraphicsPath())
        using(var fill = new SolidBrush(Color.FromArgb(22,87,73)))
        using(var pen = new Pen(Color.White,3.5f))
        using(var ms = new MemoryStream()) {
            g.SmoothingMode=SmoothingMode.AntiAlias;
            g.ScaleTransform(size/40f,size/40f);
            shape.AddArc(0,0,18,18,180,90);
            shape.AddArc(22,0,18,18,270,90);
            shape.AddArc(22,22,18,18,0,90);
            shape.AddArc(0,22,18,18,90,90);
            shape.CloseFigure(); g.FillPath(fill,shape);
            g.DrawLine(pen,10,9,10,31);g.DrawLine(pen,17,9,17,31);g.DrawLine(pen,24,10,30,31);
            bmp.Save(ms,ImageFormat.Png);data.Add(ms.ToArray());
        }
        using(var w = new BinaryWriter(File.Create(args[0]))) {
            w.Write((short)0);w.Write((short)1);w.Write((short)sizes.Length);
            int offset=6+16*sizes.Length;
            for(int i=0;i<sizes.Length;i++){
                w.Write((byte)sizes[i]);w.Write((byte)sizes[i]);w.Write((short)0);
                w.Write((short)1);w.Write((short)32);w.Write(data[i].Length);w.Write(offset);
                offset+=data[i].Length;
            }
            foreach(var png in data)w.Write(png);
        }
    }
}
