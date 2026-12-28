# Lists, closes, or reopens single browser tabs via Windows UI Automation (PowerShell 5.1).
# Output: one-line UTF-8 JSON on stdout:
#   list   -> {"ok":true,"tabs":[{"id","browser","window","title","active"},...]}
#   close  -> {"ok":true,"method":"invoke"|"ctrl-w","window","browser","title"} | {"ok":false,"why":"gone"|"last"|...}
#   reopen -> {"ok":true,"window","browser"} | {"ok":false,"why":...}
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('list', 'close', 'reopen')]
    [string]$Mode,
    [string]$Id = '',
    [string]$Window = '',
    [switch]$Json
)

Set-StrictMode -Version 2.0
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

function Emit($obj) {
    $line = ConvertTo-Json -InputObject $obj -Depth 5 -Compress
    [Console]::WriteLine($line)
}

Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes

if (-not ('AlfredTabsWin32' -as [type])) {
    Add-Type -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public static class AlfredTabsWin32
{
    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("user32.dll")]
    public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

    [DllImport("user32.dll")]
    public static extern bool IsWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool IsIconic(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    public static extern bool SetForegroundWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool BringWindowToTop(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    public static extern IntPtr GetWindow(IntPtr hWnd, uint uCmd);

    [DllImport("user32.dll")]
    public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("user32.dll")]
    public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);

    [DllImport("kernel32.dll")]
    public static extern uint GetCurrentThreadId();

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern int GetWindowTextLength(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern uint MapVirtualKey(uint uCode, uint uMapType);

    [DllImport("user32.dll", SetLastError = true)]
    public static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);

    [StructLayout(LayoutKind.Sequential)]
    public struct INPUT
    {
        public uint type;
        public InputUnion U;
    }

    [StructLayout(LayoutKind.Explicit)]
    public struct InputUnion
    {
        [FieldOffset(0)] public MOUSEINPUT mi;
        [FieldOffset(0)] public KEYBDINPUT ki;
        [FieldOffset(0)] public HARDWAREINPUT hi;
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct MOUSEINPUT
    {
        public int dx;
        public int dy;
        public uint mouseData;
        public uint dwFlags;
        public uint time;
        public IntPtr dwExtraInfo;
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct KEYBDINPUT
    {
        public ushort wVk;
        public ushort wScan;
        public uint dwFlags;
        public uint time;
        public IntPtr dwExtraInfo;
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct HARDWAREINPUT
    {
        public uint uMsg;
        public ushort wParamL;
        public ushort wParamH;
    }

    private const uint INPUT_KEYBOARD = 1;
    private const uint KEYEVENTF_KEYUP = 0x0002;
    private const uint GW_OWNER = 4;
    public const int SW_RESTORE = 9;

    public static long[] ListTopWindows()
    {
        var list = new List<long>();
        EnumWindows(delegate(IntPtr hWnd, IntPtr lParam)
        {
            if (IsWindowVisible(hWnd) && GetWindow(hWnd, GW_OWNER) == IntPtr.Zero && GetWindowTextLength(hWnd) > 0)
            {
                list.Add(hWnd.ToInt64());
            }
            return true;
        }, IntPtr.Zero);
        return list.ToArray();
    }

    public static uint GetPid(IntPtr hWnd)
    {
        uint pid;
        GetWindowThreadProcessId(hWnd, out pid);
        return pid;
    }

    public static string GetTitle(IntPtr hWnd)
    {
        int len = GetWindowTextLength(hWnd);
        if (len <= 0) return string.Empty;
        var sb = new StringBuilder(len + 2);
        GetWindowText(hWnd, sb, sb.Capacity);
        return sb.ToString();
    }

    public static bool FocusWindow(IntPtr hWnd)
    {
        if (GetForegroundWindow() == hWnd) return true;
        if (IsIconic(hWnd)) ShowWindow(hWnd, SW_RESTORE);
        SetForegroundWindow(hWnd);
        if (GetForegroundWindow() == hWnd) return true;

        IntPtr fg = GetForegroundWindow();
        uint unused;
        uint fgThread = fg != IntPtr.Zero ? GetWindowThreadProcessId(fg, out unused) : 0;
        uint curThread = GetCurrentThreadId();
        bool attached = false;
        try
        {
            if (fgThread != 0 && fgThread != curThread)
            {
                attached = AttachThreadInput(curThread, fgThread, true);
            }
            BringWindowToTop(hWnd);
            SetForegroundWindow(hWnd);
        }
        finally
        {
            if (attached) AttachThreadInput(curThread, fgThread, false);
        }
        return GetForegroundWindow() == hWnd;
    }

    private static INPUT KeyInput(ushort vk, bool up)
    {
        var inp = new INPUT();
        inp.type = INPUT_KEYBOARD;
        inp.U.ki.wVk = vk;
        inp.U.ki.wScan = (ushort)MapVirtualKey(vk, 0);
        inp.U.ki.dwFlags = up ? KEYEVENTF_KEYUP : 0;
        return inp;
    }

    public static bool SendChord(ushort[] vks)
    {
        int n = vks.Length;
        var inputs = new INPUT[n * 2];
        for (int i = 0; i < n; i++)
        {
            inputs[i] = KeyInput(vks[i], false);
        }
        for (int i = 0; i < n; i++)
        {
            inputs[n + i] = KeyInput(vks[n - 1 - i], true);
        }
        uint sent = SendInput((uint)inputs.Length, inputs, Marshal.SizeOf(typeof(INPUT)));
        return sent == (uint)inputs.Length;
    }
}
"@
}

$BROWSERS = @('firefox', 'chrome', 'msedge', 'brave', 'opera')

function Get-BrowserWindows {
    $pidMap = @{}
    foreach ($p in @(Get-Process -Name $BROWSERS -ErrorAction SilentlyContinue)) {
        $pidMap[[uint32]$p.Id] = $p.ProcessName.ToLowerInvariant()
    }
    if ($pidMap.Count -eq 0) { return @() }

    $wins = New-Object System.Collections.ArrayList
    foreach ($raw in [AlfredTabsWin32]::ListTopWindows()) {
        $hwnd = New-Object System.IntPtr ($raw)
        $procId = [AlfredTabsWin32]::GetPid($hwnd)
        if ($pidMap.ContainsKey($procId)) {
            [void]$wins.Add([pscustomobject]@{
                Hwnd    = $hwnd
                Window  = $raw.ToString()
                Browser = $pidMap[$procId]
            })
        }
    }
    return @($wins)
}

function Get-RuntimeIdString([System.Windows.Automation.AutomationElement]$el, [bool]$fromCache) {
    $rid = $null
    if ($fromCache) {
        try {
            $v = $el.GetCachedPropertyValue([System.Windows.Automation.AutomationElement]::RuntimeIdProperty, $true)
            if ($v -and $v -ne [System.Windows.Automation.AutomationElement]::NotSupported) { $rid = $v }
        } catch {}
    }
    if (-not $rid) {
        try { $rid = $el.GetRuntimeId() } catch { return '' }
    }
    if (-not $rid) { return '' }
    return ($rid -join '.')
}

function Get-TabTitlePrefixMatch([string]$winTitle, [string]$tabTitle) {
    if (-not $winTitle -or -not $tabTitle) { return $false }
    if ($winTitle.StartsWith($tabTitle, [System.StringComparison]::Ordinal)) { return $true }
    # Chromium appends transient status suffixes to TabItem.Name that do not appear in the window title.
    $stripped = $tabTitle -replace '\s+-\s+(?:Audio playing|Audio muted|High memory usage|Memory Saver|Camera recording|Microphone recording)$', ''
    if ($stripped -and $stripped -ne $tabTitle) {
        if ($winTitle.Equals($stripped, [System.StringComparison]::Ordinal)) { return $true }
        if ($winTitle.StartsWith($stripped + ' - ', [System.StringComparison]::Ordinal)) { return $true }
        if ($winTitle.StartsWith(($stripped + ' ' + [char]0x2014 + ' '), [System.StringComparison]::Ordinal)) { return $true }
    }
    return $false
}

# Only walk container types that can hold the tab strip; Document elements are never returned or entered.
$SCRIPT:ContainerCond = New-Object System.Windows.Automation.OrCondition(
    (New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Window)),
    (New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Pane)),
    (New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::ToolBar)),
    (New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Group)),
    (New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Custom)),
    (New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Tab)),
    (New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::TabItem))
)

$SCRIPT:TabItemCond = New-Object System.Windows.Automation.PropertyCondition(
    [System.Windows.Automation.AutomationElement]::ControlTypeProperty,
    [System.Windows.Automation.ControlType]::TabItem
)

$SCRIPT:ButtonCond = New-Object System.Windows.Automation.PropertyCondition(
    [System.Windows.Automation.AutomationElement]::ControlTypeProperty,
    [System.Windows.Automation.ControlType]::Button
)

$SCRIPT:WalkCache = New-Object System.Windows.Automation.CacheRequest
$SCRIPT:WalkCache.TreeScope = [System.Windows.Automation.TreeScope]::Element
$SCRIPT:WalkCache.Add([System.Windows.Automation.AutomationElement]::ControlTypeProperty)
$SCRIPT:WalkCache.Add([System.Windows.Automation.AutomationElement]::NameProperty)
$SCRIPT:WalkCache.Add([System.Windows.Automation.AutomationElement]::RuntimeIdProperty)
$SCRIPT:WalkCache.Add([System.Windows.Automation.SelectionItemPattern]::IsSelectedProperty)

$SCRIPT:TabCache = New-Object System.Windows.Automation.CacheRequest
$SCRIPT:TabCache.TreeScope = [System.Windows.Automation.TreeScope]::Element
$SCRIPT:TabCache.Add([System.Windows.Automation.AutomationElement]::NameProperty)
$SCRIPT:TabCache.Add([System.Windows.Automation.AutomationElement]::RuntimeIdProperty)
$SCRIPT:TabCache.Add([System.Windows.Automation.SelectionItemPattern]::IsSelectedProperty)

function Get-WindowTabs($winObj, [bool]$includeElement = $false) {
    $out = New-Object System.Collections.ArrayList
    $seen = New-Object 'System.Collections.Generic.HashSet[string]'
    $root = $null
    try {
        $root = [System.Windows.Automation.AutomationElement]::FromHandle($winObj.Hwnd)
    } catch {
        return @()
    }
    if (-not $root) { return @() }

    $addTab = {
        param($el)
        $title = ''
        try { $title = [string]$el.Cached.Name } catch {}
        if (-not $title -or -not $title.Trim()) { return }
        $rid = Get-RuntimeIdString $el $true
        if (-not $rid -or -not $seen.Add($rid)) { return }
        $sel = $false
        try {
            $v = $el.GetCachedPropertyValue([System.Windows.Automation.SelectionItemPattern]::IsSelectedProperty, $true)
            if ($v -is [bool] -and $v) { $sel = $true }
        } catch {}
        $item = [ordered]@{
            id      = "$($winObj.Window)|$rid|$title"
            browser = $winObj.Browser
            window  = $winObj.Window
            title   = $title
            active  = $sel
        }
        if ($includeElement) { $item['_el'] = $el }
        [void]$out.Add($item)
    }

    $queue = New-Object 'System.Collections.Queue'
    $queue.Enqueue(@($root, 0))
    $maxDepth = 10

    while ($queue.Count -gt 0) {
        $pair = $queue.Dequeue()
        $node = $pair[0]
        $depth = $pair[1]
        if ($depth -gt $maxDepth) { continue }

        $children = $null
        $scope = $SCRIPT:WalkCache.Activate()
        try {
            $children = $node.FindAll([System.Windows.Automation.TreeScope]::Children, $SCRIPT:ContainerCond)
        } catch {
            $children = $null
        } finally {
            $scope.Dispose()
        }
        if (-not $children -or $children.Count -eq 0) { continue }

        for ($i = 0; $i -lt $children.Count; $i++) {
            $ch = $children[$i]
            $ct = $null
            try { $ct = $ch.Cached.ControlType } catch { continue }

            if ($ct -eq [System.Windows.Automation.ControlType]::Document) { continue }

            if ($ct -eq [System.Windows.Automation.ControlType]::Tab) {
                $tabScope = $SCRIPT:TabCache.Activate()
                try {
                    $items = $ch.FindAll([System.Windows.Automation.TreeScope]::Descendants, $SCRIPT:TabItemCond)
                    if ($items) {
                        for ($j = 0; $j -lt $items.Count; $j++) {
                            & $addTab $items[$j]
                        }
                    }
                } catch {} finally {
                    $tabScope.Dispose()
                }
                continue
            }

            if ($ct -eq [System.Windows.Automation.ControlType]::TabItem) {
                & $addTab $ch
                continue
            }

            if ($depth -lt $maxDepth) {
                $queue.Enqueue(@($ch, ($depth + 1)))
            }
        }
    }

    # If provider did not expose IsSelected on any tab, infer active tab from the window title.
    if ($out.Count -gt 0) {
        $anyActive = $false
        foreach ($t in $out) { if ($t.active) { $anyActive = $true; break } }
        if (-not $anyActive) {
            $wt = [AlfredTabsWin32]::GetTitle($winObj.Hwnd)
            foreach ($t in $out) {
                if (Get-TabTitlePrefixMatch $wt $t.title) { $t.active = $true; break }
            }
        }
    }

    return @($out)
}

function Try-InvokeOwnCloseButton([System.Windows.Automation.AutomationElement]$tabEl) {
    $btns = $null
    try {
        $btns = $tabEl.FindAll([System.Windows.Automation.TreeScope]::Descendants, $SCRIPT:ButtonCond)
    } catch {
        return $null
    }
    if (-not $btns -or $btns.Count -eq 0) { return $null }

    $matches = New-Object System.Collections.ArrayList
    $walker = [System.Windows.Automation.TreeWalker]::ControlViewWalker
    for ($i = 0; $i -lt $btns.Count; $i++) {
        $b = $btns[$i]
        $name = ''
        $enabled = $false
        $offscreen = $true
        try {
            $name = [string]$b.Current.Name
            $enabled = [bool]$b.Current.IsEnabled
            $offscreen = [bool]$b.Current.IsOffscreen
        } catch { continue }

        if (-not $enabled -or $offscreen) { continue }
        if ($name -notmatch '(?i)\bclose\b' -or $name -match '(?i)\b(other|all|right|left|window|group)\b') { continue }

        # Confirm this button's nearest TabItem ancestor is this exact tab.
        $p = $walker.GetParent($b)
        $ownerOk = $false
        $hops = 0
        while ($p -and $hops -lt 6) {
            $hops++
            $pct = $null
            try { $pct = $p.Current.ControlType } catch { break }
            if ($pct -eq [System.Windows.Automation.ControlType]::TabItem) {
                $ownerOk = [System.Windows.Automation.Automation]::Compare($p, $tabEl)
                break
            }
            $p = $walker.GetParent($p)
        }
        if ($ownerOk) { [void]$matches.Add($b) }
    }

    if ($matches.Count -ne 1) { return $null }

    $pat = $null
    try {
        if (-not $matches[0].TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$pat)) {
            return $null
        }
        $pat.Invoke()
        return $true
    } catch {
        return $null
    }
}

function Try-SelectTab([System.Windows.Automation.AutomationElement]$tabEl) {
    $sel = $null
    try {
        if ($tabEl.TryGetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern, [ref]$sel)) {
            if (-not $sel.Current.IsSelected) { $sel.Select() }
            return $true
        }
    } catch {}

    $inv = $null
    try {
        if ($tabEl.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$inv)) {
            $inv.Invoke()
            return $true
        }
    } catch {}

    return $false
}

function Bring-WindowFront([IntPtr]$hwnd, [int]$timeoutMs = 500) {
    [void][AlfredTabsWin32]::FocusWindow($hwnd)
    $deadline = [DateTime]::UtcNow.AddMilliseconds($timeoutMs)
    while ([DateTime]::UtcNow -lt $deadline) {
        if ([AlfredTabsWin32]::GetForegroundWindow() -eq $hwnd) { return $true }
        Start-Sleep -Milliseconds 40
        [void][AlfredTabsWin32]::FocusWindow($hwnd)
    }
    return ([AlfredTabsWin32]::GetForegroundWindow() -eq $hwnd)
}

try {
    if ($Mode -eq 'list') {
        $all = New-Object System.Collections.ArrayList
        foreach ($w in (Get-BrowserWindows)) {
            foreach ($t in (Get-WindowTabs $w $false)) {
                [void]$all.Add($t)
            }
        }
        Emit ([ordered]@{ ok = $true; tabs = @($all) })
        exit 0
    }

    if ($Mode -eq 'close') {
        if (-not $Id) {
            Emit ([ordered]@{ ok = $false; why = 'bad-id' })
            exit 0
        }
        $parts = $Id.Split([char[]]@('|'), 3)
        if ($parts.Length -ne 3 -or -not $parts[0] -or -not $parts[1] -or -not $parts[2]) {
            Emit ([ordered]@{ ok = $false; why = 'bad-id' })
            exit 0
        }
        $targetWin = $parts[0]
        $targetRid = $parts[1]
        $targetTitle = $parts[2]

        $wins = @(Get-BrowserWindows)
        $winObj = $wins | Where-Object { $_.Window -eq $targetWin } | Select-Object -First 1
        if (-not $winObj) {
            Emit ([ordered]@{ ok = $false; why = 'gone' })
            exit 0
        }

        $tabs = @(Get-WindowTabs $winObj $true) # always a list: one tab alone would otherwise count its own fields
        $hit = $tabs | Where-Object { $_.id -eq $Id -and $_.title -eq $targetTitle } | Select-Object -First 1
        if (-not $hit) {
            Emit ([ordered]@{ ok = $false; why = 'gone' })
            exit 0
        }

        $sameBrowserWins = @($wins | Where-Object { $_.Browser -eq $winObj.Browser })
        if ($sameBrowserWins.Count -le 1 -and $tabs.Count -le 1) {
            Emit ([ordered]@{ ok = $false; why = 'last' })
            exit 0
        }

        $tabEl = $hit['_el']

        # 1) Try the tab's own Close button directly via InvokePattern (no focus steal, no keys).
        $invoked = Try-InvokeOwnCloseButton $tabEl
        if ($invoked -eq $true) {
            Emit ([ordered]@{
                ok      = $true
                method  = 'invoke'
                window  = $winObj.Window
                browser = $winObj.Browser
                title   = $targetTitle
            })
            exit 0
        }

        # 2) Fallback: select tab, verify window title begins with tab title, focus window, verify foreground, send Ctrl+W.
        if (-not (Try-SelectTab $tabEl)) {
            Emit ([ordered]@{ ok = $false; why = 'select-failed' })
            exit 0
        }

        $titleOk = $false
        $deadline = [DateTime]::UtcNow.AddMilliseconds(1200)
        while ([DateTime]::UtcNow -lt $deadline) {
            $wt = [AlfredTabsWin32]::GetTitle($winObj.Hwnd)
            if (Get-TabTitlePrefixMatch $wt $targetTitle) { $titleOk = $true; break }
            Start-Sleep -Milliseconds 50
        }
        if (-not $titleOk) {
            Emit ([ordered]@{ ok = $false; why = 'title-mismatch' })
            exit 0
        }

        if (-not (Bring-WindowFront $winObj.Hwnd 500)) {
            Emit ([ordered]@{ ok = $false; why = 'not-foreground' })
            exit 0
        }

        # Final verification immediately before sending any key.
        $fgNow = [AlfredTabsWin32]::GetForegroundWindow()
        $wtNow = [AlfredTabsWin32]::GetTitle($winObj.Hwnd)
        if ($fgNow -ne $winObj.Hwnd -or -not (Get-TabTitlePrefixMatch $wtNow $targetTitle)) {
            Emit ([ordered]@{ ok = $false; why = 'verify-failed' })
            exit 0
        }

        # VK_LCONTROL (0xA2) + 'W' (0x57)
        if (-not [AlfredTabsWin32]::SendChord([uint16[]]@(0xA2, 0x57))) {
            Emit ([ordered]@{ ok = $false; why = 'send-failed' })
            exit 0
        }

        Emit ([ordered]@{
            ok      = $true
            method  = 'ctrl-w'
            window  = $winObj.Window
            browser = $winObj.Browser
            title   = $targetTitle
        })
        exit 0
    }

    if ($Mode -eq 'reopen') {
        $rawWin = if ($Window) { $Window } elseif ($Id) { ($Id.Split([char[]]@('|'), 2))[0] } else { '' }
        $num = [long]0
        if (-not $rawWin -or -not [long]::TryParse($rawWin, [ref]$num) -or $num -eq 0) {
            Emit ([ordered]@{ ok = $false; why = 'bad-window' })
            exit 0
        }

        $wins = @(Get-BrowserWindows)
        $winObj = $wins | Where-Object { $_.Window -eq $num.ToString() } | Select-Object -First 1
        if (-not $winObj) {
            Emit ([ordered]@{ ok = $false; why = 'gone' })
            exit 0
        }

        if (-not (Bring-WindowFront $winObj.Hwnd 500)) {
            Emit ([ordered]@{ ok = $false; why = 'not-foreground' })
            exit 0
        }

        if ([AlfredTabsWin32]::GetForegroundWindow() -ne $winObj.Hwnd) {
            Emit ([ordered]@{ ok = $false; why = 'not-foreground' })
            exit 0
        }

        # VK_LCONTROL (0xA2) + VK_LSHIFT (0xA0) + 'T' (0x54)
        if (-not [AlfredTabsWin32]::SendChord([uint16[]]@(0xA2, 0xA0, 0x54))) {
            Emit ([ordered]@{ ok = $false; why = 'send-failed' })
            exit 0
        }

        Emit ([ordered]@{
            ok      = $true
            window  = $winObj.Window
            browser = $winObj.Browser
        })
        exit 0
    }
} catch {
    Emit ([ordered]@{ ok = $false; why = 'error'; detail = $_.Exception.Message })
    exit 0
}
