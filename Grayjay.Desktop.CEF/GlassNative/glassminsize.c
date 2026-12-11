// Glass: minimum size for the main window while it's being resized.
// JustCef's main window (CEF views, in justcefnative.exe) reports no minimum size, so Windows lets
// it shrink to nothing. Glassjay.exe installs this as a WH_CALLWNDPROCRET hook on the window's
// thread; inside the window's process it attaches a window procedure that, after the window answers
// WM_GETMINMAXINFO, raises the minimum to the page size set with GlassSetMin (page pixels times page zoom), scaled for the monitor's DPI, plus the frame.
// Build: GlassNative\build.ps1 (MSVC). Only acts on top-level windows titled "Glassjay".
#include <windows.h>

#pragma data_seg(".gshared")
volatile LONG g_minW = 0; // page zoom applied, 96-DPI pixels
volatile LONG g_minH = 0;
volatile LONG g_calls = 0;   // diagnostics: hook calls, WM_GETMINMAXINFO seen, applied
volatile LONG g_mmi = 0;
volatile LONG g_applied = 0;
#pragma data_seg()
#pragma comment(linker, "/SECTION:.gshared,RWS")

__declspec(dllexport) void __stdcall GlassSetMin(int w, int h)
{
    InterlockedExchange(&g_minW, w);
    InterlockedExchange(&g_minH, h);
}

static BOOL IsMainWindow(HWND hwnd)
{
    WCHAR title[16];
    if (GetAncestor(hwnd, GA_ROOT) != hwnd) return FALSE;
    if (GetWindowTextW(hwnd, title, 16) != 8) return FALSE; // "Glassjay"
    return lstrcmpW(title, L"Glassjay") == 0;
}

__declspec(dllexport) void __stdcall GlassStats(int* calls, int* mmi, int* applied)
{
    *calls = g_calls; *mmi = g_mmi; *applied = g_applied;
}

// Per process (not shared): the main window and its window procedure before ours.
static HWND g_hwnd = NULL;
static WNDPROC g_orig = NULL;

static void RaiseMin(HWND hwnd, MINMAXINFO* mmi)
{
    if (g_minW <= 0 || !mmi) return;
    UINT dpi = GetDpiForWindow(hwnd);
    double scale = dpi >= 96 ? dpi / 96.0 : 1.0;
    RECT wr, cr;
    int frameW = 0, frameH = 0;
    if (GetWindowRect(hwnd, &wr) && GetClientRect(hwnd, &cr))
    {
        frameW = (wr.right - wr.left) - (cr.right - cr.left);
        frameH = (wr.bottom - wr.top) - (cr.bottom - cr.top);
        if (frameW < 0) frameW = 0;
        if (frameH < 0) frameH = 0;
    }
    LONG w = (LONG)(g_minW * scale + 0.5) + frameW;
    LONG h = (LONG)(g_minH * scale + 0.5) + frameH;
    InterlockedIncrement(&g_applied);
    if (mmi->ptMinTrackSize.x < w) mmi->ptMinTrackSize.x = w;
    if (mmi->ptMinTrackSize.y < h) mmi->ptMinTrackSize.y = h;
}

static LRESULT CALLBACK GlassWndProc(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam)
{
    LRESULT r = CallWindowProcW(g_orig, hwnd, msg, wParam, lParam);
    if (msg == WM_GETMINMAXINFO) { InterlockedIncrement(&g_mmi); RaiseMin(hwnd, (MINMAXINFO*)lParam); }
    else if (msg == WM_NCDESTROY && hwnd == g_hwnd)
    {
        SetWindowLongPtrW(hwnd, GWLP_WNDPROC, (LONG_PTR)g_orig);
        g_hwnd = NULL;
    }
    return r;
}

// Hook on the window's thread: its only job is to attach GlassWndProc to the main window from
// inside this process (a window procedure can't be replaced from another process).
__declspec(dllexport) LRESULT CALLBACK GlassHookProc(int code, WPARAM wParam, LPARAM lParam)
{
    InterlockedIncrement(&g_calls);
    if (code == HC_ACTION && g_hwnd == NULL)
    {
        const CWPRETSTRUCT* s = (const CWPRETSTRUCT*)lParam;
        if (s && s->hwnd && IsMainWindow(s->hwnd))
        {
            WNDPROC prev = (WNDPROC)SetWindowLongPtrW(s->hwnd, GWLP_WNDPROC, (LONG_PTR)GlassWndProc);
            if (prev && prev != GlassWndProc) { g_orig = prev; g_hwnd = s->hwnd; }
        }
    }
    return CallNextHookEx(NULL, code, wParam, lParam);
}
BOOL WINAPI DllMain(HINSTANCE inst, DWORD reason, LPVOID reserved)
{
    if (reason == DLL_PROCESS_ATTACH) DisableThreadLibraryCalls(inst);
    return TRUE;
}
