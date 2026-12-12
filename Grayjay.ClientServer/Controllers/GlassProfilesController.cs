using Grayjay.ClientServer.Constants;
using Microsoft.AspNetCore.Mvc;

namespace Grayjay.ClientServer.Controllers
{
    /// <summary>Glass build: profiles (see Constants/GlassProfiles.cs).</summary>
    [Route("[controller]/[action]")]
    public class GlassProfilesController : ControllerBase
    {
        public class ProfilesInfo
        {
            public string Running { get; set; } = GlassProfiles.DefaultId;
            public List<GlassProfiles.Profile> Profiles { get; set; } = new();
        }

        [HttpGet]
        public ActionResult<ProfilesInfo> List()
        {
            var file = GlassProfiles.Load();
            return Ok(new ProfilesInfo { Running = GlassProfiles.RunningId, Profiles = file.Profiles });
        }

        [HttpGet]
        public ActionResult Create(string name)
        {
            try { return Ok(GlassProfiles.Create(name)); }
            catch (ArgumentException ex) { return BadRequest(ex.Message); }
        }

        [HttpGet]
        public ActionResult Rename(string id, string name)
        {
            try { GlassProfiles.Rename(id, name); return Ok(true); }
            catch (ArgumentException ex) { return BadRequest(ex.Message); }
        }

        [HttpGet]
        public ActionResult Delete(string id)
        {
            try { GlassProfiles.Delete(id); return Ok(true); }
            catch (ArgumentException ex) { return BadRequest(ex.Message); }
        }

        [HttpGet]
        public ActionResult SwitchTo(string id)
        {
            try { GlassProfiles.SwitchTo(id); return Ok(true); }
            catch (Exception ex) when (ex is ArgumentException || ex is InvalidOperationException) { return BadRequest(ex.Message); }
        }
    }
}
