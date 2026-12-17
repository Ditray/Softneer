using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Softneer")]
[assembly: AssemblyProduct("Softneer")]
[assembly: AssemblyVersion("0.8.0.0")]
[assembly: AssemblyFileVersion("0.8.0.0")]

internal static class Setup {
    const string Version = "0.8.0";
    const string Manifest = "Softneer.install";
    const string RemoveFile = "Uninstall.exe";
    static string home, key, menu, desktop, testId;
    static bool silent, busy;
    static readonly StringComparer Match = StringComparer.OrdinalIgnoreCase;
    static readonly Assembly This = Assembly.GetExecutingAssembly();
    static Form window;
    static Label status;
    static ProgressBar progress;
#if REMOVE
    const string Action = "Удалить";
#else
    const string Action = "Установить";
#endif

    static void Check(bool success, string message) {
        if (!success) throw new InvalidOperationException(message);
    }

    static void Configure(string[] args) {
        foreach (string arg in args) {
            if (Match.Equals(arg, "/S")) continue;
            Guid id = Guid.Empty;
            Check(arg.StartsWith("/test:", StringComparison.OrdinalIgnoreCase) &&
                Guid.TryParseExact(arg.Substring(6), "N", out id), "Некорректный параметр.");
            testId = id.ToString("N");
        }
        if (testId != null) {
            string root = Path.Combine(Path.GetTempPath(), "SoftneerTest-" + testId);
            home = Path.Combine(root, "Softneer");
            menu = Path.Combine(root, "Menu.lnk");
            desktop = Path.Combine(root, "Desktop.lnk");
            key = @"Software\SoftneerTest-" + testId;
        } else {
            home = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "Softneer");
            menu = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "Softneer.lnk");
            desktop = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "Softneer.lnk");
            key = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\Softneer";
        }
#if REMOVE
        Check(Match.Equals(This.Location, Path.Combine(home, RemoveFile)), "Запустите удаление через раздел «Установленные приложения».");
#endif
    }

    static void ShowStatus(int pct, string message) {
        if (silent) return;
        progress.Value = pct;
        status.Text = message;
        Application.DoEvents();
    }

    static void NoLink(string path) {
        if (File.Exists(path) || Directory.Exists(path))
            Check((File.GetAttributes(path) & FileAttributes.ReparsePoint) == 0, "Путь содержит ссылку. Проверьте " + path);
    }
    static string At(string root, string name) {
        // Only package-relative, ordinary Windows paths. SoftneerData is never owned.
        string[] pieces = name.Split('/', '\\');
        Check(!Match.Equals(pieces[0], "SoftneerData") && !Match.Equals(pieces[0], Manifest) &&
            !Match.Equals(pieces[0], RemoveFile), "Недопустимый путь в пакете.");
        string file = root;
        NoLink(file);
        foreach (string p in pieces) {
            Check(p.Length > 0 && p.Length == p.Trim().Length && !p.EndsWith(".") &&
                p.IndexOfAny(Path.GetInvalidFileNameChars()) < 0, "Недопустимое имя файла в пакете.");
            file = Path.Combine(file, p);
            NoLink(file);
        }
        return file;
    }

    static string Digest(string file) {
        using (var h = SHA256.Create())
        using (var stream = File.OpenRead(file))
            return BitConverter.ToString(h.ComputeHash(stream)).Replace("-", "");
    }

    static Dictionary<string, string> Installed() {
        var entries = new Dictionary<string, string>(Match);
        string file = Path.Combine(home, Manifest);
        NoLink(home); NoLink(file); NoLink(Path.Combine(home, RemoveFile));
        using (var k = Registry.CurrentUser.OpenSubKey(key)) {
            if (k == null) {
                Check(!File.Exists(file) && !File.Exists(Path.Combine(home, RemoveFile)), "Каталог содержит другую установку.");
                return entries;
            }
            Check(Match.Equals((string)k.GetValue("InstallLocation"), home) && File.Exists(file) &&
                Digest(file) == (string)k.GetValue("ManifestHash"), "Не удалось проверить состав предыдущей установки. Файлы сохранены.");
            foreach (string line in File.ReadAllLines(file)) {
                Check(line.Length > 65 && line[64] == '|', "Повреждён список файлов программы.");
                string name = line.Substring(65);
                At(home, name);
                entries.Add(name, line.Substring(0,64));
            }
        }
        return entries;
    }

    static string ProgramPath { get { return Path.Combine(home, "Softneer.exe"); } }

    static void Shortcut(string file, bool create) {
        if (!File.Exists(file) && !create) return;
        dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
        dynamic shortcut = shell.CreateShortcut(file);
        if (File.Exists(file)) {
            if (!Match.Equals((string)shortcut.TargetPath, ProgramPath)) return;
            if (!create) File.Delete(file);
            return;
        }
        shortcut.TargetPath = ProgramPath;
        shortcut.WorkingDirectory = home;
        shortcut.Description = "Softneer • инженерные расчёты";
        shortcut.IconLocation = ProgramPath + ",0";
        shortcut.Save();
    }
    static void Links(bool create) {
        foreach (string link in new [] { menu, desktop }) {
            try { Shortcut(link,create); }
            catch (Exception e) {
                if (!silent) MessageBox.Show("Не удалось обновить ярлык " + link + Environment.NewLine + e.Message, "Softneer");
            }
        }
    }

    static void CopyStream(Stream input, string file) {
        Directory.CreateDirectory(Path.GetDirectoryName(file));
        using (var output = new FileStream(file, FileMode.CreateNew, FileAccess.Write))
            input.CopyTo(output);
    }
    static void Move(string src, string dst) {
        Directory.CreateDirectory(Path.GetDirectoryName(dst));
        File.Move(src, dst);
    }

#if !REMOVE
    static Dictionary<string,string> Extract(string stage) {
        var next = new Dictionary<string,string>(Match);
        using (var stream = This.GetManifestResourceStream("Portable.zip"))
        using (var zip = new ZipArchive(stream, ZipArchiveMode.Read)) {
            int n=0;
            foreach (var entry in zip.Entries) {
                Check(entry.FullName.StartsWith("Softneer/", StringComparison.Ordinal), "Неверная структура архива.");
                if (entry.FullName.EndsWith("/")) continue;
                string name=entry.FullName.Substring("Softneer/".Length);
                string target=At(stage, name);
                ShowStatus(5+70*n++/zip.Entries.Count, "Распаковка  ·  " + entry.Name);
                using (var data=entry.Open()) CopyStream(data,target);
                next.Add(name, Digest(target));
            }
        }
        using (var stream=This.GetManifestResourceStream(RemoveFile)) CopyStream(stream,Path.Combine(stage,RemoveFile));
        Check(next.ContainsKey("Softneer.exe") && next.ContainsKey("resources/app/index.html"),"Неполный комплект Softneer.");
        File.WriteAllLines(Path.Combine(stage, Manifest),next.Select(p=>p.Value+"|"+p.Key).ToArray(),Encoding.UTF8);
        return next;
    }
    static void Register() {
        using (var k=Registry.CurrentUser.CreateSubKey(key)) {
            string exe = Path.Combine(home,RemoveFile);
            string command="\"" + exe + "\"" + (testId==null ? "" : " /test:" + testId);
            k.SetValue("DisplayName","Softneer");
            k.SetValue("DisplayVersion",Version);
            k.SetValue("DisplayIcon",ProgramPath);
            k.SetValue("InstallLocation",home);
            k.SetValue("UninstallString",command);
            k.SetValue("QuietUninstallString",command + " /S");
            k.SetValue("NoModify",1,RegistryValueKind.DWord);
            k.SetValue("NoRepair",1,RegistryValueKind.DWord);
            k.SetValue("ManifestHash",Digest(Path.Combine(home,Manifest)));
        }
    }
    static void Execute() {
        var prior=Installed();
        string work=Path.Combine(Path.GetDirectoryName(home),".Softneer-"+Guid.NewGuid().ToString("N"));
        string stage=Path.Combine(work,"new"), old=Path.Combine(work,"old");
        Directory.CreateDirectory(stage);
        bool cleanup=true;
        try {
            var next=Extract(stage);
            foreach (var name in next.Keys) {
                string target=At(home, name);
                Check(!Directory.Exists(target) && (!File.Exists(target) || prior.ContainsKey(name)),
                    "Папка содержит посторонний файл " + target + ". Установка отменена.");
            }
            ShowStatus(80,"Проверка предыдущей версии");
            var owned=new List<string>();
            foreach (var p in prior) {
                string file=At(home,p.Key);
                if (!File.Exists(file)) continue;
                Check(Digest(file)==p.Value,"Файл был изменён. Сохраните его вне каталога программы и повторите установку. " + p.Key);
                owned.Add(p.Key);
            }
            foreach (string m in new []{RemoveFile,Manifest}) if (File.Exists(Path.Combine(home,m))) owned.Add(m);
            var installed=new Stack<string>();
            var saved=new Stack<string>();
            ShowStatus(90,"Обновление файлов программы");
            try {
                foreach(string name in owned) {
                    Move(Path.Combine(home,name),Path.Combine(old,name));
                    saved.Push(name);
                }
                foreach(string name in next.Keys.Concat(new []{RemoveFile,Manifest})) {
                    Move(Path.Combine(stage,name),Path.Combine(home,name));
                    installed.Push(name);
                }
                Register();
            } catch {
                cleanup=false;
                foreach(string name in installed) Move(Path.Combine(home,name),Path.Combine(stage,name));
                foreach(string name in saved) Move(Path.Combine(old,name),Path.Combine(home,name));
                cleanup=true;
                throw;
            }
            Links(true);
            ShowStatus(100,"Готово");
        } finally {
            if (cleanup && Directory.Exists(work)) Directory.Delete(work,true);
        }
    }
#endif
#if REMOVE
    static void Execute() {
        var entries=Installed();
        Check(entries.Count>0,"Не найдена зарегистрированная установка.");
        var dirs = new HashSet<string>(Match);
        int n=0;
        foreach (var item in entries) {
            ShowStatus(95*n++/entries.Count,"Удаление  ·  " + Path.GetFileName(item.Key));
            string file=At(home,item.Key);
            if (File.Exists(file) && Digest(file)==item.Value) File.Delete(file);
            string parent=Path.GetDirectoryName(file);
            while (!Match.Equals(parent,home)) {
                dirs.Add(parent);
                parent=Path.GetDirectoryName(parent);
            }
        }
        foreach(string dir in dirs.OrderByDescending(s=>s.Length))
            if(Directory.Exists(dir) && !Directory.EnumerateFileSystemEntries(dir).Any()) Directory.Delete(dir);
        Links(false);
        File.Delete(Path.Combine(home,Manifest));
        Registry.CurrentUser.DeleteSubKeyTree(key,false);
        // The uninstaller's executable is held open until this process terminates.
        // Work in the installation directory. The cleanup command only names the
        // fixed filename; no parameter, path or user-controlled text is evaluated.
        var start=new ProcessStartInfo(Path.Combine(Environment.SystemDirectory,"cmd.exe"),
           "/d /q /c for /l %i in (1,1,6) do @if exist Uninstall.exe (del /q Uninstall.exe 2>nul & if exist Uninstall.exe ping -n 2 127.0.0.1 >nul)") {
           WorkingDirectory=home,UseShellExecute=false,CreateNoWindow=true
        };
        // Use the copy of ping in System32 only.
        start.EnvironmentVariables["PATH"]=Environment.SystemDirectory;
        start.EnvironmentVariables["NoDefaultCurrentDirectoryInExePath"]="1";
        Process.Start(start);
        ShowStatus(100,"Готово");
    }
#endif

    static void Run() {
        string msg="Закройте Softneer перед продолжением.";
        foreach (Process proc in Process.GetProcessesByName("Softneer")) {
            string path=null;
            using (proc) {
                try {path=proc.MainModule.FileName;} catch (System.ComponentModel.Win32Exception) {} catch (InvalidOperationException) {}
            }
            Check(!Match.Equals(path,ProgramPath),msg);
        }
        ShowStatus(1,"Проверка установки");
        Execute();
    }
    static int Wizard() {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        window=new Form { Text="Softneer  •  "+Version, ClientSize=new Size(572,322), AutoScaleMode=AutoScaleMode.Dpi,
            StartPosition=FormStartPosition.CenterScreen, FormBorderStyle=FormBorderStyle.FixedDialog, MaximizeBox=false,
            BackColor=Color.White,Font=new Font("Segoe UI",10) };
        window.FormClosing += delegate(object sender, FormClosingEventArgs e) { e.Cancel=busy; };
        var navy=Color.FromArgb(16,35,56);
        window.Controls.Add(new Label { Text="    Softneer   /   "+Version, Font=new Font("Segoe UI",17,FontStyle.Bold),
            ForeColor=Color.White, BackColor=navy, Dock=DockStyle.Top, Height=66, TextAlign=ContentAlignment.MiddleLeft });
#if REMOVE
        string body="Удалить приложение и ярлыки?\nПроекты, изменённые файлы и папка SoftneerData сохранятся.";
#else
        string body="Установка инженерной среды для текущего пользователя.\nОбновление сохраняет ваши проекты и папку SoftneerData.";
#endif
        window.Controls.Add(new Label {Text=body,Left=24,Top=82,Width=528,Height=46,ForeColor=navy});
        window.Controls.Add(new Label {Text=home,Left=24,Top=142,Width=528,Height=42,ForeColor=Color.SlateGray});
        status=new Label {Text="Перед продолжением закройте Softneer.",Left=24,Top=190,Width=530,Height=22,ForeColor=navy};
        progress=new ProgressBar {Left=24,Top=220,Width=524,Height=9};
        var cancel=new Button { Left=299, Top=259, Width=104, Height=39, Text="Отмена", DialogResult=DialogResult.Cancel };
        var button=new Button { Left=412,Top=259,Width=136,Height=39,Text=Action,BackColor=Color.FromArgb(23,79,154),ForeColor=Color.White,FlatStyle=FlatStyle.Flat };
        window.CancelButton=cancel;
        window.AcceptButton=button;
        window.Controls.AddRange(new Control[]{progress,status,button,cancel});
        int code=2;
        button.Click+=delegate {
            cancel.Enabled=button.Enabled=false;
            busy=true;
            try {Run();code=0;}
            catch(Exception e) {code=1;MessageBox.Show(window,e.Message,"Softneer",MessageBoxButtons.OK,MessageBoxIcon.Error);}
            busy=false;
            window.Close();
        };
        Application.Run(window);
#if !REMOVE
        if(code==0 && MessageBox.Show("Установка завершена. Запустить Softneer?","Softneer",MessageBoxButtons.YesNo,
            MessageBoxIcon.Information)==DialogResult.Yes) Process.Start(new ProcessStartInfo(ProgramPath){WorkingDirectory=home});
#endif
        return code;
    }
    [STAThread]
    static int Main(string[] args) {
        silent=args.Contains("/S",Match);
        try {
            Configure(args);
            using(var guard=new Mutex(false,@"Local\Softneer-Setup-"+(testId??"Production"))) {
                try {Check(guard.WaitOne(0),"Установщик уже запущен.");} catch(AbandonedMutexException) {}
                if(!silent)return Wizard();
                Run();
                return 0;
            }
        } catch(Exception e) {
            if (silent) Console.Error.WriteLine(e);
            else MessageBox.Show(e.Message,"Softneer",MessageBoxButtons.OK,MessageBoxIcon.Error);
            return 1;
        }
    }
}
