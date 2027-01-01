# The mouse and the keyboard for the Levels page's second way of working (Windows only). It clicks and presses keys in
# DaVinci Resolve's own window and nowhere else, and it stops as soon as somebody moves the mouse or presses Esc.
# One order a line comes in (find, front, look, click X Y, wheel X Y STEPS SIZE, keys MODS CHAR TIMES, home), one answer a line goes out.
$ErrorActionPreference = 'Stop'
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System; using System.Collections.Generic; using System.Diagnostics; using System.Drawing; using System.Drawing.Imaging; using System.Runtime.InteropServices; using System.Text; using System.Threading;
public static class Hands {
  [StructLayout(LayoutKind.Sequential)] public struct Rect { public int l, t, r, b; }
  [StructLayout(LayoutKind.Sequential)] public struct Pt { public int x, y; }
  [StructLayout(LayoutKind.Sequential)] public struct Mouse { public int dx, dy; public uint data, flags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] public struct Key { public ushort vk, scan; public uint flags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Explicit)] public struct Both { [FieldOffset(0)] public Mouse m; [FieldOffset(0)] public Key k; }
  [StructLayout(LayoutKind.Sequential)] public struct Input { public uint type; public Both u; }
  delegate bool Each(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each e, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr h);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out Rect r);
  [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr h, IntPtr dc, uint f);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int n);
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool on);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Pt p);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint f);
  [DllImport("user32.dll")] static extern bool GetCursorPos(out Pt p);
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int k);
  [DllImport("user32.dll")] static extern uint GetDoubleClickTime();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern short VkKeyScan(char c);
  [DllImport("user32.dll")] static extern uint MapVirtualKey(uint c, uint t);
  [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint n, Input[] l, int size);
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr v);
  static IntPtr win = IntPtr.Zero; static uint pid; static Pt first, at, last; static bool held; static Stopwatch since = new Stopwatch();

  public static void Aware() { try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch (Exception) { } }
  static bool Ours(IntPtr h) { uint p; GetWindowThreadProcessId(h, out p); return p == pid; }
  /// The main window: the biggest one of Resolve that carries its name.
  static string Find() {
    win = IntPtr.Zero; long most = 0;
    foreach (Process p in Process.GetProcessesByName("Resolve")) { uint id = (uint)p.Id; EnumWindows(delegate(IntPtr h, IntPtr l) { uint q; GetWindowThreadProcessId(h, out q); if (q != id || !IsWindowVisible(h)) return true; StringBuilder s = new StringBuilder(300); GetWindowText(h, s, 300); if (!s.ToString().StartsWith("DaVinci Resolve")) return true; Rect r; GetWindowRect(h, out r); long size = IsIconic(h) ? 1 : (long)(r.r - r.l) * (r.b - r.t); if (size > most) { most = size; win = h; pid = id; } return true; }, IntPtr.Zero); }
    if (win == IntPtr.Zero) return "NO window"; GetCursorPos(out first); at = first; held = false; GetAsyncKeyState(27); return "OK " + (IsIconic(win) ? "small" : "open");
  }
  static string Front() {
    if (win == IntPtr.Zero) return "NO window"; if (IsIconic(win)) ShowWindow(win, 9);
    for (int i = 0; i < 20; i++) {
      if (GetForegroundWindow() == win) { Thread.Sleep(60); return IsWindowEnabled(win) ? "OK" : "NO dialog"; }
      uint q, other = GetWindowThreadProcessId(GetForegroundWindow(), out q), me = GetCurrentThreadId(); AttachThreadInput(me, other, true); SetForegroundWindow(win); AttachThreadInput(me, other, false); Thread.Sleep(50);
    }
    return "NO front";
  }
  /// Why it has to stop, or nothing.
  static string Stop() {
    if ((GetAsyncKeyState(27) & 0x8001) != 0) return "NO esc"; Pt p; GetCursorPos(out p); if (held && (Math.Abs(p.x - at.x) > 3 || Math.Abs(p.y - at.y) > 3)) return "NO moved";
    IntPtr f = GetForegroundWindow(); if (f != win) return Ours(f) ? "NO dialog" : "NO front"; return null;
  }
  /// From a picture of the window: the playhead (x, where its line starts and ends), then every audio track that can be seen, from the top down: its top, its
  /// bottom, and a number that stands for the picture of its name (A1, A2 ...), the same each time that track is seen. All of it in places on the screen.
  static string Look() {
    Rect r; GetWindowRect(win, out r); int w = r.r - r.l, h = r.b - r.t; if (w < 200 || h < 200) return "NO window"; byte[] d; int stride;
    using (Bitmap b = new Bitmap(w, h, PixelFormat.Format32bppRgb)) {
      using (Graphics g = Graphics.FromImage(b)) { IntPtr dc = g.GetHdc(); bool ok = PrintWindow(win, dc, 2); g.ReleaseHdc(dc); if (!ok) return "NO picture"; }
      BitmapData k = b.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.ReadOnly, PixelFormat.Format32bppRgb); stride = k.Stride; d = new byte[stride * h]; Marshal.Copy(k.Scan0, d, 0, d.Length); b.UnlockBits(k);
    }
    return Read(d, stride, w, h, r.l, r.t);
  }
  /// The same from the picture alone. l, t: where its corner is on the screen.
  public static string Read(byte[] d, int stride, int w, int h, int l, int t) {
    // The bar between the video and the audio tracks: a grey stripe with a black line above and below it, across the whole timeline, however wide that is. The
    // playhead crosses it, and nothing else does: on a clip its line can be covered. On the bar it is always there.
    for (int y = h / 4; y < h - 20; y++) for (int m = 20; m < w - 20; m += 50) {
      if (!Black(d, stride, m, y) || !Grey(d, stride, m, y + 1)) continue; int g = y + 1; while (g < y + 12 && Grey(d, stride, m, g)) g++; if (g - y < 3 || !Black(d, stride, m, g)) continue;
      int a = m, b = m; for (int x = m - 1; x >= 0 && a - x < 9; x--) if (Bar(d, stride, x, y, g)) a = x; for (int x = m + 1; x < w && x - b < 9; x++) if (Bar(d, stride, x, y, g)) b = x; // (the playhead and other thin lines may cross it)
      if (b - a < Math.Max(300, w / 5)) continue; int px = -1, c = (y + g) / 2; for (int x = a; x <= b && px < 0; x++) if (Red(d, stride, x, c)) px = x; if (px < 0) { m = b; continue; }
      while (px < b && Sum(d, stride, px + 1, c) > Sum(d, stride, px, c)) px++; int bar = g; while (bar < h - 1 && Black(d, stride, m, bar)) bar++;
      int top = y; for (int q = y, gap = 0; q > h / 4 && gap < 60; q--) if (Red(d, stride, px, q)) { top = q; gap = 0; } else gap++;
      // the tracks: at the left edge each has a stripe in its colour, with a dark line between them
      List<int[]> rows = new List<int[]>(); int from = -1, last = bar; for (int q = bar, none = 0; q < h && none < 30; q++) {
        bool on = Math.Abs(Sum(d, stride, a + 1, q) - Sum(d, stride, a + 6, q)) > 30; if (on) { none = 0; if (from < 0) from = q; continue; } none++;
        if (from >= 0 && q - from >= 12) { rows.Add(new int[] { from, q - 1 }); last = q - 1; } from = -1;
      }
      StringBuilder o = new StringBuilder("OK " + (l + px) + " " + (t + top) + " " + (t + last));
      for (int i = 0; i < rows.Count; i++) o.Append(" " + (t + rows[i][0]) + " " + (t + rows[i][1]) + " " + Name(d, stride, a, rows[i][0], rows[i][1], i == 0 || i == rows.Count - 1));
      return o.ToString();
    }
    int best = 0, bx = 0, end = 0; // no such bar: only the line, the longest red one
    for (int x = 0; x < w; x++) { int run = 0; for (int y = h / 4; y < h; y++) if (Red(d, stride, x, y)) { run++; if (run > best) { best = run; bx = x; end = y; } } else run = 0; }
    return best < 60 ? "NO line" : "OK " + (l + bx) + " " + (t + end - best + 1) + " " + (t + end);
  }
  /// A number for the box with its name in a track's head. 0: it can't be read, or, at the edge of what is in view, it is cut off.
  static uint Name(byte[] d, int s, int left, int a, int b, bool edge) {
    int x0 = left + 53, x1 = left + 88, none = Sum(d, s, left + 52, (a + b) / 2), u = -1, v = -1; for (int y = a; y <= b; y++) for (int x = x0; x < x1; x++) if (Math.Abs(Sum(d, s, x, y) - none) > 12) { if (u < 0) u = y; v = y; break; }
    if (u < 0 || v - u < 6 || (edge && (u == a || v == b))) return 0; uint n = 2166136261; for (int y = u; y <= v; y++) for (int x = x0; x < x1; x++) n = unchecked((n ^ (uint)(Sum(d, s, x, y) / 24)) * 16777619); return n == 0 ? 1 : n;
  }
  static bool Red(byte[] d, int s, int x, int y) { int i = y * s + x * 4; int B = d[i], G = d[i + 1], R = d[i + 2]; return R > 170 && G < 120 && B < 110 && R - G > 80; }
  static bool Bar(byte[] d, int s, int x, int y, int g) { return Black(d, s, x, y) && Grey(d, s, x, y + 1) && Grey(d, s, x, g - 1) && Black(d, s, x, g); }
  static int Sum(byte[] d, int s, int x, int y) { int i = y * s + x * 4; return d[i] + d[i + 1] + d[i + 2]; }
  static bool Black(byte[] d, int s, int x, int y) { return Sum(d, s, x, y) < 16; }
  static bool Grey(byte[] d, int s, int x, int y) { int i = y * s + x * 4, a = d[i], b = d[i + 1], c = d[i + 2]; return a > 42 && a < 90 && Math.Abs(a - b) < 4 && Math.Abs(b - c) < 4; }
  static void Send(params Input[] l) { SendInput((uint)l.Length, l, Marshal.SizeOf(typeof(Input))); }
  static Input M(uint f) { Input i = new Input(); i.type = 0; i.u.m.flags = f; return i; }
  static Input K(int vk, bool up) { Input i = new Input(); i.type = 1; i.u.k.vk = (ushort)vk; i.u.k.scan = (ushort)MapVirtualKey((uint)vk, 0); i.u.k.flags = up ? 2u : 0u; return i; }
  static string Click(int x, int y) {
    string no = Stop(); if (no != null) return no; Pt p; p.x = x; p.y = y; if (GetAncestor(WindowFromPoint(p), 2) != win) return "NO covered";
    if (since.IsRunning && Math.Abs(x - last.x) < 8 && Math.Abs(y - last.y) < 8) { long rest = GetDoubleClickTime() + 30 - since.ElapsedMilliseconds; if (rest > 0) Thread.Sleep((int)rest); } // never a double click
    SetCursorPos(x, y); at = p; held = true; Thread.Sleep(20); no = Stop(); if (no != null) return no; Send(M(2)); Thread.Sleep(20); Send(M(4)); last = p; since.Restart(); Thread.Sleep(10); return "OK";
  }
  /// size: 120 is one notch of a wheel, less is a part of one.
  static string Wheel(int x, int y, int steps, int size) {
    string no = Stop(); if (no != null) return no; Pt p; p.x = x; p.y = y; if (GetAncestor(WindowFromPoint(p), 2) != win) return "NO covered"; SetCursorPos(x, y); at = p; held = true; Thread.Sleep(20);
    for (int i = 0; i < Math.Abs(steps); i++) { Input w = M(0x800); w.u.m.data = unchecked((uint)(steps > 0 ? size : -size)); Send(w); Thread.Sleep(12); } Thread.Sleep(80); return "OK";
  }
  /// mods: any of s, c, a (or -). what: the character on the key.
  static string Keys(string mods, char what, int times) {
    short v = VkKeyScan(what); if (v == -1) return "NO key"; int vk = v & 255; int[] m = new int[] { mods.Contains("c") ? 0xA2 : 0, mods.Contains("a") ? 0xA4 : 0, mods.Contains("s") ? 0xA0 : 0 };
    for (int n = 0; n < times; n++) {
      string no = Stop(); if (no != null) return no; foreach (int k in m) if (k != 0) Send(K(k, false)); Send(K(vk, false)); Thread.Sleep(10); Send(K(vk, true)); for (int i = 2; i >= 0; i--) if (m[i] != 0) Send(K(m[i], true)); Thread.Sleep(16);
    }
    return "OK";
  }
  public static string Do(string line) {
    string[] a = line.Trim().Split(' ');
    try {
      switch (a[0]) {
        case "find": return Find(); case "front": return Front(); case "look": return Look(); case "wheel": return Wheel(int.Parse(a[1]), int.Parse(a[2]), int.Parse(a[3]), a.Length > 4 ? int.Parse(a[4]) : 120); case "click": return Click(int.Parse(a[1]), int.Parse(a[2])); case "keys": return Keys(a[1], a[2][0], int.Parse(a[3]));
        case "home": if (held) { Pt p; GetCursorPos(out p); if (Math.Abs(p.x - at.x) <= 3 && Math.Abs(p.y - at.y) <= 3) SetCursorPos(first.x, first.y); held = false; } return "OK";
      }
      return "NO order";
    } catch (Exception e) { return "NO error " + e.Message.Replace('\n', ' ').Replace('\r', ' '); }
  }
}
"@
[Hands]::Aware()
[Console]::Out.WriteLine('READY'); [Console]::Out.Flush()
while ($null -ne ($line = [Console]::In.ReadLine())) { if ($line -eq 'end') { break }; [Console]::Out.WriteLine([Hands]::Do($line)); [Console]::Out.Flush() }
