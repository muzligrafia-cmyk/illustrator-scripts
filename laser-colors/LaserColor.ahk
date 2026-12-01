; ==============================================================
;  Illustrator hotkeys - Laser Color
; --------------------------------------------------------------
;  Alt+0          inner cut    - green stroke (0,255,0),   no fill
;  Alt+1          score        - red stroke   (255,0,0),   no fill
;  Alt+2          perforation  - blue stroke  (0,0,255),   no fill
;  Alt+3          marking      - black stroke (0,0,0),     no fill
;  Alt+4          engraving    - black fill   (0,0,0),     no stroke
;  Alt+5          outer cut    - pink stroke  (255,0,255), no fill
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

#HotIf WinActive("ahk_exe Illustrator.exe")
!0::RunJsx("LaserColor.jsx", "LASER_MODE", "inner")
!1::RunJsx("LaserColor.jsx", "LASER_MODE", "score")
!2::RunJsx("LaserColor.jsx", "LASER_MODE", "perf")
!3::RunJsx("LaserColor.jsx", "LASER_MODE", "mark")
!4::RunJsx("LaserColor.jsx", "LASER_MODE", "engrave")
!5::RunJsx("LaserColor.jsx", "LASER_MODE", "outer")
#HotIf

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
