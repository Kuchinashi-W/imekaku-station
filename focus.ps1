param([Parameter(Mandatory=$true)][string]$Title)
$ErrorActionPreference='Stop'
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class CafeWindow {
 [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindow(string cls,string title);
 [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
 [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr h,int cmd);
 [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
}
"@
$h=[CafeWindow]::FindWindow('Chrome_WidgetWin_1',$Title)
if($h -eq [IntPtr]::Zero){'closed';exit 0}
if([CafeWindow]::IsIconic($h)){[void][CafeWindow]::ShowWindowAsync($h,9)}
if([CafeWindow]::SetForegroundWindow($h)){'focused'}else{'running'}
