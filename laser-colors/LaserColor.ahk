; ==============================================================
;  Illustrator hotkeys - Laser Color
; --------------------------------------------------------------
;  Alt+0          inner cut    - green stroke (0,255,0),   no fill
;  Alt+0 twice    outer cut    - pink stroke  (255,0,255), no fill
;  Alt+1          score        - red stroke   (255,0,0),   no fill
;  Alt+2          perforation  - blue stroke  (0,0,255),   no fill
;  Alt+3          marking      - black stroke (0,0,0),     no fill
;  Alt+4          engraving    - black fill   (0,0,0),     no stroke
;
;  Alt+0 double tap: hold Alt and tap 0 twice quickly for pink.
;  A single tap turns green once the double-tap window (below) has
;  passed without a second tap, so green arrives a split second late.
;
;  Needs AutoHotkey v2  (https://www.autohotkey.com)
;  Keep this file in the SAME folder as LaserColor.jsx.
;  The hotkeys only exist while Illustrator is the active window;
;  everywhere else the keys behave as normal.
;
;  Want different keys? Edit the lines under #HotIf below.
;  ^ = Ctrl   + = Shift   ! = Alt   # = Win      e.g.  !1  =  Alt+1
; ==============================================================

#Requires AutoHotkey v2.0
#SingleInstance Force

; How long (in milliseconds) to wait for the second tap of Alt+0.
; 400 = 0.4 seconds. Raise it if pink is hard to hit, lower it if
; green feels sluggish. (Windows' own double-click time is 500.)
DOUBLE_TAP_MS := 400

#HotIf WinActive("ahk_exe Illustrator.exe")
!0::CutKey()
!1::RunJsx("LaserColor.jsx", "LASER_MODE", "score")
!2::RunJsx("LaserColor.jsx", "LASER_MODE", "perf")
!3::RunJsx("LaserColor.jsx", "LASER_MODE", "mark")
!4::RunJsx("LaserColor.jsx", "LASER_MODE", "engrave")
#HotIf

; ---- Alt+0: one tap = inner cut (green), two quick taps = outer cut (pink) ----
global cutTapPending := false

CutKey() {
    global cutTapPending
    if cutTapPending {
        ; Second tap arrived in time: cancel the green, go pink.
        cutTapPending := false
        SetTimer(InnerCut, 0)
        RunJsx("LaserColor.jsx", "LASER_MODE", "outer")
    } else {
        ; First tap: wait and see whether a second one follows.
        cutTapPending := true
        SetTimer(InnerCut, -DOUBLE_TAP_MS)
    }
    KeyWait("0")                 ; holding the key down doesn't count as extra taps
}

InnerCut() {
    global cutTapPending
    cutTapPending := false
    RunJsx("LaserColor.jsx", "LASER_MODE", "inner")
}

; Runs a script that sits next to this file inside Illustrator,
; after setting one variable that tells the script what to do.
RunJsx(fileName, varName, value) {
    static busy := false
    if busy                      ; ignore a second press while the first is still running
        return
    busy := true
    try {
        jsx := A_ScriptDir "\" fileName
        if !FileExist(jsx) {
            MsgBox("Can't find " fileName " next to this file.`n`nLooked here:`n" jsx, "Laser Color", "Icon!")
            return
        }

        ; Get hold of the running Illustrator
        ai := ""
        try ai := ComObjActive("Illustrator.Application")
        catch {
            try ai := ComObject("Illustrator.Application")
            catch as e {
                MsgBox("Couldn't reach Illustrator.`n`n" e.Message, "Laser Color", "Icon!")
                return
            }
        }

        ; Set the variable, then run the script (ExtendScript wants forward slashes)
        scriptPath := StrReplace(StrReplace(jsx, "\", "/"), "'", "\'")
        code := varName " = '" value "'; $.evalFile(new File('" scriptPath "'));"
        try ai.DoJavaScript(code)
        catch as e
            MsgBox("Illustrator reported a problem:`n`n" e.Message, "Laser Color", "Icon!")
    } finally {
        busy := false
    }
}
