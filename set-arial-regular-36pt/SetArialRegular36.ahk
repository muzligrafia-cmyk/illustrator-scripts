; ==============================================================
;  Illustrator hotkeys - Set Text Style (SetArialRegular36.jsx)
; --------------------------------------------------------------
;  F7          Apply the saved font, style and size, silently
;              (Arial Regular 36 pt until you save something else)
;  Shift+F7    Open the settings window (pick font, style, size)
;
;  Needs AutoHotkey v2  (https://www.autohotkey.com)
;  Keep this file in the SAME folder as SetArialRegular36.jsx.
;  The hotkeys only exist while Illustrator is the active window;
;  everywhere else the keys behave as normal.
;
;  Heads-up: inside Illustrator, F7 and Shift+F7 are normally the
;  shortcuts for the Layers and Align panels. While this file is
;  running they do this instead.
;
;  Want different keys? Edit the lines under #HotIf below.
;  ^ = Ctrl   + = Shift   ! = Alt   # = Win      e.g.  ^+t  =  Ctrl+Shift+T
; ==============================================================

#Requires AutoHotkey v2.0
#SingleInstance Force

#HotIf WinActive("ahk_exe Illustrator.exe")
F7::RunJsx("SetArialRegular36.jsx", "TEXTSTYLE_MODE", "silent")
+F7::RunJsx("SetArialRegular36.jsx", "TEXTSTYLE_MODE", "dialog")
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
            MsgBox("Can't find " fileName " next to this file.`n`nLooked here:`n" jsx, "Set Text Style", "Icon!")
            return
        }

        ; Get hold of the running Illustrator
        ai := ""
        try ai := ComObjActive("Illustrator.Application")
        catch {
            try ai := ComObject("Illustrator.Application")
            catch as e {
                MsgBox("Couldn't reach Illustrator.`n`n" e.Message, "Set Text Style", "Icon!")
                return
            }
        }

        ; Set the variable, then run the script (ExtendScript wants forward slashes)
        scriptPath := StrReplace(StrReplace(jsx, "\", "/"), "'", "\'")
        code := varName " = '" value "'; $.evalFile(new File('" scriptPath "'));"
        try ai.DoJavaScript(code)
        catch as e
            MsgBox("Illustrator reported a problem:`n`n" e.Message, "Set Text Style", "Icon!")
    } finally {
        busy := false
    }
}
