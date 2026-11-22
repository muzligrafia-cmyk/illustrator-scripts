; ==============================================================
;  RhinoSelect v2 - Rhino-style directional marquee for Illustrator
; --------------------------------------------------------------
;  Uses Illustrator's REAL Selection tool (V). This script only
;  taps the E key for you while you drag a marquee:
;
;    drag LEFT -> RIGHT  = window   (only objects fully inside)
;    drag RIGHT -> LEFT  = crossing (anything the box touches)
;    change direction mid-drag and it switches, like Rhino.
;
;  Rhino modifiers (can be switched off in the tray menu):
;    Shift + marquee = ADD to the selection
;    Ctrl  + marquee = REMOVE from the selection
;
;  FIRST RUN: right-click the tray icon > "Teach V cursor..."
;  (do it twice: once normally, once while holding Ctrl).
;
;  Needs AutoHotkey v2. Settings live in RhinoSelect.ini next
;  to this file (created automatically).
;
;  v2: no "should I handle this click?" checks that have to wait for
;  the script - that was the occasional 1-second hitch.
; ==============================================================

#Requires AutoHotkey v2.0
#SingleInstance Force
Persistent
CoordMode "Mouse", "Screen"
SendMode "Input"
A_MaxHotkeysPerInterval := 1000
A_HotkeyInterval := 2000
InstallMouseHook()
InstallKeybdHook()

global INI := A_ScriptDir "\RhinoSelect.ini"
global LOGFILE := A_ScriptDir "\RhinoSelect-log.txt"

; ---- settings (edit in RhinoSelect.ini, then Reload) -----------
global Enabled        := ReadSetting("Enabled", 1)
global RhinoModifiers := ReadSetting("RhinoModifiers", 1)
global DragThreshold  := ReadSetting("DragThreshold", 6)   ; px before the first E tap
global StartsEnclosed := ReadSetting("StartsEnclosed", 0)  ; 1 if Illustrator's "only within marquee" preference is ON
global RememberMode   := ReadSetting("RememberMode", 0)    ; 1 if Illustrator keeps E mode between drags
global SpeedTips      := ReadSetting("SpeedTips", 0)
global DebugLog       := ReadSetting("DebugLog", 0)
global DeadZone := 2

; ---- state -------------------------------------------------------
global Taught := Map(), CanvasClasses := Map()
global Tracking := false, ModMode := "", Started := false
global StartX := 0, StartY := 0, Enclosed := StartsEnclosed, BeforeIds := ""
global WasDown := false, RWasDown := false, MWasDown := false
global HoverOK := false, Armed := false, PassClick := false
global JsxBusy := false
;   Serial goes up on every click / key press; a selection snapshot is
;   only trusted if Serial hasn't changed since it was taken.
global PreSnap := "", PreSnapSerial := -1, Serial := 0, LastBump := 0

; ================================================================
;  JSX used for Rhino's Shift (add) / Ctrl (remove)
; ================================================================
global SNAPSHOT_JS := '
(
(function () {
  if (app.documents.length === 0) { return "U:"; }
  var sel = app.activeDocument.selection;
  if (!sel || sel.typename || typeof sel.length !== "number") { $.global.__rhinoBefore = []; return "U:"; }
  var ids = [], keep = [], ok = true;
  for (var i = 0; i < sel.length; i++) {
    keep.push(sel[i]);
    var u = null;
    try { u = sel[i].uuid; } catch (e) { u = null; }
    if (u) { ids.push(u); } else { ok = false; }
  }
  $.global.__rhinoBefore = keep;
  return ok ? "U:" + ids.join(",") : "G:";
})();
)'

global COMBINE_FN := '
(
(function (mode, snap) {
  if (app.documents.length === 0) { return "OK"; }
  var doc = app.activeDocument, i;
  function key(it) { try { return it.uuid || null; } catch (e) { return null; } }
  function index(arr) {
    var m = {};
    for (var k = 0; k < arr.length; k++) { var id = key(arr[k]); if (id === null) { return null; } m[id] = true; }
    return m;
  }
  function has(map, arr, it) {
    if (map) { var id = key(it); return id !== null && map[id] === true; }
    for (var k = 0; k < arr.length; k++) { if (arr[k] === it) { return true; } }
    return false;
  }
  var before = [];
  if (snap.substr(0, 2) === "U:") {
    var list = snap.substr(2);
    if (list.length) {
      var ids = list.split(",");
      for (i = 0; i < ids.length; i++) {
        try { var it = doc.getPageItemFromUuid(ids[i]); if (it) { before.push(it); } } catch (e) {}
      }
    }
  } else if ($.global.__rhinoBefore) {
    before = $.global.__rhinoBefore;
  }
  var after = doc.selection;
  if (!after || after.typename || typeof after.length !== "number") { after = []; }
  var result = [];
  if (mode === "add") {
    var bMap = index(before);
    for (i = 0; i < before.length; i++) { result.push(before[i]); }
    for (i = 0; i < after.length; i++) { if (!has(bMap, before, after[i])) { result.push(after[i]); } }
  } else {
    var aMap = index(after);
    for (i = 0; i < before.length; i++) { if (!has(aMap, after, before[i])) { result.push(before[i]); } }
  }
  doc.selection = null;
  if (result.length) { doc.selection = result; }
  $.global.__rhinoBefore = result;
  var out = [];
  for (i = 0; i < result.length; i++) { var u = key(result[i]); if (u === null) { return "G:"; } out.push(u); }
  return "U:" + out.join(",");
})
)'

; ================================================================
;  Start-up
; ================================================================
LoadTaught()
BuildTrayMenu()

; Hotkeys are plain on/off switches - no conditions that the mouse/keyboard
; would have to wait on. They are only ON while Shift/Ctrl is held.
HotIf()
Hotkey("*LButton", ArmedClick, "Off")
for k in ["LShift", "RShift", "LCtrl", "RCtrl"]
    Hotkey("*" k, (*) => 0, "Off")          ; used to swallow key auto-repeat mid-drag

; every key press bumps Serial (passes through untouched)
global KeyWatch := InputHook("L0 V")
KeyWatch.MinSendLevel := 1                  ; ignore the keys this script sends
KeyWatch.KeyOpt("{All}", "N")
KeyWatch.KeyOpt("{LCtrl}{RCtrl}{LShift}{RShift}{LAlt}{RAlt}{LWin}{RWin}", "-N")
KeyWatch.OnKeyDown := (*) => Bump()
KeyWatch.Start()

SetTimer(Watch, 10)
SetTimer(IdleSnapshot, 100)
SetTimer(Heartbeat, 20)
Log("=== RhinoSelect v2 started ===")

if (Taught.Count = 0)
    MsgBox("RhinoSelect is running, but it doesn't know your Selection tool's cursor yet.`n`n"
        . "1. Right-click the RhinoSelect icon in the taskbar tray (near the clock).`n"
        . "2. Choose 'Teach V cursor...' and follow the countdown.`n"
        . "3. Do it once more while holding Ctrl.`n`n"
        . "Until then it does nothing.", "RhinoSelect", "Iconi")

; ================================================================
;  The main loop - watches the mouse every 10 ms
; ================================================================
Watch() {
    global
    ; right / middle clicks only count as "something happened"
    r := GetKeyState("RButton", "P"), m := GetKeyState("MButton", "P")
    if (r && !RWasDown) || (m && !MWasDown)
        Bump()
    RWasDown := r, MWasDown := m

    down := GetKeyState("LButton", "P")

    if (down && !WasDown) {                 ; ---- button just went down
        WasDown := true
        if (Armed || Tracking || PassClick)
            return                          ; Shift/Ctrl click - ArmedClick handles it
        Bump()
        if (HoverOK && PlainAllowed())
            StartPlainDrag()
        return
    }

    if (!down && WasDown) {                 ; ---- button just went up
        WasDown := false
        LastBump := A_TickCount
        if PassClick {
            PassClick := false
            SendInput("{Blind}{LButton up}")
        } else if Tracking {
            if (ModMode != "")
                EndModDrag()
            else
                StopTracking()
        }
        return
    }

    if down {                               ; ---- dragging
        if Tracking
            TrackStep()
        return
    }

    ; ---- button up, nothing happening: remember what's under the mouse
    HoverOK := ComputeHover()
    UpdateArming()
}

PlainAllowed() => !GetKeyState("Ctrl", "P") && (!RhinoModifiers || !GetKeyState("Shift", "P"))
ModHeld() => GetKeyState("Shift", "P") || GetKeyState("Ctrl", "P")

ComputeHover() {
    if !Enabled || Taught.Count = 0
        return false
    if !WinActive("ahk_exe Illustrator.exe")
        return false
    if GetKeyState("Alt", "P") || GetKeyState("LWin", "P") || GetKeyState("RWin", "P")
        return false
    if !Taught.Has(CursorFingerprint(CurrentCursor()))
        return false
    return MouseOverCanvas()
}

MouseOverCanvas() {
    try {
        MouseGetPos(, , &win, &ctl, 2)
        if !win || WinGetProcessName(win) != "Illustrator.exe"
            return false
        if (CanvasClasses.Count = 0)
            return true
        return CanvasClasses.Has(WinGetClass(ctl ? ctl : win))
    }
    return false
}

; Shift/Ctrl held in Illustrator -> switch the click hotkey on
UpdateArming() {
    global Armed
    want := Enabled && RhinoModifiers && WinActive("ahk_exe Illustrator.exe") && ModHeld()
    if (want = Armed)
        return
    Armed := want
    Hotkey("*LButton", want ? "On" : "Off")
    if want {
        Log("Shift/Ctrl down" (SnapIsFresh() ? " (snapshot already ready)" : ""))
        if (HoverOK && !SnapIsFresh())
            TakeSnapshot("Shift/Ctrl pressed")
    }
}

; ================================================================
;  Clicks while Shift/Ctrl is held
; ================================================================
ArmedClick(*) {
    global
    Bump()
    if (!Tracking && !PassClick && HoverOK && ModHeld() && Enabled && RhinoModifiers) {
        StartModDrag()
    } else {
        ; not a marquee start (e.g. Shift-click on an object) - hand it over as is
        PassClick := true
        SendInput("{Blind}{LButton down}")
    }
    ; super-quick click: the button may already be up again by now
    if !GetKeyState("LButton", "P") && !WasDown {
        if PassClick {
            PassClick := false
            SendInput("{Blind}{LButton up}")
        } else if Tracking {
            EndModDrag()
        }
    }
}

StartModDrag() {
    global
    MouseGetPos(&StartX, &StartY)
    ModMode := GetKeyState("Ctrl", "P") ? "remove" : "add"
    t0 := A_TickCount
    Log((ModMode = "add" ? "Shift" : "Ctrl") " drag start")
    if SnapIsFresh() {
        BeforeIds := PreSnap                ; ready in advance - no waiting
        how := "instant"
    } else {
        BeforeIds := RunJsx(SNAPSHOT_JS, "snapshot - at click (wasn't ready)")
        how := "had to ask Illustrator"
    }
    PreSnap := ""
    if (SubStr(BeforeIds, 1, 4) = "ERR:") {
        ModMode := "pass"
        ShowTip("RhinoSelect couldn't read the selection:`n" SubStr(BeforeIds, 5))
    }
    ; Illustrator should see a plain marquee - we add/remove afterwards
    BlockMods(true)
    SendInput("{Blind}{LShift up}{RShift up}{LCtrl up}{RCtrl up}{LButton down}")
    BeginTracking()
    if SpeedTips
        ShowTip("RhinoSelect: " how " (" (A_TickCount - t0) " ms)", 1200)
}

EndModDrag() {
    global
    mode := ModMode, snap := BeforeIds
    SendInput("{Blind}{LButton up}")
    BlockMods(false)
    StopTracking()
    if (mode = "add" || mode = "remove") {
        Log(mode " drag end")
        res := RunJsx(COMBINE_FN '("' mode '", "' snap '");', mode " result")
        if (SubStr(res, 1, 4) = "ERR:") {
            ShowTip("RhinoSelect couldn't " mode " the selection:`n" SubStr(res, 5))
        } else if RegExMatch(res, "^[UG]:") {
            PreSnap := res                  ; starting point for the next Shift/Ctrl drag
            PreSnapSerial := Serial
        }
    }
}

BlockMods(on) {
    for k in ["LShift", "RShift", "LCtrl", "RCtrl"]
        Hotkey("*" k, on ? "On" : "Off")
}

; ================================================================
;  Plain drags + the E tapping
; ================================================================
StartPlainDrag() {
    global
    Log("plain drag/click start")
    MouseGetPos(&StartX, &StartY)
    ModMode := ""
    BeginTracking()
}

BeginTracking() {
    global
    Tracking := true
    Started := false
    if !RememberMode
        Enclosed := StartsEnclosed
}

StopTracking() {
    global
    Tracking := false
    ModMode := ""
}

TrackStep() {
    global
    MouseGetPos(&x, &y)
    dx := x - StartX, dy := y - StartY
    if !Started {
        if (Abs(dx) < DragThreshold && Abs(dy) < DragThreshold)
            return
        Started := true
    }
    if (Abs(dx) < DeadZone)
        return
    want := dx > 0                          ; left -> right = enclosed (window)
    if (want != Enclosed) {
        SendInput("{vk45}")                 ; the E key, by position (layout-proof)
        Enclosed := want
    }
}

; ================================================================
;  Selection snapshots
; ================================================================
Bump(*) {
    global Serial, LastBump
    Serial += 1
    LastBump := A_TickCount
}

SnapIsFresh() => (PreSnap != "" && PreSnapSerial = Serial)

TakeSnapshot(why) {
    global PreSnap, PreSnapSerial
    s0 := Serial
    s := RunJsx(SNAPSHOT_JS, "snapshot - " why)
    if (SubStr(s, 1, 4) = "ERR:" || Serial != s0) {
        PreSnap := ""                       ; failed, or something happened meanwhile
        return false
    }
    PreSnap := s
    PreSnapSerial := s0
    return true
}

; quiet moment = 300 ms since the last click/key/release, button up,
; V hovering empty canvas, and the snapshot is out of date
IdleSnapshot() {
    static retryAt := 0
    if !Enabled || !RhinoModifiers || JsxBusy || Tracking || WasDown || !HoverOK
        return
    if SnapIsFresh() || (A_TickCount - LastBump < 300) || (A_TickCount < retryAt)
        return
    if !TakeSnapshot("quiet moment")
        retryAt := A_TickCount + 2000       ; don't hammer Illustrator if it's busy
}

; ================================================================
;  Talking to Illustrator
; ================================================================
RunJsx(code, label := "script") {
    global JsxBusy
    static ai := 0
    if JsxBusy {
        Log("  " label " skipped (another request still running)")
        return "ERR:busy"
    }
    JsxBusy := true
    t0 := A_TickCount
    err := ""
    loop 2 {
        try {
            if !IsObject(ai)
                ai := ComObjActive("Illustrator.Application")
            r := ai.DoJavaScript(code)
            JsxBusy := false
            Log("  " label " took " (A_TickCount - t0) " ms")
            return (r = "") ? "OK" : r
        } catch as e {
            ai := 0
            err := e.Message
        }
    }
    JsxBusy := false
    Log("  " label " FAILED after " (A_TickCount - t0) " ms: " err)
    return "ERR:" err
}

; ================================================================
;  Debug log (tray menu > Write debug log)
; ================================================================
Log(msg) {
    if !DebugLog
        return
    try FileAppend(FormatTime(, "HH:mm:ss") "." Format("{:03}", A_MSec) "  " msg "`n", LOGFILE, "UTF-8")
}

; notices when AutoHotkey itself was frozen (e.g. waiting for Illustrator)
Heartbeat() {
    static last := 0
    now := A_TickCount
    if (last && now - last > 120)
        Log("!! RhinoSelect was stuck for " (now - last) " ms")
    last := now
}

; ================================================================
;  Cursor recognition
; ================================================================
CurrentCursor() {
    ci := Buffer(A_PtrSize = 8 ? 24 : 20, 0)
    NumPut("UInt", ci.Size, ci, 0)
    if !DllCall("GetCursorInfo", "Ptr", ci)
        return 0
    if !(NumGet(ci, 4, "UInt") & 1)         ; cursor hidden
        return 0
    return NumGet(ci, 8, "Ptr")
}

CursorFingerprint(hCur) {
    static cache := Map()
    if !hCur
        return ""
    if cache.Has(hCur)
        return cache[hCur]
    if (cache.Count > 300)
        cache := Map()
    fp := ""
    ii := Buffer(A_PtrSize = 8 ? 32 : 20, 0)
    if DllCall("GetIconInfo", "Ptr", hCur, "Ptr", ii) {
        hx := NumGet(ii, 4, "UInt"), hy := NumGet(ii, 8, "UInt")
        off := (A_PtrSize = 8) ? 16 : 12
        hMask := NumGet(ii, off, "Ptr"), hColor := NumGet(ii, off + A_PtrSize, "Ptr")
        fp := hx "x" hy "-" BitmapHash(hMask) "-" BitmapHash(hColor)
        if hMask
            DllCall("DeleteObject", "Ptr", hMask)
        if hColor
            DllCall("DeleteObject", "Ptr", hColor)
    }
    cache[hCur] := fp
    return fp
}

BitmapHash(hbm) {
    if !hbm
        return "0"
    bm := Buffer(A_PtrSize = 8 ? 32 : 24, 0)
    if !DllCall("GetObject", "Ptr", hbm, "Int", bm.Size, "Ptr", bm)
        return "0"
    w := NumGet(bm, 4, "Int"), h := NumGet(bm, 8, "Int"), wb := NumGet(bm, 12, "Int")
    size := wb * Abs(h)
    if (size <= 0 || size > 4 * 1024 * 1024)
        return w "x" h
    bits := Buffer(size, 0)
    got := DllCall("GetBitmapBits", "Ptr", hbm, "Int", size, "Ptr", bits, "Int")
    crc := DllCall("ntdll\RtlComputeCrc32", "UInt", 0, "Ptr", bits, "UInt", got, "UInt")
    return w "x" h ":" Format("{:08X}", crc)
}

; ================================================================
;  Teaching
; ================================================================
TeachCursor(*) {
    loop 6 {
        ToolTip("RhinoSelect - teaching in " (7 - A_Index) "...`n`n"
            . "1. Click Illustrator's title bar (so it's the active window)`n"
            . "2. Pick the Selection tool (V)`n"
            . "3. Hover over EMPTY canvas - not over any object`n"
            . "   (hold Ctrl now if you're teaching the Ctrl version)")
        Sleep(1000)
    }
    ToolTip()
    if !WinActive("ahk_exe Illustrator.exe") {
        MsgBox("Illustrator wasn't the active window, so nothing was learned.`n`n"
            . "Click Illustrator's title bar during the countdown, then hover the canvas.", "RhinoSelect", "Icon!")
        return
    }
    fp := CursorFingerprint(CurrentCursor())
    if (fp = "") {
        MsgBox("Couldn't read the cursor. Try again.", "RhinoSelect", "Icon!")
        return
    }
    note := ""
    sysArrow := CursorFingerprint(DllCall("LoadCursor", "Ptr", 0, "Ptr", 32512, "Ptr"))
    if (fp = sysArrow)
        note := "`n`nHeads-up: that cursor is the standard Windows arrow, so it will also"
            . " be checked against where you click (canvas only)."
    IniWrite(1, INI, "Cursors", fp)
    try {
        MouseGetPos(, , &win, &ctl, 2)
        IniWrite(1, INI, "Canvas", WinGetClass(ctl ? ctl : win))
    }
    LoadTaught()
    MsgBox("Learned! Known cursors: " Taught.Count
        . "`n`nIf you haven't yet, do it once more while holding Ctrl." note, "RhinoSelect", "Iconi")
}

ForgetCursors(*) {
    try IniDelete(INI, "Cursors")
    try IniDelete(INI, "Canvas")
    LoadTaught()
    ShowTip("RhinoSelect forgot all cursors. Teach it again from the tray menu.")
}

LoadTaught() {
    global Taught, CanvasClasses
    Taught := ReadSection("Cursors")
    CanvasClasses := ReadSection("Canvas")
}

ReadSection(name) {
    m := Map()
    try {
        for line in StrSplit(IniRead(INI, name), "`n", "`r") {
            p := InStr(line, "=", , -1)
            k := p ? SubStr(line, 1, p - 1) : line
            if (k != "")
                m[k] := 1
        }
    }
    return m
}

; ================================================================
;  Settings + tray menu
; ================================================================
ReadSetting(name, def) {
    try v := IniRead(INI, "Settings", name)
    catch {
        IniWrite(def, INI, "Settings", name)
        return def
    }
    return IsInteger(v) ? Integer(v) : def
}

BuildTrayMenu() {
    A_IconTip := "RhinoSelect - Rhino-style marquee for Illustrator"
    tm := A_TrayMenu
    tm.Delete()
    tm.Add("Enabled", ToggleEnabled)
    tm.Add("Rhino Shift = add / Ctrl = remove", ToggleMods)
    tm.Add()
    tm.Add("Teach V cursor...", TeachCursor)
    tm.Add("Forget taught cursors", ForgetCursors)
    tm.Add()
    tm.Add("Show speed tips", ToggleSpeedTips)
    tm.Add("Write debug log", ToggleDebugLog)
    tm.Add("Open debug log", (*) => FileExist(LOGFILE) ? Run('notepad.exe "' LOGFILE '"') : ShowTip("No log yet."))
    tm.Add("Open settings file", (*) => Run('notepad.exe "' INI '"'))
    tm.Add("Reload", (*) => Reload())
    tm.Add("Exit", (*) => ExitApp())
    tm.Default := "Enabled"
    UpdateMenu()
}

UpdateMenu() {
    tm := A_TrayMenu
    Enabled ? tm.Check("Enabled") : tm.Uncheck("Enabled")
    RhinoModifiers ? tm.Check("Rhino Shift = add / Ctrl = remove") : tm.Uncheck("Rhino Shift = add / Ctrl = remove")
    SpeedTips ? tm.Check("Show speed tips") : tm.Uncheck("Show speed tips")
    DebugLog ? tm.Check("Write debug log") : tm.Uncheck("Write debug log")
}

ToggleEnabled(*) {
    global Enabled := !Enabled
    IniWrite(Enabled ? 1 : 0, INI, "Settings", "Enabled")
    UpdateMenu()
    ShowTip("RhinoSelect " (Enabled ? "ON" : "OFF"))
}

ToggleMods(*) {
    global RhinoModifiers := !RhinoModifiers
    IniWrite(RhinoModifiers ? 1 : 0, INI, "Settings", "RhinoModifiers")
    UpdateMenu()
}

ToggleSpeedTips(*) {
    global SpeedTips := !SpeedTips
    IniWrite(SpeedTips ? 1 : 0, INI, "Settings", "SpeedTips")
    UpdateMenu()
}

ToggleDebugLog(*) {
    global DebugLog := !DebugLog
    IniWrite(DebugLog ? 1 : 0, INI, "Settings", "DebugLog")
    if DebugLog {
        try FileDelete(LOGFILE)             ; start each session fresh
        Log("=== log started ===")
    }
    UpdateMenu()
    ShowTip("Debug log " (DebugLog ? "ON - do some drags, then 'Open debug log'" : "OFF"))
}

ShowTip(text, ms := 2500) {
    ToolTip(text)
    SetTimer(() => ToolTip(), -ms)
}
