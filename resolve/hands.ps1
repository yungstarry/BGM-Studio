# The mouse and the keyboard for the Levels page's second way of working (Windows only). It clicks and presses keys in
# DaVinci Resolve's own window and nowhere else, and it stops as soon as somebody moves the mouse or presses Esc.
# One order a line comes in (find, front, look, click X Y, wheel X Y STEPS, keys MODS CHAR TIMES, home), one answer a line goes out.
$ErrorActionPreference = 'Stop'
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System; using System.Diagnostics; using System.Drawing; using System.Drawing.Imaging; using System.Runtime.InteropServices; using System.Text; using System.Threading;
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
  /// From a picture of the window: the red line of the playhead (x, where it starts and ends), then the top and the bottom of every audio track that can be seen, from A1 down. All of it in places on the screen.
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
    int best = 0, bx = 0, end = 0;
    for (int x = 0; x < w; x++) { int run = 0; for (int y = h / 4; y < h; y++) { int i = y * stride + x * 4; int B = d[i], G = d[i + 1], R = d[i + 2]; if (R > 170 && G < 120 && B < 110 && R - G > 80) { run++; if (run > best) { best = run; bx = x; end = y; } } else run = 0; } }
    if (best < 60) return "NO line"; StringBuilder o = new StringBuilder("OK " + (l + bx) + " " + (t + end - best + 1) + " " + (t + end));
    // the bar between the video and the audio tracks: a grey stripe with a black line above and below it, right across the timeline. How wide the
    // timeline is depends on what else is open (the Inspector, the media pool at full height), so it is followed to both sides from the playhead
    int bar = -1, left = 0;
    for (int y = end - best + 20; y < end - 12 && bar < 0; y++) for (int side = -1; side < 2 && bar < 0; side += 2) {
      int m = bx + side * 30; if (m < 0 || m >= w || !Black(d, stride, m, y) || Black(d, stride, m, y + 1)) continue; int g = y + 1; while (g < y + 12 && Grey(d, stride, m, g)) g++; if (g - y < 3 || !Black(d, stride, m, g)) continue;
      int a = m, b = m; for (int x = m - 1; x >= 0 && a - x < 9; x--) if (Bar(d, stride, x, y, g)) a = x; for (int x = m + 1; x < w && x - b < 9; x++) if (Bar(d, stride, x, y, g)) b = x; // (the playhead and other thin lines may cross it)
      if (b - a < Math.Max(300, w / 5) || a > bx || b < bx) continue; left = a; bar = g; while (bar < end && Black(d, stride, m, bar)) bar++;
    }
    if (bar < 0) return o.ToString();
    // the tracks: dark lines between them at the left edge, where every track also has a stripe in its colour
    int back = Sum(d, stride, left + 6, bar + 3), from = bar;
    for (int y = bar; y <= end + 1; y++) if (y > end || Sum(d, stride, left + 6, y) < back - 40) { int m = (from + y) / 2; if (y - from >= 12 && Math.Abs(Sum(d, stride, left + 1, m) - Sum(d, stride, left + 6, m)) > 30) o.Append(" " + (t + from) + " " + (t + y - 1)); from = y + 1; }
    return o.ToString();
  }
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
  static string Wheel(int x, int y, int steps) {
    string no = Stop(); if (no != null) return no; Pt p; p.x = x; p.y = y; if (GetAncestor(WindowFromPoint(p), 2) != win) return "NO covered"; SetCursorPos(x, y); at = p; held = true; Thread.Sleep(20);
    for (int i = 0; i < Math.Abs(steps); i++) { Input w = M(0x800); w.u.m.data = unchecked((uint)(steps > 0 ? 120 : -120)); Send(w); Thread.Sleep(12); } Thread.Sleep(80); return "OK";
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
        case "find": return Find(); case "front": return Front(); case "look": return Look(); case "wheel": return Wheel(int.Parse(a[1]), int.Parse(a[2]), int.Parse(a[3])); case "click": return Click(int.Parse(a[1]), int.Parse(a[2])); case "keys": return Keys(a[1], a[2][0], int.Parse(a[3]));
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
