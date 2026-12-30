# Shows and changes the default Windows sound output device.
# Outputs one line of UTF-8 JSON and nothing else.

param(
    [switch]$List,
    [string]$Set
)

$ErrorActionPreference = 'Stop'

try {
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [Console]::OutputEncoding = $utf8NoBom
    $OutputEncoding = $utf8NoBom
} catch {
}

function Escape-JsonText([string]$text) {
    if ($null -eq $text) { return '' }
    $sb = New-Object System.Text.StringBuilder
    for ($i = 0; $i -lt $text.Length; $i++) {
        $ch = $text[$i]
        $code = [int][char]$ch
        switch ($code) {
            34 { [void]$sb.Append('\"') }
            92 { [void]$sb.Append('\\') }
            8  { [void]$sb.Append('\b') }
            12 { [void]$sb.Append('\f') }
            10 { [void]$sb.Append('\n') }
            13 { [void]$sb.Append('\r') }
            9  { [void]$sb.Append('\t') }
            default {
                if ($code -lt 32) {
                    [void]$sb.AppendFormat('\u{0:x4}', $code)
                } else {
                    [void]$sb.Append($ch)
                }
            }
        }
    }
    return $sb.ToString()
}

function Write-JsonLine([string]$line) {
    [Console]::Out.WriteLine($line)
}

try {
    if (-not ([System.Management.Automation.PSTypeName]'AlfredSound.CoreAudio').Type) {
        $code = @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

namespace AlfredSound {
    [StructLayout(LayoutKind.Sequential)]
    internal struct PROPERTYKEY {
        public Guid fmtid;
        public uint pid;
    }

    [StructLayout(LayoutKind.Sequential)]
    internal struct PROPVARIANT {
        public ushort vt;
        public ushort wReserved1;
        public ushort wReserved2;
        public ushort wReserved3;
        public IntPtr ptr;
        public IntPtr extra;
    }

    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
    internal class MMDeviceEnumerator { }

    [ComImport, Guid("870af99c-171d-4f9e-af0d-e63df40c2bc9")]
    internal class CPolicyConfigClient { }

    [ComImport, Guid("886d8eeb-8cf2-4446-8d02-cdba1dbdcf99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IPropertyStore {
        [PreserveSig] int GetCount(out uint cProps);
        [PreserveSig] int GetAt(uint iProp, out PROPERTYKEY pkey);
        [PreserveSig] int GetValue(ref PROPERTYKEY key, out PROPVARIANT pv);
        [PreserveSig] int SetValue(ref PROPERTYKEY key, ref PROPVARIANT propvar);
        [PreserveSig] int Commit();
    }

    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IMMDevice {
        [PreserveSig] int Activate(ref Guid iid, uint dwClsCtx, IntPtr pActivationParams, [MarshalAs(UnmanagedType.IUnknown)] out object ppInterface);
        [PreserveSig] int OpenPropertyStore(uint stgmAccess, out IPropertyStore ppProperties);
        [PreserveSig] int GetId([MarshalAs(UnmanagedType.LPWStr)] out string ppstrId);
        [PreserveSig] int GetState(out uint pdwState);
    }

    [ComImport, Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IMMDeviceCollection {
        [PreserveSig] int GetCount(out uint pcDevices);
        [PreserveSig] int Item(uint nDevice, out IMMDevice ppDevice);
    }

    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IMMDeviceEnumerator {
        [PreserveSig] int EnumAudioEndpoints(int dataFlow, uint dwStateMask, out IMMDeviceCollection ppDevices);
        [PreserveSig] int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice ppEndpoint);
        [PreserveSig] int GetDevice([MarshalAs(UnmanagedType.LPWStr)] string pwstrId, out IMMDevice ppDevice);
        [PreserveSig] int RegisterEndpointNotificationCallback(IntPtr pClient);
        [PreserveSig] int UnregisterEndpointNotificationCallback(IntPtr pClient);
    }

    // Method order must match the Windows IPolicyConfig vtable exactly.
    [ComImport, Guid("f8679f50-850a-41cf-9c72-430f290290c8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IPolicyConfig {
        [PreserveSig] int GetMixFormat([MarshalAs(UnmanagedType.LPWStr)] string pszDeviceName, out IntPtr ppFormat);
        [PreserveSig] int GetDeviceFormat([MarshalAs(UnmanagedType.LPWStr)] string pszDeviceName, int bDefault, out IntPtr ppFormat);
        [PreserveSig] int ResetDeviceFormat([MarshalAs(UnmanagedType.LPWStr)] string pszDeviceName);
        [PreserveSig] int SetDeviceFormat([MarshalAs(UnmanagedType.LPWStr)] string pszDeviceName, IntPtr pEndpointFormat, IntPtr mixFormat);
        [PreserveSig] int GetProcessingPeriod([MarshalAs(UnmanagedType.LPWStr)] string pszDeviceName, int bDefault, IntPtr pmftDefaultPeriod, IntPtr pmftMinimumPeriod);
        [PreserveSig] int SetProcessingPeriod([MarshalAs(UnmanagedType.LPWStr)] string pszDeviceName, IntPtr pmftPeriod);
        [PreserveSig] int GetShareMode([MarshalAs(UnmanagedType.LPWStr)] string pszDeviceName, IntPtr pMode);
        [PreserveSig] int SetShareMode([MarshalAs(UnmanagedType.LPWStr)] string pszDeviceName, IntPtr mode);
        [PreserveSig] int GetPropertyValue([MarshalAs(UnmanagedType.LPWStr)] string pszDeviceName, IntPtr key, IntPtr pv);
        [PreserveSig] int SetPropertyValue([MarshalAs(UnmanagedType.LPWStr)] string pszDeviceName, IntPtr key, IntPtr pv);
        [PreserveSig] int SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string pszDeviceName, int role);
        [PreserveSig] int SetEndpointVisibility([MarshalAs(UnmanagedType.LPWStr)] string pszDeviceName, int bVisible);
    }

    internal sealed class DeviceItem {
        public string Id;
        public string Name;
    }

    public static class CoreAudio {
        private const int ERender = 0;
        private const uint DeviceStateActive = 1;
        private const uint StgmRead = 0;
        private const ushort VtLpwstr = 31;

        [DllImport("ole32.dll")]
        private static extern int PropVariantClear(ref PROPVARIANT pvar);

        private static void Release(object obj) {
            if (obj != null && Marshal.IsComObject(obj)) {
                Marshal.ReleaseComObject(obj);
            }
        }

        private static string JsonString(string text) {
            if (text == null) return "\"\"";
            StringBuilder sb = new StringBuilder(text.Length + 2);
            sb.Append('"');
            for (int i = 0; i < text.Length; i++) {
                char c = text[i];
                switch (c) {
                    case '"': sb.Append("\\\""); break;
                    case '\\': sb.Append("\\\\"); break;
                    case '\b': sb.Append("\\b"); break;
                    case '\f': sb.Append("\\f"); break;
                    case '\n': sb.Append("\\n"); break;
                    case '\r': sb.Append("\\r"); break;
                    case '\t': sb.Append("\\t"); break;
                    default:
                        if (c < 32) {
                            sb.AppendFormat("\\u{0:x4}", (int)c);
                        } else {
                            sb.Append(c);
                        }
                        break;
                }
            }
            sb.Append('"');
            return sb.ToString();
        }

        private static string OkJson(string nowId, List<DeviceItem> items) {
            StringBuilder sb = new StringBuilder();
            sb.Append("{\"ok\":true,\"now\":");
            sb.Append(JsonString(nowId ?? ""));
            sb.Append(",\"list\":[");
            for (int i = 0; i < items.Count; i++) {
                if (i > 0) sb.Append(',');
                sb.Append("{\"id\":");
                sb.Append(JsonString(items[i].Id));
                sb.Append(",\"name\":");
                sb.Append(JsonString(items[i].Name));
                sb.Append('}');
            }
            sb.Append("]}");
            return sb.ToString();
        }

        private static string ErrJson(string message) {
            return "{\"ok\":false,\"error\":" + JsonString(message ?? "Unknown error") + "}";
        }

        private static List<DeviceItem> ReadActiveOutputs(IMMDeviceEnumerator enumerator) {
            List<DeviceItem> list = new List<DeviceItem>();
            IMMDeviceCollection collection = null;
            PROPERTYKEY friendlyKey = new PROPERTYKEY();
            friendlyKey.fmtid = new Guid("a45c254e-df1c-4efd-8020-67d146a850e0");
            friendlyKey.pid = 14;

            try {
                int hr = enumerator.EnumAudioEndpoints(ERender, DeviceStateActive, out collection);
                if (hr < 0) Marshal.ThrowExceptionForHR(hr);
                if (collection == null) return list;

                uint count = 0;
                hr = collection.GetCount(out count);
                if (hr < 0) Marshal.ThrowExceptionForHR(hr);

                for (uint i = 0; i < count; i++) {
                    IMMDevice dev = null;
                    IPropertyStore store = null;
                    try {
                        hr = collection.Item(i, out dev);
                        if (hr < 0 || dev == null) continue;

                        string id = null;
                        hr = dev.GetId(out id);
                        if (hr < 0 || string.IsNullOrEmpty(id)) continue;

                        string name = "";
                        hr = dev.OpenPropertyStore(StgmRead, out store);
                        if (hr == 0 && store != null) {
                            PROPVARIANT pv = new PROPVARIANT();
                            hr = store.GetValue(ref friendlyKey, out pv);
                            if (hr == 0) {
                                try {
                                    if (pv.vt == VtLpwstr && pv.ptr != IntPtr.Zero) {
                                        name = Marshal.PtrToStringUni(pv.ptr) ?? "";
                                    }
                                } finally {
                                    PropVariantClear(ref pv);
                                }
                            }
                        }

                        DeviceItem item = new DeviceItem();
                        item.Id = id;
                        item.Name = name;
                        list.Add(item);
                    } finally {
                        Release(store);
                        Release(dev);
                    }
                }
            } finally {
                Release(collection);
            }

            return list;
        }

        private static string ReadDefaultId(IMMDeviceEnumerator enumerator) {
            IMMDevice dev = null;
            try {
                int hr = enumerator.GetDefaultAudioEndpoint(ERender, 0, out dev);
                if (hr != 0 || dev == null) return "";
                string id = null;
                hr = dev.GetId(out id);
                if (hr != 0 || id == null) return "";
                return id;
            } finally {
                Release(dev);
            }
        }

        public static string Run(string setId, bool hasSet) {
            IMMDeviceEnumerator enumerator = null;
            IPolicyConfig policy = null;
            try {
                enumerator = (IMMDeviceEnumerator)(new MMDeviceEnumerator());
                List<DeviceItem> items = ReadActiveOutputs(enumerator);

                if (hasSet) {
                    if (string.IsNullOrEmpty(setId)) {
                        return ErrJson("Device id is empty");
                    }

                    string matchedId = null;
                    for (int i = 0; i < items.Count; i++) {
                        if (string.Equals(items[i].Id, setId, StringComparison.OrdinalIgnoreCase)) {
                            matchedId = items[i].Id;
                            break;
                        }
                    }

                    if (matchedId == null) {
                        return ErrJson("Device not found");
                    }

                    policy = (IPolicyConfig)(new CPolicyConfigClient());
                    for (int role = 0; role <= 2; role++) {
                        int hr = policy.SetDefaultEndpoint(matchedId, role);
                        if (hr < 0) Marshal.ThrowExceptionForHR(hr);
                    }
                }

                string nowId = ReadDefaultId(enumerator);
                return OkJson(nowId, items);
            } catch (Exception ex) {
                return ErrJson(ex.Message);
            } finally {
                Release(policy);
                Release(enumerator);
            }
        }
    }
}
'@
        Add-Type -TypeDefinition $code -Language CSharp | Out-Null
    }

    $hasSet = $PSBoundParameters.ContainsKey('Set')
    $json = [AlfredSound.CoreAudio]::Run($Set, $hasSet)
    Write-JsonLine $json
} catch {
    $msg = Escape-JsonText $_.Exception.Message
    Write-JsonLine ('{"ok":false,"error":"' + $msg + '"}')
}
