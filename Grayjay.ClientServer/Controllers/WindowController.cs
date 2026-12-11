using Grayjay.ClientServer.States;
using Grayjay.Desktop.POC;
using Grayjay.Desktop.POC.Port.States;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Mvc;
using System.Runtime.ConstrainedExecution;
using System.Threading;

namespace Grayjay.ClientServer.Controllers
{
    [Route("[controller]/[action]")]
    public class WindowController : ControllerBase
    {
        [HttpGet]
        public async Task<string?> InputSource()
        {
            return StateApp.InputSource;
        }

        [HttpGet]
        public async Task StartWindow()
        {
            if (GrayjayServer.Instance.WindowProvider != null && !GrayjayServer.Instance.HeadlessMode)
            {
                var window = await GrayjayServer.Instance.WindowProvider.CreateWindowAsync(
                    url: $"{GrayjayServer.Instance.BaseUrl}{GrayjayServer.Instance.GetIndexUrl()}",
                    title: "Glassjay (Sub)",
                    minimumWidth: 900,
                    minimumHeight: 550,
                    preferredWidth: 1300,
                    preferredHeight: 950,
                    beforeLoad: async (window) =>
                    {
                        await GrayjayServer.Instance.RegisterTokenWindow(window);
                    }
                );
            }
            else if (!GrayjayServer.Instance.ServerMode)
                OSHelper.OpenUrl($"{GrayjayServer.Instance.BaseUrl}{GrayjayServer.Instance.GetIndexUrl()}");
        }

        [HttpGet]
        public void Ready()
        {
            var state = this.State();
            if (state != null)
            {
                state.Ready = true;
                StateWindow.StateReadyChanged(state, true);
            }
        }


        // Sent by the page on pagehide. Does not use State(), which would create the state again.
        [HttpPost]
        public void Unload()
        {
            var id = StateWindow.GetWindowId(HttpContext);
            if (id != null)
                StateWindow.RemoveState(id);
        }

        // Glass build: page zoom as a CEF zoom level (0 = 100%, factor = 1.2^level); used by the TV layout.
        [HttpGet]
        public async Task<bool> SetZoom(double zoom)
        {
            if (double.IsNaN(zoom)) return false;
            zoom = Math.Clamp(zoom, -3.0, 4.0);
            foreach (var w in GrayjayServer.Instance.AppWindows)
            {
                try { await w.SetZoomAsync(zoom); }
                catch (Exception e) { Logger.e(nameof(WindowController), "Failed to set zoom.", e); }
            }
            return true;
        }
        [HttpGet]
        public async Task<bool> Delay(int ms)
        {
            await Task.Delay(ms);
            return true;
        }

        [HttpGet]
        public string Echo(string str)
        {
            return str;
        }

        [HttpGet]
        public bool Close([FromServices] IHost host)
        {
            Response.OnCompleted(async () =>
            {
                try
                {
                    await host.StopAsync(TimeSpan.FromMilliseconds(100));
                }
                catch (Exception e)
                {
                    Logger.e(nameof(WindowController), "Failed to stop host.", e);
                }
            });
            return true;
        }
    }
}
