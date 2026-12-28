// ASCII Studio as one Windows program: the page and the way to a virtual camera for calls.
// It serves the page on this computer only, opens it in a window of its own and leaves after that window is closed.
// Built by build-app.cjs with the compiler that comes with Windows.
using System; using System.Collections.Generic; using System.Diagnostics; using System.IO; using System.Net; using System.Net.WebSockets;
using System.Reflection; using System.Runtime.InteropServices; using System.Text; using System.Threading; using System.Windows.Forms; using Microsoft.Win32;
[assembly: AssemblyTitle("ASCII Studio")]
[assembly: AssemblyProduct("ASCII Studio")]
[assembly: AssemblyVersion("6.0.0.0")]
static class StudioApp {
  // The queue of OBS Virtual Camera, see shared-memory-queue.c in OBS Studio: a header and three NV12 frames.
  const string Queue = "OBSVirtualCamVideo", Title = "ASCII Studio 6";
  [DllImport("kernel32", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr OpenFileMappingW(uint access, bool inherit, string name);
  [DllImport("kernel32", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateFileMappingW(IntPtr file, IntPtr security, uint protect, uint high, uint low, string name);
  [DllImport("kernel32", SetLastError = true)] static extern IntPtr MapViewOfFile(IntPtr map, uint access, uint high, uint low, UIntPtr size);
  [DllImport("kernel32")] static extern bool UnmapViewOfFile(IntPtr view);
  [DllImport("kernel32")] static extern bool CloseHandle(IntPtr handle);
  static readonly object gate = new object();
  static IntPtr map, view; static int width, height, inc, windows; static byte[] latest, page; static DateTime seen; static string origin, build; static volatile bool leave;
  static int[] offsets = new int[3];
  static int Align(int n) { return (n + 31) & ~31; }

  static string Start(int w, int h) {
    lock (gate) {
      Stop();
      IntPtr other = OpenFileMappingW(4, false, Queue);
      if (other != IntPtr.Zero) { CloseHandle(other); return "busy"; }
      int size = Align(80);
      for (int i = 0; i < 3; i++) { offsets[i] = size; size = Align(size + w * h * 3 / 2 + 32); }
      map = CreateFileMappingW(new IntPtr(-1), IntPtr.Zero, 4, 0, (uint)size, Queue);
      if (map == IntPtr.Zero) return "failed";
      view = MapViewOfFile(map, 0xF001F, 0, 0, UIntPtr.Zero);
      if (view == IntPtr.Zero) { CloseHandle(map); map = IntPtr.Zero; return "failed"; }
      for (int i = 0; i < 3; i++) Marshal.WriteInt32(view, 12 + i * 4, offsets[i]);
      Marshal.WriteInt32(view, 28, w); Marshal.WriteInt32(view, 32, h); Marshal.WriteInt64(view, 40, 333333);
      Marshal.WriteInt32(view, 8, 1);
      width = w; height = h; inc = 0; latest = null; seen = DateTime.UtcNow;
      return "ok";
    }
  }
  static void Stop() {
    lock (gate) {
      if (view == IntPtr.Zero) return;
      Marshal.WriteInt32(view, 8, 3);
      UnmapViewOfFile(view); CloseHandle(map); view = map = IntPtr.Zero; latest = null;
    }
  }
  // A steady 30 frames a second: the driver gives up when the same frame is read ten times.
  static void Pump() {
    Stopwatch clock = Stopwatch.StartNew(); double next = 0;
    while (true) {
      next += 1000.0 / 30;
      double wait = next - clock.Elapsed.TotalMilliseconds;
      if (wait > 1) Thread.Sleep((int)wait); else if (wait < -500) next = clock.Elapsed.TotalMilliseconds;
      lock (gate) {
        if (view == IntPtr.Zero) continue;
        if ((DateTime.UtcNow - seen).TotalSeconds > 5) { Stop(); continue; }
        if (latest == null) continue;
        int n = ++inc, slot = offsets[n % 3];
        Marshal.WriteInt32(view, 0, n);
        Marshal.WriteInt64(view, slot, clock.Elapsed.Ticks);
        Marshal.Copy(latest, 0, new IntPtr(view.ToInt64() + slot + 32), width * height * 3 / 2);
        Thread.MemoryBarrier();
        Marshal.WriteInt32(view, 4, n);
        Marshal.WriteInt32(view, 8, 2);
      }
    }
  }
  // One lasting connection for all frames. Two buffers: one is shown while the other is filled.
  static void Receive(WebSocket socket) {
    ArraySegment<byte> ok = new ArraySegment<byte>(new byte[] { 1 });
    int size; lock (gate) size = view == IntPtr.Zero ? 0 : width * height * 3 / 2;
    byte[] fill = new byte[size + 1], spare = new byte[size + 1]; int got = 0;
    while (size > 0 && socket.State == WebSocketState.Open) {
      WebSocketReceiveResult part = socket.ReceiveAsync(new ArraySegment<byte>(fill, got, fill.Length - got), CancellationToken.None).Result;
      if (part.MessageType == WebSocketMessageType.Close) break;
      got += part.Count;
      if (!part.EndOfMessage) { if (got > size) break; continue; }
      if (got != size) break;
      lock (gate) { if (view == IntPtr.Zero || size != width * height * 3 / 2) break; latest = fill; seen = DateTime.UtcNow; }
      byte[] next = spare; spare = fill; fill = next; got = 0;
      socket.SendAsync(ok, WebSocketMessageType.Binary, true, CancellationToken.None).Wait();
    }
  }
  static void Connect(HttpListenerContext c, bool frames) {
    WebSocket socket = c.AcceptWebSocketAsync(null, 65536, TimeSpan.FromSeconds(20)).Result.WebSocket;
    if (!frames) Interlocked.Increment(ref windows);
    try {
      if (frames) Receive(socket);
      // An open page holds this connection. It says nothing, only its end matters.
      else while (socket.ReceiveAsync(new ArraySegment<byte>(new byte[64]), CancellationToken.None).Result.MessageType != WebSocketMessageType.Close) { }
    } catch (Exception) { }
    finally { if (!frames) Interlocked.Decrement(ref windows); }
    try { socket.Abort(); } catch (Exception) { }
  }
  static bool Driver() {
    foreach (RegistryView bits in new[] { RegistryView.Registry64, RegistryView.Registry32 })
      using (RegistryKey root = RegistryKey.OpenBaseKey(RegistryHive.ClassesRoot, bits))
      using (RegistryKey list = root.OpenSubKey(@"CLSID\{860BB310-5D01-11d0-BD3B-00A0C911CE86}\Instance")) {
        if (list == null) continue;
        foreach (string name in list.GetSubKeyNames())
          using (RegistryKey one = list.OpenSubKey(name)) if (one != null && (one.GetValue("FriendlyName") as string) == "OBS Virtual Camera") return true;
      }
    return false;
  }
  static void Reply(HttpListenerContext c, int code, string type, byte[] body) {
    c.Response.StatusCode = code; c.Response.ContentType = type; c.Response.Headers["Cache-Control"] = "no-store"; c.Response.Headers["X-Frame-Options"] = "DENY";
    c.Response.ContentLength64 = body.Length; c.Response.OutputStream.Write(body, 0, body.Length); c.Response.Close();
  }
  static void Serve(HttpListenerContext c) {
    try {
      string path = c.Request.Url.AbsolutePath, text = "";
      // Only the page served from here may send a picture.
      bool own = c.Request.Headers["Origin"] == origin;
      if (c.Request.HttpMethod == "GET") {
        if (c.Request.IsWebSocketRequest && own && (path == "/call/stream" || path == "/call/window")) Connect(c, path == "/call/stream");
        else if (path == "/") Reply(c, 200, "text/html; charset=utf-8", page);
        else if (path == "/call/state") Reply(c, 200, "application/json", Encoding.UTF8.GetBytes("{\"driver\":" + (Driver() ? "true" : "false") + ",\"build\":\"" + build + "\"}"));
        else Reply(c, 404, "text/plain", new byte[0]);
        return;
      }
      if (c.Request.HttpMethod != "POST" || !own) { Reply(c, 403, "text/plain", new byte[0]); return; }
      if (path == "/call/start") {
        int w = int.Parse(c.Request.QueryString["w"]), h = int.Parse(c.Request.QueryString["h"]);
        text = w < 160 || h < 90 || w > 1920 || h > 1920 || w % 4 != 0 || h % 4 != 0 ? "failed" : Start(w, h);
      } else if (path == "/call/stop") { Stop(); text = "ok"; }
      // A newer copy of the program asks for the place.
      else if (path == "/call/leave") { leave = true; text = "ok"; }
      Reply(c, text == "" ? 404 : 200, "text/plain", Encoding.UTF8.GetBytes(text));
    } catch (Exception) { try { c.Response.Abort(); } catch (Exception) { } }
  }
  static void Open(string address) {
    foreach (string name in new[] { "chrome.exe", "msedge.exe" })
      foreach (string hive in new[] { "HKEY_CURRENT_USER", "HKEY_LOCAL_MACHINE" }) {
        string exe = Registry.GetValue(hive + @"\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\" + name, "", null) as string;
        if (exe != null && File.Exists(exe = exe.Trim('"'))) { Process.Start(new ProcessStartInfo(exe, "--app=" + address) { UseShellExecute = false }); return; }
      }
    Process.Start(address);
  }
  // The window belongs to the browser, which gives it a button of its own with a badge of the profile.
  // Here the window gets the icon and the name of this program, also for «Pin to taskbar».
  [StructLayout(LayoutKind.Sequential, Pack = 4)] struct Key { public Guid Set; public uint Id; public Key(uint id) { Set = new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3"); Id = id; } }
  [StructLayout(LayoutKind.Explicit, Size = 24)] struct Text { [FieldOffset(0)] public ushort Kind; [FieldOffset(8)] public IntPtr Value; }
  [ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IPropertyStore { void GetCount(out uint n); void GetAt(uint i, out Key key); void GetValue(ref Key key, out Text value); void SetValue(ref Key key, ref Text value); void Commit(); }
  [ComImport, Guid("EA1AFB91-9E28-4B86-90E9-9E9F8A5EEFAF"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface ITaskbar { void HrInit(); void a(IntPtr w); void b(IntPtr w); void c(IntPtr w); void d(IntPtr w); void e(IntPtr w, int on); void f(IntPtr w, ulong x, ulong y); void g(IntPtr w, int s); void h(IntPtr w, IntPtr m); void i(IntPtr w); void j(IntPtr w, IntPtr b); void k(IntPtr w, IntPtr m, int f); void l(IntPtr w, uint n, IntPtr b); void m(IntPtr w, uint n, IntPtr b); void n(IntPtr w, IntPtr l);
    void SetOverlayIcon(IntPtr window, IntPtr icon, [MarshalAs(UnmanagedType.LPWStr)] string text); }
  [ComImport, Guid("56FDF344-FD6D-11D0-958A-006097C9A090")] class Taskbar { }
  delegate bool Each(IntPtr window, IntPtr data);
  [DllImport("user32")] static extern bool EnumWindows(Each f, IntPtr data);
  [DllImport("user32")] static extern bool IsWindowVisible(IntPtr window);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern int GetWindowTextW(IntPtr window, StringBuilder text, int size);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern int GetClassNameW(IntPtr window, StringBuilder text, int size);
  [DllImport("user32")] static extern bool PostMessageW(IntPtr window, uint message, IntPtr w, IntPtr l);
  [DllImport("shell32")] static extern int SHGetPropertyStoreForWindow(IntPtr window, ref Guid id, out IPropertyStore store);
  static void Put(IPropertyStore store, uint id, string value) {
    Key key = new Key(id); Text text = new Text(); text.Kind = 31; text.Value = Marshal.StringToCoTaskMemUni(value);
    try { store.SetValue(ref key, ref text); } finally { Marshal.FreeCoTaskMem(text.Value); }
  }
  static void Brand() {
    string exe = Assembly.GetExecutingAssembly().Location; HashSet<IntPtr> done = new HashSet<IntPtr>();
    System.Drawing.Icon large, small;
    using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream("icon")) large = new System.Drawing.Icon(s, 48, 48);
    using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream("icon")) small = new System.Drawing.Icon(s, 16, 16);
    ITaskbar bar = null; try { bar = (ITaskbar)new Taskbar(); bar.HrInit(); } catch (Exception) { bar = null; }
    while (true) {
      EnumWindows(delegate(IntPtr w, IntPtr data) {
        // A tab has the name of the browser after the title, a window of its own has the title alone.
        StringBuilder t = new StringBuilder(64), kind = new StringBuilder(64); GetWindowTextW(w, t, 64);
        if (t.ToString() != Title || !IsWindowVisible(w)) return true;
        GetClassNameW(w, kind, 64); if (!kind.ToString().StartsWith("Chrome_WidgetWin")) return true;
        try {
          if (done.Add(w)) {
            Guid id = typeof(IPropertyStore).GUID; IPropertyStore store;
            if (SHGetPropertyStoreForWindow(w, ref id, out store) == 0) {
              Put(store, 2, "\"" + exe + "\""); Put(store, 4, "ASCII Studio"); Put(store, 3, exe + ",0"); Put(store, 5, "ASCII.Studio"); store.Commit(); Marshal.ReleaseComObject(store);
            }
          }
          // The browser sets its own again from time to time.
          PostMessageW(w, 0x80, new IntPtr(1), large.Handle); PostMessageW(w, 0x80, IntPtr.Zero, small.Handle);
          if (bar != null) bar.SetOverlayIcon(w, IntPtr.Zero, "");
        } catch (Exception) { }
        return true;
      }, IntPtr.Zero);
      Thread.Sleep(1000);
    }
  }
  static bool Running(string address) { return State(address).Contains("driver"); }
  static string State(string address) {
    try { HttpWebRequest r = WebRequest.CreateHttp(address + "call/state"); r.Timeout = 2000; r.Proxy = null; using (StreamReader s = new StreamReader(r.GetResponse().GetResponseStream())) return s.ReadToEnd(); }
    catch (Exception) { return ""; }
  }
  // The program that runs may come from an earlier build. It leaves, and this one takes its place.
  static bool Replace(string address, Mutex one) {
    string state = State(address);
    if (!state.Contains("build") || state.Contains(build)) return false;
    try {
      HttpWebRequest r = WebRequest.CreateHttp(address + "call/leave"); r.Method = "POST"; r.ContentLength = 0; r.Timeout = 3000; r.Proxy = null; r.Headers["Origin"] = origin;
      r.GetResponse().Close();
      return one.WaitOne(8000);
    } catch (AbandonedMutexException) { return true; } catch (Exception) { return false; }
  }
  [STAThread] static void Main(string[] args) {
    int port = 41837; bool show = true;
    for (int i = 0; i < args.Length; i++) { if (args[i] == "--port") port = int.Parse(args[++i]); else if (args[i] == "--no-window") show = false; }
    string address = "http://localhost:" + port + "/"; origin = address.TrimEnd('/');
    bool first; Mutex one = new Mutex(true, "AsciifyStudio" + port, out first);
    try {
      using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream("page")) using (MemoryStream m = new MemoryStream()) { s.CopyTo(m); page = m.ToArray(); }
      using (System.Security.Cryptography.SHA256 sha = System.Security.Cryptography.SHA256.Create()) build = BitConverter.ToString(sha.ComputeHash(page), 0, 8);
      // A second start only opens one more window of the first one.
      if (!first) { for (int i = 0; i < 20 && !Running(address); i++) Thread.Sleep(200); if (!Replace(address, one)) { if (show) Open(address); return; } }
      ThreadPool.SetMinThreads(16, 16);
      HttpListener web = new HttpListener(); web.Prefixes.Add(address);
      try { web.Start(); } catch (HttpListenerException) { if (!Running(address)) throw; if (show) Open(address); return; }
      Thread pump = new Thread(Pump); pump.IsBackground = true; pump.Priority = ThreadPriority.AboveNormal; pump.Start();
      Thread listen = new Thread(delegate() { while (true) { HttpListenerContext c = web.GetContext(); ThreadPool.QueueUserWorkItem(delegate { Serve(c); }); } }); listen.IsBackground = true; listen.Start();
      if (show) { Open(address); Thread brand = new Thread(Brand); brand.SetApartmentState(ApartmentState.STA); brand.IsBackground = true; brand.Start(); }
      // Counted in steps, so that the sleep of the computer does not count. A reload takes less than this.
      for (int empty = 0; empty < 40 && !leave; empty++) { Thread.Sleep(1000); if (Volatile.Read(ref windows) > 0) empty = 0; }
      Stop();
    } catch (Exception e) { if (show) MessageBox.Show("Studio не запустилась. " + e.Message, "ASCII Studio"); Environment.ExitCode = 1; }
    GC.KeepAlive(one);
  }
}
