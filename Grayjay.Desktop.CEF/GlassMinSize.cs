using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;

namespace Grayjay.Desktop.CEF
{
    // Glass: smallest main window, 800x540 in app (CSS) pixels.
    // The main window uses CEF views, where JustCef never applies its minimum size (GetMinimumSize is
    // commented out in the native ipc.cc), and the window lives in justcefnative.exe, so its window
    // procedure can't be subclassed from here. So glassminsize.dll (GlassNative\) is set as a hook on the
    // window's thread and raises the minimum Windows asks for while resizing: the window stops at the limit.
    // Fallback if the DLL can't load: when a resize ends below the minimum, the window grows back.
    internal static class GlassMinSize
    {
        public const int MinWidth = 800, MinHeight = 540;

        private const uint EVENT_SYSTEM_MOVESIZESTART = 0x000A, EVENT_SYSTEM_MOVESIZEEND = 0x000B;
        private const int WH_CALLWNDPROCRET = 12;
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] private static extern IntPtr LoadLibrary(string path);
        [DllImport("kernel32.dll", CharSet = CharSet.Ansi)] private static extern IntPtr GetProcAddress(IntPtr mod, string name);
        [DllImport("user32.dll")] private static extern IntPtr SetWindowsHookEx(int id, IntPtr proc, IntPtr mod, uint thread);
        [DllImport("user32.dll")] private static extern bool EnumWindows(EnumProc cb, IntPtr l);
        private delegate bool EnumProc(IntPtr h, IntPtr l);
        [UnmanagedFunctionPointer(CallingConvention.StdCall)] private delegate void SetMinFn(int w, int h);
        private static SetMinFn? _setMin;
        private static IntPtr _dll, _hookProc;
        private static readonly HashSet<uint> _hookedThreads = new();

        private const uint WINEVENT_OUTOFCONTEXT = 0x0000;
        private const uint WINEVENT_SKIPOWNPROCESS = 0x0002;
        private const uint SWP_NOMOVE = 0x0002, SWP_NOZORDER = 0x0004, SWP_NOACTIVATE = 0x0010;
        private const uint GA_ROOT = 2;

        private delegate void WinEventProc(IntPtr hook, uint ev, IntPtr hwnd, int idObject, int idChild, uint thread, uint time);
        [DllImport("user32.dll")] private static extern IntPtr SetWinEventHook(uint min, uint max, IntPtr mod, WinEventProc proc, uint pid, uint tid, uint flags);
        [DllImport("user32.dll")] private static extern bool GetMessage(out MSG msg, IntPtr hwnd, uint min, uint max);
        [DllImport("user32.dll")] private static extern bool TranslateMessage(ref MSG msg);
        [DllImport("user32.dll")] private static extern IntPtr DispatchMessage(ref MSG msg);
        [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
        [DllImport("user32.dll")] private static extern IntPtr GetAncestor(IntPtr h, uint flags);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
        [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr h, out RECT r);
        [DllImport("user32.dll")] private static extern bool GetClientRect(IntPtr h, out RECT r);
        [DllImport("user32.dll")] private static extern uint GetDpiForWindow(IntPtr h);
        [DllImport("user32.dll")] private static extern bool IsZoomed(IntPtr h);
        [DllImport("user32.dll")] private static extern bool IsIconic(IntPtr h);
        [DllImport("user32.dll")] private static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int ht, uint flags);

        [StructLayout(LayoutKind.Sequential)] private struct RECT { public int L, T, R, B; }
        [StructLayout(LayoutKind.Sequential)] private struct MSG { public IntPtr h; public uint m; public IntPtr w, l; public uint t; public int x, y; }

        private static WinEventProc? _proc; // kept alive for the native callback
        private static double _zoomLevel; // CEF zoom level of the main window, set by SetZoomLevel
        private static readonly string _baseDir = AppContext.BaseDirectory;

        // Called wherever the main window's zoom is set (Grayjay's scale setting, the TV layout): the minimum
        // is in page pixels. Pushed rather than asked for, so this adds no traffic to the window's IPC link.
        public static void SetZoomLevel(double level)
        {
            if (double.IsNaN(level)) return;
            _zoomLevel = level;
            try { UpdateMin(); } catch { }
        }

        // The engine also restores a zoom it saved for the page, so the level is read once at page load and
        // at the start of each resize (one call each, no polling).
        private static Func<Task<double>>? _readZoom;
        private static int _reading;
        public static void RefreshZoom()
        {
            var read = _readZoom;
            if (read == null || Interlocked.Exchange(ref _reading, 1) == 1) return;
            _ = Task.Run(async () =>
            {
                try { SetZoomLevel(await read().WaitAsync(TimeSpan.FromSeconds(2))); }
                catch { }
                finally { Interlocked.Exchange(ref _reading, 0); }
            });
        }

        public static void Start(Func<Task<double>>? readZoom = null)
        {
            _readZoom = readZoom;
            if (!OperatingSystem.IsWindows() || _proc != null) return;
            var t = new Thread(() =>
            {
                try
                {
                    _proc = OnEvent;
                    LoadHookDll();
                    // Hook the main window as soon as it shows (it's created before this runs).
                    for (int i = 0; i < 120 && _hookedThreads.Count == 0 && _dll != IntPtr.Zero; i++)
                    {
                        var main = FindMainWindow();
                        if (main != IntPtr.Zero) { HookWindow(main); break; }
                        Thread.Sleep(500);
                    }
                    if (SetWinEventHook(EVENT_SYSTEM_MOVESIZESTART, EVENT_SYSTEM_MOVESIZEEND, IntPtr.Zero, _proc, 0, 0, WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS) == IntPtr.Zero) return;
                    while (GetMessage(out var msg, IntPtr.Zero, 0, 0)) { TranslateMessage(ref msg); DispatchMessage(ref msg); }
                }
                catch { }
            }) { IsBackground = true, Name = "GlassMinSize" };
            t.Start();
        }

        private static void LoadHookDll()
        {
            try
            {
                var path = Path.Combine(_baseDir, "glassminsize.dll");
                if (!File.Exists(path)) return;
                _dll = LoadLibrary(path);
                if (_dll == IntPtr.Zero) return;
                _hookProc = GetProcAddress(_dll, "GlassHookProc");
                var set = GetProcAddress(_dll, "GlassSetMin");
                if (_hookProc == IntPtr.Zero || set == IntPtr.Zero) { _dll = IntPtr.Zero; return; }
                _setMin = Marshal.GetDelegateForFunctionPointer<SetMinFn>(set);
            }
            catch { _dll = IntPtr.Zero; }
        }

        // Tells the DLL the minimum (shared between processes), page zoom applied; it adds DPI and frame.
        private static void UpdateMin()
        {
            var z = Zoom();
            _setMin?.Invoke((int)Math.Round(MinWidth * z), (int)Math.Round(MinHeight * z));
        }

        private static void HookWindow(IntPtr hwnd)
        {
            if (_dll == IntPtr.Zero) return;
            var tid = GetWindowThreadProcessId(hwnd, out _);
            if (tid == 0 || _hookedThreads.Contains(tid)) return;
            UpdateMin();
            if (SetWindowsHookEx(WH_CALLWNDPROCRET, _hookProc, _dll, tid) != IntPtr.Zero) _hookedThreads.Add(tid);
        }

        private static IntPtr FindMainWindow()
        {
            IntPtr found = IntPtr.Zero;
            EnumWindows((h, l) => { if (IsOurMainWindow(h)) { found = h; return false; } return true; }, IntPtr.Zero);
            return found;
        }

        // CEF reports a zoom level; the factor is 1.2^level (level 1 = 120%).
        private static double Zoom()
        {
            double z = Math.Pow(1.2, _zoomLevel);
            return double.IsNaN(z) || z < 0.5 || z > 3.0 ? 1.0 : z;
        }

        private static void OnEvent(IntPtr hook, uint ev, IntPtr hwnd, int idObject, int idChild, uint thread, uint time)
        {
            try
            {
                if (hwnd == IntPtr.Zero || idObject != 0 || GetAncestor(hwnd, GA_ROOT) != hwnd) return;
                if (!IsOurMainWindow(hwnd)) return;
                if (ev == EVENT_SYSTEM_MOVESIZESTART) { HookWindow(hwnd); UpdateMin(); RefreshZoom(); return; }
                if (IsZoomed(hwnd) || IsIconic(hwnd)) return;
                if (!GetWindowRect(hwnd, out var r)) return;
                var dpi = GetDpiForWindow(hwnd);
                var scale = (dpi >= 96 ? dpi / 96.0 : 1.0) * Zoom();
                int w = r.R - r.L, h = r.B - r.T;
                // The minimum is for the page, so add the title bar and borders.
                int frameW = 0, frameH = 0;
                if (GetClientRect(hwnd, out var c)) { frameW = Math.Max(0, w - (c.R - c.L)); frameH = Math.Max(0, h - (c.B - c.T)); }
                int minW = (int)Math.Round(MinWidth * scale) + frameW, minH = (int)Math.Round(MinHeight * scale) + frameH;
                if (w >= minW && h >= minH) return;
                SetWindowPos(hwnd, IntPtr.Zero, 0, 0, Math.Max(w, minW), Math.Max(h, minH), SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE);
            }
            catch { }
        }

        // The main window: a top-level window titled "Glassjay" owned by this install's justcefnative.exe
        // (login/interceptor windows have other titles and keep their own sizes).
        private static bool IsOurMainWindow(IntPtr hwnd)
        {
            var sb = new StringBuilder(64);
            GetWindowText(hwnd, sb, sb.Capacity);
            if (sb.ToString() != "Glassjay") return false;
            GetWindowThreadProcessId(hwnd, out var pid);
            try
            {
                using var p = Process.GetProcessById((int)pid);
                var path = p.MainModule?.FileName ?? "";
                return Path.GetFileNameWithoutExtension(path).Equals("justcefnative", StringComparison.OrdinalIgnoreCase)
                    && path.StartsWith(_baseDir, StringComparison.OrdinalIgnoreCase);
            }
            catch { return false; }
        }
    }
}
