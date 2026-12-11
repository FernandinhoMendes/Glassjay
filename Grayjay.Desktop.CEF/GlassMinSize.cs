using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;

namespace Grayjay.Desktop.CEF
{
    // Glass: smallest main window, 800x540 in app (CSS) pixels.
    // The main window uses CEF views, where JustCef never applies its minimum size (GetMinimumSize is
    // commented out in the native ipc.cc), and the window lives in justcefnative.exe, so its window
    // procedure can't be hooked from here. Instead: when the user finishes resizing the main window and
    // it's smaller than the minimum (scaled for the monitor it's on), it grows back to the minimum.
    internal static class GlassMinSize
    {
        public const int MinWidth = 800, MinHeight = 540;

        private const uint EVENT_SYSTEM_MOVESIZEEND = 0x000B;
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
        private static Func<double>? _zoom;
        private static readonly string _baseDir = AppContext.BaseDirectory;

        // zoom: the page zoom (Grayjay's scale setting, the TV layout), since the minimum is in page pixels.
        public static void Start(Func<double>? zoom = null)
        {
            if (!OperatingSystem.IsWindows() || _proc != null) return;
            _zoom = zoom;
            var t = new Thread(() =>
            {
                try
                {
                    _proc = OnEvent;
                    if (SetWinEventHook(EVENT_SYSTEM_MOVESIZEEND, EVENT_SYSTEM_MOVESIZEEND, IntPtr.Zero, _proc, 0, 0, WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS) == IntPtr.Zero) return;
                    while (GetMessage(out var msg, IntPtr.Zero, 0, 0)) { TranslateMessage(ref msg); DispatchMessage(ref msg); }
                }
                catch { }
            }) { IsBackground = true, Name = "GlassMinSize" };
            t.Start();
        }

        private static void OnEvent(IntPtr hook, uint ev, IntPtr hwnd, int idObject, int idChild, uint thread, uint time)
        {
            try
            {
                if (hwnd == IntPtr.Zero || idObject != 0 || GetAncestor(hwnd, GA_ROOT) != hwnd) return;
                if (IsZoomed(hwnd) || IsIconic(hwnd)) return;
                if (!IsOurMainWindow(hwnd)) return;
                if (!GetWindowRect(hwnd, out var r)) return;
                var dpi = GetDpiForWindow(hwnd);
                var scale = dpi >= 96 ? dpi / 96.0 : 1.0;
                double z = 1.0;
                // CEF reports a zoom level; the factor is 1.2^level (level 1 = 120%).
                try { var level = _zoom?.Invoke(); if (level != null) z = Math.Pow(1.2, level.Value); } catch { }
                if (double.IsNaN(z) || z < 0.5 || z > 3.0) z = 1.0;
                scale *= z;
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

        // The main window: a top-level window titled "Grayjay" owned by this install's justcefnative.exe
        // (login/interceptor windows have other titles and keep their own sizes).
        private static bool IsOurMainWindow(IntPtr hwnd)
        {
            var sb = new StringBuilder(64);
            GetWindowText(hwnd, sb, sb.Capacity);
            if (sb.ToString() != "Grayjay") return false;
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
