using System.Text.Json;
using System.Text.Json.Serialization;
using Grayjay.Desktop.POC;

namespace Grayjay.ClientServer.Constants;

/// <summary>
/// Glass build: profiles. Each profile is a complete, separate data folder (subscriptions, history,
/// plugins and their logins, settings, tabs). "Default" is the normal data folder itself; other
/// profiles live in &lt;data folder&gt;/Profiles/&lt;id&gt;. Which one is used is decided once at start-up
/// (profiles.json in the normal data folder); switching restarts the app.
/// </summary>
public static class GlassProfiles
{
    public const string DefaultId = "default";
    private const string FileName = "profiles.json";

    public class Profile
    {
        [JsonPropertyName("id")] public string Id { get; set; } = DefaultId;
        [JsonPropertyName("name")] public string Name { get; set; } = "Default";
    }

    public class ProfilesFile
    {
        [JsonPropertyName("active")] public string Active { get; set; } = DefaultId;
        [JsonPropertyName("profiles")] public List<Profile> Profiles { get; set; } = new();
    }

    /// <summary>Set by the app (Program.cs): starts a new copy of the app and closes this one.</summary>
    public static Action? RestartHandler { get; set; }

    private static readonly object _lock = new();
    private static string? _root;
    private static string _running = DefaultId;

    /// <summary>The normal data folder (where profiles.json and the Profiles folder are).</summary>
    public static string Root => _root ?? Directories.Base;
    /// <summary>The profile this run of the app uses.</summary>
    public static string RunningId => _running;

    /// <summary>Called once while Directories.Base is first worked out: returns the folder to use.</summary>
    internal static string ResolveBase(string root)
    {
        _root = root;
        try
        {
            var file = Load();
            var active = file.Profiles.FirstOrDefault(p => p.Id == file.Active);
            if (active == null || active.Id == DefaultId)
            {
                _running = DefaultId;
                return root;
            }
            var dir = ProfileDir(active.Id);
            Directory.CreateDirectory(dir);
            _running = active.Id;
            return dir;
        }
        catch
        {
            _running = DefaultId;
            return root;
        }
    }

    private static string ProfileDir(string id) => Path.Combine(Root, "Profiles", id);

    public static ProfilesFile Load()
    {
        lock (_lock)
        {
            ProfilesFile? file = null;
            var path = Path.Combine(Root, FileName);
            try
            {
                if (File.Exists(path))
                    file = JsonSerializer.Deserialize<ProfilesFile>(File.ReadAllText(path));
            }
            catch { file = null; }
            file ??= new ProfilesFile();
            file.Profiles ??= new();
            // Default always exists and comes first.
            file.Profiles.RemoveAll(p => p == null || string.IsNullOrWhiteSpace(p.Id));
            var def = file.Profiles.FirstOrDefault(p => p.Id == DefaultId);
            if (def == null)
                file.Profiles.Insert(0, new Profile { Id = DefaultId, Name = "Default" });
            else if (file.Profiles.IndexOf(def) != 0)
            {
                file.Profiles.Remove(def);
                file.Profiles.Insert(0, def);
            }
            if (!file.Profiles.Any(p => p.Id == file.Active))
                file.Active = DefaultId;
            return file;
        }
    }

    private static void Save(ProfilesFile file)
    {
        lock (_lock)
        {
            var path = Path.Combine(Root, FileName);
            var tmp = path + ".tmp";
            File.WriteAllText(tmp, JsonSerializer.Serialize(file, new JsonSerializerOptions { WriteIndented = true }));
            File.Move(tmp, path, true);
        }
    }

    private static string CleanName(string? name)
    {
        var n = (name ?? "").Trim();
        if (n.Length > 40) n = n.Substring(0, 40).Trim();
        if (n.Length == 0) throw new ArgumentException("A profile needs a name.");
        return n;
    }

    public static Profile Create(string name)
    {
        var file = Load();
        var profile = new Profile { Id = Guid.NewGuid().ToString("N").Substring(0, 10), Name = CleanName(name) };
        file.Profiles.Add(profile);
        Directory.CreateDirectory(ProfileDir(profile.Id));
        Save(file);
        return profile;
    }

    public static void Rename(string id, string name)
    {
        var file = Load();
        var p = file.Profiles.FirstOrDefault(x => x.Id == id) ?? throw new ArgumentException("No such profile.");
        p.Name = CleanName(name);
        Save(file);
    }

    /// <summary>Deletes a profile and all of its data. Default and the running profile can't be deleted.</summary>
    public static void Delete(string id)
    {
        if (id == DefaultId) throw new ArgumentException("The Default profile can't be deleted.");
        if (id == _running) throw new ArgumentException("Switch to another profile before deleting this one.");
        var file = Load();
        var p = file.Profiles.FirstOrDefault(x => x.Id == id) ?? throw new ArgumentException("No such profile.");
        file.Profiles.Remove(p);
        if (file.Active == id) file.Active = DefaultId;
        Save(file);
        // Ids are generated (hex only), so this can only ever point inside the Profiles folder.
        var dir = ProfileDir(id);
        if (System.Text.RegularExpressions.Regex.IsMatch(id, "^[0-9a-f]{10}$") && Directory.Exists(dir))
        {
            try { Directory.Delete(dir, true); }
            catch (Exception ex) { Logger.w(nameof(GlassProfiles), $"Could not delete profile folder {dir}: {ex.Message}"); }
        }
    }

    /// <summary>Makes a profile the one used from the next start, then restarts the app into it.</summary>
    public static void SwitchTo(string id)
    {
        var file = Load();
        if (!file.Profiles.Any(x => x.Id == id)) throw new ArgumentException("No such profile.");
        file.Active = id;
        Save(file);
        if (id != _running)
        {
            var restart = RestartHandler ?? throw new InvalidOperationException("Restart Glassjay to use this profile.");
            Task.Run(async () => { await Task.Delay(300); restart(); });
        }
    }
}
