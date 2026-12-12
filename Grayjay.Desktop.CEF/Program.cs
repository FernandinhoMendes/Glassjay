using JustCef;
using Grayjay.ClientServer;
using Grayjay.ClientServer.Constants;
using Grayjay.ClientServer.Controllers;
using Grayjay.ClientServer.Settings;
using Grayjay.ClientServer.States;
using Grayjay.Desktop.CEF;
using Grayjay.Desktop.CEF.LinuxCdm;
using Grayjay.Engine.Packages;
using System.ComponentModel;
using System.Diagnostics;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Text;

using Logger = Grayjay.Desktop.POC.Logger;
using LogLevel = Grayjay.Desktop.POC.LogLevel;

namespace Grayjay.Desktop
{
    internal class Program
    {
        // Glass: what the in-app update needs and does, shown in the update dialog. The first update
        // also fetches the build tools (into %USERPROFILE%\.gjg); later ones reuse them.
        // The same two texts are in glass/i18n/words.ts for Portuguese and Spanish.
        private static string GlassUpdateDetails()
        {
            var work = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".gjg");
            bool firstTime = !File.Exists(Path.Combine(work, "node", "node.exe")) || !File.Exists(Path.Combine(work, "dotnet", "dotnet.exe"));
            return firstTime
                ? "The update is built on this computer, so it needs:\n" +
                  "• an internet connection\n" +
                  "• about 3 GB of free space\n" +
                  "• 10-20 minutes (this first time)\n\n" +
                  "What it does:\n" +
                  "1. Downloads the build tools once: Node.js and the .NET 8 SDK (about 300 MB) into your user folder (.gjg).\n" +
                  "2. Downloads the new Grayjay source from FUTO and the packages it uses.\n" +
                  "3. Adds the glass changes and builds the app.\n" +
                  "4. Closes Grayjay, replaces the app files and opens it again. Settings, subscriptions, sources and downloads are kept.\n\n" +
                  "If the new version clashes with the glass changes, it stops and nothing is changed. Here's what's new:"
                : "The update is built on this computer, so it needs:\n" +
                  "• an internet connection\n" +
                  "• about 1 GB of free space\n" +
                  "• a few minutes\n\n" +
                  "What it does:\n" +
                  "1. Downloads the new Grayjay source from FUTO and any new packages it uses (the build tools are already here).\n" +
                  "2. Adds the glass changes and builds the app.\n" +
                  "3. Closes Grayjay, replaces the app files and opens it again. Settings, subscriptions, sources and downloads are kept.\n\n" +
                  "If the new version clashes with the glass changes, it stops and nothing is changed. Here's what's new:";
        }
        // Glass: the smallest window the layout is made for is 800x540 in app (CSS) pixels, scaled by the
        // display scaling since the native side counts physical pixels. JustCef ignores this for the main
        // (views) window, so GlassMinSize enforces it; this is passed along in case a JustCef update honours it.
        [DllImport("user32.dll")] private static extern uint GetDpiForSystem();
        private static double GlassDpiScale()
        {
            if (!OperatingSystem.IsWindows()) return 1.0;
            try { var dpi = GetDpiForSystem(); return dpi >= 96 ? dpi / 96.0 : 1.0; } catch { return 1.0; }
        }
        private static int GlassMinWidth() => (int)Math.Round(GlassMinSize.MinWidth * GlassDpiScale());
        private static int GlassMinHeight() => (int)Math.Round(GlassMinSize.MinHeight * GlassDpiScale());
        private static string? StartingUpFile = null;
        private const string StartingUpFileName = "starting";
        private static string? PortFile = null;
        private const string PortFileName = "port";   
        private const int StartupTimeoutSeconds = 5;
        private const int NewWindowTimeoutSeconds = 5;
        private static readonly TimeSpan SandboxedReadyTimeout = TimeSpan.FromSeconds(30);
        private static readonly TimeSpan TimedOutProcessExitDelay = TimeSpan.FromSeconds(6);
        private static int _widevineRestartDialogShown;

        private static bool IsProcessRunningByPath(string path, out Process? matchingProcess)
        {
            matchingProcess = null;
            int currentProcessId = Process.GetCurrentProcess().Id;
            string processName = Path.GetFileNameWithoutExtension(path);

            foreach (var process in Process.GetProcessesByName(processName))
            {
                try
                {
                    if (process.Id != currentProcessId &&
                        process.MainModule?.FileName == path)
                    {
                        matchingProcess = process;
                        return true;
                    }
                }
                catch (Exception ex)
                {
                    Logger.Verbose(nameof(Program), $"Error checking process ID={process.Id}", ex);
                }
            }
            return false;
        }

        private static async Task<bool> WaitForPortFileAndProcess()
        {
            Stopwatch sw = Stopwatch.StartNew();
            string currentProcessPath = Process.GetCurrentProcess().MainModule!.FileName;
            int waitedSeconds = 0;

            while (waitedSeconds < StartupTimeoutSeconds)
            {
                if (File.Exists(PortFile!))
                    return true;

                if (!IsProcessRunningByPath(currentProcessPath, out _))
                    return false;

                await Task.Delay(1000);
                waitedSeconds++;
            }

            Logger.i(nameof(Program), $"WaitForPortFileAndProcess duration {sw.ElapsedMilliseconds}ms");
            return false;
        }

        private static void KillExistingProcessByPath()
        {
            Stopwatch sw = Stopwatch.StartNew();
            string currentProcessPath = Process.GetCurrentProcess().MainModule!.FileName;
            int currentProcessId = Process.GetCurrentProcess().Id;

            string processName = Path.GetFileNameWithoutExtension(currentProcessPath);
            foreach (var process in Process.GetProcessesByName(processName))
            {
                try
                {
                    if (process.Id != currentProcessId && process.MainModule?.FileName == currentProcessPath)
                    {
                        process.Kill();
                        process.WaitForExit(1000);
                    }
                }
                catch
                {
                    // Ignore processes that may throw due to access issues
                }
            }

            Logger.i(nameof(Program), $"KillExistingProcessByPath duration {sw.ElapsedMilliseconds}ms");
        }

        private static string? FindSystemWidevineCdm()
        {
            if (!OperatingSystem.IsLinux())
                return null;

            string[] candidates =
            {
                "/opt/google/chrome/WidevineCdm",
                "/opt/google/chrome-beta/WidevineCdm",
                "/opt/google/chrome-unstable/WidevineCdm",
                "/opt/microsoft/msedge/WidevineCdm",
                "/usr/lib/chromium/WidevineCdm",
                "/usr/lib64/chromium/WidevineCdm"
            };

            foreach (var candidate in candidates)
            {
                if (File.Exists(Path.Combine(candidate, "manifest.json")))
                    return candidate;
            }

            return null;
        }

        // Uses the last occurrence, so the value matches what reaches CEF through ReconstructArgs.
        private static string? FindWidevineCdmPathArg(string[] args)
        {
            const string cdmPathSwitch = "--widevine-cdm-path=";
            string? cdmPath = null;
            foreach (var arg in args)
            {
                if (arg.StartsWith(cdmPathSwitch, StringComparison.Ordinal))
                {
                    cdmPath = arg.Substring(cdmPathSwitch.Length).Trim('"');
                }
            }
            return string.IsNullOrWhiteSpace(cdmPath) ? null : cdmPath;
        }

        private static async Task<JustCefProcess> StartCefProcessAsync(string startArgs, Action<JustCefProcess>? configure = null, TimeSpan? readyTimeout = null)
        {
            const int maxAttempts = 3;

            for (int attempt = 1; ; attempt++)
            {
                var cef = new JustCefProcess();
                try
                {
                    configure?.Invoke(cef);
                    cef.Start(startArgs);
                    await WaitForReadyAsync(cef, readyTimeout);
                    return cef;
                }
                catch (JustCefStartupException e) when (e.Failure != JustCefStartupFailure.Unknown && attempt < maxAttempts)
                {
                    Logger.w(nameof(Program), $"JustCef startup attempt {attempt} failed ({e.Failure}), retrying.", e);
                    cef.Dispose();
                    await Task.Delay(TimeSpan.FromMilliseconds(500 * attempt));
                }
                catch
                {
                    cef.Dispose();
                    throw;
                }
            }
        }

        private static async Task<JustCefProcess> StartCefProcessWithSandboxFallbackAsync(string startArgs, bool canFallback, string rootCachePath)
        {
            if (!canFallback)
                return await StartCefProcessAsync(startArgs);

            try
            {
                return await StartCefProcessAsync(startArgs, cef => LinuxSandbox.ConfigureProcess(cef, rootCachePath), SandboxedReadyTimeout);
            }
            catch (JustCefStartupException e) when (e.Failure == JustCefStartupFailure.Unknown)
            {
                Logger.w(nameof(Program), $"JustCef failed to start with the sandbox enabled (exit code {e.ExitCode}), retrying without the sandbox.", e);
            }
            catch (TimeoutException e)
            {
                Logger.w(nameof(Program), "JustCef did not become ready with the sandbox enabled, retrying without the sandbox.", e);
                await Task.Delay(TimedOutProcessExitDelay);
            }
            catch (Win32Exception e)
            {
                Logger.w(nameof(Program), "JustCef could not be launched with the sandbox enabled, retrying without the sandbox.", e);
            }

            var cef = await StartCefProcessAsync("--no-sandbox " + startArgs);
            LinuxSandbox.MarkFailed();
            return cef;
        }

        private static async Task WaitForReadyAsync(JustCefProcess cef, TimeSpan? timeout)
        {
            if (timeout == null)
            {
                await cef.WaitForReadyAsync();
                return;
            }

            using var cts = new CancellationTokenSource(timeout.Value);
            try
            {
                await cef.WaitForReadyAsync(cts.Token);
            }
            catch (OperationCanceledException) when (cts.IsCancellationRequested)
            {
                throw new TimeoutException($"JustCef did not become ready within {timeout.Value.TotalSeconds} seconds.");
            }
        }

        private static async Task MonitorWidevineAsync(JustCefProcess cef)
        {
            try
            {
                var status = await cef.GetWidevineStatusAsync();
                StateWidevine.SetStatus(status);
                switch (status.State)
                {
                    case WidevineState.Ready:
                        Logger.i(nameof(Program), $"Widevine CDM {status.Version} is active.");
                        break;
                    case WidevineState.RestartRequired:
                        Logger.i(nameof(Program), $"Widevine CDM {status.Version} was installed and takes effect after a restart.");
                        if (!StateWidevine.IsPlaybackAvailable) await ShowWidevineRestartDialogAsync();
                        break;
                    case WidevineState.Unavailable when StateWidevine.IsPlaybackAvailable:
                        Logger.i(nameof(Program), "Protected playback is provided by the Linux playback helper.");
                        break;
                    case WidevineState.Unavailable when status.Reason == WidevineUnavailableReason.NotSupported:
                        Logger.i(nameof(Program), "Widevine is unavailable on this platform, protected content will not play.");
                        break;
                    default:
                        Logger.i(nameof(Program), $"The Widevine CDM is unavailable ({status.Reason}: {status.Detail}), protected content will not play.");
                        break;
                }
            }
            catch (OperationCanceledException)
            {
            }
            catch (Exception e)
            {
                Logger.w(nameof(Program), "Failed to get the Widevine status.", e);
            }
        }

        // Plugins check DRM support when they load, so a CDM that becomes usable after they loaded needs a restart.
        private static async Task ShowWidevineRestartDialogAsync()
        {
            if (Interlocked.Exchange(ref _widevineRestartDialogShown, 1) == 1)
                return;

            try
            {
                await StateWindow.WaitForReadyAsync();
                _ = StateUI.Dialog(new StateUI.DialogDescriptor()
                {
                    Text = "Restart required for DRM playback",
                    TextDetails = "The Widevine DRM component was installed but requires an application restart before it can be used.",
                    Actions = new List<StateUI.DialogAction>()
                    {
                        new StateUI.DialogAction("Ok", () => { }, StateUI.ActionStyle.Primary)
                    }
                });
            }
            catch (Exception e)
            {
                Logger.w(nameof(Program), "Failed to show the Widevine restart dialog.", e);
            }
        }

        private static async Task<bool> TryOpenWindow()
        {
            Stopwatch sw = Stopwatch.StartNew();

            try
            {
                string currentProcessPath = Process.GetCurrentProcess().MainModule!.FileName;
                if (!IsProcessRunningByPath(currentProcessPath, out _))
                {
                    Logger.i(nameof(Program), "Process not running, skipping HTTP request");
                    return false;
                }
                Logger.i(nameof(Program), "Process running, proceeding with HTTP request");

                if (!File.Exists(PortFile!))
                {
                    Logger.i(nameof(Program), "PortFile missing, skipping HTTP request");
                    return false;
                }

                string port = File.ReadAllText(PortFile!);
                if (string.IsNullOrWhiteSpace(port))
                {
                    Logger.i(nameof(Program), "PortFile empty or invalid, skipping HTTP request");
                    return false;
                }

                var url = $"http://127.0.0.1:{port}/Window/StartWindow";
                Logger.i(nameof(Program), $"TryOpenWindow: " + url);

                using HttpClient client = new HttpClient { Timeout = TimeSpan.FromMilliseconds(500) };
                var response = await client.GetAsync(url);

                return response.IsSuccessStatusCode;
            }
            catch (Exception ex)
            {
                Logger.i(nameof(Program), $"TryOpenWindow failed", ex);
                return false;
            }
            finally
            {
                Logger.i(nameof(Program), $"TryOpenWindow duration {sw.ElapsedMilliseconds}ms");
            }
        }

        public static string ReconstructArgs(string[] args)
        {
            if (args == null || args.Length == 0)
                return string.Empty;

            var builder = new StringBuilder();

            foreach (var arg in args)
            {
                bool isHeadless = arg == "--headless";
                bool isServer = arg == "--server";
                bool isFullscreen = arg == "--fullscreen";
                bool isScaleFactor = arg.StartsWith("--scale-factor=");
                bool isInputSource = arg.StartsWith("--input-source=");

                if (isHeadless || isServer || isFullscreen || isScaleFactor || isInputSource)
                    continue;

                if (builder.Length > 0)
                    builder.Append(' ');

                builder.Append(EscapeArgument(arg));
            }

            return builder.ToString();
        }

        private static string EscapeArgument(string arg)
        {
            if (string.IsNullOrEmpty(arg))
                return "\"\"";

            bool needsQuotes = arg.Contains(' ') || arg.Contains('\t') || arg.Contains('"') || arg.Contains('\\');

            if (!needsQuotes)
                return arg;

            var escapedArg = new StringBuilder();
            escapedArg.Append('"');

            for (int i = 0; i < arg.Length; i++)
            {
                if (arg[i] == '\\')
                {
                    int backslashCount = 0;
                    while (i < arg.Length && arg[i] == '\\')
                    {
                        backslashCount++;
                        i++;
                    }

                    if (i < arg.Length && arg[i] == '"')
                    {
                        escapedArg.Append(new string('\\', backslashCount * 2));
                        escapedArg.Append('\\');
                    }
                    else
                    {
                        escapedArg.Append(new string('\\', backslashCount));
                    }

                    if (i < arg.Length && arg[i] != '"')
                        i--;
                }
                else if (arg[i] == '"')
                {
                    escapedArg.Append("\\\"");
                }
                else
                {
                    escapedArg.Append(arg[i]);
                }
            }

            escapedArg.Append('"');
            return escapedArg.ToString();
        }

        static async Task Main(string[] args)
        {
            try
            {
                await EntryPoint(args);
            }
            catch (Exception e)
            {
                Logger.e<Program>($"Unhandled exception occurred: {e}");
            }
        }

        static async Task EntryPoint(string[] args)
        {
            Stopwatch sw = Stopwatch.StartNew();

#if DEBUG
            if (RuntimeInformation.IsOSPlatform(OSPlatform.Windows) && WindowsAPI.AllocConsole())
            {
                Console.SetOut(new StreamWriter(Console.OpenStandardOutput()) { AutoFlush = true });
                Console.SetError(new StreamWriter(Console.OpenStandardError()) { AutoFlush = true });
            }
#endif

            if (args.Length > 0 && args[0] == "version")
            {
                Console.WriteLine(App.Version.ToString());
                return;
            }

            // Glass build: started by a profile switch. Wait for the previous copy to close first,
            // so the two never share the window, the port file or the browser cache.
            if (args?.FirstOrDefault(a => a.StartsWith("--glass-wait-pid=")) is string waitArg)
            {
                if (int.TryParse(waitArg["--glass-wait-pid=".Length..], out var waitPid))
                {
                    try { using var old = Process.GetProcessById(waitPid); old.WaitForExit(20000); }
                    catch { /* already gone */ }
                }
                args = args.Where(a => !a.StartsWith("--glass-wait-pid=")).ToArray();
            }

            bool isHeadless = args?.Contains("--headless") ?? false;
            bool isServer = args?.Contains("--server") ?? false;
            bool disableSecurity = args?.Contains("--ignore-security") ?? false;
            bool isFullscreen = args?.Contains("--fullscreen") ?? false;
            double? scaleFactor = args?.FirstOrDefault(a => a.StartsWith("--scale-factor=")) is string s && double.TryParse(s["--scale-factor=".Length..], out var v) ? v : null;
            StateApp.InputSource = args?.FirstOrDefault(a => a.StartsWith("--input-source="))?["--input-source=".Length..];

            if (isHeadless || isServer)
            {
                if (disableSecurity)
                {
                    Console.ForegroundColor = ConsoleColor.Red;
                    Console.WriteLine("You disabled security (using --ignore-security, this may expose your Grayjay instance to remote invocation");
                    Debug.WriteLine("You disabled security (using --ignore-security, this may expose your Grayjay instance to remote invocation");
                    Console.ResetColor();
                }
                else
                {
                    Console.ForegroundColor = ConsoleColor.Red;
                    Console.WriteLine("Headless and Server mode have temporarily been disabled due to security reasons");
                    Console.WriteLine("If you would like to ignore this warning, you can choose to start Grayjay with the --ignore-security parameter");
                    Debug.WriteLine("Headless and Server mode have temporarily been disabled due to security reasons");
                    Debug.WriteLine("If you would like to ignore this warning, you can choose to start Grayjay with the --ignore-security parameter");
                    Console.ResetColor();
                    Console.ReadLine();
                    return;
                }
            }

            Console.SetOut(new SuppressingTextWriter(Console.Out));
            Console.SetError(new SuppressingTextWriter(Console.Error));

            Console.WriteLine(Logger.FormatLogMessage(LogLevel.Info, nameof(Program), $"AppContext.BaseDirectory: {AppContext.BaseDirectory}"));
            Console.WriteLine(Logger.FormatLogMessage(LogLevel.Info, nameof(Program), $"Base Directory: {Directories.Base}"));
            Console.WriteLine(Logger.FormatLogMessage(LogLevel.Info, nameof(Program), $"Temporary Directory: {Directories.Temporary}"));
            Console.WriteLine(Logger.FormatLogMessage(LogLevel.Info, nameof(Program), $"Log Level: {(LogLevel)GrayjaySettings.Instance.Logging.LogLevel}"));
            Console.WriteLine(Logger.FormatLogMessage(LogLevel.Info, nameof(Program), $"Log file path: {Path.Combine(Directories.Base, "log.txt")}"));
            Logger.LoadFromSettings();

            FUTO.MDNS.Logger.LogCallback = (level, tag, message, ex) => Logger.Log((LogLevel)level, tag, message, ex);
            FUTO.MDNS.Logger.WillLog = (level) => Logger.WillLog((LogLevel)level);
            Engine.Logger.LogCallback = (level, tag, message, ex) => Logger.Log((LogLevel)level, tag, message, ex);
            Engine.Logger.WillLog = (level) => Logger.WillLog((LogLevel)level);
            JustCef.Logger.LogCallback = (level, tag, message, ex) => Logger.Log((LogLevel)level, tag, message, ex);
            JustCef.Logger.WillLog = (level) => Logger.WillLog((LogLevel)level);
            SyncShared.Logger.WillLog = (level) => Logger.WillLog((LogLevel)level);
            SyncShared.Logger.LogCallback = (level, tag, message, ex) => Logger.Log((LogLevel)level, tag, message, ex);

            GrayjayDevSettings.Instance.DeveloperMode = File.Exists(Path.Combine(Directories.Base, "DEV"));

            foreach(var arg in args)
                Console.WriteLine(Logger.FormatLogMessage(LogLevel.Info, nameof(Program), "Arg: " + arg));

            Updater.SetStartupArguments(string.Join(" ", args.Select(x => (x.Contains(" ") ? $"\"{x}\"" : x))));

            Logger.i<Program>($"Initialize {sw.ElapsedMilliseconds}ms");
            sw.Restart();

            PortFile = Path.Combine(Directories.Base, PortFileName);
            Logger.i<Program>($"PortFile path: {PortFile}");
            StartingUpFile = Path.Combine(Directories.Base, StartingUpFileName);
            Logger.i<Program>($"StartingUpFile path: {StartingUpFile}");

            if (File.Exists(StartingUpFile))
            {
                Logger.i<Program>("Found StartingUpFile, waiting for PortFile and process");

                if (await WaitForPortFileAndProcess())
                {
                    if (await TryOpenWindow())
                    {
                        Logger.i<Program>("Successfully opened new window, closing current process.");
                        return;
                    }
                    else
                    {
                        Logger.i<Program>("Failed to open window, killing any lingering (stuck) process");
                        KillExistingProcessByPath();
                    }
                }
                else
                {
                    Logger.i<Program>("No PortFile after waiting, killing any lingering (stuck) process");
                    KillExistingProcessByPath();
                }
            }

            Logger.i<Program>($"Check StartingUpFile {sw.ElapsedMilliseconds}ms");

            if (File.Exists(PortFile))
            {
                if (await TryOpenWindow())
                {
                    Logger.i<Program>("Successfully opened new window, closing current process.");
                    return;
                }
                else
                {
                    Logger.i<Program>("Failed to open window, killing any lingering (stuck) process");
                    KillExistingProcessByPath();
                }
            }

            Logger.i<Program>("Created StartingUpFile, removed PortFile");
            File.Delete(PortFile);
            File.WriteAllText(StartingUpFile, "");

            if(RuntimeInformation.IsOSPlatform(OSPlatform.Windows) || RuntimeInformation.IsOSPlatform(OSPlatform.Linux))
            {
                Process p = Process.GetCurrentProcess();
                try
                {
                    File.WriteAllText("launch", Path.GetFileName(p.MainModule!.FileName));
                }
                catch(Exception ex)
                {
                    Logger.w(nameof(Program), "Failed to create launch file in executable directory");
                }
                if (Directory.Exists("cef"))
                {
                    try
                    {
                        File.WriteAllText("cef/launch", "../" + Path.GetFileName(p.MainModule!.FileName));
                    }
                    catch(Exception ex)
                    {
                        Logger.w(nameof(Program), "Failed to create launch file in cef directory");
                    }
                }
            }

            string cefStartArgs = "";
            string rootCachePath = Path.Combine(Directories.Base, "cef_cache");
            bool useSandbox = true;
            if (!isServer)
            {
                var extraArgs = ReconstructArgs(args);
                Logger.i(nameof(Program), "Extra args: " + extraArgs);

                string rootCacheDirCmd = "--root-cache-path=\"" + rootCachePath + "\" ";
                Logger.i(nameof(Program), "Root cache path: " + rootCachePath);

                // A --widevine-cdm-path from the command line replaces the detected system CDM, so CEF gets one switch.
                string? cdmPathSwitch = FindWidevineCdmPathArg(args);
                if (cdmPathSwitch != null)
                {
                    Logger.i(nameof(Program), "Using the Widevine CDM path from the command line: " + cdmPathSwitch);
                }
                else
                {
                    cdmPathSwitch = FindSystemWidevineCdm();
                    if (cdmPathSwitch != null)
                    {
                        Logger.i(nameof(Program), "Found a system Widevine CDM at " + cdmPathSwitch);
                        rootCacheDirCmd += "--widevine-cdm-path=\"" + cdmPathSwitch + "\" ";
                    }
                }

                if (OperatingSystem.IsLinux())
                    useSandbox = LinuxSandbox.ShouldUse(args);
                string sandboxArg = useSandbox ? "" : "--no-sandbox ";

                if (OperatingSystem.IsWindows() || OperatingSystem.IsMacOS())
                    cefStartArgs = "--use-alloy-style " + rootCacheDirCmd + extraArgs;
                else if (Environment.GetEnvironmentVariable("WAYLAND_DISPLAY") != null)
                    cefStartArgs = sandboxArg + rootCacheDirCmd + extraArgs;
                else
                    cefStartArgs = "--use-alloy-style " + sandboxArg + rootCacheDirCmd + extraArgs;

                Logger.i(nameof(Program), "Main: Starting JustCefProcess");
            }

            Stopwatch startCefWatch = Stopwatch.StartNew();
            using var cef = !isServer ? await StartCefProcessWithSandboxFallbackAsync(cefStartArgs, OperatingSystem.IsLinux() && useSandbox, rootCachePath) : null;
            await using var linuxCdm = !isServer ? LinuxCdmBridge.Create(Path.Combine(Directories.Base, "playback-components")) : null;
            StateWidevine.SetLinuxCdmPlaybackAvailable(linuxCdm != null);
            if (cef != null)
            {
                PackageBrowser.Process = cef;
                Grayjay.Engine.PluginHttpClient.AuthCookieSource = new CEFAuthCookieSource(cef);
                Logger.i(nameof(Program), $"Main: Starting JustCefProcess finished ({startCefWatch.ElapsedMilliseconds}ms)");

                // The CDM can become usable before plugins load (Windows first download); only plugins evaluated earlier need a restart.
                StateWidevine.PlaybackBecameAvailable += () =>
                {
                    if (StateWidevine.ClientEvaluatedWithoutPlayback)
                    {
                        _ = ShowWidevineRestartDialogAsync();
                    }
                };
                _ = MonitorWidevineAsync(cef);
                if (OperatingSystem.IsLinux() && !isHeadless)
                    _ = LinuxSandbox.OfferAppArmorProfileAsync();
            }
            GrayjayServer server = null;
            JustCefWindow ? window = null;

            if (cef != null && !isHeadless && !isServer)
            {
                Stopwatch startWindowWatch = Stopwatch.StartNew();
                Logger.i(nameof(Program), "Main: Starting window.");
                window = await cef.CreateWindowAsync(
                    url: """data:text/html;base64,PCFET0NUWVBFIGh0bWw+PGh0bWw+PGhlYWQ+PG1ldGEgY2hhcnNldD0idXRmLTgiPjxzdHlsZT5odG1sLGJvZHl7bWFyZ2luOjA7aGVpZ2h0OjEwMCU7YmFja2dyb3VuZDojMDcwODBkfSNnLWJvb3R7cG9zaXRpb246Zml4ZWQ7aW5zZXQ6MDt6LWluZGV4OjIxNDc0ODMwMDA7b3ZlcmZsb3c6aGlkZGVuO2JhY2tncm91bmQ6IzA3MDgwZDtkaXNwbGF5OmZsZXg7YWxpZ24taXRlbXM6Y2VudGVyO2p1c3RpZnktY29udGVudDpjZW50ZXI7dHJhbnNpdGlvbjpvcGFjaXR5IC43cyBlYXNlfSNnLWJvb3QuZ2Itb3V0e29wYWNpdHk6MDtwb2ludGVyLWV2ZW50czpub25lfSNnLWJvb3QgLmdiLWJsb2J7cG9zaXRpb246YWJzb2x1dGU7Ym9yZGVyLXJhZGl1czo1MCU7ZmlsdGVyOmJsdXIoMTF2bWluKTtvcGFjaXR5Oi41NX0jZy1ib290IC5nYi1he3dpZHRoOjYwdm1heDtoZWlnaHQ6NjB2bWF4O2xlZnQ6LTE4dm1heDt0b3A6LTIydm1heDtiYWNrZ3JvdW5kOiMwMTgyRTd9I2ctYm9vdCAuZ2ItYnt3aWR0aDo1MHZtYXg7aGVpZ2h0OjUwdm1heDtyaWdodDotMTZ2bWF4O2JvdHRvbTotMjB2bWF4O2JhY2tncm91bmQ6IzViMmJkOX0jZy1ib290IC5nYi1je3dpZHRoOjM0dm1heDtoZWlnaHQ6MzR2bWF4O2xlZnQ6MzglO3RvcDo1MiU7YmFja2dyb3VuZDojMDFENkU2O29wYWNpdHk6LjI1fSNnLWJvb3QgLmdiLXNoYWRle3Bvc2l0aW9uOmFic29sdXRlO2luc2V0OjA7YmFja2dyb3VuZDpyYWRpYWwtZ3JhZGllbnQoZWxsaXBzZSBhdCBjZW50ZXIscmdiYSg3LDgsMTMsMCkgMCxyZ2JhKDcsOCwxMywuNTUpIDc1JSl9I2ctYm9vdCAuZ2ItY2VudGVye3Bvc2l0aW9uOnJlbGF0aXZlO2Rpc3BsYXk6ZmxleDtmbGV4LWRpcmVjdGlvbjpjb2x1bW47YWxpZ24taXRlbXM6Y2VudGVyO2dhcDozLjJ2bWluO3RyYW5zaXRpb246dHJhbnNmb3JtIC43cyBjdWJpYy1iZXppZXIoLjIsLjgsLjMsMSl9I2ctYm9vdCAuZ2ItZ2xhc3N7d2lkdGg6MTQuNXZtaW47aGVpZ2h0OjE0LjV2bWluO2JvcmRlci1yYWRpdXM6NTAlO2Rpc3BsYXk6Z3JpZDtwbGFjZS1pdGVtczpjZW50ZXI7YmFja2dyb3VuZDpyZ2JhKDI1NSwyNTUsMjU1LC4wNyk7Ym9yZGVyOjFweCBzb2xpZCByZ2JhKDI1NSwyNTUsMjU1LC4xNik7Ym94LXNoYWRvdzowIDJ2bWluIDZ2bWluIHJnYmEoMCwwLDAsLjQ1KSxpbnNldCAwIC4xdm1pbiAwIHJnYmEoMjU1LDI1NSwyNTUsLjI1KSxpbnNldCAwIC0xdm1pbiAzdm1pbiByZ2JhKDEsMTMwLDIzMSwuMTIpOy13ZWJraXQtYmFja2Ryb3AtZmlsdGVyOmJsdXIoMi41dm1pbikgc2F0dXJhdGUoMS42KTtiYWNrZHJvcC1maWx0ZXI6Ymx1cigyLjV2bWluKSBzYXR1cmF0ZSgxLjYpO2FuaW1hdGlvbjpnYi1icmVhdGhlIDMuMnMgZWFzZS1pbi1vdXQgaW5maW5pdGV9I2ctYm9vdCAuZ2ItbG9nb3t3aWR0aDo4LjN2bWluO2hlaWdodDo4LjN2bWluO3RyYW5zZm9ybTp0cmFuc2xhdGVZKC41NXZtaW4pO2ZpbHRlcjpkcm9wLXNoYWRvdygwIC40dm1pbiAxLjV2bWluIHJnYmEoMSwxNTAsMjMxLC40NSkpfSNnLWJvb3QgLmdiLXRyYWNre3dpZHRoOjEyLjh2bWluO2hlaWdodDouNDN2bWluO2JvcmRlci1yYWRpdXM6LjQzdm1pbjtvdmVyZmxvdzpoaWRkZW47YmFja2dyb3VuZDpyZ2JhKDI1NSwyNTUsMjU1LC4xMCl9I2ctYm9vdCAuZ2ItdHJhY2sgaXtkaXNwbGF5OmJsb2NrO3dpZHRoOjQwJTtoZWlnaHQ6MTAwJTtib3JkZXItcmFkaXVzOjRweDtiYWNrZ3JvdW5kOmxpbmVhci1ncmFkaWVudCg5MGRlZyx0cmFuc3BhcmVudCwjMDFENkU2LCMwMTgyRTcsdHJhbnNwYXJlbnQpO2FuaW1hdGlvbjpnYi1zbGlkZSAxLjNzIGVhc2UtaW4tb3V0IGluZmluaXRlfUBrZXlmcmFtZXMgZ2ItYnJlYXRoZXswJSwxMDAle3RyYW5zZm9ybTpzY2FsZSgxKX01MCV7dHJhbnNmb3JtOnNjYWxlKDEuMDQpfX1Aa2V5ZnJhbWVzIGdiLXNsaWRlezAle3RyYW5zZm9ybTp0cmFuc2xhdGVYKC0xMTAlKX0xMDAle3RyYW5zZm9ybTp0cmFuc2xhdGVYKDI4MCUpfX08L3N0eWxlPjwvaGVhZD48Ym9keT48ZGl2IGlkPSJnLWJvb3QiPjxzcGFuIGNsYXNzPSJnYi1ibG9iIGdiLWEiPjwvc3Bhbj48c3BhbiBjbGFzcz0iZ2ItYmxvYiBnYi1iIj48L3NwYW4+PHNwYW4gY2xhc3M9ImdiLWJsb2IgZ2ItYyI+PC9zcGFuPjxzcGFuIGNsYXNzPSJnYi1zaGFkZSI+PC9zcGFuPjxkaXYgY2xhc3M9ImdiLWNlbnRlciI+PGRpdiBjbGFzcz0iZ2ItZ2xhc3MiPjxzdmcgY2xhc3M9Z2ItbG9nbyBmaWxsPW5vbmUgIHZpZXdCb3g9IjAgMCA0OCA0OCIgeG1sbnM9aHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmc+PHBhdGggZD0iTTIzLjg2MTIgNDEuMjUxNkw0Ni4yMjI1IDcuMDAyMkgxLjVMMjMuODYxMiA0MS4yNTE2WiJmaWxsPXVybCgjcGFpbnQwX2xpbmVhcl84MjhfOTUwNikgLz48cGF0aCBkPSJNNi44MTI1IDMwLjg3MTVDNy43MjM4MSAyOS44OTk0IDkuOTgzODkgMjcuNjc1OCAxMS43MzM2IDI2LjU1NzlDMTMuNDgzMyAyNS40NDAxIDE1LjU4MTQgMjIuMjQ0NCAxNi40MTE3IDIwLjc4NjNDMTguOTQzMSAxNy4wNiAyNC42MTM1IDkuMjc5NDUgMjcuMDQzNyA3Ljk2NzEzQzI3LjQ4MTEgNy42MjY4OSAyOC4xMTcgNy4wOTYzMiAyOC4zODAzIDYuODczNThDMjkuMjkxNiA0Ljg0ODQgMzIuMzkwMSAxLjQwNTY2IDM3LjQ5MzQgMy44MzU4NkMzNy45MzA5IDMuNjkwMDMgMzkuMDEyMyAzLjY1MzU4IDM5LjQ5ODMgMy42NTM1OEMzOS4xMTM1IDMuOTE2ODYgMzguMzA3NSA0LjY4NjQgMzguMTYxNyA1LjY1ODQ4QzM3Ljc3MjkgOC4zMzE2NCAzNi4yOTg2IDkuODkxMDMgMzUuNjEgMTAuMzM2NUMzNS4xMjQgMTMuNDM1IDM0LjQ1NTcgMTYuMTY5IDMyLjk5NzYgMTcuMTQxTDM0LjMzNDIgMTkuNTEwNEMzNi4zMzkxIDIxLjYzNjkgNDAuNDk0NyAyNi4yMjk5IDQxLjA3NzcgMjcuNTkwOEMzOS4xMzM4IDI2Ljk1ODkgMzcuODc4MiAyNi4zNTU0IDM3LjQ5MzQgMjYuMTMyN0w0MS4wNzc3IDMxLjA1MzhDMzguOTcxOCAzMC44OTE4IDM0LjIzNyAyOS41MjI4IDMyLjE0NzEgMjUuMzQyOUMzMi45NzMzIDI3LjU3ODYgMzMuNzg3NCAzMC4zNjUyIDM0LjA5MTIgMzEuNDc5QzMyLjk1NzEgMzAuNTQ3NSAzMC41MTg4IDI3Ljg0NTkgMjkuODM4NCAyNC40OTIzQzMwLjAzMjggMjcuNzQ4NyAzMC4wMDA0IDMwLjA2MTQgMjkuOTU5OSAzMC44MTA3QzI5LjQxMzEgMzAuMzA0NSAyOC4xNDk0IDI4LjczMjkgMjcuNDY4OSAyNi40OTcyVjMwLjI2NEMyNi42NTI5IDI5LjEyOTQgMjUuMDExMiAyNi4zNzUgMjQuODYyOSAyNC4yOTY2QzI0Ljk5OTggMjYuNjUyNCAyNC45MTY0IDI3Ljc1NjcgMjQuODU2NSAyOC4wMTZMMjEuNzU4MSAyNS4wOTk5QzIwLjkyNzcgMjUuNTQ1NCAxOC42OTYxIDI2LjU1NzkgMTYuNDExNyAyNy4wNDRDMTQuODU2NCAyOC4zNTYzIDEyLjk2ODkgMzEuNjQxMSAxMi4yMTk2IDMzLjExOTRWMzEuMjM2TDEwLjE1NCAzMy4zMDE3TDEwLjg4MyAzMS4xMTQ1TDkuNTQ2NDQgMzIuMjY4OUM5LjI0MjY1IDMyLjQ1MTEgOC41Mzc5IDMyLjgxNTYgOC4xNDkxIDMyLjgxNTZDOC4yOTQ4OSAzMi40NzU0IDguNTc0MzkgMzIuMTA2OCA4LjY5NTkgMzEuOTY1MUw2LjkzNDAxIDMyLjYzMzRDNy4xMzY1MSAzMi4wNDYxIDcuNzcyNDIgMzAuNzUgOC42OTU5IDMwLjI2NEM3LjQzMjE5IDMwLjc1IDYuOTEzNzggMzAuODcxNSA2LjgxMjUgMzAuODcxNVoiZmlsbD13aGl0ZSAvPjxkZWZzPjxsaW5lYXJHcmFkaWVudCBncmFkaWVudFVuaXRzPXVzZXJTcGFjZU9uVXNlIGlkPXBhaW50MF9saW5lYXJfODI4Xzk1MDYgeDE9MjMuODYxMiB4Mj0yMy44NjEyIHkxPTQxLjI1MTYgeTI9LTQuNDE0Mjg+PHN0b3Agc3RvcC1jb2xvcj0jMDFENkU2IC8+PHN0b3Agc3RvcC1jb2xvcj0jMDE4MkU3IG9mZnNldD0xIC8+PC9saW5lYXJHcmFkaWVudD48L2RlZnM+PC9zdmc+PC9kaXY+PGRpdiBjbGFzcz0iZ2ItdHJhY2siPjxpPjwvaT48L2Rpdj48L2Rpdj48L2Rpdj48L2JvZHk+PC9odG1sPg==""",
                    minimumWidth: GlassMinWidth(),
                    minimumHeight: GlassMinHeight(),
                    preferredWidth: 1300,
                    preferredHeight: 950,
                    title: "Glassjay",
                    iconPath: Utilities.FindFile("grayjay.png"),
                    appId: "com.futo.grayjay.desktop",
                    fullscreen: isFullscreen,
                    viewsEnabled: true,
                    bridgeEnabled: linuxCdm != null,
                    bridgeRpcHandler: linuxCdm != null ? linuxCdm.HandleAsync : null
                );
                await window.SetModifyRequestsAsync(true, false);
                var mainWindow = window;
                GlassMinSize.Start(() => mainWindow.GetZoomAsync());
                window.OnFrameLoadEnd += (info) => { if (info.Url != null && info.Url.EndsWith("/web/index.html")) GlassMinSize.RefreshZoom(); };
                linuxCdm?.AttachWindow(window, warm: GrayjaySettings.Instance.Playback.WarmupWidevineOnStartup);
                if (scaleFactor != null && scaleFactor != 1.0)
                {
                    window.OnFrameLoadEnd += async (frameLoadInfo) =>
                    {
                        try
                        {
                            if (frameLoadInfo.Url != null && frameLoadInfo.Url.EndsWith("/web/index.html"))
                            {
                                await window.SetZoomAsync(scaleFactor.Value);
                                GlassMinSize.SetZoomLevel(scaleFactor.Value);
                                Logger.i(nameof(Program), "Set page scale factor.");
                            }
                            Logger.i(nameof(Program), "OnLoadEnd: " + frameLoadInfo.Url);
                        }
                        catch (Exception e)
                        {
                            Logger.e(nameof(Program), "Failed to set page scale factor.", e);
                        }
                    };
                }
                await window.SetDevelopmentToolsEnabledAsync(true);
                Logger.i(nameof(Program), $"Time to window show {sw.ElapsedMilliseconds}ms");
                Logger.i(nameof(Program), $"Main: Starting window finished ({startWindowWatch.ElapsedMilliseconds}ms)");
            }

            Stopwatch startupTime = Stopwatch.StartNew();
            int proxyParameter = Array.IndexOf(args, "-proxy");
            string? proxyUrl = null;
            if (proxyParameter >= 0)
                proxyUrl = args[proxyParameter + 1];

            #if DEBUG
                proxyUrl = "http://localhost:3000";
            #endif

            //var youtube = GrayjayPlugin.FromUrl("https://plugins.grayjay.app/Youtube/YoutubeConfig.json");
            //if (StatePlugins.GetPlugin(youtube.Config.ID) == null)
            //    StatePlugins.InstallPlugin("https://plugins.grayjay.app/Youtube/YoutubeConfig.json");

            Stopwatch watch = Stopwatch.StartNew();
            Logger.i(nameof(Program), "Main: StateApp.Startup");
            await StateApp.Startup();
            Logger.i(nameof(Program), $"Main: StateApp.Startup finished ({watch.ElapsedMilliseconds}ms)");

            watch.Restart();
            //Logger.i(nameof(Program), "Main: EnableClient");
            //StatePlatform.EnableClient(youtube.Config.ID).Wait();
            //Logger.i(nameof(Program), $"Main: EnableClient finished ({watch.ElapsedMilliseconds}ms)");


            CancellationTokenSource cancellationTokenSource = new CancellationTokenSource();
            server = new GrayjayServer((!isServer && cef != null ? new CEFWindowProvider(cef, linuxCdm) : null),
                isHeadless, 
                isServer,
                !(disableSecurity && (isHeadless || isServer)));
            if (window != null)
            {
                var windowWrapped = new CEFWindowProvider.Window(window);
                await server.RegisterTokenWindow(windowWrapped);
            }

            // Glass build: profile switch = start a new copy (it waits for this one) and close this one.
            if (!isServer && !isHeadless)
            {
                var restartArgs = args!.ToArray();
                GlassProfiles.RestartHandler = () =>
                {
                    try
                    {
                        var exe = Environment.ProcessPath ?? Process.GetCurrentProcess().MainModule!.FileName;
                        var psi = new ProcessStartInfo(exe) { UseShellExecute = false, WorkingDirectory = AppContext.BaseDirectory };
                        foreach (var a in restartArgs) psi.ArgumentList.Add(a);
                        psi.ArgumentList.Add($"--glass-wait-pid={Environment.ProcessId}");
                        Process.Start(psi);
                    }
                    catch (Exception ex)
                    {
                        Logger.e(nameof(Program), "Glass: could not start the new profile", ex);
                        return;
                    }
                    try { window?.CloseAsync(); } catch { }
                    try { server?.StopServer(); } catch { }
                    try { cef?.Dispose(); } catch { }
                    Environment.Exit(0);
                };
            }

            _ = Task.Run(async () =>
            {
                try
                {
                    await server.RunServerAsync(proxyUrl, cancellationTokenSource.Token);
                }
                catch (Exception ex)
                {
                    Logger.e(nameof(Program), $"Main: Unhandled error in RunServerAsync.", ex);
                }
                finally
                {
                    Logger.i(nameof(Program), "Application graceful exit requested.");
                    cancellationTokenSource.Cancel();
                }
            });

            watch.Restart();

            Logger.i(nameof(Program), "Main: Waiting for ASP to start.");
            server.StartedResetEvent.Wait();
            Logger.i(nameof(Program), $"Main: Waiting for ASP to start finished ({watch.ElapsedMilliseconds}ms)");

            startupTime.Stop();
            Logger.i(nameof(Program), $"Main: Readytime: {startupTime.ElapsedMilliseconds}ms");

            File.Delete(StartingUpFile);
            File.WriteAllText(PortFile, server.BaseUri!.Port.ToString());
            Logger.i<Program>("Created PortFile, removed StartingUpFile");

            Logger.i(nameof(Program), "Main: Navigate.");
            if (window != null)
                await window.LoadUrlAsync($"{server.BaseUrl}/web/index.html");
            else if (!isServer)
                OSHelper.OpenUrl($"{server.BaseUrl}/web/index.html");
            
            if (window != null)
                StateApp.SetMainWindow(new CEFWindowProvider.Window(window));

            watch.Stop();


            /*
            new Thread(() =>
            {
                Console.WriteLine("Rebooting in 10s");
                Thread.Sleep(10000);
                Updater.RebootTest(new int[] { Process.GetCurrentProcess().Id }, -1);
                Environment.Exit(0);
            }).Start();
            */

            if (GrayjaySettings.Instance.Notifications.AppUpdates)
            {
                StateWindow.WaitForReady(() =>
                {
                    new Thread(() =>
                    {
                        Logger.i(nameof(Program), "Checking for updates");
                        try
                        {
                            if (!OperatingSystem.IsMacOS())
                            {

                                (bool hasUpdates, int updaterVersion) = Updater.HasUpdate();
                                if (updaterVersion > 0)
                                    GrayjaySettings.Instance.Info.updaterVersion = "v" + updaterVersion.ToString();

                                Logger.i(nameof(Program), (hasUpdates) ? "New updates found" : "No new updates");

                                // Glass build (personal modified copy): never install the official build
                                // (it would replace this one). Instead, when the glass updater is set up
                                // (GlassUpdater.json next to the app), "Update" rebuilds the new official
                                // version with the glass changes on top and installs that.
                                var glassChangelog = hasUpdates ? Updater.GetTargetChangelog() : null;
                                // FUTO's check also reports an "update" when app files differ from the official
                                // ones, which the glass files always do. Only a newer version number counts.
                                if (hasUpdates && glassChangelog != null)
                                {
                                    try
                                    {
                                        using var verDoc = System.Text.Json.JsonDocument.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "AppVersion.json")));
                                        if (glassChangelog.Version <= verDoc.RootElement.GetProperty("Version").GetInt32())
                                            hasUpdates = false;
                                    }
                                    catch (Exception ex) { Logger.w(nameof(Program), "Glass: could not read AppVersion.json", ex); }
                                }
                                if (hasUpdates)
                                {
                                    string? glassScript = null;
                                    try
                                    {
                                        var cfgPath = Path.Combine(AppContext.BaseDirectory, "GlassUpdater.json");
                                        if (File.Exists(cfgPath))
                                        {
                                            using var cfg = System.Text.Json.JsonDocument.Parse(File.ReadAllText(cfgPath));
                                            var s = cfg.RootElement.GetProperty("script").GetString();
                                            if (!string.IsNullOrEmpty(s) && !Path.IsPathRooted(s))
                                                s = Path.Combine(AppContext.BaseDirectory, s);
                                            if (!string.IsNullOrEmpty(s) && File.Exists(s))
                                                glassScript = s;
                                        }
                                    }
                                    catch (Exception ex) { Logger.e(nameof(Program), "Glass updater config unreadable", ex); }

                                    var glassActions = new List<StateUI.DialogAction>()
                                    {
                                        new StateUI.DialogAction("Don't remind me", () =>
                                        {
                                            GrayjaySettings.Instance.Notifications.AppUpdates = false;
                                            GrayjaySettings.Instance.Save();
                                        }, StateUI.ActionStyle.Accent)
                                    };
                                    if (glassScript != null)
                                    {
                                        glassActions.Add(new StateUI.DialogAction("Later", () => { }, StateUI.ActionStyle.None));
                                        glassActions.Add(new StateUI.DialogAction("Update", () =>
                                        {
                                            string installDir = AppContext.BaseDirectory.TrimEnd('\\', '/');
                                            string args = $"-NoProfile -ExecutionPolicy Bypass -File \"{glassScript}\" -InstallDir \"{installDir}\" -WaitPid {Environment.ProcessId}";
                                            if (glassChangelog != null)
                                                args += $" -Version {glassChangelog.Version}";
                                            Process.Start(new ProcessStartInfo("powershell.exe", args) { UseShellExecute = true, WorkingDirectory = Path.GetDirectoryName(glassScript) });
                                            window?.CloseAsync();
                                            server?.StopServer();
                                            cef.Dispose();
                                            Environment.Exit(0);
                                        }, StateUI.ActionStyle.Primary));
                                    }
                                    else
                                        glassActions.Add(new StateUI.DialogAction("OK", () => { }, StateUI.ActionStyle.Primary));

                                    Thread.Sleep(1500);
                                    StateUI.Dialog(new StateUI.DialogDescriptor()
                                    {
                                        Text = $"Grayjay {(glassChangelog != null ? $"v{glassChangelog.Version} " : "")}is out",
                                        TextDetails = glassScript != null
                                            ? GlassUpdateDetails()
                                            : "Your glass build doesn't update itself, so nothing has been changed.\nWhen you want the new version, rebuild the glass build on top of it. Here's what's new:",
                                        Code = glassChangelog?.Text,
                                        Actions = glassActions
                                    });
                                    StateUI.Toast($"Grayjay {(glassChangelog != null ? $"v{glassChangelog.Version} " : "")}is available");
                                    return;
                                }

                                if (hasUpdates)
                                {
                                    var processIds = new int[]
                                    {
                                        Process.GetCurrentProcess().Id
                                    };
                                    var changelog = Updater.GetTargetChangelog();
                                    int currentVersion = (updaterVersion > 0) ? updaterVersion : Updater.GetUpdaterVersion();
                                    GrayjaySettings.Instance.Info.updaterVersion = "v" + currentVersion.ToString();
                                    if (changelog != null)
                                    {
                                        int targetUpdaterVersion = Updater.GetTargetUpdaterVersion(changelog.Server, changelog.Version, changelog.Platform);
                                        if (targetUpdaterVersion > currentVersion)
                                        {
                                            string url = Updater.GetUpdaterUrl(changelog.Server, changelog.Version, changelog.Platform);
                                            Logger.w(nameof(Program), $"UPDATER REQUIRES UPDATING FROM: {url}\nAttempting self-updating");
                                            Logger.w(nameof(Program), "Starting self-update..");
                                            try
                                            {
                                                using (WebClient client = new WebClient())
                                                {
                                                    string updatedPath = Updater.GetUpdaterExecutablePath() + ".updated";
                                                    client.DownloadFile(url, updatedPath);
                                                    File.Copy(updatedPath, Updater.GetUpdaterExecutablePath(), true);
                                                    if (OperatingSystem.IsLinux())
                                                    {
                                                        //Just in case
                                                        try
                                                        {
                                                            Process chmod = new Process()
                                                            {
                                                                StartInfo = new ProcessStartInfo()
                                                                {
                                                                    FileName = "chmod",
                                                                    Arguments = "-R u=rwx \"" + Updater.GetUpdaterExecutablePath() + "\"",
                                                                    UseShellExecute = false,
                                                                    RedirectStandardOutput = true,
                                                                    CreateNoWindow = true
                                                                }
                                                            };
                                                            chmod.Start();
                                                            while (!chmod.StandardOutput.EndOfStream)
                                                            {
                                                                var line = chmod.StandardOutput.ReadLine();
                                                                if (line != null)
                                                                    Logger.Info<Program>(line);
                                                            }
                                                            chmod.WaitForExit();
                                                        }
                                                        catch (Exception ex)
                                                        {
                                                            Logger.e(nameof(Program), "Failed to fix permissions for Linux on updater");
                                                            throw;
                                                        }
                                                    }
                                                }
                                                Logger.i(nameof(Program), "Self-updating appeared succesful");
                                            }
                                            catch (Exception ex)
                                            {
                                                Logger.e(nameof(Program), "Failed to download new Updater:\n" + url);
                                                StateUI.Dialog(new StateUI.DialogDescriptor()
                                                {
                                                    Text = $"Failed to self-update updater to version {targetUpdaterVersion}",
                                                    TextDetails = "Please download it yourself and override it in the Grayjay directory.\nOn linux, ensure it has execution permissions.",
                                                    Code = "url",
                                                    Actions = new List<StateUI.DialogAction>()
                                                {
                                                new StateUI.DialogAction("Ignore", () =>
                                                {

                                                }, StateUI.ActionStyle.Accent),
                                                new StateUI.DialogAction("Download", () =>
                                                {
                                                    OSHelper.OpenUrl(url);
                                                }, StateUI.ActionStyle.Primary)
                                                }
                                                });
                                            }
                                        }
                                    }

                                    Thread.Sleep(1500);
                                    StateUI.Dialog(new StateUI.DialogDescriptor()
                                    {
                                        Text = $"A new update is available for Grayjay Desktop {(changelog != null ? $"(v{changelog.Version})" : "")}",
                                        TextDetails = "Would you like to install the new update?\nGrayjay.Desktop will close during updating.",
                                        Code = changelog?.Text,
                                        Actions = new List<StateUI.DialogAction>()
                                    {
                                    new StateUI.DialogAction("Never", () =>
                                    {
                                        GrayjaySettings.Instance.Notifications.AppUpdates = false;
                                        GrayjaySettings.Instance.Save();
                                    }, StateUI.ActionStyle.Accent),
                                    new StateUI.DialogAction("Ignore", () =>
                                    {

                                    }, StateUI.ActionStyle.Accent),
                                    new StateUI.DialogAction("Install", () =>
                                    {
                                        Updater.Update(processIds);
                                        window?.CloseAsync();
                                        server?.StopServer();
                                        cef.Dispose();
                                        Environment.Exit(0);
                                    }, StateUI.ActionStyle.Primary)
                                    }
                                    });
                                }
                            }
                            else
                            {
                                string macosServer = "https://updater.grayjay.app/Apps/Grayjay.Desktop";
                                int currentVersion = App.Version;
                                string versionType = App.VersionType;
                                string platform = StateApp.GetPlatformName();

                                int latestMacOS = Updater.GetLatestMacOSVersion(macosServer);

                                if (latestMacOS > currentVersion)
                                {
                                    var changelog = Updater.GetTargetChangelog(macosServer, latestMacOS, "win-x64");
                                    Thread.Sleep(1500);
                                    StateUI.Dialog(new StateUI.DialogDescriptor()
                                    {
                                        Text = $"A new update is available for Grayjay Desktop {(changelog != null ? $"(v{changelog.Version})" : "")}",
                                        TextDetails = "Would you like to install the new update?\nMacOS requires you to redownload the entire application.",
                                        Code = changelog?.Text,
                                        Actions = new List<StateUI.DialogAction>()
                                    {
                                    new StateUI.DialogAction("Ignore", () =>
                                    {

                                    }, StateUI.ActionStyle.Accent),
                                    new StateUI.DialogAction("Install", () =>
                                    {
                                        OSHelper.OpenUrl($"{macosServer}/{latestMacOS}/Grayjay.Desktop-{platform}-v{latestMacOS}.zip");
                                    }, StateUI.ActionStyle.Primary)
                                    }
                                    });
                                }
                            }
                        }
                        catch (Exception ex)
                        {
                            Logger.e(nameof(Program), "Failed to check updates", ex);
                        }
                    }).Start();
                });
            }

            if (window != null)
            {
                Logger.i(nameof(Program), "Main: Waiting for window exit.");
                var windowExitTask = window.WaitForExitAsync(cancellationTokenSource.Token);
                try
                {
                    while (!windowExitTask.IsCompleted && cef != null && !cef.HasExited)
                        await Task.WhenAny(windowExitTask, Task.Delay(250, cancellationTokenSource.Token));

                    if (windowExitTask.IsCompleted)
                    {
                        await windowExitTask;
                        Logger.i(nameof(Program), "Main: Window exited.");
                    }
                    else if (cef?.HasExited == true)
                    {
                        Logger.w(nameof(Program), "Main: Native browser process exited before the window close notification.");
                    }
                }
                catch (OperationCanceledException) when (cancellationTokenSource.IsCancellationRequested)
                {
                    Logger.i(nameof(Program), "Main: Window wait canceled during shutdown.");
                }
            }
            else
            {
                Logger.i(nameof(Program), "Main: Waiting for server exit.");
                cancellationTokenSource.Token.WaitHandle.WaitOne();
                Logger.i(nameof(Program), "Main: Server exited.");
            }

            File.Delete(PortFile);
            cancellationTokenSource.Cancel();
            if(cef != null)
            cef.Dispose();
            await server.StopServer();

            StateApp.Shutdown();
            Logger.DisposeStaticLogger();
        }
    }
}
